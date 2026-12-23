import type {
  Account,
  AutoWithdraw,
  CpuCap,
  Coin,
  Device,
  DeviceActivity,
  LedgerPage,
  NotificationsPage,
  Earnings,
  Health,
  LedgerEntry,
  Referrals,
  ServiceStatus,
  PairCode,
  Notification,
  NotificationPreferences,
  Payout,
  PayoutRequest,
  SetPayoutCoinResult,
} from "./types.js";

export * from "./types.js";

export const DEFAULT_BASE_URL = "https://sparehash.com/api/pool";

export type ErrorKind = "network" | "timeout" | "auth" | "forbidden" | "not_found" | "conflict" | "rate_limited" | "server" | "invalid" | "config";

/** Thrown for every non-2xx answer and for network failures (status 0). Branch on `kind`, not on message text. */
export class SpareHashError extends Error {
  readonly kind: ErrorKind;
  constructor(
    message: string,
    readonly status: number,
    /** Seconds to wait before retrying, for 429 answers (also set when the wait was too long to sleep through). */
    readonly retryAfter?: number,
    kind?: ErrorKind,
    /** Stable machine-readable code from the API (for example "destination_not_saved", "rate_limited"); branch on this, not on the message. Empty for network and configuration errors. */
    readonly code: string = "",
  ) {
    super(message);
    this.name = "SpareHashError";
    this.kind = kind ?? kindOf(status);
  }
}

function kindOf(status: number): ErrorKind {
  if (status === 0) return "network";
  if (status === 401) return "auth";
  if (status === 403) return "forbidden";
  if (status === 404) return "not_found";
  if (status === 409) return "conflict";
  if (status === 429) return "rate_limited";
  return status >= 500 ? "server" : "invalid";
}

const MAX_RESPONSE_BYTES = 4 << 20;
/** Longest Retry-After the client will sleep through itself; longer waits are surfaced to the caller. */
const MAX_AUTO_WAIT_S = 30;
const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** The key rides on every request: https only (plain http just for localhost), and no credentials in the URL. */
function checkBaseUrl(raw: string): string {
  let u: URL;
  try { u = new URL(raw); } catch { throw new SpareHashError("baseUrl is not a valid URL", 0, undefined, "config"); }
  if (u.username || u.password) throw new SpareHashError("baseUrl must not contain credentials", 0, undefined, "config");
  if (u.protocol !== "https:" && !(u.protocol === "http:" && LOOPBACK.has(u.hostname))) {
    throw new SpareHashError("baseUrl must be https:// (http is only allowed for localhost)", 0, undefined, "config");
  }
  return raw.replace(/\/+$/, "");
}

/** Retry-After is either delay-seconds or an HTTP-date (RFC 9110). */
export function parseRetryAfter(v: string | null, now = Date.now()): number {
  if (!v) return 1;
  const n = Number(v);
  if (Number.isFinite(n) && n >= 0) return n;
  const t = Date.parse(v);
  return Number.isFinite(t) ? Math.max(0, Math.ceil((t - now) / 1000)) : 1;
}

async function readJson(res: Response): Promise<Record<string, unknown>> {
  if (Number(res.headers.get("content-length")) > MAX_RESPONSE_BYTES) return {};
  const reader = res.body?.getReader();
  if (!reader) return {};
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_RESPONSE_BYTES) { void reader.cancel(); return {}; }
    chunks.push(value);
  }
  try {
    const all = new Uint8Array(size);
    let at = 0;
    for (const c of chunks) { all.set(c, at); at += c.length; }
    const out: unknown = JSON.parse(new TextDecoder().decode(all));
    return out && typeof out === "object" && !Array.isArray(out) ? (out as Record<string, unknown>) : {};
  } catch { return {}; }
}

export interface ClientOptions {
  /** User API key (`shk_...`). Optional for the public calls (getHealth, forum). */
  apiKey?: string;
  /** Defaults to the production API. */
  baseUrl?: string;
  /** Injectable for tests and non-Node runtimes. */
  fetch?: typeof fetch;
  /** Automatic retries on 429 (honouring Retry-After). Default 2. */
  maxRetries?: number;
  /** Per-request timeout in ms. Default 15000. */
  timeoutMs?: number;
}

type Query = Record<string, string | number | undefined>;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class SpareHash {
  private readonly apiKey?: string;
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;
  private readonly maxRetries: number;
  private readonly timeoutMs: number;

  constructor(opts: ClientOptions = {}) {
    if (opts.apiKey !== undefined) this.apiKey = opts.apiKey;
    this.baseUrl = checkBaseUrl(opts.baseUrl ?? DEFAULT_BASE_URL);
    this.fetchImpl = opts.fetch ?? fetch;
    this.maxRetries = opts.maxRetries ?? 2;
    this.timeoutMs = opts.timeoutMs ?? 15_000;
  }

  // ---- status ----
  getHealth(): Promise<Health> {
    return this.request("GET", "/healthz", { auth: false });
  }

  getStatus(): Promise<ServiceStatus> { return this.request("GET", "/v1/status", { auth: false }); }

  async getLedger(opts: { limit?: number; offset?: number } = {}): Promise<LedgerEntry[]> { return (await this.getLedgerPage(opts)).entries; }
  getLedgerPage(opts: { limit?: number; offset?: number } = {}): Promise<LedgerPage> { return this.request("GET", "/v1/me/ledger", { query: { ...opts } }); }
  getReferrals(): Promise<Referrals> { return this.request("GET", "/v1/me/referrals"); }

  getAutoWithdraw(): Promise<AutoWithdraw> { return this.request("GET", "/v1/me/auto-withdraw"); }
  setAutoWithdraw(enabled: boolean, coinId: string, address: string, confirm: boolean): Promise<AutoWithdraw> { return this.request("POST", "/v1/me/auto-withdraw", {body: {enabled, coinId, address, confirm}}); }

  // ---- account ----
  getAccount(): Promise<Account> {
    return this.request("GET", "/v1/me/account");
  }

  // ---- devices ----
  async listDevices(): Promise<Device[]> {
    return (await this.request<{ devices: Device[] }>("GET", "/v1/me/devices")).devices;
  }
  getDevice(deviceId: string): Promise<Device> {
    return this.request("GET", `/v1/me/devices/${enc(deviceId)}`);
  }
  getDeviceActivity(deviceId: string, opts: { hours?: number } = {}): Promise<DeviceActivity> {
    return this.request("GET", `/v1/me/devices/${enc(deviceId)}/activity`, { query: { hours: opts.hours } });
  }
  pauseDevice(deviceId: string): Promise<Device> {
    return this.request("POST", `/v1/me/devices/${enc(deviceId)}/pause`);
  }
  resumeDevice(deviceId: string): Promise<Device> {
    return this.request("POST", `/v1/me/devices/${enc(deviceId)}/resume`);
  }
  setDeviceCap(deviceId: string, cpuCapPct: CpuCap): Promise<Device> {
    return this.request("POST", `/v1/me/devices/${enc(deviceId)}/cap`, { body: { cpuCapPct } });
  }
  renameDevice(deviceId: string, name: string): Promise<Device> {
    return this.request("POST", `/v1/me/devices/${enc(deviceId)}/rename`, { body: { name } });
  }
  /** Remove a computer from the account (full-access key): it is revoked, disconnected and never mines again. Idempotent. */
  removeDevice(deviceId: string): Promise<{ ok: boolean; removed: boolean; id: string }> {
    return this.request("POST", `/v1/me/devices/${enc(deviceId)}/remove`);
  }
  /** A one-time code (15 minutes) to pair a new computer. */
  createPairCode(): Promise<PairCode> {
    return this.request("POST", "/v1/me/pair-code");
  }

  // ---- payouts ----
  async listPayouts(): Promise<Payout[]> {
    return (await this.request<{ payouts: Payout[] }>("GET", "/v1/me/payouts")).payouts;
  }
  /**
   * Moves funds (dry-run for now). Needs a full-access key.
   * Always sent with an Idempotency-Key (a fresh random one unless you pass yours), and the same key is
   * reused by every automatic retry of this call. To make a retry safe ACROSS calls (a timeout, a crash),
   * generate the key yourself, store it, and pass the same one again: the server then replays the first
   * payout instead of creating a second one, or answers 409 if the request differs.
   */
  async requestPayout(req: PayoutRequest, opts: { idempotencyKey?: string } = {}): Promise<Payout> {
    const idempotencyKey = opts.idempotencyKey ?? globalThis.crypto.randomUUID();
    return (await this.request<{ payout: Payout }>("POST", "/v1/me/payouts", { body: { ...req }, idempotencyKey })).payout;
  }
  async listCoins(): Promise<Coin[]> {
    return (await this.request<{ coins: Coin[] }>("GET", "/v1/me/coins")).coins;
  }
  /**
   * Asks to change the payout address (Monero). The change is PENDING until the account holder follows the
   * confirmation link emailed to them (24 hours); `coinId`/`address` in the answer are still the confirmed
   * destination that payouts use, `pendingDestination` is the request waiting for confirmation.
   */
  setPayoutAddress(address: string): Promise<SetPayoutCoinResult> {
    return this.request("POST", "/v1/me/coin", { body: { coinId: "xmr", address } });
  }
  /**
   * Same as {@link setPayoutAddress} with the coin spelled out. Payouts are in XMR only: `coinId` must be
   * "xmr" (any other value is refused with 400 `unknown_coin`).
   */
  setPayoutCoin(coinId: "xmr", address?: string): Promise<SetPayoutCoinResult> {
    return this.request("POST", "/v1/me/coin", { body: { coinId, ...(address ? { address } : {}) } });
  }

  async listNotifications(opts: { limit?: number; offset?: number } = {}): Promise<Notification[]> { return (await this.listNotificationsPage(opts)).notifications; }
  listNotificationsPage(opts: { limit?: number; offset?: number } = {}): Promise<NotificationsPage> { return this.request("GET", "/v1/me/notifications", { query: { ...opts } }); }
  getNotificationPreferences(): Promise<NotificationPreferences> { return this.request("GET", "/v1/me/notifications/preferences"); }
  setNotificationPreferences(preferences: NotificationPreferences): Promise<NotificationPreferences> { return this.request("POST", "/v1/me/notifications/preferences", { body: preferences }); }
  markAllNotificationsRead(): Promise<{ok: boolean}> { return this.request("POST", "/v1/me/notifications/read-all", { body: {} }); }
  markNotificationRead(id: string): Promise<{ok: boolean}> { return this.request("POST", "/v1/me/notifications/read", { body: { id } }); }

  // ---- earnings ----
  getEarnings(opts: { days?: number } = {}): Promise<Earnings> {
    return this.request("GET", "/v1/me/earnings", { query: { days: opts.days } });
  }

  // ---- keys ----
  /** Ends the key used for this call. */
  revokeCurrentKey(): Promise<{ ok: boolean }> {
    return this.request("POST", "/v1/me/key/revoke");
  }

  // ---- plumbing ----
  private async request<T>(method: string, path: string, o: { body?: unknown; query?: Query; auth?: boolean; idempotencyKey?: string } = {}): Promise<T> {
    const qs = o.query
      ? Object.entries(o.query).filter((e): e is [string, string | number] => e[1] !== undefined).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`).join("&")
      : "";
    const url = this.baseUrl + path + (qs ? "?" + qs : "");
    const needAuth = o.auth !== false;
    if (needAuth && !this.apiKey) throw new SpareHashError("an apiKey is required for this call", 0);
    // GETs are safe to repeat; a POST is only repeated after a 429 (the server refused it before acting)
    // or when it carries an Idempotency-Key.
    const repeatable = method === "GET" || o.idempotencyKey !== undefined;
    for (let attempt = 0; ; attempt++) {
      let res: Response;
      let data: Record<string, unknown>;
      try {
        res = await this.fetchImpl(url, {
          method,
          headers: {
            Accept: "application/json",
            ...(o.idempotencyKey === undefined ? {} : { "Idempotency-Key": o.idempotencyKey }),
            ...(needAuth ? { Authorization: `Bearer ${this.apiKey}` } : {}),
            ...(o.body === undefined ? {} : { "Content-Type": "application/json" }),
          },
          body: o.body === undefined ? undefined : JSON.stringify(o.body),
          signal: AbortSignal.timeout(this.timeoutMs),
          // Never follow redirects: fetch would carry the Authorization header to the new host.
          redirect: "error",
        });
        // Inside the try: the connection can also break, or time out, while the body arrives.
        data = await readJson(res);
      } catch (err) {
        const timedOut = err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
        if (repeatable && attempt < this.maxRetries) { await sleep(Math.min(250 * 2 ** attempt, 2000)); continue; }
        throw new SpareHashError(`could not reach the SpareHash API: ${err instanceof Error ? err.message : String(err)}`, 0, undefined, timedOut ? "timeout" : "network");
      }
      if (res.ok) return data as T;
      if (res.status === 429) {
        const retryAfter = parseRetryAfter(res.headers.get("retry-after"));
        if (attempt < this.maxRetries && retryAfter <= MAX_AUTO_WAIT_S) {
          await sleep(retryAfter * 1000);
          continue;
        }
        throw new SpareHashError(String(data.error ?? "rate limited"), 429, retryAfter, undefined, String(data.code ?? "rate_limited"));
      }
      if (repeatable && attempt < this.maxRetries && (res.status === 502 || res.status === 503 || res.status === 504)) {
        await sleep(Math.min(250 * 2 ** attempt, 2000));
        continue;
      }
      throw new SpareHashError(String(data.error ?? `HTTP ${res.status}`), res.status, undefined, undefined, String(data.code ?? ""));
    }
  }
}

const enc = encodeURIComponent;
