---
name: pr-media
description: Capture before/after screenshots, a screencast, or a side-by-side before/after video of a visible SDK change and attach them to its pull request with `gh --attach`. Use when opening or updating a PR that changes what app authors or users see, or when a review reply needs media.
---

# PR media

Every PR that changes what an app renders shows it. Pick the media from what changed:

| Change                                                       | Media                                          |
| ------------------------------------------------------------ | ---------------------------------------------- |
| How something looks: layout, styling, copy                   | Before and after stills (`--before`)           |
| A new interaction or flow, with nothing to compare against   | A screencast of the branch (`--video`)         |
| How an existing interaction behaves: speed, motion, feedback | A side-by-side comparison (`--before --video`) |

Use the comparison only when the same steps run on both sides and the difference shows over time. A difference visible in one frame belongs in stills. Capture with [`scripts/capture.ts`](scripts/capture.ts) and upload with `gh --attach`. Never commit media.

## Fixture data only

Anyone with an attachment URL can view the file, even on a private repository, and an upload cannot be undone. Capture only pages that render fixture data: the gallery, the starters it serves, and the fixtures in `dev/fixtures/`. Never capture a customer app or a workspace with real data. When a page with fixture data cannot show the state, add the state to a gallery case or fixture first.

## Workflow

1. **Plan.** From the diff, list the components, states, and interactions a reviewer needs, and pick each one's media from the table above. Cover both themes and a narrow width when the change differs there ([`ui-change`](../data-app-mode/playbooks/ui-change.md)).
2. **Serve.** Reuse a gallery running from this checkout on port 27418 (`DATA_APP_GALLERY_PORT`); otherwise start `bun run dev:gallery`, which needs Docker. It rebuilds the packages when their source changes. Useful pages:
   - `/gallery`, and `/gallery?_view=widgets` for the component catalog;
   - `/starter-data-app`, `/starter-metric-data-app`, and `/starter-finding-data-app` for whole apps;
   - `/chart-legends`, `/heavy-charts`, `/styles`, and the other routes in `dev/server.ts`.
3. **Capture.** Run once per page or state from the repository root, naming each file after what it shows:

   ```sh
   bun .agents/skills/pr-media/scripts/capture.ts --url 'http://127.0.0.1:27418/starter-data-app' --theme dark --name starter-dark
   ```

   - For an interaction, pass `--steps FILE` with `export default async ({ page, shot, click, type, pause }) => { … }` and add `--video` for an MP4. Steps can also `page.goto` several states and `shot('state')` each, which keeps one run per change.
   - A screencast should move at a person's pace so a reviewer can follow it. Act through `click(locator)` and `type(locator, text)`, not `page.click` or `locator.fill`: in a video they glide a visible cursor to the target, hover, type key by key, and wait for the result. Call `pause()` (800 ms) after each `page.goto` and whenever a result needs a moment to read, or `pause(ms)` for longer. Without `--video`, these helpers run at full speed.

     ```ts
     export default async ({ page, click, pause }) => {
       await click(page.getByRole('button', { name: 'Filters' }));
       await pause(1500);
     };
     ```

   - `--before` switches this checkout to the merge base with `--base` (default `origin/main`), captures `before-NAME` files, and switches back with uncommitted changes restored, even when interrupted. The gallery rebuilds the packages after each switch, so pass `--settle 20000` to wait for the rebuild. It warns when before and after are identical, which means the gallery had not rebuilt yet or serves another checkout: raise `--settle` and capture again.
   - `--before --video` writes one `compare-NAME.mp4`: before and after play side by side, each from the moment its page starts loading. Wait for results with `page.waitFor…` rather than fixed pauses, so timing reflects the SDK. Call `note(text)` to show what you measured beside each side's label:

     ```ts
     // With --url 'http://127.0.0.1:27418/heavy-charts'
     export default async ({ page, note }) => {
       const started = performance.now();
       await page.reload();
       await page.getByLabel('Queries and storage by account').waitFor();
       note(`Charts in ${((performance.now() - started) / 1000).toFixed(1)} s`);
     };
     ```

   Output goes to the Git dir's `pr-media/`, outside the worktree. `--help` lists every option.

4. **Review.** Open every file. Retake shots that are blank, mid-animation, still loading, or covered by an overlay. Show the media to the user before uploading unless they asked to send the PR.
5. **Embed.** Write the PR body to a file in the capture folder, following `.github/pull_request_template.md` and [`commit`](../commit/SKILL.md#describe-the-pr), and preserving existing content. Reference each file as `![what it shows](./NAME.png)`, videos too (`![what it shows](./NAME.mp4)`). Put before and after stills in a two-column table and each video in its own paragraph. When updating, keep URLs of unchanged media and reference only new files by path.
6. **Publish.** Run `gh pr create` or `gh pr edit` once with `--body-file BODY` and one `--attach FILE` per referenced file. For a review reply, use `gh pr comment --attach`. Read the body back with `gh pr view --json body --jq .body`: every reference must be a `user-attachments` URL.
7. **Clean up.** Once the media is in the PR, delete the capture folder, which `git rev-parse --path-format=absolute --git-path pr-media` prints. Pass that literal path to `rm -rf`, never a command substitution.

If `gh` rejects `--attach`, upgrade it (2.105 or later) and retry. Videos need `ffmpeg` on PATH.

## Tests

`bun run test .agents/skills/pr-media` covers `capture.ts` and the side-by-side video through its CLI, in the `tooling` project.
