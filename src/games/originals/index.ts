import type { AnyPlugin } from '../../suite/types'
import { survival } from './survival'
import { duel } from './duel'
import { auction } from './auction'
import { highlow } from './highlow'
import { baccarat } from './baccarat'
import { SurvivalScreen, DuelScreen, AuctionScreen } from './pokerScreens'
import { HighLowScreen, BaccaratScreen } from './casinoScreens'
import { SurvivalHelp, DuelHelp, AuctionHelp, HighLowHelp, BaccaratHelp } from './help'
import './originals.css'
export const plugins: AnyPlugin[] = [
  { ...survival, Screen: SurvivalScreen, Help: SurvivalHelp },
  { ...duel, Screen: DuelScreen, Help: DuelHelp },
  { ...auction, Screen: AuctionScreen, Help: AuctionHelp },
  { ...highlow, Screen: HighLowScreen, Help: HighLowHelp },
  { ...baccarat, Screen: BaccaratScreen, Help: BaccaratHelp },
]
