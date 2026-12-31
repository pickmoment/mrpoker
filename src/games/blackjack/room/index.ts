import { dealerStep, MAX_PLAYERS, newGame, type Action, type Game } from '../engine'
import { isProfile, type Profile } from '../../../profile'
import { isRoomCode, localSeat, newId, type Store } from '../../../relay/local'
import { connect, isId, isObject, type OpenSocket } from '../../../relay/transport'
import { allowed, applyMove, isTable, type Move, type Table } from './table'

export interface BlackjackView {
  status: 'connecting' | 'waiting' | 'playing' | 'reconnecting' | 'error'
  message: string
  seat: number
  profiles: Profile[]
  game: Game | null
  pending: boolean
  rematch: number[]
}

export interface BlackjackRoom {
  start(): void
  act(action: Action): void
  next(): void
  setProfile(profile: Profile): void
  emote(text: string): void
  leave(): void
}

interface Options {
  code: string
  host: boolean
  profile?: Profile
  onChange(view: BlackjackView): void
  onEmote(seat: number, text: string): void
  openSocket?: OpenSocket
  storage?: Store
}

type Peer = { from: string; heard: number; profile?: Profile }
const fallback = (seat: number): Profile => ({ name: '플레이어' + (seat + 1), avatar: 'shiba' })
const validEmote = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= 24
const STALE = 14_000

export function onlineBlackjack(options: Options): BlackjackRoom {
  const { host, code, onChange, onEmote } = options
  // A tab holds one anonymous host or guest identity. The roster determines its seat number.
  const local = localSeat(code, host ? 0 : 1, options.storage)
  let profile = isProfile(options.profile) ? options.profile : undefined
  const peers = new Map<string, Peer>()
  let table: Table | undefined
  let version = -1
  let stopped = false
  let joined = 0
  let pendingSince = 0
  let waitingFor: Move | undefined
  let dealerTimer: ReturnType<typeof setTimeout> | undefined
  // Bets, joins and votes can arrive together. Fold these into the latest sent state
  // while displaying only server-confirmed snapshots, in websocket order.
  let draft: Table | undefined
  let writes = 0
  let view: BlackjackView = {
    status: 'connecting',
    message: '테이블에 연결 중입니다.',
    seat: host ? 0 : -1,
    profiles: [],
    game: null,
    pending: false,
    rematch: [],
  }

  function update(patch: Partial<BlackjackView>) {
    view = { ...view, ...patch }
    onChange(view)
  }

  function stop(reason?: string) {
    if (stopped) return
    stopped = true
    clearInterval(heartbeat)
    clearTimeout(dealerTimer)
    relay.close()
    if (reason) update({ status: 'error', message: reason, pending: false })
  }

  function write(next: Table) {
    if (!host || !relay.write(next)) return
    draft = next
    writes++
    pendingSince ||= Date.now()
    update({ pending: true })
  }

  function announce() {
    if (joined && table) relay.event({ kind: 'bj.here', id: local.id, profile })
  }

  function scheduleDealer() {
    if (!host || dealerTimer || draft || view.status !== 'playing' || table?.game?.phase !== 'dealer')
      return
    dealerTimer = setTimeout(() => {
      dealerTimer = undefined
      if (table?.game?.phase === 'dealer' && view.status === 'playing' && !draft) {
        write({ ...table, game: dealerStep(table.game) })
      }
    }, 820)
  }

  function refresh() {
    if (!table || !joined || stopped) return
    const { ids, game, rematch } = table
    const seat = ids.indexOf(local.id)
    const missing = ids.some((id, i) => id !== local.id && (host || i === 0) && !peers.has(id))
    const status = seat < 0 ? 'connecting' : missing ? 'reconnecting' : game ? 'playing' : 'waiting'
    const message =
      seat < 0
        ? '참여를 요청했습니다.'
        : missing
          ? '친구의 재접속을 기다리고 있습니다.'
          : game
            ? ''
            : host
              ? '친구가 들어오면 시작할 수 있습니다.'
              : '방장이 게임을 시작할 때까지 기다려 주세요.'
    const profiles = ids.map(
      (id, i) => (id === local.id ? profile : peers.get(id)?.profile) ?? fallback(i),
    )
    update({ seat, profiles, status, message, game, rematch, pending: !!pendingSince })
    scheduleDealer()
  }

  function submit(move: Move) {
    if (!table || view.status !== 'playing' || view.pending || !allowed(table, view.seat, move)) return
    if (host) write(applyMove(table, 0, move))
    else if (relay.event({ kind: 'bj.play', move, deal: table.deal, version })) {
      waitingFor = move
      pendingSince = Date.now()
      update({ pending: true })
    }
  }

  function onEvent(data: unknown, from: string) {
    const current = draft ?? table
    if (!current || !isObject(data)) return
    if (data.kind === 'bj.here') {
      const id = data.id
      if (!isId(id) || id === local.id) return
      const joining = !current.ids.includes(id)
      if (joining && (!host || current.game || current.ids.length >= MAX_PLAYERS)) return
      const previous = peers.get(id)
      const incoming = isProfile(data.profile) ? data.profile : previous?.profile
      peers.set(id, { from, heard: Date.now(), profile: incoming })
      if (joining) {
        write({ ...current, ids: [...current.ids, id] })
        return
      }
      if (previous?.from !== from) announce()
      if (
        previous?.from !== from ||
        previous.profile?.avatar !== incoming?.avatar ||
        previous.profile?.name !== incoming?.name
      )
        refresh()
      return
    }
    const seat = current.ids.findIndex((id) => peers.get(id)?.from === from)
    if (seat < 0) return
    if (data.kind === 'bj.leave') {
      if (seat === 0 || current.game) return stop('참가자가 방을 나가 대전이 종료되었습니다.')
      if (host) write({ ...current, ids: current.ids.filter((_, i) => i !== seat) })
    }
    if (data.kind === 'bj.emote' && validEmote(data.text)) onEmote(seat, data.text)
    if (!host || data.kind !== 'bj.play' || data.deal !== current.deal || view.status !== 'playing')
      return
    const move = data.move
    if (!allowed(current, seat, move)) return
    // A turn action must target the exact state. Concurrent bets and rematch votes
    // are independent per seat, and already checked against this deal.
    if (move !== 'next' && move.type !== 'bet' && (draft || data.version !== version)) return
    write(applyMove(current, seat, move))
  }

  function snapshot(value: unknown, nextVersion: number, from: string | null) {
    const initial = from === null
    if (initial) joined = Date.now()
    else if (nextVersion <= version) return
    version = nextVersion
    if (initial && value === undefined) {
      if (table) return stop('방이 만료되었습니다. 새 방을 만들어 주세요.')
      if (host) write({ kind: 'bj1', ids: [local.id], deal: newId(), game: null, rematch: [] })
      return
    }
    if (!isTable(value)) return stop('블랙잭 방 정보를 확인할 수 없습니다.')
    const [owner] = value.ids
    const seat = value.ids.indexOf(local.id)
    if (host && (seat !== 0 || (!initial && from !== '')))
      return stop('이미 사용 중인 방입니다. 새 방을 만들어 주세요.')
    if (!host) {
      if (seat === 0 || (table && owner !== table.ids[0]))
        return stop('방장이 변경되어 대전을 종료했습니다.')
      if (seat < 0 && value.game) return stop('이미 시작한 게임입니다.')
      if (seat < 0 && value.ids.length >= MAX_PLAYERS) return stop('빈자리가 없습니다.')
      if (seat < 0 && table?.ids.includes(local.id))
        return stop('참여가 만료되었습니다. 방에 다시 입장해 주세요.')
      if (from) {
        const previous = peers.get(owner)
        if (previous && previous.from !== from) return stop('다른 연결이 테이블을 변경했습니다.')
        peers.set(owner, { ...previous, from, heard: Date.now() })
      }
    }
    if (host && writes && --writes === 0) draft = undefined
    if (
      waitingFor &&
      (initial ||
        value.deal !== table?.deal ||
        (waitingFor === 'next'
          ? value.rematch.includes(seat)
          : waitingFor.type !== 'bet' || !!value.game?.players[seat]?.bet))
    )
      waitingFor = undefined
    if (!draft && !waitingFor) pendingSince = 0
    const rosterChanged = table?.ids.join() !== value.ids.join()
    table = value
    for (const id of peers.keys()) if (!(draft ?? table).ids.includes(id)) peers.delete(id)
    refresh()
    if (initial || rosterChanged) announce()
  }

  const relay = connect(
    code,
    {
      snapshot,
      event: onEvent,
      error: stop,
      disconnected() {
        joined = pendingSince = writes = 0
        draft = waitingFor = undefined
        peers.clear()
        update({ status: 'reconnecting', pending: false, message: '릴레이에 다시 연결하고 있습니다.' })
      },
    },
    options.openSocket,
  )
  const heartbeat = setInterval(() => {
    if (!joined) return
    const now = Date.now()
    if (pendingSince && now - pendingSince > 9_000) return relay.reconnect()
    if (
      !host &&
      (!table || view.seat < 0 || !peers.has(table.ids[0])) &&
      now - joined > STALE &&
      !table?.game
    )
      return stop('방장에게 연결할 수 없습니다. 방 코드를 확인해 주세요.')
    for (const [id, peer] of peers) {
      if (now - peer.heard > STALE) peers.delete(id)
    }
    if (table && now - joined > STALE && !draft) {
      const live = table.ids.filter((id, i) => id === local.id || (!host && i > 0) || peers.has(id))
      if (live.length !== table.ids.length) {
        if (host && !table.game) write({ ...table, ids: live })
        else if (view.status !== 'reconnecting') refresh()
      }
    }
    announce()
  }, 3000)
  if (!isRoomCode(code)) stop('방 코드 6자리를 확인해 주세요.')
  else onChange(view)

  return {
    start() {
      if (
        !host ||
        !table ||
        table.game ||
        table.ids.length < 2 ||
        view.pending ||
        view.status !== 'waiting'
      )
        return
      write({ ...table, game: newGame(table.ids.length) })
    },
    act: submit,
    next: () => submit('next'),
    emote(text) {
      if (view.status === 'playing' && validEmote(text)) relay.event({ kind: 'bj.emote', text })
    },
    setProfile(next) {
      if (!isProfile(next)) return
      profile = next
      refresh()
      announce()
    },
    leave() {
      if (!stopped && table) relay.event({ kind: 'bj.leave' })
      local.clear()
      stop()
    },
  }
}
