// Types mirror the SpareHash OpenAPI 3.1 document (https://sparehash.com/v1/openapi.json).

export type DeviceStatus = "Mining" | "Idle wait" | "On battery" | "Thermal cap" | "Paused";
export type CpuCap = 25 | 50 | 75;

export interface Device {
  id: string;
  userId?: string;
  name: string;
  os?: string;
  osVersion?: string;
  hardware?: string;
  clientVersion?: string;
  status: DeviceStatus;
  hashrateKhs: number;
  tempC?: number;
  onAcPower?: boolean;
  idleSeconds?: number;
  cpuCapPct: CpuCap;
  idleOnly?: boolean;
  mode?: string;
  earned24hUsd?: number;
  acceptedShares?: number;
  rejectedShares?: number;
  online?: boolean;
  lastEarning?: string;
  earningsHistory?: { date: string; netUsd: number }[];
  lastSeen?: string;
  consentedAt?: string;
  consentVersion?: string;
  paused: boolean;
  revoked: boolean;
}

/** A payout destination that was requested but not yet confirmed from the emailed link. */
export interface PendingDestination {
  coinId: string;
  network?: string;
  address: string;
  /** ISO time of the request. */
  since: string;
  /** ISO time the link stops working (24 hours after the request). */
  expiresAt: string;
}

export interface SetPayoutCoinResult {
  ok: boolean;
  /** The CONFIRMED coin and address (what payouts use). */
  coinId: string;
  address?: string;
  /** True when a confirmation email was sent for a new destination. */
  confirmationRequired?: boolean;
  confirmationSent?: boolean;
  pendingDestination?: PendingDestination | null;
}

export interface Account {
  userId: string;
  availableUsd: number;
  pendingUsd: number;
  totalPaidUsd?: number;
  payoutCoinId: string;
  payoutSymbol?: string;
  payoutNetwork?: string;
  payoutAddress?: string;
  /** A new destination waiting for email confirmation; payouts keep using `payoutCoinId`/`payoutAddress` until then. */
  pendingDestination?: PendingDestination | null;
  minPayoutUsd?: number;
  networkFeeUsd?: number;
  feeRatePct?: number;
  referralCode?: string;
  referralActive?: boolean;
  devices?: number;
  activeDevices?: number;
  activeHashrateKhs?: number;
  earned24hUsd?: number;
  keyScope: "read" | "full";
  keyId?: string;
  payoutsDryRun?: boolean;
  pendingHoldHours?: number;
}

export interface Payout {
  id: string;
  account?: string;
  coinId: string;
  symbol?: string;
  coin?: string;
  network?: string;
  address?: string;
  amountMicroUsd?: number;
  amountUsd: number;
  networkFeeUsd?: number;
  /** What arrives, as text: "0.00965686 XMR". */
  coinAmount?: string;
  /** What arrives, in piconero (1 XMR = 1e12). Final once the payout leaves Queued/Held. */
  amountAtomic?: number;
  /** The network fee taken from the payout, in piconero (an estimate until sent). */
  feeAtomic?: number;
  /** XMR/USD reference price (micro-USD per XMR) the amount was computed at. */
  priceMicroUsd?: number;
  /** "monero" for a real wallet payout, "dryrun" for the simulator, "tremendous" for a cash payout. */
  rail?: "monero" | "dryrun" | "tremendous";
  /** "xmr" (absent on older payouts) or "cash". */
  method?: "xmr" | "cash";
  /** Cash payouts: the dollars paid (90% of amountUsd, rounded down to whole cents), fixed at creation. */
  cashAmountUsd?: number;
  /** Cash payouts: when the server read the XMR/USD price in priceMicroUsd. */
  priceAt?: string;
  /** Confirmations of the transaction so far; the payout is Confirmed at 10. */
  confirmations?: number;
  status: "Queued" | "Held" | "Approved" | "Processing" | "Sent" | "Confirmed" | "Failed" | "Refunded";
  failureReason?: string;
  txHash?: string;
  date?: string;
  requestedAt: string;
  queuePos?: number;
}

export interface Coin {
  id: string;
  symbol: string;
  network: string;
  usdPrice?: number;
  priceAvailable?: boolean;
  priceAsOf?: string;
  networkFeeUsd?: number;
  /** The wallet's current fee estimate, in XMR. */
  networkFeeXmr?: string;
  minPayoutUsd: number;
  /** "mainnet", "stagenet" or "testnet". */
  moneroNetwork?: string;
  dryRun?: boolean;
}

export interface EarningsPoint {
  date: string;
  netUsd: number;
}

export interface Earnings {
  days: number;
  series: EarningsPoint[];
  totalNetUsd: number;
}

export interface PairCode {
  code: string;
  expiresAt: string;
}

export interface Health {
  ok: boolean;
  activeMiners?: number;
  acceptedShares?: number;
  rejectedShares?: number;
  online?: boolean;
  lastEarning?: string;
  earningsHistory?: { date: string; netUsd: number }[];
  ledgerBalanced?: boolean;
  dryRunOnly?: boolean;
}

export interface PayoutRequest {
  amountUsd: number;
  /** "xmr" (default): Monero to the saved address, minimum $2. "cash": 90% of the amount in dollars to the account's verified email (PayPal, Venmo, bank or gift card), minimum $5; coinId/address are not used. */
  method?: "xmr" | "cash";
  /** Optional echo of the saved payout coin; a different one is refused (save it with setPayoutCoin first). */
  coinId?: string;
  /** Optional echo of the saved payout address; a different one is refused (save it with setPayoutCoin first). */
  address?: string;
}

export interface ApiKeyInfo {
  id: string;
  name?: string;
  scope?: string;
  prefix?: string;
  createdAt?: string;
}

export type NotificationKind = "device_offline" | "payout_ready" | "payout_sent" | "payout_failed" | "rejected_work";
export interface Notification { id: string; kind: NotificationKind; deviceId?: string; createdAt: string; read: boolean }
export interface NotificationPreferences { events: Partial<Record<NotificationKind, { email: boolean }>>; mutedDevices: Record<string, boolean> }

export interface ServiceStatus { components: Record<"website" | "api" | "pool" | "payouts" | "mcp", "unknown" | "operational" | "degraded">; updatedAt: string; incidents: { id: string; title: string; component: string; state: string; createdAt: string; updatedAt: string; updates: {state: string; message: string; at: string}[] }[] }

export interface LedgerEntry { date: string; kind: "mining" | "fee" | "referral" | "payout" | "refund"; amountMicroUsd: number; reference?: string }
export interface Referrals { code: string; invited: number; active: number; earnedMicroUsd: number }

export interface AutoWithdraw { enabled: boolean; coinId: string; network: string; address: string; confirmed: boolean; minimumMicroUsd: number; networkFeeUsd: number }

export interface DeviceActivityBucket { hour: string; netMicroUsd: number; netUsd: number }
export interface DeviceActivity { deviceId: string; hours: number; bucketSeconds: number; since: string; buckets: DeviceActivityBucket[]; totalNetMicroUsd: number; totalNetUsd: number }
export interface LedgerPage { entries: LedgerEntry[]; total: number; limit: number; offset: number }
export interface NotificationsPage { notifications: Notification[]; total: number; limit: number; offset: number }
