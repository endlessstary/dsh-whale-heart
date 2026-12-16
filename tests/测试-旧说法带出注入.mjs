// 测试：注入自动路里旧说法带出新的那条，且不跨会话泄露私下的新条（2026-12-15，阶段二 #09）
//   跑真实插件（桩会话 / 离线），看注入文本。
import fs from 'node:fs'
import os from 'node:os'
import { syncBuiltinESMExports } from 'node:module'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const originalAppData = process.env.APPDATA || ''
const home = fs.mkdtempSync(join(os.tmpdir(), 'whale-oldpair-'))
const root = join(home, '.dsh'), dir = join(root, 'emotion-memory')
Object.assign(process.env, { APPDATA: home, LOCALAPPDATA: home, DSH_HOME: root, DSH_PROFILE_DIR: home, DSH_HOST_MODULES: home })
os.homedir = () => home
syncBuiltinESMExports()
globalThis.fetch = () => { throw Error('offline') }
fs.mkdirSync(dir, { recursive: true })
const conf = { 关系账: true, 关系进注入: true, 首次引导: false, 短期计划: false, 记忆注入: true, 向量检索: false, 自动扩词: false, 绑定模式: '全部' }
fs.writeFileSync(join(dir, 'config.json'), JSON.stringify(conf))
fs.writeFileSync(join(root, 'fish-memory-config.json'), JSON.stringify({ sessions: { 'session-a': true, 'session-b': true }, policy: { dailyQuota: 50, autoExpand: false } }))
const base = new URL('../lib/', import.meta.url).href
const sessionPath = process.env.WHALE_SESSION_MODULE || join(originalAppData, 'npm', 'node_modules', '@deepseek-ai', 'dsh', 'node_modules', '@deepseek-ai', 'dsh-session', 'lib', 'index.js')
const { Session } = await import(pathToFileURL(sessionPath))
const plugin = await import(base + 'index.js')
const b = await import(base + '记忆后端.js')
const rel = await import(base + '关系存储.js')

let pass = 0, fail = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) pass++; else { fail++; console.log('✗ ' + 名 + '  ' + 详情) } }

const agents = [], routes = {}, registered = {}
const ctx = { get: (k) => (k === 'connection' ? { requestRejection: () => null } : null), webServer: { register: (x) => { routes[x.path] = x.handler } }, tools: { register(x) { registered[x.name] = x; return () => {} } }, agents: { list: () => agents, get: (id) => agents.find((a) => a.session.id === id) }, effect: (cb, title) => { if (!title || !title.includes('挂载注入')) cb() }, on: () => {}, interval: () => {}, llm: { async *stream() { throw Error('not allowed') } } }
function create(id) {
  const session = Session.create('session-' + id)
  const a = { session, options: { provider: 'offline', model: 'stub' }, ctx: { on: () => {}, systemPrompt: { context: (o) => { if (o.name === 'emotion-memory-mood') a.inject = o.text }, section() {} }, tools: { register(x) { registered[id + x.name] = x; return () => {} } } } }
  agents.push(a)
  return a
}
let n = 0
const ask = (a, text) => a.session.append('user/message', { id: 'u-' + (++n), role: 'user', source: { kind: 'plugin', plugin: 'test', identity: { conversationType: 'group', speakerName: '路人', channel: 'qq', speakerId: '222' } }, content: [{ type: 'text', text }] }, { surfaceOp: 'append' })
const A = create('a'), B = create('b')
plugin.apply(ctx)

const remember = async (a, text, args = {}) => {
  const r = await registered.remember.execute({ text, ...args }, { agent: a })
  if (!r || !r.ok) throw Error('remember 失败：' + JSON.stringify(r))
  await new Promise((r) => setTimeout(r, 5))
}

try {
  // 两个会话都能勾住「小白」这个人（忽然想起的人物钩）
  rel.写关系书('a', { 关系: { 小白: { 亲: 0.6, 敌: 0.1, 信: 0.6, 次: 4, 账号: ['qq:111'], 看法: '测试' } } })
  rel.写关系书('b', { 关系: { 小白: { 亲: 0.6, 敌: 0.1, 信: 0.6, 次: 4, 账号: ['qq:111'], 看法: '测试' } } }, { 默认: 'a' })

  // ── ① 变更：A 私下纠正全局旧条 ──
  const 旧1 = '小白的探险队把基地设在红色峡谷，约好每周都在那里碰面'
  const 新1 = '小白的探险队实际把基地设在蓝色海湾，只有这个会话知道'
  await remember(A, 旧1, { scope: 'global', importance: 0.8, fact_key: '小白.基地' })
  const 旧id = b.loadStore('session-a').memories.find((m) => m.text === 旧1).id
  await remember(A, 新1, { scope: 'session', importance: 0.8, fact_key: '小白.基地', supersedes: 旧id, supersede_reason: '变更' })

  {
    const 存 = b.loadStore('session-b').memories
    const 旧B = 存.find((m) => m.text === 旧1)
    验('前置：B 里只有标旧的甲、没有私下的乙', Boolean(旧B && 旧B['已被取代']) && !存.some((m) => m.text === 新1), 存.map((m) => m.text).join(' | '))
  }
  // B 先问：看到甲标旧 + 这边看不到，不泄露私下的乙
  ask(B, '小白今天心情不错呀')
  const sB = B.inject() || ''
  验('B：看到旧条标旧（不屏蔽）', sB.includes('红色峡谷') && sB.includes('旧说法'), sB)
  验('B：说清取代它的那条这边看不到', sB.includes('这边看不到'), sB)
  验('B：不泄露私下的新条正文', !sB.includes('蓝色海湾'), sB)
  验('B：不泄露新条编号', !sB.includes(String(b.loadStore('session-a').memories.find((m) => m.text === 新1).id)), sB)

  // A 自己问：旧说法被想起 → 现在那条一起带出 + 说清是「后来变了」
  // 先把旧条的上次想起清掉、新条标成刚想起过 —— 让这一轮「忽然想起」只会挑到旧条
  {
    const d = b.loadStore('session-a')
    const 旧m = d.memories.find((x) => x.text === 旧1)
    旧m.lastHit = 0
    const 新m = d.memories.find((x) => x.text === 新1)
    新m.lastHit = Date.now()
    b.saveStore('session-a', d)
  }
  ask(A, '小白今天心情不错呀')
  const sA = A.inject() || ''
  验('A：旧条没被屏蔽（红色峡谷还在）', sA.includes('红色峡谷'), sA)
  验('A：旧条带出了新条（蓝色海湾）', sA.includes('蓝色海湾'), sA)
  验('A：写明了「以前是对的，后来变了」', sA.includes('以前是对的，后来变了'), sA)
  验('A：没有把旧条当现状（带旧说法标记）', sA.includes('旧说法'), sA)

  // ── ② 误记：另一件事，记错了 ──
  const 旧2 = '小白每天都要跑五公里'
  const 新2 = '小白其实不跑步，每天练游泳'
  await remember(A, 旧2, { scope: 'global', importance: 0.8, fact_key: '小白.训练' })
  const 旧2id = b.loadStore('session-a').memories.find((m) => m.text === 旧2).id
  await remember(A, 新2, { scope: 'session', importance: 0.8, fact_key: '小白.训练', supersedes: 旧2id, supersede_reason: '误记' })
  {
    const d = b.loadStore('session-a')
    const m = d.memories.find((x) => x.text === 新2)
    m.lastHit = Date.now()
    b.saveStore('session-a', d)
  }
  ask(A, '小白的训练计划怎么样呀')
  const sA2 = A.inject() || ''
  验('误记：旧条没被屏蔽（五公里还在）', sA2.includes('五公里'), sA2)
  验('误记：写明了「当时记错了」', sA2.includes('当时记错了'), sA2)
  验('误记：带出了现在那条（练游泳）', sA2.includes('练游泳'), sA2)
} catch (e) {
  验('测试过程没抛错', false, String((e && e.stack) || e))
} finally {
  try { fs.rmSync(home, { recursive: true, force: true }) } catch { /* ignore */ }
}
console.log(`结果: ${pass} 通过, ${fail} 失败`)
process.exit(fail ? 1 : 0)
