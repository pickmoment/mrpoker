import { lazy, Suspense, useEffect, useState } from 'react'
import { CircleHelp, Settings, Volume2, VolumeX, LogOut, KeyRound } from 'lucide-react'
import mark from '../art/mark.svg'
import { Panels, type titles } from '../ui/Panels'
import { Friends } from '../ui/Rooms'
import { useSettings } from './useSettings'
import { audio } from '../audio'
import { loadProfile, saveProfile, type Profile } from '../profile'
import { portraits } from '../profile/images'
import { ProfileEditor } from '../ui/ProfileEditor'
import { games, readRoute, routeHash, type GameId, type Route } from './routes'
import { Lobby } from '../lobby/Lobby'

import { isGameId } from '../suite/catalog'
import { PracticeDialog } from '../suite/Setup'
import '../styles/suite.css'
const Session = lazy(() => import('../suite/Session'))
const Records = lazy(() => import('../suite/Records'))
const gamesUI = {
  indian: lazy(() => import('../games/indian')),
  blackjack: lazy(() => import('../games/blackjack')),
}
type Panel = keyof typeof titles | 'join' | 'profile' | 'help' | GameId

export function App() {
  const { settings, toggle, theme, selectTheme } = useSettings()
  const [profile, setProfile] = useState(loadProfile)
  const [route, setRoute] = useState(() => readRoute())
  const [panel, show] = useState<Panel | null>(null)
  const close = () => show(null)
  const edit = () => show('profile')
  const [practice, setPractice] = useState<GameId | null>(null)
  const [records, setRecords] = useState(false)
  const [current, setCurrent] = useState<GameId>()
  const [toolbar, setToolbar] = useState<HTMLDivElement | null>(null)
  const active = current ?? route?.game
  const legacy = route?.entry && !route.entry.code.startsWith('X')
  const Game = legacy ? gamesUI[route.game === 'blackjack' ? 'blackjack' : 'indian'] : Session
  useEffect(() => {
    const sync = () => {
      close()
      setCurrent(undefined)
      setPractice(null)
      setRecords(false)
      setRoute(readRoute())
    }
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])
  useEffect(() => {
    document.title = 'Mr.Poker · ' + (active ? games[active] : '게임 로비')
  }, [active])
  function go(next: Route | null) {
    close()
    audio.play('tap')
    const entry = next?.entry
    history.replaceState(
      entry?.host
        ? { hostCode: entry.code }
        : next?.config
          ? { practice: { game: next.game, ...next.config } }
          : {},
      '',
      next ? routeHash(next) : location.pathname + location.search,
    )
    setCurrent(undefined)
    setPractice(null)
    setRecords(false)
    setRoute(next)
  }
  const exit = () => go(null)
  function apply(next: Profile) {
    setProfile(next)
    const persisted = saveProfile(next)
    if (persisted) close()
    return persisted
  }
  return (
    <main
      className={
        (active ?? 'lobby') + (route && !legacy ? ' suite' : '') + (settings.motion ? '' : ' still')
      }
      data-felt={theme.felt}
      data-back={theme.back}
      onPointerDownCapture={() => audio.unlock()}
      onKeyDownCapture={() => audio.unlock()}
    >
      <header>
        <div className="brand">
          <img src={mark} alt="" />
          Mr.<span>Poker</span>
        </div>
        {route && (
          <>
            <h1>{games[active!]}</h1>
            <span className="mode">
              <i />
              {route.entry?.code ??
                (route.game === 'blackjack' && !((route.config?.count ?? 1) > 1)
                  ? '싱글 플레이'
                  : 'AI 연습전')}
            </span>
            {!legacy && <div className="suite-slot" ref={setToolbar} />}
          </>
        )}
        <nav>
          {!route && (
            <button className="lobby-profile" onClick={edit} aria-label="내 프로필 수정">
              <img src={portraits[profile.avatar]} alt="" />
              <span>{profile.name}</span>
            </button>
          )}
          {route && (
            <button className="icon" aria-label="게임 규칙" onClick={() => show('help')}>
              <CircleHelp />
            </button>
          )}
          <button
            className="icon volume"
            aria-label={settings.sound ? '효과음 끄기' : '효과음 켜기'}
            onClick={() => toggle('sound')}
          >
            {settings.sound ? <Volume2 /> : <VolumeX />}
          </button>
          <button className="icon" aria-label="설정" onClick={() => show('settings')}>
            <Settings />
          </button>
          {route ? (
            <button className="friends" onClick={() => show('exit')}>
              <LogOut />
              나가기
            </button>
          ) : (
            <button className="friends" onClick={() => show('join')}>
              <KeyRound />
              코드로 참여
            </button>
          )}
        </nav>
      </header>
      {route ? (
        <Suspense
          fallback={
            <div className="loading" role="status">
              테이블 준비 중…
            </div>
          }
        >
          <Game
            toolbar={toolbar}
            key={routeHash(route)}
            game={route.game}
            config={route.config}
            onGame={setCurrent}
            entry={route.entry}
            profile={profile}
            edit={edit}
            exit={exit}
            help={panel === 'help'}
            close={close}
          />
        </Suspense>
      ) : (
        <Lobby play={setPractice} friends={show} records={() => setRecords(true)} />
      )}

      {practice && (
        <PracticeDialog
          game={practice}
          close={() => setPractice(null)}
          play={(config) => go({ game: practice, entry: null, config })}
        />
      )}
      {records && (
        <Suspense>
          <Records close={() => setRecords(false)} />
        </Suspense>
      )}
      {panel === 'profile' ? (
        <ProfileEditor {...{ profile, apply, close }} />
      ) : panel === 'join' || isGameId(panel) ? (
        <Friends game={panel === 'join' ? null : panel} close={close} enter={go} />
      ) : (
        panel &&
        panel !== 'help' && (
          <Panels
            {...{ panel, close, settings, toggle, theme, selectTheme, exit, profile, edit }}
            online={!!route?.entry}
            playing={!!route}
          />
        )
      )}
    </main>
  )
}
