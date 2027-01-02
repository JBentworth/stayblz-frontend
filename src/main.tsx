import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { AuthProvider } from './auth';
import './styles.css';
import './themes/dark.css';
import './components/ui/ui.css';
import './confirmation';
import ErrorBoundary from './components/status/ErrorBoundary';
import ConnectionNotice from './components/status/ConnectionNotice';
import UpdateNotice from './components/status/UpdateNotice';
import { ConfirmProvider } from './components/ui/Confirm';
import PaymentMethodRequired from './components/billing/PaymentMethodRequired';
import { registerServiceWorker } from './pwa';
import { listenForInstall } from './install/installState';
import { startViewportWatch } from './viewport';
import { startTabbarPin } from './tabbarPin';
import { stripUpdateCacheBustParam, watchDeployedBuild, watchStaleBuild } from './staleBuild';
import { armAvatarLookups } from './components/account/avatars';
import { afterShellIdle } from './shellIdle';
import { startEdgeWidgetWatch } from './hideEdgeWidgets';

function barnWatchTvOpen() {
  return typeof window !== "undefined" && window.location.pathname === "/tv/barn-watch";
}

// After a cache-busting update reload, keep the address bar clean.
stripUpdateCacheBustParam();
// Before React starts: the browser can offer "Install app" straight away.
listenForInstall();
// Phones: keep chat, sheets and the tab bar inside the visible area when the keyboard opens and closes.
startViewportWatch();
// iPhone: if Safari ever anchors the fixed tab bar to a scrolling box, move it back to the bottom.
startTabbarPin();
// After a release, a missing page file recovers once, then shows the reload screen if it is still missing.
watchStaleBuild();
// Open tabs keep preloaded page files; a later /sw.js check offers Reload when a new build is live.
watchDeployedBuild();
// Third-party edge tabs (for example a clipped AMPLI… widget) must not cover the app.
startEdgeWidgetWatch();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <ErrorBoundary standalone>
        <ConfirmProvider>
          <AuthProvider>
            <App />
            {barnWatchTvOpen() ? null : <PaymentMethodRequired />}
            {barnWatchTvOpen() ? null : <ConnectionNotice />}
            {barnWatchTvOpen() ? null : <UpdateNotice />}
          </AuthProvider>
        </ConfirmProvider>
      </ErrorBoundary>
    </BrowserRouter>
  </React.StrictMode>
);

registerServiceWorker();
// Profile pictures can wait until the current page has painted.
if (typeof window !== "undefined") {
  window.requestAnimationFrame(() => {
    afterShellIdle(() => armAvatarLookups(), 1200);
  });
}
