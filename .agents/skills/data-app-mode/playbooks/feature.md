# Feature

Most SDK features start from an app that could not express something, or that worked around the SDK.

1. State the problem as what an app author, an embedding host, or an end user cannot do today. Collect the app code or report that shows it.
2. Map every surface the change reaches with [`surfaces`](../surfaces.md): authoring and manifest, core and client, React UI, local Bun server, embed bridge, starters, guides, and the backend and frontend host outside this repository.
3. Sketch the declaration an author writes and what a host receives, from their side. Apply [`compose-dont-configure`](../principles/compose-dont-configure.md), [`derive-dont-store`](../principles/derive-dont-store.md), and [`model-the-state`](../principles/model-the-state.md): ask for only what the SDK cannot infer, and write two different call sites. Scrap the sketch if call sites fight it.
4. Write the types first, with compiler messages for likely mistakes ([`public-api`](../../public-api/SKILL.md)).
5. Build the smallest vertical slice, from declaration to rendered result, through published exports. Keep the local Bun server's behavior the same as a hosted app's. Size the data the slice handles, and design its structures for the largest realistic result ([`fast-by-default`](../principles/fast-by-default.md)).
6. Cover each distinct outcome with a public API workflow, and add a `.types.ts` case for each type contract ([`testing`](../../testing/SKILL.md)).
7. Run `bun run build`, then read the `REFERENCE.md` diff as the public API diff. Remove every export and option nothing requires ([`earn-the-abstraction`](../principles/earn-the-abstraction.md)).
8. Update guides and starters only where an author must decide or change something ([`authoring-docs`](../../authoring-docs/SKILL.md)).
9. If existing apps or hosts break, add the migration ([`public-api`](../../public-api/SKILL.md#breaking-changes)).
10. Finish with [`verify`](../../verify/SKILL.md), with before and after media for visible changes ([`pr-media`](../../pr-media/SKILL.md)).
11. Describe the PR as [`commit`](../../commit/SKILL.md) shows, including follow-ups for the backend and frontend host.
