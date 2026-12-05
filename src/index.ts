#!/usr/bin/env node
/**
 * google-maps-cli — Reverse-engineered Google Maps business lookup CLI.
 *
 * Fetches basic business information from Google Maps without the official
 * Google Maps Platform API. Uses the JSON search endpoint discovered through
 * REA reverse-engineering of the Google Maps website (see EVIDENCE.md).
 *
 * Commands:
 *   search <query> [location]   Find businesses matching a query in a place
 *   details <place-id>          Get full information for a business (placeholder)
 */

import { searchBusinesses, ResponseShapeError, DEFAULT_SPAN_M, type Viewport } from "./search.js";
import { haversineKm, parseLatLng } from "./geo.js";
import { geocodeLocation } from "./geocode.js";
import { formatResults } from "./output.js";
import type { OutputFormat, SearchResult } from "./types.js";

/** Options that never take a value, so they cannot swallow the next argument. */
const BOOLEAN_FLAGS = new Set(["verify"]);
const VALUE_FLAGS = new Set(["format", "limit", "hl", "gl", "ll", "span"]);

/** Distance (km) between Google's resolved area and Nominatim before `--verify` warns. */
const VERIFY_WARN_KM = 30;

function printHelp(): void {
  console.log(`
google-maps-cli — Reverse-engineered Google Maps business lookup

Usage:
  google-maps-cli search <query> [location] [options]
  google-maps-cli search <query> --ll <lat,lng> [options]
  google-maps-cli details <place-id>
  google-maps-cli --help

Options:
  --format <format>   Output format: table (default), json, csv
  --limit <n>         Maximum results (default: 20; fetched 20 per request)
  --ll <lat,lng>      Search around coordinates instead of a place name
  --span <metres>     Map height for --ll (default: 5000); a bias, not a boundary
  --hl <lang>         Interface language (default: en)
  --gl <region>       Region bias, e.g. ph (default: none)
  --verify            Cross-check Google's resolved area against OpenStreetMap geocoding
  --help              Show this help message

The place is resolved by Google itself. "search restaurants BGC" searches
"restaurants in BGC"; without a location or --ll Google uses your IP location.

Examples:
  google-maps-cli search "restaurants" "BGC"
  google-maps-cli search "coffee" "Seattle, WA" --format json
  google-maps-cli search "pizza" "Makati" --verify
  google-maps-cli search "restaurants" "BGC" --limit 60
  google-maps-cli search "coffee" --ll 14.5509,121.0510

WARNING: This tool uses undocumented Google Maps endpoints discovered through
reverse engineering. They may change or stop working without notice.
Rate limits may apply. Do not use for commercial or high-volume purposes.
`);
}

function parseArgs(argv: string[]): { command: string; args: string[]; options: Record<string, string> } {
  const options: Record<string, string> = {};
  const args: string[] = [];
  let command = "";

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    } else if (arg.startsWith("--")) {
      const [name, inline] = arg.slice(2).split(/=(.*)/s);
      if (BOOLEAN_FLAGS.has(name)) {
        options[name] = inline ?? "true";
        continue;
      }
      if (!VALUE_FLAGS.has(name)) {
        throw new Error(`Unknown option --${name} (see --help)`);
      }
      // A value may start with a single "-" (southern latitudes).
      const value = inline ?? (argv[i + 1]?.startsWith("--") ? undefined : argv[++i]);
      if (!value) throw new Error(`Option --${name} needs a value`);
      options[name] = value;
    } else if (!command) {
      command = arg;
    } else {
      args.push(arg);
    }
  }

  return { command, args, options };
}

async function verifyArea(location: string, result: SearchResult): Promise<void> {
  if (!result.area) {
    console.error("Verify: the response has no search area to compare.");
    return;
  }
  try {
    const coords = await geocodeLocation(location);
    if (!coords) {
      console.error(`Verify: OpenStreetMap could not resolve "${location}"; nothing to compare.`);
      return;
    }
    const km = haversineKm(result.area, { lat: coords[0], lng: coords[1] });
    const note = km > VERIFY_WARN_KM ? "WARNING: Google and OpenStreetMap disagree" : "OK";
    console.error(`Verify: ${note} (${km.toFixed(1)} km apart; OSM ${coords[0].toFixed(4)}, ${coords[1].toFixed(4)})`);
  } catch (err) {
    console.error(`Verify skipped: ${err instanceof Error ? err.message : String(err)}`);
  }
}

async function main(): Promise<void> {
  const { command, args, options } = parseArgs(process.argv.slice(2));

  if (!command) {
    printHelp();
    process.exit(1);
  }

  const format = (options.format as OutputFormat) ?? "table";
  const limit = parseInt(options.limit ?? "20", 10) || 20;

  try {
    switch (command) {
      case "search": {
        if (args.length < 1) {
          console.error("Usage: google-maps-cli search <query> [location]");
          console.error('Example: google-maps-cli search "restaurants" "BGC"');
          process.exit(1);
        }

        const query = args[0];
        const location = args[1] ?? null;
        let near: Viewport | undefined;
        if (options.ll !== undefined) {
          const point = parseLatLng(options.ll);
          if (!point) throw new Error(`Invalid --ll "${options.ll}": expected lat,lng`);
          if (location) throw new Error("Give either a location name or --ll, not both");
          const span = Number(options.span ?? DEFAULT_SPAN_M);
          if (!(span > 0)) throw new Error(`Invalid --span "${options.span}": expected metres`);
          near = { ...point, span };
        } else if (options.span !== undefined) {
          throw new Error("--span only applies with --ll");
        } else if (!location) {
          console.error("No location given: Google will use your IP location (results near you).");
        }

        const result = await searchBusinesses(query, location, { limit, near, hl: options.hl, gl: options.gl });

        console.error(`Query: "${result.query}"`);
        if (result.area) {
          console.error(`Google resolved the search area to ${result.area.lat.toFixed(4)}, ${result.area.lng.toFixed(4)}`);
        }
        if (options.verify === "true" && location) {
          await verifyArea(location, result);
        }

        console.log(formatResults(result, format));
        break;
      }

      case "details": {
        if (args.length < 1) {
          console.error("Usage: google-maps-cli details <place-id>");
          process.exit(1);
        }
        console.error(`Details lookup for "${args[0]}" is not yet implemented.`);
        process.exit(1);
      }

      default: {
        console.error(`Unknown command: ${command}`);
        printHelp();
        process.exit(1);
      }
    }
  } catch (err) {
    const prefix = err instanceof ResponseShapeError ? "Unexpected response from Google: " : "";
    console.error(`Error: ${prefix}${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
