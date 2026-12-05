import { describe, it, expect } from "vitest";
import { MockAgent } from "undici";
import { fetchText, RateLimitError } from "../src/client.js";

type Reply = [status: number, body: string, headers?: Record<string, string>];

function mock(...replies: Reply[]) {
  const agent = new MockAgent();
  agent.disableNetConnect();
  for (const [status, body, headers] of replies) {
    agent.get("https://www.google.com").intercept({ path: "/search" }).reply(status, body, { headers });
  }
  const sleeps: number[] = [];
  return { sleeps, opts: { dispatcher: agent, sleep: async (ms: number) => void sleeps.push(ms) } };
}

const URL_ = "https://www.google.com/search";
/** Backoff waits only (the 1 s throttle also sleeps). */
const backoffs = (sleeps: number[]) => sleeps.filter((ms) => ms >= 2000);

describe("fetchText rate limits", () => {
  it("retries a 429 and returns the next success", async () => {
    const { sleeps, opts } = mock([429, "slow down"], [200, "ok"]);
    await expect(fetchText(URL_, opts)).resolves.toBe("ok");
    expect(backoffs(sleeps)).toEqual([2000]);
  });

  it("honors Retry-After", async () => {
    const { sleeps, opts } = mock([503, "", { "retry-after": "7" }], [200, "ok"]);
    await fetchText(URL_, opts);
    expect(backoffs(sleeps)).toEqual([7000]);
  });

  it("gives up after three retries", async () => {
    const { sleeps, opts } = mock([429, ""], [429, ""], [429, ""], [429, ""]);
    await expect(fetchText(URL_, opts)).rejects.toThrow(RateLimitError);
    expect(backoffs(sleeps)).toEqual([2000, 4000, 8000]);
  });

  it("does not wait out a very long Retry-After", async () => {
    const { sleeps, opts } = mock([429, "", { "retry-after": "3600" }]);
    await expect(fetchText(URL_, opts)).rejects.toThrow(RateLimitError);
    expect(backoffs(sleeps)).toEqual([]);
  });

  it("does not retry a CAPTCHA redirect", async () => {
    const { sleeps, opts } = mock([302, "", { location: "https://www.google.com/sorry/index" }]);
    await expect(fetchText(URL_, opts)).rejects.toThrow(/CAPTCHA/);
    expect(backoffs(sleeps)).toEqual([]);
  });
});

describe("fetchText bad requests", () => {
  it("retries a one-off 400", async () => {
    const { opts } = mock([400, ""], [200, "ok"]);
    await expect(fetchText(URL_, opts)).resolves.toBe("ok");
  });

  it("fails on a repeated 400", async () => {
    const { opts } = mock([400, ""], [400, ""]);
    await expect(fetchText(URL_, opts)).rejects.toThrow(/status 400/);
  });
});
