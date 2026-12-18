import '@fontsource-variable/geist/wght.css'
import '~/shared/i18n'
import './styles/index.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { sync } from '~/features/sync'

import { App } from './App.tsx'

const container = document.getElementById('root')
if (!container) throw new Error('No root element!')

sync.start()

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
