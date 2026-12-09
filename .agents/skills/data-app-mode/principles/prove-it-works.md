# Prove it works

"It compiles" and "the tests pass" are not proof. Check the real artifact before saying it works.

- Behavior change: run the focused test, then exercise the flow through a starter, the gallery, or a fixture app.
- Visible change: look at it in both themes and at narrow and wide widths, with long labels.
- Packaging or export change: run `bun run check:package` and `bun run check:starter`, which test the packed tarballs.
- Bug fix: reproduce the bug first, then show the same steps no longer reproduce it.
- Performance: measure the same workload before and after, and report both numbers.
- Report what you ran, what you saw, and what you could not check. Never imply a check you skipped.

[`project-standards`](../../project-standards/SKILL.md) owns the verification commands.
