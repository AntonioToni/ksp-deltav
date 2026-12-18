# PR 07 maintainer review

The pairs use real Chromium sessions at matching CSS viewport sizes.
Before uses the validated Cloudflare preview archive for `c46833e`.
After uses the validated PR #124 preview archive for `5f28386` through
Wrangler. The site digest is
`3f82a36dac93e4544141582790766eb7ba31325bb8d7c1b6a7ba5b6311682e8f`.
The workspace proxy returned HTTP 403 for the public origin. The
[publisher's browser checks](https://github.com/AntonioToni/ksp-deltav/actions/runs/50238750871)
exercised the public routes separately. The configured
Stock example is a Kerbin–Mun round trip at 6,840 m/s with zero reserve.

| View | Before | After |
| --- | --- | --- |
| Empty desktop · 1920 × 1080 | [Default](before/desktop-default.webp) | [Default](after/desktop-default.webp) |
| Configured desktop · 1920 × 1080 | [Dock](before/desktop-configured.webp) | [Pinned dock](after/desktop-configured.webp) |
| Desktop results · 1920 × 1080 | [Breakdown](before/desktop-breakdown.webp) | [Full-width row](after/desktop-breakdown.webp) |
| Navbar · 1280 × 720 | [Single row](before/desktop-1280.webp) | [Grouped actions](after/desktop-1280.webp) |
| Navbar · 1024 × 768 | [Two rows](before/tablet-1024.webp) | [Two rows](after/tablet-1024.webp) |
| Stock + Kcalbeloh · 1440 × 900 | [All systems](before/desktop-kcalbeloh.webp) | [All systems](after/desktop-kcalbeloh.webp) |
| RSS · 1440 × 900 | [Earth–Moon return](before/desktop-rss.webp) | [Earth–Moon return](after/desktop-rss.webp) |
| Empty phone · 390 × 844 | [Default](before/phone-default.webp) | [Default](after/phone-default.webp) |
| Phone · 390 × 844 | [Collapsed](before/phone-collapsed.webp) · [Restored](before/phone-restored.webp) | [Collapsed](after/phone-collapsed.webp) · [Restored](after/phone-restored.webp) |
| Phone results · 390 × 844 | [Stacked dock and results](before/phone-breakdown.webp) | [Results in place of dock](after/phone-breakdown.webp) |
| OPM multi-stop · 390 × 844 | [Return stages](before/phone-multistop.webp) | [Return stages](after/phone-multistop.webp) |
| Header overflow · 320 × 568 | [More](before/phone-overflow.webp) | [More](after/phone-overflow.webp) |
| Short landscape · 667 × 375 | [Mission](before/landscape.webp) | [Mission](after/landscape.webp) |

At 1920 × 1080 the map is 1500 px wide with results open, up from
1095 px. At 390 × 844 the setup collapse provides more height for the
map and keeps the budget at hand. A map that already fits the phone's
width keeps its scale and uses the added space for navigation.

![Mission desktop with results open](after/desktop-breakdown.webp)

[Mobile default](after/phone-default.webp) · [Mobile results](after/phone-breakdown.webp) ·
[Review the live preview](https://pr-124-ksp-deltav.antonio-gaming10.workers.dev/)
