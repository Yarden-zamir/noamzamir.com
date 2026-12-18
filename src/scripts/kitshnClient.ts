// The kitshn Active Site runtime serves its client at /_kitshn/sdk.js. It only exists on a deployed site or under
// `kitshn try`, so it is loaded at runtime and never bundled. Callers get a typed surface and a clear
// `KitshnUnavailableError` when the page runs anywhere else (a static preview, `astro dev`).

export interface KitshnRow<T> {
  readonly id: string;
  readonly collection: string;
  readonly data: T;
  readonly version: number;
  readonly revision?: string;
  readonly createdBy: string | null;
  readonly createdAt: number;
  readonly updatedAt: number;
}

export interface KitshnRowPage<T> {
  readonly rows: readonly KitshnRow<T>[];
  readonly cursor: string | null;
  readonly total?: number;
}

export interface KitshnWriteOptions {
  readonly ifRevision?: string;
  readonly ifVersion?: number;
}

export interface KitshnListOptions {
  readonly where?: Record<string, string | number | boolean | null>;
  readonly sort?: string;
  readonly dir?: "asc" | "desc";
  readonly limit?: number;
  readonly cursor?: string;
  readonly includeTotal?: boolean;
}

export interface KitshnCollection<T> {
  list(opts?: KitshnListOptions): Promise<KitshnRowPage<T>>;
  get(id: string): Promise<KitshnRow<T>>;
  add(data: T, opts?: { id?: string }): Promise<KitshnRow<T>>;
  patch(id: string, patch: Partial<T>, opts?: KitshnWriteOptions): Promise<KitshnRow<T>>;
  delete(id: string, opts?: KitshnWriteOptions): Promise<null>;
  subscribe(cb: (message: { type: string }) => void): () => void;
}

export interface KitshnMe {
  readonly signedIn: boolean;
  readonly name: string | null;
  readonly level: string | null;
  readonly canView: boolean;
  readonly canUse: boolean;
  readonly canControl: boolean;
}

export interface KitshnSdk {
  me(): Promise<KitshnMe>;
  login(returnTo?: string): void;
  logout(): void;
  collection<T>(name: string): KitshnCollection<T>;
}

/** The page runs without the kitshn runtime, so nothing can be stored online. */
export class KitshnUnavailableError extends Error {
  constructor(cause?: unknown) {
    super("The kitshn Active Site runtime is not available on this page.", { cause });
    this.name = "KitshnUnavailableError";
  }
}

let loading: Promise<KitshnSdk> | null = null;

export function loadKitshn(): Promise<KitshnSdk> {
  loading ??= (async () => {
    const url = "/_kitshn/sdk.js";
    try {
      const mod = (await import(/* @vite-ignore */ url)) as { default?: KitshnSdk };
      if (!mod.default || typeof mod.default.collection !== "function") throw new Error("Unexpected SDK module.");
      return mod.default;
    } catch (error) {
      loading = null;
      throw new KitshnUnavailableError(error);
    }
  })();
  return loading;
}

/** The HTTP status of a failed SDK call, when the server answered. */
export function errorStatus(error: unknown): number | null {
  if (typeof error === "object" && error !== null && "status" in error) {
    const status = (error as { status: unknown }).status;
    return typeof status === "number" ? status : null;
  }
  return null;
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Drop empty optional strings so a row stores only what the visitor gave. */
export function compact<T extends object>(value: T): T {
  const out: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(value)) {
    if (v === undefined || v === null) continue;
    if (typeof v === "string" && v.trim() === "") continue;
    out[key] = typeof v === "string" ? v.trim() : v;
  }
  return out as T;
}

export interface InquiryData {
  name: string;
  email: string;
  phone?: string;
  message: string;
  lang: string;
  page?: string;
  status?: string;
}

export interface OrderData {
  name: string;
  email: string;
  phone?: string;
  shippingNotes?: string;
  itemsJson: string;
  totalIls: number;
  lang: string;
  status?: string;
}

export interface OrderItem {
  slug: string;
  name: string;
  qty: number;
  priceIls: number;
}
