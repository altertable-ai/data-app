# Encode lessons in structure

Prose rules drift. Types, lint rules, scripts, and tests do not. When a mistake repeats, make the mistake impossible or loud.

Prefer, in order:

1. A type that cannot represent the mistake, with an error that names the fix ([`public-api`](../../public-api/SKILL.md)).
2. An API that makes the right path the easy one.
3. An oxlint rule or import restriction with a message that names the fix. Custom rules live in `rules/`, with RuleTester cases in a `.test.mjs` beside them.
4. A script check in `bun run check:static`, or a test that fails with the fix in its message.
5. A sentence in a skill, only when nothing above can express it.

When a rule becomes enforced, delete its prose from the skills, or tag it `(lint: rule-or-script)` if agents still need to know it while writing. `bun run lint:skills` checks that every tagged rule or script exists.
