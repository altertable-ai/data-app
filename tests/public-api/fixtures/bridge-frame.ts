import {
  createMessageClient,
  createIframeTransport,
  createDataAppNavigation,
} from '@altertable/data-app/client';

import { bridgeRoutes } from '@/tests/public-api/fixtures/bridge-routes';
const params = new URLSearchParams(window.location.search);
const bridge = createIframeTransport({
  timeoutMs: params.has('timeout') ? 1000 : 10000,
  parentOrigin:
    document.documentElement.dataset.parentOrigin ?? window.location.origin,
});
if (params.has('legacy-actions')) {
  // A pre-0.85 frame may still be deployed when its host upgrades.
  const legacyActions = {
    presentStory: { enabled: true, presenting: false },
    refresh: { refreshing: false, cancellable: false },
    exportCsv: { enabled: true, tables: ['Sales'] },
    aboutData: { enabled: true },
  };
  bridge.setActions(legacyActions);
}
const navigation = createDataAppNavigation({ bridge });
const messages = createMessageClient(bridgeRoutes, bridge.request);
const result = document.getElementById('result')!;
const location = document.getElementById('location')!;
const log = document.createElement('button');
log.textContent = 'Write logs';
log.addEventListener('click', () => {
  bridge.logger.log('plain');
  bridge.logger.info(() => ['completed', { rows: 3 }]);
  bridge.logger.warn('slow');
  bridge.logger.error('failed');
});
document.body.append(log);
const badLogs = document.createElement('button');
badLogs.textContent = 'Write failing logs';
badLogs.addEventListener('click', () => {
  bridge.logger.log(() => {
    throw new Error('Failed lazy argument');
  });
  bridge.logger.log(document.body);
  result.textContent = 'App continued after logging';
});
document.body.append(badLogs);

function showLocation() {
  location.textContent = window.location.search + window.location.hash;
}

window.addEventListener('popstate', showLocation);
document.getElementById('query')!.addEventListener('click', () => {
  void messages.request('test:echo', { period: 'last-7' }).then(response => {
    result.textContent = JSON.stringify(response);
  });
});
const broken = document.createElement('button');
broken.textContent = 'Broken query';
broken.addEventListener('click', () => {
  void messages.request('test:echo', { period: 'broken' }).catch(error => {
    result.textContent = error.message;
  });
});
document.body.append(broken);
document.getElementById('filter')!.addEventListener('click', () => {
  window.history.pushState(null, '', '?period=last-7#daily');
  navigation.publish('push');
  showLocation();
});
for (const id of ['query', 'filter'])
  (document.getElementById(id) as HTMLButtonElement).disabled = false;
showLocation();

let controller: AbortController;
for (const action of [
  'Concurrent queries',
  'Wait for query',
  'Cancel query',
  'Flood queries',
  'Dispose transport',
]) {
  const button = document.createElement('button');
  button.textContent = action;
  button.addEventListener('click', () => {
    const result = document.getElementById('result')!;
    if (action === 'Dispose transport') {
      bridge.dispose();
      return;
    }
    if (action === 'Cancel query') {
      controller.abort();
      return;
    }
    if (action === 'Flood queries') {
      controller = new AbortController();
      void Promise.all(
        Array.from({ length: 200 }, () =>
          messages
            .request('test:wait', 1, { signal: controller.signal })
            .catch(error =>
              error.name === 'AbortError' ? error.name : error.code
            )
        )
      ).then(values => {
        result.textContent = JSON.stringify(values);
      });
      return;
    }
    if (action === 'Concurrent queries') {
      void Promise.all(
        Array.from({ length: 50 }, (_, index) =>
          messages.request('test:echo', { period: String(index) })
        )
      ).then(values => {
        result.textContent = JSON.stringify(values);
      });
      return;
    }
    controller = new AbortController();
    void messages
      .request('test:wait', 1, { signal: controller.signal })
      .catch(error => {
        result.textContent =
          error.name === 'AbortError' ? error.name : (error.code ?? error.name);
      });
  });
  document.body.append(button);
}
