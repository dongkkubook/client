import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { loadLogin } from './api/access'
import App from './app/App'
import { listenForLogin, returnFromLogin } from './native/loginWindow'
import './styles/index.css'

const show = () => createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
)

if (!returnFromLogin()) {
  listenForLogin()
  void loadLogin().then(show)
}
