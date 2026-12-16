'use strict'

// Bundled into the guest demo. Only the three verdicts and language leave the page.
let pending
module.exports = function updateGuidance(states, lang) {
  const root = document.getElementById('guidance')
  const endpoint = root.dataset.endpoint
  pending?.abort()
  if (!states || !endpoint) {
    root.hidden = true
    return
  }
  const button = root.querySelector('#advise')
  const advice = root.querySelector('#advice')
  const badge = root.querySelector('#model-badge')
  const zh = lang === 'zh'
  const label = zh ? '生成复查建议' : 'Suggest next checks'
  root.hidden = false
  root.querySelector('#consent').textContent = zh
    ? '点击后仅将语言和三项检测状态发送给 Nebius。报价留在本页。'
    : 'On request, Nebius receives the language and three test outcomes. Your prices stay in this tab.'
  advice.textContent = badge.textContent = ''
  badge.hidden = true
  button.disabled = false
  button.textContent = label
  button.onclick = async () => {
    const controller = pending = new AbortController()
    button.disabled = true
    button.textContent = zh ? '正在分析…' : 'Checking…'
    advice.textContent = badge.textContent = ''
    badge.hidden = true
    try {
      const response = await fetch(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({lang, states}), signal: controller.signal,
        credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error'
      })
      if (!response.ok) throw Error()
      const data = await response.json()
      if (controller.signal.aborted) return
      if (!data.advice?.trim() || !data.model?.trim() || !Number.isFinite(data.latencyMs)) throw Error()
      advice.textContent = data.advice
      const speed = Number.isFinite(data.tokensPerSec) ? ' · ' + data.tokensPerSec + ' tok/s' : ''
      badge.textContent = 'Nebius · ' + data.model + ' · ' + data.latencyMs + ' ms' + speed
      badge.hidden = false
    } catch {
      if (!controller.signal.aborted) advice.textContent = zh
        ? '暂时无法生成建议，运费检测结果仍然有效。'
        : 'Advice is unavailable. The rate checks are still valid.'
    } finally {
      if (!controller.signal.aborted) {
        button.disabled = false
        button.textContent = label
      }
    }
  }
}
