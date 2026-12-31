import { useState } from 'react'
import { Check, Heart, RotateCw, Sparkles, Gavel } from 'lucide-react'
import { survival } from './survival'
import { duel, suggest } from './duel'
import { auction, priority } from './auction'
import { Amount, Clock, Peers, Rank, Row, Table, useSelection, useCue, type Props } from './common'
import { rankPoker } from '../poker/rank'
import { leaders, type Card } from './shared'
import type { Profile } from '../../profile'
import { portraits } from '../../profile/images'

function ShowHands({
  hands,
  profiles,
  lost = [],
  balance,
}: {
  hands: Card[][]
  profiles: Profile[]
  lost?: number[]
  balance?: number[]
}) {
  const lineup = hands
    .flatMap((cards, i) => (cards.length ? [{ i, cards, rank: rankPoker(cards) }] : []))
    .sort((a, b) => b.rank.value - a.rank.value || (balance ? balance[b.i] - balance[a.i] : 0))
  return (
    <div className="orig-hands">
      {lineup.map(({ i, cards, rank }, place) => (
        <div
          key={i}
          className={lost.includes(i) ? 'orig-lost' : ''}
          style={{ animationDelay: place * 0.07 + 's' }}
        >
          <span>
            <img src={portraits[profiles[i].avatar]} alt="" />
            {profiles[i].name}
          </span>
          <Row small cards={cards} slots={5} />
          <b>
            {lost.includes(i) ? '−1 ♥ ' : ''}
            {rank.label}
          </b>
        </div>
      ))}
    </div>
  )
}

export function SurvivalScreen(props: Props<typeof survival>) {
  return <Exchange key={props.view.round} {...props} />
}
function Exchange({ view: v, seat, profiles, send, disabled }: Props<typeof survival>) {
  const { chosen, toggle } = useSelection(v.maxSwap)
  const playing = seat >= 0 && v.hands[seat].length > 0
  const active = playing && !v.lost && !v.submitted[seat]
  useCue(v.lost?.length, 'flip')
  const peers = (
    <Peers
      profiles={profiles}
      seat={seat}
      submitted={v.lost ? undefined : v.submitted}
      details={v.lives.map((n) =>
        n ? (
          <>
            <Heart size={13} fill="#fa6670" color="#fa6670" />
            {n}
          </>
        ) : (
          '탈락'
        ),
      )}
      alert={v.lives.flatMap((n, i) => (n === 1 ? [i] : []))}
    />
  )
  const title = v.lost ? 'SHOWDOWN' : v.lives.filter(Boolean).length === 2 ? 'FINAL TWO' : 'SURVIVAL'
  return (
    <Table
      title={title}
      players={peers}
      buttons={
        active && (
          <button
            className="orig-gold"
            disabled={disabled}
            onClick={() => send({ type: 'swap', cards: chosen })}
          >
            {chosen.length ? (
              <>
                <RotateCw /> {chosen.length}장 교환
              </>
            ) : (
              <>
                <Check /> 그대로 유지
              </>
            )}
          </button>
        )
      }
    >
      {v.lost ? (
        <>
          <strong className="orig-call">
            {v.lost.length === 0
              ? '동률 · 생명 유지'
              : v.lost.some((i) => !v.lives[i])
                ? '탈락자 발생'
                : '최저 족보 · 생명 −1'}
          </strong>
          <ShowHands profiles={profiles} hands={v.hands} lost={v.lost} />
        </>
      ) : (
        <>
          <Clock deadline={v.deadline} seconds={v.seconds} />
          <div className="orig-status">
            {playing
              ? active
                ? '교환할 카드를 선택하세요'
                : v.swaps[seat] + '장 교환 확정'
              : seat === -1
                ? '교환 진행 중'
                : '탈락 · 남은 승부를 관전하세요'}
          </div>
          <Row
            cards={playing ? v.hands[seat] : []}
            slots={5}
            faceDown
            selected={chosen}
            pick={active && !disabled ? toggle : undefined}
          />
          {playing && <Rank cards={v.hands[seat]} />}
          <span className="orig-note">
            {active
              ? '최대 ' + v.maxSwap + '장 · 시간이 끝나면 미확정 패는 그대로 유지합니다.'
              : '다른 참가자의 선택을 기다립니다.'}
          </span>
        </>
      )}
    </Table>
  )
}

export function DuelScreen({ view: v, seat, profiles, send, disabled }: Props<typeof duel>) {
  const { chosen, toggle, set } = useSelection(5)
  const active = v.mine.length === 10
  const selected = v.mine.filter((_, i) => chosen.includes(i))
  const rest = v.mine.filter((_, i) => !chosen.includes(i))
  const boards = v.extra.length ? v.extra : v.rows.map((rows) => rows[v.opened - 1] ?? [])
  const top = v.opened ? leaders(boards.map((h) => rankPoker(h).value)) : []
  useCue(v.extra.length ? 3 : v.opened || undefined, 'flip')
  return (
    <Table
      title="POKER DUEL"
      players={
        <Peers
          profiles={profiles}
          seat={seat}
          details={v.points.map((n) => n + '승')}
          submitted={!v.opened ? v.submitted : undefined}
        />
      }
      buttons={
        active && (
          <>
            <button disabled={disabled} onClick={() => set(suggest(v.mine))}>
              <Sparkles />
              추천 배치
            </button>
            <button
              disabled={chosen.length !== 5 || disabled}
              className="orig-gold"
              onClick={() => send({ type: 'choose', cards: chosen })}
            >
              패 확정 {chosen.length}/5
            </button>
          </>
        )
      }
    >
      {active ? (
        <>
          <div className="orig-status">첫 번째 패로 쓸 카드 5장을 고르세요</div>
          <div className="orig-duel-pick">
            <Row cards={v.mine.slice(0, 5)} selected={chosen} pick={disabled ? undefined : toggle} />
            <Row
              cards={v.mine.slice(5)}
              selected={chosen.map((i) => i - 5)}
              pick={disabled ? undefined : (i) => toggle(i + 5)}
            />
          </div>
          <div className="orig-hints">
            <span>
              첫 패 {selected.length === 5 ? <Rank cards={selected} /> : selected.length + '장'}
            </span>
            <span>둘째 패 {rest.length === 5 ? <Rank cards={rest} /> : rest.length + '장'}</span>
          </div>
        </>
      ) : !v.opened ? (
        <>
          <div className="orig-status">상대의 패 배치를 기다리는 중</div>
          {[0, 1].map((i) => (
            <Row key={i} cards={v.rows[seat]?.[i] ?? []} slots={5} faceDown />
          ))}
        </>
      ) : (
        <>
          <div className="orig-call">
            {v.extra.length ? '연장전' : v.opened === 1 ? '첫 번째 패' : '두 번째 패'} ·{' '}
            {top.length > 1 ? '무승부' : profiles[top[0]].name + ' 승'}
          </div>
          <div className="orig-vs">
            {boards.map((hand, i) => (
              <div key={i}>
                <strong>{profiles[i].name}</strong>
                <Row cards={hand} />
                <Rank cards={hand} />
              </div>
            ))}
          </div>
          {v.done && (
            <div className="orig-note">
              {[0, 1].map((n) => (
                <span key={n}>
                  {' '}
                  {n + 1}차 · {v.rows.map((rows) => rankPoker(rows[n]).label).join(' vs ')}{' '}
                </span>
              ))}
            </div>
          )}
        </>
      )}
    </Table>
  )
}

export function AuctionScreen(props: Props<typeof auction>) {
  return <Lot key={props.view.lot} {...props} />
}
function Lot({ view: v, seat, profiles, disabled, send }: Props<typeof auction>) {
  const mine = v.hands[seat]
  const balance = v.balance[seat] || 0
  const [amount, change] = useState(Math.floor(balance / Math.max(1, 5 - (mine?.length ?? 0))))
  const awarded = v.winner >= 0
  const active = seat >= 0 && !v.submitted[seat] && !awarded
  useCue(awarded ? v.lot : undefined, 'chips')
  if (v.done)
    return (
      <Table title="FINAL HANDS">
        <div className="orig-call">경매 종료 · 최종 족보</div>
        <ShowHands hands={v.hands} profiles={profiles} balance={v.balance} />
        <div className="orig-note">
          남은 칩 {profiles.map((p, i) => p.name + ' ' + v.balance[i]).join(' · ')}
        </div>
      </Table>
    )
  const current = priority(v)
  const first = v.hands
    .map((_, i) => (i + current) % profiles.length)
    .find((i) => v.hands[i].length < 5)!
  return (
    <Table
      title={'LOT ' + String(v.lot).padStart(2, '0') + ' / ' + profiles.length * 5}
      players={
        <Peers
          seat={seat}
          profiles={profiles}
          submitted={!awarded ? v.submitted : undefined}
          details={v.hands.map((h, i) =>
            awarded ? (v.bids[i] || 0) + '칩 입찰' : h.length + '장 · ' + v.balance[i] + '칩',
          )}
        />
      }
      buttons={
        active && (
          <button
            className="orig-gold"
            disabled={disabled}
            onClick={() => send({ type: 'bid', amount })}
          >
            <Gavel /> {amount}칩 입찰
          </button>
        )
      }
    >
      <div className="orig-lot">
        <Row cards={[v.sale]} />
        <div>
          <div className="orig-status">
            {awarded
              ? profiles[v.winner].name + ' 낙찰'
              : active
                ? '비공개 입찰'
                : mine && mine.length === 5
                  ? '다섯 장 완성'
                  : seat === -1
                    ? '입찰 진행 중'
                    : v.bids[seat] + '칩 입찰 완료'}
          </div>
          <span className="orig-note">
            {awarded ? v.bids[v.winner] + '칩' : '동점 우선권 · ' + profiles[first].name}
          </span>
        </div>
      </div>
      <div className="orig-racks">
        {v.hands.map((cards, i) => (
          <div key={i} className={v.winner === i ? 'orig-awarded' : seat === i ? 'orig-self' : ''}>
            <b>{i === seat ? '내 패' : profiles[i].name}</b>
            <Row cards={cards} slots={5} small />
          </div>
        ))}
      </div>
      {active && <Amount min={0} max={balance} amount={amount} change={change} label="입찰" />}
    </Table>
  )
}
