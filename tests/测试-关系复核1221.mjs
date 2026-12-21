// 测试：GPT 组合再复核（2026-12-21 晚）第 1、2 项 —— 关系账读取失败 / 并发写入不丢人
//   node tests/测试-关系复核1221.mjs
//   ① 读关系账失败一次 / 持续失败：不拿空表兜底结算，三张卡都还在、待结算保留；恢复后重试只加一次；
//   ② 诊断（模块级状态）真能写进 diag.log；
//   ③ 存储层修订号：旧快照带 期望修订 写回 → 冲突拒写；锁内 改卡关系 保留双方；
//   ④ 未了工具结算与另一次写交错：新人物 + 兑现都保留，不重复加。
import assert from 'node:assert'
import fs from 'node:fs'
import path from 'node:path'
import { registerHooks } from 'node:module'
import { pathToFileURL } from 'node:url'

const { 临时家 } = await import('./_isolated.mjs')
const emo = path.join(临时家, '.dsh', 'emotion-memory')
fs.mkdirSync(emo, { recursive: true })
fs.writeFileSync(path.join(emo, '人设卡.json'), JSON.stringify({ 卡: [{ id: 'A', 名: '甲' }], 绑定: { one: 'A' } }))
const src = new URL('../lib/index.js', import.meta.url).href
const hook = registerHooks({
  load(u, c, next) {
    const m = next(u, c)
    if (u !== src) return m
    return { ...m, source: String(m.source) + '\nexport { 配置, 工具_未了, 存未了, 读未了全, 读关系表全, 取关系读错, 取关系写错, 会话卡id, 记关联错, 核实承诺线索, 复核承诺结算, 读记忆, 判定用未了, 绑定可信未了 };\n' }
  },
})
const p = await import(src)
hook.deregister()
const 卡 = await import(new URL('../lib/卡数据.js', import.meta.url))
const 书 = await import(new URL('../lib/关系存储.js', import.meta.url))

let pass = 0, fail = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) { pass += 1; console.log('✓ ' + 名) } else { fail += 1; console.log('✗ ' + 名 + '  ' + 详情) } }
const day = 86400000
const now = Date.now()
Object.assign(p.配置, { 主人名字: '主人', 不记关系会话: [] })
const 人表 = () => ({ 主人: { 编号: 'owner', 信: 0.7, 次: 8 }, 阿明: { 编号: 'a', 信: 0.5, 次: 4 }, 小红: { 编号: 'b', 信: 0.5, 次: 2 } })
const set = (t = 人表()) => assert(卡.写卡关系('A', t).ok)
const get = () => 卡.读卡关系('A').关系
const 记录 = () => p.读未了全('one').表
const 设记录 = (arr) => assert(p.存未了('one', arr))
const tool = (args) => p.工具_未了('one', args)
const 逾期 = (more = {}) => ({ id: 'tt1', 事: '看视频', 状态: '待', 欠方: '对方', 谁: '阿明', 谁编号: 'a', 人设卡: 'A', 期限: now - 2 * day, 在意: 1, ...more })
function 干扰读取(n, fn) {
  const 原 = fs.readFileSync
  let 命中 = 0
  fs.readFileSync = function (f, ...args) {
    if (f === 卡.关系文件('A') && ++命中 <= n) throw Object.assign(new Error('isolated test EBUSY'), { code: 'EBUSY' })
    return 原.call(this, f, ...args)
  }
  try { return [fn(), 命中] } finally { fs.readFileSync = 原 }
}

// ① 读失败：不兜底成主人、不覆盖整张表
set(); 设记录([])
const 加 = tool({ action: 'add', 事: '看视频', 欠方: '对方', 谁: '阿明', 在意: 1 })
assert(加.ok, 加.message)
const id = 记录()[0].id
{
  const [r] = 干扰读取(1, () => tool({ action: '完', id, 事: '看视频' }))
  const 当时读错 = p.取关系读错('one')
  const t = get()
  验('读失败一次：这次没结算成功', r.ok === false)
  验('读失败一次：三张卡都在、信任不变', Object.keys(t).join(',') === '主人,阿明,小红' && t.阿明.信 === 0.5, JSON.stringify({ 人: Object.keys(t), 信: t.阿明?.信 }))
  验('读失败一次：待结算留在未了上', 记录()[0].待结算 === '兑现', JSON.stringify(记录()[0]))
  验('读失败一次：读错诊断可见', Boolean(当时读错), JSON.stringify({ 读错: 当时读错, 写错: p.取关系写错('one') }))
  // 恢复后重试：只加一次
  const r1 = tool({ action: '完', id, 事: '看视频' })
  const r2 = tool({ action: '完', id, 事: '看视频' })
  const t2 = get()
  验('恢复后重试：加一次、三张卡都在', r1.ok && r2.ok && Object.keys(t2).join(',') === '主人,阿明,小红' && t2.阿明.信 === 0.52 && !记录()[0].待结算, JSON.stringify({ r1: r1.ok, r2: r2.ok, 信: t2.阿明?.信, 待: 记录()[0].待结算 }))
}
{
  set(); 设记录([])
  tool({ action: 'add', 事: '看视频', 欠方: '对方', 谁: '阿明', 在意: 1 })
  const id2 = 记录()[0].id
  const [r] = 干扰读取(Infinity, () => tool({ action: '完', id: id2, 事: '看视频' }))
  验('持续读失败：不结算、不丢人、待结算保留', r.ok === false && Object.keys(get()).join(',') === '主人,阿明,小红' && get().阿明.信 === 0.5 && 记录()[0].待结算 === '兑现', JSON.stringify({ r, 人: Object.keys(get()), 信: get().阿明?.信, 条: 记录()[0] }))
}
{
  // ② 诊断（模块级状态在顶层后真能写）
  p.记关联错('isolated-test-only')
  const 日志 = fs.readFileSync(path.join(emo, 'diag.log'), 'utf8')
  验('联想诊断写入 diag.log', 日志.includes('isolated-test-only'))
}
{
  // ③ 存储层修订号 + 冲突拒写 + 锁内读-改-写
  set()
  const x = 卡.读卡关系('A').关系
  const v0 = 卡.读卡关系('A').修订
  const first = 卡.写卡关系('A', { ...x, 小青: { 编号: 'c', 信: 0.38 } }, {}, { 期望修订: v0 })
  const second = 卡.写卡关系('A', { ...x, 主人: { ...x.主人, 看法: '旧快照写的' } }, {}, { 期望修订: v0 })
  验('旧快照带期望修订写回：冲突拒写', first.ok && second.ok === false && second.冲突 === true && Boolean(get().小青) && !get().主人.看法, JSON.stringify({ 一: first.ok, 二: second.ok, 人: Object.keys(get()) }))
  const 改 = 卡.改卡关系('A', (表) => { 表.主人 = { ...表.主人, 看法: '锁内改的' }; return { 写: true } })
  验('锁内读-改-写：两边都保留', 改.ok && Boolean(get().小青) && get().主人.看法 === '锁内改的' && get().阿明 && get().小红)
  // 关系书（没绑卡的会话）也同样有修订号
  const b = 书.读关系书('无卡甲', { 默认: '' })
  const w1 = 书.写关系书('无卡甲', { 关系: { 甲: { 亲: 0.5 } } }, { 默认: '' })
  const w旧 = 书.写关系书('无卡甲', { 关系: { 乙: { 亲: 0.2 } } }, { 默认: '', 期望修订: b.修订 })
  const w1后 = 书.读关系书('无卡甲', { 默认: '' })
  const w新 = 书.写关系书('无卡甲', { 关系: { ...w1后.关系, 乙: { 亲: 0.2 } } }, { 默认: '', 期望修订: w1后.修订 })
  验('关系书带期望修订：旧版本拒写、新版本放行', w旧.ok === false && w旧.冲突 === true && w新.ok === true && Boolean(书.读关系书('无卡甲', { 默认: '' }).关系.甲) && Boolean(书.读关系书('无卡甲', { 默认: '' }).关系.乙), JSON.stringify({ b: b.修订, w1, w旧, w新 }))
}
{
  // ④ 未了工具结算与另一次写交错：新人物 + 兑现都保留
  set(); 设记录([])
  tool({ action: 'add', 事: '看视频', 欠方: '对方', 谁: '阿明', 在意: 1 })
  const xid = 记录()[0].id
  const origRead = fs.readFileSync
  let 插入 = false, 另写, 主写
  try {
    fs.readFileSync = function (f, ...args) {
      const b = origRead.call(this, f, ...args)
      if (!插入 && f === 卡.关系文件('A')) {
        插入 = true
        另写 = 卡.写卡关系('A', { ...卡.读卡关系('A').关系, 小青: { 编号: 'c', 信: 0.38 } })
      }
      return b
    }
    主写 = tool({ action: '完', id: xid, 事: '看视频' })
  } finally { fs.readFileSync = origRead }
  验('交错写入：新人物和兑现都保留', 另写.ok && 主写.ok && Boolean(get().小青) && get().阿明.信 === 0.52, JSON.stringify({ 另: 另写.ok, 主: 主写.ok, 人: Object.keys(get()), 信: get().阿明?.信 }))
}
// ── 第 3 项：省略「谁」只在已确认是主人的语境里才记到主人名下 ──
{
  set(); 设记录([])
  tool({ action: 'add', 事: '带书', 欠方: '对方', 期限: '2020-01-01', 在意: 1 })
  const 条0 = 记录()[0]
  验('省略谁（未确认）：创建时不记到主人名下', Boolean(条0) && !条0.谁 && !条0.谁编号, JSON.stringify(条0))
  const 完0 = tool({ action: '完', id: 条0.id, 事: '带书' })
  验('省略谁（未确认）：标完不扣任何人、报待核对', 完0.ok === false && /没写清是谁答应/.test(完0.message) && get().主人.信 === 0.7 && get().阿明.信 === 0.5, JSON.stringify(完0))
  set(); 设记录([])
  const 加主 = p.工具_未了('one', { action: 'add', 事: '带书', 欠方: '对方', 在意: 1 }, { 主人已确认: true })
  const 条主 = 记录()[0]
  验('省略谁（已确认主人）：创建时记到主人名下并固定编号', 加主.ok && 条主.谁 === '主人' && 条主.谁编号 === 'owner', JSON.stringify(条主))
  const 完主 = tool({ action: '完', id: 条主.id, 事: '带书' })
  验('已确认主人的：兑现给主人加 0.02', 完主.ok && get().主人.信 === 0.72 && get().阿明.信 === 0.5, JSON.stringify({ 完主, 信: get().主人?.信 }))
}
// ── 第 4 项：合并后换名重投同文 / 同约定 / 同欠方不重复 ──
{
  set({ 阿明: { 编号: 'a', 信: 0.5, 亲: 0.6, 次: 4 }, 小红: { 编号: 'b', 信: 0.5, 亲: 0.4, 次: 1 }, 主人: { 编号: 'owner', 信: 0.7, 次: 8 } })
  设记录([])
  const 甲 = tool({ action: 'add', 事: '看视频', 欠方: '对方', 谁: '小红', 约定ID: 'yd-1234', 期限: '1天后', 在意: 1 })
  assert(甲.ok, 甲.message)
  const 人 = await import(new URL('../lib/关系.js', import.meta.url))
  const 并 = 人.并两条(get(), '阿明', '小红', '确认是同一个人')
  assert(并 && 并.表, '并两条失败')
  assert(卡.写卡关系('A', 并.表).ok)
  const 乙 = tool({ action: 'add', 事: '看视频', 欠方: '对方', 谁: '阿明', 约定ID: 'yd-1234', 期限: '1天后', 在意: 1 })
  验('合并后换名重投：算同一件事、不新增第二条', 乙.ok && /已经在清单里/.test(乙.message) && 记录().length === 1, JSON.stringify({ 乙, 条: 记录() }))
  const 条4 = 记录()[0]
  条4.期限 = now - 2 * day
  设记录(记录())
  const 完4 = tool({ action: '完', id: 条4.id, 事: '看视频' })
  const 二次 = tool({ action: '完', id: 条4.id, 事: '看视频' })
  验('合并后同一承诺只结算一次（0.5→0.52 兑现只加一次）', 完4.ok && 二次.ok && get().阿明.信 === 0.52 && !get().小红, JSON.stringify({ 完4, 信: get().阿明?.信 }))
}
// ── 第 8 项：兑现是加分不动「扣过量」；关系关着照常记完不结算；不存在的日期拒绝 ──
{
  set(); 设记录([])
  tool({ action: 'add', 事: '看视频', 欠方: '对方', 谁: '阿明', 在意: 1 })
  const 条8 = 记录()[0]
  const r = tool({ action: '完', id: 条8.id, 事: '看视频' })
  const 完条 = 记录()[0]
  验('普通兑现：加分另记、不写扣过量', r.ok && get().阿明.信 === 0.52 && 完条.扣过量 === undefined && 完条.兑回 === 0.02, JSON.stringify({ 信: get().阿明?.信, 条: 完条 }))
  set(); 设记录([])
  p.配置.不记关系会话 = ['one', 'session-one']
  const 关加 = tool({ action: 'add', 事: '看视频', 欠方: '对方', 谁: '阿明', 在意: 1 })
  const 关完 = tool({ action: '完', id: 记录()[0].id, 事: '看视频' })
  const 关条 = 记录()[0]
  p.配置.不记关系会话 = []
  验('关系关着：未了照常记完、不挂待结算、不报认不准', 关加.ok && 关完.ok && /关着/.test(关完.message) && 关条.状态 === '完' && !关条.待结算 && get().阿明.信 === 0.5, JSON.stringify({ 关完, 关条 }))
  set(); 设记录([])
  const 假 = tool({ action: 'add', 事: '看视频', 欠方: '对方', 谁: '阿明', 期限: '2027-02-30' })
  验('不存在的日期 2027-02-30 拒绝并明确提示', 假.ok === false && /期限/.test(假.message) && 记录().length === 0, JSON.stringify(假))
}
// ── 第 7 节边界：预警同笔补约定号、多通知取最早、到期后预警系数 1、编号与谁/事冲突拒绝 ──
{
  set(); 设记录([逾期({ 约定ID: undefined, 期限: now + day, 预警: false, 预警时间: undefined })])
  const r = tool({ action: 'add', 事: '看视频', 欠方: '对方', 谁: '阿明', 约定ID: 'yd-0001', 预警: '是' })
  const 条7 = 记录()[0]
  验('旧未了无约定号：同文补预警同一笔补上约定号', r.ok && 条7.约定ID === 'yd-0001' && 条7.预警 === true && Number(条7.预警时间) >= now, JSON.stringify(条7))

  set(); 设记录([逾期({ 期限: now + day, 预警: true, 预警时间: now - 6 * day })])
  const 人7 = await import(new URL('../lib/关系.js', import.meta.url))
  const 折前 = 人7.预警折扣(记录()[0])
  const 再告 = tool({ action: 'add', 事: '看视频', 欠方: '对方', 谁: '阿明', 预警: '是' })
  const 条7b = 记录()[0]
  const 近4 = (a, b) => Math.abs(Number(a) - Number(b)) < 1e-9
  验('提前七天预警、提前一天再告知：两次通知都留着、系数仍按最早一次 0.45', 再告.ok && 近4(折前, 0.45) && 近4(人7.预警折扣(条7b), 0.45) && Array.isArray(条7b.预警通知) && 条7b.预警通知.length === 2, JSON.stringify({ 折前, 后: 人7.预警折扣(条7b), 通知: 条7b.预警通知 }))

  set(); 设记录([逾期({ 期限: now - 3600000, 预警: false, 预警时间: undefined })])
  tool({ action: 'add', 事: '看视频', 欠方: '对方', 谁: '阿明', 预警: '是' })
  验('到期后才补预警：系数 1（到点也是 1），不再用 0.65', 人7.预警折扣(记录()[0]) === 1 && 人7.预警折扣({ 预警: true, 期限: now, 预警时间: now }) === 1 && 人7.预警折扣({ 预警: true }) === 0.65, JSON.stringify(人7.预警折扣(记录()[0])))

  set(); 设记录([逾期({ 约定ID: 'yd-1111', 期限: now + day })])
  const 冲 = tool({ action: 'add', 事: '画画', 欠方: '对方', 谁: '小红', 预警: '是', 约定ID: 'yd-1111', id: 'tt1' })
  验('指定未了编号但谁与事都冲突：拒绝、不标预警', 冲.ok === false && !记录()[0].预警, JSON.stringify(冲))
  const 换词 = tool({ action: 'add', 事: '一起看视频', 欠方: '对方', 谁: '阿明', 预警: '是', 约定ID: 'yd-1111' })
  验('仅换措辞没给编号：列候选、不新建第二条', 换词.ok === false && /文字相近/.test(换词.message) && 记录().length === 1 && !记录()[0].预警, JSON.stringify(换词))
}
// ── 第 5 项：景物衰减不足半天跳过；同一时刻重复扫不重复退 ──
{
  const 景 = await import(new URL('../lib/景物.js', import.meta.url))
  const t0 = now
  const 表 = 景.写景物({}, '海边小屋', { 好恶: 0.9, 类: '场景' }, t0 - 8 * 3600000).表
  const 一 = 景.扫景物(表, t0, {})
  const 二 = 景.扫景物(一.表, t0, {})
  验('景物不到半天：不改分数、不动更新时间', 一.表.海边小屋.好恶 === 0.9 && 一.动过 === false && 二.表.海边小屋.好恶 === 0.9 && 二.表.海边小屋.更新 === 表.海边小屋.更新, JSON.stringify({ 一: 一.表.海边小屋, 动: 一.动过 }))
  const 三 = 景.扫景物(表, t0 + day, {})
  const 四 = 景.扫景物(三.表, t0 + day, {})
  验('景物过了一天：退一次并刷新时间，同一时刻再扫不再退', 三.表.海边小屋.好恶 < 0.9 && 三.表.海边小屋.更新 !== 表.海边小屋.更新 && 四.表.海边小屋.好恶 === 三.表.海边小屋.好恶, JSON.stringify({ 三: 三.表.海边小屋.好恶, 四: 四.表.海边小屋.好恶 }))
}

// ── 方案三 v0.1 第一步：预警通知历史（来源会话 / 序号 / 发言时间 / 人物编号）+ 承诺版本 ──
{
  set(); 设记录([])
  const r1 = p.工具_未了('one', { action: 'add', 事: '看视频', 欠方: '对方', 谁: '阿明', 期限: '3天后', 预警: '是', 在意: 1 }, { 会话: 'one', 坐标: { seq: 42, at: now - 5000 } })
  const 条n = 记录()[0]
  验('预警通知带来源会话/序号/发言时间/人物编号，承诺版本 1', r1.ok && 条n.承诺版本 === 1 && Array.isArray(条n.预警通知) && 条n.预警通知.length === 1 && 条n.预警通知[0].会话 === 'one' && 条n.预警通知[0].序号 === 42 && 条n.预警通知[0].时 === now - 5000 && 条n.预警时间 === now - 5000 && 条n.预警通知[0].人物编号 === 'a' && 条n.预警通知[0].有效 === true, JSON.stringify(条n))
  p.工具_未了('one', { action: 'add', 事: '看视频', 欠方: '对方', 谁: '阿明', 预警: '是', id: 条n.id }, { 会话: 'one', 坐标: { seq: 42, at: now - 5000 } })
  验('同一序号重投：预警通知不重复', 记录()[0].预警通知.length === 1, JSON.stringify(记录()[0].预警通知))
  const r3 = tool({ action: 'add', 事: '看视频', 欠方: '对方', 谁: '阿明', 预警: '是', id: 条n.id })
  const 条n2 = 记录()[0]
  验('再告知：通知 +1、最早预警时间不变、最近通知往后', r3.ok && 条n2.预警通知.length === 2 && 条n2.预警时间 === now - 5000 && Number(条n2.预警最近) >= now, JSON.stringify(条n2.预警通知))
}

// ── 方案三 v0.1 第二步：核实回忆（判定模型只给线索，程序回查原话与说话人后写进未了）──
{
  const 忆后 = await import(new URL('../lib/记忆后端.js', import.meta.url))
  set(); 设记录([])
  tool({ action: 'add', 事: '看视频', 欠方: '对方', 谁: '主人', 在意: 1, 期限: '3天后' })
  const 条a = 记录()[0]
  const 发言时0 = now - 2 * day
  const 原话0 = '后天可能来不了，说不定要加班'
  const 忆条 = 忆后.写入一条记忆('one', { text: '主人说后天可能来不了', at: 发言时0, 原话: 原话0, ref: { session: 'one', seq: 77 } })
  assert(忆条 && 忆条.id, '写入测试记忆失败')
  const 假agent = { session: { snapshotEvents: () => [{ type: 'user/message', seq: 77, time: 发言时0, payload: { text: 原话0, source: { kind: 'user' } } }] } }
  const 想起来 = { 命中: true, 候选: [{ id: 忆条.id, 命中: true }] }
  const r = p.核实承诺线索('one', 假agent, 想起来, { confidence: 80, 承诺线索: [{ 记忆: 忆条.id, 未了: '看视频', 理由: '主人说过可能来不了' }] }, now)
  const 条b = 记录()[0]
  验('核实回忆：原话 ✓ → 写进未了预警（来源回忆 / 记忆编号 / 真实发言时间）', r === 1 && 条b.预警 === true && 条b.预警时间 === 发言时0 && Array.isArray(条b.预警通知) && 条b.预警通知.some((n) => n.来源 === '回忆' && n.记忆 === 忆条.id && n.序号 === 77 && n.时 === 发言时0), JSON.stringify(条b))
  // 同一条原话重投：不重复记
  p.核实承诺线索('one', 假agent, 想起来, { confidence: 80, 承诺线索: [{ 记忆: 忆条.id, 未了: '看视频', 理由: '主人说过可能来不了' }] }, now + 10)
  验('核实回忆重投：同一条原话不重复记', 记录()[0].预警通知.filter((n) => n.来源 === '回忆').length === 1, JSON.stringify(记录()[0].预警通知))
  // 没在本轮命中的候选不能当依据
  const r2 = p.核实承诺线索('one', 假agent, { 命中: true, 候选: [{ id: 忆条.id, 命中: false }] }, { confidence: 80, 承诺线索: [{ 记忆: 忆条.id, 未了: '看视频' }] }, now + 20)
  验('没命中的候选不采信', r2 === 0)
  // 已被取代的旧记忆不能单独支持结论
  const 库r = p.读记忆('one')
  const 原条 = (库r.条目 || []).find((m) => m.id === 忆条.id)
  if (原条) 原条.已被取代 = { 被谁: 'new', 为什么: '测试' }
  const r3 = p.核实承诺线索('one', 假agent, 想起来, { confidence: 80, 承诺线索: [{ 记忆: 忆条.id, 未了: '看视频' }] }, now + 30)
  验('已被取代的旧记忆不采信', r3 === 0)
}

// ── 方案三 v0.1 第三步：结算与复核（后来核实到更早预警 → 按原结算条件补差额、只补一次）──
{
  const 关系模块 = await import(new URL('../lib/关系.js', import.meta.url))
  const T = now + day
  // 2026-12-21（GPT 复核 #2 后）：结算键按未了编号（承诺实例）走
  const 键失 = JSON.stringify(['A', 'one', 'tt1', '失约'])
  const 键兑 = JSON.stringify(['A', 'one', 'tt1', '兑现'])
  set({ 阿明: { 编号: 'a', 亲: 0.5, 敌: 0, 信: 0.5, 次: 1 } })
  let 表r = 关系模块.结算承诺(get(), { 谁: '阿明', 在意: 1, 预警: true, 预警时间: T - day, 期限: T }, '失约', { 现在: now - day, 结算键: 键失, 未了编号: 'tt1' })
  assert(卡.写卡关系('A', 表r).ok)
  // 先扣到 0.44，后来核实到提前七天的预警 → 按原条件补到 0.47
  const 条r = { id: 'tt1', 事: '看视频', 欠方: '对方', 谁: '阿明', 谁编号: 'a', 人设卡: 'A', 状态: '完', 在意: 1, 期限: T, 预警: true, 预警时间: T - 7 * day, 已扣: now }
  设记录([条r])
  const 复1 = p.复核承诺结算('one', 条r, T - 7 * day, now + 1000)
  const 复重 = p.复核承诺结算('one', 条r, T - 7 * day, now + 2000)
  验('未补做：先扣 0.44，核实更早预警后补到 0.47（+0.03）且只补一次', 复1.ok && 复1.到账 === 0.03 && get().阿明.信 === 0.47 && 复重.ok && 复重.已修正 === true && get().阿明.信 === 0.47 && get().阿明.承诺修正.length === 1, JSON.stringify({ 复1, 复重, 信: get().阿明?.信 }))
  // 期间另有独立加分 → 保留它：先手动把信加到 0.46，再补同额 +0.03 → 0.49
  set({ ...get(), 阿明: { ...get().阿明, 信: 0.46 } })
  set(卡.读卡关系('A').关系)
  // 上面把 0.47 改成 0.46 只是模拟另一条独立加分路径后的现值；重新建一版未修正的记录：
  set({ 阿明: { 编号: 'a', 亲: 0.5, 敌: 0, 信: 0.5, 次: 1 } })
  表r = 关系模块.结算承诺(get(), { 谁: '阿明', 在意: 1 }, '失约', { 现在: now - day, 结算键: 键失, 未了编号: 'tt1' })
  表r.阿明.信 = 0.5
  // 用带预警条件的原结算重置
  set({ 阿明: { 编号: 'a', 亲: 0.5, 敌: 0, 信: 0.5, 次: 1 } })
  表r = 关系模块.结算承诺(get(), { 谁: '阿明', 在意: 1, 预警: true, 预警时间: T - day, 期限: T }, '失约', { 现在: now - day, 结算键: 键失, 未了编号: 'tt1' })
  表r.阿明.信 = 0.49  // 模拟期间另一件事涨了 0.05（0.44→0.49? 这里 0.46→0.49 等价）
  assert(卡.写卡关系('A', 表r).ok)
  const 复2 = p.复核承诺结算('one', { ...条r }, T - 7 * day, now + 3000)
  验('期间另有变化：差额加到当前值上、不覆盖（0.49+0.03=0.52）', 复2.ok && 复2.到账 === 0.03 && get().阿明.信 === 0.52, JSON.stringify({ 复2, 信: get().阿明?.信 }))
  // 已补做路径：0.50→0.44→补做后 0.49；更早预警路径应为 0.50→0.47→0.51，差额 +0.02
  set({ 阿明: { 编号: 'a', 亲: 0.5, 敌: 0, 信: 0.5, 次: 1 } })
  表r = 关系模块.结算承诺(get(), { 谁: '阿明', 在意: 1, 预警: true, 预警时间: T - day, 期限: T }, '失约', { 现在: now - day, 结算键: 键失, 未了编号: 'tt1' })
  表r = 关系模块.结算承诺(表r, { 谁: '阿明', 在意: 1, 扣过量: 0.06 }, '兑现', { 现在: now, 结算键: 键兑, 未了编号: 'tt1' })
  assert(卡.写卡关系('A', 表r).ok)
  const 前值 = get().阿明.信
  const 复3 = p.复核承诺结算('one', { ...条r, 状态: '完', 已扣: now }, T - 7 * day, now + 4000)
  验('已补做：余额 0.49 → 重算路径 0.51，差额 +0.02（补救返还只算一次）', 前值 === 0.49 && 复3.ok && 复3.到账 === 0.02 && get().阿明.信 === 0.51 && 复3.路径 === '已补做', JSON.stringify({ 前值, 复3, 信: get().阿明?.信 }))
  // 原结算缺明细（旧账）→ 待核对、不改信任
  set({ 阿明: { 编号: 'a', 亲: 0.5, 敌: 0, 信: 0.44, 次: 1, 承诺结算: { [键失]: { 时间: new Date(now).toISOString(), 种类: '失约', 差: -0.06, 未了: 'tt1' } } } })
  const 复旧 = p.复核承诺结算('one', { ...条r }, T - 7 * day, now + 5000)
  验('旧结算缺明细：列待核对、不静默追补', 复旧.ok === false && 复旧.待核对 === true && get().阿明.信 === 0.44, JSON.stringify(复旧))
}

// ── 方案三 §2.3：明确重新承诺 → 之前的不确定预警失效，预警起算点从新承诺之后算 ──
{
  const 忆后 = await import(new URL('../lib/记忆后端.js', import.meta.url))
  set(); 设记录([逾期({ 事: '一起看视频', 谁: '主人', 谁编号: 'owner', 期限: now + 2 * day, 预警: true, 预警时间: now - 2 * day, 预警通知: [{ 时: now - 2 * day, 来源: '工具', 会话: 'one', 有效: true }], 承诺版本: 1 })])
  const 重时 = now - day
  const 重原话 = '工作解决了，那天我一定回来陪你'
  const 重忆 = 忆后.写入一条记忆('one', { text: '主人说那天一定回来', at: 重时, 原话: 重原话, ref: { session: 'one', seq: 88 } })
  assert(重忆 && 重忆.id, '写入重新承诺测试记忆失败')
  const 假agent2 = { session: { snapshotEvents: () => [{ type: 'user/message', seq: 88, time: 重时, payload: { text: 重原话, source: { kind: 'user' } } }] } }
  const 重想起 = { 命中: true, 候选: [{ id: 重忆.id, 命中: true }] }
  const r = p.核实承诺线索('one', 假agent2, 重想起, { confidence: 80, 承诺线索: [{ 记忆: 重忆.id, 未了: '一起看视频', 理由: '主人说一定回来', 类型: '重新承诺' }] }, now)
  const 条c = 记录()[0]
  验('重新承诺：承诺版本 +1、旧预警标失效、预警清空', r === 1 && 条c.承诺版本 === 2 && Array.isArray(条c.重承诺) && 条c.重承诺.length === 1 && 条c.预警通知[0].有效 === false && 条c.预警通知[0].失效原因 === '重新承诺' && !条c.预警 && !条c.预警时间, JSON.stringify(条c))
  const 新警 = tool({ action: 'add', 事: '一起看视频', 欠方: '对方', 谁: '主人', 预警: '是' })
  const 条d = 记录()[0]
  验('重新承诺后再预警：起算点按新承诺之后那次（不回到旧预警时间）', 新警.ok && 条d.预警 === true && Number(条d.预警时间) >= now, JSON.stringify({ 新警, 预警时间: 条d.预警时间 }))
}

// ── 方案三 v0.1：结算前按约定ID定向核对关联记忆（只做事实核对，不算想起）──
{
  const 忆后 = await import(new URL('../lib/记忆后端.js', import.meta.url))
  set(); 设记录([逾期({ id: 'tt9', 事: '一起看电影', 谁: '主人', 谁编号: 'owner', 约定ID: 'yd-abc', 状态: '完', 待结算: '失约', 期限: now + day, 在意: 1, 预警: false, 预警时间: undefined, 预警通知: undefined })])
  const 核时 = now - 12 * 3600000
  const 忆9 = 忆后.写入一条记忆('one', { text: '主人说那天可能加班', tags: ['约定ID:yd-abc'], at: 核时, 原话: '那天可能加班来不了', ref: { session: 'one', seq: 99 } })
  assert(忆9 && 忆9.id, '写入约定核对测试记忆失败')
  const 完9 = tool({ action: '完', id: 'tt9', 事: '一起看电影' })
  const 条9 = 记录()[0]
  验('结算前按约定ID核对：关联记忆的预警并进记录、按它算折扣（0.7→0.65）', 完9.ok && 条9.预警 === true && 条9.预警时间 === 核时 && Array.isArray(条9.预警通知) && 条9.预警通知.some((n) => n.来源 === '约定核对' && n.记忆 === 忆9.id) && get().主人.信 === 0.65, JSON.stringify({ 完9, 预警时间: 条9.预警时间, 通知: 条9.预警通知, 信: get().主人?.信 }))
  // 不带约定ID 标签的记忆不会被按约定ID捞进来
  set(); 设记录([逾期({ id: 'tt10', 事: '一起看电影', 谁: '主人', 谁编号: 'owner', 约定ID: 'yd-zzz', 状态: '完', 待结算: '失约', 期限: now + day, 在意: 1, 预警: false, 预警时间: undefined, 预警通知: undefined })])
  const 完10 = tool({ action: '完', id: 'tt10', 事: '一起看电影' })
  验('别的约定ID 的预警记忆不会串过来', 完10.ok && get().主人.信 === 0.64 && !记录()[0].预警, JSON.stringify({ 信: get().主人?.信, 条: 记录()[0] }))
}

// ── GPT 预警与关系复核 1221 第 5 项 A1–A3、第 6 项 B：多次复核累计修正 / 补做按修正后实际损失 / 已完已废凭编号只复核 / 复核失败恢复 ──
{
  const 忆后 = await import(new URL('../lib/记忆后端.js', import.meta.url))
  const 关系模块 = await import(new URL('../lib/关系.js', import.meta.url))
  const T = now + 2 * day
  const 键失 = JSON.stringify(['A', 'one', 'tt1', '失约'])
  const 失约一次 = (预警时) => {
    set({ 主人: { 编号: 'owner', 信: 0.5, 次: 8 } })
    const 表 = 关系模块.结算承诺(get(), { 谁: '主人', 在意: 1, ...(预警时 ? { 预警: true, 预警时间: 预警时 } : {}), 期限: T }, '失约',
      { 现在: now - day, 结算键: 键失, 未了编号: 'tt1' })
    assert(卡.写卡关系('A', 表).ok)
  }
  const 条 = (more = {}) => ({
    id: 'tt1', 事: '看视频', 欠方: '对方', 谁: '主人', 谁编号: 'owner', 人设卡: 'A',
    状态: '待', 在意: 1, 期限: T, 预警: true, 预警时间: T - day, 已扣: now - day, ...more,
  })

  // A1：依次核实提前四天、提前七天 —— 0.44 → 0.46 → 0.47，第二笔只加剩余 0.01
  {
    失约一次(T - day)
    设记录([条()])
    const r1 = p.复核承诺结算('one', 条(), T - 4 * day, now + 100)
    const r2 = p.复核承诺结算('one', 条(), T - 7 * day, now + 200)
    const 笔们 = (get().主人.承诺修正 || []).map((x) => x.到账)
    验('A1 依次核实四天、七天：0.44→0.46→0.47，各笔 [+0.02, +0.01]',
      r1.ok && r1.到账 === 0.02 && r2.ok && r2.到账 === 0.01 && get().主人.信 === 0.47 && 笔们.join(',') === '0.02,0.01',
      JSON.stringify({ r1, r2, 信: get().主人?.信, 笔们 }))
  }
  // A：原结算条件含当时期限 —— 后来期限被改长，复核仍按结算那一刻的期限算（提前四天 → 0.46，不是按 14 天 → 0.47）
  {
    失约一次(T - day)
    设记录([条()])
    const r = p.复核承诺结算('one', 条({ 期限: T + 10 * day }), T - 4 * day, now + 300)
    验('A 复核按原结算时的期限（改长期限也不多补）', r.ok && r.到账 === 0.02 && get().主人.信 === 0.46, JSON.stringify({ r, 信: get().主人?.信 }))
  }

  // A2：先复核到七天（0.47、未了扣过量改为 0.03），再补做 → 退还按修正后的实际损失一半（0.015）→ 0.51
  {
    失约一次(T - day)
    const r1 = p.复核承诺结算('one', 条({ 状态: '完', 已扣: now - day }), T - 7 * day, now + 100)
    assert(r1.ok && r1.新扣过量 === 0.03, JSON.stringify(r1))
    设记录([条({ 状态: '待', 扣过量: 0.03 })])
    const 完 = tool({ action: '完', id: 'tt1', 事: '看视频' })
    const 条后 = 记录()[0]
    验('A2 先复核七天再补做：0.47→0.51，扣过量保持 0.03',
      完.ok && get().主人.信 === 0.51 && 条后.状态 === '完' && 条后.扣过量 === 0.03,
      JSON.stringify({ 完, 信: get().主人?.信, 条: 条后 }))
  }

  // A3：已补做完成的未了（状态完、已扣、兑回），凭明确编号 + 原话进入只复核 → 0.49 → 0.51，事项不重开
  {
    const T3 = now + 2 * day
    const 键失3 = JSON.stringify(['A', 'one', 'tt3', '失约'])
    const 键兑3 = JSON.stringify(['A', 'one', 'tt3', '兑现'])
    set({ 主人: { 编号: 'owner', 信: 0.5, 次: 8 } })
    let 表3 = 关系模块.结算承诺(get(), { 谁: '主人', 在意: 1, 预警: true, 预警时间: T3 - day, 期限: T3 }, '失约',
      { 现在: now - day, 结算键: 键失3, 未了编号: 'tt3' })
    表3 = 关系模块.结算承诺(表3, { 谁: '主人', 在意: 1, 扣过量: 0.06 }, '兑现',
      { 现在: now, 结算键: 键兑3, 未了编号: 'tt3' })
    assert(卡.写卡关系('A', 表3).ok)
    const 前信3 = get().主人.信
    const 条3 = {
      id: 'tt3', 事: '看视频', 欠方: '对方', 谁: '主人', 谁编号: 'owner', 人设卡: 'A', 状态: '完',
      在意: 1, 期限: T3, 预警: true, 预警时间: T3 - day,
      预警通知: [{ 时: T3 - day, 来源: '工具', 会话: 'one', 有效: true }],
      已扣: now - day, 扣过量: 0.06, 兑回: 0.02, 承诺版本: 1,
    }
    设记录([条3])
    const 时3 = T3 - 7 * day
    const 原话3 = '看视频那天我可能要加班，来不了'
    const 忆3 = 忆后.写入一条记忆('one', { text: '主人说看视频那天可能加班', at: 时3, 原话: 原话3, ref: { session: 'one', seq: 301 } })
    assert(忆3 && 忆3.id, '写入 A3 测试记忆失败')
    const 假agent3 = { session: { snapshotEvents: () => [{ type: 'user/message', seq: 301, time: 时3, payload: { text: 原话3, source: { kind: 'user' } } }] } }
    const 想起3 = { 命中: true, 候选: [{ id: 忆3.id, 命中: true }] }
    const r3 = p.核实承诺线索('one', 假agent3, 想起3,
      { confidence: 80, 承诺线索: [{ 记忆: 忆3.id, 未了: 'tt3', 类型: '预警', 理由: '主人说过可能来不了' }] }, now + 500)
    const 条3后 = 记录().find((x) => x.id === 'tt3')
    验('A3 已补做完的未了凭编号只复核：0.49→0.51、状态仍是完、待复核标志清掉',
      r3 === 1 && 前信3 === 0.49 && get().主人.信 === 0.51 && 条3后.状态 === '完' && !条3后.待复核承诺 && 条3后.预警时间 === 时3,
      JSON.stringify({ r3, 前信3, 信: get().主人?.信, 条: 条3后 }))
  }

  // B：预警写入成功、复核写关系账失败 → 标志留着、信任不变；恢复后重投同一证据补一次
  {
    const T4 = now + 2 * day
    const 键失4 = JSON.stringify(['A', 'one', 'tt4', '失约'])
    set({ 主人: { 编号: 'owner', 信: 0.5, 次: 8 } })
    const 表4 = 关系模块.结算承诺(get(), { 谁: '主人', 在意: 1, 预警: true, 预警时间: T4 - day, 期限: T4 }, '失约',
      { 现在: now - day, 结算键: 键失4, 未了编号: 'tt4' })
    assert(卡.写卡关系('A', 表4).ok)
    设记录([{
      id: 'tt4', 事: '看视频', 状态: '待', 欠方: '对方', 谁: '主人', 谁编号: 'owner', 人设卡: 'A',
      在意: 1, 期限: T4, 预警: true, 预警时间: T4 - day,
      预警通知: [{ 时: T4 - day, 来源: '工具', 会话: 'one', 有效: true }],
      已扣: now - day, 扣过量: 0.06, 承诺版本: 1,
    }])
    const 时4 = T4 - 7 * day
    const 原话4 = '看视频那天我可能要加班，来不了'
    const 忆4 = 忆后.写入一条记忆('one', { text: '主人说看视频那天可能加班', at: 时4, 原话: 原话4, ref: { session: 'one', seq: 401 } })
    assert(忆4 && 忆4.id, '写入 B 测试记忆失败')
    const 假agent4 = { session: { snapshotEvents: () => [{ type: 'user/message', seq: 401, time: 时4, payload: { text: 原话4, source: { kind: 'user' } } }] } }
    const 想起4 = { 命中: true, 候选: [{ id: 忆4.id, 命中: true }] }
    const 线索4 = { confidence: 80, 承诺线索: [{ 记忆: 忆4.id, 未了: 'tt4', 类型: '预警', 理由: '主人说过可能来不了' }] }
    const 原rename = fs.renameSync
    let 失败 = 0
    fs.renameSync = function (a, b) {
      if (b === 卡.关系文件('A') && 失败 < 1) { 失败 += 1; throw Object.assign(new Error('isolated test EBUSY'), { code: 'EBUSY' }) }
      return 原rename.call(this, a, b)
    }
    let r首
    try { r首 = p.核实承诺线索('one', 假agent4, 想起4, 线索4, now + 600) } finally { fs.renameSync = 原rename }
    const 条4首 = 记录().find((x) => x.id === 'tt4')
    const 首信 = get().主人.信
    const 留标 = Boolean(条4首.待复核承诺)
    const r再 = p.核实承诺线索('one', 假agent4, 想起4, 线索4, now + 700)
    const 再信 = get().主人.信
    const 修正数 = (get().主人.承诺修正 || []).length
    // 重复重投、重复日扫都不再重复加
    p.核实承诺线索('one', 假agent4, 想起4, 线索4, now + 800)
    const 末条 = 记录().find((x) => x.id === 'tt4')
    验('B 复核写关系账失败：预警与待复核标志留着、信任不变', r首 === 1 && 失败 === 1 && 首信 === 0.44 && 留标 && 条4首.预警时间 === 时4, JSON.stringify({ r首, 失败, 首信, 留标, 条: 条4首 }))
    验('B 恢复后重投同一证据：补到 0.47 且只补一次、标志清掉', r再 === 0 && 再信 === 0.47 && get().主人.信 === 0.47 && 修正数 === 1 && !末条.待复核承诺, JSON.stringify({ r再, 再信, 修正数, 条: 末条 }))
  }

  // B 变体：关系账已写入成功，只有清未了「待复核」标志的回执写失败 → 下次只清标志、不再加分
  {
    const T5 = now + 2 * day
    const 键失5 = JSON.stringify(['A', 'one', 'tt5', '失约'])
    set({ 主人: { 编号: 'owner', 信: 0.5, 次: 8 } })
    const 表5 = 关系模块.结算承诺(get(), { 谁: '主人', 在意: 1, 预警: true, 预警时间: T5 - day, 期限: T5 }, '失约',
      { 现在: now - day, 结算键: 键失5, 未了编号: 'tt5' })
    assert(卡.写卡关系('A', 表5).ok)
    设记录([{
      id: 'tt5', 事: '看视频', 状态: '待', 欠方: '对方', 谁: '主人', 谁编号: 'owner', 人设卡: 'A',
      在意: 1, 期限: T5, 预警: true, 预警时间: T5 - day,
      预警通知: [{ 时: T5 - day, 来源: '工具', 会话: 'one', 有效: true }],
      已扣: now - day, 扣过量: 0.06, 承诺版本: 1,
    }])
    const 时5 = T5 - 7 * day
    const 原话5 = '看视频那天我可能要加班，来不了'
    const 忆5 = 忆后.写入一条记忆('one', { text: '主人说看视频那天可能加班', at: 时5, 原话: 原话5, ref: { session: 'one', seq: 501 } })
    assert(忆5 && 忆5.id, '写入 B2 测试记忆失败')
    const 假agent5 = { session: { snapshotEvents: () => [{ type: 'user/message', seq: 501, time: 时5, payload: { text: 原话5, source: { kind: 'user' } } }] } }
    const 想起5 = { 命中: true, 候选: [{ id: 忆5.id, 命中: true }] }
    const 线索5 = { confidence: 80, 承诺线索: [{ 记忆: 忆5.id, 未了: 'tt5', 类型: '预警', 理由: '主人说过可能来不了' }] }
    const 未书 = path.join(emo, '关系', '会话-one.json')
    const 原rename = fs.renameSync
    let 未写 = 0
    fs.renameSync = function (a, b) {
      if (b === 未书 && ++未写 === 2) throw Object.assign(new Error('isolated test EBUSY'), { code: 'EBUSY' })
      return 原rename.call(this, a, b)
    }
    let r首
    try { r首 = p.核实承诺线索('one', 假agent5, 想起5, 线索5, now + 900) } finally { fs.renameSync = 原rename }
    const 首信 = get().主人.信
    const 条5首 = 记录().find((x) => x.id === 'tt5')
    const 修正首 = (get().主人.承诺修正 || []).length
    const r再 = p.核实承诺线索('one', 假agent5, 想起5, 线索5, now + 1000)
    const 条5后 = 记录().find((x) => x.id === 'tt5')
    验('B 只差未了回执：关系账已到账 0.47、修正一条；重投只清标志并补上扣过量 0.03',
      首信 === 0.47 && 修正首 === 1 && 条5首.待复核承诺 && r再 === 0 && get().主人.信 === 0.47 &&
      (get().主人.承诺修正 || []).length === 1 && !条5后.待复核承诺 && 条5后.扣过量 === 0.03,
      JSON.stringify({ r首, 首信, 修正首, r再, 信: get().主人?.信, 条: 条5后 }))
  }
}

// ── GPT 预警与关系复核 1221 第 7 项 F：预警历史不截掉最早 / 同消息按会话+序号去重 / 承诺凭据不裁 / 轮尾可信绑定未了不重复扣 ──
{
  const T6 = now + 9 * day
  set(); 设记录([{
    id: 'tt6', 事: '看视频', 欠方: '对方', 谁: '主人', 谁编号: 'owner', 人设卡: 'A', 状态: '待',
    在意: 0.5, 期限: T6, 起于: now - day, 承诺版本: 1,
  }])
  for (let n = 1; n <= 52; n += 1) {
    const r = p.工具_未了('one', { action: 'add', 事: '看视频', 欠方: '对方', 谁: '主人', 预警: '是', id: 'tt6' }, { 会话: 'one', 坐标: { seq: 200 + n, at: now - day + 1000 * n } })
    assert(r.ok, r.message)
  }
  const 末6 = 记录().find((x) => x.id === 'tt6')
  验('F 52 次不同序号通知：一条不丢、最早预警时间不变、首条仍是序号 201',
    末6.预警通知.length === 52 && 末6.预警时间 === now - day + 1000 && 末6.预警通知[0].序号 === 201,
    JSON.stringify({ 条数: 末6.预警通知.length, 最早: 末6.预警时间 - (now - day), 首条: 末6.预警通知[0] }))
  // 同一会话同一序号、换来源（补记 / 回忆核实）重投不重复记
  p.工具_未了('one', { action: 'add', 事: '看视频', 欠方: '对方', 谁: '主人', 预警: '是', id: 'tt6' }, { 会话: 'one', 坐标: { seq: 201, at: now - day + 1000 } })
  const 忆后2 = await import(new URL('../lib/记忆后端.js', import.meta.url))
  const 忆6 = 忆后2.写入一条记忆('one', { text: '主人说可能来不了', at: now - day + 1000, 原话: '看视频那天我可能要加班', ref: { session: 'one', seq: 201 } })
  assert(忆6 && 忆6.id, '写入 F 测试记忆失败')
  const 假agent6 = { session: { snapshotEvents: () => [{ type: 'user/message', seq: 201, time: now - day + 1000, payload: { text: '看视频那天我可能要加班', source: { kind: 'user' } } }] } }
  const r6 = p.核实承诺线索('one', 假agent6, { 命中: true, 候选: [{ id: 忆6.id, 命中: true }] },
    { confidence: 80, 承诺线索: [{ 记忆: 忆6.id, 未了: 'tt6', 类型: '预警' }] }, now + 2000)
  const 末6b = 记录().find((x) => x.id === 'tt6')
  验('F 同一消息换来源重投（补记 / 回忆核实）：按会话+序号去重、不重复记',
    末6b.预警通知.filter((n) => n.序号 === 201).length === 1 && 末6b.预警通知.length === 52 && r6 === 0,
    JSON.stringify({ 条数: 末6b.预警通知.length, 同号: 末6b.预警通知.filter((n) => n.序号 === 201).length, r6 }))
}
{
  const 人r = await import(new URL('../lib/关系.js', import.meta.url))
  let 表 = { 主人: { 编号: 'owner', 亲: 0.4, 敌: 0, 信: 0.5, 次: 1 } }
  for (let i = 0; i < 201; i += 1) {
    const k = JSON.stringify(['A', 'one', 'k' + i, '兑现'])
    表 = 人r.结算承诺(表, { 谁: '主人', 在意: 0.5 }, '兑现', { 现在: now, 结算键: k, 未了编号: 'k' + i })
  }
  const 键0 = JSON.stringify(['A', 'one', 'k0', '兑现'])
  验('F 承诺结算标记超过 200 条：不裁掉最早的（旧键还在，防重依据不丢）',
    Object.keys(表.主人.承诺结算).length === 201 && Boolean(表.主人.承诺结算[键0]),
    JSON.stringify({ 条数: Object.keys(表.主人.承诺结算).length }))
  const 并 = 人r.并两条({
    甲: { 编号: 'x', 亲: 0.4, 敌: 0, 信: 0.5, 次: 1, 承诺修正: [{ 签: 's1', 到账: 0.02 }] },
    乙: { 编号: 'y', 亲: 0.4, 敌: 0, 信: 0.5, 次: 1, 承诺修正: [{ 签: 's1', 到账: 0.02 }, { 签: 's2', 到账: 0.01 }] },
  }, '甲', '乙', '测试')
  const 修并 = (并 && 并.表.甲 && 并.表.甲.承诺修正) || []
  验('F 并账保留承诺修正（按签去重）', 修并.length === 2 && 修并.some((x) => x.签 === 's1') && 修并.some((x) => x.签 === 's2'), JSON.stringify(修并))
}
{
  const 判 = await import(new URL('../lib/judge.js', import.meta.url))
  const 析 = 判.解析(JSON.stringify({ desirability: 0, arousal: 0, control: 0, unexpected: 0, confidence: 80, 可信: -1, 可信未了: 'tt7', reason: '失约' }))
  验('F 判定解析保留 可信未了', 析 && 析.可信未了 === 'tt7' && 析.可信 === -1, JSON.stringify(析))
  set({ 主人: { 编号: 'owner', 信: 0.5, 次: 8 } })
  设记录([{ id: 'tt7', 事: '看视频', 欠方: '对方', 谁: '主人', 谁编号: 'owner', 人设卡: 'A', 状态: '待', 在意: 1, 期限: now - day, 承诺版本: 1 }])
  const 列 = p.判定用未了('one', '主人', now)
  const 绑1 = p.绑定可信未了({ 可信: -1, 可信未了: 'tt7' }, 列)
  const 绑2 = p.绑定可信未了({ 可信: -1, 可信未了: '别的事' }, 列)
  const 绑3 = p.绑定可信未了({ 可信: -1, 可信未了: '' }, 列)
  验('F 判定的可信绑定未了 → 长期可信清零；独立事件 / 没绑定照常',
    列.length === 1 && 列[0].id === 'tt7' && 列[0].待结算 === true &&
    绑1.可信 === 0 && 绑1.可信绑定未了 === 'tt7' && 绑2.可信 === -1 && !绑2.可信绑定未了 && 绑3.可信 === -1,
    JSON.stringify({ 列, 绑1, 绑2 }))
}

console.log('\n' + (fail ? '✗ ' : '✓ ') + '关系复核测试：' + pass + ' 过 / ' + fail + ' 败')
if (fail) process.exitCode = 1
