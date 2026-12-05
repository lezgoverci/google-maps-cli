import { describe, it, expect } from "vitest";
import { formatResults, formatBusiness } from "../src/output.js";
import type { Business, SearchResult } from "../src/types.js";

const sampleBusiness: Business = {
  placeId: "/g/11g_nsmll",
  name: "Target",
  address: "720 5th Ave, Seattle, WA 98101",
  category: "coffee_shop",
  rating: 4.2,
  reviewCount: 150,
  lat: 47.608648,
  lng: -122.338791,
  phone: "+1 206-555-0123",
  website: "https://example.com",
  hours: "Open 24 hours",
  internalId: "6093487612874927337",
};

const sampleResult: SearchResult = {
  query: "coffee",
  businesses: [sampleBusiness],
  totalCount: 1,
};

describe("formatResults", () => {
  it("formats as JSON", () => {
    const output = formatResults(sampleResult, "json");
    const parsed = JSON.parse(output);
    expect(parsed.query).toBe("coffee");
    expect(parsed.businesses[0].name).toBe("Target");
  });

  it("formats as CSV", () => {
    const output = formatResults(sampleResult, "csv");
    expect(output).toContain("placeId,name,address,category");
    expect(output).toContain("/g/11g_nsmll");
    expect(output).toContain("Target");
  });

  it("formats as table", () => {
    const output = formatResults(sampleResult, "table");
    expect(output).toContain("Target");
    expect(output).toContain("coffee_shop");
  });

  it("handles empty results", () => {
    const empty: SearchResult = { query: "none", businesses: [], totalCount: 0 };
    const output = formatResults(empty, "table");
    expect(output).toContain("No businesses found");
  });
});

describe("formatBusiness", () => {
  it("formats a single business", () => {
    const output = formatBusiness(sampleBusiness);
    expect(output).toMatch(/Name:\s+Target/);
    expect(output).toMatch(/Place ID:\s+\/g\/11g_nsmll/);
    expect(output).toMatch(/Rating:\s+4\.2\/5/);
    expect(output).toMatch(/Reviews:\s+150/);
  });

  it("handles missing fields", () => {
    const minimal: Business = {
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
    const output = formatBusiness(minimal);
    expect(output).toMatch(/Name:\s+N\/A/);
    expect(output).toMatch(/Place ID:\s+N\/A/);
  });
});
