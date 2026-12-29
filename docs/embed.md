# Embed a data app

Import framework-neutral host APIs from `@altertable/data-app-embed`. For React
hosts, see [React embedding](react-embed.md). Neither embedding entry requires the
app UI stylesheet.

## Sources

`attachDataAppBridge()` in source mode owns iframe loading, sandbox policy, startup timeout, and
message delivery. The host supplies an iframe and a validated message dispatcher:

```ts
import { attachDataAppBridge } from '@altertable/data-app-embed';

// ... iframe and authorized router
const host = attachDataAppBridge({
  iframe,
  source: { type: 'url', url: 'https://apps.example.com/report' },
  onMessage: router.dispatch,
});
```

The host defines `iframe` and `router`; see [message contracts](#message-routes).
Call `host.dispose()` before replacing the source or retrying. A URL source requires HTTP(S)
and a different origin from its host. The source bridge adds `__altertable_parent` to the
app URL. An app loaded by URL must install a transport to its configured,
trusted parent origin using the [client API](client.md#iframe-transport).
The query parameter alone does not establish trust.

A bundle source has this shape:

```ts
const source = {
  type: 'bundle' as const,
  javascript: bundle.javascript,
};
```

Omit `bootstrapUrl` to load the SDK's packaged bootstrap as a `data:` document.
This supports MCP hosts that permit opaque child frames but block remote frame
URLs. The SDK embeds the exact host origin and applies a CSP that prohibits
direct network access. Data requests go through the host's dispatcher.

Supply an HTTP(S) `bootstrapUrl` to use an externally served trusted bootstrap,
such as the [Worker asset](worker.md).

Supply a self-contained JavaScript bundle; first link bundles that use the
[shared runtime](#shared-runtime). Bundle mode uses an opaque
`sandbox="allow-scripts"` frame; both modes use `referrerPolicy="no-referrer"`.

## Shared runtime

To keep React and the SDK out of each app bundle, change both the bundler and the
host. Before deploying the bundler change, serve the runtime and update every
host to link bundles. Hosts that do not link bundles cannot run the new ones.

In the bundler, with esbuild, put this plugin before plugins that handle every
import:

```ts
import { dataAppRuntimePlugin } from '@altertable/data-app-runtime/esbuild';
import { build } from 'esbuild';

await build({
  // ...
  bundle: true,
  define: { 'process.env.NODE_ENV': '"production"' },
  jsx: 'automatic',
  plugins: [dataAppRuntimePlugin()],
});
```

With other bundlers, apply all of `dataAppBundleOptions`. For example, with Bun:

```ts
import { dataAppBundleOptions } from '@altertable/data-app-runtime/bundler';

await Bun.build({
  // ...
  target: 'browser',
  define: { 'process.env.NODE_ENV': '"production"' },
  jsx: { runtime: 'automatic', development: false },
  ...dataAppBundleOptions,
});
```

In Rolldown, `external` is an input option; the rest are output options. Without
the esbuild plugin, use static imports for shared modules. Importing a subpath
the runtime does not provide can fail when the app starts.

Save `dataAppRuntimeVersion` from `@altertable/data-app-runtime/bundler` with
each bundle you build this way. Always load a bundle with its saved version, even
after upgrading the package. Self-contained bundles have no runtime version.

Serve each version's `dist/index.js` at a URL the host can fetch. For example,
proxy `/data-app-runtimes/<version>/index.js` to
`https://cdn.jsdelivr.net/npm/@altertable/data-app-runtime@<version>/dist/index.js`:

- Accept only exact versions, and keep each one available while bundles use it.
- Serve successful responses with
  `Cache-Control: public, max-age=31536000, immutable`. Pass error statuses
  through without that header.
- Allow CORS if the URL's origin differs from the host's.
- Use a source you trust. The host does not check the script's integrity.

In the host, link each bundle that has a runtime version before passing it to the
bridge. Pass self-contained bundles unchanged:

```ts
import { linkDataAppBundle } from '@altertable/data-app-embed';

const javascript = bundle.runtimeVersion
  ? await linkDataAppBundle({
      javascript: bundle.javascript,
      runtimeUrl: `https://app.example.com/data-app-runtimes/${bundle.runtimeVersion}/index.js`,
    })
  : bundle.javascript;
const source = { type: 'bundle' as const, javascript };
```

## Trusted bootstrap

For Cloudflare hosting, upload the [Worker asset](worker.md). It includes the
bootstrap HTML and security policy; deployments supply the runtime domain and
trusted parent origins through bindings.

For other hosts that own their HTML and security policy, bundle this initializer
into the bootstrap document before any app code:

```ts
import { startDataAppBootstrap } from '@altertable/data-app-embed';

const dispose = startDataAppBootstrap({
  parentOrigin: 'https://host.example.com',
});
```

The bootstrap URL is trusted executable code: it receives the app script and
session token. Its hosting service must enforce its CSP. The bridge cannot impose
CSP on a remote response. A starting policy for self-contained scripts and styles
is `default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline';
img-src data: blob:; connect-src 'none'; base-uri 'none'; form-action 'none'`.
The initializer installs the transport before evaluating app code. Non-React
apps attach [navigation](client.md#app-navigation) separately.

## Delivery and navigation

For an already loaded, host-owned iframe, supply
`connection: { type: 'origin', origin }` or `{ type: 'opaque', token }` with
`onMessage`. The host then owns loading and sandbox policy. Use source mode for
bundle loading and session setup.

`createNavigationHandler({ window, reservedSearchParams })` handles the shared
`navigation:update` route using browser history. Reserved host query parameters
survive app changes. Supply your own handler when integrating a framework router.
Host Back/Forward events publish opaque host state through the bridge. The app's
optional navigation adapter interprets search/hash and synchronizes controls;
opaque apps keep that state in memory rather than modifying their document URL.

## Focused widget states

Open `?_widget=event-log` to render the visualization declared with
`view.content(..., { id: 'event-log' })`. For hosted bundles, pass the query
through the navigation adapter. The query also accepts the selected view’s
filters and a theme override (`_theme=light` or `_theme=dark`).

Use a borderless, full-width, [content-sized iframe](#content-sizing) and
set the capture viewport to the desired layout width. Subscribe to
`onWidgetCaptureChange` on `attachDataAppBridge()` or `<DataAppBridge>`.
Capture the iframe or its wrapper when the active frame reports `ready` for
the requested `widgetId`. The callback reports the fitted `height` in CSS pixels.

Wait through `loading` with a timeout. Clear readiness on `undefined` and
end the capture attempt on `empty`, `error`, or `invalid-target`.

Inside the app document, the focused `<main>` exposes `data-widget-state`
and, for a valid target, `data-focused-widget`.

## External links

Register the external link route to let apps request HTTPS navigation without
relaxing the iframe sandbox:

```ts
import { createExternalLinkHandler } from '@altertable/data-app-embed';
import {
  createMessageRouter,
  openExternalLinkRoute,
} from '@altertable/data-app/contract';

const router = createMessageRouter(
  { 'navigation:openExternal': openExternalLinkRoute },
  {
    'navigation:openExternal': createExternalLinkHandler({
      allowedOrigins: ['https://example.com'],
    }),
  }
);
// Pass router.dispatch as the bridge's onMessage handler.
```

To use an existing modifier-based host navigation helper, register it directly:

```ts
const openExternalLink = createExternalLinkHandler({
  navigate: navigateNewWindowOrTab,
});
// Register openExternalLink for navigation:openExternal in the host router.
```

Here `navigateNewWindowOrTab` is the host's `(url, event)` navigation helper.
Use the frontend helper, not the app-side bridge client with the same name.

Choose permitted origins according to the host's data policy: URLs can carry app
data, and the initial origin check does not constrain redirects at the destination.

## Open in Query

Every widget with evidence has a menu with its description, **Explore**, and
**Copy SQL**. A host with a query editor can add **Open in Query**: register the
route and set `openQuery` in the [presentation](#parent-presentation).

```ts
import {
  createMessageRouter,
  inlineQueryParameters,
  openQueryRoute,
} from '@altertable/data-app/contract';

const router = createMessageRouter(
  { 'query:open': openQueryRoute },
  {
    async 'query:open'({ queryId, params }) {
      const { sql } = findRegisteredQuery(queryId);
      await openQueryEditor(inlineQueryParameters(sql, params));
      return null;
    },
  }
);
// Pass presentation={{ surface: 'embedded', theme, openQuery: true }}.
```

The message names a registered query and never carries SQL, so look the statement up
and reject unknown IDs. `inlineQueryParameters` writes the widget's filter values into
the statement, so it runs without parameters.

## Status and diagnostics

`onStatusChange` receives `connecting`, `connected`, `ready`, `failed`, or
`disconnected`. `connected` means transport initialization; `ready` means a URL
client acknowledged initialization or a bundle script finished evaluation. It
does not mean asynchronous data queries finished. Script errors report `failed`.
The source bridge's `startupTimeoutMs` defaults to 30 seconds.

Use `onDiagnostic` or `logger` to inspect delivery and failures. With a
`logger`, SDK warnings and uncaught app errors go to it instead of the iframe's
console. Handler failures that the app sees only as a failed request reach the
`logger` with their cause, or the host's console without one. Diagnostics omit
tokens and payloads. Handlers must authorize every data request; message
validation and iframe isolation do not grant data access.

## Message routes

Message contracts describe the payloads allowed between an embedded app and its
host. Share these contracts with the app; keep handlers and authorization in the
host/server.

Name routes `{scope}:{action}`, for example `data:query` or `navigation:update`.

```ts
import { createNavigationHandler } from '@altertable/data-app-embed';
import {
  createMessageRouter,
  defineMessageRoute,
  navigationUpdateRoute,
} from '@altertable/data-app/contract';

function parseString(value: unknown) {
  if (typeof value !== 'string') throw new Error('Expected a string.');
  return value;
}

const routes = {
  'demo:echo': defineMessageRoute({ input: parseString, output: parseString }),
  'navigation:update': navigationUpdateRoute,
};
const router = createMessageRouter(routes, {
  'demo:echo': value => value,
  'navigation:update': createNavigationHandler(),
});
```

`router.dispatch()` validates route input and output. Use `MessageRoutingError`
for intentional public failures. The app never sees other handler errors; they
go to the bridge's `logger`, as does a `MessageRoutingError`'s `cause`.

Use `registeredQueryRoute` for data requests, or `dataAppRoutes` for the shared
registered-query and navigation contracts. Handlers must resolve IDs against
the saved app, authorize data access, and enforce backend query limits.

## Registered query route

Hosts serving browser-owned operations register `registeredQueryRoute`:

```ts
import {
  createMessageRouter,
  registeredQueryRoute,
} from '@altertable/data-app/contract';

const router = createMessageRouter(
  { 'data:query': registeredQueryRoute },
  {
    'data:query': async (
      { queryId, params, limit, forceRefresh = false },
      { signal }
    ) =>
      runRegisteredQueryForCurrentViewer({
        queryId,
        params,
        limit,
        forceRefresh,
        signal,
      }),
  }
);
// Supply router.dispatch as the shell's onMessage handler.
```

The host resolves `queryId` against the app's saved `defineDataApp({ queries })`
registry and runs that SQL with the supplied parameter values. It must enforce
viewer permissions, maximum rows, execution time, concurrency, and response size.
The route carries `{ queryId, limit, params?, forceRefresh? }` and returns column
metadata and row arrays. A host may cache results for up to the query's saved
`maxAge`, or its own default when the query has none. Return a cached result with
`cachedAt`, the ISO time it was computed. `forceRefresh: true` must run the query
again and update the cache; a host without a cache can ignore it. See
`RegisteredQueryInput` and `QueryResult` in the
[API reference](../REFERENCE.md). Unknown IDs must fail before execution.

## Parent presentation

The parent declares where the iframe is mounted and owns its resolved theme:

```ts
// ... iframe and authorized router
const host = attachDataAppBridge({
  iframe,
  source: { type: 'url', url: 'https://apps.example.com/report' },
  presentation: { surface: 'embedded', theme: 'dark' },
  onMessage: router.dispatch,
});

// Update presentation without replacing the iframe or its bridge session.
host.setPresentation({ surface: 'embedded', theme: 'light' });
```

Use `surface: 'embedded'` when the parent supplies page chrome and
`'standalone'` when the app supplies it. Resolve the parent theme to `'light'` or
`'dark'`. React `<DataApp>` applies presentation automatically: embedded surfaces
hide the header, footer, and page toolbar, and offer its actions to the parent
through [page actions](#page-actions). Updates do not reload the iframe.
Call `host.setPresentation(undefined)` to restore standalone defaults.

The parent also owns annotation mode whenever the app shows no toolbar, as on
embedded surfaces: set `annotations.active` (omitted means inactive) and handle
the `annotation:mode` route.

### Page actions

An embedded app shows no toolbar. It offers its page actions to the parent,
which renders the controls and runs them through the bridge:

```ts
// ... iframe, authorized router, and refreshButton
const host = attachDataAppBridge({
  iframe,
  source: { type: 'url', url: 'https://apps.example.com/report' },
  presentation: { surface: 'embedded', theme: 'light' },
  onActionsChange(actions) {
    refreshButton.hidden = !actions.refresh;
    refreshButton.disabled = actions.refresh?.refreshing ?? true;
  },
  onMessage: router.dispatch,
});

refreshButton.onclick = () => host.runAction({ type: 'refresh' });
```

`onActionsChange` receives the complete `DataAppActions` on every change. Render
only the keys present:

| Offered state                                                             | Run                               | Notes                                                                                                                                                                                                                       |
| ------------------------------------------------------------------------- | --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `refresh: { refreshing, cancellable, updatedAt?, updatedAtIsReference? }` | `refresh`, `cancelRefresh`        | Cancel only while `refreshing` and `cancellable`. Show `updatedAt`, the ISO time of the shown data, beside it: as an age, such as “Updated 5 minutes ago”, or with `updatedAtIsReference` as a time, such as “As of 10:00”. |
| `exportCsv: { enabled, tables }`                                          | `exportCsv` with optional `table` | Omit `table` to export every dataset, as a ZIP when there are several.                                                                                                                                                      |
| `aboutData: { enabled }`                                                  | `aboutData`                       | Opens the data inspector in the frame.                                                                                                                                                                                      |

Running `aboutData` moves focus into the frame. The app ignores actions it
does not currently offer. While the app reconnects, actions reset to `{}`
and `runAction()` does nothing.

### Content sizing

By default the parent sizes the iframe and the app scrolls inside it. Set
`sizing: 'content'` when the parent page should scroll instead, as in a details
panel that stacks the app with other content:

```ts
host.setPresentation({
  surface: 'embedded',
  theme: 'light',
  sizing: 'content',
});
```

React `<DataApp>` supports content sizing automatically; framework-neutral apps
call `bridge.supportContentSizing()`. Keep iframe flex/grid stretching and
`max-height` constraints off so the reported height can apply. Keep app document
and body heights automatic.

If sizing fails to settle, the bridge restores frame scrolling. Toggle sizing or
reload to retry. Switching to `'frame'` or disposing restores the authored height.

For shared diagnostic reports, bounded agent repair and the in-flow banner, see
[App diagnostics and repair](diagnostics.md).
