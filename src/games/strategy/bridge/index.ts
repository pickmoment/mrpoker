import { engine } from './engine'
import { Screen, Help } from './Screen'
import { ResultDetails } from './Insights'
import './bridge.css'

export const bridge = { ...engine, Screen, Help, ResultDetails }
