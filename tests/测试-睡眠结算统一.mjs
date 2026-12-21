// 测试：睡眠结算前置修复（2026-12-19 · GPT 变动播报复核）
//   ① 卡级已接管的字段缺值不回退会话旧备份（同一觉不重复结算）
//      边界：卡级已清除（来源在、值不在）/ 有接管标记但无单字段来源 / 未认领（卡文件还没有）/ 卡文件损坏
//   ② 睡眠分类只有一份（判小睡）：午睡回执不叫「被叫醒」、白天续睡算夜睡（结算和记账一个口径）
//   ③ 关着睡眠的会话：DSH emo_sleep 也拒绝、不写本地报睡；注入预演走时钟不结算
import './_isolated.mjs'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const 根 = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dsh = process.env.DSH_HOME
const emo = path.join(dsh, 'emotion-memory')
const fish = path.join(dsh, 'fish-memory')
for (const d of [emo, fish, path.join(emo, '关系'), path.join(dsh, 'worlds', 'default')]) fs.mkdirSync(d, { recursive: true })

const 卡文件 = path.join(emo, '人设卡.json')
fs.writeFileSync(卡文件, JSON.stringify({
  卡: [{ id: 'A', 名: '甲' }, { id: 'C', 名: '丙' }, { id: 'D', 名: '丁' }, { id: 'E', 名: '戊' }, { id: 'F', 名: '己' }],
  绑定: { s1: 'A', s2: 'A', off: 'A', s5: 'C', s6: 'D', s7: 'E', s8: 'F' },
  绑定版本: 0,
}, null, 2), 'utf8')
fs.writeFileSync(path.join(dsh, 'fish-memory-config.json'), JSON.stringify({ 模式: 'session' }), 'utf8')
fs.writeFileSync(path.join(emo, 'config.json'), JSON.stringify({ 节律时区: 'Asia/Shanghai', 记忆门槛: 0.05, 不记睡眠会话: ['off'] }), 'utf8')

const 真now = Date.now
let 假 = Date.parse('2026-12-19T02:00:00+08:00')
Date.now = () => 假
const H = 3600000
const 状态 = path.join(emo, 'state.json')
const 读状态档 = () => JSON.parse(fs.readFileSync(状态, 'utf8'))
const 写状态 = (sessions) => fs.writeFileSync(状态, JSON.stringify({ sessions }, null, 2), 'utf8')
const 读JSON = (p) => JSON.parse(fs.readFileSync(p, 'utf8'))
const 字节 = (p) => fs.readFileSync(p, 'utf8')

// 旧会话本地都留着一份「报睡」备份（2026-10 之前按会话存的老数据）
写状态({
  s1: { 报睡: 假 - H, energy: 30, 醒于: 假 - H },
  s2: { energy: 30, 醒于: 假 - H },
  off: { energy: 30 },
  s5: { 报睡: 假 - H, energy: 30, 醒于: 假 - H },
  s6: { 报睡: 假 - H, energy: 30, 醒于: 假 - H },
  s7: { 报睡: 假 - H, energy: 30, 醒于: 假 - H },
  s8: { energy: 30, 醒于: 假 - H },
})

const 插件 = await import(new URL('../lib/index.js', import.meta.url).href)
const 卡数据 = await import(new URL('../lib/卡数据.js', import.meta.url).href)

const agents = new Map()
function 造agent(id) {
  const session = { id: 'session-' + id, snapshotEvents: () => [] }
  const tools = {}
  const agent = {
    session, options: {},
    ctx: {
      on() {},
      systemPrompt: { section() { return () => {} }, context() { return () => {} } },
      tools: { register(t) { tools[t.name] = t; return () => {} } },
    },
    tools,
  }
  agents.set('session-' + id, agent)
  return agent
}
const 会 = {}
for (const id of ['s1', 's2', 's5', 's6', 's7', 's8', 'off']) 会[id] = 造agent(id)
const ctx = {
  get: (k) => (k === 'connection' ? { requestRejection: () => null } : null),
  webServer: { register() { return () => {} } },
  tools: { register() { return () => {} } },
  agents: { list: () => [...agents.values()], get: (id) => agents.get(id) || null },
  sessions: { get: (id) => (agents.get(id) || {}).session || null },
  sessionTitle: { get: () => null },
  effect: (cb, title) => { if (!title || title.includes('挂载注入')) cb() },
  on: () => {}, interval: () => {},
  llm: { async *stream() { throw Error('not allowed') } },
}
const 插件实例 = 插件.apply(ctx)
const 睡 = (id, 动作) => 会[id].tools.emo_sleep.execute({ 动作 })
const 卡睡 = (卡id) => 卡数据.读卡心情睡眠(卡id).数据.睡眠 || {}
const 睡眠数 = (卡id) => (Array.isArray(卡睡(卡id).睡眠记录) ? 卡睡(卡id).睡眠记录.length : 0)

let pass = 0, fail = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) pass++; else { fail++; console.log('✗ ' + 名 + '  ' + 详情) } }

try {
  // ── ① 卡级已清除的字段不回退旧会话备份 ──
  卡数据.写卡心情睡眠('A', { 报睡: 假 - H, energy: 30 }, { 宿主: 'dsh', 会话: 's1' })
  const r2 = await 睡('s2', '醒了')
  验('s2 醒来正常结算一次', Boolean(r2 && r2.ok && 睡眠数('A') === 1 && Number(卡睡('A').energy) === 38 && 卡睡('A').报睡 === undefined), JSON.stringify({ r2, 睡: 卡睡('A') }))
  const 快前 = { 数: 睡眠数('A'), 能: Number(卡睡('A').energy) }
  const r1a = await 睡('s1', '醒了')
  const r1b = await 睡('s1', '醒了')
  验('旧会话 s1 读不到已清除的报睡：连醒两次不再加觉/加精力',
    Boolean(r1a && r1a.ok && r1b && r1b.ok && 睡眠数('A') === 快前.数 && Number(卡睡('A').energy) === 快前.能),
    JSON.stringify({ r1a, r1b, 数: 睡眠数('A'), 能: 卡睡('A').energy }))

  // 未认领（卡文件还不存在）：老会话本地报睡照旧能用
  const r5 = await 睡('s5', '醒了')
  验('未认领的卡（没有卡级文件）：会话本地旧报睡照旧结算',
    Boolean(r5 && r5.ok && 睡眠数('C') === 1 && Number(卡睡('C').energy) === 38), JSON.stringify({ r5, 睡: 卡睡('C') }))

  // 有接管标记、但没有这个字段的来源记录：缺值同样不回退
  fs.mkdirSync(卡数据.卡数据目录('D'), { recursive: true })
  fs.writeFileSync(卡数据.心情睡眠文件('D'), JSON.stringify({
    版本: 1, 心情: {},
    睡眠: { energy: 30 },
    来源: { energy: { 宿主: 'dsh', 会话: 'x' } },
    接管: { 睡眠: true },
  }, null, 2), 'utf8')
  const D前 = 字节(卡数据.心情睡眠文件('D'))
  const r6 = await 睡('s6', '醒了')
  验('接管标记在：没有单字段来源的缺值也不回退本地报睡',
    Boolean(r6 && r6.ok && 睡眠数('D') === 0 && Number(卡睡('D').energy) === 30 && 字节(卡数据.心情睡眠文件('D')) === D前),
    JSON.stringify({ r6, 睡: 卡睡('D') }))

  // 卡文件损坏：这次不用本地备份，也不写回坏卡
  fs.mkdirSync(卡数据.卡数据目录('E'), { recursive: true })
  fs.writeFileSync(卡数据.心情睡眠文件('E'), '{坏掉的 JSON', 'utf8')
  const E前 = 字节(卡数据.心情睡眠文件('E'))
  const r7a = await 睡('s7', '醒了')
  const r7b = await 睡('s7', '去睡了')
  验('坏卡：醒来不拿本地备份结算', Boolean(r7a && r7a.ok && !r7a.message.includes('记下了')), JSON.stringify(r7a))
  验('坏卡：去睡报没写进去（不退回本地）', Boolean(r7b && r7b.ok === false), JSON.stringify(r7b))
  验('坏卡：卡文件原样没动、本地旧备份也没被删',
    字节(卡数据.心情睡眠文件('E')) === E前 && 读状态档().sessions.s7 && 读状态档().sessions.s7.报睡 === 假 - H,
    JSON.stringify({ 卡: 字节(卡数据.心情睡眠文件('E')), 本地报睡: 读状态档().sessions.s7 && 读状态档().sessions.s7.报睡 }))

  // ── ② 分类只用一份 ──
  假 = Date.parse('2026-12-19T13:15:00+08:00')
  const 午报 = 假 - H
  卡数据.写卡心情睡眠('F', { 报睡: 午报, 睡点们: [], 醒点们: [], energy: 30 }, { 宿主: 'dsh', 会话: 's8' })
  const r8 = await 睡('s8', '醒了')
  验('午睡回执不叫「被叫醒」', Boolean(r8 && r8.ok && r8.message.includes('小睡') && !r8.message.includes('被叫醒')), JSON.stringify(r8))
  验('午睡真的记成小睡、没设叫醒在', Boolean(卡睡('F').小睡 && 卡睡('F').叫醒在 === undefined), JSON.stringify({ 小睡: 卡睡('F').小睡, 叫醒在: 卡睡('F').叫醒在 }))

  const 续 = { 报睡: 午报, 续睡: true }
  const 续r = 插件.结算报睡(续, 假, { 节律时区: 'Asia/Shanghai' })
  验('白天「继续睡」：结算不算小睡（和记一觉同一口径）',
    Boolean(续r && 续r.小睡 === false && 续r.被叫醒 === true && 续.小睡 === undefined && 续.昨睡),
    JSON.stringify({ 续r, 小睡: 续.小睡, 昨睡: Boolean(续.昨睡) }))

  const 午2 = { 报睡: 午报, 睡点们: [], 醒点们: [] }
  const 午r = 插件.结算报睡(午2, 假, { 节律时区: 'Asia/Shanghai' })
  验('午睡结算给出 小睡=true / 被叫醒=false', Boolean(午r && 午r.小睡 === true && 午r.被叫醒 === false), JSON.stringify(午r))

  const 夜醒时 = Date.parse('2026-12-20T04:00:00+08:00')
  const 夜醒 = { 报睡: 夜醒时 - 2 * H, 睡点们: [], 醒点们: [], energyAt: 夜醒时 - 2 * H }
  const 夜r = 插件.结算报睡(夜醒, 夜醒时, { 节律时区: 'Asia/Shanghai' })
  验('夜里睡 2 小时：小睡=false / 被叫醒=true / 记了叫醒在',
    Boolean(夜r && 夜r.小睡 === false && 夜r.被叫醒 === true && 夜醒.叫醒在), JSON.stringify(夜r))
  验('真正结算记下这一觉时，精力计时（energyAt）推进到醒来时刻', 夜醒.energyAt === 夜醒时, String(夜醒.energyAt))

  // 未满半小时作废的那次不算结算：不动 energyAt
  const 早报时 = Date.parse('2026-12-20T04:00:00+08:00')
  const 早 = { 报睡: 早报时, energyAt: 早报时 - 5 * H }
  const 早r = 插件.结算报睡(早, 早报时 + 20 * 60000, {})
  验('作废（不到半小时）不推进 energyAt', Boolean(早r && 早r.作废 && 早.energyAt === 早报时 - 5 * H), JSON.stringify({ r: 早r, energyAt: 早.energyAt }))

  // ── ③ 关着睡眠的会话 ──
  const A前 = 字节(卡数据.心情睡眠文件('A'))
  const rOff = await 睡('off', '去睡了')
  验('关着睡眠：DSH emo_sleep 也拒绝', Boolean(rOff && rOff.ok === false), JSON.stringify(rOff))
  验('关着睡眠：不写本地报睡、不碰卡级',
    !读状态档().sessions.off.报睡 && 字节(卡数据.心情睡眠文件('A')) === A前,
    JSON.stringify({ 本地: 读状态档().sessions.off.报睡 }))

  // 注入预演（走时钟）：记睡眠=false 不结算
  const 预 = { 报睡: 假 - H, energy: 30 }
  插件.走时钟(预, { 记睡眠: false })
  验('走时钟 记睡眠=false：不结算、报睡留着', 预.报睡 !== undefined && !预.昨睡, JSON.stringify({ 报睡: 预.报睡, 昨睡: Boolean(预.昨睡) }))

  // 判小睡导出成同一份
  验('判小睡导出：午睡 true / 续睡 false',
    插件.判小睡({ 睡点们: [], 醒点们: [] }, 午报, 1, 'Asia/Shanghai') === true &&
    插件.判小睡({ 睡点们: [], 醒点们: [], 续睡: true }, 午报, 1, 'Asia/Shanghai') === false)

  // ── ④ 二次复核（2026-12-19）：重复「去睡了」保留第一次；有效取消推进 energyAt ──
  const 变账 = await import(new URL('../lib/变动账.js', import.meta.url).href)
  const F条数 = () => { const r = 变账.读变动账('F'); return r.ok && !r.缺 ? r.账.条目.length : 0 }
  卡数据.写卡心情睡眠('F', { energyAt: 假 - H }, { 宿主: 'dsh', 会话: 's8' })
  const r睡1 = await 睡('s8', '去睡了')
  const 段F = 卡睡('F').报睡段
  const 睡点F = 卡睡('F').报睡
  const 条数1 = F条数()
  const r睡2 = await 睡('s8', '去睡了')
  验('已在睡时再说去睡：保留第一次的入睡时间与睡眠段、不多发事件',
    Boolean(r睡1 && r睡1.ok && r睡2 && r睡2.ok && 段F && 卡睡('F').报睡段 === 段F && 卡睡('F').报睡 === 睡点F && F条数() === 条数1),
    JSON.stringify({ r1: r睡1, r2: r睡2, 段: 卡睡('F').报睡段, 旧段: 段F, 条: F条数(), 旧条: 条数1 }))
  const r不睡 = await 睡('s8', '不睡了')
  验('「不睡了」有效取消：报睡清掉、精力计时推进到取消时刻', Boolean(r不睡 && r不睡.ok && 卡睡('F').报睡 === undefined && Number(卡睡('F').energyAt) === 假), JSON.stringify({ r: r不睡, energyAt: 卡睡('F').energyAt }))
} catch (e) {
  fail++
  console.log('✗ 测试抛错：' + ((e && e.stack) || e))
} finally {
  Date.now = 真now
}

console.log(fail ? ('✗ ' + fail + ' 项没过 / 通过 ' + pass) : ('全过 ' + pass + ' 项'))
// 假 ctx 上挂的定时器不会被内核清掉：这里直接退出，别让测试进程挂着
process.exit(fail ? 1 : 0)
