# PR 07 responsive review

Chromium at CSS pixel scale, with reduced motion. Before uses the PR 06B
production build at `a869420d`. After uses a PR preview build served by
local Wrangler. The stock Kerbin surface → Mun surface round trip costs
6,840 m/s with zero reserve, including 5,120 m/s outbound and 1,720 m/s
return. The map, dock and maneuver list still use the existing planner.

| View | Before | After |
| --- | --- | --- |
| Desktop · 1440 × 900 | [Mission](desktop-before.webp) | [Dock](desktop-dock.webp) · [Both panels](desktop-open.webp) · [Results only](desktop-results.webp) · [Both collapsed](desktop-map.webp) |
| Phone · 390 × 844 | [Mission](phone-before.webp) | [Collapsed](phone-collapsed.webp) · [Partial configuration](phone-partial.webp) · [Expanded configuration](phone-expanded.webp) |
| Phone results · 390 × 844 | | [Closed](phone-partial.webp) · [Partial](phone-results.webp) · [Expanded](phone-full-results.webp) |
| Short landscape · 667 × 375 | | [Mission](landscape.webp) |
| Tablet · 768 × 1024 | | [Mission](tablet.webp) |

## Transitional workspaces at 375 × 812

[Network & Deployment](phone-network-deployment.webp) · [Signals](phone-signals.webp) ·
[Bodies](phone-bodies.webp) · [Timeline](phone-timeline.webp)

These views exercise navigation. Their workspace migrations remain in
the [roadmap](../../V2_ROADMAP.md).

![Mission with dock and maneuver results](desktop-open.webp)

![Partial configuration](phone-partial.webp) ![Partial results](phone-results.webp)

![Short landscape](landscape.webp)
