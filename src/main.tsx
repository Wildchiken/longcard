import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css'
import { App } from './ui/App'
import { Broken, ErrorBoundary } from './ui/ErrorBoundary'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary instead={(again) => <Broken again={again} />}>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)
