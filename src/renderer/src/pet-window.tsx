import './components/pet/window/pet-window.css'
import { createRoot } from 'react-dom/client'
import { LOOK_APP_NAME } from './components/looks/look-app-name'
import { ignoreAnimationIterationEvents } from './app-shell/startup/ignore-animation-iteration-events'
import { PetWindowRoot } from './components/pet/window/PetWindowRoot'

document.title = document.title.replace('Orca', LOOK_APP_NAME)
const root = document.getElementById('root')
if (!root) {
  throw new Error('Pet window root element not found.')
}
ignoreAnimationIterationEvents()
createRoot(root).render(<PetWindowRoot />)
