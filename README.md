# @sparehash/sdk

```sh
npm install @sparehash/sdk
```

TypeScript client for the SpareHash API (Node 18+, browsers, Deno, Bun; no dependencies).

```ts
import { SpareHash } from "@sparehash/sdk";

const sh = new SpareHash({ apiKey: process.env.SPAREHASH_API_KEY });

const account = await sh.getAccount();
console.log(account.availableUsd, account.payoutSymbol);

for (const d of await sh.listDevices()) console.log(d.name, d.status, d.hashrateKhs);

await sh.pauseDevice("dev-123");                  // full-access key
const { series } = await sh.getEarnings({ days: 7 });
await sh.requestPayout({ amountUsd: 5 });          // moves funds
```

Create a key in **Dashboard → Settings → API keys**. `read` keys can call everything that only reads; `full` keys can also change things. Every key may make 120 requests a minute; the client waits and retries on `429` (set `maxRetries: 0` to turn that off). Errors are `SpareHashError` with `status` and `message`.

The methods mirror the OpenAPI 3.1 document served at `https://sparehash.com/openapi.json`.

Device activity is available with `await sh.getDeviceActivity(deviceId, { hours: 24 })` (1–168 hours; default 24). Buckets are UTC hours, oldest first. For pagination, `getLedger({ limit, offset })` and `listNotifications({ limit, offset })` return arrays; `getLedgerPage` and `listNotificationsPage` return the full response including `total`, `limit`, and `offset`. Pass `{ idempotencyKey: "unique-key" }` as the second argument to `requestPayout` to safely repeat a request.

## Safety defaults

* `baseUrl` must be `https://` (plain `http://` only for localhost); redirects are never followed, so the key cannot be replayed to another host.
* `requestPayout` always sends an `Idempotency-Key` (random unless you pass yours) and reuses it for automatic retries. Store your own key to retry safely across calls or restarts; the server replays the first payout, or answers 409 if the request differs.
* A POST without a key is only repeated after a 429. A `Retry-After` longer than 30 s is not slept through: the error carries `retryAfter`.
* Branch on `error.kind` (`network`, `timeout`, `auth`, `forbidden`, `not_found`, `conflict`, `rate_limited`, `server`, `invalid`, `config`), not on the message.

## Changing the payout destination

`setPayoutCoin` / `set_payout_coin` only *requests* a change: the account holder must follow the confirmation link emailed to them (24 hours) before payouts use it. The answer's `coinId`/`address` stay the confirmed destination and `pendingDestination` describes the request; `getAccount` / `get_account` shows the same field. Payouts always go to the confirmed destination (a `coinId`/`address` that differs is refused with code `destination_not_saved`).

Errors carry the API's stable machine-readable `code` (`SpareHashError.code`), for example `destination_not_saved` or `rate_limited`; branch on it, not on the message.

## Links

* Docs: <https://sparehash.com/docs/sdks>
* Python SDK: [`sparehash`](https://pypi.org/project/sparehash/) · MCP server: [`@sparehash/mcp`](https://www.npmjs.com/package/@sparehash/mcp)
* Issues: <https://github.com/Sparehash/sparehash-js/issues> or support@sparehash.com

MIT licensed.
