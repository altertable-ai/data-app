# Test the contract

Test only what app authors, hosts, and end users can observe. A test should survive any refactor that keeps behavior.

- Test through published exports: `@altertable/data-app/<entry>` and the other packages' declared entries. Never import private modules or add seams for tests (lint: `no-restricted-imports`).
- Simulate the real sequence an app or user performs: declare, render, filter, refresh, export. Do not fabricate internal state or call handlers by hand.
- Supply data and failures through public dependency injection. Mock only what you cannot run.
- Assert what a user sees or a caller receives: content, control state, requests, errors, compiler messages. Never assert class names, call order, or implementation calls.
- Add the fewest cases that protect distinct outcomes.

[`testing`](../../testing/SKILL.md) owns test projects, fixtures, and commands.
