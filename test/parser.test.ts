import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import { parseSearchResponse, ResponseShapeError } from "../src/search.js";

// Real responses from the plain-HTTP endpoint (EVIDENCE.md §6).
const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}.raw.txt`, import.meta.url), "utf8");
const BGC = fixture("tbm-map-restaurants-in-bgc");

describe("parseSearchResponse (real BGC fixture)", () => {
  const result = parseSearchResponse(BGC, "restaurants in BGC");

  it("returns the 20 results Google sent", () => {
    expect(result.businesses).toHaveLength(20);
    expect(result.totalCount).toBe(20);
  });

  it("maps every field of the first business", () => {
    expect(result.businesses[0]).toEqual({
      placeId: "ChIJoydnpk7JlzMRnSDntlQ9zvM",
      name: "Tartufo Ristorante - BGC",
      address: "G/F, One Maridien 9th Avenue, corner 27th Street, Taguig, 1634 Metro Manila",
      category: "Italian restaurant",
      categories: ["Italian restaurant"],
      rating: 4.8,
      reviewCount: 2175,
      lat: 14.5485826,
      lng: 121.05055279999999,
      phone: "+63 917 142 2392",
      website: "https://facebook.com/tartuforistorante",
      hours: "8 AM–12 AM",
      openStatus: "Open · Closes 12 AM",
      internalId: "0x3397c94ea66727a3:0xf3ce3d54b6e7209d",
      knowledgeGraphId: "/g/11shsxt2nq",
    });
  });

  it("keeps all categories and the first as the primary one", () => {
    const bolero = result.businesses.find((b) => b.name === "Bolero | BGC Restaurant");
    expect(bolero?.category).toBe("Restaurant");
    expect(bolero?.categories).toContain("Tapas bar");
  });

  it("only returns places in BGC, Taguig (regression: results were 'near me')", () => {
    for (const b of result.businesses) {
      expect(b.lat).toBeGreaterThan(14.53);
      expect(b.lat).toBeLessThan(14.58);
      expect(b.lng).toBeGreaterThan(121.03);
      expect(b.lng).toBeLessThan(121.07);
    }
  });

  it("reports the area Google resolved the search to", () => {
    expect(result.area?.lat).toBeCloseTo(14.5536, 3);
    expect(result.area?.lng).toBeCloseTo(121.0489, 3);
  });

  it("fills the core fields for every business", () => {
    for (const b of result.businesses) {
      expect(b.name).toBeTruthy();
      expect(b.placeId).toMatch(/^ChIJ/);
      expect(b.address).toBeTruthy();
      expect(b.rating).toBeGreaterThan(0);
      expect(b.reviewCount).toBeGreaterThan(0);
    }
  });

  it("leaves optional fields null instead of guessing", () => {
    const noSite = result.businesses.find((b) => b.name === "Soi Chicken - BGC");
    expect(noSite?.website).toBeNull();
  });
});

describe("parseSearchResponse (other response shapes)", () => {
  it("reads a single exact match", () => {
    const { businesses } = parseSearchResponse(fixture("tbm-map-single-result"), "Tartufo Ristorante BGC");
    expect(businesses).toHaveLength(1);
    expect(businesses[0]).toMatchObject({ name: "Tartufo Ristorante - BGC", reviewCount: 2175 });
  });

  it("returns an empty list, not an error, for a search with no results", () => {
    const result = parseSearchResponse(fixture("tbm-map-no-results"), "zzqxjv wkplm");
    expect(result.businesses).toEqual([]);
    expect(result.totalCount).toBe(0);
  });

  it("still throws if the results move somewhere unknown", () => {
    const root = JSON.parse(BGC.trim().slice(4).replace(/\/\*""\*\/$/, ""));
    root[64] = null;
    expect(() => parseSearchResponse(JSON.stringify(root), "q")).toThrow(ResponseShapeError);
  });
});

describe("parseSearchResponse (failure modes)", () => {
  it("throws on non-JSON such as a consent or block page", () => {
    expect(() => parseSearchResponse("<html>consent</html>", "q")).toThrow(ResponseShapeError);
  });

  it("throws when JSON is not the expected array", () => {
    expect(() => parseSearchResponse(')]}\'\n{"a":1}', "q")).toThrow(ResponseShapeError);
  });

  it("throws when no result list is present", () => {
    expect(() => parseSearchResponse(")]}'\n[[\"q\"],[[0,0,0]]]", "q")).toThrow(/Unrecognized response/);
  });

  it("accepts a sparse place with only a name and coordinates", () => {
    const place: unknown[] = new Array(12).fill(null);
    place[9] = [null, null, 14.5, 121.0];
    place[11] = "Sparse Cafe";
    const root: unknown[] = new Array(65).fill(null);
    root[64] = [[null, place]];
    const result = parseSearchResponse(")]}'\n" + JSON.stringify(root), "q");
    expect(result.businesses[0]).toMatchObject({ name: "Sparse Cafe", lat: 14.5, lng: 121, rating: null, phone: null });
  });
});
