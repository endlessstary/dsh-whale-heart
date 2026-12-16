// 测试：切换记忆归类模式时，配置读不了 / 写不进都不能破坏原配置（2026-12-15，GPT 复核 #06）
//   node 测试-切模式读配置.mjs
import fs from 'node:fs'
import os from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const self = fileURLToPath(import.meta.url)

async function 跑场景(scenario) {
  const { syncBuiltinESMExports } = await import('node:module')
  const { pathToFileURL } = await import('node:url')
  const home = fs.mkdtempSync(join(os.tmpdir(), 'whale-mode-'))
  const root = join(home, '.dsh'), dir = join(root, 'fish-memory')
  Object.assign(process.env, { APPDATA: home, LOCALAPPDATA: home, DSH_HOME: root, DSH_PROFILE_DIR: home, DSH_HOST_MODULES: home })
  os.homedir = () => home
  syncBuiltinESMExports()
  globalThis.fetch = () => { throw Error('offline') }
  const base = new URL('../lib/', import.meta.url).href
  const plugin = await import(base + 'index.js')
  const routes = {}
  const ctx = {
    get: (k) => (k === 'connection' ? { requestRejection: () => null } : null),
    webServer: { register: (x) => { routes[x.path] = x.handler } },
    tools: { register() { return () => {} } },
    agents: { list: () => [], get: (id) => ({ session: { id }, options: { provider: 'local-fake', model: 'local-fake' } }) },
    effect: (cb, title) => { if (!title || !title.includes('挂载注入')) cb() },
    on: () => {}, interval: () => {},
    llm: { async *stream() { yield { type: 'text-delta', text: '1|火山 观察' } } },
  }
  plugin.apply(ctx)
  const A = 'session-a'
  const post = async (path, obj = {}) => {
    let out
    await routes['/dsh-fish-memory/' + path]({ method: 'POST', async *[Symbol.asyncIterator]() { yield JSON.stringify({ session: A, ...obj }) } }, { writeHead() {}, end: (x) => (out = JSON.parse(x)) })
    return out
  }
  fs.mkdirSync(dir, { recursive: true })
  const cfg = join(root, 'fish-memory-config.json')
  const before = JSON.stringify({ 模式: 'session', sessions: { [A]: false }, policy: { dailyQuota: 10 } })
  fs.writeFileSync(cfg, before)
  let count = 0
  const old = fs[scenario]
  fs[scenario] = (p, ...args) => {
    if (p === cfg) { count++; throw Object.assign(Error('simulated EBUSY'), { code: 'EBUSY' }) }
    return old(p, ...args)
  }
  syncBuiltinESMExports()
  const ren = fs.renameSync
  if (scenario === 'writeFileSync') fs.renameSync = (a, b, ...rest) => { if (b === cfg) { count++; throw Object.assign(Error('EBUSY'), { code: 'EBUSY' }) } return ren(a, b, ...rest) }
  syncBuiltinESMExports()
  const resp = await post('mode', { 模式: 'workspace' })
  fs[scenario] = old
  syncBuiltinESMExports()
  const after = fs.readFileSync(cfg, 'utf8')
  const 过 = count > 0 && resp && resp.ok === false && JSON.stringify(JSON.parse(after)) === JSON.stringify(JSON.parse(before))
  console.log((过 ? '✓ ' : '✗ ') + scenario + '  resp=' + JSON.stringify(resp) + '  afterUnchanged=' + (after === before))
  try { fs.rmSync(home, { recursive: true, force: true }) } catch { /* ignore */ }
  return 过
}

if (process.argv[2] === '子') {
  const 过 = await 跑场景(process.argv[3])
  process.exit(过 ? 0 : 1)
}
let 过 = 0
for (const s of ['readFileSync', 'writeFileSync']) {
  const r = spawnSync(process.execPath, [self, '子', s], { stdio: 'inherit', env: { ...process.env } })
  if (r.status === 0) 过++
}
console.log(`结果: ${过} 通过, ${2 - 过} 失败`)
process.exit(过 === 2 ? 0 : 1)
