# REA Evidence — Google Maps Website Reverse Engineering

## Scope

Reverse engineer the Google Maps website (`https://www.google.com/maps`) to discover the endpoints, request formats, and response shapes used for fetching basic business information (name, address, rating, category, place ID, coordinates) for a given location/query.

**Constraint:** No official Google Maps Platform API key is used. All findings come from shipped-artifact (JS bundles) and requested runtime evidence (browser capture).

---

## Method

> **Note:** raw captures (`*-evidence*.json`), the downloaded bundles (`js-app/`, `js-bundles/`) and `inspect-*.json` named in this document are **local only**. They were removed from git history on 2026-12-05 (size, request headers, location traces). A fresh clone does not have them; the scenario files and test fixtures are tracked.

1. **Browser scenario capture** — Launched Google Chrome (headless) via REA `capture-browser-scenario`, navigated to Google Maps, captured network traffic including request/response bodies and headers.
   - Evidence: `test/fixtures/gmaps-capture-evidence.json` (page load only)
   - Evidence: `test/fixtures/gmaps-search-evidence.json` (search for "coffee seattle")

2. **JavaScript bundle analysis** — Downloaded the three main Google Maps JS bundles and ran REA `analyze-javascript-application` on them.
   - Evidence: `test/fixtures/js-app/` (downloaded bundles)
   - Evidence: `test/fixtures/js-analysis-evidence.json` (REA analysis output, 36 MB)

---

## Key Findings

### 1. `vt/pb=` tile endpoint (SUPERSEDED — see §6)

> **Correction (2026-12-05):** `vt/pb=` is the map *tile* layer (`categorical-search-results-injection` is an overlay on the map). It is not the search result list and is not what the CLI uses any more. The search endpoint is `search?tbm=map`, documented in §6.

**URL pattern:**
```
GET https://www.google.com/maps/vt/pb=!1m4!1m3!1i{z}!2i{x}!3i{y}!2m3!1e0!2sm!3i{token}!2m2!1e2!2scategorical-search-results-injection!3m8!2sen!3sph!5e1105!12m4!1e68!2m2!1sset!2sRoadmap!4e0!5m1!1e0!{tracking_params}!27m226!299174093m225!2s{query}!{more_params}
```

**Observed example (from capture):**
```
https://www.google.com/maps/vt/pb=!1m4!1m3!1i3!2i0!3i1!2m3!1e0!2sm!3i805572696!2m2!1e2!2scategorical-search-results-injection!3m8!2sen!3sph!5e1105!12m4!1e68!2m2!1sset!2sRoadmap!4e0!5m1!1e0!23i1368782!23i1368785!23i4861626!23i10211310!23i1381938!23i47054629!23i47029525!23i72272233!23i72272234!23i72272236!23i94255677!23i72860224!23i100760045!23i100799651!23i72549439!23i100760230!27m226!299174093m225!2scoffee%20seattle!5m28!...
```

**Method:** GET (all 174 captured requests were GET; no POST/RPC calls observed during a basic search)

**Parameters:**
- `z`, `x`, `y` — map tile coordinates / zoom level
- `token` — session/tracking token (e.g. `805572696`)
- `query` — URL-encoded search query (e.g. `coffee%20seattle`)
- `hl`, `gl` — language and region (observed: `en`, `ph`)
- Various `!23i*` tracking/feature flags

### 2. `vt/pb=` response format (SUPERSEDED — see §6)

**Response encoding:** Protobuf-encoded JSON array, prefixed with `)]}'` (Google XSSI protection).

**Observed response structure (item 157 in search evidence):**
```json
)]}'
[["coffee seattle",
  [[null,null,null,null,null,null,null,null,"U1ETa93nA-6XseMPs6jJ8Qw","2ahUKEwid3aad-LqYAxXuS2wGHTNUMs4QmBkoAHoECBoQAQ",["coffee",0]]],
  null,1,null,["1796428115471"],null,null,null,null,null,0],
  [[5.768795333178613E7,-178.84991144999998,28.055227699999996],[0,0,0],[1024,768],13.1],
  [-1471922218],null,null,null,null,"U1ETa93nA-6XseMPs6jJ8Qw",null,[],[[[...map tiles...]]],
  null,null,null,null,null,[[[2,"categorical-search-results-injection"]],null,null,[[null,"coffee seattle",null,null,[
    [["6093487612874927337","2472263421707813677"],"/g/11g_nsmll",[[...]],[[null,null,47.608648,-122.338791],"Target"],[476086480,3071579386],...],
    ...
  ]]]
```

**Per-business result fields (observed):**
| Index | Field | Example |
|-------|-------|---------|
| [0] | Internal ID | `6093487612874927337` |
| [1] | Place ID | `/g/11g_nsmll` |
| [2]-[4] | Ad/tracking data | Click URLs, campaign IDs |
| [5]-[6] | Coordinates | `[47.608648, -122.338791]` |
| [7] | Business name | `"Target"` |
| [8] | Numeric ID | `476086480` |
| [9]+ | Additional metadata | Categories, hours, phone, website, photos |

**Category IDs observed:** `sgcid%3Acoffee_shop`, `sgcid%3Acafe`, `sgcid%3Astore`

### 3. JavaScript Bundles

Three bundles downloaded from Google Maps:

| File | Size | URL |
|------|------|-----|
| `maps-main.js` | 1,315,452 bytes | `/maps/_/js/k=maps.m.en.FWEEi6i3GF4.2021.O/...` |
| `maps-web.js` | 93,265 bytes | `/maps/_/js/k=maps.w.en.ugmCqXzRM2Q.2021.O/...` |
| `mapcore-loader.js` | 105,811 bytes | `/maps/_/wa/w.k2tPUgHLFAc.mapcore.O.loader.js` |

**REA analysis results:**
- 3 files parsed, 37,404 AST nodes visited, 267 findings
- 1,199 call-flow relations, 14,997 data-flow relations
- Analysis was partial (semantic node budget reached; obfuscated Google Closure Compiler output)
- `/maps/rpc/` RPC endpoint referenced in JS but not called during basic search

**Fetcher classes observed in JS:** EntityFetcher, KnowledgeFetcher, PlaceContributionsFetcher, MapDetailsFetcher, LocalPostsFetcher, HotelBookingFetcher, PhotoFetcher, EditableFeaturesFetcher, EntityPhotoFetcher, MapsActivitySummaryFetcher

### 4. Hosts and Assets

| Host | Purpose |
|------|---------|
| `www.google.com/maps` | Main application |
| `maps.gstatic.com` | Static map assets (tiles, images) |
| `www.gstatic.com` | Static resources |
| `fonts.gstatic.com` | Fonts |

### 5. Limitations

- The `vt/pb=` endpoint uses Google's internal protobuf wire format encoded in URL parameters — not documented publicly and subject to change without notice.
- Response is protobuf-encoded JSON (nested arrays), not standard JSON — requires custom parsing.
- **Session context requirement (applies to `vt/pb=` only; `search?tbm=map` works over plain HTTP, see §6):** Session tokens (`!27m...!299...m...`) are bound to the browser's TLS/cookie context. Even with a valid session token captured from a live browser, the endpoint returns HTTP 400 when called from a plain HTTP client (undici/curl) because Google validates the full browser session context (cookies, TLS fingerprint, etc.). This means the CLI cannot currently make successful live requests without browser integration.
- Rate limits may apply; no official SLA.
- Some JS analysis was truncated due to resource constraints (obfuscated code, member-mutation analysis limits).
- No `/maps/rpc/` RPC calls were observed during a basic search — the RPC endpoint exists in JS but may be used for other operations (place details, reviews, etc.).

---

## Evidence Files

| File | Description |
|------|-------------|
| `test/fixtures/gmaps-scenario.json` | Browser scenario definition (page load) |
| `test/fixtures/gmaps-capture-evidence.json` | Captured evidence from page load (1.8 MB) |
| `test/fixtures/gmaps-search-scenario.json` | Browser scenario definition (search "coffee seattle") |
| `test/fixtures/gmaps-search-evidence.json` | Captured evidence from search (3.1 MB) |
| `test/fixtures/js-app/maps-main.js` | Downloaded Google Maps main JS bundle |
| `test/fixtures/js-app/maps-web.js` | Downloaded Google Maps web JS bundle |
| `test/fixtures/js-app/mapcore-loader.js` | Downloaded mapcore loader JS |
| `test/fixtures/js-analysis-evidence.json` | REA JavaScript analysis output (36.5 MB) |
| `test/fixtures/gmaps-bgc-scenario.json` | Browser scenario: search "restaurants in BGC", response bodies on, raised allocation limits |
| `test/fixtures/gmaps-bgc-evidence.json` | REA capture of that scenario (22 MB). **Local only, not in git**; regenerate from the scenario |
| `test/fixtures/tbm-map-restaurants-in-bgc.raw.txt` | The decoded `search?tbm=map` response body (live plain-HTTP response), used by the unit tests |

---

## 6. `search?tbm=map` — the JSON search endpoint (2026-12-05)

Found in the earlier captures (`gmaps-session-evidence-2.json` had six
`search?tbm=map` requests, all HTTP 200) but never used. Response bodies were
missing from those bundles because REA dropped them at its default allocation
limits (`max-event-allocation-bytes`, `max-total-event-allocation-bytes`).
Raising those limits in `gmaps-bgc-scenario.json` retained the body.

### Request

```
GET https://www.google.com/search?tbm=map&authuser=0&hl=en&gl=ph&q=<query>&pb=<template>
```

- `pb` is a fixed template (`src/pb-template.ts`) with the query in `!1s<query>`.
  In a `pb` string `!` is written `*21` and `*` is written `*2A`.
- Observed Chrome request headers: `accept-language`, `referer`, `user-agent`,
  `sec-ch-ua*`, `origin`, `downlink`, `rtt`. No cookies are needed.
- `!7i20` = 20 results per request.

### Verified by experiment (plain `curl`, no cookies, from Cagayan de Oro, PH)

| Test | Result |
|------|--------|
| Replay captured URL unchanged | 200, 258,983 bytes, JSON |
| Swap query to `coffee in Makati` | 200, 20 results, all Makati |
| Remove the per-session `ei` tokens (`!22m5!1s…!7e81!14m1!3s…!15i…`) | 200, 20 results — tokens are **not** needed |
| Minimal `pb` (`!1s<q>!7i20!10b1`) | 200 but **no result list** — keep the full template |
| `restaurants in BGC` | 20 results, all within 14.53–14.58 N, 121.03–121.07 E |
| `restaurants` with no place | 20 results around Cagayan de Oro (the caller's IP) — **this is the "near me" bug** |
| `coffee in Seattle, WA`, no `gl` | Seattle results (`gl` is not required) |
| Viewport block (`!4m9!1m3!1d…!2d<lng>!3d<lat>…`) added to bare `restaurants` | Steers the area (viewport echoed back) but returned only **3** results at altitudes 4000/12000/30000 — not used |

**Root cause of "results near me":** the previous browser client navigated to
`/maps/search/<query>` with no place (the geocoded lat/lng was "used for
logging only"), so Google used the IP location. Putting the place in the query
text ("restaurants in BGC") lets Google resolve it itself.

### Response

`)]}'` XSSI guard, then one JSON array (72 elements at top level). All indices
below were checked against all 20 results of the BGC fixture.

| Path | Meaning |
|------|---------|
| `root[64]` | Result list: array of `[?, place]` (20 entries) |
| `root[1][0]` | `[altitude, lng, lat]` — the area Google resolved the search to |
| `place[11]` | Name |
| `place[39]` | Address (without name); `place[2]` = address lines; `place[18]` = name + address |
| `place[13]` | Category labels (first = primary) |
| `place[4][7]` | Rating |
| `place[4][8]` | Review count (matches the `"N reviews"` text in `place[4][3][1]`). `place[37][1]`, used earlier, is a different number (probably photo count) |
| `place[9][2]`, `place[9][3]` | Latitude, longitude |
| `place[178][0][0]` | Phone as displayed; `place[178][0][1]` = `[[text,type],…]` incl. international `+63…` |
| `place[7][0]` | Website URL (`place[7][1]` = domain) |
| `place[203][0][0][3][*][0]` | Today's opening hours text (`"8 AM–12 AM"`) |
| `place[203][1][4][0]` | Open/closed status (`"Open · Closes 12 AM"`) |
| `place[78]` | Place ID (`ChIJ…`) |
| `place[89]` | Knowledge-graph ID (`/g/…`) |
| `place[10]` | Feature ID (`0x…:0x…`) |

Strings contain non-breaking spaces (U+00A0 / U+202F); the parser normalizes them.

### Paging, coordinates, empty results, limits (verified 2026-12-05, plain HTTP)

| Test | Result |
|------|--------|
| `!8i20` after `!7i20` | Next 20 results, no overlap with the first page |
| `--limit 500` paging "restaurants in BGC" | 148 unique places, then the end |
| `!8i200`, `!8i400` | Empty response |
| `!4m8!1m3!1d<span>!2d<lng>!3d<lat>!3m2!1i1024!2i768!4f13.1` between `!1s` and `!7i` | 20 results around the point. The earlier 3-result attempt used a `!4m9…!2m0` variant |
| Same, mid-Pacific point | Google silently returned places near the caller's IP (the CLI rejects this) |
| Same, sparse area | Google widens the area |
| 30 searches, 1 s apart, run twice | Run 1 stopped at request 12 with a one-off HTTP 400 (same query then succeeded); run 2: 30 × 200 |

Response shapes:

- **List:** `root[64]`.
- **Single exact match:** no `root[64]`; the place is at `root[0][1][0][14]`, same indices.
- **No results:** no `root[64]`, `root[0][1]` has one entry with no `[14]` and a `/search?q=` link at `[12][1]`.

### Not verified / open

- The rate-limit threshold. No 429 or CAPTCHA was observed; the handling is covered by mocked tests only.
- Behaviour for IPs that get a consent page (EU).
- Opening hours for the whole week (only today's slot is parsed).
- The raw fixtures were replaced with plain-HTTP responses; the REA browser capture's body lacks `place[4][8]`.

---

## Next Steps for Implementation

1. ~~Build a client that constructs `vt/pb=` search URLs~~ — done with `search?tbm=map` instead (§6).
2. Implement business detail lookup (place ID → full info) — may require the `/maps/rpc/` endpoint.
3. Add rate limiting and retry logic.
4. Create the OpenCode agent skill for using the CLI.
