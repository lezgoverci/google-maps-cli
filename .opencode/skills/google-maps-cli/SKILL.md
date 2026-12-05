---
name: google-maps-cli
description: Guidance for using the google-maps-cli reverse-engineered Google Maps business lookup CLI. Covers search, details, output formats, and limitations. Based on REA reverse-engineering evidence (see EVIDENCE.md).
---

# google-maps-cli Skill

Use this skill when you need to fetch basic business information from Google Maps
without the official Google Maps Platform API key. The CLI uses endpoints
discovered through REA reverse-engineering of the Google Maps website
(`https://www.google.com/maps`).

## What this skill covers

- `search <query> <location>` — Find businesses matching a query near a location
- `details <place-id>` — Get full information for a business (placeholder)
- Output formats: table (default), json, csv
- Rate limits and session token requirements
- Limitations of reverse-engineered endpoints

## When to use

- User wants business data from Google Maps (name, address, rating, category, place ID, coordinates)
- User does not want to use the official Google Maps Platform API (requires billing/key)
- User needs a lightweight CLI for occasional lookups

## When NOT to use

- High-volume or commercial use (rate limits apply)
- Need for guaranteed uptime or SLA (endpoints are undocumented and internal)
- Need for place details, reviews, photos, or directions (not yet implemented)
- Production applications requiring stable APIs

## Commands

### Search

```
google-maps-cli search <query> <location> [--format table|json|csv] [--limit <n>] [--browser] [--headless]
```

Options:
- `--format table|json|csv` — Output format (default: table)
- `--limit <n>` — Maximum results (default: 20)
- `--browser` — Use a real Chrome browser (Playwright) to bypass session-context requirement
- `--headless` — Run browser headless (default when --browser is used)

Examples:
```
google-maps-cli search "coffee" "Seattle, WA"
google-maps-cli search "pizza" "New York, NY" --format json
google-maps-cli search "restaurant" "Portland, OR" --format csv --limit 10
google-maps-cli search "coffee" "Portland, OR" --browser --headless --format json
```

### Details

```
google-maps-cli details <place-id>
```

**Note:** Details lookup is not yet implemented. The `/maps/rpc/` endpoint was
discovered in REA analysis but not wired up.

## Session token requirement

The `vt/pb=` search endpoint requires session-specific protobuf parameters
(e.g. `!27m{timestamp}!299{timestamp}`) that are bound to a browser session.
Without a valid session context, Google returns HTTP 400.

**Recommended approach:** Use `--browser` to launch a real Chrome browser via
Playwright. The browser provides the required session context automatically:

```
google-maps-cli search "coffee" "Portland, OR" --browser --headless
```

**Alternative:** Capture a session token manually with REA:

1. Run REA browser capture:
   ```
   rea capture-browser-scenario --start-url https://www.google.com/maps/search/<query>
   ```
2. Extract the `27m...!299...m...` parameters from the captured URL.
3. Pass them via `--session-token <tok>`.

## Output examples

### Table format

```
Search results for "coffee" (20 businesses found):

placeId           | name                        | category     | rating | lat          | lng
------------------|-----------------------------|--------------|--------|--------------|--------------
/g/11g_nsmll      | Target                      | coffee_shop  |        | 47.608648    | -122.338791
...
```

### JSON format

```json
{
  "query": "coffee",
  "totalCount": 20,
  "businesses": [
    {
      "placeId": "/g/11g_nsmll",
      "name": "Target",
      "category": "coffee_shop",
      "lat": 47.608648,
      "lng": -122.338791
    }
  ]
}
```

## Limitations

- Endpoints are undocumented and internal to Google — may change without notice
- Rate limits may apply — add delays between requests
- Session tokens are browser-bound — use `--browser` or capture fresh tokens via REA
- Place details, reviews, photos, directions not yet implemented
- DOM field extraction is best-effort — Google's class names change frequently
- Response is protobuf-encoded JSON — custom parser required for direct API calls

## Evidence

All reverse-engineering findings are documented in `EVIDENCE.md` in the project
root, including:
- Browser capture evidence (network traffic)
- Downloaded JavaScript bundles analyzed with REA
- The `vt/pb=` search endpoint format
- Protobuf-encoded JSON response structure
- Limitations and unknowns

## Project location

`~/projects/google-maps-cli/`

## Related REA skill

The `reverse-engineer-anything` skill provides guidance for performing REA
analysis on web targets and other artifacts. Use it when you need to discover
additional endpoints or analyze the JavaScript bundles further.
