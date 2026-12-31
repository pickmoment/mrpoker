import { type ReactNode, type CSSProperties, useEffect, useState } from 'react'
import { Minus, Plus, Check } from 'lucide-react'
import { CardFace } from '../blackjack/ui/Deck'
import back from '../../art/back.svg'
import { Chip } from '../../table/Chips'
import { portraits } from '../../profile/images'
import type { Profile } from '../../profile'
import type { GameProps, Plugin } from '../../suite/types'
import { rankPoker } from '../poker/rank'
import { audio, type Cue } from '../../audio'
import { cardText, seats, type Card } from './shared'

export type Props<P> =
  P extends Omit<Plugin<infer _S, infer V, infer A>, 'Screen' | 'Help'> ? GameProps<V, A> : never

export function Table({
  title,
  children,
  buttons,
  players,
}: {
  title: string
  children: ReactNode
  buttons?: ReactNode
  players?: ReactNode
}) {
  return (
    <div className="orig">
      <section className="table orig-felt">
        <div className="rail">
          <div className="inlay" />
        </div>
        <div className="orig-inner">
          <div className="orig-title">
            <i />
            {title}
            <i />
          </div>
          {players}
          {children}
        </div>
      </section>
      {buttons && <footer className="orig-buttons">{buttons}</footer>}
    </div>
  )
}
export function Peers({
  profiles,
  seat,
  submitted,
  actor,
  details,
  alert,
}: {
  profiles: Profile[]
  seat: number
  submitted?: boolean[]
  actor?: number
  details: ReactNode[]
  alert?: number[]
}) {
  return (
    <div className="orig-peers">
      {profiles.map((p, i) => (
        <div
          key={i}
          data-acted={i === actor || undefined}
          className={alert?.includes(i) ? 'orig-alert' : seat === i ? 'orig-self' : ''}
        >
          <img alt="" src={portraits[p.avatar]} />
          <div>
            <b title={p.name}>{p.name}</b>
            <span>{details[i]}</span>
          </div>
          {submitted?.[i] && <Check size={14} aria-label="완료" />}
        </div>
      ))}
    </div>
  )
}

export function useCue(token: string | number | undefined, sound: Cue) {
  useEffect(() => {
    if (token !== undefined) audio.play(sound)
  }, [token, sound])
}

export function Row({
  cards,
  selected = [],
  pick,
  slots = 0,
  faceDown = false,
  small = false,
}: {
  cards: Card[]
  selected?: number[]
  pick?: (i: number) => void
  slots?: number
  faceDown?: boolean
  small?: boolean
}) {
  return (
    <div className={'orig-row' + (small ? ' orig-mini' : '')}>
      {seats(Math.max(slots, cards.length), (i) => {
        const c = cards[i]
        const style = { '--i': i } as CSSProperties
        if (!c)
          return (
            <div key={i} style={style} className="orig-void">
              {faceDown && <img src={back} alt="비공개" className="card-cover" />}
            </div>
          )
        const key = cardText(c)
        if (small)
          return (
            <div
              key={key}
              style={style}
              className="orig-card"
              data-red={c.suit === 'H' || c.suit === 'D'}
            >
              {key.slice(0, -1)}
              <br />
              {key.slice(-1)}
            </div>
          )
        if (pick)
          return (
            <button
              key={key}
              style={style}
              className="orig-card"
              aria-label={key}
              aria-pressed={selected.includes(i)}
              onClick={() => {
                audio.play('tap')
                pick(i)
              }}
            >
              <CardFace card={c} />
              {selected.includes(i) && <Check size={19} />}
            </button>
          )
        return (
          <div key={key} style={style} className="orig-card">
            <CardFace card={c} />
          </div>
        )
      })}
    </div>
  )
}

export function Rank({ cards }: { cards: Card[] }) {
  const rank = rankPoker(cards)
  return <strong className={'orig-rank' + (rank.category > 3 ? ' orig-rare' : '')}>{rank.label}</strong>
}

export function Amount({
  min,
  max,
  step = 1,
  amount,
  change,
  label,
}: {
  min: number
  max: number
  step?: number
  amount: number
  change: (n: number) => void
  label: string
}) {
  const lower = Math.ceil(amount / step) * step - step
  return (
    <div className="orig-amount">
      <button
        aria-label={label + ' 줄이기'}
        disabled={amount <= min}
        onClick={() => change(Math.max(min, lower))}
      >
        <Minus />
      </button>
      <div>
        <span>
          <Chip />
          {label}
          <b>{amount.toLocaleString()}</b>
        </span>
        <input
          type="range"
          aria-label={label}
          min={min}
          max={max}
          value={amount}
          disabled={min === max}
          onChange={(e) => {
            const n = Number(e.target.value)
            change(n === max ? max : Math.max(min, Math.min(max, Math.round(n / step) * step)))
          }}
        />
      </div>
      <button
        aria-label={label + ' 늘리기'}
        disabled={amount >= max}
        onClick={() => change(Math.min(max, amount + step))}
      >
        <Plus />
      </button>
      <button className="orig-max" onClick={() => change(max)}>
        올인
      </button>
    </div>
  )
}

export function useSelection(limit: number) {
  const [chosen, set] = useState<number[]>([])
  function toggle(i: number) {
    if (chosen.includes(i)) set(chosen.filter((n) => n !== i))
    else if (chosen.length < limit) set([...chosen, i])
  }
  return { chosen, set, toggle }
}
export function Clock({ deadline, seconds }: { deadline: number; seconds: number }) {
  const [now, update] = useState(Date.now)
  useEffect(() => {
    const timer = window.setInterval(() => update(Date.now()), 100)
    return () => window.clearInterval(timer)
  }, [])
  const ms = Math.min(Math.max(0, deadline - now), seconds * 1000)
  return (
    <div className={'orig-clock' + (ms < 3500 ? ' orig-late' : '')}>
      <progress max={seconds * 1000} value={ms} />
      <b>{Math.ceil(ms / 1000)}초</b>
    </div>
  )
}
