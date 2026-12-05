import { describe, it, expect } from "vitest";
import { buildSearchUrl, composeQuery, escapePbString } from "../src/search.js";

function pbOf(url: string): string {
  return new URL(url).searchParams.get("pb") ?? "";
}

describe("composeQuery", () => {
  it("puts the place in the query text so Google resolves it", () => {
    expect(composeQuery("restaurants", "BGC")).toBe("restaurants in BGC");
    expect(composeQuery(" coffee ", " Seattle, WA ")).toBe("coffee in Seattle, WA");
  });

  it("leaves the query alone without a place", () => {
    expect(composeQuery("restaurants")).toBe("restaurants");
    expect(composeQuery("restaurants", "  ")).toBe("restaurants");
    expect(composeQuery("restaurants", null)).toBe("restaurants");
  });
});

describe("buildSearchUrl", () => {
  const url = buildSearchUrl("restaurants in BGC");

  it("targets the search?tbm=map JSON endpoint, not the vt/pb tile endpoint", () => {
    expect(url.startsWith("https://www.google.com/search?")).toBe(true);
    expect(new URL(url).searchParams.get("tbm")).toBe("map");
    expect(url).not.toContain("vt/pb=");
  });

  it("carries the query in both q and pb", () => {
    expect(new URL(url).searchParams.get("q")).toBe("restaurants in BGC");
    expect(pbOf(url).startsWith("!1srestaurants in BGC!7i20!10b1!12m")).toBe(true);
  });

  it("fills the placeholder and carries no session-bound tokens", () => {
    expect(pbOf(url)).not.toContain("{Q}");
    expect(pbOf(url)).not.toContain("!22m5");
  });

  it("escapes pb control characters in the query", () => {
    expect(escapePbString("a!b*c")).toBe("a*21b*2Ac");
    expect(pbOf(buildSearchUrl("bar *special!"))).toContain("!1sbar *2Aspecial*21!7i20");
  });

  it("sets hl to en by default and only adds gl when asked", () => {
    expect(new URL(url).searchParams.get("hl")).toBe("en");
    expect(new URL(url).searchParams.has("gl")).toBe(false);
    expect(new URL(buildSearchUrl("x", { gl: "ph", hl: "tl" })).searchParams.get("gl")).toBe("ph");
  });
});

describe("buildSearchUrl paging and coordinates", () => {
  it("adds the offset after the page size only when non-zero", () => {
    expect(pbOf(buildSearchUrl("x", { offset: 40 }))).toContain("!7i20!8i40!10b1");
    expect(pbOf(buildSearchUrl("x", { offset: 0 }))).not.toContain("!8i40");
    expect(pbOf(buildSearchUrl("x"))).toContain("!1sx!7i20!10b1");
  });

  it("puts the viewport between the query and the page size", () => {
    const pb = pbOf(buildSearchUrl("coffee", { near: { lat: -33.8, lng: 151.2, span: 800 } }));
    expect(pb).toContain("!1scoffee!4m8!1m3!1d800!2d151.2!3d-33.8!3m2!1i1024!2i768!4f13.1!7i20");
  });
});
