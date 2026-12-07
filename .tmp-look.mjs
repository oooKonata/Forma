const res = await fetch('http://127.0.0.1:9222/json/new?about:blank', { method: 'PUT' })
const tab = await res.json()
const ws = await new Promise((resolve, reject) => { const s = new WebSocket(tab.webSocketDebuggerUrl); s.onopen = () => resolve(s); s.onerror = reject })
let id = 0; const pending = new Map()
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(m.error.message)) : p.resolve(m.result) } }
const send = (method, params = {}) => new Promise((resolve, reject) => { const i = ++id; pending.set(i, { resolve, reject }); ws.send(JSON.stringify({ id: i, method, params })) })
const evaluate = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const fs = await import('node:fs/promises')
const shot = async (name, clip) => { const { data } = await send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip: { ...clip, scale: 2 } } : {}) }); await fs.writeFile(`C:\\Users\\Konat\\AppData\\Local\\Temp\\${name}.png`, Buffer.from(data, 'base64')) }
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false })
await send('Page.enable'); await send('Runtime.enable')
await send('Page.navigate', { url: 'http://127.0.0.1:5173' }); await sleep(1700)
const clip = await evaluate(`(() => { const r = document.querySelector('.preview-actions').getBoundingClientRect(); return { x: r.left - 6, y: r.top - 6, width: r.width + 12, height: r.height + 12 } })()`)
await shot('actions-left-aligned', clip)
console.log(JSON.stringify(await evaluate(`(() => { const bs = [...document.querySelectorAll('.preview-actions .action-button')]; return bs.map((b) => { const s = b.querySelector('svg').getBoundingClientRect(); const r = b.getBoundingClientRect(); return { w: Math.round(r.width), text: b.textContent.trim(), iconL: +(s.left - r.left).toFixed(1), iconC: +(s.left + s.width / 2 - (r.left + r.width / 2)).toFixed(1) } }) })()`)))
ws.close()
