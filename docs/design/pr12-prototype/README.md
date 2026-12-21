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

Open one of these routes in the disposable checkout:

- [Interactive relay review](http://127.0.0.1:4240/signals?review=signals)
- [Previous map-first review](http://127.0.0.1:4240/signals?review=signals-map)
- [First PR 12A review](http://127.0.0.1:4240/signals?review=signals-graph)
- [Current application](http://127.0.0.1:4240/signals)

The installer reuses the planner controller, calculations, existing charts and evaluation jobs. Review-only changes add presentation slots and a map. The map projects returned positions and tracks and uses the existing orbital geometry utility for optional wider guides. The relay map uses the existing path sampler, which supplies positions without orbit tracks. The regular route and legacy CommNet keep the ordinary layout. The Cloudflare preview does not apply the installer.

Run the capture scripts from the design checkout with its normal dev dependencies. Use Playwright Chromium or point `CHROMIUM` at a local executable. The scripts save PNGs and observed numeric values. The repository gallery uses lossless WebP at the original viewport sizes.

```bash
REVIEW_URL=http://127.0.0.1:4240/signals REVIEW_OUTPUT=/tmp/pr12-orbital-review \
  node docs/design/pr12-prototype/capture-orbits.mjs

REVIEW_URL=http://127.0.0.1:4240/signals REVIEW_OUTPUT=/tmp/pr12-map-captures \
  node docs/design/pr12-prototype/capture-map.mjs
```

The interactive review checks matched body-link outputs, placement and confirmation, orbital propagation, finite-time playback, storage revision, drag and pinch, invalid placement, synthetic inspection and copy, and responsive fit. The relay paths show 3D separations where available and explicitly identify unvalidated radio results. Relay drafts, playback and synthetic observations use in-memory state. The prototype supports reviewed single-star date-based frames and conservatively limits other placements. The ordinary route and legacy CommNet keep the existing planner.

[Design record](../PR12_SIGNALS_WORKSPACE.md) · [Review gallery](../../assets/signals-workspace-review/README.md)
