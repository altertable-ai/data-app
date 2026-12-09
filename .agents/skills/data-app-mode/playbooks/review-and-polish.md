# Review and polish

Review the diff against its actual base, not an assumed `main`. Review finds problems; polish fixes them with the smallest behavior-preserving change. Neither publishes, opens a PR, or replies to review threads unless asked.

1. Resolve the base and read the complete diff, including `REFERENCE.md`: it is the public API diff.
2. Load the domain skills for the changed files (router step 4).
3. Check correctness first: broken behavior, missing states, unhandled errors, race conditions, and content that shifts the page when it loads or updates.
4. Check the contract across [`surfaces`](../surfaces.md): a breaking change without a migration, a manifest or bridge change without a host or backend follow-up, local Bun behavior that differs from hosted apps, and compiler messages without a test case.
5. Check the design against every principle whose trigger the diff matches (router step 2), and name the principle in each finding.
6. Do not redesign behavior or widen scope under the label of cleanup. Propose it instead.
7. Finish polish with [`verify`](../../verify/SKILL.md). A review that must not change files skips `bun run build`, which rewrites `REFERENCE.md`, and runs `bun run lint` and the focused tests instead.
8. Report the findings or fixes, verification, and anything that needs a human decision.
