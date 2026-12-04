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
# Search for businesses
google-maps-cli search "coffee" "Seattle, WA"
google-maps-cli search "pizza" "New York, NY" --format json
google-maps-cli search "restaurant" "Portland, OR" --format csv --limit 10

# Get details for a specific business (placeholder — not yet implemented)
google-maps-cli details /g/11g_nsmll
```

## Output Formats

- `table` (default) — Human-readable table
- `json` — Structured JSON
- `csv` — Comma-separated values

## Project Structure

```
src/
  index.ts      # CLI entry point
  client.ts     # HTTP client with rate limiting
  search.ts     # Search via vt/pb= endpoint + response parser
  output.ts     # Table/JSON/CSV formatters
  types.ts      # Core data model
  config.ts     # Endpoint and header configuration
test/
  fixtures/     # REA capture evidence and downloaded JS bundles
EVIDENCE.md     # Complete reverse-engineering evidence
PROJECT_PLAN.md # Implementation plan
```

## Reverse Engineering Evidence

All endpoint discovery is documented in `EVIDENCE.md`, including:

- Browser capture evidence (HAR-equivalent network traffic)
- Downloaded JavaScript bundles analyzed with REA
- The `vt/pb=` search endpoint format
- Protobuf-encoded JSON response structure
- Limitations and unknowns

## Development

```bash
npm run build   # Compile TypeScript
npm start       # Run the CLI
npm test        # Run tests
```

## License

MIT
