# Reproduce the PR 12A review

The installer applies layout-only changes to a disposable copy of development commit `35772bda4a11103e358ea5f1b3324721ee9677b9`. It uses source anchors from that commit. The installer refuses to patch the design checkout or a previously patched copy.

```bash
design_checkout="$PWD"
review_checkout="$(mktemp -d)"
git archive 35772bda4a11103e358ea5f1b3324721ee9677b9 | tar -xf - -C "$review_checkout"
python3 "$design_checkout/docs/design/pr12-prototype/install.py" "$review_checkout"
cd "$review_checkout"
npm ci
npm run dev -- --host 127.0.0.1 --port 4240
```

Open `http://127.0.0.1:4240/signals?review=signals` for the working design or `http://127.0.0.1:4240/signals` for the baseline layout. The existing CommNet tabs use the baseline layout. The normal Cloudflare preview does not apply the installer.

Run the capture script from the design checkout with its normal dev dependencies. Use Playwright Chromium or point `CHROMIUM` at a local executable. It writes matched PNGs and observed numeric values. The gallery preserves the captures as lossless WebP at their original viewport sizes.

```bash
REVIEW_URL=http://127.0.0.1:4240/signals REVIEW_OUTPUT=/tmp/pr12-captures \
  node docs/design/pr12-prototype/capture.mjs
```

The before layout was also captured before applying the installer. Compare the same inputs to the opt-in page. The review only adapts the layout and mounts existing summary JSX into a Results slot. It reuses the actual planner components and jobs without a new engine or data fixtures.

[Design record](../PR12_SIGNALS_WORKSPACE.md) · [Review gallery](../../assets/signals-workspace-review/README.md)
