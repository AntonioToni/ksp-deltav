// Trusted static production-only metadata. Keep it out of preview builds by
// construction; never use HTML tag stripping as a sanitization mechanism.
export const PRODUCTION_INDEXING_HTML = `<meta name="robots" content="index, follow, max-image-preview:large" />
    <script type="application/ld+json">
      {
        "@context": "https://schema.org",
        "@type": "WebSite",
        "@id": "https://ksp.antoniotoni.com/#website",
        "name": "KSP Mission Planner",
        "alternateName": "KSP Delta-V Planner",
        "url": "https://ksp.antoniotoni.com/"
      }
    </script>
    <script type="application/ld+json">
      {
        "@context": "https://schema.org",
        "@type": "WebApplication",
        "@id": "https://ksp.antoniotoni.com/#application",
        "name": "KSP Mission Planner",
        "alternateName": "KSP Delta-V Planner",
        "url": "https://ksp.antoniotoni.com/",
        "description": "Plan KSP Delta-V budgets, relay networks, multi-hop CommNet signals and Kerbalism science rates. Supports Stock, OPM, RSS and Kcalbeloh.",
        "image": "https://ksp.antoniotoni.com/social-preview.png",
        "applicationCategory": "UtilitiesApplication",
        "operatingSystem": "Any",
        "browserRequirements": "Requires JavaScript and a modern web browser.",
        "inLanguage": "en",
        "isAccessibleForFree": true,
        "license": "https://github.com/AntonioToni/ksp-deltav/blob/main/LICENSE",
        "sameAs": "https://github.com/AntonioToni/ksp-deltav",
        "author": { "@type": "Person", "name": "AntonioToni", "url": "https://github.com/AntonioToni" },
        "about": { "@type": "VideoGame", "name": "Kerbal Space Program" },
        "featureList": [
          "Interactive Delta-V maps for Stock, OPM, RSS, and Stock/OPM with Kcalbeloh",
          "One-way, round-trip, return-only, and ordered multi-stop mission budgets",
          "Mission reserves and optional maneuver breakdowns",
          "Equatorial relay coverage, antenna arrays, and resonant deployment estimates",
          "Direct and manually ordered multi-hop CommNet relay paths with up to three intermediate relays",
          "Orbital signal envelopes and conservative distance bounds for planets and moons",
          "Circular reference and actual elliptical orbit geometry with in-game date simulation where orbital data is available",
          "CommNet, Kerbalism and Probes Before Crew radio presets with signal and science transmission estimates"
        ]
      }
    </script>`
