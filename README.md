# google-maps-cli

Reverse-engineered Google Maps business lookup CLI. Fetches basic business
information (name, address, rating, category, place ID, coordinates) from
Google Maps **without** the official Google Maps Platform API key.

Built using REA reverse-engineering of the Google Maps website
(`https://www.google.com/maps`). All endpoint and parameter values were
discovered through browser capture evidence and JavaScript bundle analysis.

## ⚠️ Important Warnings

- This tool uses **undocumented, internal Google Maps endpoints** discovered
  through reverse engineering. These endpoints may change or stop working
  without notice.
- **Rate limits may apply.** Do not use for commercial or high-volume purposes.
- Do not use the official Google Maps Platform API (requires billing and an
  API key) — this tool intentionally avoids it.
- Treat all reverse-engineered endpoint info as subject to change.

## Install

```bash
cd ~/projects/google-maps-cli
npm install
npm run build
```

## Usage

```bash
# Search for businesses in a place (Google resolves the place itself)
google-maps-cli search "restaurants" "BGC"
google-maps-cli search "coffee" "Seattle, WA" --format json
google-maps-cli search "restaurant" "Portland, OR" --format csv --limit 10

# Cross-check the area Google resolved against OpenStreetMap
google-maps-cli search "pizza" "Makati" --verify

# More than 20 results (fetched in pages of 20)
google-maps-cli search "restaurants" "BGC" --limit 60

# Search around coordinates instead of a place name
google-maps-cli search "coffee" --ll 14.5509,121.0510 --span 2000

# Get details for a specific business (placeholder — not yet implemented)
google-maps-cli details /g/11g_nsmll
```

## How location works

The place is part of the query text: `search "restaurants" "BGC"` searches
`restaurants in BGC`, and Google resolves "BGC" itself. The CLI prints the area
Google resolved to (`Google resolved the search area to 14.5536, 121.0499`).
Without a location Google uses your IP location, so results are "near you";
the CLI warns when that happens.

`--ll <lat,lng>` centres the search on coordinates. `--span` (map height in
metres, default 5000) is a bias: Google may return places outside it. If the
closest result is more than 200 km away, the CLI fails instead of printing
places from somewhere else.

## Limits and errors

- Results are paged 20 at a time, one request per second. "restaurants in BGC" ended at 148.
- A search with no results prints "No businesses found" and exits 0.
- HTTP 429/503 are retried after 2, 4 and 8 seconds (or `Retry-After`, up to 60 s). A CAPTCHA page fails immediately.
- An unrecognized response fails with `Unexpected response from Google`.

## Output Formats

- `table` (default) — Human-readable table
- `json` — Structured JSON
- `csv` — Comma-separated values

## Project Structure

```
src/
  index.ts      # CLI entry point
  client.ts     # HTTP client with rate limiting
  search.ts     # search?tbm=map URL builder + JSON response parser
  pb-template.ts# Request template captured with REA
  client.ts     # HTTP requests, throttling, retries
  geo.ts        # Distance and lat,lng parsing
  geocode.ts    # Nominatim cross-check used by --verify
  output.ts     # Table/JSON/CSV formatters
  types.ts      # Core data model
  config.ts     # Endpoint and header configuration
test/
  fixtures/     # REA capture evidence, the real search response, downloaded JS bundles
skills/         # Agent skill for using this CLI
EVIDENCE.md     # Complete reverse-engineering evidence
PROJECT_PLAN.md # Implementation plan
HANDOFF.md      # State, decisions and next steps for the next agent
```

## Reverse Engineering Evidence

All endpoint discovery is documented in `EVIDENCE.md`, including:

- Browser capture evidence (HAR-equivalent network traffic)
- Downloaded JavaScript bundles analyzed with REA
- The `search?tbm=map` JSON endpoint, its request template and response index map (§6)
- Limitations and unknowns

## Development

```bash
npm run build   # Compile TypeScript
npm start       # Run the CLI
npm test        # Run tests
```

## License

MIT
