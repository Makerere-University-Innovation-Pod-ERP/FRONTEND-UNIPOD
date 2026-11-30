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

function removeStaleMockWorker() {
  if (!('serviceWorker' in navigator)) {
    renderApp();
    return;
  }

  const reloadMarker = 'unipod:stale-mock-worker-reloaded';
  const isMockWorker = (worker) => (
    worker && new URL(worker.scriptURL).pathname === '/mockServiceWorker.js'
  );
  const controllerIsMock = isMockWorker(navigator.serviceWorker.controller);
  navigator.serviceWorker.getRegistrations()
    .then((registrations) => {
      const staleRegistrations = registrations.filter((registration) =>
        [registration.active, registration.waiting, registration.installing].some(isMockWorker));
      if (staleRegistrations.length === 0 && !controllerIsMock) {
        sessionStorage.removeItem(reloadMarker);
        renderApp();
        return;
      }

      return Promise.all(staleRegistrations.map((registration) => registration.unregister()))
        .then(() => {
          if (controllerIsMock && sessionStorage.getItem(reloadMarker) !== '1') {
            sessionStorage.setItem(reloadMarker, '1');
            window.location.reload();
            return;
          }
          sessionStorage.removeItem(reloadMarker);
          renderApp();
        });
    })
    .catch((error) => {
      console.error('Could not remove a stale mock service worker.', error);
      renderApp();
    });
}

removeStaleMockWorker();
