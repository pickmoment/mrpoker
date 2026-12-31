import type { Frame } from './desk'
import type { IndianView } from './classicEngines'
import type { Game as Blackjack } from '../games/blackjack/engine'
import type { View as Party } from '../games/party/model'
import { short } from '../games/party/cards'
import { nameOf, type View as Poker } from '../games/poker/model'
import type { AuctionView } from '../games/originals/auction'
import type { BaccaratView } from '../games/originals/baccarat'

type PublicEvent = { text: string; seat?: number }
export interface Activity {
  frame: Frame
  events: PublicEvent[]
  action?: PublicEvent
}

// Only describe public actions. Submitted choices and private cards stay out of the log.
function describe(frame: Frame, previous?: Frame): Activity['events'] {
  const { info, game, view } = frame
  if (!info) return []
  const { label, result } = info
  if (game === 'bridge') {
    const { lastActor } = view as { lastActor: number }
    if (result) return [{ text: result.detail }]
    return [lastActor < 0 ? { text: label } : { seat: lastActor, text: label }]
  }
  if (game === 'holdem' || game === 'seven' || game === 'badugi') {
    const v = view as Poker
    const prev = previous?.view as Poker | undefined
    const events: Activity['events'] = []
    if (v.lastActor >= 0 && prev?.phase !== 'runout' && (prev || !result)) {
      events.push({ seat: v.lastActor, text: v.lastAction })
    }
    if (prev?.stage !== v.stage || prev?.phase !== v.phase) {
      const betting = v.phase === 'bet' && (v.mode !== 'badugi' || v.stage > 0)
      const phase = v.phase === 'runout' ? ' · 올인 공개' : betting ? ' · 베팅' : ''
      events.push({ text: result?.detail ?? nameOf(v) + phase })
    }
    return events
  }
  if (game === 'kingmaker' || game === 'collapse' || game === 'market') {
    const { lastActor, label: lastPlay } = view as { lastActor: number; label?: string }
    const actions: Activity['events'] = []
    if (lastActor >= 0) actions.push({ seat: lastActor, text: lastPlay ?? label })
    if (result || lastActor < 0) actions.push({ text: result?.detail ?? label })
    return actions
  }
  if (game === 'onecard' || game === 'bigtwo' || game === 'bomb') {
    const v = view as Party
    const prior = (previous?.view as Party | undefined)?.table
    const actions: PublicEvent[] = []
    if (v.lastActor >= 0 && (prior || game !== 'bomb')) {
      const played = game !== 'bomb' && prior && v.table.some((card, i) => card !== prior[i])
      const cards = played ? v.table.map(short).join(' ') + ' · ' : ''
      const move =
        game === 'bigtwo' && prior?.length && !v.table.length
          ? '패스 · 새 판'
          : label.replace(/^\d+번 /, '')
      actions.push({ seat: v.lastActor, text: cards + move })
    }
    if (result || !actions.length) actions.push({ text: result?.detail ?? label })
    return actions
  }
  if (
    previous &&
    (game === 'vault' ||
      game === 'predator' ||
      game === 'auction' ||
      game === 'survival' ||
      game === 'duel' ||
      game === 'baccarat' ||
      game === 'highlow')
  ) {
    // A ready marker is public. Never read the underlying choice or infer an actor on timeout.
    const { submitted } = view as { submitted: boolean[] }
    const prior = (previous.view as { submitted: boolean[] }).submitted
    const seat = submitted.findIndex((ready, i) => ready && !prior[i])
    if (seat >= 0 && !submitted.every(Boolean)) {
      if (game === 'survival') return [{ seat, text: label }]
      const verb = {
        vault: '비밀 제출',
        predator: '비밀 제출',
        auction: '입찰 완료',
        duel: '제출 완료',
        baccarat: '베팅 완료',
        highlow: '예측 확정',
      }[game]
      return [{ seat, text: verb + ' · ' + submitted.filter(Boolean).length + '/' + submitted.length }]
    }
  }
  if (result) return [{ text: result.detail }]
  if (game === 'vault' || game === 'predator') return [{ text: label }]
  if (game === 'indian') {
    const { game: g } = view as IndianView
    return [{ seat: g.last?.seat, text: label }]
  }
  if (game === 'blackjack') {
    const v = view as Blackjack
    const prev = previous?.view as Blackjack | undefined
    if (prev?.phase === 'betting') {
      const seat = v.players.findIndex((p, i) => p.bet && !prev.players[i].bet)
      if (seat >= 0) return [{ seat, text: '베팅 ' + v.players[seat].bet }]
    }
    if (prev?.phase === 'playing') {
      const seat = prev.turn
      const before = prev.players[seat].hands
      const after = v.players[seat].hands
      const hand = prev.hand
      const text =
        after.length > before.length
          ? '스플릿'
          : after[hand].bet > before[hand].bet
            ? '더블'
            : after[hand].cards.length > before[hand].cards.length
              ? '히트'
              : '스탠드'
      return [{ seat, text }]
    }
    return [{ text: v.phase === 'dealer' ? '딜러 · ' + v.dealer.length + '장' : label }]
  }
  if (
    game === 'auction' ||
    game === 'duel' ||
    game === 'survival' ||
    game === 'highlow' ||
    game === 'baccarat'
  ) {
    if (game === 'auction' && (view as AuctionView).winner >= 0)
      return [{ seat: (view as AuctionView).winner, text: label }]
    if (game === 'baccarat') {
      const { dealing, player, banker } = view as BaccaratView
      if (dealing) return [{ text: '플레이어 ' + player.length + '장 · 뱅커 ' + banker.length + '장' }]
    }
    const { submitted } = view as { submitted: boolean[] }
    return [
      {
        text:
          label +
          (game === 'survival' || submitted.every(Boolean)
            ? ''
            : ' · ' + submitted.filter(Boolean).length + '/' + submitted.length),
      },
    ]
  }
  const v = view as Party
  if (game === 'bluff') {
    if (v.deadline && v.accepted.length) return [{ seat: v.lastActor, text: '믿기' }]
    if (!v.deadline) return [{ text: label }]
  }
  if (v.lastActor < 0) return [{ text: label }]
  return [{ seat: v.lastActor, text: label.replace(/^\d+번 /, '') }]
}

export function recordActivity(previous: Activity | undefined, frame: Frame): Activity {
  const last = previous?.frame
  const same = last?.match === frame.match && last.info?.round === frame.info?.round
  const events = same && previous ? previous.events : []
  if (!frame.info || (same && last.step === frame.step))
    return { frame, events, action: same ? previous?.action : undefined }
  const added = describe(frame, same && last.step + 1 === frame.step ? last : undefined)
  return {
    frame,
    action: added.find((e) => e.seat !== undefined),
    events: [...added.reverse(), ...events].slice(0, 60),
  }
}
