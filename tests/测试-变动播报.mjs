// 测试：跨 harness 变动播报（事件账）端到端（2026-12-19）
//   ① DSH emo_sleep 去睡 → 卡级事件（带睡眠段ID）。
//   ② 同卡另一个 DSH 会话注入里出现【别处的变化】，轮尾确认后不重复播；新的一轮不再出现。
//   ③ Codex 钩子 UserPromptSubmit：注入【别处的变化】并推进自己的游标。
//   ④ Codex 钩子发真实消息 → wake_check 轻结算：卡上报睡被清、睡眠记录 +1、写「在 codex 会话里醒」事件。
//   ⑤ 同一觉只结算一次（再开另一个 Codex 会话也不重复）。
//   ⑥ 未满 30 分钟不结算、保留报睡。
//   ⑦ Codex 与 Claude 同时提交：同一睡眠段只有一条记录、一次精力变化、一条有效醒来事件。
//   ⑧ 心情 / 关系事件：DSH emo_mood / emo_trust 写成功才记；关系只有当前话提到才点名。
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn, spawnSync } from 'node:child_process'
import { syncBuiltinESMExports } from 'node:module'
import { fileURLToPath } from 'node:url'

const 根 = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const 原家 = os.homedir()
const 家 = fs.mkdtempSync(path.join(os.tmpdir(), 'whale-change-'))
const dsh = path.join(家, '.dsh')
const emo = path.join(dsh, 'emotion-memory')
const fish = path.join(dsh, 'fish-memory')
Object.assign(process.env, {
  APPDATA: 家, LOCALAPPDATA: 家, DSH_HOME: dsh, DSH_PROFILE_DIR: 家, DSH_HOST_MODULES: 家,
  USERPROFILE: 家, HOME: 家,
})
os.homedir = () => 家
syncBuiltinESMExports()
globalThis.fetch = () => { throw Error('offline') }
for (const d of [emo, fish, path.join(emo, '关系'), path.join(dsh, 'worlds', 'default')]) fs.mkdirSync(d, { recursive: true })

const T1 = 'a0000000-0000-4000-8000-000000000001'
const T2 = 'a0000000-0000-4000-8000-000000000002'
const TC = 'a0000000-0000-4000-8000-000000000003'
const 卡文件 = path.join(emo, '人设卡.json')
fs.writeFileSync(卡文件, JSON.stringify({
  卡: [{ id: 'A', 名: '甲' }],
  绑定: { s1: 'A', s2: 'A', s3: 'A', ['codex:' + T1]: 'A', ['codex:' + T2]: 'A', ['claude:' + TC]: 'A' },
  绑定版本: 0, 会话版本: {},
}, null, 2), 'utf8')
const 基配 = {
  注入: true, 自动变动播报: true, 外部注入心情: true, 外部注入人物: true, 主人名字: '',
  首次引导: false, 关系账: true, 关系进注入: false, 短期计划: false, 目标栈: false, 景物注入: false,
  记忆注入: false, 向量检索: false, 自动扩词: false, 绑定模式: '全部', 底色注入: false,
  节律时区: 'Asia/Shanghai', 睡眠回复: 45, 不记睡眠会话: [],
}
fs.writeFileSync(path.join(emo, 'config.json'), JSON.stringify(基配), 'utf8')
fs.writeFileSync(path.join(dsh, 'fish-memory-config.json'), JSON.stringify({ 模式: 'session', policy: { dailyQuota: 50, autoExpand: false } }), 'utf8')

const 变动账 = await import(new URL('../lib/变动账.js', import.meta.url).href)
const 卡数据 = await import(new URL('../lib/卡数据.js', import.meta.url).href)
const 插件 = await import(new URL('../lib/index.js', import.meta.url).href)

let pass = 0, fail = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) pass++; else { fail++; console.log('✗ ' + 名 + '  ' + 详情) } }
const 睡 = (ms) => new Promise((r) => setTimeout(r, ms))
const H = 3600000

// ── 假 agent（只够注入 / 工具 / 轮尾） ──
const agentsList = []
function 造agent(id) {
  const evs = []
  const tools = {}
  const turnStops = []
  const 会 = {
    id: 'session-' + id,
    snapshotEvents: () => evs.slice(),
    append(role, text) {
      const e = { seq: evs.length, type: role + '/message', data: { role, content: [{ type: 'text', text }], source: { kind: role } } }
      evs.push(e)
      return e
    },
  }
  const a = {
    session: 会, tools, turnStops, options: { provider: 'offline', model: 'stub' }, sections: {}, 注入: () => '',
    ctx: {
      on: (ev, cb) => { if (ev === 'agent/turn-stopping') turnStops.push(cb); return () => {} },
      systemPrompt: {
        context: (o) => { if (o && o.name === 'emotion-memory-mood') a.注入 = o.text; return () => {} },
        section: (o) => { if (o && o.name) a.sections[o.name] = o; return () => {} },
      },
      tools: { register(t) { tools[t.name] = t; return () => {} } },
    },
  }
  agentsList.push(a)
  return a
}
const s1 = 造agent('s1'), s2 = 造agent('s2'), s3 = 造agent('s3')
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
const 实例 = 插件.apply(ctx)
const 配置 = 实例.配置()
const 账读 = () => { const r = 变动账.读变动账('A'); return r.ok && !r.缺 ? r.账 : { 条目: [], 账本ID: '' } }
const 条目 = () => 账读().条目
const 卡睡 = () => 卡数据.读卡心情睡眠('A').数据.睡眠 || {}
const 账ID = () => 账读().账本ID

// 假会话的游标起点：绑卡时已经记下（测试里直接补）
变动账.建起点('A', 's2', 'A#0')
变动账.建起点('A', 's3', 'A#0')
变动账.建起点('A', 'codex:' + T2, 'A#0')
变动账.建起点('A', 'claude:' + TC, 'A#0')

// 注意：钩子必须用异步 spawn 跑 —— 本进程里开着写入口服务，spawnSync 会把本进程的事件循环卡住，
//   钩子里的 wake_check / 播报推进就等不到回包了（和第 ④⑦ 步同一套「DSH 开着」的环境）。
const 跑钩子 = (脚本, 输入) => new Promise((resolve) => {
  const c = spawn(process.execPath, [path.join(根, 'bridge', 脚本)], { env: process.env, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true })
  let out = '', err = ''
  c.stdout.setEncoding('utf8'); c.stdout.on('data', (d) => { out += d })
  c.stderr.setEncoding('utf8'); c.stderr.on('data', (d) => { err += d })
  c.on('error', () => resolve({}))
  c.on('close', () => { try { resolve(JSON.parse(out || '{}')) } catch { resolve({ 崩: true, out, err }) } })
  c.stdin.end(JSON.stringify(输入))
})
const 附文 = (j) => (j && j.hookSpecificOutput ? String(j.hookSpecificOutput.additionalContext || '') : '')
const 跑钩子异步 = 跑钩子

try {
  await 睡(300)

  // ── ① DSH 去睡 → 事件 ──
  const r去 = await s1.tools.emo_sleep.execute({ 动作: '去睡了' })
  const 段1 = String(卡睡().报睡段 || '')
  验('DSH 去睡成功、卡上记了报睡段 ID', Boolean(r去 && r去.ok && 卡睡().报睡 && /^sg-/.test(段1)), JSON.stringify({ r去, 段: 段1 }))
  const 去条 = 条目().find((e) => e.类 === '睡眠' && e.动作 === '去睡')
  验('去睡事件：来源 dsh/s1、带睡眠段 ID', Boolean(去条 && 去条.宿主 === 'dsh' && 去条.会话 === 's1' && 去条.细节.睡眠段ID === 段1), JSON.stringify(去条))

  // ── ② 同卡 DSH 别的会话注入播报 + 轮尾确认 ──
  s2.session.append('user', '我刚在忙')
  const inj2a = s2.注入() || ''
  验('别的会话注入出现【别处的变化】和去睡', Boolean(inj2a.includes('【别处的变化') && inj2a.includes('说要去睡觉') && inj2a.includes('另一间会话')), inj2a.slice(0, 300))
  验('播报排在内心/当前状态之后', inj2a.indexOf('【别处的变化') > inj2a.indexOf('内心'), inj2a.slice(0, 200))
  const 序前 = 变动账.当前最新('A').序号
  for (const cb of s2.turnStops) cb()
  await 睡(1200)
  验('轮尾确认后游标推进到上限', 变动账.读变动游标('A').游标.会话.s2.已读 === 序前, JSON.stringify(变动账.读变动游标('A').游标.会话.s2))
  s2.session.append('user', '再等一下')
  const inj2b = s2.注入() || ''
  验('下一轮不再重复播', !inj2b.includes('【别处的变化'), inj2b.slice(0, 200))

  // ── ③ Codex 钩子播报 + 推进游标 ──
  const 钩1 = await 跑钩子('codex-hook.mjs', { hook_event_name: 'UserPromptSubmit', session_id: T2, cwd: 家, prompt: '你好呀', turn_id: 'cx1' })
  const 文1 = 附文(钩1)
  验('Codex 注入【别处的变化】和去睡', Boolean(文1.includes('【别处的变化') && 文1.includes('说要去睡觉')), 文1.slice(0, 300))
  验('Codex 钩子跑完后游标推进', 变动账.读变动游标('A').游标.会话['codex:' + T2].已读 === 序前, JSON.stringify(变动账.读变动游标('A').游标.会话['codex:' + T2]))
  const 钩2 = await 跑钩子('codex-hook.mjs', { hook_event_name: 'UserPromptSubmit', session_id: T2, cwd: 家, prompt: '又来了', turn_id: 'cx2' })
  验('Codex 同一事件不重复播', !附文(钩2).includes('【别处的变化'), 附文(钩2).slice(0, 200))

  // ── ④ Codex 吵醒 → wake_check ──
  const 旧醒 = Date.now() - H
  卡数据.写卡心情睡眠('A', { 报睡: 旧醒, 报睡段: 'sg-old1', 报睡工具: true, energy: 30 }, { 宿主: 'dsh', 会话: 's1' })
  const 记录前 = Array.isArray(卡睡().睡眠记录) ? 卡睡().睡眠记录.length : 0
  const 钩醒 = await 跑钩子('codex-hook.mjs', { hook_event_name: 'UserPromptSubmit', session_id: T1, cwd: 家, prompt: '醒醒', turn_id: 'wake1' })
  验('wake_check：卡上报睡清掉、睡眠记录 +1、精力补了一次', Boolean(卡睡().报睡 === undefined && (卡睡().睡眠记录 || []).length === 记录前 + 1 && Number(卡睡().energy) === 38), JSON.stringify({ 报睡: 卡睡().报睡, 记录: (卡睡().睡眠记录 || []).length, 能: 卡睡().energy }))
  const 醒条们 = 条目().filter((e) => e.类 === '睡眠' && e.动作 === '醒' && e.细节 && e.细节.睡眠段ID === 'sg-old1')
  验('醒来事件：来源 codex:T1、触发外部检查、带段 ID 与时长', Boolean(醒条们.length === 1 && 醒条们[0].宿主 === 'codex' && 醒条们[0].会话 === 'codex:' + T1 && 醒条们[0].细节.触发 === '外部检查' && 醒条们[0].细节.睡了小时 === 1), JSON.stringify(醒条们))
  验('Codex 自己的醒来事件不播给自己', !附文(钩醒).includes('【别处的变化'), 附文(钩醒).slice(0, 200))

  // ── ⑤ 同一觉只结算一次 ──
  const 能前 = Number(卡睡().energy)
  const 记录前2 = (卡睡().睡眠记录 || []).length
  await 跑钩子('codex-hook.mjs', { hook_event_name: 'UserPromptSubmit', session_id: T2, cwd: 家, prompt: '醒了吗', turn_id: 'wake2' })
  验('另一个 Codex 会话再发消息：不重复结算', Boolean(Number(卡睡().energy) === 能前 && (卡睡().睡眠记录 || []).length === 记录前2 && 条目().filter((e) => e.细节 && e.细节.睡眠段ID === 'sg-old1' && e.动作 === '醒').length === 1), JSON.stringify({ 能: 卡睡().energy, 记录: (卡睡().睡眠记录 || []).length }))

  // ── ⑥ 未满 30 分钟不结算 ──
  卡数据.写卡心情睡眠('A', { 报睡: Date.now() - 10 * 60000, 报睡段: 'sg-fresh', energy: 30 }, { 宿主: 'dsh', 会话: 's1' })
  const 醒前 = 条目().filter((e) => e.类 === '睡眠' && e.动作 === '醒').length
  await 跑钩子('codex-hook.mjs', { hook_event_name: 'UserPromptSubmit', session_id: T1, cwd: 家, prompt: '在吗', turn_id: 'fresh1' })
  验('未满半小时：报睡留着、没有新醒来事件', Boolean(卡睡().报睡 && 卡睡().报睡段 === 'sg-fresh' && 条目().filter((e) => e.类 === '睡眠' && e.动作 === '醒').length === 醒前), JSON.stringify({ 报睡: 卡睡().报睡, 段: 卡睡().报睡段 }))

  // ── ⑦ 并发：Codex 与 Claude 同时提交，同一段只结算一次 ──
  卡数据.写卡心情睡眠('A', { 报睡: Date.now() - H, 报睡段: 'sg-race', energy: 20 }, { 宿主: 'dsh', 会话: 's1' })
  const 记录前3 = (卡睡().睡眠记录 || []).length
  const 醒前3 = 条目().filter((e) => e.动作 === '醒' && e.细节 && e.细节.睡眠段ID === 'sg-race').length
  const [a1, a2, a3] = await Promise.all([
    跑钩子异步('codex-hook.mjs', { hook_event_name: 'UserPromptSubmit', session_id: T1, cwd: 家, prompt: '早', turn_id: 'race1' }),
    跑钩子异步('codex-hook.mjs', { hook_event_name: 'UserPromptSubmit', session_id: T2, cwd: 家, prompt: '早呀', turn_id: 'race2' }),
    跑钩子异步('claude-hook.mjs', { hook_event_name: 'UserPromptSubmit', session_id: TC, cwd: 家, prompt: '早上好' }),
  ])
  验('并发提交后钩子都正常回包', Boolean(a1 && a2 && a3))
  验('同一睡眠段只记一条、精力只补一次', Boolean((卡睡().睡眠记录 || []).length === 记录前3 + 1 && Number(卡睡().energy) === 28), JSON.stringify({ 记录: (卡睡().睡眠记录 || []).length, 能: 卡睡().energy }))
  const 竞争醒 = 条目().filter((e) => e.动作 === '醒' && e.细节 && e.细节.睡眠段ID === 'sg-race')
  验('并发时只有一条有效的醒来事件', 竞争醒.length === 醒前3 + 1, JSON.stringify(竞争醒.map((e) => e.会话)))

  // ── ⑧ 心情 / 关系事件 ──
  const 心前 = 条目().filter((e) => e.类 === '心情').length
  const r心 = await s1.tools.emo_mood.execute({ text: '今天很开心', scores: '{"开心":7}' })
  const 心条 = 条目().filter((e) => e.类 === '心情').slice(-1)[0]
  验('emo_mood 写成功 → 心情事件（不转发原文）', Boolean(r心 && r心.ok && 条目().filter((e) => e.类 === '心情').length === 心前 + 1 && 心条 && 心条.会话 === 's1' && !JSON.stringify(心条).includes('今天很开心')), JSON.stringify(心条))
  配置.不记心情会话 = ['s1']
  const 心前2 = 条目().filter((e) => e.类 === '心情').length
  await s1.tools.emo_mood.execute({ text: '关着心情的会话不该记', scores: '{"开心":3}' })
  验('关着心情的会话不记心情事件', 条目().filter((e) => e.类 === '心情').length === 心前2)
  配置.不记心情会话 = []
  const r关 = await s1.tools.emo_trust.execute({ 名字: '小明', 亲近: '0.5', 信任: '0.3' })
  const 关条 = 条目().filter((e) => e.类 === '关系').slice(-1)[0]
  验('emo_trust 写成功 → 关系事件（带人名）', Boolean(r关 && r关.ok && 关条 && 关条.会话 === 's1' && Array.isArray(关条.细节.名字们) && 关条.细节.名字们.includes('小明')), JSON.stringify(关条))

  // 同卡 s3：当前话提到小明 → 关系点名；没提到 → 不点名
  s3.session.append('user', '小明今天来了')
  const inj3 = s3.注入() || ''
  验('s3 注入：心情事件 + 关系点名（当前话提到小明）', Boolean(inj3.includes('【别处的变化') && inj3.includes('写下了此刻的心情') && inj3.includes('「小明」')), inj3.slice(-300))
} catch (e) {
  fail++
  console.log('✗ 测试抛错：' + ((e && e.stack) || e))
}

console.log(fail ? ('✗ ' + fail + ' 项没过 / 通过 ' + pass) : ('全过 ' + pass + ' 项'))
if (fail) { try { console.log('--- diag tail ---\n' + fs.readFileSync(path.join(emo, 'diag.log'), 'utf8').split('\n').slice(-12).join('\n')) } catch { /* ignore */ } }
try { fs.rmSync(家, { recursive: true, force: true }) } catch { /* ignore */ }
process.exit(fail ? 1 : 0)
