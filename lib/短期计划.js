// lib/短期计划.js —— 「此刻手头」最多几件事（2026-12-08，第一层）
//
// 跟记忆不是一回事：记忆记「发生过什么」，靠检索想起来；短期计划记「这几轮正在做什么」，
// 每轮都摆在注入里，不靠检索。人被打断后能接回原来的事，靠的就是这一小块活跃目标
// （Altmann & Trafton 2002, memory for goals）+ 外部清单，而不是把整张任务树都端在手里。
//
// 容量默认 4（Cowan 2001 的 4±1 个组块；可配 1~8）。淘汰分：
//   0.6·exp(−Δt/30min) + 0.4·重要度
// 时间越久越容易被挤下去，重要的事留得久一点。
//
// 这层只管「台面」，不管「任务树」：子任务多了应该压栈（第二层），不在这里堆。

import { 短句 } from './短句.js'
import { 提到 } from './景物.js'

export const 默认槽 = 4
export const 默认活小时 = 6   // 台面条目的寿命：超过这么久没再出现就彻底丢掉

// 同一句话的近义去重（2026-12-08）：『重启好了，再帮我检查一下吧』和
// 『重启好了，帮我检查一下吧』只差一个字，应该算同一件事。
const 二元组 = (s) => {
  const 文 = String(s || '').replace(/\s+/g, '')
  const 集 = new Set()
  for (let i = 0; i + 1 < 文.length; i += 1) 集.add(文.slice(i, i + 2))
  return 集
}
const 像 = (a, b) => {
  const A = String(a || '').trim()
  const B = String(b || '').trim()
  if (!A || !B) return false
  if (A === B || A.includes(B) || B.includes(A)) return true
  const 甲 = 二元组(A)
  const 乙 = 二元组(B)
  if (!甲.size || !乙.size) return false
  let 交 = 0
  for (const x of 甲) if (乙.has(x)) 交 += 1
  return 交 / (甲.size + 乙.size - 交) >= 0.75
}

const 清 = (s, 最多 = 64) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 最多)

/** 压一条进去：同一件事（字面相同或互相包含）就更新，不重复占位。 */
export function 压入(计划, 新条, 现在 = Date.now(), 槽 = 默认槽) {
  const 事 = 清(新条 && 新条.事)
  if (!事) return 整理(计划, 现在, 槽)
  const 重要度 = Math.max(0, Math.min(1, Number(新条 && 新条.重要度) || 0.4))
  const 源 = String((新条 && 新条.源) || '').slice(0, 6)
  const 引 = String((新条 && 新条.引) || '').slice(0, 24)
  const 键 = String((新条 && 新条.键) || '').slice(0, 32)
  const 条们 = (Array.isArray(计划) ? 计划 : []).map((x) => ({ ...x }))
  const 同 = 条们.find((x) => x && (
    (引 && x.引 && x.引 === 引) ||
    (键 && x.键 && x.键 === 键) ||
    (x.事 && (x.事 === 事 || x.事.includes(事) || 事.includes(x.事))) ||
    (键 && x.键 && 像(x.键, 键))
  ))
  if (同) {
    // 合并要留底（借记忆那边「不丢旧说法」的教训）：被并掉的原句记在 并了 里
    if (键 && 同.键 && 键 !== 同.键) {
      const 旧 = [...(Array.isArray(同.并了) ? 同.并了 : []), 同.键].filter(Boolean)
      同.并了 = [...new Set(旧)].slice(-3)
    }
    同.事 = (同.引 && 引 && 同.引 === 引) ? 事 : (事.length >= String(同.事 || '').length ? 事 : 同.事)
    同.引 = 引 || 同.引
    同.键 = 键 || 同.键
    const 添 = Array.isArray(新条 && 新条.并了) ? 新条.并了 : []
    if (添.length) 同.并了 = [...new Set([...(Array.isArray(同.并了) ? 同.并了 : []), ...添.filter(Boolean)])].slice(-3)
    同.重要度 = Math.max(Number(同.重要度) || 0, 重要度)
    同.源 = 源 || 同.源
    同.at = 现在
  } else {
    条们.push({ 事, 源, 重要度, at: 现在, ...(引 ? { 引 } : {}), ...(键 ? { 键 } : {}) })
  }
  return 整理(条们, 现在, 槽)
}

/** 排序 + 截断：最近的、最重要的留在台面上。 */
export function 整理(计划, 现在 = Date.now(), 槽 = 默认槽) {
  const 数 = Math.max(1, Math.min(8, Number(槽) || 默认槽))
  const 分 = (x) => {
    const 分钟 = Math.max(0, (现在 - (Number(x && x.at) || 现在)) / 60000)
    return 0.6 * Math.exp(-分钟 / 30) + 0.4 * (Math.max(0, Math.min(1, Number(x && x.重要度) || 0)))
  }
  return (Array.isArray(计划) ? 计划 : [])
    .filter((x) => x && 清(x.事))
    .filter((x) => 现在 - (Number(x.at) || 现在) < 默认活小时 * 3600000)
    .map((x) => ({ 事: 清(x.事), 源: String(x.源 || '').slice(0, 6), 重要度: Math.max(0, Math.min(1, Number(x.重要度) || 0)), at: Number(x.at) || 现在, ...(x.引 ? { 引: String(x.引).slice(0, 24) } : {}), ...(x.键 ? { 键: String(x.键).slice(0, 32) } : {}), ...(Array.isArray(x.并了) && x.并了.length ? { 并了: x.并了.map((y) => String(y).slice(0, 32)).slice(-3) } : {}), _分: 分(x) }))
    .sort((a, b) => b._分 - a._分)
    .slice(0, 数)
    .map(({ _分, ...x }) => x)
}

/** 余弦（只用来比两句话像不像；向量不全或长度不同就返回 -1）。 */
export function 弦(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || !a.length || a.length !== b.length) return -1
  let 点 = 0, 甲 = 0, 乙 = 0
  for (let i = 0; i < a.length; i += 1) {
    const x = Number(a[i]) || 0
    const y = Number(b[i]) || 0
    点 += x * y; 甲 += x * x; 乙 += y * y
  }
  if (!甲 || !乙) return -1
  return 点 / Math.sqrt(甲 * 乙)
}

/** 语义档：台面里已有同话题（余弦 ≥ 阈）就返回它的键，用来合并。拿不到向量时返回空串。 */
export function 语义同(计, 键, 向, 向量们 = {}, 阈 = 0.85) {
  if (!键 || !Array.isArray(向) || !向.length) return ''
  for (const x of (Array.isArray(计) ? 计 : [])) {
    if (!x || String(x.源 || '') !== '对话' || !x.键) continue
    const 旧向 = 向量们[x.键]
    if (!Array.isArray(旧向)) continue
    if (弦(向, 旧向) >= 阈) return x.键
  }
  return ''
}

/** 同类最多留几条（默认只限制「话题」，别让台面变成聊天流水）。 */
export function 限类(计划, 源 = '对话', 最多 = 2) {
  const 数 = Math.max(1, Number(最多) || 2)
  const 见 = { }
  return (Array.isArray(计划) ? 计划 : []).filter((x) => {
    const s = String((x && x.源) || '')
    if (s !== 源) return true
    见[s] = (见[s] || 0) + 1
    return 见[s] <= 数
  })
}

/** 注入用的一行；空台面返回空串。 */
export function 成行(计划, 现在 = Date.now(), 槽 = 默认槽) {
  const 用 = 整理(计划, 现在, 槽)
  if (!用.length) return ''
  return '（此刻手头：' + 用.map((x, i) => (i + 1) + '. ' + x.事).join('  ') + '）'
}

/** 一句话 → 台面上的那个「事」：去掉身份前缀、只取第一小句、限长。 */
export function 主题句(话) {
  let t = String(话 || '').trim()
  // 各种身份头：世界/QQ 的【…】、DSH 的 system-reminder、行首「名字：」
  t = t.replace(/^【[^】]{0,80}】\s*/, '')
  t = t.replace(/^<system-reminder>[\s\S]*?<\/system-reminder>\s*/i, '')
  t = t.replace(/^[^\s：:，,。]{1,10}[：:]\s*/, '')
  const 停 = t.search(/[。！？!?\n；;]/)
  if (停 > 0) t = t.slice(0, 停)
  return 短句(t, 24)
}

/** 台面上「他说的话」这一条：标成「话题」，标明是谁说的，原话放引号里。
 *  话题 ≠ 承诺：他说什么不等于她答应做（2026-12-08）。
 *  2026-12-08 晚试过再加「跟谁在聊」（群聊里写成「谁 → 和谁」），撤了：消息本身带身份头，
 *  谁在说话原文里就有；而名字截断（最多 3 个）会让她误以为「就这几个人在场」。 */
export function 对话条(主题, 说话人 = '') {
  const 话 = 清(主题)
  if (!话) return ''
  const 谁 = String(说话人 || '').trim().slice(0, 8) || '对方'
  return '话题（' + 谁 + '）：「' + 话 + '」'
}

/** 台面上「未了」这一条：写清是谁欠着的（她答应的 / 对方答应的 / 一起）。 */
export function 未了条(事, 欠方 = '', 天 = null) {
  const 事文 = 短句(事, 24)
  if (!事文) return ''
  const 谁 = String(欠方 || '').trim()
  const 标 = 谁 === '我' ? '我答应' : (谁 === '对方' ? '他答应' : (谁 === '一起' ? '一起' : ''))
  let 期 = ''
  if (天 !== null && 天 !== undefined && Number.isFinite(Number(天))) {
    const d = Number(天)
    if (d < -0.5) 期 = '（已逾期 ' + Math.max(1, Math.round(-d)) + ' 天）'
    else if (d <= 1) 期 = '（今天到期）'
  }
  return '未了' + (标 ? '（' + 标 + '）' : '') + '：' + 事文 + 期
}

/** 第三层：未了里已经做完/作废的，从台面上拿掉（按 引 对）。 */
export function 清掉做完的(计划, 待 = new Set()) {
  return (Array.isArray(计划) ? 计划 : []).filter((x) => !(x && x.源 === '未了' && x.引 && !待.has(String(x.引))))
}

/** 台面上「她自己在做的事」这一条：要有目标才上台面（光一个工具名是噪声）。 */
export function 工具条(名, 目标) {
  const n = String(名 || '').trim().slice(0, 16)
  const g = String(目标 || '').replace(/\s+/g, ' ').trim().slice(0, 14)
  if (!n || !g) return ''
  return '我在 ' + n + '：' + g
}

/** 台面上这些事牵涉到哪些景物（名字 / 显示名 / 别名都算），最多几个（2026-12-08 深夜）。
 *
 *  景物**不单独占一格**：台面只有 4 格，手头那件事本来就在里面了，再加一条「在想：海岸」
 *  等于同一件事占两格。所以景物在这里只当「落点」——它让注入里那句景物态度有机会被带出来：
 *  手上在画海岸那张画、这一句却没提海岸，她对那个地方的感觉也该在眼前（不然干着活会忘）。
 *  返回账上的键名，调用方拿去走已有的 景物句 + 同一条冷却，不新开一行。 */
export function 挂景(计划, 景表 = {}, 上限 = 2) {
  const 出 = []
  const 数 = Math.max(1, Number(上限) || 2)
  for (const x of (Array.isArray(计划) ? 计划 : [])) {
    for (const 名 of 提到(景表, 清(x && x.事))) {
      if (出.includes(名)) continue
      出.push(名)
      if (出.length >= 数) return 出
    }
  }
  return 出
}
