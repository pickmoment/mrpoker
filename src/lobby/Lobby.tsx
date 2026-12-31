import { useState, type CSSProperties } from 'react'
import {
  Bomb,
  Vault,
  Castle,
  PawPrint,
  TrendingUp,
  BrickWall,
  ChartNoAxesCombined,
  Crown,
  Drama,
  Gavel,
  Heart,
  Play,
  ShieldCheck,
  Swords,
  Trophy,
  UsersRound,
  Zap,
} from 'lucide-react'
import { catalog, groups, ids } from '../suite/catalog'
import type { PluginId } from '../suite/types'
import { CardFace } from '../games/blackjack/ui/Deck'
import back from '../art/back.svg'
import { Chips } from '../table/Chips'
import './lobby.css'

const emblems = {
  blackjack: '21',
  seven: '7',
  badugi: <ShieldCheck />,
  onecard: '1',
  survival: <Heart />,
  bluff: <Drama />,
  bomb: <Bomb />,
  highlow: <ChartNoAxesCombined />,
  baccarat: '9',
  duel: <Swords />,
  auction: <Gavel />,
  bigtwo: <Crown />,
  speed: <Zap />,
  vault: <Vault />,
  collapse: <BrickWall />,
  kingmaker: <Castle />,
  predator: <PawPrint />,
  market: <TrendingUp />,
  bridge: <UsersRound />,
  indian: null,
  holdem: null,
}

function Illustration({ id }: { id: PluginId }) {
  const { cards } = catalog[id]
  return (
    <div className="illustration" aria-hidden>
      <div className="rays" />
      <div className="artwork">
        {cards.map((rank, i) => (
          <div className={'poster-card ' + (i ? 'second' : 'first')} key={i}>
            {rank ? (
              <CardFace
                card={{ rank, suit: i ? (id === 'indian' ? 'H' : 'S') : id === 'seven' ? 'D' : 'H' }}
              />
            ) : (
              <img className="card-cover" src={back} alt="" />
            )}
          </div>
        ))}
        {emblems[id] ? (
          <span className="poster-emblem">{emblems[id]}</span>
        ) : (
          <Chips pot={id === 'indian' ? 400 : 780} />
        )}
        <i className="float-chip" />
        {[1, 2, 3, 4, 5].map((i) => (
          <b className={'shine spark' + i} key={i} />
        ))}
      </div>
    </div>
  )
}

interface Props {
  play: (game: PluginId) => void
  friends: (game: PluginId) => void
  records: () => void
}

export function Lobby({ play, friends, records }: Props) {
  const [category, setCategory] = useState(0)
  const available = ids.filter((id) => category === 0 || catalog[id].group === category)
  return (
    <section className="hall">
      <div className="hall-inner">
        <div className="hall-top">
          <h1>
            게임 선택 <span>{available.length}</span>
          </h1>
          <div className="hall-tabs" role="group" aria-label="게임 분류">
            {groups.map((group, index) => (
              <button key={group} aria-pressed={category === index} onClick={() => setCategory(index)}>
                {group}
              </button>
            ))}
          </div>
          <button className="hall-records" onClick={records}>
            <Trophy size={17} />내 기록
          </button>
        </div>
        <div className="posters">
          {available.map((id) => {
            const { name, hue, description, min, max } = catalog[id]
            return (
              <article
                className={'poster art-' + id}
                key={id}
                aria-label={name}
                style={{ '--h': hue } as CSSProperties}
              >
                <span className="capacity">
                  <UsersRound size={14} />
                  {min === max ? max : min + '~' + max}인
                </span>
                <Illustration id={id} />
                <div className="poster-copy">
                  <h2>{name}</h2>
                  <p>{description}</p>
                </div>
                <div className="poster-choices">
                  <button className="solo" onClick={() => play(id)} aria-label={name + ' 연습'}>
                    <Play fill="currentColor" />
                    연습
                  </button>
                  <button onClick={() => friends(id)} aria-label={name + ' 친구 대전'}>
                    <UsersRound />
                    친구 대전
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      </div>
    </section>
  )
}
