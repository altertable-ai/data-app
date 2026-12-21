# Author a local data app

Use the local scaffold supplied by your authoring workflow. Its README covers
setup and its AGENTS.md identifies app-owned files.
Replace the sample queries and views with the content specified by
the app brief, using the [shared SDK patterns](app-authoring.md). Local execution
does not require a particular content structure or presentation story.

| Task                         | Documentation                             |
| ---------------------------- | ----------------------------------------- |
| Customize local serving      | [Bun server](server-bun.md)               |
| Customize the browser client | [Client](client.md#registered-operations) |

You can also [convert the local app to a hosted data app](hosted-apps.md#convert-a-local-data-app).

## Preview the starters

From the SDK repository, preview a starter with fictional sample data. This needs
Docker:

```sh
bun run dev:app packages/data-app-examples/templates/starter-local-data-app --mock
```

Pass `starter-local-metric-data-app` or `starter-local-finding-data-app` for the
other starters, or a hosted starter's `index.tsx`.

Copied starters use the normal query connection. Replace their example queries
with verified sources in the target lakehouse; the mock and seed belong only to
local development. Never create demo objects in a user's lakehouse.
