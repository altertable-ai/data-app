---
name: commit
description: Apply data-app commit, PR title, and PR description rules when a commit or PR is requested. Use with any explicitly named personal or custom Git workflow.
---

# Commit safeguards

An explicitly named personal or custom Git skill owns the general sequence. Apply these repository constraints within it; surface an incompatible instruction.

## Commit

1. Inspect status and the unstaged diff.
2. Before staging, run the final check from [`project-standards`](../project-standards/SKILL.md) for the change.
3. Stage only intended files by explicit path. Stage regenerated `REFERENCE.md` with the change that caused it; `check:reference` compares the staged file.
4. Inspect `git diff --cached` before committing.
5. Use Conventional Commits for commits and PR titles; the [semantic pull request workflow](../../../.github/workflows/semantic-pull-request.yml) checks titles. Release Please reads them on `main`:
   - `feat` and `fix` release the SDK and appear in its changelog. Use them only for changes app authors or hosts notice. `perf` and `revert` also appear.
   - Use `docs`, `test`, `refactor`, `build`, `ci`, or `chore` for changes that ship nothing to apps.
   - Mark a breaking change with `!`, and include its migration ([`public-api`](../public-api/SKILL.md#breaking-changes)).

Never stage secrets, generated `dist`, or unrelated user changes.

## Describe the PR

Write for a reviewer who knows the SDK but not this change. Use the sections that apply, in this order:

- **Problem:** what an author, host, or user could not do, or what went wrong, with the app or numbers that showed it.
- **Change:** what authors write or see now, with a short code example for API changes. Explain behavior, not the diff.
- **Design decisions** or **Tradeoff:** what you tried or rejected, and why.
- **Breaking changes:** each one, and the migration that covers it.
- **Follow-ups:** work the backend or frontend host needs ([surfaces](../data-app-mode/surfaces.md)).
- **Preview:** before and after for visible changes, from fixture data ([`pr-media`](../pr-media/SKILL.md)). Follow [`.github/pull_request_template.md`](../../../.github/pull_request_template.md), and tick its box when nothing visible changed.
- **Notes for review:** `REFERENCE.md` changes that are not API changes, parallel work, and checks that could not run, such as Docker-backed tests.
