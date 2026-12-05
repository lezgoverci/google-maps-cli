import { describe, it, expect } from "vitest";
import { searchBusinesses } from "../src/search.js";
import { parseLatLng } from "../src/geo.js";

/** A response page holding places with the given IDs. */
function page(ids: number[], lat = 14.55, lng = 121.05): string {
  if (ids.length === 0) {
    return JSON.stringify([["q", [[null, null, null, null, null, null, null, null, "ei", "v", null, null, ["v", "/search?q=q"]]]]]);
  }
  const root: unknown[] = new Array(65).fill(null);
  root[64] = ids.map((id) => {
    const place: unknown[] = new Array(79).fill(null);
    place[9] = [null, null, lat, lng];
    place[11] = `Place ${id}`;
    place[78] = `id-${id}`;
    return [null, place];
  });
  return JSON.stringify(root);
}

const range = (from: number, n: number) => Array.from({ length: n }, (_, i) => from + i);

function pages(...bodies: string[]) {
  const urls: string[] = [];
  const fetchPage = async (url: string) => {
    urls.push(url);
    return bodies[urls.length - 1] ?? page([]);
  };
  return { urls, fetchPage };
}

describe("searchBusinesses paging", () => {
  it("requests further pages until the limit", async () => {
    const { urls, fetchPage } = pages(page(range(0, 20)), page(range(20, 20)), page(range(40, 20)));
    const result = await searchBusinesses("q", null, { limit: 45, fetchPage });
    expect(result.businesses).toHaveLength(45);
    expect(urls).toHaveLength(3);
    expect(decodeURIComponent(urls[2])).toContain("!8i40");
  });

  it("stops at a short page", async () => {
    const { urls, fetchPage } = pages(page(range(0, 20)), page(range(20, 5)));
    expect((await searchBusinesses("q", null, { limit: 100, fetchPage })).businesses).toHaveLength(25);
    expect(urls).toHaveLength(2);
  });

  it("stops at an empty page", async () => {
    const { urls, fetchPage } = pages(page(range(0, 20)));
    expect((await searchBusinesses("q", null, { limit: 100, fetchPage })).businesses).toHaveLength(20);
    expect(urls).toHaveLength(2);
  });

  it("removes duplicates and stops when a page adds nothing", async () => {
    const same = page(range(0, 20));
    const { urls, fetchPage } = pages(same, same, same);
    expect((await searchBusinesses("q", null, { limit: 100, fetchPage })).businesses).toHaveLength(20);
    expect(urls).toHaveLength(2);
  });
});

describe("searchBusinesses with coordinates", () => {
  const near = { lat: -40, lng: -140 };

  it("fails when Google returns places far from the point", async () => {
    const { fetchPage } = pages(page(range(0, 3)));
    await expect(searchBusinesses("q", null, { near, fetchPage })).rejects.toThrow(/found nothing near/);
  });

  it("keeps results close to the point", async () => {
    const { fetchPage } = pages(page(range(0, 3)));
    const result = await searchBusinesses("q", null, { near: { lat: 14.5, lng: 121 }, fetchPage });
    expect(result.businesses).toHaveLength(3);
  });
});

describe("parseLatLng", () => {
  it("accepts negative values and spaces", () => {
    expect(parseLatLng("-33.8, 151.2")).toEqual({ lat: -33.8, lng: 151.2 });
  });

  it("rejects incomplete or out-of-range input", () => {
    for (const bad of ["14.5", "14.5,", "a,b", "91,0", "0,181", "1,2,3"]) expect(parseLatLng(bad)).toBeNull();
  });
});
