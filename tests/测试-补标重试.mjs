// 测试：补标重试（2026-12-15，阶段三 #11）
//   · 只给 fact_key 时，警告写的是实际待标旧条的 ID（不再只有键）
//   · 乙已保存但甲标旧失败 → 乙后来被删 / 被改：重试只核对、不新建（乙不会换个新 ID 复活）
//   · 正常重试（乙还在、甲还没标）：补标成功，不重复记
import fs from 'node:fs'
import os from 'node:os'
import { syncBuiltinESMExports } from 'node:module'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const root = fs.mkdtempSync(join(os.tmpdir(), 'whale-retry-'))
os.homedir = () => join(root, 'home')
syncBuiltinESMExports()
const dsh = join(os.homedir(), '.dsh')
Object.assign(process.env, { DSH_HOME: dsh, LOCALAPPDATA: root, DSH_PROFILE_DIR: root, APPDATA: join(root, 'appdata'), DSH_HOST_MODULES: join(root, 'modules') })
globalThis.fetch = () => { throw new Error('Network disabled for test') }
const dir = join(dsh, 'fish-memory')
fs.mkdirSync(dir, { recursive: true })
const sid = 'session-synth-a'
fs.writeFileSync(join(dsh, 'fish-memory-config.json'), JSON.stringify({ sessions: { [sid]: true, 'session-synth-b': true }, llmModel: { provider: 'stub', model: 'stub' }, policy: { dailyQuota: 50, autoExpand: false } }))
const routes = new Map(), tools = new Map()
const agents = new Map([[sid, { session: { id: sid }, ctx: { on() {}, systemPrompt: { section() { return () => {} } }, tools: { register() { return () => {} } } } }]])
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
async function route(name, body) {
  const handler = routes.get('/dsh-fish-memory/' + name)
  if (!handler) throw new Error('没有路由 ' + name)
  let result = {}
  const req = (async function* () { yield JSON.stringify({ session: sid, ...body }) })()
  req.headers = {}; req.method = 'POST'
  await handler(req, { writeHead(s) { result.status = s }, end(b) { result.body = JSON.parse(b) } })
  return result
}
const remember = (args) => tools.get('remember').execute(args, { agent: agents.get(sid) })
const shown = (r) => tools.get('remember').output.render({}, r)[0].text
const read = (name) => JSON.parse(fs.readFileSync(join(dir, name + '.json'), 'utf8'))
const state = () => mod.loadStore(sid).memories.map((m) => [m.id, m.text, m.已被取代?.被谁 || '当前'])
const live = () => mod.loadStore(sid).memories.filter((m) => m.事实键 === 键 && !m.已被取代).map((m) => m.text)
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

let pass = 0, fail = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) pass++; else { fail++; console.log('✗ ' + 名 + '  ' + 详情) } }
const 键 = '仪器.倍率'
const A = '实验仪器的倍率设为一倍', B = '实验仪器的倍率调至五倍', C = '实验仪器的倍率改用七倍'
const put = async (text, opts = {}) => { const r = await remember({ text, fact_key: 键, ...opts }); await wait(5); return r }

try {
  // ── ① retry-key：只给 fact_key，警告要写实际待标旧条 ID ──
  {
    for (const f of ['session-synth-a.json', '全局.json']) { try { fs.unlinkSync(join(dir, f)) } catch {} }
    const r0 = await put(A, { scope: 'global' })
    验('前置：甲记进全局', r0.ok && live().includes(A))
    const oldId = mod.loadStore(sid).memories.find((m) => m.text === A).id
    blockGlobal = true
    const r = await put(B)
    blockGlobal = false
    const s = shown(r)
    const newId = mod.loadStore(sid).memories.find((m) => m.text === B).id
    验('retry-key 警告里有新条编号', s.includes(newId), s)
    验('retry-key 警告里有实际旧条编号', s.includes(oldId), s)
    验('retry-key 警告给的是旧条编号不是只有键', s.includes('要标旧的：') && s.includes(oldId), s)
    await put(C)
    验('put(C) 后现行只剩丙', JSON.stringify(live()) === JSON.stringify([C]), JSON.stringify(live()))
    const replay = await remember({ text: B, fact_key: 键, supersedes: oldId })
    验('retry-key 重试被拦（乙不复活）', replay.ok === false, JSON.stringify(replay))
    验('retry-key 重试后现行仍是丙', JSON.stringify(live()) === JSON.stringify([C]), JSON.stringify(live()))
    验('retry-key 重试后没有多出乙的新记忆', !mod.loadStore(sid).memories.some((m) => m.text === B && !m.已被取代 && m.id !== newId), state().map((x) => x[1]).join('|'))
  }

  // ── ② retry-deleted：乙已保存、甲标旧失败；乙被删后重试只核对不新建 ──
  {
    for (const f of ['session-synth-a.json', '全局.json']) { try { fs.unlinkSync(join(dir, f)) } catch {} }
    await put(A, { scope: 'global' })
    const oldId = mod.loadStore(sid).memories.find((m) => m.text === A).id
    blockGlobal = true
    await put(B, { supersedes: oldId })
    blockGlobal = false
    const newId = mod.loadStore(sid).memories.find((m) => m.text === B).id
    const del = await route('delete', { id: newId, action: 'delete' })
    验('前置：乙删进已删', del.body.ok && read('session-synth-a').deleted.some((m) => m.id === newId))
    const before = state()
    const replay = await remember({ text: B, fact_key: 键, supersedes: oldId })
    验('retry-deleted 重试被拦（ok:false）', replay.ok === false, JSON.stringify(replay))
    验('retry-deleted 提示说清了在已删里', /已删|删掉了/.test(replay.message || ''), replay.message)
    验('retry-deleted 库没变（乙没复活）', JSON.stringify(state()) === JSON.stringify(before), JSON.stringify(state()))
    验('retry-deleted 已删里还是那条乙', read('session-synth-a').deleted.some((m) => m.id === newId && m.text === B), JSON.stringify(read('session-synth-a').deleted))
  }

  // ── ③ retry-edited：乙被改过 → 重试不能把它改回来或新建 ──
  {
    for (const f of ['session-synth-a.json', '全局.json']) { try { fs.unlinkSync(join(dir, f)) } catch {} }
    await put(A, { scope: 'global' })
    const oldId = mod.loadStore(sid).memories.find((m) => m.text === A).id
    blockGlobal = true
    await put(B, { supersedes: oldId })
    blockGlobal = false
    const newId = mod.loadStore(sid).memories.find((m) => m.text === B).id
    const f = read('session-synth-a')
    f.memories.find((m) => m.id === newId).text = C
    fs.writeFileSync(join(dir, 'session-synth-a.json'), JSON.stringify(f))
    const before = state()
    const replay = await remember({ text: B, fact_key: 键, supersedes: oldId })
    验('retry-edited 重试被拦（ok:false）', replay.ok === false, JSON.stringify(replay))
    验('retry-edited 库没变', JSON.stringify(state()) === JSON.stringify(before), JSON.stringify(state()))
  }

  // ── ④ 正常重试：乙还在、甲还没标 → 补标成功、不重复记 ──
  {
    for (const f of ['session-synth-a.json', '全局.json']) { try { fs.unlinkSync(join(dir, f)) } catch {} }
    await put(A, { scope: 'global' })
    const oldId = mod.loadStore(sid).memories.find((m) => m.text === A).id
    blockGlobal = true
    const r = await put(B, { supersedes: oldId })
    blockGlobal = false
    const s = shown(r)
    const newId = mod.loadStore(sid).memories.find((m) => m.text === B).id
    验('警告里有新条编号和旧条编号', s.includes(newId) && s.includes(oldId), s)
    const before = mod.loadStore(sid).memories.length
    const replay = await remember({ text: B, fact_key: 键, supersedes: oldId })
    验('正常重试：补标成功', replay.ok === true, JSON.stringify(replay))
    验('正常重试：没有重复记乙', mod.loadStore(sid).memories.length === before && mod.loadStore(sid).memories.filter((m) => m.text === B).length === 1, state().map((x) => x[1]).join('|'))
    const 甲 = mod.loadStore(sid).memories.find((m) => m.text === A)
    验('正常重试：甲被标成已被取代（被谁=乙）', Boolean(甲?.已被取代 && String(甲.已被取代.被谁) === String(newId)), JSON.stringify(甲 && 甲.已被取代))
  }
} catch (e) {
  验('测试过程没抛错', false, String((e && e.stack) || e))
}
try { fs.rmSync(root, { recursive: true, force: true }) } catch { /* ignore */ }
console.log(`结果: ${pass} 通过, ${fail} 失败`)
process.exit(fail ? 1 : 0)
