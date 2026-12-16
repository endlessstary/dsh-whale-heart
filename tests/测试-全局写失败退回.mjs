// 测试：全局写失败退回 + 双范围（2026-12-15，阶段三 #12）
//   · 全局层写失败 → 新条退到会话层并记下「原目标层」：重试时漏了 scope 也不会按会话层去标全局旧条
//   · 同文只在会话层、现在明确要求记到全局层 → 不悄悄拿本地条顶替、不自动扩大可见范围，提示确认后另写公开更正
//   · 正常同层重记照旧强化（回归）
import fs from 'node:fs'
import os from 'node:os'
import { syncBuiltinESMExports } from 'node:module'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const root = fs.mkdtempSync(join(os.tmpdir(), 'whale-fallback-'))
os.homedir = () => join(root, 'home')
syncBuiltinESMExports()
const dsh = join(os.homedir(), '.dsh')
Object.assign(process.env, { DSH_HOME: dsh, LOCALAPPDATA: root, DSH_PROFILE_DIR: root, APPDATA: join(root, 'appdata'), DSH_HOST_MODULES: join(root, 'modules') })
globalThis.fetch = () => { throw new Error('Network disabled for test') }
const dir = join(dsh, 'fish-memory')
fs.mkdirSync(dir, { recursive: true })
const sid = 'session-synth-a'
const peer = 'session-synth-b'
fs.writeFileSync(join(dsh, 'fish-memory-config.json'), JSON.stringify({ sessions: { [sid]: true, [peer]: true }, llmModel: { provider: 'stub', model: 'stub' }, policy: { dailyQuota: 50, autoExpand: false } }))
const routes = new Map(), tools = new Map()
const agents = new Map([sid, peer].map((id) => [id, { session: { id }, ctx: { on() {}, systemPrompt: { section() { return () => {} } }, tools: { register() { return () => {} } } } }]))
const ctx = { effect(f) { return f() }, interval() { return () => {} }, on() { return () => {} }, get(k) { if (k === 'connection') return { requestRejection() { return null } } }, agents: { get: (k) => agents.get(k), list: () => [...agents.values()] }, sessions: { get: (k) => agents.get(k)?.session }, sessionTitle: { get: () => null }, webServer: { register(r) { routes.set(r.path, r.handler); return () => {} } }, tools: { register(t) { tools.set(t.name, t); return () => {} } }, llm: { stream() { return (async function* () { throw new Error('no llm') })() } } }

let blockGlobal = false
const nativeRename = fs.renameSync
fs.renameSync = (src, dst, ...args) => {
  if (blockGlobal && /全局\.json$/.test(String(dst))) throw Object.assign(new Error('simulated Windows rename EBUSY'), { code: 'EBUSY' })
  return nativeRename(src, dst, ...args)
}
syncBuiltinESMExports()

const mod = await import(new URL('../lib/记忆后端.js', import.meta.url).href)
mod.apply(ctx)
const remember = (args, who = sid) => tools.get('remember').execute(args, { agent: agents.get(who) })
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const read = (name) => JSON.parse(fs.readFileSync(join(dir, name + '.json'), 'utf8'))
const 键 = '仪器.倍率'
const A = '实验仪器的倍率设为一倍', B = '实验仪器的倍率调至五倍'
const live = (s) => mod.loadStore(s).memories.filter((m) => m.事实键 === 键 && !m.已被取代).map((m) => m.text)
const put = async (text, opts = {}, who = sid) => { const r = await remember({ text, fact_key: 键, ...opts }, who); await wait(5); return r }

let pass = 0, fail = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) pass++; else { fail++; console.log('✗ ' + 名 + '  ' + 详情) } }
const 重置 = () => { for (const f of ['session-synth-a.json', 'session-synth-b.json', '全局.json']) { try { fs.unlinkSync(join(dir, f)) } catch {} } }

try {
  // ── ① 全局写失败退回：带原目标层 + 消息说清编号与 scope ──
  {
    重置()
    await put(A, { scope: 'global' })
    const oldId = mod.loadStore(sid).memories.find((m) => m.text === A).id
    blockGlobal = true
    const r = await put(B, { scope: 'global', supersedes: oldId })
    blockGlobal = false
    const newId = mod.loadStore(sid).memories.find((m) => m.text === B).id
    验('写失败退回：返回 ok + ⚠', r.ok === true && /⚠/.test(r.message), r.message)
    验('写失败退回：消息带新条编号', r.message.includes(newId), r.message)
    验('写失败退回：消息提醒原 scope', r.message.includes('scope="global"'), r.message)
    验('写失败退回：消息说旧条没标', r.message.includes('旧条这次没标'), r.message)
    const 乙 = mod.loadStore(sid).memories.find((m) => m.text === B)
    验('写失败退回：新条带上「原目标层=全局」', 乙 && 乙.原目标层 === '全局', JSON.stringify(乙 && 乙.原目标层))
    验('写失败退回：甲还活着（旧条没标）', Boolean(mod.loadStore(sid).memories.find((m) => m.text === A && !m.已被取代)))
    验('写失败退回：别的会话还看得到甲', JSON.stringify(live(peer)) === JSON.stringify([A]), JSON.stringify(live(peer)))

    // 漏传 scope 重试：按原目标层认出来 → 不按会话层标全局甲
    const r1 = await remember({ text: B, fact_key: 键, supersedes: oldId })
    验('漏传 scope 重试被拦', r1.ok === false, JSON.stringify(r1))
    验('漏传 scope 重试提示原目标层与 scope', /原先是记到全局层/.test(r1.message || '') && /scope/.test(r1.message || ''), r1.message)
    验('漏传 scope 重试：别的会话仍有甲', JSON.stringify(live(peer)) === JSON.stringify([A]), JSON.stringify(live(peer)))
    验('漏传 scope 重试：甲没被标旧', Boolean(mod.loadStore(sid).memories.find((m) => m.text === A && !m.已被取代)))
    // 带原 scope 重试：也拦住（新条实际在会话层）
    const r2 = await remember({ text: B, fact_key: 键, supersedes: oldId, scope: 'global' })
    验('带原 scope 重试也被拦', r2.ok === false, JSON.stringify(r2))
    验('带原 scope 重试：甲仍没被标', Boolean(mod.loadStore(sid).memories.find((m) => m.text === A && !m.已被取代)))
  }

  // ── ② 双范围：同文只在会话层，要求记到全局 → 不顶替、不扩大可见范围 ──
  {
    重置()
    await put(A, { scope: 'global' })
    const oldId = mod.loadStore(sid).memories.find((m) => m.text === A).id
    await put(B, { scope: 'session', supersedes: oldId })
    验('前置：乙只在会话层、别的会话没有现行', JSON.stringify(live(sid)) === JSON.stringify([B]) && JSON.stringify(live(peer)) === '[]', live(peer).join('|'))
    const 乙前 = mod.loadStore(sid).memories.find((m) => m.text === B)
    const 前强化 = Number(乙前 && 乙前.reinforceCount) || 0
    const r = await remember({ text: B, fact_key: 键, scope: 'global' })
    验('双范围：明确要全局却被拦（ok:false）', r.ok === false, JSON.stringify(r))
    验('双范围：提示同文已在会话层、不扩大可见范围', /已经在会话层里了/.test(r.message || '') && /不自动扩大可见范围/.test(r.message || '') && /另记一条/.test(r.message || ''), r.message)
    const 乙后 = mod.loadStore(sid).memories.find((m) => m.text === B)
    验('双范围：本地乙没被强化也没被挪层', (Number(乙后 && 乙后.reinforceCount) || 0) === 前强化 && !乙后?.原目标层, JSON.stringify({ 前: 前强化, 后: 乙后 && 乙后.reinforceCount }))
    验('双范围：别的会话仍没有乙', JSON.stringify(live(peer)) === '[]', JSON.stringify(live(peer)))
    验('双范围：没有多写一条全局乙', mod.loadStore(peer).memories.filter((m) => m.text === B).length === 0, live(peer).join('|'))
  }

  // ── ③ 回归：同层同文再记一次照旧强化 ──
  {
    重置()
    await put(A, { scope: 'session' })
    const before = mod.loadStore(sid).memories.find((m) => m.text === A)
    const r = await remember({ text: A, fact_key: 键 })
    验('同层同文再记：照旧强化（ok:true，不新增）', r.ok === true && /更牢/.test(r.message || ''), r.message)
    const after = mod.loadStore(sid).memories.find((m) => m.text === A)
    验('同层同文再记：强化次数 +1', (Number(after && after.reinforceCount) || 0) === (Number(before && before.reinforceCount) || 0) + 1)
  }
} catch (e) {
  验('测试过程没抛错', false, String((e && e.stack) || e))
}
try { fs.rmSync(root, { recursive: true, force: true }) } catch { /* ignore */ }
console.log(`结果: ${pass} 通过, ${fail} 失败`)
process.exit(fail ? 1 : 0)
