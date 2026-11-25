# Privacy and analytics

KSP Delta-V Planner uses [GoatCounter](https://www.goatcounter.com/) to see how
often the planner is visited and which major features people use. This helps
prioritize improvements. The analytics dashboard is intended for project
maintainers.

## Where tracking runs

Tracking runs on the public production planner at
`https://antoniotoni.github.io/ksp-deltav/`. Local builds, development servers,
automated browser sessions, PR previews, other paths, and embedded frames
have tracking disabled. The planner works normally if the tracker is blocked or
unavailable. The tracker loads asynchronously and failed requests are dropped.

## Data sent

The app submits one pageview per visible document load, using the fixed path
`/ksp-deltav/`. For a referring website it may send that site's origin, such as
`https://example.org`. It omits referrer paths, queries, and fragments.
GoatCounter can produce aggregate visit counts, referral statistics, device
screen widths, browser and operating system categories, language, and
approximate country or region. It receives ordinary HTTP request metadata,
including the IP address and browser headers needed to compute these categories.

The app sends a short list of fixed feature names and titles. Each event can be
submitted once per document load, even if a feature is used repeatedly. Counting
restarts when the page is reloaded. Events are marked as GoatCounter events
rather than ordinary pageviews. The counts describe feature use per page load
and should not be read as counts of unique people.

| Feature | Event names | Counting rule |
| --- | --- | --- |
| Planetary system | `system-stock`, `system-opm`, `system-rss`, `system-stock-kcalbeloh`, `system-opm-kcalbeloh`, `system-custom` | A system is deliberately selected or used to choose a map point, change the mission mode, or open a planning feature. This includes using the default Stock system. Both Kcalbeloh wormhole settings share one event per base system. |
| Mission results | `mission-calculated`, `mission-one-way`, `mission-round-trip`, `mission-return-only` | The first successful route after the user selects map points counts once. A mode counts when deliberately selected or used in a successful mission. |
| Planning panels | `mission-breakdown-opened`, `mission-stops-opened`, `landing-capture-opened` | The user opens the corresponding panel. |
| CommNet | `relays-opened`, `relays-network`, `relays-deployment`, `relays-body-data`, `relays-signals` | Opening CommNet counts separately from explicitly activating a tab. |

Endpoints, stop names, routes, Delta-V figures, radio or antenna details,
science rates, orbital parameters, user-entered text, custom pack identifiers
or contents, other local storage contents, and URL queries and fragments are
excluded from analytics. The integration uses no analytics cookies or
persistent visitor identifier.

GoatCounter describes a temporary in-memory mapping of site, IP address, and
user-agent to a random session value for up to eight hours to deduplicate
visits. Aggregate tracking stores categories and counts. Individual pageview
logging is a separate GoatCounter setting that maintainers should leave off.
See the [GoatCounter privacy policy](https://www.goatcounter.com/help/privacy) and
[its explanation of sessions](https://www.goatcounter.com/help/sessions).

## Opt out

Open [Disable analytics in this browser](https://antoniotoni.github.io/ksp-deltav/#analytics-off).
If you enter the fragment in an already open planner tab, reload that tab once.
The settings page load itself is excluded from tracking. A preference on this
browser and site keeps later visits disabled. You can reverse it with
[Enable analytics in this browser](https://antoniotoni.github.io/ksp-deltav/#analytics-on),
then reopen or reload the normal planner URL. Clearing site data also clears the
preference.

The planner honors Global Privacy Control, Do Not Track, and GoatCounter's
existing browser opt-out preference. Browser tracking protection and content
blockers can also block the tracker. Where the app cannot safely read the
preference, tracking stays off.

## Maintainer setup and verification

Keep the dashboard private and leave individual pageview logging disabled in
GoatCounter. Check that the account permits tracking for
`antoniotoni.github.io` if a domain restriction is configured. The browser
integration uses the public site code `ksp-deltav` and needs no API key.

After the production deployment, use a regular browser with its Network panel
open to verify a real visit if one genuine hit is acceptable. Load
`https://antoniotoni.github.io/ksp-deltav/`, check for a single request with
`p=/ksp-deltav/` and no event flag, then use a planner feature and check for a
request with `e=true` and a fixed event name. The dashboard can separate event
counts from pageviews. Verify a PR preview makes no request to GoatCounter.
Automated tests intercept tracking requests and should always stay off the real
dashboard.
