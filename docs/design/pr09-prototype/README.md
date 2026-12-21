# Reproduce the PR 09A prototype

Use a disposable checkout of the exact reviewed application version. The installer copies a review-only layout and adds a query-driven render branch to the existing relay component in that checkout. It uses source anchors from this baseline. Re-running it on an already patched checkout or expecting it to work against an unrelated version is unsupported.

Use a Node version supported by the repository and Python 3.

```bash
design_checkout="$PWD"
review_checkout="$(mktemp -d)"
git archive 95fd2f13bd7ca112d34c3ff49d16773a3445ac7e | tar -xf - -C "$review_checkout"
python3 "$design_checkout/docs/design/pr09-prototype/install.py" "$review_checkout"
cd "$review_checkout"
npm ci
npm run dev -- --host 127.0.0.1 --port 4227
```

Open `http://127.0.0.1:4227/network-deployment?review=combined` for the prototype. The same address without the query renders the baseline workspace. The ordinary Cloudflare preview will render the existing workspace in both cases because it does not apply the prototype installer.

To run the capture script, use a second terminal at the design checkout. Run `npm ci` there if needed. Install Chromium with `npx playwright install chromium` or set `CHROMIUM` to an existing Chromium executable.

```bash
REVIEW_URL=http://127.0.0.1:4227 REVIEW_OUTPUT=/tmp/pr09-captures \
  node docs/design/pr09-prototype/capture.mjs
```

The script uses fresh browser contexts and writes screenshots plus `final-observations.json`. The checked-in gallery uses lossless WebP exports at the original viewport dimensions. The published captures came from a production build of the disposable checkout served over loopback with the existing extensionless route mapped to its built HTML entry. The focus check covers compact return navigation and the desktop details control. Production-level cross-breakpoint focus restoration, long warning layouts, and validation links that open and focus Advanced Setup are design requirements for PR 09B.

[Design review](../PR09_NETWORK_DEPLOYMENT_WORKSPACE.md) · [Gallery](../../assets/network-deployment-review/README.md)

The previous 1440 × 900 prototype capture was generated with the installer and capture script from commit `6faeccdc22dd51baa97959b019aa68aa2d7590f8`. It uses the same Stock Kerbin scenario as the final stacked capture.

## Implementation evidence

Build the current checkout and the unmodified development baseline
`95fd2f13bd7ca112d34c3ff49d16773a3445ac7e` with `VITE_DEPLOY_TARGET=cloudflare npm run build`.
Serve the two builds separately on loopback with their normal
`/network-deployment` route. The implementation uses the route directly.
Run the capture script from the implementation checkout.

```bash
REVIEW_URL=http://127.0.0.1:4229 BASELINE_URL=http://127.0.0.1:4230 \
  REVIEW_OUTPUT=/tmp/pr09-implementation node docs/design/pr09-prototype/capture-implementation.mjs
```

The script compares displayed readouts for Stock in both carrier directions,
Probes Before Crew + Kerbalism with a relay array, an OPM preset, an RSS
preset and a manual draft using the example Haven pack. It writes the
screenshots and numerical observations.
