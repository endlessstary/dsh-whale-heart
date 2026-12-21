// 测试：GPT 短期态度再复核 #1 —— 想起结果按「本轮快照」绑定（会话 / 卡 / 绑定版本 / 回合键）
//   正常命中 → 判定看得到；单字不检索 → 空；关了记忆的会话 → 空；旧判定晚到仍用自己那一轮抓下的快照
import './_isolated.mjs'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const 根 = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dsh = process.env.DSH_HOME
const emo = path.join(dsh, 'emotion-memory')
fs.mkdirSync(emo, { recursive: true })
fs.mkdirSync(path.join(dsh, 'fish-memory'), { recursive: true })
fs.mkdirSync(path.join(dsh, 'worlds', 'default'), { recursive: true })
fs.writeFileSync(path.join(dsh, 'worlds', 'default', 'life.json'), JSON.stringify({ homeSessionId: 's1' }))
fs.writeFileSync(path.join(emo, 'config.json'), JSON.stringify({
  注入: true, 记忆注入: true, 关系账: true, 关系进注入: false, 首次引导: false, 短期计划: false, 目标栈: false,
  底色注入: false, 景物注入: false, 向量检索: false, 自动扩词: false, 绑定模式: '全部', 快评跳过: false,
  联想: false, 时间联想: false, 底色: false, 余震: false, 伤口: false, 一次想起几条: 1, 重复间隔分钟: 0, 记忆门槛: 0,
  不记记忆会话: ['y'],
}))
fs.writeFileSync(path.join(dsh, 'fish-memory-config.json'), JSON.stringify({ 模式: 'session', policy: { dailyQuota: 50, autoExpand: false } }))

const 真now = Date.now
const 睡 = (ms) => new Promise((r) => setTimeout(r, ms))
const 后端 = await import(new URL('../lib/记忆后端.js', import.meta.url).href)
const 插件 = await import(new URL('../lib/index.js', import.meta.url).href)

let pass = 0, fail = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) pass++; else { fail++; console.log('✗ ' + 名 + '  ' + 详情) } }

const 抓提示 = []
const llm = {
  async *stream(参) {
    const 系统 = String((参 && 参.system) || '')
    const 用户 = ((参 && 参.messages) || []).map((m) => ((m.content || []).map((c) => (c && c.text) || '').join(''))).join('\n')
    抓提示.push({ 系统, 用户 })
    if (系统.includes('内在评估器')) {
      yield { type: 'text-delta', text: JSON.stringify({ desirability: 0, arousal: 0, control: 0, unexpected: 0, target: '', 关系权力: 0, 可信: 0, 情绪: '', 听闻: [], 短期: [], reason: '测试', confidence: 30 }) }
    } else {
      yield { type: 'text-delta', text: '{"对象":null}' }
    }
  },
}
function 造会话(id) {
  const 态 = { 事件们: [], 订阅: {}, 注入: null }
  const a = {
    status: 'idle',
    态,
    session: { id: 'session-' + id, snapshotEvents: () => 态.事件们, requestHeader: () => null },
    options: { provider: 'offline', model: 'stub' },
    ctx: {
      on(名, fn) { (态.订阅[名] = 态.订阅[名] || []).push(fn); return () => {} },
      systemPrompt: {
        context(o) { if (o && o.name === 'emotion-memory-mood') 态.注入 = o.text },
        section() { return () => {} },
      },
      tools: { register() { return () => {} } },
    },
  }
  return a
}
const aX = 造会话('x')
const aY = 造会话('y')
const agents = [aX, aY]
const ctx = {
  get: (k) => (k === 'connection' ? { requestRejection: () => null } : null),
  webServer: { register() { return () => {} } },
  tools: { register() { return () => {} } },
  agents: { list: () => agents, get: (id) => agents.find((a) => a.session.id === id) || null },
  sessions: { get: (id) => { const a = agents.find((x) => x.session.id === id); return a ? a.session : null } },
  sessionTitle: { get: () => null },
  effect: (cb, title) => { if (!title || title.includes('挂载注入')) cb() },
  on() {}, interval() {}, llm,
}
插件.apply(ctx)
await 睡(100)

function 设轮(态, turn, 话) {
  态.事件们.push({ type: 'turn/start', data: { turn } })
  态.事件们.push({ type: 'user/message', seq: 'u' + turn, at: Date.now() + turn, payload: { source: { kind: 'plugin', plugin: 'test' }, content: [{ type: 'text', text: 话 }] } })
}
const 判提示们 = () => 抓提示.filter((x) => x.系统.includes('内在评估器'))
async function 跑轮(a, turn, 话, { 先不触发 = false } = {}) {
  设轮(a.态, turn, 话)
  const 文 = a.态.注入 ? a.态.注入() : ''
  if (先不触发) return { 文, 触发: () => { for (const fn of (a.态.订阅['agent/turn-stopping'] || [])) fn({ turn }) } }
  const 前 = 判提示们().length
  for (const fn of (a.态.订阅['agent/turn-stopping'] || [])) fn({ turn })
  for (let i = 0; i < 150 && 判提示们().length === 前; i += 1) await 睡(20)
  await 睡(60)
  return { 文, 新提示: 判提示们().slice(前) }
}

try {
  // 准备一条能被「海边收集」勾住的记忆
  后端.写入一条记忆('x', { text: '海边收集贝壳的那段日子，记在一个小本子里', importance: 0.9 })
  await 睡(30)

  // ① 正常命中：注入带出记忆，判定输入带「这一轮想起了」+ 记忆编号
  const r1 = await 跑轮(aX, 1, '海边收集')
  const p1 = r1.新提示.map((x) => x.用户).join('\n')
  验('正常命中：判定输入带上这一轮想起了（含记忆正文）', p1.includes('这一轮想起了') && p1.includes('海边收集贝壳'), p1.slice(0, 400))
  验('正常命中：注入文本也带出回忆', String(r1.文 || '').includes('海边收集贝壳'), String(r1.文 || '').slice(0, 200))

  // ② 下一轮只有一个字：本轮不检索 → 想起为空，不能带上一轮的
  const r2 = await 跑轮(aX, 2, '嗯')
  const p2 = r2.新提示.map((x) => x.用户).join('\n')
  验('单字：这一轮不检索 → 判定输入不再带上一轮想起', r2.新提示.length >= 1 && !p2.includes('这一轮想起了'), p2.slice(0, 400))

  // ③ 关了记忆的会话：即使说同样的话也不检索、判定不带想起
  const r3 = await 跑轮(aY, 3, '海边收集')
  const p3 = r3.新提示.map((x) => x.用户).join('\n')
  验('关了记忆的会话：判定输入不带想起', r3.新提示.length >= 1 && !p3.includes('这一轮想起了'), JSON.stringify({ 提示数: r3.新提示.length, p: p3.slice(0, 200) }))

  // ④ 旧判定晚到：turn 5 先入队（抓下命中快照），紧接着 turn 6 注入覆盖缓存；turn 5 的判定仍看到自己那轮的想起
  {
    const 前 = 判提示们().length
    const b5 = await 跑轮(aX, 5, '海边收集', { 先不触发: true })
    b5.触发() // 入队，抓下 turn 5 的想起快照
    // 立刻跑 turn 6（单字，空快照覆盖最近想起），不触发它的轮尾
    await 跑轮(aX, 6, '嗯', { 先不触发: true })
    for (let i = 0; i < 150 && 判提示们().length === 前; i += 1) await 睡(20)
    await 睡(60)
    const p5 = 判提示们().slice(前).map((x) => x.用户).join('\n')
    验('旧判定晚到：turn 5 的判定仍用自己那一轮抓下的想起快照', p5.includes('这一轮想起了') && p5.includes('海边收集贝壳'), p5.slice(0, 300))
  }

  // ⑤ 取想起快照 的身份校验（源码函数 + 模拟表）：回合键 / 卡 id / 版本任一不同都拒；双方都无归属时放行
  {
    const 源 = fs.readFileSync(path.join(根, 'lib/index.js'), 'utf8')
    const 起 = 源.indexOf('function 取想起快照(')
    const 止 = 源.indexOf('// 给每个 agent 挂注入', 起)
    const 段 = 源.slice(起, 止)
    const 跑 = (表, 参) => Function('最近想起', '"use strict";' + 段 + '; return 取想起快照')(表)(...参)
    const 快 = { 回合键: 't:7', 归属: { 卡id: 'C1', 版本: 3 }, 命中: true }
    const 表 = new Map([['k', 快]])
    验('取想起快照：同轮同卡同版本 → 取到', 跑(表, ['k', { 号键: 't:7', 归属: { 卡id: 'C1', 版本: 3 } }]) === 快)
    验('取想起快照：回合键不同 → null', 跑(表, ['k', { 号键: 't:8', 归属: { 卡id: 'C1', 版本: 3 } }]) === null)
    验('取想起快照：换了卡（A→B / A→B→A 版本不同）→ null', 跑(表, ['k', { 号键: 't:7', 归属: { 卡id: 'C2', 版本: 3 } }]) === null && 跑(表, ['k', { 号键: 't:7', 归属: { 卡id: 'C1', 版本: 4 } }]) === null)
    验('取想起快照：卡 id 相同但换过卡（版本变了）→ null', 跑(new Map([['k', { 回合键: 't:7', 归属: { 卡id: 'C1', 版本: 1 }, 命中: true }]]), ['k', { 号键: 't:7', 归属: { 卡id: 'C1', 版本: 2 } }]) === null)
    const 无卡 = new Map([['k', { 回合键: 't:7', 归属: null, 命中: false, 候选: [] }]])
    验('取想起快照：双方都无归属 → 只按回合键匹配', 跑(无卡, ['k', { 号键: 't:7', 归属: null }]) !== null && 跑(无卡, ['k', { 号键: 't:8', 归属: null }]) === null)
    验('取想起快照：没给归属而快照有归属 → null（宁可不带）', 跑(表, ['k', { 号键: 't:7', 归属: null }]) === null)
  }
} catch (e) {
  fail++
  console.log('✗ 测试抛错：' + ((e && e.stack) || e))
} finally {
  Date.now = 真now
}

console.log(fail ? ('✗ ' + fail + ' 项没过 / 通过 ' + pass) : ('全过 ' + pass + ' 项'))
process.exit(fail ? 1 : 0)
