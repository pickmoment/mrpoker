import { act, isAction, isCard, isGame, newGame, nextHand, settle } from '../game'
import type { Action, Card, Game, Seat } from '../game'
import { isRoomCode, localSeat, newId } from './local'
import type { Store } from './local'
import { connect, isId, isObject } from './transport'
import type { OpenSocket } from './transport'
import { isProfile, type Profile } from '../profile'

export { createRoomCode, isRoomCode } from './local'
export { PROGRAM_ID } from './transport'

export interface RoomView {
  status: 'connecting' | 'waiting' | 'playing' | 'reconnecting' | 'error'
  message: string
  seat: Seat
  game: Game | null
  opponentCard: Card | null
  opponentProfile?: Profile
  rematch?: Seat[]
  pending: boolean
}

export interface Room {
  act(action: Action): void
  next(): void
  emote(text: string): void
  setProfile?(profile: Profile): void
  leave(): void
}

interface Options {
  code: string
  host: boolean
  onChange(view: RoomView): void
  onEmote(text: string): void
  openSocket?: OpenSocket
  storage?: Store
}

type Table = { host: string; guest: string | null; deal: string; game: Game | null; vote?: Seat }

function isTable(value: unknown): value is Table {
  if (!isObject(value) || !isId(value.host) || !isId(value.deal)) return false
  if (value.vote !== undefined && value.vote !== 0 && value.vote !== 1) return false
  if (value.guest === null) return value.game === null
  return isId(value.guest) && value.guest !== value.host && isGame(value.game)
}

function validEmote(text: unknown): text is string {
  return typeof text === 'string' && text.length > 0 && text.length <= 24
}

export function onlineRoom(options: Options): Room {
  const { code, host, onChange, onEmote } = options
  const seat: Seat = host ? 0 : 1
  const local = localSeat(code, seat, options.storage)
  let table: Table | undefined
  let version = -1
  let peer = ''
  let profile: Profile | undefined
  let guestVote = ''
  let heard = 0
  let pendingSince = 0
  let joined = 0
  let stopped = false
  let view: RoomView = {
    status: 'connecting',
    message: '테이블에 연결 중입니다.',
    seat,
    pending: false,
    game: null,
    opponentCard: null,
  }

  function update(patch: Partial<RoomView>) {
    view = { ...view, ...patch }
    onChange(view)
  }

  function stop(reason?: string) {
    if (stopped) return
    stopped = true
    clearInterval(heartbeat)
    relay.close()
    if (reason) update({ status: 'error', pending: false, message: reason })
  }

  function markPending(sent: boolean) {
    if (!sent) return
    pendingSince = Date.now()
    update({ pending: true })
  }

  function write(value: Table) {
    markPending(relay.write(value))
  }

  function announce() {
    // Only after betting closes may the guest disclose the host's rank.
    const rank = !host && view.game?.phase === 'reveal' ? view.opponentCard : undefined
    relay.event({
      kind: 'here',
      id: local.id,
      version,
      rank,
      profile: table?.game ? profile : undefined,
      rematch: guestVote && table?.deal === guestVote ? guestVote : undefined,
    })
  }

  function play(actor: Seat, action: unknown) {
    const game = table?.game
    if (!table || !game || view.pending || view.status !== 'playing') return
    let next: Game
    const advance = action === 'next'
    if (advance && game.phase === 'result' && game.stacks.includes(0)) {
      if (table.vote === actor) return
      if (!host) {
        guestVote = table.deal
        announce()
        return
      }
      if (table.vote === undefined) return write({ ...table, vote: actor })
    }
    try {
      if (advance) next = nextHand(game)
      else if (isAction(action)) next = act(game, actor, action)
      else return
    } catch {
      return
    } // A late or invalid request cannot advance the game.
    if (host) write({ ...table, vote: undefined, deal: advance ? newId() : table.deal, game: next })
    else markPending(relay.event({ kind: 'play', version, action }))
  }

  function onEvent(data: unknown, from: string) {
    if (!table || !isObject(data)) return
    if (data.kind === 'here') {
      if (!isId(data.id) || data.id === local.id) return
      if (host && !table.guest) {
        if (view.pending) return
        peer = from
        heard = Date.now()
        write({ ...table, guest: data.id, game: newGame() })
        return
      }
      if (data.id !== (host ? table.guest : table.host)) return
      if (
        isProfile(data.profile) &&
        (view.opponentProfile?.name !== data.profile.name ||
          view.opponentProfile.avatar !== data.profile.avatar)
      ) {
        update({ opponentProfile: data.profile })
      }
      const changed = peer !== from
      peer = from
      heard = Date.now()
      if (changed) announce()
      if (table.game && view.status !== 'playing') update({ status: 'playing', message: '' })
      if (
        host &&
        data.rematch === table.deal &&
        table.game?.phase === 'result' &&
        table.game.stacks.includes(0)
      )
        play(1, 'next')
      if (
        host &&
        table.game?.phase === 'reveal' &&
        !view.pending &&
        version === data.version &&
        isCard(data.rank) &&
        isCard(view.opponentCard)
      ) {
        write({ ...table, game: settle(table.game, [data.rank, view.opponentCard]) })
      }
      return
    }
    if (peer !== from) return
    heard = Date.now()
    if (data.kind === 'leave') stop('친구가 방을 나갔습니다.')
    if (data.kind === 'emote' && validEmote(data.text)) onEmote(data.text)
    if (data.kind === 'play' && host && data.version === version) play(1, data.action)
  }

  function snapshot(value: unknown, nextVersion: number, from: string | null) {
    const initial = from === null
    if (initial) joined = Date.now()
    else if (nextVersion <= version) return
    version = nextVersion
    if (initial && value === undefined) {
      if (table) return stop('방이 만료되었습니다. 새 방을 만들어 주세요.')
      if (host) write({ host: local.id, guest: null, deal: newId(), game: null })
      return
    }
    if (!isTable(value)) return stop('이 방의 게임 정보를 읽을 수 없습니다.')
    if (host && (value.host !== local.id || (!initial && from !== ''))) {
      return stop('이미 사용 중인 방입니다. 새 방을 만들어 주세요.')
    }
    if (!host) {
      if (value.guest && value.guest !== local.id) return stop('이미 두 명이 참가한 방입니다.')
      if (table && table.host !== value.host) return stop('방장이 변경되어 게임을 종료했습니다.')
      if (from) {
        if (peer && from !== peer) return stop('다른 연결이 테이블을 변경했습니다.')
        peer = from
        heard = Date.now()
      }
    }
    table = value
    pendingSince = 0
    const { game, deal } = table
    const opponentCard = game ? (game.cards?.[1 - seat] ?? local.rankFor(deal)) : null
    const status = !game ? 'waiting' : peer ? 'playing' : 'reconnecting'
    const message = !game
      ? '친구의 입장을 기다리고 있습니다.'
      : peer
        ? ''
        : '친구의 연결을 기다리고 있습니다.'
    if (guestVote !== deal) guestVote = ''
    update({
      status,
      message,
      game,
      opponentCard,
      pending: false,
      rematch: value.vote === undefined ? [] : [value.vote],
    })
    announce()
  }

  const relay = connect(
    code,
    {
      snapshot,
      event: onEvent,
      error: stop,
      disconnected() {
        joined = heard = pendingSince = 0
        peer = ''
        update({ status: 'reconnecting', pending: false, message: '릴레이에 다시 연결하고 있습니다.' })
      },
    },
    options.openSocket,
  )
  const heartbeat = setInterval(() => {
    if (!joined) return
    const now = Date.now()
    if (pendingSince && now - pendingSince > 9000) return relay.reconnect()
    if (!host && !table?.game && now - joined > 9000)
      return stop('방장에게 연결할 수 없습니다. 코드를 확인해 주세요.')
    if (peer && now - heard > 14000) {
      peer = ''
      if (table?.game) update({ status: 'reconnecting', message: '친구의 연결을 기다리고 있습니다.' })
    }
    announce()
  }, 3000)
  if (!isRoomCode(code)) stop('방 코드는 영문 대문자와 숫자 6자리입니다.')
  else onChange(view)
  return {
    act: (action) => play(seat, action),
    next: () => play(seat, 'next'),
    setProfile(next) {
      if (!isProfile(next)) return
      profile = next
      if (table?.game) announce()
    },
    emote(text) {
      if (view.status === 'playing' && validEmote(text)) relay.event({ kind: 'emote', text })
    },
    leave() {
      if (!stopped && table) relay.event({ kind: 'leave' })
      if (table) local.clear()
      stop()
    },
  }
}
