import { describe, it, expect } from "vitest";
import { mkdtemp, readdir, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { operations } from "../src/operations/index.js";
import { manifest, findInput } from "../src/manifest.js";

/** A response page holding places with the given IDs (same shape as search.test.ts). */
function page(ids: number[]): string {
  const root: unknown[] = new Array(65).fill(null);
  root[64] = ids.map((id) => {
    const place: unknown[] = new Array(79).fill(null);
    place[9] = [null, null, 14.55, 121.05];
    place[11] = `Place ${id}`;
    place[78] = `id-${id}`;
    return [null, place];
  });
  return JSON.stringify(root);
}

function fakeGoogle() {
  let calls = 0;
  return {
    get calls() {
      return calls;
    },
    fetchPage: async () => {
      calls++;
      return page([1, 2, 3]);
    },
  };
}

const newRun = async () => ({ runId: "run-1", runDir: await mkdtemp(join(tmpdir(), "gmaps-run-")) });

describe("find operation", () => {
  it("returns a summary and writes result.json", async () => {
    const google = fakeGoogle();
    const ctx = await newRun();
    const out = await operations.find({ query: "barber", location: "BGC" }, ctx, google);
    expect(out.count).toBe(3);
    expect(out.resultPath).toBe("result.json");
    expect(out.businesses.map((b) => b.name)).toEqual(["Place 1", "Place 2", "Place 3"]);
    const saved = JSON.parse(await readFile(join(ctx.runDir, "result.json"), "utf8"));
    expect(saved.runId).toBe("run-1");
    expect(saved.result.businesses).toHaveLength(3);
  });

  it("run again with the same run id: same answer, no second Google request, no second file", async () => {
    const google = fakeGoogle();
    const ctx = await newRun();
    const first = await operations.find({ query: "barber", location: "BGC" }, ctx, google);
    const second = await operations.find({ query: "barber", location: "BGC" }, ctx, google);
    expect(second).toEqual(first);
    expect(google.calls).toBe(1);
    expect(await readdir(ctx.runDir)).toEqual(["result.json"]);
  });

  it("refuses the same run id with a different input", async () => {
    const google = fakeGoogle();
    const ctx = await newRun();
    await operations.find({ query: "barber", location: "BGC" }, ctx, google);
    await expect(operations.find({ query: "cafe", location: "BGC" }, ctx, google)).rejects.toThrow(/different input/);
  });

  it("rejects a bad input before any request", async () => {
    const google = fakeGoogle();
    const ctx = await newRun();
    await expect(operations.find({ query: "" }, ctx, google)).rejects.toThrow();
    await expect(
      operations.find({ query: "x", location: "BGC", near: { lat: 1, lng: 1 } }, ctx, google)
    ).rejects.toThrow(/either/);
    expect(google.calls).toBe(0);
  });
});

describe("manifest", () => {
  it("describes find and turns into JSON Schema for the model", () => {
    const schema = z.toJSONSchema(manifest.operations.find.input) as { properties: Record<string, unknown> };
    expect(Object.keys(schema.properties)).toEqual(["query", "location", "near", "limit", "hl", "gl"]);
    expect(findInput.safeParse({ query: "x" }).success).toBe(true);
  });

  it("is pure: imports only zod", async () => {
    const src = await readFile(new URL("../src/manifest.ts", import.meta.url), "utf8");
    const imports = [...src.matchAll(/^import .* from "(.*)";$/gm)].map((m) => m[1]);
    expect(imports).toEqual(["zod"]);
  });
});
