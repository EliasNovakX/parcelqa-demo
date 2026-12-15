import { DurableObject } from 'cloudflare:workers'

const origin = 'https://eliasnovakx.github.io'
const headers = {
  'Access-Control-Allow-Origin': origin,
  'Access-Control-Allow-Methods': 'POST',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Cache-Control': 'no-store',
}
const error = (status, message) => Response.json({ error: message }, { status, headers })

// One named object for all visitors. Reserve before inference, including failed attempts.
export class DailyBudget extends DurableObject {
  reserve() {
    const kv = this.ctx.storage.kv
    const day = new Date().toISOString().slice(0, 10)
    const saved = kv.get('usage')
    const used = saved?.day === day ? saved.used : 0
    if (used >= 20) return false
    kv.put('usage', { day, used: used + 1 })
    return true
  }
}

async function readCheck(request) {
  let text = ''
  const decoder = new TextDecoder()
  for await (const chunk of request.body) {
    if (text.length + chunk.byteLength > 256) return null
    text += decoder.decode(chunk)
  }
  const input = JSON.parse(text)
  if (!['en', 'zh'].includes(input?.lang) || Object.keys(input).length !== 2 ||
      !Array.isArray(input.states) || input.states.length !== 3 ||
      !input.states.every(s => ['pass', 'over', 'under', 'none'].includes(s))) return null
  return input
}

async function explain({ lang, states }, env) {
  const language = lang === 'zh' ? 'Simplified Chinese' : 'English'
  const prompt = `Give a merchant two short, actionable sentences in ${language} about what to check and how to retest these shipping results.
Packed weights include 100 g of packaging. The higher weight tier starts at exactly 1,000 g.
pass = expected rate, over = overcharge, under = undercharge, none = no rate offered.
999 g: ${states[0]}, 1,000 g: ${states[1]}, 1,001 g: ${states[2]}.
Do not compute or invent prices, assume a cause, or claim to have changed store settings. Plain text only.`
  const start = performance.now()
  const response = await fetch('https://api.tokenfactory.nebius.com/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.NEBIUS_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: env.NEBIUS_MODEL_ID, messages: [{ role: 'user', content: prompt }], max_tokens: 192,
    }),
    signal: AbortSignal.timeout(12000),
    redirect: 'manual',
  })
  if (!response.ok) throw new Error('Inference failed')
  const data = await response.json()
  const latencyMs = Math.max(1, Math.round(performance.now() - start))
  const advice = data.choices?.[0]?.message?.content?.trim()
  if (!advice) throw new Error('Empty completion')
  const tokens = data.usage?.completion_tokens
  const tokensPerSec = Number.isInteger(tokens) && tokens > 0 ? +(tokens * 1000 / latencyMs).toFixed(1) : null
  return { advice, model: data.model || env.NEBIUS_MODEL_ID, latencyMs, tokensPerSec }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    if (url.pathname !== '/explain' || url.search) return error(404, 'not_found')
    if (request.headers.get('Origin') !== origin) return error(403, 'forbidden')
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })
    if (request.method !== 'POST') return error(405, 'method_not_allowed')
    if (request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json')
      return error(415, 'expected_json')
    if (env.NEBIUS_ENABLED !== 'true' || !env.NEBIUS_API_KEY?.trim() || !env.NEBIUS_MODEL_ID?.trim())
      return error(503, 'not_enabled')
    const input = await readCheck(request).catch(() => null)
    if (!input) return error(400, 'invalid_check')
    try {
      if (!await env.BUDGET.getByName('global').reserve()) return error(429, 'daily_limit')
    } catch {
      return error(503, 'budget_unavailable')
    }
    try {
      return Response.json(await explain(input, env), { headers })
    } catch {
      return error(502, 'inference_unavailable')
    }
  },
}
