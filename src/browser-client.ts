/**
 * Browser-based Google Maps client using Playwright.
 *
 * Launches a real Chrome browser, navigates to Google Maps search page,
 * captures the vt/pb= search responses that the page's own JavaScript makes
 * (with valid session tokens), and parses the protobuf-encoded JSON results.
 *
 * This bypasses the HTTP 400 that plain HTTP clients receive when calling
 * Google's internal endpoints directly, because the browser provides the
 * required session context (cookies, TLS fingerprint, JavaScript tokens).
 *
 * This is the recommended approach for production use because it mimics
 * exactly what a person does when they open Google Maps in their browser.
 */

import { chromium } from "playwright";
import type { Browser, Page } from "playwright";
import { parseSearchResponse } from "./search.js";
import type { Business, SearchResult } from "./types.js";

/**
 * Options for browser-based search.
 */
export interface BrowserSearchOptions {
  /** Path to Chrome executable (defaults to system Chrome on macOS) */
  executablePath?: string;
  /** Run in headless mode (no visible window). Defaults to true. */
  headless?: boolean;
  /** Timeout in milliseconds for page navigation. Defaults to 30000. */
  navigationTimeoutMs?: number;
  /** Timeout in milliseconds for waiting for search results. Defaults to 30000. */
  resultsTimeoutMs?: number;
}

/**
 * Default Chrome executable path for macOS.
 */
const DEFAULT_CHROME_PATH = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

/**
 * Search for businesses using a real browser session.
 *
 * This launches Chrome, navigates to Google Maps with the search query,
 * captures the vt/pb= search responses from network traffic, and parses
 * the business data from the protobuf-encoded JSON responses.
 *
 * @param query - Search query (e.g. "coffee", "pizza")
 * @param lat - Center latitude (used for logging only)
 * @param lng - Center longitude (used for logging only)
 * @param limit - Maximum results to return
 * @param opts - Browser options
 */
export async function searchBusinessesWithBrowser(
  query: string,
  lat: number,
  lng: number,
  limit: number = 20,
  opts: BrowserSearchOptions = {}
): Promise<SearchResult> {
  const {
    executablePath,
    headless = true,
    navigationTimeoutMs = 30000,
    resultsTimeoutMs = 30000,
  } = opts;

  const browser: Browser = await chromium.launch({
    executablePath: executablePath ?? DEFAULT_CHROME_PATH,
    headless,
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
      "--disable-accelerated-2d-canvas",
      "--no-first-run",
      "--no-zygote",
      "--disable-gpu",
    ],
  });

  try {
    const page: Page = await browser.newPage({
      viewport: { width: 1280, height: 720 },
      locale: "en-US",
      timezoneId: "America/Los_Angeles",
    });

    let searchResponseText: string | null = null;

    // Listen for vt/pb= responses from Google Maps search
    page.on("response", async (response) => {
      const url = response.url();
      if (url.includes("/maps/vt/pb=")) {
        try {
          const text = await response.text();
          if (text && text.includes("categorical-search-results-injection")) {
            searchResponseText = text;
          }
        } catch {
          // Response body may be binary protobuf — ignore
        }
      }
    });

    // Navigate to the Google Maps search page (HTML).
    // The page's own JavaScript will make vt/pb= requests with valid session tokens.
    const searchUrl = `https://www.google.com/maps/search/${encodeURIComponent(query)}`;

    console.error(`Navigating to Google Maps in browser...`);

    await page.goto(searchUrl, {
      waitUntil: "domcontentloaded",
      timeout: navigationTimeoutMs,
    });

    // Wait for search results to load (the page's JS makes vt/pb= requests)
    console.error(`Waiting for search results...`);
    await page.waitForTimeout(resultsTimeoutMs);

    if (!searchResponseText) {
      // Fall back to DOM extraction — the page renders business cards even
      // when protobuf responses can't be read as text.
      console.error(`  No vt/pb= response captured as text; extracting from DOM...`);
      const businesses = await extractBusinessesFromDOM(page, limit);
      await browser.close();
      return {
        query,
        businesses,
        totalCount: businesses.length,
      };
    }

    await browser.close();

    const result = parseSearchResponse(searchResponseText, query);
    result.businesses = result.businesses.slice(0, limit);
    return result;
  } catch (err) {
    await browser.close().catch(() => {
      // Ignore close errors
    });
    throw new Error(
      `Browser search failed: ${err instanceof Error ? err.message : String(err)}`
    );
  }
}

/**
 * Extract business data from the rendered Google Maps DOM.
 *
 * Google Maps renders business results as a list on the left side panel.
 * We extract data from those list items using DOM selectors.
 *
 * This is best-effort: Google's DOM structure changes frequently, so
 * selectors may need updating.
 */
async function extractBusinessesFromDOM(
  page: Page,
  limit: number
): Promise<Business[]> {
  return await page.evaluate((maxResults: number) => {
    const businesses: Business[] = [];

    // Google Maps business list items use various selectors depending on version.
    const listItems = document.querySelectorAll(
      '[role="article"], .TF0BHb, .bfldd, [jsaction="pane.rating.clicked"], .Nv2PK'
    );

    for (let i = 0; i < Math.min(listItems.length, maxResults); i++) {
      const item = listItems[i];
      if (!item) continue;

      const business: Business = {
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

      // Business name — h3 heading or role="heading"
      const nameEl = item.querySelector("h3, .fontHeadlineSmall, [role='heading']");
      if (nameEl) {
        business.name = nameEl.textContent?.trim() || null;
      }

      // Rating from aria-label like "4.7 stars"
      const ratingEl = item.querySelector('[aria-label*="star"], [aria-label*="Star"]');
      if (ratingEl) {
        const ratingText = ratingEl.getAttribute("aria-label") ?? "";
        const ratingMatch = ratingText.match(/(\d+(?:\.\d+)?)\s*star/i);
        if (ratingMatch) {
          business.rating = parseFloat(ratingMatch[1]);
        }
      }

      // Review count from aria-label like "150 reviews"
      const reviewEl = item.querySelector('[aria-label*="review"], [aria-label*="Review"]');
      if (reviewEl) {
        const reviewText = reviewEl.getAttribute("aria-label") ?? "";
        const reviewMatch = reviewText.match(/(\d[\d,]*)/);
        if (reviewMatch) {
          business.reviewCount = parseInt(reviewMatch[1].replace(/,/g, ""), 10);
        }
      }

      // Category, address, hours from text lines
      const allText = item.textContent ?? "";
      const lines = allText
        .split("\n")
        .map((l) => l.trim())
        .filter((l) => l.length > 0);

      const categoryKeywords = [
        "coffee shop", "restaurant", "cafe", "bar", "store", "shop", "hotel",
        "gym", "pharmacy", "library", "park", "museum", "bank", "gas station",
        "hospital", "school", "church", "bakery", "spa", "salon", "supermarket",
        "convenience store", "department store", "clothing store", "shoe store",
        "jewelry store", "flower shop", "book store", "pet store", "car repair",
        "car wash", "taxi", "bus station", "train station", "airport", "parking",
        "atm", "post office", "stadium", "arena", "theater", "cinema",
        "nightclub", "pub", "brewery", "winery", "market", "grocery",
        "fast food", "pizza shop", "burger shop", "sushi shop", "deli",
        "ice cream shop", "tea shop", "juice bar", "sandwich shop", "taco shop",
        "noodle shop", "ramen shop", "dumpling shop", "deli", "pastry shop",
        "chocolate shop", "candy shop", "fruit shop", "vegetable shop",
        "meat shop", "fish shop",
      ];

      for (const line of lines) {
        const lower = line.toLowerCase();
        for (const kw of categoryKeywords) {
          if (lower.includes(kw)) {
            business.category = kw;
            break;
          }
        }
        if (business.category) break;
      }

      // Address: lines starting with a number and containing street terms
      for (const line of lines) {
        if (/^\d+\s/.test(line) && (line.includes("St") || line.includes("Ave") || line.includes("Rd") || line.includes("Dr") || line.includes("Blvd") || line.includes("Ln") || line.includes("Ct") || line.includes("Pl") || line.includes("Way"))) {
          business.address = line;
          break;
        }
      }

      // Hours: lines with Open/Closed/24 hours/AM/PM
      for (const line of lines) {
        if (
          line.includes("Open") ||
          line.includes("Closed") ||
          line.includes("24 hours") ||
          /AM|PM/.test(line)
        ) {
          business.hours = line;
          break;
        }
      }

      if (business.name || business.placeId) {
        businesses.push(business);
      }
    }

    return businesses;
  }, limit);
}
