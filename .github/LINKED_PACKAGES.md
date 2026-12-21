# Develop linked packages

Use the SDK from this checkout in another project, such as the Altertable
frontend.

From this checkout:

```sh
bun run setup
bun run dev
```

`dev` builds and watches every package, including declarations and embedded CSS.
Failed builds retain the last successful output. Consumers share one watcher per
checkout; Ctrl-C detaches a consumer and the last consumer stops the watcher.
The `dev:components`, `dev:charts`, and `dev:playground` commands are consumers
too. Stop all consumers before production builds or package checks.

Prefer the consuming project's local SDK launcher when available. For manual Bun
linking, run this from the consumer, replacing the checkout path:

```sh
data_app_checkout=/absolute/path/to/data-app
bun link --cwd "$data_app_checkout/packages/data-app"
bun link --cwd "$data_app_checkout/packages/data-app-react"
bun link --no-save @altertable/data-app @altertable/data-app-react
```

Link any transitive workspace packages too. Keep one React instance supplied by
the consumer, and configure its bundler to refresh linked output after builds.

Launchers parse stdout lines prefixed with `DATA_APP_DEV` and a space. The JSON
payload looks like `{"event":"ready","generation":1}`. Events are `building`,
`ready`, `error`, and `stopped`; generation increases only after successful
publication. Start or refresh consumers after `ready`. New subscribers receive the current event and must wait
for the next `ready` if a build is in progress or failed. Existing subscribers may
resume their last successful build after `error`. Unexpected watcher exits return
a nonzero status; rerun the command to reconnect.
