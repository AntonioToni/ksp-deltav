# PR 08A — Mission visual review

[Design review and recommendation](../../design/PR08_MISSION_WORKSPACE.md) · [Local reproduction](../../design/pr08-prototype/README.md) · [Browser measurements](measurements.json)

## Approved dock refinement

The left-sidebar comparison below is the historical record. The selected dock follows the actual v1.3.0 release and is shown with a Stock Kerbin–Mun round trip at 6,840 m/s and zero reserve. These Chromium captures use the existing planner and repository portraits. The full gallery is local render evidence. The draft's standard preview still runs the existing workspace.

| View | Rendered evidence |
| --- | --- |
| Released v1.3.0 dock · 1440 × 900 | [Release commit 77441a0](refinement/release-1440.webp) |
| Refined dock · 1280 × 720 | [Results closed](refinement/refined-1280.webp) |
| Refined dock · 1440 × 900 | [Results open](refinement/simple-portraits.webp) |
| Refined dock · 1920 × 1080 | [Results closed](refinement/refined-1920.webp) |
| 390 × 844 · OPM round trip via Mun, Minmus and Mun | [Setup](refinement/mobile-setup.webp) · [Itinerary](refinement/mobile-itinerary.webp) |
| 320 × 568 · Kcalbeloh unpriced link, long endpoint names | [Setup and recovery action](refinement/mobile-narrow.webp) |
| 667 × 375 · Stock round trip | [Landscape itinerary](refinement/mobile-landscape.webp) |

| Identical mission data at 1440 × 900 | Connected dots | Selective portraits |
| --- | --- | --- |
| Kerbin–Mun round trip, 6,840 m/s | [Dots](refinement/simple-dots.webp) | [Portraits](refinement/simple-portraits.webp) |
| Kerbin → Mun → Minmus low orbit → Mun → Duna and back, 23,184 m/s with 15% reserve | [Dots](refinement/complex-dots.webp) | [Portraits](refinement/complex-portraits.webp) |

The two treatments use the same row spacing, labels and costs. Dots are visually quieter and remain robust at every size. The portraits make the planned arrivals easier to spot on the long itinerary. Both Mun visits stand out while the individual burns remain secondary. At 18 CSS px some dark or similarly colored bodies are hard to recognize on appearance alone. Keep the labels and contrast-tested fallback markers. Recommend selective portraits at planned checkpoints, with plain dots at technical steps.

### Dock and map measurements

Figures are CSS pixels. The first value is the previous Alternative A prototype. The second is the refinement with the same mission and fitted map. Dock height measures the full configuration region. The results rail keeps its previous width.

| Viewport | Dock height | Map dimensions, results closed | Map dimensions, results open |
| --- | ---: | ---: | ---: |
| 1280 × 720 | 138 → 145 | 1280 × 530 → 1280 × 523 | 940 × 530 → 940 × 523 |
| 1440 × 900 | 138 → 145 | 1440 × 710 → 1440 × 703 | 1080 × 710 → 1080 × 703 |
| 1920 × 1080 | 138 → 145 | 1920 × 890 → 1920 × 883 | 1524 × 890 → 1524 × 883 |

The OPM phone itinerary shares its direction controls with the provenance action on one row and shows the first leg subtotal in the initial view. In short landscape the itinerary takes the primary workspace row. Browser checks verified the matching budgets, the three portraits for the short route, repeated checkpoints, Setup restoration, and focus restoration after closing source and adjustment dialogs. Landing & Capture cancellation also preserved the scrolled desktop itinerary. Tests used local Chromium and emulated mobile viewports. [Raw refinement measurements](refinement/measurements.json)

## Original comparison

The baseline is the verified PR 07 development build running locally. A and B are exploratory layouts on that same source revision. Chromium rendered the live map and planner at 1× CSS pixel scale with reduced motion. The desktop pairs use identical inputs, itinerary state and Fit. Open each image for native resolution.

| 1440 × 900 · A / Refined dock | 1440 × 900 · B / Left configuration |
| --- | --- |
| [![Refined dock and open Kerbin to Mun itinerary](desktop-1440-a.webp)](desktop-1440-a.webp) | [![Left configuration and open Kerbin to Mun itinerary](desktop-1440-b.webp)](desktop-1440-b.webp) |

## Desktop

| View | Existing | A · Bottom dock | B · Left sidebar |
| --- | --- | --- | --- |
| 1280 × 720, Stock round trip | | [Results closed](desktop-1280-a-closed.webp) · [Open](desktop-1280-a.webp) | [Results closed](desktop-1280-b-closed.webp) · [Open](desktop-1280-b.webp) |
| 1440 × 900, Stock round trip | [PR 07 results](desktop-1440-existing.webp) | [Open](desktop-1440-a.webp) | [Open](desktop-1440-b.webp) |
| 1920 × 1080, Stock round trip | | [Open](desktop-1920-a.webp) | [Open](desktop-1920-b.webp) |
| 1440 × 900, long Stock round trip | | [Repeated stops and reserve](desktop-complex-a.webp) | [Repeated stops and reserve](desktop-complex-b.webp) |
| 1440 × 900, Stock + Kcalbeloh | | [All systems and allowances](desktop-kcalbeloh-a.webp) | [All systems and allowances](desktop-kcalbeloh-b.webp) |

### Desktop map measurements

Map viewport bounds in CSS pixels, with area in thousands of CSS px². The measured element is `[data-map-viewport]`. It excludes the separate regional toolbar when present and includes the overlaid zoom controls. Diagram scaling is a separate measure because the real map switches presentation to fit.

| CSS viewport | A closed | B closed | A open | B open | A area advantage, closed / open |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1280 × 720 | 1280 × 530 · 678k | 978 × 668 · 653k | 940 × 530 · 498k | 638 × 668 · 426k | 4% / 17% |
| 1440 × 900 | 1440 × 710 · 1,022k | 1138 × 848 · 965k | 1080 × 710 · 767k | 778 × 848 · 660k | 6% / 16% |
| 1920 × 1080 | 1920 × 890 · 1,709k | 1618 × 1028 · 1,663k | 1524 × 890 · 1,356k | 1222 × 1028 · 1,256k | 3% / 8% |

At 1440, the PR 07 baseline map with results open measures 1066 × 678 (723k px²). A gains about 6% and fits both directions in the results panel.

At 1280 and 1440 with results open, B uses the Stock portrait map. Its fitted SVG scale is 0.821 and 1.058 CSS px per SVG unit, versus A’s wide-map 0.653 and 0.750. The different layouts also use different diagram geometry. Read the actual labels and paths in the paired images alongside the area table. At 1920 both use the wide map and A has the larger fit scale, 1.058 versus 0.849.

The short round trip fits in A’s 522 px panel at all three sizes. B occupies the available 668, 848 and 1028 px, respectively. Neither configuration area scrolls in the captured desktop states. For the long Stock route at 1440, the itinerary has approximately 960 px of additional vertical scroll in A and 821 px in B. B shows more of the outbound itinerary before scrolling. The Stock + Kcalbeloh overview is 1080 × 656 in A and 778 × 800 in B. A shows the familiar wide topology and needs zoom for small map labels. B fits much larger glyphs but bunches the region paths around the body nodes. Use the existing regional picker and Fit for closer work in either layout.

## Mobile and tablet

A and B use the same compact setup where the PR 07 breakpoint calls for bottom navigation. At 1024 × 768 the existing shell uses desktop navigation, and the gallery shows the A dock.

| CSS viewport | Review views | What to look for |
| --- | --- | --- |
| 320 × 568 | [Empty Stock](phone-320-empty.webp) · [Long Kcalbeloh endpoint](phone-320-long-endpoint.webp) | Landing & Capture has a label. Long names wrap. The all-systems map at this size needs its region picker or zoom. |
| 390 × 844 | [OPM setup](phone-390-setup.webp) · [OPM itinerary](phone-390-itinerary.webp) | Repeated stops and reserve remain visible in Setup. Results keep the budget and replace Setup. Direction jumps reduce scrolling through the long itinerary. |
| 430 × 932 | [RSS return only, Setup collapsed](phone-430-rss-collapsed.webp) | The route and budget survive collapse. The fitted full-system map remains small in width even with more vertical space available. |
| 667 × 375 | [Setup](landscape-setup.webp) · [Itinerary](landscape-itinerary.webp) | Setup leaves a shallow interactive map. The scrollable itinerary takes the primary row while open. The total and close action remain reachable. |
| 768 × 1024 | [Stock interplanetary itinerary](tablet-portrait-itinerary.webp) | Full-width map above the replacement results area. |
| 1024 × 768 | [Installed custom pack](tablet-landscape-custom.webp) | Desktop dock uses the existing tablet breakpoint. The result identifies the imported source. |

## Scenario coverage

| Scenario and actual planner state | Baseline or calculated result | Review evidence |
| --- | --- | --- |
| Empty Stock | No route or budget until both endpoints are selected | 320 × 568 empty |
| Kerbin surface → Mun surface, Stock round trip, 0% | **6,840 m/s** (5,120 outbound + 1,720 return). The atmospheric Kerbin landing is 0 m/s against its 3,400 m/s reference. | Baseline and matched desktop views, landscape |
| Kerbin surface → Duna surface, Stock one way | **6,520 m/s**, including the existing Duna landing placeholder | Portrait tablet |
| Earth surface / Moon surface, return only, RSS | Moon → Earth. **17,592 m/s** (14,660 base + 2,932 reserve) | Large phone; return-only heading and order checked with Maneuvers open |
| Kerbin → Mun → Minmus low orbit → Mun → Duna, Stock round trip | **23,184 m/s** (20,160 base + 3,024 at 15%). Same Mun surface node at positions 1 and 3. | Both desktop layouts |
| Reserve and custom landing | Stock round trip with 150 m/s manual Kerbin landing reaches **6,990 m/s**. The reserve examples above exercise positive margin. | Custom landing applied through the existing dialog in a separate landscape check |
| Kerbin → Mun → Minmus low orbit → Mun → Tekto, OPM round trip | **35,621 m/s** (30,974 base + 4,647 reserve and rounding at 15%) | 390 px setup and itinerary |
| RSS | Existing Map + calculations basis, reference and model assumptions, with no default Kerbin landing behavior on Earth | 430 px return-only example |
| Stock + Kcalbeloh | Kcalbeloh reference orbit → Rouqea orbit round trip has no total before priced. User entries of 400 forward and 500 reverse produce **900 m/s**. The entries are assumptions for this review. | Both desktop overviews and narrow endpoint view |
| Installed custom pack | Exported Stock, changed pack identity/display names and reimported through pack management. Unmodified reference data gives **5,120 m/s** one way to Mun. | Landscape tablet with Imported pack provenance |

The review exercised the existing planner dialogs, map selection, zoom, drag and Fit, stop editing, swap and clear, asymmetric link inputs, custom pack installation, working-plan reload, and mobile results replacement/focus. Captures demonstrate a single Chromium build with emulated touch and no physical safe-area insets. They do not establish device, assistive-technology, migration, hosted or calculation parity across every pack.
