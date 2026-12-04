import { createRoot } from 'react-dom/client';

import App from './App';
import { ErrorBoundary } from '@/components/error-boundary';
import { applyStoredTheme } from '@/lib/theme';

import './index.css';

applyStoredTheme();

function renderApp() {
  createRoot(document.getElementById('root'), {
    // Keeps caught errors off reportError(), which would raise the dev overlay.
    onCaughtError: (error, errorInfo) => {
      console.error(error, errorInfo.componentStack);
    },
  }).render(
    <ErrorBoundary>
      <App />
    </ErrorBoundary>,
  );
}

function removeStaleServiceWorker() {
  if (!('serviceWorker' in navigator)) {
    renderApp();
    return;
  }

  const reloadMarker = 'unipod:stale-service-worker-reloaded';
  const isStaleWorker = (worker) => (
    worker && ['/mockServiceWorker.js', '/sw.js'].includes(new URL(worker.scriptURL).pathname)
  );
  const controllerIsStale = isStaleWorker(navigator.serviceWorker.controller);
  navigator.serviceWorker.getRegistrations()
    .then((registrations) => {
      const staleRegistrations = registrations.filter((registration) =>
        [registration.active, registration.waiting, registration.installing].some(isStaleWorker));
      if (staleRegistrations.length === 0 && !controllerIsStale) {
        sessionStorage.removeItem(reloadMarker);
        renderApp();
        return;
      }

      return Promise.all(staleRegistrations.map((registration) => registration.unregister()))
        .then(() => {
          if (controllerIsStale && sessionStorage.getItem(reloadMarker) !== '1') {
            sessionStorage.setItem(reloadMarker, '1');
            window.location.reload();
            return;
          }
          sessionStorage.removeItem(reloadMarker);
          renderApp();
        });
    })
    .catch((error) => {
      console.error('Could not remove a stale service worker.', error);
      renderApp();
    });
}

removeStaleServiceWorker();
