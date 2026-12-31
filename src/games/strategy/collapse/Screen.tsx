import { useState } from 'react'
import { Dices, LockKeyhole, ShieldCheck } from 'lucide-react'
import { Peers, Row, Table, useCue, type Props } from '../../originals/common'
import { seats } from '../../originals/shared'
import { PlayPiles } from '../PlayPiles'
import { earned, engine, gambleOdds, LIMIT, preview, ROUNDS, solo } from './engine'
import './collapse.css'

const effects = { S: '다음 상대 봉쇄', H: '보험 적용', D: '점수 2배', C: '탑 철거' }

function Tower({ height, target }: { height: number; target: number }) {
  const level = Math.min(LIMIT, height)
  return (
    <svg className="cl-tower" viewBox="0 0 152 172" aria-hidden="true">
      <ellipse cx="76" cy="148" rx="72" ry="18" fill="#02151666" />
      <path d="M11 131 76 116 141 131V141L76 157 11 141Z" fill="#442a26" />
      <path d="M11 131 76 116 141 131 76 147Z" fill="#d5a35a" />
      <path
        d="M26 12 76 1 126 12 76 23Z M26 12V132M126 12V132M76 23V143"
        stroke="#dbfff087"
        strokeDasharray="4 4"
        fill="none"
      />
      {[10, 20, 30].map((mark) => (
        <g key={mark} transform={'translate(0 ' + (132 - mark * 4) + ')'}>
          <path d="M16 0H26" stroke="#dbfff0" />
          <text x="0" y="4" fontSize="12" fontWeight="800" fill="#dbfff0">
            {mark}
          </text>
        </g>
      ))}
      {seats(LIMIT, (i) => (
        <g
          key={i}
          transform={'translate(0 ' + (130 - i * 4) + ')'}
          opacity={i < Math.min(level, target) ? 1 : i < Math.max(level, target) ? 0.42 : 0}
        >
          <path
            d="M26 0 76 -11 126 0 76 11Z"
            fill={i < 18 ? '#baffdd' : i < 24 ? '#ffeb96' : '#ffb289'}
          />
          <path d="M26 0 76 11V15L26 4Z" fill={i < 18 ? '#50d7a2' : i < 24 ? '#ffbc43' : '#ff7353'} />
          <path d="M76 11 126 0V4L76 15Z" fill={i < 18 ? '#168478' : i < 24 ? '#b4751e' : '#b53535'} />
          <path d="M26 3.5 76 14.5 126 3.5" fill="none" stroke="#0b322c55" />
        </g>
      ))}
    </svg>
  )
}

export function Screen(props: Props<typeof engine>) {
  return <Round key={props.view.round} {...props} />
}
function Round({ view: v, profiles, seat, disabled, send }: Props<typeof engine>) {
  const [pick, select] = useState(-1)
  const me = v.players[seat]
  const done = v.turn < 0
  const active = !done && v.turn === seat && !disabled
  const chosen = active ? v.hand[pick] : undefined
  const next = chosen && preview(v.height, chosen)
  const busted = v.height > LIMIT
  const danger = next !== undefined && next.height > LIMIT
  const last = solo(v.players)
  const chance = Math.round(gambleOdds(v).chance * 100)
  useCue(v.height >= 24 && !done ? v.height : undefined, 'heartbeat')

  const peers = (
    <Peers
      seat={seat}
      actor={v.lastActor}
      profiles={profiles}
      submitted={v.players.map((p) => p.escaped)}
      details={v.players.map((p, i) => (
        <span className={i === v.turn ? 'cl-turn' : ''}>
          {p.total}점 +{done ? earned(p) : p.points}
          {p.insured && !p.escaped && <ShieldCheck size={14} aria-label="보험" />}
          {v.locked && v.turn === i && <LockKeyhole size={13} aria-label="탈출 봉쇄" />}
        </span>
      ))}
    />
  )

  const buttons = !done && me && !me.escaped && (
    <>
      <button disabled={!active || v.locked} onClick={() => send({ type: 'escape' })}>
        {v.locked && v.turn === seat ? (
          <>
            <LockKeyhole />
            봉쇄
          </>
        ) : (
          '탈출 ' + me.points + '점'
        )}
      </button>
      <button
        disabled={!active || !chosen}
        className={danger ? 'orig-red' : 'orig-gold'}
        onClick={() => {
          select(-1)
          send({ type: 'build', index: pick })
        }}
      >
        {danger ? '붕괴 감수' : next ? '건설 +' + next.points : '건설'}
      </button>
      <button
        disabled={!active || me.gambled}
        className="cl-gamble"
        onClick={() => {
          select(-1)
          send({ type: 'gamble' })
        }}
      >
        <span>
          <Dices size={17} /> 도박
        </span>
        <small>{me.gambled ? '사용 완료' : '성공 ' + chance + '% · 2배'}</small>
      </button>
    </>
  )
  return (
    <div className="cl-game">
      <Table title={'COLLAPSE · ' + v.round + ' / ' + ROUNDS} players={peers} buttons={buttons}>
        <div className={'cl-board' + (busted ? ' cl-bust' : '')}>
          <Tower height={v.height} target={next?.height ?? v.height} />
          <div>
            <b>{busted ? '탑 붕괴' : v.height === LIMIT ? '한계 도달' : '공용 탑 높이'}</b>
            <div className="cl-level" data-risk={v.height >= 24}>
              <strong>{v.height}</strong> / {LIMIT}
            </div>
            <span>{busted ? '탈출 · 보험만 정산' : '여유 ' + (LIMIT - v.height) + '칸'}</span>
          </div>
        </div>
        <PlayPiles game="collapse" plays={v.plays} profiles={profiles} seat={seat} />
        {done ? (
          <div className="orig-call">
            {busted ? '붕괴' : '전원 탈출'}
            {me && ' · 내 누적 ' + (me.total + earned(me)) + '점'}
          </div>
        ) : (
          <>
            <div className="orig-status">
              {v.turn === seat ? '내 차례' : profiles[v.turn].name + ' 차례'}
              {v.locked && ' · 탈출 봉쇄'}
              {last && ' · 마지막 행동'}
            </div>
            {me && !me.escaped ? (
              <>
                <Row
                  cards={v.hand}
                  selected={[pick]}
                  pick={active ? (i) => select(pick === i ? -1 : i) : undefined}
                />
                <div className={'cl-preview' + (danger ? ' cl-warning' : '')} role="status">
                  {next && chosen ? (
                    <>
                      탑 {v.height} → {next.height} ·{' '}
                      {danger
                        ? '붕괴 시 ' + earned(me) + '점만 확보'
                        : (chosen.suit === 'S' && last ? '자동 탈출' : effects[chosen.suit]) +
                          ' · +' +
                          next.points +
                          '점'}
                    </>
                  ) : (
                    '♠ 봉쇄　♥ 보험　♦ 2배　♣ 철거'
                  )}
                </div>
                <span className="orig-note">
                  {next
                    ? !danger && (last || v.hand.length === 1)
                      ? '건설 후 ' + (me.points + next.points) + '점 자동 확정'
                      : '다른 카드를 누르면 선택을 바꿀 수 있어요'
                    : active
                      ? '카드를 눌러 건설 결과를 확인하세요'
                      : '다른 사람의 선택을 기다리는 중'}
                </span>
              </>
            ) : (
              <div className="orig-rank">{me ? '탈출 완료 · ' + me.points + '점 확보' : '관전 중'}</div>
            )}
          </>
        )}
      </Table>
    </div>
  )
}

export function Help() {
  return (
    <div className="rules">
      <b>공용 탑은 30까지, 점수는 각자</b>
      <p>
        라운드마다 새로 섞은 카드 5장을 받습니다. 차례가 오면 건설, 도박, 탈출 중 하나를 고르세요. 이름
        아래는 지난 라운드까지의 누적 점수와 이번 점수입니다. 선은 매번 한 자리씩 옮기고, 5라운드 누적
        1위가 우승합니다. 동점이면 공동 우승입니다.
      </p>
      <b>건설 · 카드 한 장 선택</b>
      <p>
        탑 아래에서 최근 행동을 왼쪽부터 확인하세요. 금색 테두리는 직전 행동입니다. 누르면 전체 기록과
        탑 높이, 개인 득점이 보입니다.
      </p>
      <p>카드 숫자만큼 탑이 높아지고 본인만 점수를 얻습니다. A는 1, J·Q·K는 11·12·13입니다.</p>
      <p>
        ♠ 다음 상대는 한 차례 탈출 금지
        <br />♥ 붕괴 시 내 임시 점수의 절반 보전 (버림, 중복 불가)
        <br />♦ 내 점수만 2배
        <br />♣ 탑 높이를 숫자만큼 낮추고 점수는 획득 (최저 0)
      </p>
      <b>도박 · 한 라운드에 한 번</b>
      <p>
        손패 대신 덱 맨 위 한 장을 즉시 사용합니다. 무늬 효과와 함께 점수가 2배가 됩니다. ♦는 4배입니다.
        성공 확률은 내 손패와 공개된 카드를 제외한 추정치입니다.
      </p>
      <b>탈출과 붕괴</b>
      <p>
        탈출하면 탑 높이는 그대로 두고 이번 점수를 확정합니다. 손패를 다 쓰거나 마지막 한 명이 한 번
        행동하면 자동 탈출합니다.
      </p>
      <p>
        탑이 30을 넘으면 즉시 라운드가 끝납니다. 마지막 카드는 점수와 효과가 없고, 아직 탈출하지 못한
        사람은 보험 보전분 외의 이번 점수를 잃습니다.
      </p>
    </div>
  )
}
