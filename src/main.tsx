import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { StoreProvider } from './state/store'
import App from './App'
import { W2Provider } from './workflow2/store'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <StoreProvider>
      <W2Provider>
        <App />
      </W2Provider>
    </StoreProvider>
  </StrictMode>,
)
