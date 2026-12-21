// 测试：约定ID 跨「每日计划 / 未了 / 记忆」关联（2026-12-20）
//   提意愿生成 / 沿用 约定ID；未了带 约定ID；记忆用 agreement_id 打折标；改 / 撤计划 → 回执提醒还关联着谁（只提醒，不改别处）；
//   未了完 / 废 → 反向提醒每日计划；关联动作给已有未了 / 记忆补上同一个 约定ID。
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
  注入: true, 自动变动播报: true, 节律时区: 'Asia/Shanghai', 不记睡眠会话: [],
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

const 读未了表 = () => {
  try {
    for (const f of fs.readdirSync(path.join(emo, '关系'))) {
      if (!/s1/.test(f)) continue
      const j = JSON.parse(fs.readFileSync(path.join(emo, '关系', f), 'utf8'))
      if (Array.isArray(j.未了)) return j.未了
    }
  } catch { /* ignore */ }
  return []
}
const 读记忆条 = () => {
  try { return (读记忆Mod.读记忆('codex:' + T1).条目 || []) } catch { return [] }
}

try {
  // 1. 提意愿 → 回执带 约定ID；同一事项改值沿用同一个约定ID；看里也显示
  const r1 = await s1.tools.emo_daily_plan.execute({ 动作: '提意愿', 字段: '最早入睡', 值: '21:30', 类型: '约定', 事项ID: '陪主人看视频', 备注: '陪主人看视频' })
  const m1 = /约定ID：(yd-[a-f0-9]{8})/.exec(r1.message || '')
  const 约 = m1 ? m1[1] : ''
  验('提意愿回执带上约定ID（yd-…）', r1.ok && Boolean(约), r1.message)
  const 看1 = await s1.tools.emo_daily_plan.execute({ 动作: '看' })
  验('看里显示约定ID，且 #wy- 编号仍在行尾', 看1.ok && 看1.message.includes('约定 ' + 约), 看1.message)
  假 += 60000
  const r2 = await s1.tools.emo_daily_plan.execute({ 动作: '提意愿', 字段: '最早入睡', 值: '22:00', 类型: '约定', 事项ID: '陪主人看视频', 备注: '陪主人看视频' })
  const 夜 = 每日计划.读每日计划('A').数据.计划['2026-12-19']
  const 项 = (夜.意愿 || []).find((x) => x.事项ID === '陪主人看视频')
  验('同一事项改值：沿用同一个约定ID', r2.ok && 项 && 项.约定ID === 约 && 项.值 === '22:00' && (r2.message.match(/约定ID：/g) || []).length === 1, JSON.stringify({ msg: r2.message, 项 }))

  // 2. 记忆带 agreement_id → 标签里有 约定ID:…，并反提每日计划
  for (let i = 0; i < 60; i += 1) { if (fs.existsSync(写入口.写入口token文件(dsh))) break; await 睡(50) }
  await 睡(150)
  const mem = await 写入口.发写请求({
    op: 'remember', harness: 'codex', threadId: T1, turnId: 't1', callId: 'r1',
    args: { text: '今晚和主人一起看视频，很期待。', agreement_id: 约, scope: 'global', tags: ['约定'] },
  }, { 配置目录: dsh, 对象: '记忆', 超时毫秒: 8000 })
  const memMsg = (mem && mem.result && mem.result.message) || ''
  const 记条 = 读记忆条().find((m) => String(m.text || '').includes('今晚和主人一起看视频'))
  验('remember 带 agreement_id：落成 约定ID 标签', Boolean(mem && mem.ok && mem.result && mem.result.ok && 记条 && (记条.tags || []).includes('约定ID:' + 约)), JSON.stringify({ mem, 记条 }))
  验('remember 回执反提每日计划里的同一约定（只提醒）', /提醒：每日计划里还有带/.test(memMsg) && memMsg.includes(约) && /要不要一起改/.test(memMsg), memMsg)
  const 记id = 记条 ? String(记条.id) : ''

  // 3. 未了带 约定ID
  const t1 = await s1.tools.emo_todo.execute({ action: 'add', 事: '今晚和主人一起看视频', 欠方: '我', 约定ID: 约 })
  const 未条 = 读未了表().find((x) => String(x.事 || '').includes('今晚和主人一起看视频'))
  验('emo_todo 带 约定ID：存进未了条目', t1.ok && 未条 && 未条.约定ID === 约, JSON.stringify({ t1, 未条 }))
  const 未id = 未条 ? String(未条.id) : ''

  // 4. 改每日计划 → 回执提醒关联着 未了 + 记忆（不改别处）
  假 += 60000
  const r3 = await s1.tools.emo_daily_plan.execute({ 动作: '提意愿', 字段: '最早入睡', 值: '22:30', 类型: '约定', 事项ID: '陪主人看视频', 备注: '陪主人看视频' })
  验('改计划回执提醒关联着未了和记忆', r3.ok && /提醒：这项约定还关联着/.test(r3.message) && r3.message.includes('未了 #' + 未id) && /记忆 1 条/.test(r3.message) && r3.message.includes('#' + 记id) && !r3.message.includes('今晚和主人一起看视频，很期待。'), r3.message)
  验('只提醒不改别处：未了仍待着、记忆正文没变', (读未了表().find((x) => x.id === 未id) || {}).状态 === '待' && (读记忆条().find((m) => String(m.id) === 记id) || {}).text === '今晚和主人一起看视频，很期待。')

  // 5. 未了标完 → 反向提醒每日计划
  const done = await s1.tools.emo_todo.execute({ action: '完', id: 未id.slice(0, 8) })
  验('未了标完：反向提醒每日计划里的同一约定', done.ok && /提醒：每日计划里还有带/.test(done.message) && done.message.includes(约) && done.message.includes('#wy-'), done.message)
  验('反向提醒也不自动改计划：最早入睡还是 22:30', (每日计划.读每日计划('A').数据.计划['2026-12-19'].意愿.find((x) => x.事项ID === '陪主人看视频') || {}).值 === '22:30')

  // 6. 撤意愿 → 提醒关联着记忆（未了已完不再算）
  假 += 60000
  const 项前 = 每日计划.读每日计划('A').数据.计划['2026-12-19'].意愿.find((x) => x.事项ID === '陪主人看视频')
  const und = await s1.tools.emo_daily_plan.execute({ 动作: '撤意愿', ID: 项前.id })
  验('撤意愿：回执提醒还关联着记忆（已完的未了不再提）', und.ok && /撤掉了/.test(und.message) && /提醒：这项约定还关联着/.test(und.message) && /记忆 1 条/.test(und.message) && und.message.includes('#' + 记id) && !und.message.includes('未了 #'), und.message)
  验('撤意愿只撤计划：记忆还在', 读记忆条().some((m) => String(m.id) === 记id))
  假 += 60000

  // 7. 关联动作：给已有未了 / 记忆补同一个约定ID
  const r4 = await s1.tools.emo_daily_plan.execute({ 动作: '提意愿', 字段: '希望入睡', 值: '22:30', 类型: '约定', 事项ID: '看电影' })
  const 约2 = (/约定ID：(yd-[a-f0-9]{8})/.exec(r4.message || '') || [])[1] || ''
  const t2 = await s1.tools.emo_todo.execute({ action: 'add', 事: '和主人一起看电影', 欠方: '我' })
  const 未2 = 读未了表().find((x) => String(x.事).includes('和主人一起看电影'))
  const mem2 = await 写入口.发写请求({
    op: 'remember', harness: 'codex', threadId: T1, turnId: 't1', callId: 'r2',
    args: { text: '答应了主人周末一起看电影。', scope: 'global', tags: ['约定'] },
  }, { 配置目录: dsh, 对象: '记忆', 超时毫秒: 8000 })
  const 记2 = 读记忆条().find((m) => String(m.text || '').includes('答应了主人周末一起看电影'))
  const 关联 = await s1.tools.emo_daily_plan.execute({ 动作: '关联', 约定ID: 约2, 未了: 未2 ? String(未2.id).slice(0, 8) : '', 记忆: 记2 ? String(记2.id) : '' })
  验('关联动作：给已有未了 / 记忆补上同一个约定ID', r4.ok && Boolean(约2) && Boolean(未2) && Boolean(记2) && mem2 && mem2.ok && 关联.ok && 关联.message.includes('已关联到 ' + 约2), JSON.stringify({ 约2, 关联, mem2 }))
  验('关联落盘：未了带 约定ID、记忆带 约定ID 标签', (读未了表().find((x) => x.id === 未2.id) || {}).约定ID === 约2 && ((读记忆条().find((m) => String(m.id) === String(记2.id)) || {}).tags || []).includes('约定ID:' + 约2))
  假 += 60000
  const r5 = await s1.tools.emo_daily_plan.execute({ 动作: '提意愿', 字段: '希望入睡', 值: '22:45', 类型: '约定', 事项ID: '看电影' })
  验('关联后改计划：提醒里未了、记忆都在', r5.ok && /提醒：这项约定还关联着/.test(r5.message || '') && (r5.message || '').includes('未了 #') && /记忆 1 条/.test(r5.message || '') && (r5.message || '').includes('#' + String(记2.id)), r5.message)
  const done2 = await s1.tools.emo_todo.execute({ action: '完', id: 未2.id.slice(0, 8) })
  验('完成后反向提醒每日计划（关联过的那一项）', done2.ok && /提醒：每日计划里还有带/.test(done2.message || '') && (done2.message || '').includes(约2), done2.message)

  // 8. 约定ID 格式校验
  假 += 60000
  const bad = await s1.tools.emo_daily_plan.execute({ 动作: '提意愿', 字段: '希望起床', 值: '07:00', 类型: '自身意愿', 约定ID: 'not-an-id' })
  验('约定ID 格式不对：拒绝', bad.ok === false && /约定ID/.test(bad.message || ''), JSON.stringify(bad))
  await s1.tools.emo_daily_plan.execute({ 动作: '看' })
} catch (e) {
  fail++
  console.log('✗ 测试抛错：' + ((e && e.stack) || e))
} finally {
  Date.now = 真now
}

console.log(fail ? ('✗ ' + fail + ' 项没过 / 通过 ' + pass) : ('全过 ' + pass + ' 项'))
process.exit(fail ? 1 : 0)
