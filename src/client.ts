/**
 * HTTP client for the reverse-engineered Google Maps search endpoint.
 *
 * Sends browser-like headers observed in REA captures, keeps a minimum delay
 * between requests, and backs off when Google signals a rate limit.
 */

import { request, type Dispatcher } from "undici";
import { DEFAULT_HEADERS, REQUEST_TIMEOUT_MS, MIN_REQUEST_DELAY_MS, RETRY_DELAYS_MS, MAX_RETRY_AFTER_MS } from "./config.js";

export class GoogleMapsError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.statusCode = statusCode;
    this.name = "GoogleMapsError";
  }
}

/** Google refused the request because of its volume. */
export class RateLimitError extends GoogleMapsError {
  constructor(message: string, statusCode: number) {
    super(message, statusCode);
    this.name = "RateLimitError";
  }
}

export interface FetchOptions {
  /** Custom undici dispatcher (used by tests) */
  dispatcher?: Dispatcher;
  /** Replaces the real timer (used by tests) */
  sleep?: (ms: number) => Promise<unknown>;
}

const realSleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let lastRequestTime = 0;

/** Retry-After in ms, from either seconds or an HTTP date. */
function retryAfterMs(header: string | string[] | undefined): number | null {
  const value = Array.isArray(header) ? header[0] : header;
  if (!value) return null;
  const ms = /^\d+$/.test(value) ? Number(value) * 1000 : Date.parse(value) - Date.now();
  return Number.isFinite(ms) ? Math.max(0, ms) : null;
}

/**
 * GET a URL and return the body as text.
 *
 * 429 and 503 are retried with increasing delays, and a 400 once (the endpoint
 * has returned one-off 400s for requests that succeed when repeated). A redirect or body pointing
 * at Google's "/sorry/" CAPTCHA page is not retried, because waiting a few
 * seconds does not clear it.
 */
export async function fetchText(url: string, opts: FetchOptions = {}): Promise<string> {
  const sleep = opts.sleep ?? realSleep;

  for (let attempt = 0; ; attempt++) {
    const wait = MIN_REQUEST_DELAY_MS - (Date.now() - lastRequestTime);
    if (wait > 0) await sleep(wait);
    lastRequestTime = Date.now();

    let statusCode: number;
    let headers: Record<string, string | string[] | undefined>;
    let text: string;
    try {
      const response = await request(url, {
        method: "GET",
        headers: DEFAULT_HEADERS,
        headersTimeout: REQUEST_TIMEOUT_MS,
        bodyTimeout: REQUEST_TIMEOUT_MS,
        dispatcher: opts.dispatcher,
      });
      ({ statusCode, headers } = response);
      text = await response.body.text();
    } catch (err) {
      throw new GoogleMapsError(`Google Maps request failed: ${err instanceof Error ? err.message : String(err)}`, 0);
    }

    if (statusCode >= 200 && statusCode < 300) return text;

    if (String(headers.location ?? "").includes("/sorry/") || text.includes("/sorry/")) {
      throw new RateLimitError(
        `Google is asking for a CAPTCHA (status ${statusCode}). Stop for a while, then retry with fewer requests.`,
        statusCode
      );
    }

    if (statusCode === 429 || statusCode === 503) {
      const delay = retryAfterMs(headers["retry-after"]) ?? RETRY_DELAYS_MS[attempt];
      if (attempt < RETRY_DELAYS_MS.length && delay <= MAX_RETRY_AFTER_MS) {
        console.error(`Google returned ${statusCode}; retrying in ${Math.ceil(delay / 1000)}s...`);
        await sleep(delay);
        continue;
      }
      throw new RateLimitError(`Google is rate limiting requests (status ${statusCode}). Try again later.`, statusCode);
    }

    if (statusCode === 400 && attempt === 0) {
      await sleep(RETRY_DELAYS_MS[0]);
      continue;
    }

    throw new GoogleMapsError(`Google Maps request failed with status ${statusCode}`, statusCode);
  }
}
