// 测试：睡眠复核修复（2026-12-20）
//   ① 报睡识别分句：当下 / 计划 / 回顾 / 否定（析报睡）
//   ② 取消与心情：判定期间另一间取消，记录、事件、P/A 与「提前取消」一致（不再残留被叫醒惩罚；不再看 energyAt 猜）
//   ③ 固定起床：有效醒来时刻（01 点睡、07 点固定起、10 点才处理 → 记 6 小时，07–10 清醒）；07 点后才睡的不吃过期闹点
//   ④ 纠正：系统记错时她自己撤最近一觉（记录 / 睡债 / 心情回滚，第二回拒绝）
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
  卡: [{ id: 'A', 名: '甲' }, { id: 'D', 名: '丁' }],
  绑定: { s1: 'A', s3: 'A', d1: 'D' },
  绑定版本: 0, 会话版本: {},
}, null, 2), 'utf8')
fs.writeFileSync(path.join(emo, 'config.json'), JSON.stringify({
  注入: true, 自动变动播报: true, 节律时区: 'Asia/Shanghai', 不记睡眠会话: [],
  首次引导: false, 关系账: true, 关系进注入: false, 底色注入: false, 短期计划: false, 目标栈: false,
  景物注入: false, 记忆注入: false, 向量检索: false, 自动扩词: false,
}, null, 2), 'utf8')
fs.writeFileSync(path.join(dsh, 'fish-memory-config.json'), JSON.stringify({ 模式: 'session' }), 'utf8')

const 真now = Date.now
const 真fetch = globalThis.fetch
globalThis.fetch = () => { throw Error('offline') }
const 卡数据 = await import(new URL('../lib/卡数据.js', import.meta.url).href)
const 变动账 = await import(new URL('../lib/变动账.js', import.meta.url).href)
const 每日计划 = await import(new URL('../lib/每日计划.js', import.meta.url).href)
const 插件 = await import(new URL('../lib/index.js', import.meta.url).href)

let pass = 0, fail = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) pass++; else { fail++; console.log('✗ ' + 名 + '  ' + 详情) } }
const 睡 = (ms) => new Promise((r) => setTimeout(r, ms))
const H = 3600000
const TZ = 'Asia/Shanghai'

// ── 假 agent ──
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
const s1 = 造agent('s1'), s3 = 造agent('s3'), d1 = 造agent('d1')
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
插件.apply(ctx)
改动起点()

function 改动起点() {
  for (const [卡, 键] of [['A', 's3'], ['A', 's2'], ['D', 'd2'], ['D', 'd1']]) {
    try { 变动账.建起点(卡, 键, 卡 + '#0') } catch { /* ignore */ }
  }
}

const 卡睡 = (卡id) => 卡数据.读卡心情睡眠(卡id).数据.睡眠 || {}
const 卡全 = (卡id) => 卡数据.读卡心情睡眠(卡id).数据 || {}
const 事件们 = (卡id) => { const r = 变动账.读变动账(卡id); return (r.ok && !r.缺) ? r.账.条目 : [] }

try {
  await 睡(300)

  // ── ① 析报睡 ──
  const 旧now = Date.now
  Date.now = () => Date.parse('2026-12-19T18:00:00+08:00')
  const 析 = (t) => 插件.析报睡(t, '主人', TZ)
  验('析报睡：今晚九点睡觉 = 将来计划，不报睡', 析('我今晚九点睡觉。').入睡 === false && 析('我今晚九点睡觉。').计划.some((x) => x.字段 === '希望入睡' && x.时 === '21:00'))
  验('析报睡：打算十点再去睡 = 计划', 析('我打算十点再去睡。').入睡 === false)
  验('析报睡：明天要早点睡觉 = 计划', 析('明天要早点睡觉。').入睡 === false)
  验('析报睡：昨晚十点就睡了 = 回顾', 析('昨晚我十点就睡了。').入睡 === false && 析('昨晚我十点就睡了。').分句.some((x) => x.类 === '回顾'))
  验('析报睡：还不想去睡觉 = 否定', 析('我还不想去睡觉。').入睡 === false)
  验('析报睡：今天有点困 = 不报睡', 析('今天有点困。').入睡 === false)
  验('析报睡：我现在去睡了，晚安 = 当下报睡', 析('我现在去睡了，晚安。').入睡 === true)
  验('析报睡：去睡了 + 明早七点叫我 = 当下 + 起床计划', 析('我现在去睡了，明早七点叫我。').入睡 === true && 析('我现在去睡了，明早七点叫我。').起床计划?.时 === '07:00')
  验('析报睡：主人晚安 = 带称呼的道别，不报睡', 析('主人晚安。').入睡 === false)
  验('析报睡：一直没睡着，先不睡了 = 撤销没睡着', 析('我一直没睡着，先不睡了。').撤销没睡着 === true)
  验('析报睡：醒了，接下来不睡了 = 醒来、不作「没睡着」', 析('醒了，接下来不睡了。').醒来 === true && 析('醒了，接下来不睡了。').撤销没睡着 === false)
  Date.now = 旧now

  // ── ② 取消与心情（判定期间另一间取消；不同 energyAt 计时差不该有差别） ──
  const 跑取消 = async (计时差, early) => {
    const base = Date.parse('2026-12-20T02:00:00+08:00')
    const initial = base - 计时差
    Date.now = () => base
    // 清干净：卡级字段全部重置
    const 清 = { 报睡: base - H, 报睡段: 'sg-pending', 报睡工具: true, energy: 25, energyAt: initial, 睡眠记录: undefined, 昨睡: undefined, 昨晚: undefined, 睡债: undefined, 睡点们: undefined, 醒点们: undefined, 小睡: undefined, 惯性: undefined, 睡过: undefined, 醒于: undefined, 叫醒在: undefined, 上一觉: undefined, padAt: base, pad: { e: { P: 0, A: 0, D: 0 }, 强度: {}, 词: '', 余震: {} } }
    卡数据.写卡心情睡眠('A', 清, { 宿主: 'dsh', 会话: 's1' })
    const normal = async function* () { yield { type: 'text-delta', text: JSON.stringify({ desirability: 0.3, confidence: 90, reason: '看看海边的风景', agency: 'other', certainty: 0.95 }) } }
    ctx.llm.stream = normal
    const early前 = early ? await s3.tools.emo_sleep.execute({ 动作: '不睡了' }) : null
    const arrived = Promise.withResolvers(), go = Promise.withResolvers()
    ctx.llm.stream = async function* () { arrived.resolve(); await go.promise; yield* normal() }
    const turn = 100 + Math.floor(Math.random() * 1000)
    const start = (s, n) => { const e = s.session.append('turn', ''); e.type = 'turn/start'; e.data = { turn: n } }
    start(s1, turn)
    s1.session.append('user', '我们去看海吧（第' + turn + '次）')
    const out = s1.session.append('assistant', '好呀')
    for (const cb of s1.turnStops) { try { cb({ turn }) } catch { /* 别的钩子出错不影响 turn-stopping */ } }
    await Promise.race([arrived.promise, 睡(2500).then(() => { throw Error('没进入判定') })])
    const cancel = early前 || await s3.tools.emo_sleep.execute({ 动作: '不睡了' })
    go.resolve()
    for (let i = 0; i < 120; i += 1) {
      let 到 = false
      try { 到 = JSON.parse(fs.readFileSync(path.join(emo, 'state.json'), 'utf8')).sessions?.s1?.报睡看过 === 's1\u001f' + out.seq } catch { 到 = false }
      if (到) break
      await 睡(40)
    }
    const 全 = 卡全('A')
    return { 取消: cancel.ok, P: 全.心情?.pad?.e?.P, A: 全.心情?.pad?.e?.A, 记录: 卡睡('A').睡眠记录 || [], 事件: 事件们('A').filter((x) => x.类 === '睡眠').map((x) => x.动作) }
  }
  const 结们 = []
  结们.push(await 跑取消(0, true))                       // 对照：判定前就取消
  for (const 差 of [0, 1, H]) 结们.push(await 跑取消(差, false))
  const 基 = 结们[0]
  验('取消与心情：4 种计时序都只剩「不睡」、没有睡眠记录', 结们.every((x) => x.取消 && x.记录.length === 0 && x.事件.every((e) => e === '不睡' && x.事件.filter((y) => y === '不睡').length >= 1)), JSON.stringify(结们.map((x) => ({ P: x.P, A: x.A, 记录: x.记录.length, 事件: x.事件 }))))
  验('取消与心情：P/A 与「判定前取消」对照一致（没有残留惩罚）', 结们.every((x) => Math.abs(x.P - 基.P) < 1e-9 && Math.abs(x.A - 基.A) < 1e-9), JSON.stringify(结们.map((x) => ({ P: x.P, A: x.A }))))

  // ── ③ 固定起床 + 有效醒来时刻（卡 D） ──
  const 晚6 = Date.parse('2026-12-19T18:00:00+08:00')
  Date.now = () => 晚6
  const 固r = 每日计划.执行计划动作('D', { 动作: '提意愿', 字段: '固定起床', 值: '明早七点', 类型: '约定' }, { 会话: 'd1', 宿主: 'dsh', 说话人: '本地', 主人: true, 现在: 晚6, 时区: TZ })
  验('固定起床意愿写进卡 D', 固r.ok, JSON.stringify(固r))
  const 重置睡 = (报, 段) => 卡数据.写卡心情睡眠('D', {
    报睡: 报, 报睡段: 段, 报睡工具: true, energy: 40, energyAt: 报, 醒于: Date.parse('2026-12-19T18:00:00+08:00'),
    睡眠记录: [], 昨睡: undefined, 昨晚: undefined, 睡债: undefined, 睡点们: [], 醒点们: [], 小睡: undefined, 惯性: undefined, 睡过: undefined, 叫醒在: undefined, 上一觉: undefined,
    padAt: 报, pad: { e: { P: 0.2, A: 0, D: 0 }, 强度: {}, 词: '', 余震: {} },
  }, { 宿主: 'dsh', 会话: 'd1' })
  // 01:00 睡，固定 07:00 起，10:00 才处理
  const 睡起1 = Date.parse('2026-12-20T01:00:00+08:00')
  重置睡(睡起1, 'sg-fix')
  Date.now = () => Date.parse('2026-12-20T10:00:00+08:00')
  const 醒1 = await d1.tools.emo_sleep.execute({ 动作: '醒了' })
  const D1 = 卡全('D').睡眠
  const 段1 = (D1.睡眠记录 || [])[0] || {}
  验('固定起床：睡了 6 小时', 醒1.ok && /6 小时/.test(醒1.message) && 段1.止 - 段1.起 === 6 * H && 段1.段 === 'sg-fix', JSON.stringify({ 醒1, 段1 }))
  验('固定起床：醒于 07:00、energyAt 10:00（实际记录 / 处理时刻分开）', Number(D1.醒于) === Date.parse('2026-12-20T07:00:00+08:00') && Number(D1.energyAt) === Date.parse('2026-12-20T10:00:00+08:00'), JSON.stringify({ 醒于: D1.醒于, energyAt: D1.energyAt }))
  const 醒事 = 事件们('D').filter((x) => x.类 === '睡眠' && x.动作 === '醒').pop()
  验('固定起床：事件细节 醒来 07:00 / 固定起', 醒事 && 醒事.细节.醒来 === Date.parse('2026-12-20T07:00:00+08:00') && 醒事.细节.固定起 === true, JSON.stringify(醒事 && 醒事.细节))
  // 07:00 后才睡的新觉不吃过期闹点：08:00 睡 → 10:00 处理 = 2 小时
  重置睡(Date.parse('2026-12-20T08:00:00+08:00'), 'sg-late')
  const 醒2 = await d1.tools.emo_sleep.execute({ 动作: '醒了' })
  const 段2 = (卡全('D').睡眠.睡眠记录 || [])[0] || {}
  验('07 点后才入睡：不吃已过期的固定起床，按现在醒（2 小时）', 醒2.ok && /2 小时/.test(醒2.message) && 段2.止 - 段2.起 === 2 * H && !事件们('D').filter((x) => x.类 === '睡眠' && x.动作 === '醒').pop().细节.固定起, JSON.stringify({ 醒2, 段2 }))

  // ── ④ 纠正：04:00 提前醒来（被叫醒）→ 其实一直没睡着 → 纠正回滚最近一觉 ──
  const 睡起3 = Date.parse('2026-12-20T01:00:00+08:00')
  重置睡(睡起3, 'sg-wake')
  const P前 = 卡全('D').心情.pad.e.P
  Date.now = () => Date.parse('2026-12-20T04:00:00+08:00')
  const 醒3 = await d1.tools.emo_sleep.execute({ 动作: '醒了' })
  const D3 = 卡全('D')
  验('04 点被叫醒：记 3 小时、被叫醒惩罚加上', 醒3.ok && /3 小时/.test(醒3.message) && (D3.睡眠.睡眠记录 || []).length === 1 && Math.abs(D3.心情.pad.e.P - (P前 - 0.06)) < 1e-9 && Number(D3.睡眠.叫醒在) === Date.parse('2026-12-20T04:00:00+08:00'), JSON.stringify({ 醒3, P: D3.心情.pad.e.P, 叫醒在: D3.睡眠.叫醒在 }))
  const 纠1 = await d1.tools.emo_sleep.execute({ 动作: '纠正' })
  const D4 = 卡全('D')
  验('纠正：撤回最近一觉（记录空、昨睡没了、睡债恢复）', 纠1.ok && (D4.睡眠.睡眠记录 || []).length === 0 && !D4.睡眠.昨睡 && D4.睡眠.睡债 === undefined, JSON.stringify({ 纠1, 睡: D4.睡眠 }))
  验('纠正：被叫醒惩罚对称撤销一次、叫醒在清掉', Math.abs(D4.心情.pad.e.P - P前) < 1e-9 && !D4.睡眠.叫醒在, JSON.stringify({ P: D4.心情.pad.e.P, 叫醒在: D4.睡眠.叫醒在 }))
  const 纠事 = 事件们('D').filter((x) => x.类 === '睡眠' && x.动作 === '不睡').pop()
  验('纠正：发布「不睡（纠正）」事件', 纠事 && 纠事.细节.纠正 === true && 纠事.细节.睡眠段ID === 'sg-wake', JSON.stringify(纠事 && 纠事.细节))
  const 纠2 = await d1.tools.emo_sleep.execute({ 动作: '纠正' })
  验('纠正：第二回没有可撤的觉 → 拒绝', 纠2.ok === false, JSON.stringify(纠2))
} catch (e) {
  fail++
  console.log('✗ 测试抛错：' + ((e && e.stack) || e))
} finally {
  Date.now = 真now
  globalThis.fetch = 真fetch
}

console.log(fail ? ('✗ ' + fail + ' 项没过 / 通过 ' + pass) : ('全过 ' + pass + ' 项'))
process.exit(fail ? 1 : 0)
