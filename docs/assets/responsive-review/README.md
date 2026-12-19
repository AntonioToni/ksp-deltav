# PR 07 responsive review

See the [maintainer refinement comparison](refinement/README.md) for
before and after views of the updated navbar, Mission dock and results.

The original review follows.

Chromium at CSS pixel scale, with reduced motion. Before uses the PR 06B
production build at `a869420d`. After uses the [validated PR preview archive](https://github.com/AntonioToni/ksp-deltav/actions/runs/50111695036)
at `93881402`, served by local Wrangler. The workspace proxy blocked direct
access to the native host. The site digest from the verified receipt was
`1a57c8f9fd74fc95e7b32190b3c83764f7aea2c8d2723b8c457e3230d26c91b3`.
The [publisher](https://github.com/AntonioToni/ksp-deltav/actions/runs/50112086970)
separately exercised the public preview on all six routes. See
[PR #124](https://github.com/AntonioToni/ksp-deltav/pull/124) for the latest
preview after fixes to narrow-screen interactions.

The stock Kerbin surface → Mun surface round trip costs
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

[Final navigation and interface cleanup](cleanup/README.md)

[Critique follow-up screenshots](follow-up/README.md)
