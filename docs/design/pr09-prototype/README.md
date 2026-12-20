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

The script uses fresh browser contexts and writes screenshots plus `combined-observations.json`. The checked-in gallery uses lossless WebP exports at the original viewport dimensions. The published captures came from a production build of the disposable checkout served over loopback with the existing extensionless route mapped to its built HTML entry. The focus check covers desktop Deployment Escape and compact return navigation. Production-level cross-breakpoint focus restoration, long warning layouts, and validation links that open and focus Advanced Setup are design requirements for PR 09B.

[Design review](../PR09_NETWORK_DEPLOYMENT_WORKSPACE.md) · [Gallery](../../assets/network-deployment-review/README.md)

The refined renderer chooses desktop composition using the center panel's measured size. To compare the desktop treatments, use `?review=combined&layout=stacked` or `?review=combined&layout=beside`. These query options only affect the disposable renderer. The original 1440 × 900 comparison can be reproduced with the installer and capture script from commit `0c7073259bb61971e53f8e765f91aa40b658479f`.
