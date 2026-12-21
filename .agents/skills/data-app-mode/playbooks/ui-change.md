# UI change

Every app inherits a component's look and behavior, so change the component, not one app.

1. Open the current UI with the [preview command](../../../../CONTRIBUTING.md#preview-a-change) for what you are changing, and capture how it looks before you change it.
2. Find the component, token, or style rule that owns the look. Change the owner or use its variant; do not override it in one starter or fixture.
3. Add [`sdk-ui`](../../sdk-ui/SKILL.md) for components and CSS.
4. Make the change. Keep loading, empty, updating, ready, and error states consistent with it, and keep the layout stable while data arrives, refreshes, and opens ([`sdk-ui`](../../sdk-ui/SKILL.md#layout-stability)).
5. Test the behavior authors and users rely on through a public API workflow: focus, keyboard, hover, touch, and what is visible and announced ([`testing`](../../testing/SKILL.md)).
6. If guides tell authors to build what the component now does, update them ([`authoring-docs`](../../authoring-docs/SKILL.md)).
7. Finish with [`verify`](../../verify/SKILL.md), and include before and after media where themes or widths differ ([`pr-media`](../../pr-media/SKILL.md)).
