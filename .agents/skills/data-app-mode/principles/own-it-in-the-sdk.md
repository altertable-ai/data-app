# Own it in the SDK

Every app built on the SDK inherits its defaults. A behavior that each app would otherwise get right on its own belongs in a component, a default, or a type, with a regression test.

- Components own loading, empty, updating, and ready states, keyboard behavior, focus recovery, accessible names and announcements, touch targets, reduced motion, sizing, responsive layout, and both themes ([`sdk-ui`](../../sdk-ui/SKILL.md#accessibility-and-input)).
- Compose existing primitives before adding a new one. Extend a primitive for every caller instead of working around it in one app or starter.
- When an app author must make a decision, make it a small typed prop or declaration, not a convention to follow.
- Do not document automatic behavior as an authoring step. If a guide has to explain how to get a default right, fix the default.

[`authoring-docs`](../../authoring-docs/SKILL.md) owns what guides may say.
