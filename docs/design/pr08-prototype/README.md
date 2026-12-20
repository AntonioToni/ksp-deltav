# PR 08A local reproduction

The [patch](mission-review.patch) is an exploratory overlay on verified PR 07 commit `3258d597fa73f7fe4f4854d22270f96f959a8d1e`. It lives under documentation and is applied only in an isolated checkout. The development build uses the existing app route and accepts `/?mission-review=a` for the dock or `/?mission-review=b` for the sidebar. A separate clean checkout serves the before view. Both use the real data, map, editors, components and calculation paths. The scenario script selects inputs through the application. The installed custom example reimports an actual Stock export with a new pack identity.

From the review branch, run in a shell with Node 24, npm and two unused local ports:

```sh
review_root="$(pwd)"
git worktree add --detach ../pr08a-prototype 3258d597fa73f7fe4f4854d22270f96f959a8d1e
git worktree add --detach ../pr08a-baseline 3258d597fa73f7fe4f4854d22270f96f959a8d1e
git -C ../pr08a-prototype apply "$review_root/docs/design/pr08-prototype/mission-review.patch"
cp "$review_root/docs/design/pr08-prototype/capture-review.mjs" ../pr08a-prototype/
```

Install dependencies in both worktrees with `npm ci`. In separate terminals run the following from the respective worktrees:

```sh
# ../pr08a-prototype
npm run dev -- --host 127.0.0.1 --port 4173

# ../pr08a-baseline
npm run dev -- --host 127.0.0.1 --port 4174
```

From the prototype worktree run:

```sh
REVIEW_BASELINE_URL=http://127.0.0.1:4174 CHROMIUM=/usr/bin/chromium node capture-review.mjs
```

With Playwright-managed Chromium, run `npx playwright install chromium` and omit `CHROMIUM`. `REVIEW_URL` and `REVIEW_OUTPUT` override the prototype URL and output directory. The script emits literal PNG screenshots and `measurements.json` into `review-captures` by default. The documentation copies are losslessly encoded as WebP.

The evidence was captured with Node 24.22.3, the workspace's Vite 8.4.0, Material UI 9.6.0 and Playwright 1.65.1 dependencies, and Chromium 156.0.8078.79 on Linux. Different dependency, browser or font versions can affect exact pixels and fit thresholds. At 320 px and in short landscape, the map is an overview until zoomed. The short landscape itinerary uses the existing replacement behavior. The prototypes still use the original stop editor, retain per-step tooltips as an exploratory detail path and have no device-specific behavior beyond the shared shell. The browser checks are scoped to this review. The draft's standard Cloudflare preview will render the existing Mission workspace.

## Approved dock refinement

For the refinement run, use release commit `77441a0f24166581e06b5585483e61e7192763f2` in the reference worktree instead of the PR 07 SHA. Serve that worktree on port 4174. The prototype still starts from the original verified development SHA and uses the updated patch. Run the same capture command with `REVIEW_REFINEMENT=1 REVIEW_OUTPUT=refinement-captures`. Open `/?mission-review=refined` for dots and add `&markers=portraits` for the selective portrait treatment. The browser checks exercise the existing dialogs and route calculations through the UI.
