import { describe, it, expect } from "vitest";
import { buildSearchUrl } from "../src/search.js";

describe("buildSearchUrl", () => {
  it("builds a valid vt/pb= URL", () => {
    const url = buildSearchUrl("coffee shops", 47.6062, -122.3321, 3, "27m197!299174093m196");
    expect(url.startsWith("https://www.google.com/maps/vt/pb=")).toBe(true);
    expect(url).toContain("coffee%20shops");
    expect(url).toContain("!1m4!1m3!1i3!2i0!3i0");
    expect(url).toContain("!27m197!299174093m196");
  });

  it("encodes the query parameter", () => {
    const url = buildSearchUrl("pizza new york", 40.7128, -74.006, 13);
    expect(url).toContain("pizza%20new%20york");
  });

  it("includes lat/lng coordinates", () => {
    const url = buildSearchUrl("test", 47.6062, -122.3321, 3);
    expect(url).toContain("!2m2!3d476062000!4d-1223321000");
  });

  it("defaults zoom to 3", () => {
    const url = buildSearchUrl("test", 0, 0);
    expect(url).toContain("!1i3!");
  });
});
