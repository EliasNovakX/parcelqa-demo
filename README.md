# ParcelQA · Shopify shipping rate checks

[Try the guest demo](https://eliasnovakx.github.io/parcelqa-demo/) · [中文](https://eliasnovakx.github.io/parcelqa-demo/?lang=zh)

**Rate change** replays a Shopify development store test. Each row adds 100 g of packaging. The 900 g item reaches exactly 1,000 g, where the expected rate changes from ¥500 to ¥800. Two carts were quoted ¥900. **Verify the fix** replays the corrected quotes. **Try your rates** checks your own numbers locally.

## Optional Nebius advice

**Status at v2 release — the live demo runs the rate checks locally. Model advice is disabled. The tests use simulated responses. No live Token Factory usage is claimed.**

- [Browser code](nebius/client.js) is bundled into [the demo](index.html). When enabled, **Suggest next checks** sends only the language and three outcomes, for example `{"lang":"en","states":["pass","over","over"]}`.
- [Worker](nebius/worker.mjs) calls [Nebius Token Factory](https://api.tokenfactory.nebius.com/v1/chat/completions) for two concrete checks a merchant can try. It never changes the verdicts. The badge shows the model, round-trip latency and completion tokens divided by elapsed seconds when usage is returned.
- [Offline tests](nebius/worker.test.mjs) run with `node --test nebius/worker.test.mjs` on Node 24. No key is required.

## Activate only with verified free credits

1. Confirm [Token Factory credits](https://dev.nebius.com/builders) are active and [billing](https://docs.tokenfactory.nebius.com/other-capabilities/billing) cannot charge you. If uncertain, leave the integration off.
2. [Deploy the Worker subdirectory to Cloudflare](https://deploy.workers.cloudflare.com/?url=https://github.com/EliasNovakX/parcelqa-demo/tree/main/nebius) on Workers Free, or run `npx wrangler@4 deploy` inside `nebius`. The [configuration](nebius/wrangler.jsonc) provisions a SQLite Durable Object. The Worker starts disabled.
3. In the Worker's **Settings → Variables and Secrets**, add `NEBIUS_API_KEY` as a [secret](https://developers.cloudflare.com/workers/configuration/secrets/), `NEBIUS_MODEL_ID` as the exact ID of an active open chat model, and `NEBIUS_ENABLED` as the text `true`. Never put keys in HTML, Git or URLs.
4. In `index.html` replace `data-endpoint=""` with `data-endpoint="https://parcelqa-nebius.<your-subdomain>.workers.dev/explain"` using your deployed URL. Publish the page. The Worker allows the original GitHub Pages origin. For a fork, update `origin` in the Worker.
5. Click **Suggest next checks** once. Verify advice, model, latency and tok/s in the demo and matching usage in Token Factory before claiming live integration. Set `NEBIUS_ENABLED` to `false` to stop further calls.

All visitors share 20 attempts per UTC day, including upstream errors. Each request allows at most 192 output tokens. The origin check is not authentication. These limits reduce usage but cannot guarantee free billing.
