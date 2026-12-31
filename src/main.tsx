import { createRoot } from 'react-dom/client'
import { App } from './app/App'
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css'
import './styles/base.css'
import './styles/table.css'
import './styles/actions.css'
import './styles/dialogs.css'
import './styles/motion.css'
import './styles/profile.css'

createRoot(document.getElementById('root')!).render(<App />)
