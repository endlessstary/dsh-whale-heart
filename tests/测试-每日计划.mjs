// 测试：每日计划（2026-12-20）——数据层 + DSH 工具 + 变动播报 + 候选提示
//   目标夜（中午 12:00 到次日 12:00）、时间文本解析、分项意愿与冲突、优先级、说话人核验、
//   固定起床只读、注入与到点提醒（一次）、坏文件不覆盖、跨会话共享、关闭睡眠不读不写。
import './_isolated.mjs'
import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const 根 = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dsh = process.env.DSH_HOME
const emo = path.join(dsh, 'emotion-memory')
const fish = path.join(dsh, 'fish-memory')
for (const d of [emo, fish, path.join(emo, '关系'), path.join(dsh, 'worlds', 'default')]) fs.mkdirSync(d, { recursive: true })

const T1 = 'a0000000-0000-4000-8000-000000000001'
fs.writeFileSync(path.join(emo, '人设卡.json'), JSON.stringify({
  卡: [{ id: 'A', 名: '甲' }, { id: 'C', 名: '丙' }, { id: 'B', 名: '乙' }],
  绑定: { c1: 'C', c2: 'C', c3: 'C', coff: 'C', ['codex:' + T1]: 'C' },
  绑定版本: 0, 会话版本: {},
}, null, 2), 'utf8')
fs.writeFileSync(path.join(emo, 'config.json'), JSON.stringify({
  注入: true, 自动变动播报: true, 节律时区: 'Asia/Shanghai', 不记睡眠会话: ['coff'],
  首次引导: false, 关系账: false, 底色注入: false, 短期计划: false, 目标栈: false,
  景物注入: false, 记忆注入: false, 向量检索: false, 自动扩词: false,
}, null, 2), 'utf8')
fs.writeFileSync(path.join(dsh, 'fish-memory-config.json'), JSON.stringify({ 模式: 'session' }), 'utf8')

const 真now = Date.now
let 假 = Date.parse('2026-12-19T18:00:00+08:00')
Date.now = () => 假
const TZ = 'Asia/Shanghai'
const 每日计划 = await import(new URL('../lib/每日计划.js', import.meta.url).href)
const 变动账 = await import(new URL('../lib/变动账.js', import.meta.url).href)
const 卡数据 = await import(new URL('../lib/卡数据.js', import.meta.url).href)

let pass = 0, fail = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) pass++; else { fail++; console.log('✗ ' + 名 + '  ' + 详情) } }
const 睡 = (ms) => new Promise((r) => setTimeout(r, ms))
const 测时 = (iso) => Date.parse(iso)

try {
  // ── A. 模块数据层 ──
  验('目标夜：01:00 归前一晚', 每日计划.目标夜(测时('2026-12-20T01:00:00+08:00'), TZ) === '2026-12-19')
  验('目标夜：11:59 归前一晚', 每日计划.目标夜(测时('2026-12-20T11:59:00+08:00'), TZ) === '2026-12-19')
  验('目标夜：12:00 归当天', 每日计划.目标夜(测时('2026-12-20T12:00:00+08:00'), TZ) === '2026-12-20')
  验('目标夜：23:00 归当天', 每日计划.目标夜(测时('2026-12-20T23:00:00+08:00'), TZ) === '2026-12-20')

  const 解 = (t, now, f = '希望入睡') => 每日计划.解析时刻文本(t, { 字段: f, 现在: now, 时区: TZ })
  const 晚6 = 测时('2026-12-19T18:00:00+08:00')
  const 早9 = 测时('2026-12-20T09:00:00+08:00')
  const 凌1 = 测时('2026-12-20T01:00:00+08:00')
  let r = 解('今晚九点', 晚6); 验('解析 今晚九点@18:00 → 21:00 当晚', r.ok && r.值 === '21:00' && r.目标夜 === '2026-12-19', JSON.stringify(r))
  r = 解('明早七点', 早9, '希望起床'); 验('解析 明早七点@09:00 → 07:00 今晚这一夜（次日早）', r.ok && r.值 === '07:00' && r.目标夜 === '2026-12-20', JSON.stringify(r))
  r = 解('明早七点', 凌1, '希望起床'); 验('解析 明早七点@01:00 → 今天早 07:00（昨晚这一夜）', r.ok && r.值 === '07:00' && r.目标夜 === '2026-12-19', JSON.stringify(r))
  r = 解('再过半小时', 凌1); 验('解析 再过半小时@01:00 → 01:30 归上一晚', r.ok && r.值 === '01:30' && r.目标夜 === '2026-12-19', JSON.stringify(r))
  r = 解('22:00', 测时('2026-12-19T15:00:00+08:00')); 验('解析 22:00@15:00 → 当晚', r.ok && r.值 === '22:00' && r.目标夜 === '2026-12-19', JSON.stringify(r))

  const 提 = (参数, ctx = {}) => 每日计划.执行计划动作('A', 参数, { 会话: 'c1', 宿主: 'dsh', 说话人: '本地', 主人: true, 现在: 假, 时区: TZ, ...ctx })
  假 = 晚6
  const r1 = 提({ 动作: '提意愿', 字段: '希望入睡', 值: '22:00', 类型: '用户指定' })
  验('提意愿：记下并算出计划 22:00', r1.ok && r1.变动 && r1.变动.后.入睡.目标 === '2026-12-19T14:00:00.000Z', JSON.stringify(r1))
  验('提意愿：变动带目标夜', r1.ok && r1.变动 && r1.变动.目标夜 === '2026-12-19')
  假 += 60000
  const r2 = 提({ 动作: '提意愿', 字段: '希望起床', 值: '明早七点', 类型: '自身意愿' })
  验('分项并存：先定起床再改入睡，两项都在', r2.ok && 每日计划.读每日计划('A').数据.计划['2026-12-19'].意愿.length === 2, JSON.stringify(r2))
  假 += 60000
  const r3 = 提({ 动作: '提意愿', 字段: '希望入睡', 值: '21:00', 类型: '用户指定' })
  const 夜A = 每日计划.读每日计划('A').数据.计划['2026-12-19']
  验('同一来源同一类型同字段：替换不叠加', r3.ok && 夜A.意愿.filter((x) => x.字段 === '希望入睡').length === 1 && 夜A.计划.入睡.目标 === '2026-12-19T13:00:00.000Z', JSON.stringify(夜A.意愿))
  验('替换后起床意愿保留', 夜A.意愿.some((x) => x.字段 === '希望起床' && x.值 === '07:00'))
  假 += 60000
  const r4 = 提({ 动作: '提意愿', 字段: '最早入睡', 值: '21:30', 类型: '约定', 备注: '陪主人看视频' }, { 会话: 'c2' })
  验('约定派生下限：最早 21:30', r4.ok && 每日计划.读每日计划('A').数据.计划['2026-12-19'].计划.入睡.最早 === '2026-12-19T13:30:00.000Z', JSON.stringify(r4))
  假 += 60000
  const r5 = 提({ 动作: '提意愿', 字段: '最晚入睡', 值: '20:30', 类型: '自身意愿' }, { 会话: 'c2' })
  const 夜A2 = 每日计划.读每日计划('A').数据.计划['2026-12-19']
  验('冲突：最早 21:30 > 最晚 20:30 → 列冲突、不删意愿', r5.ok && 夜A2.计划.冲突.length > 0 && 夜A2.意愿.some((x) => x.字段 === '最早入睡') && 夜A2.意愿.some((x) => x.字段 === '最晚入睡'), JSON.stringify(夜A2.计划))
  假 += 60000
  const r6 = 提({ 动作: '提意愿', 字段: '最早入睡', 值: '20:00', 类型: '约定' }, { 会话: 'c2' })
  验('同来源同类型同字段替换：约定下限改为 20:00', r6.ok && 每日计划.读每日计划('A').数据.计划['2026-12-19'].计划.入睡.最早 === '2026-12-19T12:00:00.000Z')
  假 += 60000
  const r7 = 提({ 动作: '提意愿', 字段: '最晚入睡', 值: '23:00', 类型: '自身意愿' }, { 会话: 'c3' })
  const 夜A3 = 每日计划.读每日计划('A').数据.计划['2026-12-19']
  验('不同来源同一事项并存（最晚两项），取最紧的 20:30？不——c2 20:30 已被下一轮 c3 23:00 并存', r7.ok && 夜A3.意愿.filter((x) => x.字段 === '最晚入睡').length === 2)
  假 += 60000
  提({ 动作: '撤意愿', 字段: '最晚入睡', 目标夜: '2026-12-19' }, { 会话: 'c2' })
  假 += 60000
  const r8 = 提({ 动作: '提意愿', 字段: '希望入睡', 值: '23:30', 类型: '自身意愿' }, { 会话: 'c3' })
  const 夜A4 = 每日计划.读每日计划('A').数据.计划['2026-12-19']
  验('优先级：用户指定 21:00 压过自身意愿 23:30', r8.ok && 夜A4.计划.入睡.目标 === '2026-12-19T13:00:00.000Z')
  假 += 60000
  const r9 = 提({ 动作: '提意愿', 字段: '希望入睡', 值: '23:00', 类型: '用户指定' }, { 会话: 'c2', 主人: false, 说话人: '群友' })
  const 夜A5 = 每日计划.读每日计划('A').数据.计划['2026-12-19']
  const 项9 = 夜A5.意愿.find((x) => x.来源 && x.来源.会话 === 'c2' && x.字段 === '希望入睡' && x.类型 === '约定')
  验('说话人不是主人：用户指定降级成约定', r9.ok && 项9 && /按约定记/.test(r9.消息), JSON.stringify({ msg: r9.消息, 项9 }))
  假 += 60000
  const 撤源 = 夜A5.意愿.find((x) => x.来源 && x.来源.会话 === 'c1' && x.字段 === '希望入睡')
  const r10 = 提({ 动作: '撤意愿', ID: 撤源.id }, { 会话: 'c1' })
  const 夜A6 = 每日计划.读每日计划('A').数据.计划['2026-12-19']
  验('按 ID 撤回：用户指定的 21:00 没了', r10.ok && !夜A6.意愿.some((x) => x.id === 撤源.id), JSON.stringify({ r10, n: 夜A6.意愿.length }))
  假 += 60000
  const op = 'op-test-1'
  const d1 = 提({ 动作: '提意愿', 字段: '希望起床', 值: '06:30', 类型: '自身意愿', 操作号: op }, { 会话: 'c3' })
  const d2 = 提({ 动作: '提意愿', 字段: '希望起床', 值: '06:30', 类型: '自身意愿', 操作号: op }, { 会话: 'c3' })
  验('操作号去重：同一个操作号第二次不重复写', d1.ok && d2.ok === false && d2.已记过 === true, JSON.stringify(d2))
  假 += 60000
  const hh = 提({ 动作: '定习惯', 睡点: '23:00', 醒点: '7:00' }, { 会话: 'c1' })
  验('定习惯：手动作息习惯写进去了', hh.ok && 每日计划.读每日计划('A').数据.作息习惯.来源 === '手动' && 每日计划.读每日计划('A').数据.作息习惯.醒点 === '07:00', JSON.stringify(hh))
  const 看A = 提({ 动作: '看' }, { 会话: 'c2' })
  验('看：包含协调结果、意愿、习惯（手动）', 看A.ok && 看A.消息.includes('协调结果') && 看A.消息.includes('意愿') && 看A.消息.includes('手动'), 看A.消息)

  // 固定起床（只读）
  假 = 测时('2026-12-19T18:00:00+08:00')
  const 固 = 提({ 动作: '提意愿', 字段: '固定起床', 值: '明早七点', 类型: '约定' }, { 会话: 'c1' })
  const 固时 = 测时('2026-12-20T07:00:00+08:00')
  const 睡起 = 测时('2026-12-20T01:00:00+08:00')
  验('固定起床写下：起床.固定 = 07:00', 固.ok && 每日计划.读每日计划('A').数据.计划['2026-12-19'].计划.起床.固定 === new Date(固时).toISOString())
  验('取固定起床：01 点睡、10 点处理 → 07:00', 每日计划.取固定起床('A', 睡起, 测时('2026-12-20T10:00:00+08:00'), TZ)?.时刻 === 固时)
  验('取固定起床：06 点还没到 → 不提前', 每日计划.取固定起床('A', 睡起, 测时('2026-12-20T06:00:00+08:00'), TZ) === null)
  验('取固定起床：07 点后才睡的新觉不吃过期闹点', 每日计划.取固定起床('A', 测时('2026-12-20T08:00:00+08:00'), 测时('2026-12-20T10:00:00+08:00'), TZ) === null)

  // 注入 + 到点提醒一次
  const 注1 = 每日计划.取计划注入('A', { 现在: 测时('2026-12-19T19:00:00+08:00'), 时区: TZ, 开: true, 在睡: false })
  验('注入：含今日计划与固定起床', 注1.includes('今日计划') && 注1.includes('固定起床'), 注1)
  const 注睡 = 每日计划.取计划注入('A', { 现在: 测时('2026-12-20T02:00:00+08:00'), 时区: TZ, 开: true, 在睡: true })
  验('注入：已入睡时隐藏过时的预计入睡、仍显示固定起床', !注睡.includes('预计') && 注睡.includes('固定起床'), 注睡)
  const 注提1 = 每日计划.取计划注入('A', { 现在: 测时('2026-12-20T10:00:00+08:00'), 时区: TZ, 开: true, 在睡: false, 醒于: 0 })
  const 注提2 = 每日计划.取计划注入('A', { 现在: 测时('2026-12-20T10:01:00+08:00'), 时区: TZ, 开: true, 在睡: false, 醒于: 0 })
  验('到点提醒：10 点还没醒 → 提醒一次', 注提1.includes('提醒：说好的 07:00 起床时间已过'), 注提1)
  验('到点提醒：第二次不再催', !注提2.includes('提醒：'), 注提2)
  const 注开 = 每日计划.取计划注入('A', { 现在: 测时('2026-12-19T19:00:00+08:00'), 时区: TZ, 开: false })
  验('关睡眠：不读计划（注入为空）', 注开 === '')

  // 坏文件：不覆盖、不抛
  fs.mkdirSync(卡数据.卡数据目录('B'), { recursive: true })
  fs.writeFileSync(每日计划.每日计划文件('B'), '{坏掉的 JSON', 'utf8')
  const 坏前 = fs.readFileSync(每日计划.每日计划文件('B'), 'utf8')
  const 坏读 = 每日计划.读每日计划('B')
  const 坏提 = 每日计划.执行计划动作('B', { 动作: '提意愿', 字段: '希望入睡', 值: '22:00', 类型: '自身意愿' }, { 会话: 'x', 主人: true, 现在: 假, 时区: TZ })
  验('坏 每日计划.json：读报错、写拒绝、文件原样', !坏读.ok && !坏提.ok && fs.readFileSync(每日计划.每日计划文件('B'), 'utf8') === 坏前)
  验('坏文件：取固定起床当没有（null）', 每日计划.取固定起床('B', 假 - 3600000, 假, TZ) === null)

  // ── B. DSH 插件层（工具 / 共享 / 变动播报 / 候选） ──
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
  const c1 = 造agent('c1'), c2 = 造agent('c2'), coff = 造agent('coff')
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
  验('emo_daily_plan 工具挂上了', Boolean(c1.tools.emo_daily_plan && c2.tools.emo_daily_plan))

  假 = 测时('2026-12-19T18:00:00+08:00')
  变动账.建起点('C', 'cz', 'C#0')
  const t1 = await c1.tools.emo_daily_plan.execute({ 动作: '提意愿', 字段: '希望入睡', 值: '22:00', 类型: '用户指定' })
  验('工具：c1 提意愿成功', t1.ok && /记下了/.test(t1.message), JSON.stringify(t1))
  假 += 60000
  const t2 = await c2.tools.emo_daily_plan.execute({ 动作: '提意愿', 字段: '最早入睡', 值: '21:30', 类型: '约定', 备注: '陪主人看视频' })
  验('工具：c2 提约定下限成功', t2.ok, JSON.stringify(t2))
  const t3 = await c2.tools.emo_daily_plan.execute({ 动作: '看' })
  验('工具：c2 看得到全卡共享的计划（22:00 / 21:30 / 备注）', t3.ok && t3.message.includes('22:00') && t3.message.includes('21:30') && t3.message.includes('陪主人看视频'), t3.message)
  const tOff = await coff.tools.emo_daily_plan.execute({ 动作: '看' })
  验('关睡眠的会话：emo_daily_plan 拒绝', tOff.ok === false && /关着睡眠/.test(tOff.message), JSON.stringify(tOff))

  // 变动账：作息事件 + 同目标夜合并只留最后一条（最终差异）
  const 账 = 变动账.读变动账('C')
  const 条们 = (账.ok && !账.缺) ? 账.账.条目.filter((x) => x.类 === '作息') : []
  验('变动账：每次计划变化记一条 作息（带目标夜 / 前 / 后）', 条们.length === 2 && 条们.every((x) => x.细节.目标夜 === '2026-12-19' && x.细节.有前 === undefined && x.细节.后), JSON.stringify(条们.map((x) => x.细节)))
  const 播 = 变动账.取播报('C', 'cz', { 绑定代次: 'C#0', 允许类: ['作息'], 现在: 假 })
  验('播报：同目标夜两条合并成一行（最终差异）', 播.ok && (播.文本.match(/作息安排/g) || []).length === 1 && /最早 21:30 入睡/.test(播.文本), 播.文本)

  // 候选提示：c1 说「我今晚九点睡觉」→ 生成候选；下次注入提示一次
  假 = 测时('2026-12-19T18:00:00+08:00')
  const st路径 = path.join(emo, 'state.json')
  const start = (s, n) => { const e = s.session.append('turn', ''); e.type = 'turn/start'; e.data = { turn: n } }
  start(c1, 1)
  c1.session.append('user', '今晚想几点睡呀？')
  const outC = c1.session.append('assistant', '我今晚九点睡觉。')
  for (const cb of c1.turnStops) cb({ turn: 1 })
  for (let i = 0; i < 100; i += 1) {
    let 到 = false
    try { 到 = JSON.parse(fs.readFileSync(st路径, 'utf8')).sessions?.c1?.报睡看过 === 'c1\u001f' + outC.seq } catch { 到 = false }
    if (到) break
    await 睡(40)
  }
  const 候 = (JSON.parse(fs.readFileSync(st路径, 'utf8')).sessions?.c1?.计划候选) || []
  验('规则识别只生成候选（希望入睡 21:00 当晚）', 候.some((x) => x.字段 === '希望入睡' && x.值 === '21:00' && x.目标夜 === '2026-12-19'), JSON.stringify(候))
  验('候选不自动落账（计划里没有 21:00 的意愿）', !(每日计划.读每日计划('C').数据.计划['2026-12-19']?.意愿 || []).some((x) => x.值 === '21:00'))
  const 注入文 = typeof c1.注入 === 'function' ? c1.注入() : ''
  验('下次注入提示一行候选', /你上一轮提过「我今晚九点睡觉/.test(注入文) && /emo_daily_plan/.test(注入文), 注入文.slice(-200))
  验('注入里有今日计划（22:00 + 固定/最早）', 注入文.includes('今日计划') && 注入文.includes('22:00'), 注入文.slice(-400))
  const 注入文2 = typeof c1.注入 === 'function' ? c1.注入() : ''
  验('候选提示只提一次（同轮缓存 / 已提示标记）', !/你上一轮提过/.test(注入文2.slice(-200)) || 注入文2 === 注入文, 注入文2.slice(-200))

  // 同轮工具已经写过计划：这一轮的计划分句不再生成候选
  const 清候 = JSON.parse(fs.readFileSync(st路径, 'utf8'))
  if (清候.sessions && 清候.sessions.c1) delete 清候.sessions.c1.计划候选
  fs.writeFileSync(st路径, JSON.stringify(清候, null, 2), 'utf8')
  假 = 测时('2026-12-19T19:00:00+08:00')
  const waitSeq = async (room, seq) => {
    for (let i = 0; i < 120; i += 1) {
      let 到 = false
      try { 到 = JSON.parse(fs.readFileSync(st路径, 'utf8')).sessions?.[room]?.报睡看过 === room + '\u001f' + seq } catch { 到 = false }
      if (到) return
      await 睡(40)
    }
  }
  start(c1, 2)
  c1.session.append('user', '我今晚最晚十一点睡，帮我记一下')
  const tw = await c1.tools.emo_daily_plan.execute({ 动作: '提意愿', 字段: '最晚入睡', 值: '23:00', 类型: '自身意愿' })
  const out2 = c1.session.append('assistant', '我今晚十点睡觉，晚安。')
  for (const cb of c1.turnStops) { try { cb({ turn: 2 }) } catch { /* ignore */ } }
  await waitSeq('c1', out2.seq)
  const 候2 = (JSON.parse(fs.readFileSync(st路径, 'utf8')).sessions?.c1?.计划候选) || []
  验('同轮工具写过计划：计划分句不再生成候选', tw.ok && !候2.some((x) => x.字段 === '希望入睡' && x.值 === '22:00'), JSON.stringify({ tw, 候2 }))

  // C. 唯一写入口 daily_plan（外部 Codex 路径）+ 外部钩子注入今日计划
  const 写入口 = await import(new URL('../lib/写入口.js', import.meta.url).href)
  for (let i = 0; i < 60; i += 1) {
    if (fs.existsSync(写入口.写入口token文件(dsh))) break
    await 睡(50)
  }
  await 睡(150)
  假 = 测时('2026-12-19T18:30:00+08:00')
  const w1 = await 写入口.发写请求({
    op: 'daily_plan', harness: 'codex', threadId: T1, turnId: 't1', callId: 'c-plan-1',
    args: { 动作: '提意愿', 字段: '希望起床', 值: '明早六点半', 类型: '自身意愿' },
  }, { 配置目录: dsh, 对象: '身份数据', 超时毫秒: 8000 })
  const w2 = await 写入口.发写请求({
    op: 'daily_plan', harness: 'codex', threadId: T1, turnId: 't1', callId: 'c-plan-1',
    args: { 动作: '提意愿', 字段: '希望起床', 值: '明早六点半', 类型: '自身意愿' },
  }, { 配置目录: dsh, 对象: '身份数据', 超时毫秒: 8000 })
  const C夜 = 每日计划.读每日计划('C').数据.计划['2026-12-19']
  验('写入口 daily_plan：Codex 线程提意愿写进卡 C', w1.ok && w1.result && w1.result.ok && (C夜.意愿 || []).some((x) => x.字段 === '希望起床' && x.值 === '06:30' && x.来源.会话 === 'codex:' + T1), JSON.stringify(w1))
  验('写入口 daily_plan：同调用号重投回原结果、不重复记', w2.ok && w2.result && w2.result.ok && (C夜.意愿 || []).filter((x) => x.字段 === '希望起床' && x.值 === '06:30').length === 1, JSON.stringify(w2))

  // 外部钩子（Codex UserPromptSubmit）：今日计划进入 additionalContext
  假 = 测时('2026-12-20T02:00:00+08:00')   // 让「刚报的睡」已过半小时：钩子里会先 wake_check 结算，再注入每日计划
  // 用异步 spawn：写入口服务跑在本进程里，spawnSync 会卡住事件循环、让钩子的 wake_check 超时
  const 跑钩子 = (输入) => new Promise((resolve) => {
    // 子进程不继承父进程的 Date.now 替身。固定到同一个目标夜，避免中午以后查到第二天。
    const 时钟 = 'data:text/javascript,' + encodeURIComponent('Date.now = () => ' + 假)
    const ch = spawn(process.execPath, ['--import', 时钟, path.join(根, 'bridge', 'codex-hook.mjs')], { env: { ...process.env, USERPROFILE: process.env.USERPROFILE, HOME: process.env.HOME }, windowsHide: true })
    let out = '', err = ''
    ch.stdout.on('data', (d) => { out += d })
    ch.stderr.on('data', (d) => { err += d })
    const 计时 = setTimeout(() => { try { ch.kill() } catch { /* ignore */ } }, 20000)
    ch.on('close', () => { clearTimeout(计时); resolve({ stdout: out, stderr: err }) })
    ch.stdin.end(输入)
  })
  const hook = await 跑钩子(JSON.stringify({ hook_event_name: 'UserPromptSubmit', session_id: T1, turn_id: 't-hook-1', prompt: '今晚几点睡', cwd: 根 }))
  let 钩出 = ''
  try { 钩出 = JSON.parse(String(hook.stdout || '{}')).hookSpecificOutput?.additionalContext || '' } catch { 钩出 = '' }
  验('Codex 钩子：先结算报睡、再注入当前今日计划（22:00 / 06:30）', /今日计划/.test(钩出) && /22:00/.test(钩出) && /06:30/.test(钩出) && !卡数据.读卡心情睡眠('C').数据.睡眠?.报睡, 钩出.slice(0, 600) + ' || 睡=' + JSON.stringify(卡数据.读卡心情睡眠('C').数据.睡眠))
} catch (e) {
  fail++
  console.log('✗ 测试抛错：' + ((e && e.stack) || e))
} finally {
  Date.now = 真now
}

console.log(fail ? ('✗ ' + fail + ' 项没过 / 通过 ' + pass) : ('全过 ' + pass + ' 项'))
process.exit(fail ? 1 : 0)
