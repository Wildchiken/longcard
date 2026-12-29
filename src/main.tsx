import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/base.css'
import './styles/parts.css'
import './styles/layout.css'
import './styles/writing.css'
import './styles/picture.css'
import './styles/tools.css'
import './styles/book.css'
import { App } from './ui/App'
import { Broken, ErrorBoundary } from './ui/ErrorBoundary'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary instead={(again) => <Broken again={again} />}>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)
