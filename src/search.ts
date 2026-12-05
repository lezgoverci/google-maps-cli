/**
 * Search businesses via the Google Maps search endpoint used by the web app:
 *
 *   GET https://www.google.com/search?tbm=map&authuser=0&hl=en&q=<query>&pb=<template>
 *
 * The response is JSON (prefixed with the ")]}'" XSSI guard) in Google's
 * positional-array form. Field positions below were verified against a real
 * response recorded with REA: test/fixtures/tbm-map-restaurants-in-bgc.raw.txt
 * (see EVIDENCE.md §6 for the full index map).
 *
 * LOCATION: the place is part of the query text ("restaurants in BGC") and
 * Google resolves it. Without a place, Google falls back to the caller's IP
 * location ("near me"), which is the bug this module avoids.
 *
 * Instead of a place name, a search can be centred on coordinates (a viewport
 * block in "pb"). Results are paged 20 at a time with "!8i<offset>".
 *
 * NOTE: undocumented, internal endpoint. It may change without notice; the
 * parser therefore fails loudly (ResponseShapeError) instead of guessing.
 */

import { fetchText } from "./client.js";
import { PB_TEMPLATE } from "./pb-template.js";
import { DEFAULT_LIMIT } from "./config.js";
import { haversineKm, type LatLng } from "./geo.js";
import type { Business, SearchResult } from "./types.js";

export const SEARCH_ENDPOINT = "https://www.google.com/search";

/** Results per request, as set by "!7i20" in the template. */
export const PAGE_SIZE = 20;

/** Default viewport height in metres for coordinate searches. */
export const DEFAULT_SPAN_M = 5000;

/** If even the closest result is farther than this, Google ignored the coordinates. */
const MAX_NEAREST_KM = 200;

/** Raised when a response is not the JSON shape this parser was verified against. */
export class ResponseShapeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ResponseShapeError";
  }
}

/** Coordinates to centre a search on. */
export interface Viewport extends LatLng {
  /** Viewport height in metres (default 5000). A bias, not a hard boundary. */
  span?: number;
}

export interface SearchUrlOptions {
  /** Interface language (default "en") */
  hl?: string;
  /** Region bias, e.g. "ph". Omitted unless given. */
  gl?: string;
  /** Centre the search on coordinates instead of a place name */
  near?: Viewport;
  /** Number of results to skip */
  offset?: number;
}

/** Combine a query and a place the way a person would type it: "restaurants in BGC". */
export function composeQuery(query: string, location?: string | null): string {
  const place = location?.trim();
  return place ? `${query.trim()} in ${place}` : query.trim();
}

/** Escape a string for use inside a pb (protobuf-in-URL) value. */
export function escapePbString(value: string): string {
  return value.replace(/\*/g, "*2A").replace(/!/g, "*21");
}

/** Build the search URL for an already-composed query. */
export function buildSearchUrl(query: string, opts: SearchUrlOptions = {}): string {
  const { near, offset = 0 } = opts;
  // pb order: query, viewport (!4m8), page size (!7i), offset (!8i).
  const viewport = near
    ? `!4m8!1m3!1d${near.span ?? DEFAULT_SPAN_M}!2d${near.lng}!3d${near.lat}!3m2!1i1024!2i768!4f13.1`
    : "";
  const page = `!7i${PAGE_SIZE}${offset > 0 ? `!8i${offset}` : ""}`;
  const pb = PB_TEMPLATE.replace(`!7i${PAGE_SIZE}`, () => viewport + page).replace("{Q}", () =>
    escapePbString(query)
  );
  const params = new URLSearchParams({ tbm: "map", authuser: "0", hl: opts.hl ?? "en" });
  if (opts.gl) params.set("gl", opts.gl);
  params.set("q", query);
  return `${SEARCH_ENDPOINT}?${params.toString()}&pb=${encodeURIComponent(pb)}`;
}

/** Safe nested index into Google's positional arrays. */
function at(value: unknown, ...path: number[]): unknown {
  let cur = value;
  for (const i of path) {
    if (!Array.isArray(cur) || i >= cur.length) return undefined;
    cur = cur[i];
  }
  return cur;
}

/** Non-empty string with Google's non-breaking spaces (U+00A0, U+202F) normalized to plain spaces. */
const str = (v: unknown): string | null =>
  typeof v === "string" && v.length > 0 ? v.replace(/[\u00a0\u202f]/g, " ") : null;
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

// Strip the XSSI guard (")]}'" line) and any trailing empty-comment marker.
function stripGuards(text: string): string {
  let t = text.trim();
  if (t.startsWith(")]}'")) t = t.slice(4);
  t = t.trim();
  if (t.endsWith('/*""*/')) t = t.slice(0, -6).trim();
  return t;
}

/** A result entry is [?, place] where place[11] is the name and place[9] the coordinates. */
function isEntry(e: unknown): e is unknown[] {
  return Array.isArray(e) && typeof at(e, 1, 11) === "string" && Array.isArray(at(e, 1, 9));
}

function locateResults(root: unknown[]): unknown[][] | null {
  const candidates = [64, ...root.keys()].filter((i, n, a) => a.indexOf(i) === n);
  for (const i of candidates) {
    const list = root[i];
    if (Array.isArray(list) && list.length > 0 && list.every(isEntry)) return list as unknown[][];
  }
  return null;
}

/** A search that matches one place exactly puts it here instead of in the list. */
function locateSingle(root: unknown[]): unknown[][] | null {
  const entry = [null, at(root, 0, 1, 0, 14)];
  return isEntry(entry) ? [entry] : null;
}

/**
 * The shape of a response with no results: no list, and a single header entry
 * that has no place but does carry a "/search?q=" link. Anything else without
 * results is treated as a format change.
 */
function isEmptyResponse(root: unknown[]): boolean {
  const header = at(root, 0, 1);
  const link = at(header, 0, 12, 1);
  return (
    typeof at(root, 0, 0) === "string" &&
    root[64] == null &&
    Array.isArray(header) &&
    header.length === 1 &&
    at(header, 0, 14) == null &&
    typeof link === "string" &&
    link.startsWith("/search?q=")
  );
}

function mapPlace(p: unknown): Business {
  const categories = (Array.isArray(at(p, 13)) ? (at(p, 13) as unknown[]) : [])
    .map(str)
    .filter((c): c is string => c !== null);

  const addressLines = Array.isArray(at(p, 2)) ? (at(p, 2) as unknown[]).map(str).filter(Boolean) : [];
  const phones = Array.isArray(at(p, 178, 0, 1)) ? (at(p, 178, 0, 1) as unknown[]) : [];
  const international = phones.map((x) => str(at(x, 0))).find((x) => x?.startsWith("+"));

  const slots = at(p, 203, 0, 0, 3);
  const hours = Array.isArray(slots)
    ? slots.map((s) => str(at(s, 0))).filter(Boolean).join(", ") || null
    : null;

  return {
    placeId: str(at(p, 78)),
    name: str(at(p, 11)),
    address: str(at(p, 39)) ?? (addressLines.length ? addressLines.join(", ") : null),
    category: categories[0] ?? null,
    categories,
    rating: num(at(p, 4, 7)),
    reviewCount: num(at(p, 4, 8)),
    lat: num(at(p, 9, 2)),
    lng: num(at(p, 9, 3)),
    phone: international ?? str(at(p, 178, 0, 0)),
    website: str(at(p, 7, 0)),
    hours,
    openStatus: str(at(p, 203, 1, 4, 0)),
    internalId: str(at(p, 10)),
    knowledgeGraphId: str(at(p, 89)),
  };
}

/**
 * Parse a search response into businesses. A search with no results returns an
 * empty list. Throws ResponseShapeError when the text is not JSON or matches no
 * known shape, rather than returning guessed data.
 *
 * Exported for testing.
 */
export function parseSearchResponse(text: string, query: string): SearchResult {
  let root: unknown;
  try {
    root = JSON.parse(stripGuards(text));
  } catch {
    throw new ResponseShapeError(
      `Response is not JSON (starts with: ${JSON.stringify(text.slice(0, 80))}). ` +
        `Google may have returned a consent or block page.`
    );
  }
  if (!Array.isArray(root)) {
    throw new ResponseShapeError("Response JSON is not the expected top-level array.");
  }

  const entries = locateResults(root) ?? locateSingle(root) ?? (isEmptyResponse(root) ? [] : null);
  if (!entries) {
    throw new ResponseShapeError(
      `Unrecognized response for "${query}": Google may have changed the format (see EVIDENCE.md §6).`
    );
  }

  const lat = num(at(root, 1, 0, 2));
  const lng = num(at(root, 1, 0, 1));
  const businesses = entries.map((e) => mapPlace(at(e, 1)));

  return {
    query,
    businesses,
    totalCount: businesses.length,
    area: lat !== null && lng !== null ? { lat, lng } : null,
  };
}

export interface SearchOptions extends Omit<SearchUrlOptions, "offset"> {
  /** Maximum results; pages are requested until this or the end is reached */
  limit?: number;
  /** Replaces the HTTP request (used by tests) */
  fetchPage?: (url: string) => Promise<string>;
}

/** Google falls back to the caller's IP location when it finds nothing near a point. */
function assertNear(near: LatLng, businesses: Business[]): void {
  const distances = businesses.flatMap((b) =>
    b.lat !== null && b.lng !== null ? [haversineKm(near, { lat: b.lat, lng: b.lng })] : []
  );
  const nearest = Math.min(...distances);
  if (distances.length > 0 && nearest > MAX_NEAREST_KM) {
    throw new Error(
      `Google found nothing near ${near.lat}, ${near.lng} and returned places ${Math.round(nearest)} km away instead.`
    );
  }
}

/**
 * Search for businesses. Give either a `location` name ("BGC", "Seattle, WA"),
 * which Google resolves, or coordinates in `opts.near`.
 */
export async function searchBusinesses(
  query: string,
  location?: string | null,
  opts: SearchOptions = {}
): Promise<SearchResult> {
  const { limit = DEFAULT_LIMIT, fetchPage = fetchText, ...urlOptions } = opts;
  const composed = composeQuery(query, location);
  const found = new Map<string, Business>();
  let area: SearchResult["area"] = null;

  for (let offset = 0; found.size < limit; offset += PAGE_SIZE) {
    const text = await fetchPage(buildSearchUrl(composed, { ...urlOptions, offset }));
    const page = parseSearchResponse(text, composed);
    if (offset === 0) {
      area = page.area;
      if (opts.near) assertNear(opts.near, page.businesses);
    }

    const before = found.size;
    page.businesses.forEach((b, i) => found.set(b.placeId ?? b.internalId ?? `${offset}:${i}`, b));
    // A short page is the last one; a page with nothing new would loop forever.
    if (page.businesses.length < PAGE_SIZE || found.size === before) break;
  }

  const businesses = [...found.values()].slice(0, limit);
  return { query: composed, businesses, totalCount: businesses.length, area };
}
