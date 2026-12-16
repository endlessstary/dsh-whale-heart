// 测试：跨层纠正与双当前值（2026-12-15，阶段二 #10）
//   · 本会话例外：新条会话层 + 旧条全局/区域层 + 原因=例外 → 旧条不作废，本会话按新条、别处照旧旧条；
//   · 双当前值：会话私下纠正过全局、全局后来又被改了 → 同一事实键两条现行，不替谁做主，提示先确认；
//   · 取代说明：被谁 在别处看不到、但这边同键有现行时，把这边现在记的带出来。
import fs from 'node:fs'
import os from 'node:os'
import { syncBuiltinESMExports } from 'node:module'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const originalAppData = process.env.APPDATA || ''
const home = fs.mkdtempSync(join(os.tmpdir(), 'whale-cross-'))
const root = join(home, '.dsh'), dir = join(root, 'emotion-memory')
Object.assign(process.env, { APPDATA: home, LOCALAPPDATA: home, DSH_HOME: root, DSH_PROFILE_DIR: home, DSH_HOST_MODULES: home })
os.homedir = () => home
syncBuiltinESMExports()
globalThis.fetch = () => { throw Error('offline') }
fs.mkdirSync(dir, { recursive: true })
const conf = { 关系账: true, 关系进注入: true, 首次引导: false, 短期计划: false, 记忆注入: true, 向量检索: false, 自动扩词: false, 绑定模式: '全部' }
fs.writeFileSync(join(dir, 'config.json'), JSON.stringify(conf))
fs.writeFileSync(join(root, 'fish-memory-config.json'), JSON.stringify({ sessions: { 'session-a': true, 'session-b': true }, policy: { dailyQuota: 50, autoExpand: false } }))
const pr = fileURLToPath(new URL('../lib', import.meta.url))
const mem = await import(pathToFileURL(pr + '/memory.js').href)
const { 键现状, 键提示, 成句, 取代说明, 归一事实键 } = mem
const { 拼出来 } = await import(pathToFileURL(pr + '/回忆.js').href)

let pass = 0, fail = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) pass++; else { fail++; console.log('✗ ' + 名 + '  ' + 详情) } }

// ── ① 单元：键现状 / 键提示 / 成句 / 拼出来 ──
{
  const 键 = '小白.基地'
  const 甲 = { id: '甲', text: '基地在红色峡谷', 事实键: 键 }
  const 乙 = { id: '乙', text: '基地在蓝色海湾', 事实键: 键 }
  const 丙 = { id: '丙', text: '基地在黄色森林', 事实键: 键 }
  const 例外乙 = { ...乙, 本会话例外: { 对: '甲' } }
  {
    const 态 = 键现状([甲, 乙]).get(归一事实键(键))
    验('双当前值：两条都活着 → 冲突', Boolean(态 && 态.冲突 === true && 态.全部.length === 2 && !态.现行), JSON.stringify(态 && { 冲突: 态.冲突, 现行: 态.现行 && 态.现行.id }))
    let 句 = 成句({ 条: 乙 }, { 库: [甲, 乙] })
    验('双当前值：成句带「没被取代的说法」提示', 句.includes('还有没被取代的说法') && 句.includes('红色峡谷') && 句.includes('先别当成确定'), 句)
    验('双当前值：拼出来也提示', 拼出来([{ m: 乙, 分: 0.8 }], { 库: [甲, 乙] }).includes('先别当成确定'))
  }
  {
    const 态 = 键现状([甲, 例外乙]).get(归一事实键(键))
    验('本会话例外：现行=甲、例外=乙、不冲突', Boolean(态 && !态.冲突 && 态.现行 && 态.现行.id === '甲' && 态.例外 && 态.例外.id === '乙'), JSON.stringify(态 && { 冲突: 态.冲突 }))
    const 句乙 = 成句({ 条: 例外乙 }, { 库: [甲, 例外乙] })
    验('本会话例外：新条被想起说「这是本会话的例外；别处仍按…」', 句乙.includes('这是本会话的例外') && 句乙.includes('基地在红色峡谷'), 句乙)
    const 句甲 = 成句({ 条: 甲 }, { 库: [甲, 例外乙] })
    验('本会话例外：旧条被想起说「本会话另有例外」', 句甲.includes('本会话另有例外') && 句甲.includes('基地在蓝色海湾'), 句甲)
    验('本会话例外：别的会话（库里没有乙）什么都不说', 键提示(甲, [甲]) === '', 键提示(甲, [甲]))
    验('本会话例外：拼出来也带一句', 拼出来([{ m: 例外乙 }], { 库: [甲, 例外乙] }).includes('这是本会话的例外'))
  }
  {
    // 例外对着的旧条已经不在现行里了（全局又改了）→ 不替谁做主
    const 句乙 = 成句({ 条: 例外乙 }, { 库: [例外乙, 丙] })
    验('残例外：说清原本是本会话的例外、对着的那条不在现行里', 句乙.includes('原本是本会话的例外') && 句乙.includes('黄色森林') && 句乙.includes('先别当成确定'), 句乙)
    const 句丙 = 成句({ 条: 丙 }, { 库: [例外乙, 丙] })
    验('残例外：全局那条被想起也提示还有另一条', 句丙.includes('还有没被取代的说法') && 句丙.includes('蓝色海湾'), 句丙)
  }
  {
    // 已被取代的旧条：被谁 看不到、但这边同键有现行
    const 旧甲 = { id: '旧甲', text: '基地在红色峡谷', 事实键: 键, 已被取代: { 被谁: '看不見的乙', 为什么: 'x', 原因: '变更' } }
    const 缺 = 取代说明(旧甲, [丙])
    验('取代说明：这边看不到 + 同一件事现在记的是（丙）', 缺.includes('这边看不到') && 缺.includes('同一件事现在记的是：基地在黄色森林'), 缺)
    const 旧甲2 = { id: '旧甲2', text: '基地在红色峡谷', 事实键: 键, 已被取代: { 被谁: '看不見的乙', 为什么: 'x', 原因: '变更' } }
    const 缺2 = 取代说明(旧甲2, [乙, 丙])
    验('取代说明：这边同键有两条现行 → 说明现在有多个版本待核实', 缺2.includes('取代它的那条这边看不到') && 缺2.includes('现在有多个版本待核实'), 缺2)
    const 句旧 = 成句({ 条: 旧甲 }, { 库: [丙] })
    验('旧条被想起时带出这边现行的', 句旧.includes('旧说法') && 句旧.includes('现在记的是：基地在黄色森林'), 句旧)
  }
  {
    const 旧条 = { id: 'o', text: '旧', 事实键: 键, 已被取代: { 被谁: 'x', 为什么: 'x' } }
    验('已被取代的旧条 + 现行两条打架：提示「现在有 2 条没被取代的说法」', 键提示(旧条, [乙, 丙]).includes('现在有 2 条没被取代的说法'))
  }
}

// ── ② 端到端：真插件（桩会话 / 离线）──
{
  const base = pathToFileURL(pr).href + '/'
  const sessionPath = process.env.WHALE_SESSION_MODULE || join(originalAppData, 'npm', 'node_modules', '@deepseek-ai', 'dsh', 'node_modules', '@deepseek-ai', 'dsh-session', 'lib', 'index.js')
  const { Session } = await import(pathToFileURL(sessionPath))
  const plugin = await import(base + 'index.js')
  const b = await import(base + '记忆后端.js')
  const rel = await import(base + '关系存储.js')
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
    return r
  }
  rel.写关系书('a', { 关系: { 小白: { 亲: 0.6, 敌: 0.1, 信: 0.6, 次: 4, 账号: ['qq:111'], 看法: '测试' } } })
  rel.写关系书('b', { 关系: { 小白: { 亲: 0.6, 敌: 0.1, 信: 0.6, 次: 4, 账号: ['qq:111'], 看法: '测试' } } })

  try {
    // ── 双当前值：A 私下纠正旧全局，B 又改全局 ──
    const 旧1 = '小白的探险队把基地设在红色峡谷，约好每周都在那里碰面'
    const 私1 = '小白的探险队实际把基地设在蓝色海湾，只有这个会话知道'
    const 新1 = '小白的探险队最终搬到黄色森林，以后都在黄色森林碰面'
    const 键1 = '小白.基地'
    await remember(A, 旧1, { scope: 'global', importance: 1, fact_key: 键1 })
    const 甲id = b.loadStore('session-a').memories.find((m) => m.text === 旧1).id
    await remember(A, 私1, { scope: 'session', importance: 1, fact_key: 键1, supersedes: 甲id, supersede_reason: '变更' })
    await remember(B, 新1, { scope: 'global', importance: 1, fact_key: 键1 })

    {
      const 现A = b.loadStore('session-a').memories.filter((m) => !m.已被取代 && m.事实键 === 键1).map((m) => m.text)
      const 现B = b.loadStore('session-b').memories.filter((m) => !m.已被取代 && m.事实键 === 键1).map((m) => m.text)
      验('A 可见两条现行（私有乙 + 全局丙）', 现A.includes(私1) && 现A.includes(新1), JSON.stringify(现A))
      验('B 可见只有一条现行（全局丙）', 现B.length === 1 && 现B[0] === 新1, JSON.stringify(现B))
    }
    const 忆A = await registered.aemo_recall.execute({ 关键词: '小白的探险队', 上限: 10 })
    验('A 的 emo_recall：两条都没被取代 → 提示先确认', 忆A.includes('没被取代的说法') && 忆A.includes('先别当成确定') && 忆A.includes('蓝色海湾') && 忆A.includes('黄色森林'), 忆A.slice(0, 600))
    const 忆B = await registered.bemo_recall.execute({ 关键词: '小白的探险队', 上限: 10 })
    验('B 的 emo_recall：旧条这边看不到 + 现在记的是丙', 忆B.includes('红色峡谷') && 忆B.includes('这边看不到') && 忆B.includes('同一件事现在记的是：小白的探险队最终搬到黄色森林'), 忆B.slice(0, 800))
    验('B 的 emo_recall：不出现「先别当成确定」', !忆B.includes('先别当成确定'), 忆B.slice(0, 800))

    ask(A, '小白的探险队把基地设在哪里')
    const 注A = A.inject() || ''
    验('A 的注入：并列两条未核实版本并请确认', 注A.includes('先别当成确定') && 注A.includes('蓝色海湾') && 注A.includes('黄色森林'), 注A)
    ask(B, '小白的探险队把基地设在哪里')
    const 注B = B.inject() || ''
    验('B 的注入：只有丙、不说先确认', 注B.includes('黄色森林') && !注B.includes('先别当成确定') && !注B.includes('蓝色海湾'), 注B)

    // ── 本会话例外：A 写会话例外，旧全局照旧有效 ──
    const 甲2 = '小白住在东边的小镇'
    const 乙2 = '小白这两周在鲸鱼湾借住'
    const 键2 = '小白.住处'
    await remember(A, 甲2, { scope: 'global', importance: 0.8, fact_key: 键2 })
    const 甲2id = b.loadStore('session-a').memories.find((m) => m.text === 甲2).id
    const 例回 = await remember(A, 乙2, { scope: 'session', importance: 0.8, fact_key: 键2, supersedes: 甲2id, supersede_reason: '例外' })
    验('remember 回话说明本会话例外', 例回.message.includes('只在本会话里例外'), 例回.message)
    {
      const 存A = b.loadStore('session-a').memories
      const 甲A = 存A.find((m) => m.text === 甲2)
      const 乙A = 存A.find((m) => m.text === 乙2)
      验('例外：旧全局条没被标「已被取代」', Boolean(甲A && !甲A.已被取代), JSON.stringify(甲A && 甲A.已被取代))
      验('例外：新条带 本会话例外 指针指向旧条', Boolean(乙A && 乙A.本会话例外 && String(乙A.本会话例外.对) === String(甲2id)), JSON.stringify(乙A && 乙A.本会话例外))
      const 存B = b.loadStore('session-b').memories
      验('例外：B 看不到乙，甲照旧有效', Boolean(存B.find((m) => m.text === 甲2 && !m.已被取代)) && !存B.some((m) => m.text === 乙2))
    }
    const 忆A2 = await registered.aemo_recall.execute({ 关键词: '小白住', 上限: 10 })
    验('A 的 emo_recall：例外新条标「这是本会话的例外；别处仍按…」', 忆A2.includes('这是本会话的例外') && 忆A2.includes(甲2), 忆A2.slice(0, 800))
    验('A 的 emo_recall：旧条标「本会话另有例外」', 忆A2.includes('本会话另有例外') && 忆A2.includes(乙2), 忆A2.slice(0, 800))
    const 忆B2 = await registered.bemo_recall.execute({ 关键词: '小白住', 上限: 10 })
    验('B 的 emo_recall：甲是正常现行，没有例外提示', 忆B2.includes(甲2) && !忆B2.includes('本会话的例外') && !忆B2.includes('本会话另有例外') && !忆B2.includes(乙2), 忆B2.slice(0, 600))
    ask(B, '小白住在哪里呀')
    const 注B2 = B.inject() || ''
    验('B 的注入：甲正常在、不出现例外提示', 注B2.includes(甲2) && !注B2.includes('本会话例外') && !注B2.includes('本会话另有例外') && !注B2.includes('鲸鱼湾'), 注B2)
    ask(A, '小白住在哪里呀')
    const 注A2 = A.inject() || ''
    验('A 的注入：本会话例外 + 别处仍是甲', (注A2.includes('本会话例外') || 注A2.includes('本会话的例外') || 注A2.includes('本会话另有例外')) && 注A2.includes(甲2) && 注A2.includes(乙2), 注A2)
  } catch (e) {
    验('测试过程没抛错', false, String((e && e.stack) || e))
  }
  try { fs.rmSync(home, { recursive: true, force: true }) } catch { /* ignore */ }
}
console.log(`结果: ${pass} 通过, ${fail} 失败`)
process.exit(fail ? 1 : 0)
