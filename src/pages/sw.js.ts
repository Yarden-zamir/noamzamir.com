// /sw.js: the service worker that makes public pages open from the device. src/scripts/cmsBoot.ts registers it.
//
// It never answers for kitshn: requests to /_kitshn/ (login, logout, data, uploads, live), /cdn-cgi/, /admin, `?draft=...`,
// other origins, non-GET methods, ranges and event streams go straight to the network, exactly as without a worker.
//
// - /_astro/* (content-hashed bundles) and /images/* (content-hashed photos): cache first, in a cache that
//   outlives deploys.
// - Public HTML without a query string: the cached copy answers at once while the network refreshes it. Only a plain
//   200 from this origin is kept, so redirects (/he/*) and HTTP 4xx/5xx error responses are never stored (and 404/410
//   responses evict stale entries). Owner edits do not depend on it: kitshn-cms revalidates cms/manifest on every load.
// - A page the network does not have (a 404 that is not HTML) answers with this build's /404.html, which mounts the
//   galleries and products added since the build. kitshn serves that fallback itself only to a real navigation
//   (`Sec-Fetch-Mode: navigate`), and a worker's `fetch(request)` goes out as `same-origin`. The missed path is never
//   stored, so it cannot shadow the real page of a later deploy.
// - Each build's page cache is keyed deterministically by Git commit SHA + live CMS manifest revision. A new build's
//   worker takes over at once and deletes older page caches.
import { execFileSync } from "node:child_process";
import type { APIRoute } from "astro";
import { cmsBuildMeta, site } from "../lib/data";

export const prerender = true;

/** Top-level Hebrew pages, the not-found page and the bundled logo, warmed in the background after the first visit. */
const logoSrc = site.brand.logo?.src;
const PRECACHE = [
  "/",
  "/about/",
  "/projects/",
  "/custom-made/",
  "/special-projects/",
  "/my-home/",
  "/shop/",
  "/faq/",
  "/404.html",
  ...(logoSrc && logoSrc.startsWith("/images/") ? [logoSrc] : []),
];

// The parts of the service worker scope this file uses (the project compiles against the DOM library).
interface ExtendableEvent extends Event {
  waitUntil(promise: Promise<unknown>): void;
}
interface FetchEvent extends ExtendableEvent {
  readonly request: Request;
  respondWith(response: Promise<Response>): void;
}
interface MessageEventLike extends ExtendableEvent {
  readonly data: unknown;
}
interface WorkerScope {
  readonly location: Location;
  skipWaiting(): Promise<void>;
  readonly clients: { claim(): Promise<void> };
  addEventListener(type: "install" | "activate", listener: (event: ExtendableEvent) => void): void;
  addEventListener(type: "message", listener: (event: MessageEventLike) => void): void;
  addEventListener(type: "fetch", listener: (event: FetchEvent) => void): void;
}

function worker(version: string, precache: readonly string[]): void {
  const sw = self as unknown as WorkerScope;
  const PAGES = `noam-pages-${version}`;
  const ASSETS = "noam-assets-v1";
  const BATCH = 1;

  const isAsset = (path: string) => path.startsWith("/_astro/") || path.startsWith("/images/");
  const bypass = (request: Request, url: URL) =>
    request.method !== "GET" ||
    url.origin !== sw.location.origin ||
    url.pathname.startsWith("/_kitshn/") ||
    url.pathname === "/_kitshn" ||
    url.pathname.startsWith("/cdn-cgi/") ||
    url.pathname === "/cdn-cgi" ||
    url.pathname.startsWith("/admin") ||
    url.pathname === "/sw.js" ||
    url.searchParams.has("draft") ||
    request.headers.has("range") ||
    (request.headers.get("accept") ?? "").includes("text/event-stream");
  const isHtml = (request: Request) =>
    request.mode === "navigate" || (request.headers.get("accept") ?? "").includes("text/html");
  const storable = (response: Response) => {
    if (response.status !== 200 || response.type !== "basic" || response.redirected) return false;
    const cacheControl = response.headers.get("cache-control") ?? "";
    return !/no-store|private/i.test(cacheControl) && response.headers.get("vary") !== "*";
  };
  // A page is stored by its path alone, so the same page fetched by a link and by a prefetch shares one entry.
  const pageKey = (url: URL) => new Request(url.origin + url.pathname);

  async function assetFirst(request: Request, event: FetchEvent): Promise<Response> {
    const cache = await caches.open(ASSETS);
    const cached = await cache.match(request);
    if (cached) return cached;
    const response = await fetch(request);
    if (storable(response)) event.waitUntil(cache.put(request, response.clone()).catch(() => {}));
    return response;
  }

  const NOT_FOUND = "/404.html";
  const isHtmlResponse = (response: Response) => /^text\/html\b/i.test(response.headers.get("content-type") ?? "");

  /** This build's /404.html, served with status 404, or `miss` itself when the fallback is unavailable. */
  async function notFound(miss: Response, cache: Cache, event: FetchEvent): Promise<Response> {
    const key = pageKey(new URL(NOT_FOUND, sw.location.origin));
    let fallback = await cache.match(key);
    if (!fallback) {
      try {
        const response = await fetch(key.url, { credentials: "same-origin" });
        if (!storable(response) || !isHtmlResponse(response)) return miss;
        event.waitUntil(cache.put(key, response.clone()).catch(() => {}));
        fallback = response;
      } catch {
        return miss;
      }
    }
    const headers = new Headers({ "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
    return new Response(fallback.body, { status: 404, statusText: "Not Found", headers });
  }

  async function page(request: Request, url: URL, event: FetchEvent): Promise<Response> {
    const cache = await caches.open(PAGES);
    const key = pageKey(url);
    const cached = await cache.match(key);
    const refresh = fetch(request).then((response) => {
      if (storable(response)) {
        event.waitUntil(cache.put(key, response.clone()).catch(() => {}));
        return response;
      }
      if (response.status === 404 || response.status === 410) {
        event.waitUntil(cache.delete(key).catch(() => false));
        // The missed path itself is never stored: only /404.html is, under its own key.
        if (response.status === 404 && !isHtmlResponse(response) && url.pathname !== NOT_FOUND) {
          return notFound(response, cache, event);
        }
      }
      return response;
    });
    if (cached) {
      event.waitUntil(refresh.then(() => {}, () => {}));
      return cached;
    }
    return refresh;
  }

  async function warm(urls: readonly string[]): Promise<void> {
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (conn?.saveData) return;
    const pages = await caches.open(PAGES);
    const assets = await caches.open(ASSETS);
    for (let i = 0; i < urls.length; i += BATCH) {
      await Promise.all(
        urls.slice(i, i + BATCH).map(async (path) => {
          const url = new URL(path, sw.location.origin);
          const cache = isAsset(url.pathname) ? assets : pages;
          const key = isAsset(url.pathname) ? new Request(url.href) : pageKey(url);
          if (await cache.match(key)) return;
          try {
            const response = await fetch(url.href, { credentials: "same-origin", priority: "low" } as RequestInit);
            if (storable(response)) await cache.put(key, response);
          } catch {
            // Offline or interrupted: the page is fetched when the visitor opens it.
          }
        }),
      );
    }
  }

  sw.addEventListener("install", () => {
    void sw.skipWaiting();
  });

  sw.addEventListener("activate", (event) => {
    event.waitUntil(
      (async () => {
        for (const name of await caches.keys()) {
          if (name.startsWith("noam-pages-") && name !== PAGES) await caches.delete(name);
        }
        await sw.clients.claim();
      })(),
    );
  });

  // One warm-up at a time: a first install sends the request twice (after registering and on taking control).
  let warming: Promise<void> | null = null;
  sw.addEventListener("message", (event) => {
    if ((event.data as { type?: unknown } | null)?.type !== "PRECACHE") return;
    warming ??= warm(precache).finally(() => (warming = null));
    event.waitUntil(warming);
  });

  sw.addEventListener("fetch", (event) => {
    const { request } = event;
    const url = new URL(request.url);
    if (bypass(request, url)) return;
    if (isAsset(url.pathname)) {
      event.respondWith(assetFirst(request, event));
      return;
    }
    // A page with a query string (including `?draft=...` or `?orderby=...`) may depend on it: the network answers.
    if (isHtml(request) && !url.search) event.respondWith(page(request, url, event));
  });
}

function readGitSha(): string {
  const fromEnv = process.env.GITHUB_SHA?.trim();
  if (fromEnv && /^[0-9a-f]{7,40}$/i.test(fromEnv)) return fromEnv.slice(0, 12);
  try {
    return execFileSync("git", ["rev-parse", "--short=12", "HEAD"], { encoding: "utf8" }).trim() || "nogit";
  } catch {
    return "nogit";
  }
}

export const GET: APIRoute = () => {
  // Deterministic per build: changes whenever either Git commit or live CMS manifest revision changes.
  const gitSha = readGitSha();
  const cmsRev = (cmsBuildMeta.manifestRevision ?? "unrev").replace(/[^A-Za-z0-9_-]+/g, "").slice(0, 16) || "unrev";
  const version = cmsBuildMeta.isPreview ? `${gitSha}-${cmsRev}-preview` : `${gitSha}-${cmsRev}`;
  const body = `"use strict";\nconst VERSION = ${JSON.stringify(version)};\n(${worker.toString()})(VERSION, ${JSON.stringify(PRECACHE)});\n`;
  return new Response(body, { headers: { "Content-Type": "application/javascript; charset=utf-8" } });
};
