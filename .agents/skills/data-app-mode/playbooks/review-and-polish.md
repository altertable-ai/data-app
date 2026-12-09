# Review and polish

Review the diff against its actual base, not an assumed `main`. Review finds problems; polish fixes them with the smallest behavior-preserving change. Neither publishes, opens a PR, or replies to review threads unless asked.

1. Resolve the base and read the complete diff, including `REFERENCE.md`: it is the public API diff.
2. Load the domain skills for the changed files (router step 4).
3. Check correctness first: broken behavior, missing states, unhandled errors, race conditions, and content that shifts the page when it loads or updates.
4. Check the contract across [`surfaces`](../surfaces.md): a breaking change without a migration, a manifest or bridge change without a host or backend follow-up, local Bun behavior that differs from hosted apps, and compiler messages without a test case.
5. Check the design against each principle and name the principle for every finding:
   - [`model-the-state`](../principles/model-the-state.md): boolean clusters, optional fields that travel together, missing union cases.
   - [`derive-dont-store`](../principles/derive-dont-store.md): props an author must supply that the SDK could infer.
   - [`earn-the-abstraction`](../principles/earn-the-abstraction.md): new exports, mode flags, unused options, leftover old paths.
   - [`compose-dont-configure`](../principles/compose-dont-configure.md): props that describe content, names that differ for one concept, types an author must restate.
   - [`fast-by-default`](../principles/fast-by-default.md): lookups inside loops, work per sample or per render, unstable props to memoized children, new dependencies.
   - [`own-it-in-the-sdk`](../principles/own-it-in-the-sdk.md): behavior left to apps or guides that a component or default should own.
   - [`test-the-contract`](../principles/test-the-contract.md): tests on internals, private imports, fabricated state.
   - [`clear-intent`](../principles/clear-intent.md): mechanism names, narrating comments, sideways data flow.
6. Remove AI noise: comments that narrate code, guards the types already rule out, `any` casts and type-silencing `!`, generated-looking wrappers, and style drift from neighboring code.
7. Do not redesign behavior or widen scope under the label of cleanup. Propose it instead.
8. Verify polish through [`project-standards`](../../project-standards/SKILL.md). A review that must not change files skips `bun run build`, which rewrites `REFERENCE.md`, and runs `bun run lint` and the focused tests instead.
9. Report the findings or fixes, verification, and anything that needs a human decision.
