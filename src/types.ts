/**
 * Core data model for businesses returned by the reverse-engineered
 * Google Maps search endpoint. All fields are optional because Google's
 * protobuf-encoded responses omit fields that are absent or unknown.
 */

export interface Business {
  /** Google Maps place ID (e.g. "/g/11g_nsmll") */
  placeId: string | null;
  /** Business name */
  name: string | null;
  /** Street address */
  address: string | null;
  /** Business category (e.g. "coffee_shop", "cafe", "restaurant") */
  category: string | null;
  /** Rating out of 5, or null if not available */
  rating: number | null;
  /** Number of reviews, or null if not available */
  reviewCount: number | null;
  /** Latitude */
  lat: number | null;
  /** Longitude */
  lng: number | null;
  /** Phone number */
  phone: string | null;
  /** Website URL */
  website: string | null;
  /** Human-readable hours (e.g. "Open 24 hours") */
  hours: string | null;
  /** Raw internal ID from the response */
  internalId: string | null;
}

/**
 * Search result container.
 */
export interface SearchResult {
  query: string;
  businesses: Business[];
  totalCount: number | null;
}

/**
 * Output format options.
 */
export type OutputFormat = "table" | "json" | "csv";
