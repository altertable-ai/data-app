# SDK surfaces

A change to the contract between apps, hosts, and the backend reaches several of these surfaces. List the ones a change touches before writing it, and keep them consistent in the same PR.

| Surface             | Owner                                                                                | Who depends on it                          | Keep in step                                                    |
| ------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------ | --------------------------------------------------------------- |
| Authoring API       | `packages/data-app/src/authoring`, `data-app-react`                                  | App authors and the agents that write apps | Types, compiler messages, `REFERENCE.md`, `docs/`               |
| Static manifest     | `packages/data-app-manifest`, `core/contract.ts`                                     | The backend, which validates and stores it | Manifest tests, backend follow-up                               |
| Data and operations | `packages/data-app/src/core`, `src/client`                                           | Every app                                  | Public API workflows                                            |
| Host bridge         | `core/messages.ts`, `packages/data-app-embed`                                        | The frontend host and embedding hosts      | `docs/embed.md`, `docs/react-embed.md`, frontend host follow-up |
| Local serving       | `packages/data-app-bun`                                                              | Local apps and previews                    | The same behavior as hosted apps                                |
| Hosted runtime      | `packages/data-app-worker`, `packages/data-app-runtime`                              | Hosted apps and bundles                    | `docs/worker.md`, `docs/embed.md#shared-runtime`                |
| UI                  | `packages/data-app-react/src/ui`, `packages/data-app-visualization/src`, CSS, tokens | Every rendered app                         | [`sdk-ui`](../sdk-ui/SKILL.md), gallery, screenshots            |
| Starters            | `packages/data-app-examples/templates`                                               | New apps                                   | `bun run check:starter`                                         |
| Upgrades            | `packages/data-app-upgrade`                                                          | Existing apps on older versions            | A migration for every breaking change                           |

## Outside this repository

- The backend stores manifests, runs registered queries, and caches results. A new manifest field or query option needs a backend follow-up.
- The frontend hosts apps and renders host actions. A new bridge message or host-visible state needs a frontend follow-up. To try a change in the frontend host, run `bun run dev:local-data-app --package <this checkout>` from a frontend checkout.

Name each follow-up in the PR description; do not leave the other side to discover it.
