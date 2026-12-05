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
  const headers = ["placeId", "name", "address", "category", "rating", "reviewCount", "lat", "lng", "phone", "website", "hours", "openStatus"];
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
    b.openStatus ?? "",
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

  const truncate = (v: string, n: number): string => (v.length > n ? `${v.slice(0, n - 1)}…` : v);
  const columns: Array<[string, (b: Business) => string]> = [
    ["name", (b) => truncate(b.name ?? "", 40)],
    ["category", (b) => b.category ?? ""],
    ["rating", (b) => (b.rating ?? "").toString()],
    ["reviews", (b) => (b.reviewCount ?? "").toString()],
    ["address", (b) => truncate(b.address ?? "", 60)],
    ["placeId", (b) => b.placeId ?? ""],
  ];

  const rows = result.businesses.map((b) => columns.map(([, get]) => get(b)));
  const widths = columns.map(([name], i) => Math.max(name.length, ...rows.map((r) => r[i].length)));
  const line = (cells: string[]): string => cells.map((c, i) => c.padEnd(widths[i])).join(" | ").trimEnd();

  const count = result.businesses.length;
  let output = `Search results for "${result.query}" (${count} business${count !== 1 ? "es" : ""} found):\n\n`;
  output += `${line(columns.map(([name]) => name))}\n`;
  output += `${widths.map((w) => "-".repeat(w)).join("-+-")}\n`;
  for (const row of rows) output += `${line(row)}\n`;
  output += `\nUse --format json for every field (coordinates, phone, website, hours).\n`;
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
  if (b.openStatus) output += `Status:      ${b.openStatus}\n`;
  return output;
}
