import type { AnyPlugin } from '../../suite/types'
import '../originals/originals.css'
import { collapse } from './collapse'
import { bridge } from './bridge'
import { kingmaker } from './kingmaker'
import { market } from './market'
import { predator, vault } from './simultaneous'
import { SecretScreen, PredatorHelp, VaultHelp } from './SecretScreen'
import './secret.css'

export const plugins: AnyPlugin[] = [
  { ...vault, Screen: SecretScreen, Help: VaultHelp },
  { ...predator, Screen: SecretScreen, Help: PredatorHelp },
  collapse,
  kingmaker,
  market,
  bridge,
]
