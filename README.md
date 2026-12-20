# ParcelQA · Shopify shipping rate checks

[Try the rate change](https://eliasnovakx.github.io/parcelqa-demo/) · [中文](https://eliasnovakx.github.io/parcelqa-demo/?lang=zh) · [Check two items together](https://eliasnovakx.github.io/parcelqa-demo/?test=pair)

## Test cart totals in v5

The 999 g cart matches its target. The 1,000 g and 1,001 g carts each cost ¥100 too much, for **¥200 overcharged across three test carts**. Choose **Verify the fix** to see both totals return to zero.

In **Try your rates**, overcharges and undercharges are added separately across the full test, even when you filter the table. Enter 0 for free shipping. A missing quote is counted separately and excluded from both amounts. These totals describe the quotes you checked, not revenue from actual orders.

## Two-item shipping in v4

Check whether two products that should ship together get the right rate. **Stacked rates** simulates a ¥1,300 quote for a parcel that should cost ¥800. **Missing rate** simulates losing the selected service. Choose **Shopify replay** to see anonymized quotes recorded in a Japanese development store on December 17, 2026. The embedded app queried Shopify with test carts and placed no orders.

| Cart | Total with one 100 g package | Sum of individual quotes | Shopify combined quote |
| --- | ---: | ---: | ---: |
| 899 g + 900 g | 1,899 g | ¥1,300 | ¥800 |
| 899 g + 899 g | 1,898 g | ¥1,000 | ¥800 |
| 900 g + 900 g | 1,900 g | ¥1,600 | ¥800 |

Edit the weights, packaging, currency and quotes to run a local check. Use a single destination, service and two-tier rate table. If the combined quote matches the sum of the individual quotes, check the shipping profiles and locations before drawing conclusions. Export the results to CSV to distinguish manual checks, simulations and store replays.

## Single-item checks

**Rate change** replays a Shopify development store test. Each row adds 100 g of packaging. The 900 g item reaches exactly 1,000 g, where the expected rate changes from ¥500 to ¥800. Two carts were quoted ¥900. **Verify the fix** replays the corrected quotes. **Try your rates** checks your own numbers locally.

## Check a real rate table in v3

Choose **Try your rates**, select your checkout currency and enter the packaging weight, base price and thresholds in grams. Each new price starts at its threshold. ParcelQA generates one-item carts just below, exactly at and just above each threshold. Shared weights appear once. Changing weights clears previous quotes.

For example, set a 2,000 g threshold and 150 g packaging. Compare 1,849 g, 1,850 g and 1,851 g items using the same destination and shipping service. Enter 0 for free shipping. Leave a quote blank if the service was missing. Recheck with the same rules to see what changed. Save one test on this device, export the full report or download the rate table for the separate Shopify monitor.

The public demo never connects to a merchant account or places an order. It covers single-package, weight-based rates. The event script counts visits.

## Optional Nebius advice

**At v4 release the demo runs locally in the browser. Model advice is disabled. The tests use simulated responses. No live Token Factory usage is claimed.** If enabled, advice is limited to the single-item development store replay.

- [Browser code](nebius/client.js) is bundled into [the demo](index.html). When enabled, **Suggest next checks** sends only the language and three outcomes, for example `{"lang":"en","states":["pass","over","over"]}`.
- [Worker](nebius/worker.mjs) calls [Nebius Token Factory](https://api.tokenfactory.nebius.com/v1/chat/completions) for two concrete checks a merchant can try. It never changes the verdicts. The badge shows the model, round-trip latency and completion tokens divided by elapsed seconds when usage is returned.
- [Offline tests](nebius/worker.test.mjs) run with `node --test nebius/worker.test.mjs` on Node 24. No key is required.

## Activate only with verified free credits

1. Confirm [Token Factory credits](https://dev.nebius.com/builders) are active and [billing](https://docs.tokenfactory.nebius.com/other-capabilities/billing-new) cannot charge you. If uncertain, leave the integration off.
2. [Deploy the Worker subdirectory to Cloudflare](https://deploy.workers.cloudflare.com/?url=https://github.com/EliasNovakX/parcelqa-demo/tree/main/nebius) on Workers Free, or run `npx wrangler@4 deploy` inside `nebius`. The [configuration](nebius/wrangler.jsonc) provisions a SQLite Durable Object. The Worker starts disabled.
3. In the Worker's **Settings → Variables and Secrets**, add `NEBIUS_API_KEY` as a [secret](https://developers.cloudflare.com/workers/configuration/secrets/), `NEBIUS_MODEL_ID` as the exact ID of an active open chat model, and `NEBIUS_ENABLED` as the text `true`. Never put keys in HTML, Git or URLs.
4. In `index.html` replace `data-endpoint=""` with `data-endpoint="https://parcelqa-nebius.<your-subdomain>.workers.dev/explain"` using your deployed URL. Publish the page. The Worker allows the original GitHub Pages origin. For a fork, update `origin` in the Worker.
5. Click **Suggest next checks** once. Verify advice, model, latency and tok/s in the demo and matching usage in Token Factory before claiming live integration. Set `NEBIUS_ENABLED` to `false` to stop further calls.

All visitors share 20 attempts per UTC day, including upstream errors. Each request allows at most 192 output tokens. The origin check is not authentication. These limits reduce usage but cannot guarantee free billing.
