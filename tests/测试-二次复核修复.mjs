// 测试：GPT 二次复核（约定、换卡与景物）后的修复（2026-12-20）
//   ① 封存换卡：未了跟着创建的卡走 —— 新卡看不到、不能标完/结算信任；换回原卡恢复并只结算原卡
//   ② 承诺结算：只允许 待→完/待→废；同终态重试幂等；反向/坏动作/约定号不符拒绝；
//      关系账写不进去时留「待结算」，恢复后重试只补一次（关系账里按 卡+会话+未了+种类 去重）
//   ③ 同文不同场合 / 层 / 约定号冲突：不强化、不补号，回执给已有编号与原因
//   ④ 预警撞名先列候选、不猜；超长未了写前拒绝
//   ⑤ 冲突时候选结论按实际落盘：旧条是 A 就不说「已按 B 记」；标签首尾空格 / 中英文冒号也认
//   ⑥ 关睡眠 / 配置损坏：反向提醒跳过、记忆照常写；补号成功也反向提醒
//   ⑦ whale_recall 底层查记忆：按编号（或完整号当词）查到那一条；按词结果带完整编号
import './_isolated.mjs'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const 根 = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dsh = process.env.DSH_HOME
const emo = path.join(dsh, 'emotion-memory')
const fish = path.join(dsh, 'fish-memory')
for (const d of [emo, fish, path.join(emo, '关系'), path.join(dsh, 'worlds', 'default'), path.join(emo, '人设卡数据', 'A')]) fs.mkdirSync(d, { recursive: true })

const T1 = 'a0000000-0000-4000-8000-000000000001'
const 卡档 = path.join(emo, '人设卡.json')
const 写 = (f, j) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(j), 'utf8') }
const 读 = (f) => JSON.parse(fs.readFileSync(f, 'utf8'))
写(卡档, { 卡: [{ id: 'A', 名: '甲' }, { id: 'B', 名: '乙' }], 绑定: { s1: 'A', s2: 'A', ['codex:' + T1]: 'A' }, 绑定版本: 0, 会话版本: {} })
写(path.join(emo, 'config.json'), {
  注入: true, 自动变动播报: true, 节律时区: 'Asia/Shanghai', 不记睡眠会话: ['s2'],
  首次引导: false, 关系账: true, 关系进注入: false, 底色注入: false, 短期计划: false, 目标栈: false,
  景物注入: false, 记忆注入: false, 向量检索: false, 自动扩词: false,
})
写(path.join(dsh, 'fish-memory-config.json'), { 模式: 'session', policy: { dailyQuota: 50, autoExpand: false } })
写(path.join(dsh, 'worlds', 'default', 'life.json'), { homeSessionId: 's1' }) // 家 = s1（默认会话）

const 真now = Date.now
let 假 = Date.parse('2026-12-19T18:00:00+08:00')
Date.now = () => 假
const 每日计划 = await import(new URL('../lib/每日计划.js', import.meta.url).href)
const 写入口 = await import(new URL('../lib/写入口.js', import.meta.url).href)
const 记忆Mod = await import(new URL('../lib/memory.js', import.meta.url).href)
const 只读桥 = await import(new URL('../lib/只读桥.js', import.meta.url).href)
const 更多查询 = await import(new URL('../lib/更多查询.js', import.meta.url).href)
const 人设绑定 = await import(new URL('../lib/人设绑定.js', import.meta.url).href)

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
for (let i = 0; i < 80 && !fs.existsSync(写入口.写入口token文件(dsh)); i += 1) await 睡(50)
await 睡(100)

let 序 = 0
const 写请求 = (op, args, extra = {}) => 写入口.发写请求({
  op, harness: 'codex', threadId: T1, turnId: 't' + (++序), callId: 'c' + 序, args,
}, { 配置目录: dsh, 对象: '身份数据', 超时毫秒: 8000, ...extra })
const 读未了文件 = (哪) => {
  try {
    for (const f of fs.readdirSync(path.join(emo, '关系'))) {
      if (!new RegExp(哪).test(f)) continue
      const j = JSON.parse(fs.readFileSync(path.join(emo, '关系', f), 'utf8'))
      if (Array.isArray(j.未了)) return j.未了
    }
  } catch { /* ignore */ }
  return []
}
const 信 = (卡 = 'A', 名 = '小明') => {
  try { return 读(path.join(emo, '人设卡数据', 卡, '关系.json')).关系[名].信 } catch { return null }
}
const mem = async (text, 选 = {}) => {
  const 序前 = ++序
  return 写入口.发写请求({
    op: 'remember', harness: 'codex', threadId: T1, turnId: 'mem', callId: 'm' + 序前,
    args: { text, scope: 'global', ...选 },
  }, { 配置目录: dsh, 对象: '记忆', 超时毫秒: 8000 })
}
const 记忆条 = () => { try { return 记忆Mod.读记忆('codex:' + T1).条目 || [] } catch { return [] } }
const look = (text) => 记忆条().find((m) => m.text === text)
const 结果坏 = (r) => Boolean(r && (r.ok === false || (r.result && r.result.ok === false)))
const 结果话 = (r) => String((r && (r.error || (r.result && r.result.message) || r.message)) || '')

try {
  // 预备：A 卡有一个人 小明（信 0.3）
  写(path.join(emo, '人设卡数据', 'A', '关系.json'), { 版本: 1, 关系: { 小明: { 亲: 0.3, 敌: 0, 信: 0.3, 次: 1 } }, 来源: {}, 人来源: {} })

  // ① 封存换卡：未了跟着创建的卡走
  const 加甲 = await 写请求('todo_write', { action: 'add', 事: '甲的约定', 欠方: '对方', 谁: '小明', 约定ID: 'yd-test' })
  const 甲id = (加甲.result && 加甲.result.message || '').match(/未了 #(t\w+)/)?.[1] || ''
  验('未了创建时带上创建卡（人设卡 A）', Boolean(甲id) && (读未了文件('codex').find((x) => x.id === 甲id) || {}).人设卡 === 'A', JSON.stringify(读未了文件('codex')))
  let 版 = 读(卡档).绑定版本 || 0
  const 换乙 = 人设绑定.绑定卡(卡档, { 会话: 'codex:' + T1, 卡: 'B', 模式: '封存', 预期版本: 版 })
  验('封存换卡成功', 换乙.ok, JSON.stringify(换乙))
  验('封存后乙看不到甲的未了', 换乙.ok && !更多查询.查未了(T1, {}).文本.includes('甲的约定'), 更多查询.查未了(T1, {}).文本)
  const 乙完 = await 写请求('todo_write', { action: '完', id: 甲id })
  验('乙不能标完甲的未了（也不结算乙的信任）', 结果坏(乙完) && /别的人设卡/.test(结果话(乙完)) && 信('B') === null, JSON.stringify(乙完))
  验('乙的关系卡没有被建出来', !fs.existsSync(path.join(emo, '人设卡数据', 'B', '关系.json')))
  // 换回甲 → 恢复，完成只结算甲
  版 = 读(卡档).绑定版本 || 0
  const 换回 = 人设绑定.绑定卡(卡档, { 会话: 'codex:' + T1, 卡: 'A', 模式: '封存', 预期版本: 版 })
  验('换回甲卡后未了恢复可见', 换回.ok && 更多查询.查未了(T1, {}).文本.includes('甲的约定'), 更多查询.查未了(T1, {}).文本)
  const 甲前 = 信('A')
  const 甲完 = await 写请求('todo_write', { action: '完', id: 甲id })
  验('换回甲卡才能标完，只结算甲的信任', 甲完.ok && 甲完.result && 甲完.result.ok && 信('A') > 甲前 && 信('B') === null, JSON.stringify({ 甲完, 甲前, 甲后: 信('A'), 乙: 信('B') }))

  // ② 重复结算 / 动作校验 / 约定号不符
  const 加借 = await 写请求('todo_write', { action: 'add', 事: '借给我一本书', 欠方: '对方', 谁: '小明' })
  const 借id = (加借.result && 加借.result.message || '').match(/未了 #(t\w+)/)?.[1] || ''
  const 信0 = 信('A')
  const 完1 = await 写请求('todo_write', { action: '完', id: 借id })
  const 信1 = 信('A')
  const 完2 = await 写请求('todo_write', { action: '完', id: 借id })
  const 信2 = 信('A')
  const 废1 = await 写请求('todo_write', { action: '废', id: 借id })
  const 信3 = 信('A')
  const 查1 = await 写请求('todo_write', { action: '查询', id: 借id })
  验('完一次只加一次；再完不重复结算；废/坏动作被拒、信任不动', 完1.result?.ok && 信1 > 信0 && 完2.result?.ok && /没有重复结算/.test(结果话(完2)) && 信2 === 信1 && 结果坏(废1) && 信3 === 信1 && 结果坏(查1) && /action 只能是/.test(结果话(查1)), JSON.stringify({ 信0, 信1, 信2, 信3, 完2, 废1, 查1 }))
  const 加画 = await 写请求('todo_write', { action: 'add', 事: '约好看画展', 欠方: '我', 约定ID: 'yd-alpha' })
  const 画id = (加画.result && 加画.result.message || '').match(/未了 #(t\w+)/)?.[1] || ''
  const 错约 = await 写请求('todo_write', { action: '完', id: 画id, 约定ID: 'yd-beta' })
  验('完成时附的约定ID 和原条不符：拒绝、不改状态', 结果坏(错约) && /yd-alpha/.test(结果话(错约)) && (读未了文件('codex').find((x) => x.id === 画id) || {}).状态 === '待', JSON.stringify(错约))

  // ②b 关系账写不进去：留「待结算」，恢复后重试只补一次
  const 加迟 = await 写请求('todo_write', { action: 'add', 事: '会迟到的事', 欠方: '对方', 谁: '小明' })
  const 迟id = (加迟.result && 加迟.result.message || '').match(/未了 #(t\w+)/)?.[1] || ''
  const 关系A = path.join(emo, '人设卡数据', 'A', '关系.json')
  const 关系原 = fs.readFileSync(关系A, 'utf8')
  fs.writeFileSync(关系A, '{', 'utf8')
  const 迟1 = await 写请求('todo_write', { action: '完', id: 迟id })
  const 迟条1 = 读未了文件('codex').find((x) => x.id === 迟id) || {}
  fs.writeFileSync(关系A, 关系原, 'utf8')
  假 += 86400000   // 过一天，当日兑现额度重置
  const 信前 = 信('A')
  const 迟2 = await 写请求('todo_write', { action: '完', id: 迟id })
  const 迟条2 = 读未了文件('codex').find((x) => x.id === 迟id) || {}
  验('关系账坏了：未了先记完、留待结算，回执说明可重试', 结果坏(迟1) && 迟条1.状态 === '完' && 迟条1.待结算 === '兑现', JSON.stringify({ 迟1, 迟条1 }))
  验('关系账恢复后重试：只补结算一次、清掉待结算', 迟2.result?.ok && 信('A') > 信前 && !迟条2.待结算, JSON.stringify({ 迟2, 信前, 信后: 信('A'), 迟条2 }))
  const 信后 = 信('A')
  const 迟3 = await 写请求('todo_write', { action: '完', id: 迟id })
  验('补完之后再点完：幂等、不再加', 迟3.result?.ok && /没有重复结算/.test(结果话(迟3)) && 信('A') === 信后, JSON.stringify(迟3))

  // ③ 同文不同场合 / 层 / 约定号冲突：不强化不补号
  const 文场 = '在海边收集了一瓶贝壳。'
  const 冬 = await mem(文场, { scene: '冬日' })
  const 夏 = await mem(文场, { scene: '夏日', agreement_id: 'yd-aaaa' })
  const 场条 = look(文场)
  验('同文不同场合：不强化不补号，回执给原编号和冲突原因', 冬.result?.ok && 夏.result?.ok === false && /场景（场合）对不上/.test(夏.result.message || '') && (夏.result.message || '').includes(String(场条.id)) && !(场条.tags || []).includes('约定ID:yd-aaaa') && !(场条.reinforceCount > 0), JSON.stringify({ 夏, 场条 }))
  const 文层 = '同一条话在不同层。'
  const 层全 = await mem(文层, { scope: 'global' })
  const 层会 = await mem(文层, { scope: 'session', agreement_id: 'yd-layer' })
  const 层条 = look(文层)
  验('同文不同层：不强化不补号、提示层对不上', 层全.result?.ok && 层会.result?.ok === false && /层对不上/.test(层会.result.message || '') && (层会.result.message || '').includes(String(层条.id)) && !(层条.tags || []).includes('约定ID:yd-layer'), JSON.stringify({ 层会, 层条 }))
  const 文约 = '答应了朋友周末一起把旧书搬到阁楼去。'
  const 约甲 = await mem(文约, { agreement_id: 'yd-one1' })
  const 约丙 = await mem(文约, { agreement_id: 'yd-two1', tags: [' 约定ID：yd-three1 '] })
  const 约条 = look(文约)
  验('已有约定号时再给不同的：冲突拒绝、结论一致（不说已按显式记）', 约甲.result?.ok && 约丙.result?.ok === false && /约定ID对不上/.test(约丙.result.message || '') && (约丙.result.message || '').includes('yd-one1') && !/已按显式的/.test(约丙.result.message || '') && (约条.tags || []).includes('约定ID:yd-one1') && !(约条.tags || []).includes('约定ID:yd-two1'), JSON.stringify({ 约丙, 约条 }))

  // ④ 预警撞名先列候选；超长未了拒绝
  const 看1 = await s1.tools.emo_todo.execute({ action: 'add', 事: '看海', 欠方: '我', 约定ID: 'yd-a001' })
  const 看2 = await s1.tools.emo_todo.execute({ action: 'add', 事: '看海', 欠方: '我', 约定ID: 'yd-b001' })
  const 警 = await s1.tools.emo_todo.execute({ action: 'add', 事: '看海', 欠方: '我', 预警: '是' })
  const 警后 = 读未了文件('默认').filter((x) => x.事 === '看海')
  验('补预警撞名：先列候选、不猜、都不写', 看1.ok && 看2.ok && 警.ok === false && /对得上不止一条/.test(警.message || '') && 警后.every((x) => !x.预警) && 警后.length === 2, JSON.stringify({ 警, 警后 }))
  const 警定 = await s1.tools.emo_todo.execute({ action: 'add', 事: '看海', 欠方: '我', 预警: '是', 约定ID: 'yd-b001' })
  const 警后2 = 读未了文件('默认').filter((x) => x.事 === '看海')
  验('补预警指定约定ID：只改那一条', 警定.ok && 警后2.find((x) => x.约定ID === 'yd-b001').预警 === true && !警后2.find((x) => x.约定ID === 'yd-a001').预警, JSON.stringify({ 警定, 警后2 }))
  const 长 = await s1.tools.emo_todo.execute({ action: 'add', 事: '海岸'.repeat(41), 欠方: '我', 约定ID: 'yd-long' })
  const 长2 = await s1.tools.emo_todo.execute({ action: 'add', 事: '海岸'.repeat(41), 欠方: '我', 约定ID: 'yd-long' })
  验('超长未了（>80 字）写前就拒绝，不产生重复编号', 长.ok === false && 长2.ok === false && /最多 80 字/.test(长.message || '') && 读未了文件('默认').filter((x) => x.约定ID === 'yd-long').length === 0, JSON.stringify({ 长, 长2 }))

  // ⑤ / ⑥ 反向提醒：关睡眠跳过、配置坏了跳过（记忆照常写）；补号成功也提醒
  await s1.tools.emo_daily_plan.execute({ 动作: '提意愿', 字段: '最早入睡', 值: '21:30', 类型: '约定', 事项ID: '海滩', 约定ID: 'yd-sea1' })
  const 配档 = path.join(emo, 'config.json')
  const 配原 = fs.readFileSync(配档, 'utf8')
  fs.writeFileSync(配档, '{', 'utf8')
  const 坏配记 = await mem('配置坏了也要能写记忆。', { agreement_id: 'yd-sea1' })
  fs.writeFileSync(配档, 配原, 'utf8')
  验('配置损坏：记忆照常写、可选反向提醒跳过', 坏配记.result?.ok && !/每日计划里还有带/.test(坏配记.result.message || ''), JSON.stringify(坏配记))
  const 好配记 = await mem('配置好了会提醒。', { agreement_id: 'yd-sea1' })
  验('配置正常：带约定ID 的记忆回执提醒每日计划', 好配记.result?.ok && /每日计划里还有带/.test(好配记.result.message || '') && (好配记.result.message || '').includes('yd-sea1'), JSON.stringify(好配记))
  const 补文 = '补号之后也该提醒每日计划。'
  await mem(补文)
  const 补文记 = await mem(补文, { agreement_id: 'yd-sea1' })
  验('同文精确唯一补约定ID：补上并反向提醒（遵循睡眠开关）', 补文记.result?.ok && /已把约定ID yd-sea1 补到这条上/.test(补文记.result.message || '') && /每日计划里还有带/.test(补文记.result.message || '') && (look(补文).tags || []).includes('约定ID:yd-sea1'), JSON.stringify(补文记))

  // ⑦ whale_recall 底层：按编号 / 按词都带完整编号
  const 桥条 = look(场条.text)
  const 按词 = 只读桥.查记忆(T1, '海边收集')
  const 按号 = 只读桥.查记忆(T1, 桥条.id)
  const 按号选 = 只读桥.查记忆(T1, '', { 编号: 桥条.id })
  验('按词查带完整编号', 按词.ok && 按词.文本.includes('[' + 桥条.id + ']') && 按词.文本.includes('海边收集'), 按词.文本)
  验('按完整编号（当词或 编号 参数）能查到那一条，带编号与层', 按号.ok && 按号.文本.includes('[' + 桥条.id + ']') && 按号.文本.includes('海边收集') && 按号.文本.includes('全局') && 按号选.ok && 按号选.文本.includes('[' + 桥条.id + ']'), JSON.stringify({ 按号: 按号.文本, 按号选: 按号选.文本 }))
} catch (e) {
  fail++
  console.log('✗ 测试抛错：' + ((e && e.stack) || e))
} finally {
  Date.now = 真now
}

console.log(fail ? ('✗ ' + fail + ' 项没过 / 通过 ' + pass) : ('全过 ' + pass + ' 项'))
process.exit(fail ? 1 : 0)
