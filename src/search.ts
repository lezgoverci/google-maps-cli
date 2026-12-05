/**
 * Search businesses via the reverse-engineered Google Maps vt/pb= endpoint.
 *
 * The endpoint is a protobuf-encoded GET request discovered through REA
 * browser capture evidence (see EVIDENCE.md). The response is also
 * protobuf-encoded JSON with a ")]}'" XSSI prefix.
 *
 * NOTE: This endpoint is undocumented and internal to Google. It may change
 * or stop working at any time. Rate limits may apply.
 *
 * SESSION TOKEN REQUIREMENT:
 * The vt/pb= endpoint requires session-specific protobuf parameters
 * (e.g. `!27m{timestamp}!299174093m{timestamp}`) that are only valid for
 * the duration of a browser session. Without a valid session token from a
 * live browser capture, Google returns HTTP 400. To make this work in
 * production, capture a fresh session token using:
 *   rea capture-browser-scenario --start-url https://www.google.com/maps
 * and extract the `27m...!299...m...` parameters from the captured URL.
 */

import { fetchText } from "./client.js";
import type { Business, SearchResult } from "./types.js";

/**
 * Build the vt/pb= search URL for a query at a given center point.
 *
 * The URL format is derived from REA capture evidence. Parameter values
 * (zoom, x, y, token, tracking flags) are taken from observed requests.
 *
 * @param sessionToken - Optional session token prefix (e.g. "27m226!299174093m225").
 *   If omitted, Google will likely return 400 Bad Request.
 */
export function buildSearchUrl(
  query: string,
  lat: number,
  lng: number,
  zoom = 3,
  sessionToken?: string
): string {
  // Token value observed in REA browser capture. May need refresh as Google
  // changes session tokens.
  const token = 805572696;
  const encodedQuery = encodeURIComponent(query);
  const x = 0;
  const y = 0;
  const session = sessionToken ?? "27m226!299174093m225";

  const parts: string[] = [];

  parts.push("https://www.google.com/maps/vt/pb=");
  parts.push(`!1m4!1m3!1i${zoom}!2i${x}!3i${y}!2m3!1e0!2sm!3i${token}!2m2!1e2!2scategorical-search-results-injection`);
  parts.push("!3m8!2sen!3sph!5e1105!12m4!1e68!2m2!1sset!2sRoadmap!4e0!5m1!1e0!");
  parts.push(
    "!23i1368782!23i1368785!23i4861626!23i10211310!23i1381938!23i47054629" +
    "!23i47029525!23i72272233!23i72272234!23i72272236!23i94255677!23i72860224" +
    "!23i100760045!23i100799651!23i72549439!23i100760230"
  );
  parts.push(`!${session}!2s${encodedQuery}!`);
  parts.push(
    "5m28!1m2!1y6093487612874927337!2y2472263421707813677!2s%2Fg%2F11g_nsmll!3m10!1m5!1i-1471922218!2i0!3i0!4e0!6s%2Faclk%3Fsa%3DL%26ai%3DDChsSEwjOnK2d-LqYAxVwrWYCHWYjKUYYACICCAEQBBoCc20%26co%3D1%26ase%3D2%26gclid%3DEAIaIgocChMIzpytnfi6mAMVcK1mAh1mIylGEBAYASDIARIChAnw_wcB%26cid%3DCAASuwHkaPkWzdj_5HRMIXMBRrpEqu84IFgKb_5fjctCyaOkHpVRY2yIRo-aYoTtybK60EGlCcjcFWWxiHgPIG-KriZE_p2MjGUptyiedNog5c1Qxsa-XgUrzeo_uvetWs-5PHsUYDR4Q5cZqRdLfuJg9s4DvBu_MoCMtWsFpPFQYjgt_2NSx6KdOgwfpyLXlnZcJMHb6aTs_ISIYKUKRLdRFItO_0qCgVPu0_3zJaqnMx1_uDShlvg-Tjbc7Ezq%26cce%3D2%26category%3Dacrcp_v1_32%26sig%3dAOD64_1MtI2shCQMu5mPntmkBX0dKVXnTg%26adurl%3D%26lsa%3DCBAQARgBIhMInd2mnfi6mAMV7ktsBh0zVDLOKAE%26ei%3dU1ETa93nA-6XseMPs6jJ8Qw%26rct%3dj"
  );
  parts.push(`!2m2!3d${Math.round(lat * 1e7)}!4d${Math.round(lng * 1e7)}!3sTarget!4m2!1x${Math.round(lat * 1e7)}!2x${Math.round(lng * 1e7)}!20m9!1m5!1i-1471922218!2i0!3i0!4e0!6s%2Faclk%3Fsa%3DL%26ai%3DDChsSEwjOnK2d-LqYAxVwrWYCHWYjKUYYACICCAEQBBoCc20%26co%3D1%26ase%3D2%26gclid%3DEAIaIgocChMIzpytnfi6mAMVcK1mAh1mIylGEBAYASDIARIChAnw_wcB%26cid%3DCAASuwHkaPkWzdj_5HRMIXMBRrpEqu84IFgKb_5fjctCyaOkHpVRY2yIRo-aYoTtybK60EGlCcjcFWWxiHgPIG-KriZE_p2MjGUptyiedNog5c1Qxsa-XgUrzeo_uvetWs-5PHsUYDR4Q5cZqRdLfuJg9s4DvBu_MoCMtWsFpPFQYjgt_2NSx6KdOgwfpyLXlnZcJMHb6aTs_ISIYKUKRLdRFItO_0qCgVPu0_3zJaqnMx1_uDShlvg-Tjbc7Ezq%26cce%3D2%26category%3Dacrcp_v1_32%26sig%3dAOD64_1MtI2shCQMu5mPntmkBX0dKVXnTg%26adurl%3D%26lsa%3DCBAQARgBIhMInd2mnfi6mAMV7ktsBh0zVDLOKAE%26ei%3dU1ETa93nA-6XseMPs6jJ8Qw%26rct%3dj!2b1!4sTarget!6sCafe!5m8!1m2!1y0!2y0!2s%2Fg%2F1pp2tzznf!4m2!1x476089633!2x3071562318!15sgcid%3Acoffee_shop!5m8!1m2!1y0!2y0!2s%2Fg%2F11mkfh1ydv!4m2!1x85039953!2x1246062389!15sgcid%3Acoffee_shop!6e4!8e1!13m11!1m9!1m2!1scoffee_shop!3f0.7052639!1m2!1scafe!3f0.56432235!1m2!1sstore!3f0.35581785!2f0.7052639!17b1`);

  return parts.join("");
}

/**
 * Strip the ")]}'" XSSI prefix from a Google protobuf-JSON response.
 */
function stripXssiPrefix(text: string): string {
  const prefix = ")]}'";
  if (text.startsWith(prefix)) {
    return text.slice(prefix.length);
  }
  return text;
}

/**
 * Parse a protobuf-encoded JSON response into Business objects.
 *
 * Google Maps returns responses as nested arrays rather than named objects.
 * The array indices correspond to specific fields (determined through REA
 * evidence). This parser is best-effort and may miss fields as Google
 * changes the format.
 *
 * Exported for testing.
 */
export function parseSearchResponse(text: string, query: string): SearchResult {
  const cleaned = stripXssiPrefix(text.trim());

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    // If JSON parsing fails, return empty result — the response may be
    // binary protobuf rather than JSON text.
    return { query, businesses: [], totalCount: null };
  }

  const businesses: Business[] = [];

  // The response is a deeply nested array. Navigate to the results section.
  // Based on REA evidence, results are nested at a specific path.
  const navigate = (arr: unknown[], path: number[]): unknown => {
    let current: unknown = arr;
    for (const idx of path) {
      if (!Array.isArray(current) || idx < 0 || idx >= current.length) {
        return undefined;
      }
      current = current[idx];
    }
    return current;
  };

  // The results array appears to be at a variable path depending on the
  // response structure. We search for it recursively.
  function findResults(obj: unknown): unknown[] | undefined {
    if (!Array.isArray(obj)) return undefined;

    // Look for an array whose elements are business result arrays
    // (start with [null, null, ... placeId, ... name])
    for (let i = 0; i < obj.length; i++) {
      const item = obj[i];
      if (Array.isArray(item)) {
        // Check if this looks like a result container
        const candidate = findBusinessContainer(item);
        if (candidate) {
          return candidate;
        }
        const deeper = findResults(item);
        if (deeper) return deeper;
      }
    }
    return undefined;
  }

  function findBusinessContainer(arr: unknown[]): unknown[] | undefined {
    // A business container array has place IDs (strings starting with /g/ or /m/)
    // at recognizable positions
    for (let i = 0; i < Math.min(arr.length, 20); i++) {
      const item = arr[i];
      if (typeof item === "string" && (item.startsWith("/g/") || item.startsWith("/m/"))) {
        return arr;
      }
      if (Array.isArray(item)) {
        const deeper = findBusinessContainer(item);
        if (deeper) return deeper;
      }
    }
    return undefined;
  }

  const results = findResults(parsed);
  if (results) {
    for (const result of results) {
      if (!Array.isArray(result)) continue;

      const business: Business = {
        placeId: null,
        name: null,
        address: null,
        category: null,
        rating: null,
        reviewCount: null,
        lat: null,
        lng: null,
        phone: null,
        website: null,
        hours: null,
        internalId: null,
      };

      // Place ID is typically a string starting with /g/ or /m/
      for (const item of result) {
        if (typeof item === "string" && (item.startsWith("/g/") || item.startsWith("/m/"))) {
          business.placeId = item;
          break;
        }
      }

      // Name is typically a string near the place ID
      for (const item of result) {
        if (typeof item === "string" && item !== business.placeId && item.length > 1 && item.length < 100) {
          // Skip URLs and tracking strings
          if (!item.startsWith("http") && !item.startsWith("/") && !item.includes("%")) {
            business.name = item;
            break;
          }
        }
      }

      // Coordinates: look for number pairs in valid lat/lng ranges
      for (let i = 0; i < result.length; i++) {
        const item = result[i];
        if (typeof item === "number" && Math.abs(item) > 1 && Math.abs(item) < 180) {
          // Could be lat or lng
          if (business.lat === null && Math.abs(item) <= 90) {
            business.lat = item;
          } else if (business.lng === null && Math.abs(item) <= 180) {
            business.lng = item;
          }
        }
      }

      if (business.placeId || business.name) {
        businesses.push(business);
      }
    }
  }

  return { query, businesses, totalCount: businesses.length > 0 ? businesses.length : null };
}

/**
 * Search for businesses matching a query near a location.
 *
 * @param query - Search query (e.g. "coffee", "pizza", "restaurant")
 * @param lat - Center latitude
 * @param lng - Center longitude
 * @param limit - Maximum results to return
 */
export async function searchBusinesses(
  query: string,
  lat: number,
  lng: number,
  limit: number = 20,
  sessionToken?: string
): Promise<SearchResult> {
  const url = buildSearchUrl(query, lat, lng, 3, sessionToken);
  const text = await fetchText(url);
  const result = parseSearchResponse(text, query);
  result.businesses = result.businesses.slice(0, limit);
  return result;
}
