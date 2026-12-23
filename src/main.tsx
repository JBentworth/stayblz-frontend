import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { AuthProvider } from './auth';
import './styles.css';
import './themes/dark.css';
import './components/ui/ui.css';
import './design/tokens.css';
import './design/frame.css';
import './confirmation';
import ErrorBoundary from './components/status/ErrorBoundary';
import ConnectionNotice from './components/status/ConnectionNotice';
import { ConfirmProvider } from './components/ui/Confirm';
import PaymentMethodRequired from './components/billing/PaymentMethodRequired';
import { registerServiceWorker } from './pwa';
import { listenForInstall } from './install/installState';
import { startViewportWatch } from './viewport';
import { watchStaleBuild } from './staleBuild';

// Before React starts: the browser can offer "Install app" straight away.
listenForInstall();
// Phones: keep chat, sheets and the tab bar inside the visible area when the keyboard opens and closes.
startViewportWatch();
// After a release, an old tab reloads once instead of failing to open a page.
watchStaleBuild();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <ErrorBoundary standalone>
        <ConfirmProvider>
          <AuthProvider>
            <App />
            <PaymentMethodRequired />
            <ConnectionNotice />
          </AuthProvider>
        </ConfirmProvider>
      </ErrorBoundary>
    </BrowserRouter>
  </React.StrictMode>
);

registerServiceWorker();
