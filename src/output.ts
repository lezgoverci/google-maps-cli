/**
 * Output formatters for search results.
 * Supports table, JSON, and CSV formats.
 */

import type { Business, OutputFormat, SearchResult } from "./types.js";

/**
 * Format search results for display.
 */
export function formatResults(result: SearchResult, format: OutputFormat): string {
  switch (format) {
    case "json":
      return formatJson(result);
    case "csv":
      return formatCsv(result);
    case "table":
    default:
      return formatTable(result);
  }
}

/**
 * Format as JSON.
 */
function formatJson(result: SearchResult): string {
  return JSON.stringify(
    {
      query: result.query,
      totalCount: result.totalCount,
      businesses: result.businesses,
    },
    null,
    2
  );
}

/**
 * Format as CSV.
 */
function formatCsv(result: SearchResult): string {
  const headers = ["placeId", "name", "address", "category", "rating", "reviewCount", "lat", "lng", "phone", "website", "hours"];
  const rows = result.businesses.map((b) => [
    b.placeId ?? "",
    b.name ?? "",
    b.address ?? "",
    b.category ?? "",
    b.rating ?? "",
    b.reviewCount ?? "",
    b.lat ?? "",
    b.lng ?? "",
    b.phone ?? "",
    b.website ?? "",
    b.hours ?? "",
  ]);

  const escapeCsv = (val: string | number): string => {
    const s = String(val);
    if (s.includes(",") || s.includes('"') || s.includes("\n")) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const lines = [headers.join(","), ...rows.map((row) => row.map(escapeCsv).join(","))];
  return lines.join("\n");
}

/**
 * Format as a human-readable table.
 */
function formatTable(result: SearchResult): string {
  if (result.businesses.length === 0) {
    return `No businesses found for "${result.query}".\n`;
  }

  // Calculate column widths
  const cols = ["placeId", "name", "category", "rating", "lat", "lng"];
  const widths: Record<string, number> = {};
  for (const col of cols) {
    widths[col] = col.length;
  }

  for (const b of result.businesses) {
    widths.placeId = Math.max(widths.placeId, (b.placeId ?? "").length);
    widths.name = Math.max(widths.name, (b.name ?? "").length);
    widths.category = Math.max(widths.category, (b.category ?? "").length);
    widths.rating = Math.max(widths.rating, (b.rating ?? "").toString().length);
    widths.lat = Math.max(widths.lat, (b.lat ?? "").toString().length);
    widths.lng = Math.max(widths.lng, (b.lng ?? "").toString().length);
  }

  const pad = (val: string, width: number): string => val.padEnd(width);
  const separator = cols.map((c) => "-".repeat(widths[c])).join("-+-");

  let output = `Search results for "${result.query}" (${result.businesses.length} business${result.businesses.length !== 1 ? "es" : ""} found):\n\n`;
  output += `${pad("placeId", widths.placeId)} | ${pad("name", widths.name)} | ${pad("category", widths.category)} | ${pad("rating", widths.rating)} | ${pad("lat", widths.lat)} | ${pad("lng", widths.lng)}\n`;
  output += `${separator}\n`;

  for (const b of result.businesses) {
    output += `${pad(b.placeId ?? "", widths.placeId)} | ${pad(b.name ?? "", widths.name)} | ${pad(b.category ?? "", widths.category)} | ${pad((b.rating ?? "").toString(), widths.rating)} | ${pad((b.lat ?? "").toString(), widths.lat)} | ${pad((b.lng ?? "").toString(), widths.lng)}\n`;
  }

  output += `\nUse 'google-maps-cli details <place-id>' for full business information.\n`;
  return output;
}

/**
 * Format a single business for display.
 */
export function formatBusiness(b: Business): string {
  let output = "";
  output += `Name:        ${b.name ?? "N/A"}\n`;
  output += `Place ID:    ${b.placeId ?? "N/A"}\n`;
  if (b.address) output += `Address:     ${b.address}\n`;
  if (b.category) output += `Category:    ${b.category}\n`;
  if (b.rating !== null) output += `Rating:      ${b.rating}/5\n`;
  if (b.reviewCount !== null) output += `Reviews:     ${b.reviewCount}\n`;
  if (b.lat !== null && b.lng !== null) output += `Coordinates: ${b.lat}, ${b.lng}\n`;
  if (b.phone) output += `Phone:       ${b.phone}\n`;
  if (b.website) output += `Website:     ${b.website}\n`;
  if (b.hours) output += `Hours:       ${b.hours}\n`;
  return output;
}
