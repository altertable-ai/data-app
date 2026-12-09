# UI change

Every app inherits a component's look and behavior, so change the component, not one app.

1. Open the current UI in the gallery (`bun run dev:gallery`, needs Docker) or a fixture app (`bun run dev:file <path>`), and capture how it looks before you change it.
2. Find the component, token, or style rule that owns the look. Change the owner or use its variant; do not override it in one starter or fixture.
3. Add [`sdk-ui`](../../sdk-ui/SKILL.md) for components and CSS.
4. Make the change. Keep loading, empty, updating, ready, and error states consistent with it, and keep the layout stable while data arrives, refreshes, and opens ([`sdk-ui`](../../sdk-ui/SKILL.md#layout-stability)).
5. Test the behavior authors and users rely on through a public API workflow: focus, keyboard, hover, and what is visible ([`testing`](../../testing/SKILL.md)).
6. Check it in both themes, at 320px and wide widths, with long labels and crowded data, and with the keyboard.
7. If guides tell authors to build what the component now does, update them ([`authoring-docs`](../../authoring-docs/SKILL.md)).
8. Verify through [`project-standards`](../../project-standards/SKILL.md), and include before and after screenshots, at a narrow width and in dark mode where they differ ([`pr-media`](../../pr-media/SKILL.md)). Use fixture data, never customer data.
