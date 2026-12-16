// 测试：撤销取代（2026-12-15，阶段三 #13）
//   · 同键还有活着的版本时，撤销被拦下（不能两条同时有效），并提示两条路：改键拆开 / remember 新记一版
//   · 层写失败 / 读回来标记还在时不算成功（以前全局被占着也回成功）
//   · 同键没有活着版本时照旧能放回来（路由与 emo_key 的 撤销取代一条 两条路都测）
import fs from 'node:fs'
import os from 'node:os'
import { syncBuiltinESMExports } from 'node:module'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const home = fs.mkdtempSync(join(os.tmpdir(), 'whale-undo-'))
const root = join(home, '.dsh'), dir = join(root, 'fish-memory')
Object.assign(process.env, { APPDATA: home, LOCALAPPDATA: home, DSH_HOME: root, DSH_PROFILE_DIR: home, DSH_HOST_MODULES: home })
os.homedir = () => home
syncBuiltinESMExports()
globalThis.fetch = () => { throw Error('offline') }
fs.mkdirSync(dir, { recursive: true })
fs.writeFileSync(join(root, 'fish-memory-config.json'), JSON.stringify({ sessions: { 'session-synth-a': true }, llmModel: { provider: 'stub', model: 'stub' }, policy: { dailyQuota: 50, autoExpand: false } }))
const routes = new Map(), tools = new Map()
const agents = new Map([['session-synth-a', { session: { id: 'session-synth-a' }, ctx: { on() {}, systemPrompt: { section() { return () => {} } }, tools: { register() { return () => {} } } } }]])
const ctx = { effect(f) { return f() }, interval() { return () => {} }, on() { return () => {} }, get(k) { if (k === 'connection') return { requestRejection() { return null } } }, agents: { get: (k) => agents.get(k), list: () => [...agents.values()] }, sessions: { get: (k) => agents.get(k)?.session }, sessionTitle: { get: () => null }, webServer: { register(r) { routes.set(r.path, r.handler); return () => {} } }, tools: { register(t) { tools.set(t.name, t); return () => {} } }, llm: { stream() { return (async function* () { throw new Error('no llm') })() } } }

let blockGlobal = false
const nativeRename = fs.renameSync
fs.renameSync = (src, dst, ...args) => {
  if (blockGlobal && /全局\.json$/.test(String(dst))) throw Object.assign(new Error('simulated Windows rename EBUSY'), { code: 'EBUSY' })
  return nativeRename(src, dst, ...args)
}
syncBuiltinESMShim()
function syncBuiltinESMShim() { try { syncBuiltinESMExports() } catch { /* ignore */ } }

const mod = await import(new URL('../lib/记忆后端.js', import.meta.url).href)
mod.apply(ctx)
const sid = 'session-synth-a'
async function route(name, body) {
  const handler = routes.get('/dsh-fish-memory/' + name)
  if (!handler) throw new Error('没有路由 ' + name)
  let result = {}
  const req = (async function* () { yield JSON.stringify({ session: sid, ...body }) })()
  req.headers = {}; req.method = 'POST'
  await handler(req, { writeHead() {}, end(x) { result = JSON.parse(x) } })
  return result
}
const activeIds = () => mod.loadStore(sid).memories.filter((m) => !m.已被取代).map((m) => String(m.id))
const 看甲 = () => mod.loadStore(sid).memories.find((m) => String(m.id) === 'a')
const 种子 = (memories) => fs.writeFileSync(join(dir, '全局.json'), JSON.stringify({ version: 2, policy: {}, memories, traces: [], deleted: [] }))
const 甲条 = (extra = {}) => ({ id: 'a', text: '一倍', 事实键: '样本.倍率', 已被取代: { 被谁: 'b', 为什么: '数值改变' }, createdAt: '2026-11-11T08:00:00.000Z', ...extra })
const 乙条 = (extra = {}) => ({ id: 'b', text: '两倍', 事实键: '样本.倍率', createdAt: '2026-11-12T08:00:00.000Z', ...extra })
const 清 = () => { try { fs.unlinkSync(join(dir, '全局.json')) } catch {} }

let pass = 0, fail = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) pass++; else { fail++; console.log('✗ ' + 名 + '  ' + 详情) } }

try {
  // ── ① 同键 undo-plain：拦下、提示两条路、不变成两条同时有效 ──
  {
    清(); 种子([甲条(), 乙条()])
    const r = await route('delete', { action: 'unsupersede', id: 'a' })
    验('同键撤销：被拦（ok:false）', r.ok === false, JSON.stringify(r))
    验('同键撤销：提示同一件事还有活着的那条', /同一件事/.test(r.message || '') && /还有活着的说法/.test(r.message || ''), r.message)
    验('同键撤销：给出两条路（改键 / remember 新记）', /改键/.test(r.message || '') && /remember/.test(r.message || ''), r.message)
    验('同键撤销：现行只有乙（没变成两条）', JSON.stringify(activeIds()) === JSON.stringify(['b']), JSON.stringify(activeIds()))
    验('同键撤销：甲还标着已被取代', Boolean(看甲()?.已被取代))
  }

  // ── ② 不同键（同键没有活着版本）时照旧能放回来 ──
  {
    清(); 种子([甲条({ 事实键: '旧.倍率' }), 乙条()])
    const r = await route('delete', { action: 'unsupersede', id: 'a' })
    验('可撤销（同键没活着版本）：成功', r.ok === true && Number(r.撤销) === 1, JSON.stringify(r))
    验('可撤销：甲变回现行', activeIds().includes('a') && !看甲()?.已被取代, JSON.stringify(activeIds()))
  }

  // ── ③ 层写失败（全局被占着）不能回成功 ──
  {
    清(); 种子([甲条({ 事实键: '旧.倍率' }), 乙条()])
    blockGlobal = true
    const r = await route('delete', { action: 'unsupersede', id: 'a' })
    blockGlobal = false
    验('忙时撤销：不报成功', r.ok === false, JSON.stringify(r))
    验('忙时撤销：提示没真放回来', /没真放回来|没写进去/.test(r.message || ''), r.message)
    验('忙时撤销：标记还在、现行只有乙', Boolean(看甲()?.已被取代) && JSON.stringify(activeIds()) === JSON.stringify(['b']), JSON.stringify(activeIds()))
  }

  // ── ④ emo_key 的「撤销取代一条」同键也拦 ──
  {
    清(); 种子([甲条(), 乙条()])
    const r = mod.撤销取代一条(sid, 'a')
    验('emo 同键撤销：被拦（ok:false）', r.ok === false, JSON.stringify(r))
    验('emo 同键撤销：提示同一件事还有活着的那条', /同一件事/.test(r.错 || '') && /还有活着的说法/.test(r.错 || ''), r.错)
    验('emo 同键撤销：甲还标着已被取代、现行只有乙', Boolean(看甲()?.已被取代) && JSON.stringify(activeIds()) === JSON.stringify(['b']), JSON.stringify(activeIds()))
  }

  // ── ⑤ emo_key 的「撤销取代一条」放得回来 / 忙时如实报 ──
  {
    清(); 种子([甲条({ 事实键: '旧.倍率' }), 乙条()])
    const r1 = mod.撤销取代一条(sid, 'a')
    验('emo 可撤销：成功', r1.ok === true && activeIds().includes('a'), JSON.stringify(r1))
    清(); 种子([甲条({ 事实键: '旧.倍率' }), 乙条()])
    blockGlobal = true
    const r2 = mod.撤销取代一条(sid, 'a')
    blockGlobal = false
    验('emo 忙时撤销：不报成功', r2.ok === false && Boolean(看甲()?.已被取代), JSON.stringify(r2))
  }
} catch (e) {
  验('测试过程没抛错', false, String((e && e.stack) || e))
}
try { fs.rmSync(home, { recursive: true, force: true }) } catch { /* ignore */ }
console.log(`结果: ${pass} 通过, ${fail} 失败`)
process.exit(fail ? 1 : 0)
