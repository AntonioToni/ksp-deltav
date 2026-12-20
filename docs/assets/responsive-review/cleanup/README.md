# PR 07 navigation and interface cleanup

The starting application is `0f49f27593b32ab28f597c08f3f90406f4b3e5b4`.
The matched Mission views use a Stock Kerbin–Mun round trip at 6,840 m/s
with zero reserve. Chromium rendered the preview builds through local
Wrangler because the workspace proxy blocked direct access to the
workers.dev host. The baseline uses the validated PR archive from
[run 50240578174](https://github.com/AntonioToni/ksp-deltav/actions/runs/50240578174).
The final preview payload was checked against the published artifact.

| View | Starting refinement | Cleanup |
| --- | --- | --- |
| Mission · 1920 × 1080 | [Configured Mission](../refinement/after/desktop-configured.webp) | [Configured Mission](after/desktop-1920.webp) |
| Mission · 1280 × 720 | [Constrained desktop](../refinement/after/desktop-1280.webp) | [Constrained desktop](after/desktop-1280.webp) |
| Mission · 390 × 844 | [Configured Mission](before/mobile-390.webp) | [Configured Mission](after/mobile-390.webp) |
| System selection · 390 × 844 | [Pack manager](before/mobile-manager.webp) | [Quick menu](after/mobile-system-menu.webp) |
| System selection · 1440 × 900 | | [Quick menu](after/desktop-system-menu.webp) |
| Stock + Kcalbeloh · 1440 × 900 | [All systems](../refinement/after/desktop-kcalbeloh.webp) | [Active configuration](after/desktop-kcalbeloh.webp) |
| Network & Deployment · 1440 × 900 | | [Quick menu](after/network-switch.webp) |
| Signals · 390 × 844 | | [Quick menu](after/signals-switch.webp) |
| Haven custom pack · 390 × 844 | | [Active installed pack](after/custom-pack.webp) |
| Mission · 667 × 375 | [Short landscape](../refinement/after/landscape.webp) | [Short landscape](after/landscape.webp) · [Quick menu](after/landscape-system-menu.webp) |

The desktop header presents GitHub and About directly at 1920 px. At
1280 px and on compact screens they use More. The workspace links use
background fill and foreground color for selection. Mission reserves its
dock for trip controls, endpoints, reserve, actions and budget. The
global selector shows the active configuration and offers pack
management. At short landscape heights the menu scrolls within its own
surface, with all five destinations available when it closes.

These captures and browser interactions establish Chromium behavior
at the tested viewport sizes. Physical cutouts, iOS Safari and a
device software keyboard still need device review.

[Previous refinement gallery](../refinement/README.md) · [Published PR preview](https://pr-124-ksp-deltav.antonio-gaming10.workers.dev/)
