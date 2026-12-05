/**
 * Location geocoding using OpenStreetMap Nominatim (free, no API key).
 *
 * Converts a human-readable location string (e.g. "Seattle, WA") to
 * latitude/longitude coordinates for use with the Google Maps search endpoint.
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

    // Prefer city/town results over broader regions
    const best = results.find(
      (r) => r.type === "city" || r.type === "town" || r.type === "village"
    ) ?? results[0];

    return [parseFloat(best.lat), parseFloat(best.lon)];
  } catch (err) {
    throw new Error(
      `Geocoding failed for "${location}": ${err instanceof Error ? err.message : String(err)}`
    );
  }
}
