// lib/回忆.js —— 「想起一条的全文」（emo_recall 用，2026-12-06）
//
// 注入里每条记忆只带一小段（还会因为「糊了」再缩短）；这里给她一个按需展开的口子：
// 按 id 或关键词把完整正文、当时的指纹、出处（哪一轮哪一句）取出来。
//
// 借的是 billion-context 那个「摘要常驻、原文可按需还原」的思路：注入可以省，细节要取得到。
import { 拼回顾 } from './回顾.js'

const 本地 = (iso) => {
  const t = Date.parse(String(iso || ''))
  if (!Number.isFinite(t)) return ''
  return new Date(t).toLocaleString('sv-SE', { timeZone: 'Asia/Shanghai' }).slice(0, 16)
}

/** 按 id 找一条；支持前缀（em0e0b1c04-4 这种短写）。 */
export function 找一条(条目们 = [], id = '') {
  const 要 = String(id || '').trim()
  if (!要) return null
  const 列 = Array.isArray(条目们) ? 条目们 : []
  return 列.find((m) => m && String(m.id) === 要)
    || 列.find((m) => m && String(m.id || '').startsWith(要))
    || null
}

/** 指纹那一小句：当时是什么心情；补盖的不冒充；没有就直说。 */
export function 指纹话(m = {}) {
  const a = m && m.affect
  if (!a || !a.词) return '（没有指纹：写它时没记心情）'
  const 后补 = a.补盖 ? '（后来补的，不算当时）' : ''
  const 来自 = a.来自 ? '｜来自 ' + String(a.来自) : ''
  return '当时心里：' + String(a.词) + 后补 + 来自
}

/** 原话里混着 DSH 自己的注入（时间戳说明、<system-reminder> 块、上下文间隔说明）—— 先把这些剥掉，只留人说的那句。 */
export function 清原话(t) {
  let s = String(t || '')
  s = s.replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, ' ')
  // 已知的注入开头（各占一行，或者挤在同一行里）：整行扔掉
  const 注入头 = /^\s*(Time sampled\b|Elapsed since\b|Browser time zone\b|Current working directory\b|Approval prompts are disabled\b|The DSH file sandbox\b|这轮的消息来自)/i
  s = s.split(/\n+/).filter((l) => !注入头.test(l)).join('\n')
  // 有些注入是跟在人话后面的句子，不是整行
  s = s.replace(/Time sampled while preparing turn[\s\S]*?Interpret otherwise-unqualified dates and times in this zone\.?/g, ' ')
  s = s.replace(/Interpret otherwise-unqualified dates and times in this zone\.?/g, ' ')
  s = s.replace(/Elapsed since the preceding (step context|model-visible message):[^。\n]*/g, ' ')
  return s.replace(/\s+/g, ' ').trim()
}

/** 出处那一句。原话拿得到就带上，拿不到就说清在哪个会话的哪一条。 */
export function 出处话(m = {}, 原话 = '') {
  const r = m && m.ref
  if (!r || !r.session || !Number(r.seq)) return '（没有出处坐标）'
  const 净 = 清原话(原话)
  const 有原 = String(原话 || '').trim()
  const 头 = '出处：' + String(r.session).replace(/^session-/, '').slice(0, 12) + '… 第 ' + Number(r.seq) + ' 条'
  if (净) return 头 + ' —— 原话：「' + 净.slice(0, 200) + '」'
  // 拿到过原话、但剥完只剩系统注入（DSH 那条消息里本来就只有时间戳 / system-reminder）—— 别谎称「在别的会话里」
  if (有原) return 头 + '（原话只剩系统注入，剥掉就空了）'
  return 头 + '（原话在别的会话里，这边看不到）'
}

/**
 * 拼成给模型看的一段。
 * @param {Array} 条们   [{ m, 分? }]
 * @param {{词?: string, 原话Of?: (m)=>string}} 参
 */
export function 拼出来(条们 = [], 参 = {}) {
  const 列 = (Array.isArray(条们) ? 条们 : []).filter((x) => x && x.m)
  if (!列.length) return '没有找到相关的记忆。换个说法、少给几个词，或者去面板【记忆】里翻翻。'
  const 头 = '记起 ' + 列.length + ' 条' + (参.词 ? '（关键词「' + String(参.词).slice(0, 30) + '」）' : '') + '：'
  const 行 = 列.map((x, i) => {
    const m = x.m
    const 数 = (v) => Math.round(Number(v) * 100) / 100
    // 字面检索分 / 语义相似度分开标：语义那一路没有「检索分」，标成同一个数会让人以为是一回事
    const 分 = Number.isFinite(Number(x.分)) && Number(x.分) > 0 ? '｜检索分 ' + 数(x.分) : ''
    const 语 = Number.isFinite(Number(x.语义)) && Number(x.语义) > 0 ? '｜语义 ' + 数(x.语义) : ''
    const 重 = '｜重要 ' + (Math.round((Number(m.importance) || 0) * 100) / 100)
    // 回顾（2026-12-07）：这条曾经被回头看过 —— 当时以为……现在看……
    const 顾 = (() => { try { return 拼回顾(m) } catch { return '' } })()
    return [
      (i + 1) + '. ' + (本地(m.at || m.createdAt) || '（没记时间）') + ' ' + 指纹话(m) + 分 + 语 + 重,
      '   正文：' + String(m.text || '').replace(/\s+/g, ' '),
      '   ' + 出处话(m, 参.原话Of ? 参.原话Of(m) : ''),
      ...(顾 ? ['   ' + 顾] : []),
    ].join('\n')
  })
  return 头 + '\n' + 行.join('\n')
}
