/**
 * HTTP client for the reverse-engineered Google Maps endpoints.
 *
 * Uses undici for HTTP requests with browser-like headers observed in REA
 * captures. Implements simple rate-limiting (min delay between requests).
 */

import { request, Agent } from "undici";
import { DEFAULT_HEADERS, REQUEST_TIMEOUT_MS, MIN_REQUEST_DELAY_MS } from "./config.js";

let lastRequestTime = 0;

/**
 * Ensure a minimum delay between requests to avoid rate limiting.
 */
async function throttle(): Promise<void> {
  const now = Date.now();
  const elapsed = now - lastRequestTime;
  if (elapsed < MIN_REQUEST_DELAY_MS) {
    await new Promise((resolve) => setTimeout(resolve, MIN_REQUEST_DELAY_MS - elapsed));
  }
  lastRequestTime = Date.now();
}

const agent = new Agent({
  bodyTimeout: REQUEST_TIMEOUT_MS,
  headersTimeout: REQUEST_TIMEOUT_MS,
  keepAliveTimeout: REQUEST_TIMEOUT_MS,
});

/**
 * Options for a fetch request.
 */
export interface FetchOptions {
  method?: "GET" | "POST" | "PUT" | "DELETE" | "PATCH" | "HEAD";
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

/**
 * Custom error for Google Maps request failures.
 */
export class GoogleMapsError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.statusCode = statusCode;
    this.name = "GoogleMapsError";
  }
}

/**
 * Perform an HTTP GET request to the given URL.
 *
 * Returns the response body as a string. Throws on non-2xx responses.
 */
export async function fetchText(url: string, opts: FetchOptions = {}): Promise<string> {
  await throttle();

  const headers: Record<string, string> = { ...DEFAULT_HEADERS, ...opts.headers };

  try {
    const { statusCode, body } = await request(url, {
      method: opts.method ?? "GET",
      headers,
      signal: opts.signal,
      dispatcher: agent,
    } as Parameters<typeof request>[1]);

    if (statusCode < 200 || statusCode >= 300) {
      const bodyText = await body.text?.() ?? "";
      throw new GoogleMapsError(
        `Google Maps request failed with status ${statusCode}: ${bodyText.slice(0, 200)}`,
        statusCode
      );
    }

    return await body.text?.() ?? "";
  } catch (err) {
    if (err instanceof GoogleMapsError) {
      throw err;
    }
    throw new GoogleMapsError(
      `Google Maps request failed: ${err instanceof Error ? err.message : String(err)}`,
      0
    );
  }
}

/**
 * Perform an HTTP GET request and return the response as raw bytes.
 */
export async function fetchBytes(url: string, opts: FetchOptions = {}): Promise<Uint8Array> {
  await throttle();

  const headers: Record<string, string> = { ...DEFAULT_HEADERS, ...opts.headers };

  try {
    const { statusCode, body } = await request(url, {
      method: opts.method ?? "GET",
      headers,
      signal: opts.signal,
      dispatcher: agent,
    } as Parameters<typeof request>[1]);

    if (statusCode < 200 || statusCode >= 300) {
      const bodyText = await body.text?.() ?? "";
      throw new GoogleMapsError(
        `Google Maps request failed with status ${statusCode}: ${bodyText.slice(0, 200)}`,
        statusCode
      );
    }

    const chunks: Uint8Array[] = [];
    const reader = body as unknown as AsyncIterable<Uint8Array>;
    for await (const chunk of reader) {
      chunks.push(chunk);
    }

    const total = chunks.reduce((sum, c) => sum + c.length, 0);
    const result = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      result.set(chunk, offset);
      offset += chunk.length;
    }
    return result;
  } catch (err) {
    if (err instanceof GoogleMapsError) {
      throw err;
    }
    throw new GoogleMapsError(
      `Google Maps request failed: ${err instanceof Error ? err.message : String(err)}`,
      0
    );
  }
}
