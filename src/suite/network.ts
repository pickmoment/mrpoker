import { connect, isId, isObject, PROGRAM_ID, type OpenSocket } from '../relay/transport'
import { newId } from '../relay/codes'
import { isProfile, type Profile } from '../profile'
import { catalog, isGameId, isRules } from './catalog'
import { privateChannel } from './privateChannel'
import { Host, fresh, type Desk, type DeskState, type Listeners, type Frame, type Loader } from './desk'
import { defaults, type PluginId } from './types'

interface Options extends Listeners {
  code: string
  host: boolean
  watch?: boolean
  profile: Profile
  game: PluginId
  load: Loader
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
  openSocket?: OpenSocket
}
interface Peer {
  key: string
  from: string
  heard: number
  lastMove?: string
}
const validKey = (v: unknown): v is string => typeof v === 'string' && v.length === 88
function validFrame(value: unknown): value is Frame {
  if (
    !isObject(value) ||
    !isGameId(value.game) ||
    !isRules(value.rules) ||
    !Array.isArray(value.players) ||
    !value.players.length ||
    value.players.length > 8 ||
    !value.players.every(isProfile) ||
    !Number.isSafeInteger(value.rev) ||
    !Number.isSafeInteger(value.step) ||
    !Number.isInteger(value.watching) ||
    !isId(value.match) ||
    typeof value.pause !== 'string' ||
    typeof value.seat !== 'number' ||
    !Number.isInteger(value.seat) ||
    value.seat < -1 ||
    value.seat >= value.players.length ||
    !Array.isArray(value.ready) ||
    !value.ready.every(Number.isInteger)
  )
    return false
  const i = value.info
  if (i === null) return value.view === null
  if (!isObject(i) || typeof i.label !== 'string' || !Number.isInteger(i.round)) return false
  return (
    !i.result ||
    (isObject(i.result) &&
      typeof i.result.detail === 'string' &&
      typeof i.result.final === 'boolean' &&
      Array.isArray(i.result.scores) &&
      i.result.scores.every(Number.isFinite) &&
      Array.isArray(i.result.winners) &&
      i.result.winners.every(Number.isInteger))
  )
}

// Only directory information is persisted by MyRelay. A browser acting as dealer
// keeps the deck locally and sends each guest their own projection on each revision.
export async function online(options: Options): Promise<Desk> {
  const { code, host, load } = options
  const channel = await privateChannel(code)
  let storage = options.storage
  try {
    storage ??= sessionStorage
  } catch {
    /* memory-only */
  }
  const prefix = 'desk3:' + PROGRAM_ID + ':' + code + ':' + (host ? 'owner' : 'guest')
  function read(key: string) {
    try {
      return storage?.getItem(prefix + key)
    } catch {
      return null
    }
  }
  function save(key: string, v: string) {
    try {
      storage?.setItem(prefix + key, v)
    } catch {
      /* unavailable */
    }
  }
  const id = read('.seat') || newId()
  save('.seat', id)
  let profile = options.profile
  let dealer: Host | undefined
  if (host) {
    let stored: DeskState | undefined
    try {
      stored = JSON.parse(read('.game') || 'null') ?? undefined
    } catch {
      /* no restore */
    }
    const d =
      stored && isGameId(stored.id) && stored.members?.[0]?.id === id
        ? stored
        : fresh(options.game, [{ id, profile }])
    d.members[0].profile = profile
    d.rules = { ...defaults, ...d.rules }
    dealer = new Host(d, await load(d.id))
  }
  const peers = new Map<string, Peer>()
  let ownerKey = '',
    ownerFrom = '',
    linked = false,
    stopped = false,
    received = Date.now(),
    lastPublished: Frame | undefined
  let missing = '',
    lastPulse = 0,
    leaving = false,
    restoredAt = 0
  function display(frame: Frame) {
    if (stopped) return
    lastPublished = frame
    options.publish(frame)
  }
  function fail(message: string) {
    if (stopped) return
    stopped = true
    clearInterval(timer)
    relay.close()
    options.error(message)
  }
  function transmit(key: string, data: unknown) {
    if (!key || !linked || stopped) return
    void channel
      .seal(key, data)
      .then((body) => {
        if (!stopped && linked && body.length <= 15500)
          relay.event({ kind: 'suite', key: channel.pub, to: key, body })
        else if (body.length > 15500) fail('한 번에 보낼 게임 정보가 너무 큽니다.')
      })
      .catch(() => {
        /* invalid peer key */
      })
  }
  function announce() {
    transmit(ownerKey, {
      op: 'join',
      id,
      profile,
      watch: !!options.watch,
      rev: lastPublished?.pause ? -1 : (lastPublished?.rev ?? -1),
    })
  }
  function sendFrame(target: string) {
    const p = peers.get(target)
    if (p && dealer) transmit(p.key, { op: 'frame', frame: dealer.frame(dealer.seat(target), missing) })
  }
  function absent() {
    if (!dealer?.active) return ''
    const n = dealer.data.members.findIndex((m) => m.id !== id && !peers.has(m.id))
    return n < 0 ? '' : dealer.data.members[n].profile.name + ' 님의 재접속 대기 중'
  }
  function commit() {
    if (!dealer || !linked || stopped || leaving) return
    const d = dealer.data
    missing = absent()
    d.rev++
    save('.game', JSON.stringify(d))
    if (!relay.write({ kind: 'suite3', owner: id, key: channel.pub, game: d.id, rev: d.rev })) return
    display(dealer.frame(0, missing))
    peers.forEach((_, key) => sendFrame(key))
  }
  function cheer(seat: number, text: string) {
    if (!dealer || seat < 0 || typeof text !== 'string' || !text.length || text.length > 24) return
    options.reaction(seat, text)
    peers.forEach((p) => transmit(p.key, { op: 'reaction', seat, text }))
  }
  function receive(key: string, from: string, msg: unknown) {
    if (!linked || stopped || leaving || !isObject(msg)) return
    if (!dealer) {
      if (key !== ownerKey || (from !== ownerFrom && ownerFrom)) return
      received = Date.now()
      if (msg.op === 'frame' && validFrame(msg.frame) && msg.frame.rev >= (lastPublished?.rev ?? 0))
        display(msg.frame)
      if (
        msg.op === 'reaction' &&
        typeof msg.seat === 'number' &&
        typeof msg.text === 'string' &&
        msg.text.length <= 24
      )
        options.reaction(msg.seat, msg.text)
      if (msg.op === 'retry') options.alert('상태가 변경됐습니다. 다시 선택하세요.')
      return
    }
    const target = msg.id
    if (!isId(target) || target === id) return
    const old = peers.get(target)
    if (msg.op === 'join') {
      if (!isProfile(msg.profile) || (!old && peers.size >= 31)) return
      peers.set(target, { ...old, key, from, heard: Date.now() })
      const changed = dealer.join({ id: target, profile: msg.profile }, msg.watch === true)
      if (changed || !old || old.key !== key || absent() !== missing) commit()
      else if (msg.rev !== dealer.data.rev) sendFrame(target)
      else transmit(key, { op: 'alive' })
      return
    }
    if (!old || old.from !== from || old.key !== key) return
    const seat = dealer.seat(target)
    if (msg.op === 'emote' && typeof msg.text === 'string') cheer(seat, msg.text)
    if (msg.op === 'leave') {
      peers.delete(target)
      dealer.remove(target)
      commit()
    }
    if (msg.op !== 'play' || (seat < 0 && dealer.active) || !isObject(msg.cmd)) return
    const cmd = msg.cmd
    if (cmd.kind !== 'role' && cmd.kind !== 'move' && cmd.kind !== 'next') return
    // Other seats may submit simultaneous choices against the same turn.
    const stamp = msg.match + ':' + String(msg.step)
    const simultaneous =
      [
        'speed',
        'survival',
        'highlow',
        'baccarat',
        'duel',
        'auction',
        'bluff',
        'vault',
        'predator',
      ].includes(dealer.data.id) ||
      (dealer.data.id === 'market' && dealer.info?.round === 6) ||
      (dealer.data.id === 'blackjack' &&
        (dealer.data.state as { game: { phase: string } } | null)?.game.phase === 'betting')
    const stale = msg.step !== dealer.data.step && (!simultaneous || cmd.kind === 'next')
    if (
      missing ||
      msg.match !== dealer.data.match ||
      msg.round !== (dealer.info?.round ?? 0) ||
      stale ||
      (old.lastMove === stamp && cmd.kind === 'move')
    ) {
      transmit(key, { op: 'retry' })
      sendFrame(target)
      return
    }
    try {
      const parsed =
        cmd.kind === 'role'
          ? { kind: 'role' as const, watch: !!cmd.watch }
          : cmd.kind === 'next'
            ? { kind: 'next' as const }
            : { kind: 'move' as const, action: cmd.action }
      if (dealer.command(target, parsed)) {
        if (cmd.kind === 'move') old.lastMove = stamp
        commit()
        return
      }
    } catch {
      /* invalid or obsolete action */
    }
    transmit(key, { op: 'retry' })
    sendFrame(target)
  }
  const relay = connect(
    code,
    {
      snapshot(value, _version, from) {
        if (stopped) return
        if (from === null) {
          linked = true
          received = Date.now()
          restoredAt = received
        }
        if (dealer) {
          if (
            value !== undefined &&
            (!isObject(value) || value.kind !== 'suite3' || value.owner !== id || (from && from !== ''))
          )
            return fail('다른 방이 사용 중인 코드입니다.')
          if (from === null) {
            if (value !== undefined && !read('.game') && !lastPublished)
              return fail('기기에 저장된 테이블을 찾을 수 없습니다.')
            commit()
          }
          return
        }
        if (value === undefined) return
        if (!isObject(value) || value.kind !== 'suite3' || !validKey(value.key) || value.closed)
          return fail('종료된 방이거나 잘못된 코드입니다.')
        const changed = ownerKey !== value.key || Boolean(from && ownerFrom && ownerFrom !== from)
        ownerKey = value.key
        ownerFrom = from ?? ''
        if (changed || from === null || !lastPublished) announce()
      },
      event(data, from) {
        if (
          !isObject(data) ||
          data.kind !== 'suite' ||
          data.to !== channel.pub ||
          !validKey(data.key) ||
          typeof data.body !== 'string'
        )
          return
        const key = data.key
        if (!dealer && key !== ownerKey) return
        void channel
          .open(key, data.body)
          .then((m) => receive(key, from, m))
          .catch(() => {
            /* invalid message */
          })
      },
      error: fail,
      disconnected() {
        linked = false
        peers.clear()
        ownerFrom = ''
        if (lastPublished) display({ ...lastPublished, pause: '서버에 다시 연결 중…' })
      },
    },
    options.openSocket,
  )
  const timer = setInterval(() => {
    if (!linked || stopped) return
    const now = Date.now()
    if (now - lastPulse > 2400) {
      lastPulse = now
      if (!dealer) {
        if (!lastPublished && now - received > 12000)
          return fail('방장이 연결되어 있지 않습니다. 코드를 확인하세요.')
        if (lastPublished && now - received > 12000)
          display({ ...lastPublished, pause: '방장 재접속 대기 중' })
        announce()
      } else {
        let changed = false
        for (const [key, p] of peers)
          if (now - p.heard > 14000) {
            peers.delete(key)
            if (!dealer.active || dealer.seat(key) < 0) dealer.remove(key)
            changed = true
          }
        if (restoredAt && now - restoredAt > 14000) {
          restoredAt = 0
          for (const member of [...dealer.data.members, ...dealer.data.watch]) {
            if (
              member.id === id ||
              peers.has(member.id) ||
              (dealer.active && dealer.seat(member.id) >= 0)
            )
              continue
            dealer.remove(member.id)
            changed = true
          }
        }
        if (changed) commit()
      }
    }
    if (dealer && !missing && dealer.tick(now)) commit()
  }, 230)
  return {
    command(cmd) {
      if (!linked || !lastPublished || lastPublished.pause) return
      if (!dealer) {
        const { match, step, info } = lastPublished
        transmit(ownerKey, { op: 'play', id, cmd, match, step, round: info?.round ?? 0 })
        return
      }
      try {
        if (dealer.command(id, cmd)) commit()
        else options.alert('지금은 선택할 수 없는 행동입니다.')
      } catch {
        options.alert('선택한 행동을 확인해 주세요.')
      }
    },
    profile(next) {
      profile = next
      if (dealer) {
        dealer.data.members[0].profile = profile
        commit()
      } else announce()
    },
    configure(rules) {
      if (!dealer || dealer.active || !linked || !isRules(rules)) return
      dealer.data.rules = rules
      commit()
    },
    start(rules) {
      if (!dealer || dealer.active || !linked || !isRules(rules)) return
      if (dealer.data.members.length < catalog[dealer.data.id].min)
        return options.alert('참가자를 기다려 주세요.')
      if (dealer.data.members.slice(1).some((m) => !peers.has(m.id)))
        return options.alert('참가자의 재접속을 기다려 주세요.')
      try {
        dealer.start(rules)
        commit()
      } catch {
        options.alert('참가 인원과 규칙을 확인하세요.')
      }
    },
    change(game) {
      if (!dealer || !linked) return
      const match = dealer.data.match
      void load(game)
        .then((plugin) => {
          if (!dealer || stopped || !linked || match !== dealer.data.match) return
          if (dealer.active && missing)
            for (const m of dealer.data.members.slice(1)) if (!peers.has(m.id)) dealer.remove(m.id)
          dealer.switch(plugin)
          commit()
        })
        .catch(() => options.alert('게임을 바꿀 수 없습니다. 참가 인원을 확인하세요.'))
    },
    emote(text) {
      if (dealer) cheer(0, text)
      else transmit(ownerKey, { op: 'emote', id, text })
    },
    leave() {
      if (stopped || leaving) return
      leaving = true
      if (dealer && linked) relay.write({ kind: 'suite3', owner: id, key: channel.pub, closed: true })
      else transmit(ownerKey, { op: 'leave', id })
      try {
        storage?.removeItem(prefix + '.seat')
        storage?.removeItem(prefix + '.game')
      } catch {
        /* memory only */
      }
      clearInterval(timer)
      setTimeout(() => {
        stopped = true
        relay.close()
      }, 150)
    },
  }
}
