import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { PageProblem, Safety } from './components/Safety'
import './styles.tokens.css'
import './styles.css'
import './styles.skin.css'
import './styles.blueprint.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Safety fallback={<PageProblem />}>
      <App />
    </Safety>
  </StrictMode>,
)
