/**
 * Location geocoding using OpenStreetMap Nominatim (free, no API key).
 *
 * Converts a human-readable location string (e.g. "Seattle, WA") to
 * latitude/longitude coordinates. The search itself does NOT need this: Google
 * resolves the place from the query text. It is only used by `--verify` to
 * cross-check the area Google resolved.
 *
 * NOTE: Nominatim has a usage policy — max 1 request per second, and you
 * should include a descriptive User-Agent. See:
 * https://operations.osmfoundation.org/policies/nominatim/
 */

import { request } from "undici";

/**
 * Geocoding result from Nominatim.
 */
interface NominatimResult {
  lat: string;
  lon: string;
  display_name: string;
  type?: string;
  importance?: number;
}

/**
 * Geocode a location string to latitude/longitude.
 *
 * @param location - Human-readable location (e.g. "Seattle, WA", "New York, NY")
 * @returns [latitude, longitude] or null if not found
 */
export async function geocodeLocation(location: string): Promise<[number, number] | null> {
  const encoded = encodeURIComponent(location);
  const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encoded}&limit=5`;

  try {
    const { statusCode, body } = await request(url, {
      method: "GET",
      headers: {
        "User-Agent": "google-maps-cli/0.1.0 (https://github.com/cruzr/google-maps-cli)",
        "Accept": "application/json",
      },
    } as Parameters<typeof request>[1]);

    if (statusCode < 200 || statusCode >= 300) {
      throw new Error(`Nominatim request failed with status ${statusCode}`);
    }

    const text = await body.text?.() ?? "";
    const results: NominatimResult[] = JSON.parse(text);

    if (results.length === 0) {
      return null;
    }

    // Nominatim orders results by importance; the first is the best match.
    // (Preferring cities over neighborhoods picked the wrong place for areas like BGC.)
    const best = results[0];

    return [parseFloat(best.lat), parseFloat(best.lon)];
  } catch (err) {
    throw new Error(
      `Geocoding failed for "${location}": ${err instanceof Error ? err.message : String(err)}`
    );
  }
}
