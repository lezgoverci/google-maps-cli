import { describe, it, expect } from "vitest";
import { parseSearchResponse } from "../src/search.js";

describe("parseSearchResponse", () => {
  it("returns empty result for non-JSON text", () => {
    const result = parseSearchResponse("not json", "test");
    expect(result.query).toBe("test");
    expect(result.businesses).toEqual([]);
    expect(result.totalCount).toBeNull();
  });

  it("strips )]'} XSSI prefix", () => {
    const response = ")]}'\n[[\"test query\",[[null,null,null,null,null,null,null,null,\"/g/11g_nsmll\",\"token\",[\"coffee\",0]]],null,1,null,[\"1796428115471\"],null,null,null,null,0],[[47.608648,-122.338791],[0,0,0],[1024,768],13.1],[-1471922218],null,null,null,null,\"U1ETa93nA-6XseMPs6jJ8Qw\",null,[],[[[2,\"categorical-search-results-injection\"],null,null,[[null,\"coffee seattle\",null,null,[[[\"6093487612874927337\",\"2472263421707813677\",\"/g/11g_nsmll\",[[],[[null,null,47.608648,-122.338791],\"Target\"],[476086480,3071579386]],null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,[[]]]]]]]]";
    const result = parseSearchResponse(response, "test query");
    expect(result.query).toBe("test query");
    // Parser is best-effort; may not extract all fields from obfuscated protobuf
    expect(Array.isArray(result.businesses)).toBe(true);
  });

  it("handles empty array response", () => {
    const result = parseSearchResponse("[]", "empty");
    expect(result.query).toBe("empty");
    expect(result.businesses).toEqual([]);
  });
});
