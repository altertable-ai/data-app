---
name: data-app-mode
description: Start every task that changes or explains the data-app SDK repository here. Picks the task's playbook, the principles that shape its design, and the domain skills its files need.
---

# Data app mode

This skill is for contributing to the SDK. To build an app with the SDK, follow [`AGENTS.md`](../../../AGENTS.md) instead.

Repository skills add local constraints to any personal, custom, or tool-specific workflow the user names. That workflow keeps its general sequence. When two instructions cannot both hold, say so instead of choosing silently.

## 1. Pick one playbook

Match the user's intent, not keywords. Follow-ups such as "continue" or "do it" keep the active playbook. Open the playbook and copy its steps into your plan.

| Intent                                                    | Playbook                                              |
| --------------------------------------------------------- | ----------------------------------------------------- |
| New export, prop, declaration, component, or behavior     | [`feature`](playbooks/feature.md)                     |
| Something behaves wrongly                                 | [`bug-fix`](playbooks/bug-fix.md)                     |
| Restructure, deduplicate, or extract without new behavior | [`refactor`](playbooks/refactor.md)                   |
| Visual polish, layout, styling, or copy of a component    | [`ui-change`](playbooks/ui-change.md)                 |
| Slow rendering, input delay, or bundle size               | [`performance`](playbooks/performance.md)             |
| Explain, locate, or diagnose without editing              | [`investigation`](playbooks/investigation.md)         |
| Review a diff or PR, or polish a branch before review     | [`review-and-polish`](playbooks/review-and-polish.md) |

## 2. Apply the principles

Read a principle's file before you apply it. Read every principle whose trigger matches the change.

| Principle                                                                  | Apply when                                                                        |
| -------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| [`clear-intent`](principles/clear-intent.md)                               | Naming anything or shaping a data flow                                            |
| [`model-the-state`](principles/model-the-state.md)                         | Adding state, props, or a type with more than one mode                            |
| [`derive-dont-store`](principles/derive-dont-store.md)                     | A value could be computed from data or declarations you already have              |
| [`earn-the-abstraction`](principles/earn-the-abstraction.md)               | Adding an export, wrapper, hook, helper, option, or layer                         |
| [`compose-dont-configure`](principles/compose-dont-configure.md)           | Designing a public component, prop, hook, or declaration                          |
| [`fast-by-default`](principles/fast-by-default.md)                         | Code runs per row, sample, render, or pointer event, or adds weight to the bundle |
| [`own-it-in-the-sdk`](principles/own-it-in-the-sdk.md)                     | Apps, starters, or guides would otherwise handle a behavior                       |
| [`test-the-contract`](principles/test-the-contract.md)                     | Adding or changing a test                                                         |
| [`prove-it-works`](principles/prove-it-works.md)                           | Claiming that anything works                                                      |
| [`encode-lessons-in-structure`](principles/encode-lessons-in-structure.md) | A mistake repeats, or a rule exists only as prose                                 |

Your final report and PR description name each principle that changed a decision, and the decision it changed. Cite only principles you read in this session.

## 3. Fixed triggers

- A change to a published export, prop, or type gets a sketch first: the declaration and call sites, written from the app author's side.
- A change to the manifest, the host bridge, or local serving lists the [surfaces](surfaces.md) it reaches, including follow-ups for the backend and frontend host.
- A change that breaks existing apps or hosts ships its migration in the same PR ([`public-api`](../public-api/SKILL.md)).
- A design question that a quick prototype can answer gets the prototype, not a debate.
- Any change ends with [`project-standards`](../project-standards/SKILL.md) verification.

## 4. Add domain skills

Choose from the paths, imports, and APIs the diff actually touches. Prefer reading nearby types, implementations, and tests over loading a skill for facts they already show.

| Signal                                                                    | Skill                                                  |
| ------------------------------------------------------------------------- | ------------------------------------------------------ |
| Published exports, props, types, JSDoc, `REFERENCE.md`, compiler messages | [`public-api`](../public-api/SKILL.md)                 |
| New or moved files, imports across packages, `package.json` dependencies  | [`package-boundaries`](../package-boundaries/SKILL.md) |
| `data-app-react` components, `*.css`, tokens, appearance, style contract  | [`sdk-ui`](../sdk-ui/SKILL.md)                         |
| `docs/`, `AGENTS.md`, starter guidance, examples                          | [`authoring-docs`](../authoring-docs/SKILL.md)         |
| Tests, fixtures, test projects                                            | [`testing`](../testing/SKILL.md)                       |
| A commit or PR is requested                                               | [`commit`](../commit/SKILL.md)                         |
| A PR changes what an app renders                                          | [`pr-media`](../pr-media/SKILL.md)                     |
