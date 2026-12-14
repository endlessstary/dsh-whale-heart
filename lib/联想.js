// 联想.js —— 顺着已经想起的事往下摸一跳（2026-11-26，借鉴 noema 的实体图多跳）
//
// 两条路，各管各的：
//   ① **词桥**（主路）：这轮已经召回的 1~2 条记忆里，那些「少见的词」牵出另一件相关的事。
//      附带一个「反差」加成（2026-11-26 晚）：开心的时候，**同一件事**里「当时的难」会一起冒上来
//      （「做到了，才想起当时有多难」）。依据：redemption 叙事（McAdams 等 2001：坏→好的故事序列）、
//      relief 需要负向前件（Sweeny & Vohs 2012）、FAB 褪色效应（Walker 等 2003：负性情绪褪得快，
//      留下的多是内容不是疼）。同题由词桥本身保证 —— 不同题的负面记忆只是随机翻出一件倒霉事。
//      判「那件事难」优先看情感指纹；但实测指纹全是正的（198 条 0 条负），所以另加一条文字线索兜底。
//   ② **情绪桥**（补路，2026-11-26 加；当晚扩展成分流，12-08 深夜收窄）：
//      · **修复**（难过时）：想起「那时候的暖」—— 怀旧常由负状态触发（Wildschut、Sedikides 等 2006），
//        甜里带苦，功能是恢复归属感（poignancy：Ersner-Hershfield 等 2008）。越想越酸也可能，那是真的。
//        不要求同题（怀旧本来就不挑题），偏「旧、有分量」的记忆给一点加分。
//      · **同号**（难过/开心时想起同号的浓记忆，Bower 1981 心境一致）2026-12-08 深夜**撤掉**：
//        它和「忽然想起」的心情同调是同一件事，而联想该做的是「从已经想起的那件事再摸一跳」。
//        同一种线索只留一条路，两条路才不会常常挑到同一件事。
//        反差不撤 —— 但它挂在词桥上（同一件事的「当时的难」），本来就保证了同题。
//
// 打分：词桥 = 共享稀词权重和 ÷ 10（一个稀桥 ≈ 0.5）；情绪桥 = 0.3 + 情感指纹显著度（+ 分流的小加成）。
// 每条都带 `桥`（词）和 `桥文`（给人看的话，会进注入）。
import { 切词, 指纹可用 } from './memory.js'
import { 读链, 有效强, 链接默认 } from './链接.js'
import { 词们 as 词级分词, 词表状态 } from './分词.js'

// 2026-12-13（主人定的第一件）：桥词要过两把尺子才算「稀」——
//   ① 在她自己库里 df ≤ 稀（老规矩，不动）；
//   ② 在通用中文里也够具体（词频.txt，通用稀有 ≥ 0.5），而且要是个真词（词典 / 领域词 / 她的昵称）。
// 为什么：库只有三百来条，「库里稀」量不出「词本身多普通」——「点名」「最多」只出现两三次，
//   就被判成稀词去牵线，牵出来的却是八竿子打不着的一对（「贴吧」⇄「编年史」就是「点名」牵的）。
//   记忆后端检索早就用同一把通用尺子（通用稀有），联想一直没接上。
const 桥稀有门槛 = 0.5
let 通用稀有 = () => 1
try { 通用稀有 = (await import('./记忆后端.js')).通用稀有 || 通用稀有 } catch { /* 没词频表：退回老行为 */ }
let 词表可用 = null
const 有词表 = () => {
  if (词表可用 !== null) return 词表可用
  try { 词表可用 = Number(词表状态().词数) > 0 } catch { 词表可用 = false }
  return 词表可用
}

/** 这个词配不配当桥：通用中文里够具体，而且是词表里的真词（英文 / 数字 token 不归中文词表管）。 */
export function 是桥词(w) {
  const s = String(w || '')
  if (!s) return false
  if (通用稀有(s) < 桥稀有门槛) return false
  if (!/^[\u4e00-\u9fa5]+$/.test(s)) return true
  if (!有词表()) return true   // 词表读不到就别卡，退回老行为，不误伤
  try { return 词级分词(s).includes(s) } catch { return true }
}

/** 词桥：光靠「稀词」牵线，不看情绪。 */
function 算词桥(条目, 种子, 参 = {}) {
  const 上限 = Number.isFinite(Number(参.上限)) ? Math.max(1, Number(参.上限)) : 2
  const 门槛 = Number.isFinite(Number(参.门槛)) ? Number(参.门槛) : 0.3
  const 排除 = new Set(参.排除 || [])
  const 库 = 条目.length
  if (!库 || !种子.length) return []

  const 分词模式 = 参.分词 === '词' ? '词' : '二元组'
  const 词们 = 条目.map((m) => 切词(m.text || '', 分词模式))
  const df = new Map()
  for (const s of 词们) for (const w of s) df.set(w, (df.get(w) || 0) + 1)
  // 只有「稀词」能当桥：满库都有的词（大肥、调侃、意味…）牵不出有用的联想
  const 稀 = Number.isFinite(Number(参.稀)) ? Number(参.稀) : 5
  const 太常见 = (w) => (df.get(w) || 0) > 稀

  const 种子词 = new Map()
  const 桥文 = new Map()   // 桥词 → 它在种子记忆里的原句片段（二元组常是半个词，显示碎片很蠢）
  for (const m of 种子) {
    const 原 = String(m.text || '')
    for (const w of 切词(原, 分词模式)) {
      if (太常见(w)) continue
      if (!是桥词(w)) continue   // 2026-12-13：通用中文里的常用词、字典里没有的碎片，都不当桥
      种子词.set(w, Math.log(1 + 库 / Math.max(1, df.get(w) || 1)))
      if (!桥文.has(w)) {
        const i = 原.indexOf(w)
        if (i >= 0) 桥文.set(w, 原.slice(Math.max(0, i - 5), Math.min(原.length, i + w.length + 5)))
      }
    }
  }
  if (!种子词.size) return []

  const 出 = []
  条目.forEach((m, i) => {
    const id = m.id || String(m.text || '').slice(0, 20)
    if (排除.has(id)) return
    let 分 = 0
    let 桥 = ''
    let 桥重 = 0
    for (const w of 词们[i]) {
      const wgt = 种子词.get(w)
      if (!wgt) continue
      分 += wgt
      if (wgt > 桥重) { 桥重 = wgt; 桥 = w }
    }
    if (!分) return
    // 绝对权重和 ÷ 10：一个稀桥（df≈1 时权重约 5）≈ 0.5 分，两个 ≈ 1.0
    let 归一 = Math.min(1, 分 / 10)
    if (归一 < 门槛) return
    // 反差（2026-11-26 晚）：开心的时候，**同一件事**里「当时的难」会一起冒上来
    // （redemption 叙事 / relief 需要负向前件 / FAB 让疼褪掉只剩内容）。
    // 同题这件事词桥本来就保证了；这里只让它往前提一点，并说清为什么是这条。
    // ⚠ 记忆的情感指纹是「记这件事时的心境」，实测 198 条里一条负的都没有（都是 0.015~0.896），
    //   所以光看指纹这条桥几乎不会触发 —— 再加一条文字线索当兜底。
    let 类型 = '词'
    let 文 = '顺着「' + (桥文.get(桥) || 桥) + '」想起来的'
    if (参.反差桥 !== false && Number(参.P) > 0.15) {
      const 有指纹 = 指纹可用(m)
      const aP = 有指纹 ? Number(m.affect.P) || 0 : 0
      const 显 = 有指纹 ? Math.max(Math.abs(aP), Math.abs(Number(m.affect.A) || 0)) : 0
      const 指纹够难 = aP < -0.15 && 显 >= 0.3
      const 文字够难 = /难|崩|哭|害怕|焦虑|失败|熬|累|糟|痛|委屈|孤单|后悔|生气|吵架|骂/.test(String(m.text || ''))
      if (指纹够难 || 文字够难) {
        归一 = Math.min(1, 归一 + 0.1)
        类型 = '反差'
        文 = '做到了，倒想起当时有多难'
      }
    }
    出.push({ 条: m, text: String(m.text || ''), 分: Math.round(归一 * 100) / 100, 桥, 桥文: 文, 类型 })
  })
  return 出.sort((a, b) => b.分 - a.分).slice(0, 上限)
}

/** 链桥：这两条**以前被一起想起过**（2026-12-08，借鉴 AFT 的 ResonanceLinks）。
 *  只认有内容依据的来源（联想 / 反差 / 修复 / 主路），「同轮」那种纯时间邻近的不进检索；
 *  有效强度够 0.5 才提一句，分随强度涨，最高 0.75（比词桥低一档：它说的是「以前连过」，不是「内容对上了」）。 */
function 算链桥(条目, 种子 = [], 参 = {}) {
  if (!种子.length) return []
  const 现在 = Number(参.现在) || Date.now()
  const 已 = new Set(参.排除 || [])
  const 门槛 = Number.isFinite(Number(参.链门槛)) ? Number(参.链门槛) : 链接默认.桥门槛
  const 表 = new Map((Array.isArray(条目) ? 条目 : []).map((m) => [String((m && m.id) || ''), m]))
  // 2026-12-09（主人定的）：不再「只挑最强一条」，改成**按强度加权随机**——
  //   每条链都挂在 8 条上限里，就都该有机会露脸；强的更容易中，弱的偶尔也能冒。
  //   多个种子连着同一条时取最强的那份；记下是从哪个种子连过来的，配对才准。
  const 最 = new Map()
  for (const s of 种子) {
    for (const 链 of 读链(s)) {
      const 源 = 链 && 链.源
      if (!链接默认.桥来源.includes(源)) continue
      const 强 = 有效强(链, 现在)
      if (强 < 门槛) continue
      const m = 表.get(String(链.id))
      if (!m || 已.has(String(m.id))) continue
      const id = String(m.id)
      const 旧 = 最.get(id)
      if (!旧 || 强 > 旧.强) 最.set(id, { 条: m, 强, 源, 由: String(s.id || '') })
    }
  }
  const 候 = [...最.values()]
  if (!候.length) return []
  const 总 = 候.reduce((a, x) => a + x.强, 0)
  let 余 = Math.random() * 总
  let 中 = 候[候.length - 1]
  for (const x of 候) {
    余 -= x.强
    if (余 <= 0) { 中 = x; break }
  }
  const 分 = Math.min(0.85, 0.25 + 0.5 * 中.强)
  return [{ 条: 中.条, text: String(中.条.text || ''), 分: Math.round(分 * 100) / 100, 桥: 中.源, 桥文: '以前一起想起过，慢慢连成了一条线', 类型: '链', 由: 中.由 }]
}

/** 情绪桥：只做「修复」——难受时想起那时候的暖（可以不同题）。
 *  2026-12-08：「同号」（心境一致）交给「忽然想起」的心情同调了——那个不需要种子，
 *  而情绪桥本来该是「从已经想起的那件事再摸一跳」，同号放在这里会和忽然想起重复。 */
function 算情绪桥(条目, 种子 = [], 参 = {}) {
  if (参.情绪桥 === false) return []
  const P = Number(参.P)
  if (!Number.isFinite(P) || Math.abs(P) <= 0.15) return []
  const 门槛显 = Number.isFinite(Number(参.显著)) ? Number(参.显著) : 0.35
  const 修复开 = 参.修复桥 !== false && P < -0.15
  const 已 = new Set(参.排除 || [])
  let 最佳 = null
  for (const m of 条目) {
    const id = m.id || String(m.text || '').slice(0, 20)
    if (已.has(id)) continue
    const a = m.affect
    if (!a || !指纹可用(m)) continue
    const aP = Number(a.P) || 0
    const 显 = Math.max(Math.abs(aP), Math.abs(Number(a.A) || 0))
    let 类型 = ''
    let 桥文 = ''
    if (修复开 && aP > 0.15) {
      // 修复：难受时想起那时候的暖 —— 不要求同题（怀旧本来就不挑题），偏旧、偏重要的加分
      if (显 < 门槛显 - 0.05) continue
      类型 = '修复'
      桥文 = '难受的时候，想起了那时候的暖'
    } else continue
    let 分 = Math.min(1, 0.3 + 显)
    if (类型 === '修复') {
      const t = Date.parse(String(m.at ?? m.createdAt ?? ''))
      const 龄天 = Number.isFinite(t) ? (Date.now() - t) / 86400000 : 0
      if (龄天 > 30) 分 = Math.min(1, 分 + 0.05)
      if (Number(m.importance) >= 0.5) 分 = Math.min(1, 分 + 0.03)
    }
    if (!最佳 || 分 > 最佳.分) {
      最佳 = { 条: m, text: String(m.text || ''), 分: Math.round(分 * 100) / 100, 桥: 类型, 桥文, 类型: '情绪' }
    }
  }
  return 最佳 ? [最佳] : []
}

/**
 * 联想：词桥（含反差）+ 情绪桥（修复）。
 * 词桥是主路（顺着已经想起的事、靠共有的稀词再摸一跳）；情绪桥只剩「修复」——
 * 同号（心境一致）归「忽然想起」的心情同调，不在这儿重复。
 * @param {Array} 条目 全部记忆
 * @param {Array} 种子 这一轮已经召回的 1~2 条
 * @param {{上限?: number, 门槛?: number, 排除?: string[], 稀?: number, P?: number, 情绪桥?: boolean,
 *          显著?: number, 反差桥?: boolean, 修复桥?: boolean, 话?: string}} 参
 */
export function 联想(条目 = [], 种子 = [], 参 = {}) {
  if (!Array.isArray(条目) || !条目.length) return []
  const 词桥 = 算词桥(条目, 种子 || [], 参)
  const 已鉴 = new Set([...(参.排除 || []), ...词桥.map((x) => x.条.id || String(x.text || '').slice(0, 20))])
  const 链桥 = 算链桥(条目, 种子 || [], { ...参, 排除: [...已鉴] })
  for (const x of 链桥) 已鉴.add(x.条.id || String(x.text || '').slice(0, 20))
  const 情绪桥 = 算情绪桥(条目, 种子 || [], { ...参, 排除: [...已鉴] })
  return [...词桥, ...链桥, ...情绪桥]
}
