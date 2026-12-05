/**
 * Configuration for the google-maps-cli reverse-engineered client.
 *
 * All endpoint and parameter values are derived from REA reverse-engineering
 * evidence (see EVIDENCE.md). The official Google Maps Platform API is NOT used.
 */

export const GMAPS_BASE_URL = "https://www.google.com/maps";

/**
 * Default browser-like headers observed in REA browser captures.
 * These help the server treat the CLI request as coming from the web UI.
 */
export const DEFAULT_HEADERS: Record<string, string> = {
  "Accept": "*/*",
  "Accept-Language": "en-US,en;q=0.9",
  "Referer": "https://www.google.com/maps/",
  "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36",
};

/**
 * Request timeout in milliseconds.
 */
export const REQUEST_TIMEOUT_MS = 30000;

/**
 * Maximum number of search results to return by default.
 */
export const DEFAULT_LIMIT = 20;

/**
 * Minimum delay (ms) between requests to avoid rate limiting.
 */
export const MIN_REQUEST_DELAY_MS = 1000;

/** Waits before retrying a 429/503, one entry per retry. */
export const RETRY_DELAYS_MS = [2000, 4000, 8000];

/** A Retry-After longer than this fails immediately instead of waiting. */
export const MAX_RETRY_AFTER_MS = 60000;
