// 测试：约定关联复核（2026-12-20）
//   ① 未了不靠相似文字换绑：不同约定ID 各自保留（同前八字、甚至同文）；
//   ② 未了编号只认完整号 / 唯一前缀：撞号拒绝并列出候选，不改第一条；
//   ③ 关着睡眠的会话：完成未了 / 写带约定ID的记忆 都不带出每日计划；
//   ④ 重复记忆补约定ID：精确同文且唯一才补并读回；无效 / 冲突 / 已有别的编号 / 近似匹配都说清楚；
//   ⑤ 每日计划：同名事项显式换不同约定ID 要提示换绑（不静默覆盖）；改时间沿用原编号；
//   ⑥ 过期提醒：按约定ID找意愿只算没过期的目标夜（按卡时区），未了完的回执不再提旧安排。
import './_isolated.mjs'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const 根 = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dsh = process.env.DSH_HOME
const emo = path.join(dsh, 'emotion-memory')
const fish = path.join(dsh, 'fish-memory')
for (const d of [emo, fish, path.join(emo, '关系'), path.join(dsh, 'worlds', 'default')]) fs.mkdirSync(d, { recursive: true })

const T1 = 'a0000000-0000-4000-8000-000000000001'
fs.writeFileSync(path.join(emo, '人设卡.json'), JSON.stringify({
  卡: [{ id: 'A', 名: '甲' }],
  绑定: { s1: 'A', s2: 'A', ['codex:' + T1]: 'A' },
  绑定版本: 0, 会话版本: {},
}, null, 2), 'utf8')
fs.writeFileSync(path.join(emo, 'config.json'), JSON.stringify({
  注入: true, 自动变动播报: true, 节律时区: 'Asia/Shanghai', 不记睡眠会话: ['s2', 'codex:' + T1],
  首次引导: false, 关系账: true, 关系进注入: false, 底色注入: false, 短期计划: false, 目标栈: false,
  景物注入: false, 记忆注入: false, 向量检索: false, 自动扩词: false,
}, null, 2), 'utf8')
fs.writeFileSync(path.join(dsh, 'fish-memory-config.json'), JSON.stringify({ 模式: 'session', policy: { dailyQuota: 50, autoExpand: false } }), 'utf8')

const 真now = Date.now
let 假 = Date.parse('2026-12-19T18:00:00+08:00')
Date.now = () => 假
const 每日计划 = await import(new URL('../lib/每日计划.js', import.meta.url).href)
const 写入口 = await import(new URL('../lib/写入口.js', import.meta.url).href)
const 读记忆Mod = await import(new URL('../lib/memory.js', import.meta.url).href)

let pass = 0, fail = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) pass++; else { fail++; console.log('✗ ' + 名 + '  ' + 详情) } }
const 睡 = (ms) => new Promise((r) => setTimeout(r, ms))

const agentsList = []
function 造agent(id) {
  const tools = {}
  const 会 = { id: 'session-' + id, snapshotEvents: () => [] }
  const a = {
    session: 会, tools, turnStops: [], options: { provider: 'offline', model: 'stub' }, sections: {}, 注入: () => '',
    ctx: {
      on() { return () => {} },
      systemPrompt: { context() { return () => {} }, section() { return () => {} } },
      tools: { register(t) { tools[t.name] = t; return () => {} } },
    },
  }
  agentsList.push(a)
  return a
}
const s1 = 造agent('s1'), s2 = 造agent('s2')
const ctx = {
  get: (k) => (k === 'connection' ? { requestRejection: () => null } : null),
  webServer: { register() { return () => {} } },
  tools: { register() { return () => {} } },
  agents: { list: () => agentsList, get: (id) => agentsList.find((a) => a.session.id === id) || null },
  sessions: { get: (id) => { const a = agentsList.find((x) => x.session.id === id); return a ? a.session : null } },
  sessionTitle: { get: () => null },
  effect: (cb, title) => { if (!title || title.includes('挂载注入')) cb() },
  on() {}, interval() {},
  llm: { async *stream() { throw Error('offline') } },
}
const 插件 = await import(new URL('../lib/index.js', import.meta.url).href)
插件.apply(ctx)
await 睡(300)

const 读未了 = (哪) => {
  try {
    for (const f of fs.readdirSync(path.join(emo, '关系'))) {
      if (!new RegExp(哪).test(f)) continue
      const j = JSON.parse(fs.readFileSync(path.join(emo, '关系', f), 'utf8'))
      if (Array.isArray(j.未了)) return j.未了
    }
  } catch { /* ignore */ }
  return []
}
const 读记忆条 = () => { try { return (读记忆Mod.读记忆('codex:' + T1).条目 || []) } catch { return [] } }
const D = (s, args) => s.tools.emo_daily_plan.execute(args, { callId: 'c' + (++序) })
const T = (s, args) => s.tools.emo_todo.execute({ action: 'add', 欠方: '我', ...args })
let 序 = 0
const P = (名字, 值, 约定ID) => D(s1, { 动作: '提意愿', 字段: '最早入睡', 类型: '约定', 事项ID: 名字, 值, ...(约定ID ? { 约定ID } : {}) })

try {
  // ① 不同约定各自保留（前八字相同 / 同文也各自保留）
  await P('海滩', '21:30', 'yd-sea1')
  const a = await T(s1, { 事: '周六晚饭之后一起看海豚视频', 约定ID: 'yd-sea1' })
  const b = await T(s1, { 事: '周六晚饭之后一起讨论新故事', 约定ID: 'yd-book' })
  let 表 = 读未了('s1')
  验('未了：同前八字不同约定各自保留', a.ok && b.ok && 表.length === 2 && 表[0].约定ID === 'yd-sea1' && 表[1].约定ID === 'yd-book', JSON.stringify({ a, b, 表 }))
  const c = await T(s1, { 事: '周六晚饭之后一起看海豚视频', 约定ID: 'yd-other' })
  表 = 读未了('s1')
  验('未了：正文一样但约定ID不同也各自保留，不换绑第一条', c.ok && 表.length === 3 && 表[0].约定ID === 'yd-sea1' && 表[2].约定ID === 'yd-other', JSON.stringify({ msg: c.message, 表: 表.map((x) => [x.事, x.约定ID]) }))

  // ② 短号碰撞：关联 / 完 都拒绝并列出候选（完整 id），第一条不动
  await T(s1, { 事: '收拾旅行的相机', 约定ID: 'yd-lens' })
  表 = 读未了('s1')
  const 号 = String(表[1].id).slice(0, 8)
  const 撞色 = 表.filter((x) => String(x.id).startsWith(号))
  const 关联撞 = await D(s1, { 动作: '关联', 约定ID: 'yd-new1', 未了: 号 })
  验('未了短号撞号：关联拒绝、列候选、不改第一条', 撞色.length > 1 && 关联撞.ok === false && 关联撞.message.includes('对得上') && 关联撞.message.includes(String(表[0].id)) && 读未了('s1')[0].约定ID === 'yd-sea1', JSON.stringify({ 撞色: 撞色.map((x) => x.id), 关联撞 }))
  const 完撞 = await T(s1, { action: '完', id: 号 })
  验('未了短号撞号：完拒绝、不标第一条', 撞色.length > 1 && 完撞.ok === false && 读未了('s1').every((x) => x.状态 === '待'), JSON.stringify(完撞))
  const 废撞 = await T(s1, { action: '废', id: 号 })
  验('未了短号撞号：废拒绝、不标第一条', 撞色.length > 1 && 废撞.ok === false && 读未了('s1').every((x) => x.状态 === '待'), JSON.stringify(废撞))
  const 条前 = 读未了('s1').find((x) => x.事 === '收拾旅行的相机')
  const 完唯一 = await T(s1, { action: '完', id: 条前.id })
  验('未了完整编号能完，回执带完整编号，其他条不动', 完唯一.ok && 完唯一.message.includes('未了 #' + 条前.id) && 读未了('s1').filter((x) => x.状态 === '待').length === 3, 完唯一.message)

  // ③ 关着睡眠的会话：完成未了 / 写带约定ID的记忆 不带出每日计划
  const off = await D(s2, { 动作: '看' })
  const offTodo = await T(s2, { 事: '海滩散步', 约定ID: 'yd-sea1' })
  const s2条 = 读未了('s2').at(-1)
  const s2完 = await T(s2, { action: '完', id: s2条.id })
  验('关睡眠的会话：计划看不了，但完成未了照常、回执不带出计划时间', off.ok === false && offTodo.ok && s2完.ok && !s2完.message.includes('21:30') && !s2完.message.includes('每日计划'), JSON.stringify({ off, s2完 }))
  for (let i = 0; i < 60; i += 1) { if (fs.existsSync(写入口.写入口token文件(dsh))) break; await 睡(50) }
  await 睡(150)
  const 关门记忆 = await 写入口.发写请求({
    op: 'remember', harness: 'codex', threadId: T1, turnId: 't0', callId: 'rm-off',
    args: { text: '这次要去海边捡贝壳。', agreement_id: 'yd-sea1', scope: 'global' },
  }, { 配置目录: dsh, 对象: '记忆', 超时毫秒: 8000 })
  const 关门话 = (关门记忆.result && 关门记忆.result.message) || 关门记忆.error || ''
  验('关睡眠的会话：写带约定ID的记忆照常、回执不带出计划时间', 关门记忆.ok && 关门记忆.result && 关门记忆.result.ok && !关门话.includes('21:30') && !关门话.includes('每日计划'), 关门话)

  // ③b 改计划提醒：记忆只给条数和编号，不带原文（想看自己去 emo_recall 查）
  const 关门条 = 读记忆条().find((m) => m.text === '这次要去海边捡贝壳。')
  const 改看 = await P('海滩', '22:05')
  验('改计划提醒：记忆只给条数和编号、不带原文', 改看.ok && /记忆 1 条/.test(改看.message || '') && (改看.message || '').includes('#' + String(关门条 && 关门条.id)) && !(改看.message || '').includes('这次要去海边捡贝壳'), 改看.message)

  // ④ 重复记忆补约定ID / 无效 / 冲突 / 已有别的编号 / 近似匹配
  let 序记 = 0
  const mem = async (text, agreement_id, scope = 'global', tags = []) => {
    const r = await 写入口.发写请求({
      op: 'remember', harness: 'codex', threadId: T1, turnId: 't9', callId: 'rg' + (++序记),
      args: { text, scope, ...(agreement_id !== undefined ? { agreement_id } : {}), ...(tags.length ? { tags } : {}) },
    }, { 配置目录: dsh, 对象: '记忆', 超时毫秒: 8000 })
    return r
  }
  const look = (text) => 读记忆条().find((m) => m.text === text)
  const 文1 = '我会在星期天帮忙整理旧相册。'
  await mem(文1)
  const 补 = await mem(文1, 'yd-sea1')
  const 条1 = look(文1)
  验('重复记忆：同文补约定ID 会补上并读回', 补.ok && 补.result.ok && 条1 && (条1.tags || []).includes('约定ID:yd-sea1') && /约定ID/.test(补.result.message || ''), JSON.stringify({ 补, 条1 }))
  const 坏 = await mem('下次到书店时我想买一本星图集。', 'invalid')
  验('重复记忆：无效约定ID 明确拒绝并提示', 坏.ok && 坏.result && 坏.result.ok === false && /约定ID/.test(坏.result.message || '') && !look('下次到书店时我想买一本星图集。'), JSON.stringify(坏))
  const 文3 = '想在冬天的时候看木星。'
  const 冲突 = await mem(文3, 'yd-sea1', 'global', ['约定ID:yd-other'])
  const 条3 = look(文3)
  验('重复记忆：标签与显式约定ID 冲突时按显式记并说明', 冲突.ok && 条3 && (条3.tags || []).includes('约定ID:yd-sea1') && !(条3.tags || []).includes('约定ID:yd-other') && /yd-other|不一样/.test(冲突.result.message || ''), JSON.stringify({ 冲突, 条3 }))
  const 文4 = '答应了朋友周末一起把旧书搬到阁楼去。'
  await mem(文4, 'yd-old1')
  const 条4 = look(文4)
  const 换 = await mem(文4, 'yd-new2')
  验('重复记忆：已有别的约定ID 时冲突、不强化不补号、给出完整编号和原因', 换.ok && 换.result.ok === false && (look(文4).tags || []).includes('约定ID:yd-old1') && !(look(文4).tags || []).includes('约定ID:yd-new2') && !(look(文4).reinforceCount > 0) && (换.result.message || '').includes(String(条4.id)) && /约定ID对不上/.test(换.result.message || ''), JSON.stringify({ 换, 条4, 后: look(文4) }))
  const 文5 = '今天我们一起去海边捡了很多漂亮的贝壳和石头。'
  await mem(文5)
  const 条5 = look(文5)
  const 近 = await mem('今天我们一起去海边捡了很多漂亮的贝壳', 'yd-book')
  验('重复记忆：近似正文命中也只给编号、不自动补约定ID', 近.ok && 近.result.ok && !(look(文5).tags || []).includes('约定ID:yd-book') && (近.result.message || '').includes(String(条5.id)) && /没自动补/.test(近.result.message || ''), JSON.stringify({ 近, 条5 }))

  // ⑤ 每日计划：同名事项换不同约定ID 要提示换绑；改时间沿用原编号
  const 旧 = await P('散步', '23:00', 'yd-walk')
  const 换绑 = await P('散步', '20:30', 'yd-diff')
  const 步 = () => 每日计划.读每日计划('A').数据.计划['2026-12-19'].意愿.find((x) => x.事项ID === '散步')
  验('每日计划：同名事项换不同约定ID 拒绝并提示原编号', 旧.ok && 换绑.ok === false && (换绑.message || '').includes('yd-walk') && 步() && 步().约定ID === 'yd-walk' && 步().值 === '23:00', JSON.stringify({ 换绑, 步: 步() }))
  const 改时 = await P('散步', '20:45')
  验('每日计划：不带约定ID 改时间仍沿用原编号', 改时.ok && 步() && 步().约定ID === 'yd-walk' && 步().值 === '20:45', JSON.stringify({ 改时, 步: 步() }))

  // ⑥ 过期提醒：跨日不提示旧目标夜；未了完不带出旧安排
  const 假前 = 假
  假 = Date.parse('2026-12-21T18:00:00+08:00')
  const 过期 = 每日计划.按约定ID找意愿('A', 'yd-sea1')
  验('跨日后：按约定ID找意愿 不返回过期目标夜', 过期.ok && 过期.列表.length === 0, JSON.stringify(过期))
  const t过期 = await T(s1, { 事: '整理海岸照片', 约定ID: 'yd-sea1' })
  const 过条 = 读未了('s1').find((x) => x.事 === '整理海岸照片')
  const 过完 = await T(s1, { action: '完', id: 过条 ? 过条.id : '' })
  验('跨日后：完成未了 不再提示过期的 21:30 / #wy-', t过期.ok && 过完.ok && !过完.message.includes('21:30') && !过完.message.includes('#wy-'), 过完.message)
  假 = 假前

  // ⑦ 关睡眠的会话里：关联动作也被拒（计划跟着睡眠开关走）
  const 关联关 = await D(s2, { 动作: '关联', 约定ID: 'yd-sea1', 未了: s2条.id })
  验('关睡眠的会话：关联动作也被拒、不读计划', 关联关.ok === false && /关着睡眠/.test(关联关.message || '') && !关联关.message.includes('21:30'), JSON.stringify(关联关))
} catch (e) {
  fail++
  console.log('✗ 测试抛错：' + ((e && e.stack) || e))
} finally {
  Date.now = 真now
}

console.log(fail ? ('✗ ' + fail + ' 项没过 / 通过 ' + pass) : ('全过 ' + pass + ' 项'))
process.exit(fail ? 1 : 0)
