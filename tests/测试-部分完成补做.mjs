// 测试：跨层只写一半 → 重投时先核对再补做剩余步骤（2026-12-18 第三项）
//   用模拟的全局层写失败（rename 抛 EBUSY）造出两种「部分完成」：
//   A. 新条退回会话层（带原目标层），旧条没标 → 重投同操作号：补写回全局层 + 补标旧条，不强化/不新建；
//   B. 新条已进全局层，旧条没标 → 重投同操作号：只补标旧条，不重新 remember；
//   C. 补做前换卡 → 不替旧卡补层/补标；换回同一张卡后重投可继续补完。
import './_isolated.mjs'
import fs from 'node:fs'
import path from 'node:path'
import { syncBuiltinESMExports } from 'node:module'
import { fileURLToPath } from 'node:url'

const 根 = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const 家 = process.env.USERPROFILE
const dsh = process.env.DSH_HOME
const emo = path.join(dsh, 'emotion-memory')
const fish = path.join(dsh, 'fish-memory')
for (const d of [emo, fish]) fs.mkdirSync(d, { recursive: true })
const T = 'c0000000-0000-4000-8000-000000000001'
const 卡路径 = path.join(emo, '人设卡.json')
fs.writeFileSync(卡路径, JSON.stringify({
  卡: [{ id: 'A', 名: '甲' }, { id: 'B', 名: '乙' }],
  绑定: { ['codex:' + T]: 'A' },
}, null, 2), 'utf8')
fs.writeFileSync(path.join(dsh, 'fish-memory-config.json'), JSON.stringify({ policy: { dailyQuota: 50, autoExpand: false } }), 'utf8')
fs.writeFileSync(path.join(emo, 'config.json'), JSON.stringify({ 记忆门槛: 0.05, 一次想起几条: 3 }), 'utf8')

// 层文件写入拦截（模拟被占着 / EBUSY）
let 拦 = null // { 模式: 'all' | 'after1', 数, 匹配? }
const 原rename = fs.renameSync
fs.renameSync = (a, b, ...rest) => {
  const 匹配 = 拦 && (拦.匹配 ? 拦.匹配.test(String(b)) : /全局\.json$/i.test(String(b)))
  if (匹配) {
    拦.数 = (拦.数 || 0) + 1
    if (拦.模式 === 'all' || 拦.数 > 1) throw Object.assign(new Error('simulated EBUSY'), { code: 'EBUSY' })
  }
  return 原rename(a, b, ...rest)
}
syncBuiltinESMExports()

const 写口 = await import(new URL('../lib/写入口.js', import.meta.url).href)
const 后端 = await import(new URL('../lib/记忆后端.js', import.meta.url).href)
const 层 = await import(new URL('../lib/层.mjs', import.meta.url).href)
const 操作账 = await import(new URL('../lib/操作账.js', import.meta.url).href)
const plugin = await import(new URL('../lib/index.js', import.meta.url).href)

const routes = {}
const ctx = {
  get: (k) => (k === 'connection' ? { requestRejection: () => null } : null),
  webServer: { register(x) { routes[x.path] = x.handler; return () => {} } },
  tools: { register() { return () => {} } },
  agents: { list: () => [], get: () => null },
  effect: (cb, title) => { if (!title || !title.includes('挂载注入')) cb() },
  on: () => {}, interval: () => {},
  llm: { async *stream() { throw Error('not allowed') } },
}
plugin.apply(ctx)

const 睡 = (ms) => new Promise((r) => setTimeout(r, ms))
const 发 = (请求) => 写口.发写请求(请求)
const 发记 = (callId, turnId, args) => 发({
  op: 'remember', harness: 'codex', threadId: T, turnId, callId, args,
})
const 键 = (turnId, callId) => JSON.stringify(['codex', T, turnId, callId])
const 全局原文 = () => fs.readFileSync(path.join(fish, '全局.json'), 'utf8')
const 全局库 = () => JSON.parse(全局原文())
const 会话文件 = () => 后端.库路径('session-codex:' + T)
const 会话原文 = () => { try { return fs.readFileSync(会话文件(), 'utf8') } catch { return '' } }
const 找条 = (id) => {
  const 库 = 后端.loadStore('session-codex:' + T, true)
  const 条 = (库.memories || []).find((m) => String(m && m.id) === String(id)) || null
  const 标 = 库[层.层标] || {}
  const 在 = 条 ? (标.长 && 标.长.has(String(id)) ? '全局' : 标.区 && 标.区.has(String(id)) ? '区域' : '会话') : ''
  return { 库, 条, 在 }
}
const 账记 = (turnId, callId) => {
  const r = 操作账.读操作账()
  return r.ok ? r.账.记录[键(turnId, callId)] || null : null
}
const 加旧全局 = (条) => {
  const j = 全局库()
  j.memories = Array.isArray(j.memories) ? j.memories : []
  j.memories.push(条)
  fs.writeFileSync(path.join(fish, '全局.json'), JSON.stringify(j, null, 2), 'utf8')
}
const 旧条 = (id, text, 键名) => ({
  id, text, at: '2026-12-18T08:00:00.000Z', createdAt: '2026-12-18T08:00:00.000Z',
  importance: 0.8, category: 'event', tags: [], source: '测试', emotion: null,
  事实键: 键名, 人设卡: 'A',
})

let pass = 0, fail = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) pass++; else { fail++; console.log('✗ ' + 名 + '  ' + 详情) } }

try {
  let 就绪 = false
  for (let i = 0; i < 60; i++) {
    if (写口.读token(写口.默认配置目录())) { 就绪 = true; break }
    await 睡(50)
  }
  验('写入口已就绪', 就绪)
  await 睡(200)

  // ── A. 新条退回会话层 + 旧条没标 ──
  fs.writeFileSync(path.join(fish, '全局.json'), JSON.stringify({
    version: 2, policy: {}, traces: [], deleted: [],
    memories: [旧条('mold0001', '部分完成测试：旧伞是红色的', '补做.伞')],
  }, null, 2), 'utf8')
  const 参A = { text: '部分完成测试：新伞是绿色的', importance: 0.8, scope: 'global', fact_key: '补做.伞', supersedes: 'mold0001' }
  拦 = { 模式: 'all', 数: 0 }
  const A1 = await 发记('pa1', 'ta1', 参A)
  拦 = null
  const 记A1 = 账记('ta1', 'pa1')
  const 新A = 记A1 && 记A1.补做 ? String(记A1.补做.新id || '') : ''
  验('A 第一次：半完成回 ⚠，新条退回会话层、旧条没标', Boolean(A1 && A1.ok === true && A1.result && A1.result.ok === true && /⚠/.test(String(A1.result.message || '')) && /会话层/.test(String(A1.result.message || '')) && /旧条这次没标/.test(String(A1.result.message || ''))), JSON.stringify(A1).slice(0, 260))
  验('A 第一次：回执账记成「部分」，带新条/目标层/待标旧条/卡', Boolean(记A1 && 记A1.状态 === '部分' && 新A && 记A1.补做.目标层 === '全局' && 记A1.补做.卡id === 'A' && Array.isArray(记A1.补做.待标) && 记A1.补做.待标.some((x) => x.id === 'mold0001')), JSON.stringify(记A1 && { 状态: 记A1.状态, 补做: 记A1.补做 }))
  验('A 第一次：新条确实在会话文件里（带原目标层=全局），全局文件没多出新条', Boolean(新A && 会话原文().includes(新A) && JSON.parse(会话原文()).memories.some((m) => m.id === 新A && m.原目标层 === '全局') && !全局原文().includes(新A)), 新A)
  {
    const { 条, 在 } = 找条(新A)
    验('A 第一次：读回来新条在会话层、旧条还活着', Boolean(条 && 在 === '会话' && 条.人设卡 === 'A' && (全局库().memories || []).some((m) => m.id === 'mold0001' && !m.已被取代)), JSON.stringify({ 在, 卡: 条 && 条.人设卡 }))
  }

  const A2 = await 发记('pa1', 'ta1', 参A)
  const 记A2 = 账记('ta1', 'pa1')
  const 库A = 全局库()
  const 新条A = (库A.memories || []).find((m) => m.id === 新A)
  const 旧条A = (库A.memories || []).find((m) => m.id === 'mold0001')
  const 新查A = 找条(新A)
  验('A 重投：先核对再补做完（成功 + 补做完成）', Boolean(A2 && A2.ok === true && A2.result && A2.result.ok === true && String(A2.result.message).includes('补做完成') && String(A2.result.message).includes(新A) && !/⚠/.test(String(A2.result.message))), JSON.stringify(A2).slice(0, 260))
  验('A 重投：新条补写进全局层、挂甲卡、清掉原目标层、没强化/没多一条', Boolean(新条A && 新条A.人设卡 === 'A' && !新条A.原目标层 && !新条A.reinforceCount && (库A.memories || []).filter((m) => m.text === 参A.text).length === 1 && 新查A.在 === '全局'), JSON.stringify(新条A && { 卡: 新条A.人设卡, 原: 新条A.原目标层, r: 新条A.reinforceCount, 在: 新查A.在 }))
  验('A 重投：旧条补标成「已被取代」（被新条取代）', Boolean(旧条A && 旧条A.已被取代 && String(旧条A.已被取代.被谁) === 新A), JSON.stringify(旧条A && 旧条A.已被取代))
  验('A 重投：会话文件里那份已经挪走', !会话原文().includes(新A))
  验('A 重投：回执账更新为「完成」并去掉补做信息', Boolean(记A2 && 记A2.状态 === '完成' && !记A2.补做 && 记A2.回 && 记A2.回.result && 记A2.回.result.message === A2.result.message), JSON.stringify(记A2 && { 状态: 记A2.状态, 有补做: Boolean(记A2.补做) }))
  const 字节A2 = 全局原文()
  const A3 = await 发记('pa1', 'ta1', 参A)
  验('A 补完后再次重投：照着新回执原样返回、不再改文件', Boolean(JSON.stringify(A3) === JSON.stringify(A2) && 全局原文() === 字节A2), JSON.stringify(A3).slice(0, 160))

  // ── B. 新条已进全局层，旧条没标（第二次全局写失败） ──
  加旧全局(旧条('mold0002', '部分完成测试：另一把橙色的伞', '补做.另一把伞'))
  const 参B = { text: '部分完成测试：另一把伞换成紫色', importance: 0.8, scope: 'global', fact_key: '补做.另一把伞', supersedes: 'mold0002' }
  拦 = { 模式: 'after1', 数: 0 }
  const B1 = await 发记('pb1', 'tb1', 参B)
  拦 = null
  const 记B1 = 账记('tb1', 'pb1')
  const 新B = 记B1 && 记B1.补做 ? String(记B1.补做.新id || '') : ''
  验('B 第一次：新条进全局层但旧条没标（⚠ 旧标记未完全确认）', Boolean(B1 && B1.ok === true && B1.result && B1.result.ok === true && /⚠/.test(String(B1.result.message || '')) && /旧标记未完全确认/.test(String(B1.result.message || '')) && 新B), JSON.stringify(B1).slice(0, 260))
  验('B 第一次：新条在全局层，旧条仍活着', Boolean(新B && 全局库().memories.some((m) => m.id === 新B && !m.已被取代) && 全局库().memories.some((m) => m.id === 'mold0002' && !m.已被取代)))
  验('B 第一次：回执账记成「部分」，目标层=全局、待标=mold0002', Boolean(记B1 && 记B1.状态 === '部分' && 记B1.补做.目标层 === '全局' && 记B1.补做.待标.some((x) => x.id === 'mold0002')), JSON.stringify(记B1 && 记B1.补做))
  const B2 = await 发记('pb1', 'tb1', 参B)
  const 新条B = 全局库().memories.find((m) => m.id === 新B)
  const 旧条B = 全局库().memories.find((m) => m.id === 'mold0002')
  验('B 重投：只补标旧条（补做完成 + 已补标），不重新 remember', Boolean(B2 && B2.ok === true && B2.result && B2.result.ok === true && String(B2.result.message).includes('补做完成') && String(B2.result.message).includes('已补标') && !/更牢|记下了（/.test(String(B2.result.message))), JSON.stringify(B2).slice(0, 260))
  验('B 重投：旧条标成被新条取代，新条没强化/没多一条', Boolean(旧条B && 旧条B.已被取代 && String(旧条B.已被取代.被谁) === 新B && 新条B && !新条B.reinforceCount && 全局库().memories.filter((m) => m.text === 参B.text).length === 1))
  验('B 重投：回执账更新为「完成」', Boolean(账记('tb1', 'pb1').状态 === '完成'))

  // ── C. 补做前换卡：不替旧卡补；换回同一张卡后可补 ──
  加旧全局(旧条('mold0003', '部分完成测试：旧的第三把伞', '补做.第三把伞'))
  const 参C = { text: '部分完成测试：第三把伞是银色的', importance: 0.8, scope: 'global', fact_key: '补做.第三把伞', supersedes: 'mold0003' }
  拦 = { 模式: 'all', 数: 0 }
  const C1 = await 发记('pc1', 'tc1', 参C)
  拦 = null
  const 记C1 = 账记('tc1', 'pc1')
  const 新C = 记C1 && 记C1.补做 ? String(记C1.补做.新id || '') : ''
  验('C 第一次：半完成（部分）', Boolean(新C && 记C1 && 记C1.状态 === '部分'), JSON.stringify(记C1 && { 状态: 记C1.状态 }))
  const 换B = await 发({ op: 'bind', harness: 'codex', threadId: T, 卡: '乙' })
  验('C 准备：换卡到乙', Boolean(换B && 换B.ok === true && JSON.parse(fs.readFileSync(卡路径, 'utf8')).绑定['codex:' + T] === 'B'))
  const 前C2 = 会话原文()
  const C2 = await 发记('pc1', 'tc1', 参C)
  验('C 换卡后重投：拒绝继续补做（不替旧卡补层/补标）', Boolean(C2 && C2.ok === false && /人设卡绑定已变化/.test(String(C2.error || ''))), JSON.stringify(C2))
  验('C 换卡后：记忆保持原样（新条还在会话层、旧条没标、回执仍「部分」）', Boolean(会话原文() === 前C2 && 全局库().memories.some((m) => m.id === 'mold0003' && !m.已被取代) && 账记('tc1', 'pc1').状态 === '部分'))
  const 换A = await 发({ op: 'bind', harness: 'codex', threadId: T, 卡: '甲' })
  验('C 准备：换回甲', Boolean(换A && 换A.ok === true && JSON.parse(fs.readFileSync(卡路径, 'utf8')).绑定['codex:' + T] === 'A'))
  const C3 = await 发记('pc1', 'tc1', 参C)
  const 库C = 全局库()
  const 新条C = 库C.memories.find((m) => m.id === 新C)
  const 旧条C = 库C.memories.find((m) => m.id === 'mold0003')
  验('C 换回同一张卡后重投：补做完成（新条进全局层、旧条补标）', Boolean(C3 && C3.ok === true && C3.result && C3.result.ok === true && String(C3.result.message).includes('补做完成') && 新条C && 新条C.人设卡 === 'A' && !新条C.原目标层 && 旧条C && 旧条C.已被取代 && String(旧条C.已被取代.被谁) === 新C && 账记('tc1', 'pc1').状态 === '完成'), JSON.stringify(C3).slice(0, 260))

  // ── D. 区域层写失败退回会话层 → 重投按同一个区域库补写回去 ──
  const 区目录 = path.join(家, '补做工作区')
  fs.mkdirSync(区目录, { recursive: true })
  const 参D = { text: '部分完成测试：区域里的白色风铃', importance: 0.5, scope: 'region' }
  const 发区 = (callId, turnId, args) => 发({
    op: 'remember', harness: 'codex', threadId: T, turnId, callId, workspace: 区目录, args,
  })
  拦 = { 模式: 'all', 数: 0, 匹配: /ws_.*\.json$/i }
  const D1 = await 发区('pd1', 'td1', 参D)
  拦 = null
  const 记D1 = 账记('td1', 'pd1')
  const 新D = 记D1 && 记D1.补做 ? String(记D1.补做.新id || '') : ''
  验('D 第一次：区域写失败退回会话层（⚠ + 部分是区域层）', Boolean(D1 && D1.ok === true && D1.result && D1.result.ok === true && /⚠/.test(String(D1.result.message || '')) && /区域层/.test(String(D1.result.message || '')) && 新D && 记D1.状态 === '部分' && 记D1.补做.目标层 === '区域' && 记D1.补做.工作区键), JSON.stringify(D1).slice(0, 260))
  验('D 第一次：新条在会话层（带原目标层=区域），区域库文件还没写出来', Boolean(新D && 会话原文().includes(新D) && JSON.parse(会话原文()).memories.some((m) => m.id === 新D && m.原目标层 === '区域')))
  const D2 = await 发区('pd1', 'td1', 参D)
  const 区文件名 = 'ws_' + 记D1.补做.工作区键 + '.json'
  const 区库 = fs.existsSync(path.join(fish, 区文件名)) ? JSON.parse(fs.readFileSync(path.join(fish, 区文件名), 'utf8')) : null
  const 区条 = 区库 && (区库.memories || []).find((m) => m.id === 新D)
  const D读 = 后端.loadStore('session-codex:' + T, true, { 工作区: 区目录 })
  验('D 重投：补写回同一个区域库（补做完成、挂甲卡、清原目标层）', Boolean(D2 && D2.ok === true && D2.result && D2.result.ok === true && String(D2.result.message).includes('补做完成') && 区条 && 区条.人设卡 === 'A' && !区条.原目标层 && !区条.reinforceCount), JSON.stringify(D2).slice(0, 260))
  验('D 重投：区域读得到、会话文件里挪走了', Boolean((D读.memories || []).some((m) => m.id === 新D) && !会话原文().includes(新D)))
  验('D 重投：回执账完成', Boolean(账记('td1', 'pd1').状态 === '完成'))
  拦 = null
} catch (e) {
  fail++
  console.log('✗ 测试抛错：' + ((e && e.stack) || e))
}

console.log(fail ? ('✗ ' + fail + ' 项没过 / 通过 ' + pass) : ('全过 ' + pass + ' 项'))
process.exitCode = fail ? 1 : 0
