<p align="center">
  <a href="https://sparehash.com"><img src="https://raw.githubusercontent.com/Sparehash/sparehash-js/main/.github/logo.png" alt="SpareHash" width="280"></a>
</p>

<p align="center"><strong>The official TypeScript SDK for SpareHash.</strong></p>

<p align="center">
  <a href="https://www.npmjs.com/package/@sparehash/sdk"><img src="https://img.shields.io/npm/v/@sparehash/sdk.svg" alt="npm"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-green.svg" alt="License: MIT"></a>
</p>

Check earnings, manage your computers and request payouts from your own code. Works in Node 18+, browsers, Deno and Bun, with no dependencies.

## Install

Published on [npm](https://www.npmjs.com/package/@sparehash/sdk).

```sh
npm install @sparehash/sdk
```

## Authentication

Create an API key in **Dashboard → Settings → API keys**. A `read` key can call everything that only reads; a `full` key can also change things (pause devices, request payouts).

## Quick start

```ts
import { SpareHash } from "@sparehash/sdk";

const sh = new SpareHash({ apiKey: process.env.SPAREHASH_API_KEY });

const account = await sh.getAccount();
console.log(account.availableUsd, account.payoutSymbol);

for (const d of await sh.listDevices()) {
  console.log(d.name, d.status, d.hashrateKhs);
}

const { series } = await sh.getEarnings({ days: 7 });
await sh.pauseDevice("dev-123");           // full key
await sh.requestPayout({ amountUsd: 5 });  // full key, moves funds
```

## Methods

| Area | Methods |
|---|---|
| Account | `getAccount`, `getEarnings`, `getLedger`, `getReferrals`, `getStatus` |
| Devices | `listDevices`, `getDevice`, `getDeviceActivity`, `pauseDevice`, `resumeDevice`, `setDeviceCap`, `renameDevice`, `removeDevice`, `createPairCode` |
| Payouts | `listPayouts`, `requestPayout`, `listCoins`, `setPayoutCoin`, `setPayoutAddress`, `getAutoWithdraw`, `setAutoWithdraw` |
| Notifications | `listNotifications`, `markNotificationRead`, `markAllNotificationsRead`, `getNotificationPreferences`, `setNotificationPreferences` |

Every method returns typed results. Requests are limited to 120 per minute per key.

## Errors

Failures throw `SpareHashError` with `status`, `message`, `code` and `kind`. Branch on `code` or `kind`, not on the message.

## Links

- npm: <https://www.npmjs.com/package/@sparehash/sdk>
- Releases: <https://github.com/Sparehash/sparehash-js/releases> · Changelog: [CHANGELOG.md](https://github.com/Sparehash/sparehash-js/blob/main/CHANGELOG.md)
- Docs: <https://sparehash.com/docs/sdks>
- Website: <https://sparehash.com>
- Python SDK: [`sparehash`](https://pypi.org/project/sparehash/)
- MCP server: [`@sparehash/mcp`](https://www.npmjs.com/package/@sparehash/mcp)
- Headless miner: [`@sparehash/cli`](https://www.npmjs.com/package/@sparehash/cli) · [`sparehash-cli`](https://pypi.org/project/sparehash-cli/) · [repo](https://github.com/Sparehash/sparehash-cli)
- Issues: <https://github.com/Sparehash/sparehash-js/issues>
- Support: support@sparehash.com

## License

MIT © 2026 Kewlify LLC
