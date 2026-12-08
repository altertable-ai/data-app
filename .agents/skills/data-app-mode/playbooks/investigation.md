# Investigation

Stay read-only unless the user asks for a change.

1. Restate the question as something you can check in the code, a test, or a running app.
2. Trace it through concrete paths and symbols. Start from the entry point an app author or host uses (an export, a component, a declaration) and follow the data.
3. Separate what you observed from what you infer. Run the code when reading cannot settle it.
4. Answer with `file:line` references, the shortest explanation that holds, and the open questions.
5. If the answer reveals a fix, propose it. When the user agrees, switch to the [`bug-fix`](bug-fix.md) or [`feature`](feature.md) playbook.

The code map in [`CONTRIBUTING.md`](../../../../CONTRIBUTING.md#find-the-code) names the owner of each area.
