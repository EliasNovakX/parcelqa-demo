import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'

// Stub the Workers runtime and all model traffic. No Cloudflare or Nebius account required.
const hook = registerHooks({
  resolve(name, context, next) {
    if (name !== 'cloudflare:workers') return next(name, context)
    return { shortCircuit: true, url: 'data:text/javascript,export class DurableObject { constructor(ctx) { this.ctx = ctx } }' }
  },
})
const { default: worker, DailyBudget } = await import('./worker.mjs')
hook.deregister()

const origin = 'https://eliasnovakx.github.io'
const check = { lang: 'zh', states: ['pass', 'over', 'none'] }
const completion = { choices: [{ message: { content: ' Check packaging. ' } }] }

function setup(t) {
  const kv = new Map()
  kv.put = kv.set
  const budget = new DailyBudget({ storage: { kv } })
  const env = {
    NEBIUS_ENABLED: 'true', NEBIUS_MODEL_ID: 'mock-model', NEBIUS_API_KEY: crypto.randomUUID(),
    BUDGET: { getByName: name => name === 'global' && budget },
  }
  const upstream = t.mock.method(globalThis, 'fetch', async () => Response.json(completion))
  function send(input = check, options = {}, path = '/explain') {
    return worker.fetch(new Request('https://example.test' + path, {
      method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify(input), ...options,
    }), env)
  }
  return { env, kv, upstream, send }
}

test('preflight, fixed prompt, and measured output rate', async t => {
  const { env, upstream, send } = setup(t)
  const preflight = await send(check, { method: 'OPTIONS', body: null })
  assert.equal(preflight.status, 204)
  assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), origin)
  upstream.mock.mockImplementationOnce(async () => Response.json({ ...completion, model: 'returned', usage: { completion_tokens: 23 } }))
  const result = await (await send()).json()
  assert.equal(upstream.mock.callCount(), 1)
  const [url, options] = upstream.mock.calls[0].arguments
  assert.equal(url, 'https://api.tokenfactory.nebius.com/v1/chat/completions')
  assert.equal(options.headers.Authorization, 'Bearer ' + env.NEBIUS_API_KEY)
  const body = JSON.parse(options.body)
  assert.equal(body.model, env.NEBIUS_MODEL_ID)
  assert.equal(body.max_tokens, 192)
  assert.match(body.messages[0].content, /Simplified Chinese[\s\S]*999 g: pass, 1,000 g: over, 1,001 g: none/)
  assert.ok(result.latencyMs > 0)
  assert.deepEqual(result, {
    advice: 'Check packaging.', model: 'returned', latencyMs: result.latencyMs,
    tokensPerSec: +(23000 / result.latencyMs).toFixed(1),
  })
  assert.equal((await (await send({ lang: 'en', states: ['under', 'pass', 'pass'] })).json()).tokensPerSec, null)
})

test('rejects invalid requests before spending quota', async t => {
  const { send, upstream, kv } = setup(t)
  for (const input of [null, { ...check, prompt: 'hi' }, { ...check, lang: 'fr' },
    { ...check, states: ['pass'] }, { ...check, states: ['pass', 'pass', 'arbitrary'] }]) {
    assert.equal((await send(input)).status, 400)
  }
  assert.equal((await send(check, { body: '{' })).status, 400)
  assert.equal((await send(check, { body: ' '.repeat(257) + JSON.stringify(check) })).status, 400)
  assert.equal((await send(check, { headers: { Origin: 'https://example.test' } })).status, 403)
  assert.equal((await send(check, { headers: { Origin: origin } })).status, 415)
  assert.equal((await send(check, { method: 'GET', body: null })).status, 405)
  assert.equal((await send(check, {}, '/other')).status, 404)
  assert.equal(kv.size, 0)
  assert.equal(upstream.mock.callCount(), 0)
})

test('requires explicit enablement, credentials, a model, and working budget storage', async t => {
  const { env, send, upstream } = setup(t)
  for (const key of Object.keys(env)) {
    const value = env[key]
    delete env[key]
    assert.equal((await send()).status, 503)
    env[key] = value
  }
  assert.equal(upstream.mock.callCount(), 0)
})

test('errors do not expose credentials, invent advice, or bypass daily limits', async t => {
  const { env, send, kv, upstream } = setup(t)
  kv.set('usage', { day: '2000-01-01', used: 20 })
  upstream.mock.mockImplementationOnce(async () => new Response(env.NEBIUS_API_KEY, { status: 401 }))
  upstream.mock.mockImplementationOnce(async () => Response.json({ choices: [] }), 1)
  upstream.mock.mockImplementationOnce(async () => { throw Error(env.NEBIUS_API_KEY) }, 2)
  for (let i = 0; i < 3; i++) {
    const res = await send()
    assert.equal(res.status, 502)
    assert.deepEqual(await res.json(), { error: 'inference_unavailable' })
  }
  const responses = await Promise.all(Array.from({ length: 18 }, () => send()))
  assert.equal(responses.filter(res => res.status === 200).length, 17)
  assert.equal(responses.filter(res => res.status === 429).length, 1)
  assert.equal(upstream.mock.callCount(), 20)
})
