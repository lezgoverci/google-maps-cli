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

- `search <query> [location]` — Find businesses matching a query in a place (Google resolves the place)
- `details <place-id>` — Get full information for a business (placeholder)
- Output formats: table (default), json, csv
- How location is resolved, and rate limits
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
google-maps-cli search <query> [location] [--format table|json|csv] [--limit <n>] [--hl <lang>] [--gl <region>] [--verify]
google-maps-cli search <query> --ll <lat,lng> [--span <metres>] [options]
```

Options:
- `--format table|json|csv` — Output format (default: table). Use `json` for every field.
- `--limit <n>` — Maximum results (default 20; fetched in pages of 20, one request per second)
- `--ll <lat,lng>` — Search around coordinates (not together with a location)
- `--span <metres>` — Map height for `--ll` (default 5000); a bias, not a boundary
- `--hl <lang>` / `--gl <region>` — Interface language / region bias (both optional)
- `--verify` — Cross-check the area Google resolved against OpenStreetMap; warns if >30 km apart

Examples:
```
google-maps-cli search "restaurants" "BGC"
google-maps-cli search "coffee" "Seattle, WA" --format json
google-maps-cli search "pizza" "Makati" --verify
```

**Always pass a location or `--ll`.** The place becomes part of the query ("restaurants in
BGC") and Google resolves it. Without one, Google uses the machine's IP location
and returns places near the user, which is rarely what was asked.

### Details

```
google-maps-cli details <place-id>
```

**Note:** Details lookup is not yet implemented. The `/maps/rpc/` endpoint was
discovered in REA analysis but not wired up.

## How it works

The CLI calls `https://www.google.com/search?tbm=map&...&pb=...`, the endpoint the
Google Maps web app itself uses for its result list. It returns JSON, which is
parsed by position (index map in `EVIDENCE.md` §6). It is plain HTTP; no cookies
or session token are needed.

A search with no results prints "No businesses found" (exit 0). Rate limiting
(429/503) is retried with backoff; if the CLI reports a CAPTCHA, stop and wait.

If the response is not the expected shape, the CLI exits with
`Unexpected response from Google: ...` rather than printing guessed data. When
that happens, re-capture with REA (see `HANDOFF.md`) and update the index map.

## Output examples

### JSON format (abridged)

```json
{
  "query": "restaurants in BGC",
  "totalCount": 20,
  "businesses": [
    {
      "placeId": "ChIJoydnpk7JlzMRnSDntlQ9zvM",
      "name": "Tartufo Ristorante - BGC",
      "address": "G/F, One Maridien 9th Avenue, corner 27th Street, Taguig, 1634 Metro Manila",
      "category": "Italian restaurant",
      "rating": 4.8,
      "reviewCount": 2127,
      "lat": 14.5485826,
      "lng": 121.05055279999999,
      "phone": "+63 917 142 2392",
      "website": "https://facebook.com/tartuforistorante",
      "hours": "8 AM–12 AM",
      "openStatus": "Open · Closes 12 AM"
    }
  ]
}
```

## Limitations

- Endpoints are undocumented and internal to Google — may change without notice
- Rate limits may apply — add delays between requests
- Result lists end eventually (148 for "restaurants in BGC")
- Place details, reviews, photos, directions not yet implemented
- Positional JSON: indices may shift if Google changes the response (the parser fails loudly)
- `--ll` is a bias: sparse areas return places farther away; over 200 km is an error

## Evidence

All reverse-engineering findings are documented in `EVIDENCE.md` in the project
root, including:
- Browser capture evidence (network traffic)
- Downloaded JavaScript bundles analyzed with REA
- The `search?tbm=map` request template and response index map (§6)
- Limitations and unknowns

## Project location

`~/projects/google-maps-cli/`

## Related REA skill

The `reverse-engineer-anything` skill provides guidance for performing REA
analysis on web targets and other artifacts. Use it when you need to discover
additional endpoints or analyze the JavaScript bundles further.
