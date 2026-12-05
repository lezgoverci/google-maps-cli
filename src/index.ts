#!/usr/bin/env node
/**
 * google-maps-cli — Reverse-engineered Google Maps business lookup CLI.
 *
 * Fetches basic business information from Google Maps without the official
 * Google Maps Platform API. Uses endpoints discovered through REA
 * reverse-engineering of the Google Maps website (see EVIDENCE.md).
 *
 * Commands:
 *   search <query> <location>   Find businesses matching a query near a location
 *   details <place-id>          Get full information for a business (placeholder)
 */

import { searchBusinesses } from "./search.js";
import { searchBusinessesWithBrowser } from "./browser-client.js";
import { geocodeLocation } from "./geocode.js";
import { formatResults, formatBusiness } from "./output.js";
import type { OutputFormat } from "./types.js";

function printHelp(): void {
  console.log(`
google-maps-cli — Reverse-engineered Google Maps business lookup

Usage:
  google-maps-cli search <query> <location> [--format table|json|csv] [--limit <n>] [--browser] [--headless]
  google-maps-cli details <place-id>
  google-maps-cli --help

Options:
  --format <format>      Output format: table (default), json, csv
  --limit <n>            Maximum number of results to return (default: 20)
  --session-token <tok>  Session token for vt/pb= endpoint (from REA browser capture)
  --browser              Use a real Chrome browser (Playwright) to bypass session-context requirement
  --headless             Run browser in headless mode (default when --browser is used)
  --help                 Show this help message

Examples:
  google-maps-cli search "coffee" "Seattle, WA"
  google-maps-cli search "pizza" "New York, NY" --format json
  google-maps-cli details /g/11g_nsmll

WARNING: This tool uses undocumented Google Maps endpoints discovered through
reverse engineering. These endpoints may change or stop working without notice.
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
      const eqIdx = arg.indexOf("=");
      if (eqIdx !== -1) {
        options[arg.slice(2, eqIdx)] = arg.slice(eqIdx + 1);
      } else if (i + 1 < argv.length && !argv[i + 1].startsWith("-")) {
        options[arg.slice(2)] = argv[++i];
      } else {
        options[arg.slice(2)] = "true";
      }
    } else if (!command) {
      command = arg;
    } else {
      args.push(arg);
    }
  }

  return { command, args, options };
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
        if (args.length < 2) {
          console.error("Usage: google-maps-cli search <query> <location>");
          console.error("Example: google-maps-cli search \"coffee\" \"Seattle, WA\"");
          process.exit(1);
        }

        const query = args[0];
        const location = args[1];

        console.error(`Geocoding "${location}"...`);
        const coords = await geocodeLocation(location);
        if (!coords) {
          console.error(`Error: Could not geocode location "${location}".`);
          process.exit(1);
        }
        const [lat, lng] = coords;
        console.error(`Resolved "${location}" to ${lat}, ${lng}\n`);

        const useBrowser = options["browser"] === "true";
        const headless = options["headless"] !== "false";
        const sessionToken = options["session-token"] ?? undefined;

        let result: import("./types.js").SearchResult;

        if (useBrowser) {
          console.error(`Launching Chrome browser for session-aware search...`);
          result = await searchBusinessesWithBrowser(query, lat, lng, limit, {
            headless,
          });
        } else {
          console.error(`Using direct HTTP request (may return 400 without session token)...`);
          result = await searchBusinesses(query, lat, lng, limit, sessionToken);
        }

        console.log(formatResults(result, format));
        break;
      }

      case "details": {
        if (args.length < 1) {
          console.error("Usage: google-maps-cli details <place-id>");
          console.error("Example: google-maps-cli details /g/11g_nsmll");
          process.exit(1);
        }

        const placeId = args[0];
        console.error(`Details lookup for place ID "${placeId}" is not yet implemented.`);
        console.error(`The /maps/rpc/ endpoint was discovered in REA analysis but not yet wired up.`);
        process.exit(1);
      }

      default: {
        console.error(`Unknown command: ${command}`);
        printHelp();
        process.exit(1);
      }
    }
  } catch (err) {
    console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(`Fatal: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
