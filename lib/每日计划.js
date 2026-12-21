// lib/每日计划.js —— 跨 harness 的卡级「每日计划」（2026-12-20，第一版只做作息一节）
//
// 做什么：同一张人设卡的会话（DSH / Codex / Claude Code）共用一份「今日计划（按目标夜）」：
//   · 意愿（分项：希望入睡 / 最早入睡 / 最晚入睡 / 希望起床 / 固定起床；带类型、来源会话、备注）
//   · 由意愿算出来的计划（纯函数）
//   · 作息习惯（手动设置优先；统计只作建议，不写进计划强制）
//   · 到点起床提醒标记（按卡 + 目标夜 + 起床时刻去重）
// 约定本身不进这里：约定由大肥鱼记进记忆（remember / 未了）；这里只收从约定里抽出来的时间约束。
// 文件：~/.dsh/emotion-memory/人设卡数据/<卡id>/每日计划.json（文件锁 + 原子写 + 版本号；坏文件不覆盖）。
//
// 目标夜口径：本地日历日期 D 的 12:00（含）→ 次日 12:00（不含），记在 D 名下；18:00 只是夜间提醒的起点。
// 实际睡眠不存这里（在 心情睡眠.json 的睡眠记录里），历史实际起止由调用方按睡眠记录派生。

import fs from 'node:fs'
import { join, dirname } from 'node:path'
import { createHash, randomBytes } from 'node:crypto'
import { writeFileAtomicSync } from './atomic-file.mjs'
import { 带文件锁 } from './文件锁.mjs'
import { 卡数据目录, 读卡心情睡眠 } from './卡数据.js'
import { 圆均 } from './节律.js'

export const 每日计划文件 = (卡id) => join(卡数据目录(卡id), '每日计划.json')
const 空书 = () => ({ 版本: 2, 作息习惯: {}, 计划: {}, 最近夜晚: [], 操作记录: [] })
const 补 = (n) => String(n).padStart(2, '0')
const 浅 = (v) => { try { return JSON.parse(JSON.stringify(v)) } catch { return v } }
const 纯对象 = (v) => (v && typeof v === 'object' && !Array.isArray(v)) ? v : {}

// ── 时区工具（纯函数，不读时钟） ──────────────────────────────────────
export function 时区片(ms, 时区 = '') {
  const t = Number(ms) || Date.now()
  try {
    if (时区) {
      const f = new Intl.DateTimeFormat('en-US', {
        timeZone: String(时区), hour12: false,
        year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
      })
      const 片 = Object.fromEntries(f.formatToParts(new Date(t)).map((x) => [x.type, x.value]))
      return { y: Number(片.year), m: Number(片.month), d: Number(片.day), 时: Number(片.hour) % 24, 分: Number(片.minute) || 0 }
    }
  } catch { /* 时区写错就跟系统 */ }
  const d = new Date(t)
  return { y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate(), 时: d.getHours(), 分: d.getMinutes() }
}
function 本地ms(y, mo, d, h, mi, 时区 = '') {
  let guess = Date.UTC(y, mo - 1, d, h, mi, 0)
  for (let i = 0; i < 3; i += 1) {
    const 片 = 时区片(guess, 时区)
    const 见 = Date.UTC(片.y, 片.m - 1, 片.d, 片.时, 片.分, 0)
    const 要 = Date.UTC(y, mo - 1, d, h, mi, 0)
    if (见 === 要) break
    guess += 要 - 见
  }
  return guess
}
const 日期串 = (y, mo, d) => String(y) + '-' + 补(mo) + '-' + 补(d)
function 加天(y, mo, d, n) {
  const t = new Date(Date.UTC(y, mo - 1, d) + n * 86400000)
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() }
}

/** 一个时刻属于哪一个目标夜（本地 12:00 之前算前一天那一夜）。 */
export function 目标夜(ms, 时区 = '') {
  const 片 = 时区片(ms, 时区)
  if (片.时 >= 12) return 日期串(片.y, 片.m, 片.d)
  const 昨 = 加天(片.y, 片.m, 片.d, -1)
  return 日期串(昨.y, 昨.m, 昨.d)
}
const 是日期 = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(String(s)) &&
  Number.isFinite(Date.parse(s + 'T00:00Z')) && new Date(s + 'T00:00Z').toISOString().slice(0, 10) === s
function 拆日期(s) {
  const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!m) return null
  return { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) }
}
/** 目标夜里某个「HH:MM」对应的绝对时刻（hh>=12 → 当天；hh<12 → 次日）。 */
export function 该夜时刻ms(夜, hhmm, 时区 = '') {
  const 夜日 = 拆日期(夜)
  const m = String(hhmm || '').match(/^(\d{1,2}):(\d{2})$/)
  if (!夜日 || !m) return null
  const hh = Number(m[1]), mm = Number(m[2])
  const 日 = hh >= 12 ? 夜日 : 加天(夜日.y, 夜日.m, 夜日.d, 1)
  return 本地ms(日.y, 日.m, 日.d, hh, mm, 时区)
}
export function 该夜分(夜, hhmm) {
  const m = String(hhmm || '').match(/^(\d{1,2}):(\d{2})$/)
  if (!m) return null
  const hh = Number(m[1]), mm = Number(m[2])
  return (hh >= 12 ? hh * 60 + mm : (hh + 24) * 60 + mm)
}
export function 分话钟(分) {
  if (!Number.isFinite(分)) return ''
  const n = ((Math.round(分) % 1440) + 1440) % 1440
  return 补(Math.floor(n / 60)) + ':' + 补(n % 60)
}
export function 时刻话(ms, 时区 = '') {
  if (!Number.isFinite(Number(ms))) return ''
  const 片 = 时区片(Number(ms), 时区)
  return 补(片.时) + ':' + 补(片.分)
}

// ── 读 / 写 ────────────────────────────────────────────────────────────
function 读json(文件) {
  let 文 = ''
  try { 文 = fs.readFileSync(文件, 'utf8') } catch (e) {
    const 码 = String((e && e.code) || '')
    if (码 === 'ENOENT') return { 缺: true }
    return { 错: '读不了（' + (码 || (e && e.message) || '未知错误') + '）' }
  }
  try { return { 值: JSON.parse(文.replace(/^\uFEFF/, '')) } }
  catch (e) { return { 错: 'JSON 坏了（' + String((e && e.message) || e).slice(0, 60) + '）' } }
}
function 写json(文件, 值) {
  try {
    fs.mkdirSync(dirname(文件), { recursive: true })
    writeFileAtomicSync(文件, JSON.stringify(值, null, 2))
    return { ok: true }
  } catch (e) { return { ok: false, 错: String((e && e.message) || e) } }
}
const 对象 = v => v !== null && typeof v === 'object' && !Array.isArray(v)
const 是钟面 = v => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v)
function 计划可读(计划) {
  if (计划 == null) return true
  if (!对象(计划)) return false
  if (!Object.keys(计划).length) return true
  if (!对象(计划.入睡) || !对象(计划.起床)) return false
  if (['依据', '冲突'].some(k => 计划[k] != null && !Array.isArray(计划[k]))) return false
  return [计划.入睡.目标, 计划.入睡.最早, 计划.入睡.最晚, 计划.起床.固定, 计划.起床.希望]
    .every(v => v == null || (typeof v === 'string' && Number.isFinite(Date.parse(v))))
}

// 验证整本再写。不能过滤损坏的意愿后把剩下的内容当完整数据保存。
function 查书(值) {
  const 坏 = 字段 => ({ ok: false, 错: '每日计划格式不对（' + 字段 + '），已保留原文件' })
  if (!对象(值) || (值.版本 !== undefined && 值.版本 !== 2)) return 坏('版本')
  const 书 = { ...空书(), ...值 }
  if (!对象(书.作息习惯) || !对象(书.计划)) return 坏('作息习惯或计划')
  if (!Array.isArray(书.最近夜晚) || 书.最近夜晚.some(x =>
    !对象(x) || !是日期(x.目标夜) || !计划可读(x.计划))) return 坏('最近夜晚')
  if (!Array.isArray(书.操作记录) || 书.操作记录.some(x =>
    !对象(x) || typeof x.号 !== 'string' || typeof x.键 !== 'string')) return 坏('操作记录')
  for (const [夜, 页] of Object.entries(书.计划)) {
    if (!是日期(夜) || !对象(页) || !Array.isArray(页.意愿) ||
        !计划可读(页.计划) || (页.已提醒 !== undefined && !对象(页.已提醒))) return 坏(夜)
    for (const x of 页.意愿) {
      if (!对象(x) || !字段们.includes(x.字段) || !是钟面(x.值) ||
          (x.目标夜 !== undefined && x.目标夜 !== 夜) ||
          (x.来源 !== undefined && !对象(x.来源)) ||
          (x.约定ID !== undefined && !约定ID样式.test(String(x.约定ID || '')))) return 坏(夜 + ' 的意愿')
    }
    页.已提醒 ??= {}
    if (页.计划 && !Object.keys(页.计划).length) 页.计划 = null
  }
  return { ok: true, 书 }
}

/** 读每日计划：缺（还没建）和读不了 / 坏文件分开。 */
export function 读每日计划(卡id) {
  if (!卡id) return { ok: true, 缺: true, 数据: 空书() }
  const r = 读json(每日计划文件(卡id))
  if (r.缺) return { ok: true, 缺: true, 数据: 空书() }
  if (r.错) return { ok: false, 错: '每日计划' + r.错 }
  const v = 查书(r.值)
  if (!v.ok) return v
  return { ok: true, 缺: false, 数据: v.书 }
}
function 改每日计划(卡id, 改法) {
  if (!卡id) return { ok: false, 错: '缺卡 id' }
  const 文件 = 每日计划文件(卡id)
  try {
    return 带文件锁(文件, () => {
      const r = 读每日计划(卡id)
      if (!r.ok) return r
      const 数据 = r.数据
      const 果 = 改法(数据, r.缺)
      if (!果 || !果.写) return 果 || { ok: false, 错: '没有改动' }
      const 写 = 写json(文件, 数据)
      if (!写.ok) return 写
      return { ...果, ok: true, 数据 }
    }, { 名字: '卡级每日计划' })
  } catch (e) { return { ok: false, 错: String((e && e.message) || e) } }
}

// ── 时间文本解析 ───────────────────────────────────────────────────────
const 字段们 = ['希望入睡', '最早入睡', '最晚入睡', '希望起床', '固定起床']
const 入睡字段 = new Set(['希望入睡', '最早入睡', '最晚入睡'])
const 等级 = { 用户指定: 3, 约定: 2, 自身意愿: 1 }
const 转半 = (s) => String(s || '').replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
function 转数(s) {
  s = String(s || '').trim()
  if (/^\d+$/.test(s)) return Number(s)
  const 数 = { 零: 0, 〇: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 }
  if (s === '十') return 10
  if (s.includes('十')) {
    const i = s.indexOf('十')
    const 十位 = i === 0 ? 1 : (数[s.slice(0, i)] || 0)
    const 个位 = s[i + 1] ? (数[s.slice(i + 1)] || 0) : 0
    return 十位 * 10 + 个位
  }
  return 数[s] != null ? 数[s] : NaN
}
const 期词 = ['明天早上', '明天早晨', '今天早上', '今天早晨', '今晚', '今夜', '明晚', '明夜', '明早', '明晨', '昨晚', '昨夜', '今早', '今晨', '明天', '后天', '今天', '早上', '早晨', '上午', '中午', '下午', '傍晚', '晚上', '夜里', '凌晨']
function 找钟面(文) {
  const t = 转半(文).replace(/\s+/g, '')
  // 带时区的完整 ISO
  let m = t.match(/(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::\d{2})?(?:\.\d+)?(Z|[+-]\d{2}:?\d{2})/)
  if (m) {
    const s = m[0].replace(/([+-]\d{2})(\d{2})$/, '$1:$2')
    if (!是日期(s.slice(0, 10))) return null
    const ms = Date.parse(s)
    if (Number.isFinite(ms)) return { ms, 期: '', 有日期: true, 原: m[0] }
    return null
  }
  // 本地日期 + 钟点
  m = t.match(/(\d{4})[-/年](\d{1,2})[-/月](\d{1,2})[日号]?[T\s]*(\d{1,2})[:：时点](\d{1,2})?分?/)
  if (m) {
    const hh = Number(m[4]), mm = Number(m[5] || 0)
    const 日 = { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) }
    if (!是日期(日期串(日.y, 日.m, 日.d)) || hh > 23 || mm > 59) return null
    return { 日, hh, mm, 期: '', 有日期: true, 原: m[0] }
  }
  // 相对时长（再过半小时 / 再过 20 分钟 / 等一会儿）
  m = t.match(/(?:再过?|等|待会|呆会)?([0-9]+|[一二两三四五六七八九十半]+)个?(半)?(小时|分钟|分)/)
  if (m) {
    let 分钟 = 0
    if (m[1] === '半') 分钟 = 30 * (m[3] === '小时' ? 1 : 1)
    else {
      const n = 转数(m[1])
      if (Number.isFinite(n)) 分钟 = n * (m[3] === '小时' ? 60 : 1)
    }
    if (m[2] === '半' && m[3] === '小时') 分钟 += 30
    if (分钟 > 0 && /(过|等|再|还有|差不多|大概)/.test(t)) return { 相对分钟: 分钟, 期: '', 有日期: false, 原: m[0] }
  }
  // 期词
  let 期 = ''
  for (const w of 期词) { if (t.includes(w)) { 期 = w; break } }
  // 数字 colon 钟点
  m = t.match(/(?<!\d)([01]?\d|2[0-3])[:：]([0-5]\d)(?!\d)/)
  if (m) return { hh: Number(m[1]), mm: Number(m[2]), 数字钟面: true, 期, 有日期: false, 原: m[0] }
  // 中文 / 数字 几点
  m = t.match(/([0-9]{1,2}|[一二两三四五六七八九十]{1,3})[点时](?:(半|一刻|三刻|整)|([零一二三四五六七八九十0-9]{1,3})分?)?/)
  if (m) {
    const hh = 转数(m[1])
    let mm = 0
    if (m[2] === '半') mm = 30
    else if (m[2] === '一刻') mm = 15
    else if (m[2] === '三刻') mm = 45
    else if (m[3]) mm = 转数(m[3])
    if (Number.isFinite(hh) && Number.isFinite(mm) && hh <= 24 && mm <= 59) return { hh: hh % 24, mm, 期, 有日期: false, 原: m[0] }
  }
  return null
}

/**
 * 解析一条时间文本（值）到目标夜 + HH:MM。
 * 选项：{ 字段, 现在, 时区, 目标夜? }；字段缺省按「希望入睡」。
 * 返回 { ok, 目标夜, 值: 'HH:MM', ms } 或 { ok:false, 错 }。
 */
export function 解析时刻文本(值, { 字段 = '希望入睡', 现在 = Date.now(), 时区 = '', 目标夜: 指定夜 = '' } = {}) {
  const 文 = String(值 == null ? '' : 值).trim()
  if (!文) return { ok: false, 错: '缺时间' }
  const 已夜 = 是日期(指定夜) ? 指定夜 : ''
  const 钟 = 找钟面(文)
  if (!钟) return { ok: false, 错: '没认出时间（写「22:00」「今晚九点」「2026-12-19T22:00」这类）' }
  if (钟.相对分钟) {
    const ms = 现在 + 钟.相对分钟 * 60000
    return { ok: true, 目标夜: 目标夜(ms, 时区), 值: 时刻话(ms, 时区), ms }
  }
  // 自带完整日期（有日 / 带时区 ISO）
  if (钟.ms !== undefined) {
    const 夜 = 目标夜(钟.ms, 时区)
    return { ok: true, 目标夜: 夜, 值: 时刻话(钟.ms, 时区), ms: 钟.ms }
  }
  if (钟.日) {
    const ms = 本地ms(钟.日.y, 钟.日.m, 钟.日.d, 钟.hh, 钟.mm, 时区)
    return { ok: true, 目标夜: 目标夜(ms, 时区), 值: 补(钟.hh) + ':' + 补(钟.mm), ms }
  }
  const 睡 = 入睡字段.has(字段) || !字段 || /睡/.test(String(字段))
  const 期 = String(钟.期 || '')
  let hh = 钟.hh
  const mm = 钟.mm
  let 日偏 = 0                       // 相对今天的日数
  const 时片 = 时区片(现在, 时区)
  const 今天 = { y: 时片.y, m: 时片.m, d: 时片.d }
  const 是早词 = /早上|早晨|上午|凌晨|今早|今晨|明早|明晨/.test(期)
  const 是晚词 = /下午|傍晚|晚上|夜里/.test(期)
  const 是今晚词 = /今晚|今夜|明晚|明夜|昨晚|昨夜|明天|今天|后天/.test(期)
  if (是早词) {
    // 早上时段：原样
  } else if (是晚词) {
    if (hh < 12) hh += 12
    else if (hh === 12) { hh = 0; 日偏 += 1 }
  } else if (睡 && !钟.数字钟面) {
    // 纯 HH:MM 保留 24 小时制。口语「今晚九点」和「明晚九点」才推断晚间。
    if (hh === 12) { hh = 0; 日偏 += 1 }
    else if (hh >= 6 && hh < 12) hh += 12
    else if (hh >= 1 && hh < 6 && (期 || 时片.时 >= 12)) 日偏 += 1
  }
  const 今天时 = 时区片(现在, 时区).时
  // 「明天 / 明早 / 明晚」在凌晨（< 5 点）还算今天：01:00 说「明早七点」指的是今天早上 7 点
  const 明偏 = 今天时 < 5 ? 0 : 1
  if (期) {
    if (/明晚|明夜/.test(期)) 日偏 += 明偏
    else if (/明早|明晨|明天/.test(期)) 日偏 += 明偏
    else if (/昨晚|昨夜/.test(期)) 日偏 -= 1
    else if (/后天/.test(期)) 日偏 += 2
    // 今晚 / 今天 / 今早 / 早上 / 晚上 / 凌晨：从今天起找「刚过就顺延」
  }
  let 日 = 加天(今天.y, 今天.m, 今天.d, 日偏)
  let ms = 本地ms(日.y, 日.m, 日.d, hh % 24, mm, 时区).valueOf()
  if (hh >= 24) { 日 = 加天(日.y, 日.m, 日.d, 1); hh -= 24; ms = 本地ms(日.y, 日.m, 日.d, hh, mm, 时区) }
  const 明词 = /明早|明晨|明晚|明夜|明天/.test(期)
  if (!期) {
    // 没写日期：取不早于现在的下一次（已经过了就明天）
    if (ms <= 现在 - 5 * 60000) { const 日2 = 加天(日.y, 日.m, 日.d, 1); ms = 本地ms(日2.y, 日2.m, 日2.d, hh, mm, 时区) }
  } else if (明词 && ms <= 现在 - 5 * 60000) {
    // 凌晨说的「明早七点」过了就顺延一天；下午说的「明早」已经 +1，过了也顺延
    const 日2 = 加天(日.y, 日.m, 日.d, 1); ms = 本地ms(日2.y, 日2.m, 日2.d, hh, mm, 时区)
  } else if (是今晚词 && !明词 && !/昨晚|昨夜|后天/.test(期) && ms <= 现在 - 5 * 60000) {
    // 「今晚九点」已经过了（比如 22 点说今晚九点）——仍记在今晚，不擅自改到明天
  } else if (!是今晚词 && ms <= 现在 - 5 * 60000) {
    // 只有时段词（晚上 / 早上 / 凌晨）：过了就顺延到下一次
    const 日2 = 加天(日.y, 日.m, 日.d, 1); ms = 本地ms(日2.y, 日2.m, 日2.d, hh, mm, 时区)
  }
  // 指定了目标夜、值里没写日期也没写期词：按那一夜放
  if (已夜 && !钟.有日期 && !期) {
    const t = 该夜时刻ms(已夜, 补(hh % 24) + ':' + 补(mm), 时区)
    if (t !== null) ms = t
  } else if (已夜 && !钟.有日期 && /^今晚|今夜|今天$/.test(期)) {
    const t = 该夜时刻ms(已夜, 补(hh % 24) + ':' + 补(mm), 时区)
    if (t !== null) ms = t
  }
  const 片 = 时区片(ms, 时区)
  const 夜 = 目标夜(ms, 时区)
  return { ok: true, 目标夜: 夜, 值: 补(片.时) + ':' + 补(片.分), ms }
}

/** 给作息识别用：从一句里认「睡 / 起」的钟点与目标夜。 */
export function 认句里时刻(句, { 动作 = '睡', 现在 = Date.now(), 时区 = '' } = {}) {
  const 字段 = 动作 === '起' ? '希望起床' : '希望入睡'
  const r = 解析时刻文本(句, { 字段, 现在, 时区 })
  return r.ok ? r : null
}

// ── 协调：意愿 → 计划 ────────────────────────────────────────────────
const 类型秩 = (t) => 等级[String(t || '')] || 1
const 时值 = x => Number(x.来源时间) || Date.parse(String(x.于 || '')) || 0
function 选最(项们, 字段) {
  const 列 = 项们.filter((x) => x && x.字段 === 字段 && /^\d{2}:\d{2}$/.test(String(x.值 || '')))
  if (!列.length) return null
  列.reverse().sort((a, b) => (类型秩(b.类型) - 类型秩(a.类型)) || (时值(b) - 时值(a)))
  return 列[0]
}
/** 由一夜的意愿算出计划（纯函数）。返回值里的时间都是 ISO（UTC 串）或 null。 */
export function 算计划(夜数据, { 目标夜: 夜 = '', 时区 = '', 旧计划 = null } = {}) {
  const 项们 = Array.isArray(夜数据 && 夜数据.意愿) ? 夜数据.意愿.filter((x) => x && 字段们.includes(String(x.字段 || ''))) : []
  const 最早项 = 项们.filter((x) => x.字段 === '最早入睡' && /^\d{2}:\d{2}$/.test(String(x.值 || ''))).sort((a, b) => 该夜分(夜, b.值) - 该夜分(夜, a.值))
  const 最晚项 = 项们.filter((x) => x.字段 === '最晚入睡' && /^\d{2}:\d{2}$/.test(String(x.值 || ''))).sort((a, b) => 该夜分(夜, a.值) - 该夜分(夜, b.值))
  const 希望项 = 选最(项们, '希望入睡')
  const 起床希望项 = 选最(项们, '希望起床')
  const 固定项 = 选最(项们, '固定起床')
  const 冲突 = []
  const 依据们 = []
  const 记依据 = (x) => { if (x && x.类型 && !依据们.includes(x.类型)) 依据们.push(x.类型) }
  let 最早分 = 最早项.length ? 该夜分(夜, 最早项[0].值) : null
  let 最晚分 = 最晚项.length ? 该夜分(夜, 最晚项[0].值) : null
  if (最早分 !== null && 最晚分 !== null && 最早分 > 最晚分) {
    冲突.push('最早入睡 ' + 最早项[0].值 + ' 晚于最晚入睡 ' + 最晚项[0].值)
    记依据(最晚项[0]); 记依据(最早项[0])
  }
  let 目标分 = 希望项 ? 该夜分(夜, 希望项.值) : null
  if (目标分 !== null) {
    记依据(希望项)
    if (最早分 !== null && 目标分 < 最早分) {
      冲突.push('希望入睡 ' + 希望项.值 + ' 早于最早入睡 ' + 最早项[0].值)
      if (!(最晚分 !== null && 最早分 > 最晚分)) 目标分 = 最早分
      记依据(最早项[0])
    }
    if (最晚分 !== null && 目标分 > 最晚分) {
      冲突.push('希望入睡 ' + 希望项.值 + ' 晚于最晚入睡 ' + 最晚项[0].值)
      目标分 = 最晚分
      记依据(最晚项[0])
    }
  } else {
    // 没有「希望入睡」：有最晚入睡就用它当目标；只有「最早入睡」时它只是下限，不自动当目标
    if (最晚分 !== null) 目标分 = 最晚分
    if (最早分 !== null) 记依据(最早项[0])
    if (最晚分 !== null) 记依据(最晚项[0])
  }
  if (目标分 !== null && 最早分 !== null) { const x = 最早项[0]; if (该夜分(夜, x.值) === 最早分) 记依据(x) }
  if (目标分 !== null && 最晚分 !== null) { const x = 最晚项[0]; if (该夜分(夜, x.值) === 最晚分) 记依据(x) }
  const 目标钟 = 目标分 === null ? '' : 分话钟(目标分)
  const 最早钟 = 最早分 === null ? '' : 分话钟(最早分)
  const 最晚钟 = 最晚分 === null ? '' : 分话钟(最晚分)
  const 起床希望钟 = 起床希望项 ? String(起床希望项.值) : ''
  const 固定钟 = 固定项 ? String(固定项.值) : ''
  记依据(起床希望项); 记依据(固定项)
  const 钟到iso = (钟) => {
    if (!钟) return null
    const ms = 该夜时刻ms(夜, 钟, 时区)
    return ms === null ? null : new Date(ms).toISOString()
  }
  const 新 = {
    入睡: { 目标: 钟到iso(目标钟), 最早: 钟到iso(最早钟), 最晚: 钟到iso(最晚钟) },
    起床: { 希望: 钟到iso(起床希望钟), 固定: 钟到iso(固定钟) },
    依据: 依据们,
    冲突,
  }
  const 同 = (a, b) => Boolean(a?.入睡 && a?.起床 && b?.入睡 && b?.起床 &&
    String(a.入睡.目标 || '') === String(b.入睡.目标 || '') && String(a.入睡.最早 || '') === String(b.入睡.最早 || '') &&
    String(a.入睡.最晚 || '') === String(b.入睡.最晚 || '') &&
    String(a.起床.希望 || '') === String(b.起床.希望 || '') && String(a.起床.固定 || '') === String(b.起床.固定 || ''))
  const 变 = !同(新, 旧计划)
  const 旧版 = Number(旧计划 && 旧计划.版本) || 0
  return { 计划: { ...新, 版本: 变 ? 旧版 + 1 : (旧版 || 1), 更新于: 变 ? new Date().toISOString() : String((旧计划 && 旧计划.更新于) || new Date().toISOString()) }, 变, 新, 旧: 旧计划 || null }
}

// ── 文本摘要 ───────────────────────────────────────────────────────────
export function 计划摘要(卡id, { 现在 = Date.now(), 时区 = '', 夜 = '' } = {}) {
  const 读 = 读每日计划(卡id)
  if (!读.ok) return { ok: false, 错: 读.错, 文本: '' }
  const 数据 = 读.数据
  const 目标 = 是日期(夜) ? 夜 : 目标夜(现在, 时区)
  const 夜数据 = 数据.计划[目标] || { 意愿: [], 计划: null, 已提醒: {} }
  const 计划 = 夜数据.计划 && 夜数据.计划.入睡 ? 夜数据.计划 : 算计划(夜数据, { 目标夜: 目标, 时区, 旧计划: 夜数据.计划 }).计划
  const 行 = []
  行.push('目标夜：' + 目标 + '（本地中午 12:00 到次日 12:00）')
  const 时 = (iso) => iso ? 时刻话(Date.parse(iso), 时区) : ''
  if (计划.入睡.目标 || 计划.入睡.最早 || 计划.入睡.最晚) {
    const 片 = []
    if (计划.入睡.目标) 片.push('预计 ' + 时(计划.入睡.目标) + ' 入睡')
    if (计划.入睡.最早) 片.push('最早 ' + 时(计划.入睡.最早))
    if (计划.入睡.最晚) 片.push('最晚 ' + 时(计划.入睡.最晚))
    行.push('协调结果：' + 片.join('、') + (计划.依据 && 计划.依据.length ? '（依据：' + 计划.依据.join('、') + '）' : ''))
  } else 行.push('协调结果：今晚还没有作息计划')
  if (计划.起床.希望 || 计划.起床.固定) {
    行.push('起床：' + [计划.起床.希望 ? '希望 ' + 时(计划.起床.希望) : '', 计划.起床.固定 ? '固定 ' + 时(计划.起床.固定) : ''].filter(Boolean).join('、'))
  }
  if (计划.冲突 && 计划.冲突.length) 行.push('冲突：' + 计划.冲突.join('；') + '（请她自己协商，别默默删掉任一项）')
  if (Array.isArray(夜数据.意愿) && 夜数据.意愿.length) {
    行.push('意愿：')
    for (const x of 夜数据.意愿) {
      行.push('- [' + String(x.字段 || '') + '] ' + String(x.值 || '') + '（' + String(x.类型 || '自身意愿') + '；' + String((x.来源 && x.来源.会话) || '?') + '）' + (x.备注 ? '备注：' + String(x.备注).slice(0, 40) : '') + (x.事项ID ? ' 事项 ' + x.事项ID : '') + (x.约定ID ? ' 约定 ' + x.约定ID : '') + (x.id ? ' #' + x.id : ''))
    }
  }
  // 作息习惯：手动优先，统计只当建议
  const 惯 = 数据.作息习惯 || {}
  if (惯.来源 === '手动' && (惯.睡点 || 惯.醒点)) {
    行.push('作息习惯（手动）：' + (惯.睡点 ? '约 ' + 惯.睡点 + ' 睡' : '') + (惯.睡点 && 惯.醒点 ? '、' : '') + (惯.醒点 ? '约 ' + 惯.醒点 + ' 起' : ''))
  } else {
    let 觉 = null
    try {
      const 心睡 = 读卡心情睡眠(卡id)
      if (心睡 && 心睡.ok) 觉 = (心睡.数据 && 心睡.数据.睡眠) || {}
    } catch { 觉 = null }
    const 睡 = 圆均(Array.isArray(觉 && 觉.睡点们) ? 觉.睡点们 : [], 23)
    const 醒 = 圆均(Array.isArray(觉 && 觉.醒点们) ? 觉.醒点们 : [], 7)
    const 样 = Math.min(睡.数, 醒.数)
    if (样 >= 3) 行.push('作息习惯（统计建议，最近 ' + 样 + ' 次主睡眠）：睡点约 ' + 分话钟(睡.值 * 60) + '、醒点约 ' + 分话钟(醒.值 * 60))
    else 行.push('作息习惯：还没形成个人习惯（样本 ' + 样 + ' 个 < 3），先按 23:00 睡 / 07:00 起参考')
  }
  return { ok: true, 目标夜: 目标, 计划, 夜数据, 文本: 行.join('\n') }
}

// ── 动作 ───────────────────────────────────────────────────────────────
const 新意愿ID = () => 'wy-' + randomBytes(5).toString('hex')
const 新操作号 = () => 'op-' + randomBytes(6).toString('hex')
// 2026-12-20：跨「每日计划 / 未了 / 记忆」的约定编号（yd- + 4~24 位小写字母数字）。
//   和 事项ID 分开：事项ID 只管「同一会话同一夜同类型同字段」的替换；约定ID 跟着这一件约定本身走（改期 / 换字段也沿用）。
export const 约定ID样式 = /^yd-[a-z0-9]{4,24}$/
const 新约定ID = () => 'yd-' + randomBytes(4).toString('hex')
/** 净一下约定ID：{ ok, 空, 值 } 或 { ok:false, 错 }。 */
export function 净约定ID(v) {
  if (v == null) return { ok: true, 空: true, 值: '' }
  const s = String(v).trim().toLowerCase()
  if (!s) return { ok: true, 空: true, 值: '' }
  if (!约定ID样式.test(s)) return { ok: false, 错: '约定ID 要写成 yd- 开头加 4~24 位小写字母或数字（例如 yd-1a2b3c4d）' }
  return { ok: true, 空: false, 值: s }
}
function 净文(v, 长 = 40) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, 长) }
function 清旧夜(数据, 当前夜, 现在) {
  const 序 = Object.keys(数据.计划).filter(是日期).sort()
  for (const 夜 of 序) {
    if (夜 < 当前夜) {
      const 夜数据 = 数据.计划[夜]
      if (夜数据 && Array.isArray(夜数据.意愿) && 夜数据.意愿.length) {
        数据.最近夜晚.push({ 目标夜: 夜, 计划: 浅(夜数据.计划 || {}), 归档于: new Date(现在).toISOString() })
      }
      delete 数据.计划[夜]
    }
  }
  if (数据.最近夜晚.length > 14) 数据.最近夜晚 = 数据.最近夜晚.slice(-14)
}
const 夜数据取 = (数据, 夜) => {
  if (!数据.计划[夜] || typeof 数据.计划[夜] !== 'object') 数据.计划[夜] = { 意愿: [], 计划: null, 已提醒: {} }
  const 夜数据 = 数据.计划[夜]
  if (!Array.isArray(夜数据.意愿)) 夜数据.意愿 = []
  if (!夜数据.已提醒 || typeof 夜数据.已提醒 !== 'object') 夜数据.已提醒 = {}
  return 夜数据
}

// 事项与调用分开编号。前者决定替换哪一项，后者用于识别迟到的重试。
const 摘要号 = parts => createHash('sha256').update(JSON.stringify(parts)).digest('hex')
const 事项键 = (夜, x) => 摘要号([夜, x.来源?.宿主 || 'dsh', x.来源?.会话 || '', x.类型, x.字段, x.事项ID || ''])
function 来源顺序(上下文, 原消息) {
  const 序 = Number(上下文.消息序号 || /#(\d+)$/.exec(原消息)?.[1])
  const 时间 = Number(上下文.消息时间)
  return {
    ...(Number.isSafeInteger(序) && 序 > 0 ? { 序 } : {}),
    ...(Number.isFinite(时间) && 时间 > 0 ? { 时间 } : {}),
  }
}
function 更早(新, 旧) {
  if (新.序 && 旧.序 && 新.序 !== 旧.序) return 新.序 < 旧.序
  return Boolean(新.时间 && 旧.时间 && 新.时间 < 旧.时间)
}

/**
 * 执行一个每日计划动作。纯逻辑 + 文件锁。
 * 参数：{ 动作:'看'|'提意愿'|'撤意愿'|'定习惯', 字段, 值, 类型, 备注, 原因, 目标夜, ID, 事项ID, 睡点, 醒点, 原消息 }
 * 上下文：{ 会话, 宿主, 说话人, 主人, 现在, 时区, 操作号 }
 * 返回：{ ok, 错?, 消息, 变动? }；变动 = { 目标夜, 前, 后 }（只有协调结果真的变了才有）。
 */
export function 执行计划动作(卡id, 参数, 上下文 = {}) {
  const 参 = 纯对象(参数)
  const 动作 = String(参.动作 || '看').trim()
  const 现在 = Number.isFinite(Number(上下文.现在)) ? Number(上下文.现在) : Date.now()
  const 时区 = String(上下文.时区 || '')
  const 会话 = String(上下文.会话 || '')
  const 宿主 = String(上下文.宿主 || 'dsh')
  const 说话人 = String(上下文.说话人 || '')
  const 主人 = Boolean(上下文.主人)
  const 拒 = 错 => ({ ok: false, 错, 消息: 错 })
  if (参.目标夜 && !是日期(参.目标夜)) return 拒('目标夜要用有效日期 YYYY-MM-DD')
  const 事项ID = String(参.事项ID ?? '').trim()
  if (参.事项ID != null && (typeof 参.事项ID !== 'string' || !事项ID || 事项ID.length > 64 || /[\x00-\x1f]/.test(事项ID))) return 拒('事项ID 请用 1 到 64 个字符的短名')
  const 原消息 = String(上下文.原消息 ?? 参.原消息 ?? '')
  const 顺序 = 来源顺序(上下文, 原消息)
  const 操作号 = 摘要号([宿主, 会话, 上下文.绑定版本 ?? null, 上下文.操作号 || 参.操作号 || 新操作号()])
  const 提交 = 改法 => 改每日计划(卡id, 数据 => {
    if (上下文.核绑定 && !上下文.核绑定()) return 拒('绑定已变化，请重新查看计划')
    if (数据.操作记录.some(x => x.号 === 操作号) ||
        Object.values(数据.计划).some(页 => 页.意愿.some(x => x.操作号 === 操作号))) {
      return { ...拒('这个操作已经记过了'), 已记过: true }
    }
    const 结果 = 改法(数据)
    if (!结果.写) return 结果
    // 此时只有内存副本发生变化，过期操作直接丢弃。序号仅在同一来源、同一事项内比较。
    const 键 = 结果.键 || 摘要号([宿主, 会话, 动作])
    const 可比较 = 结果.同源 !== false
    const 上次 = 数据.操作记录.findLast(x => x.键 === 键)
    if (可比较 && 上次 && 更早(顺序, 上次)) return 拒('这条消息早于已处理的变更，保留较新的安排')
    const 水位 = 可比较 ? 顺序 : {}
    数据.操作记录.push({ 号: 操作号, 键, 动作, 序: 水位.序 || 上次?.序, 时间: 水位.时间 || 上次?.时间 })
    数据.操作记录 = 数据.操作记录.slice(-512)
    return 结果
  })
  if (动作 === '看') {
    const 摘 = 计划摘要(卡id, { 现在, 时区, 夜: 是日期(参.目标夜) ? 参.目标夜 : '' })
    return 摘.ok ? { ok: true, 消息: 摘.文本, 摘要: 摘 } : { ok: false, 错: 摘.错, 消息: 摘.错 }
  }
  if (动作 === '定习惯') {
    const 睡 = 参.睡点 ? String(参.睡点).trim() : ''
    const 醒 = 参.醒点 ? String(参.醒点).trim() : ''
    const 钟好 = (s) => /^([01]?\d|2[0-3]):[0-5]\d$/.test(s) ? (s.length === 4 ? '0' + s : s) : ''
    const 睡点 = 睡 ? 钟好(睡) : ''
    const 醒点 = 醒 ? 钟好(醒) : ''
    if ((睡 && !睡点) || (醒 && !醒点) || (!睡点 && !醒点)) return { ok: false, 错: '睡点 / 醒点要写成 HH:MM（比如 23:00）', 消息: '没定成：睡点 / 醒点要写成 HH:MM（比如 23:00）' }
    const r = 提交((数据) => {
      const 旧 = 数据.作息习惯 || {}
      数据.作息习惯 = { ...旧, 睡点: 睡点 || 旧.睡点 || '23:00', 醒点: 醒点 || 旧.醒点 || '07:00', 来源: '手动', 更新于: new Date(现在).toISOString() }
      return { 写: true, 消息: '作息习惯记下了（手动）：约 ' + 数据.作息习惯.睡点 + ' 睡、' + 数据.作息习惯.醒点 + ' 起' }
    })
    return r && r.ok ? { ok: true, 消息: r.消息 || '记下了' } : { ok: false, 错: (r && r.错) || '没写成', 消息: '没写成：' + ((r && r.错) || '写不了') }
  }
  if (动作 === '撤意愿') {
    const ID = String(参.ID || '').trim().replace(/^#/, '').replace(/^wy-/, '')
    const 字段 = String(参.字段 || '').trim()
    if (参.ID && !/^[a-f0-9]{4,10}$/i.test(ID)) return 拒('请复制意愿编号，如 #wy-1234567890')
    if (!ID && !字段们.includes(字段)) return 拒('请给出要撤的编号或字段')
    const r = 提交(数据 => {
      const 候选夜 = 参.目标夜 ? [参.目标夜] : ID ? Object.keys(数据.计划) : [目标夜(现在, 时区)]
      const 命中 = []
      for (const 夜 of 候选夜) {
        const 页 = 数据.计划[夜]
        if (!页) continue
        for (const x of 页.意愿) {
          if (事项ID && x.事项ID !== 事项ID) continue
          if (ID ? String(x.id || '').startsWith('wy-' + ID.toLowerCase()) :
              x.字段 === 字段 && 会话 && x.来源?.会话 === 会话 && (x.来源?.宿主 || 'dsh') === 宿主) 命中.push({ 夜, 页, x })
        }
      }
      if (!命中.length) return 拒('没找到要撤的那条意愿')
      if (命中.length > 1) return 拒('有多条符合，请指定完整编号：' + 命中.map(({ x }) => '#' + x.id + ' ' + x.值).join('、'))
      const [{ 夜, 页, x }] = 命中
      页.意愿.splice(页.意愿.indexOf(x), 1)
      const 算 = 算计划(页, { 目标夜: 夜, 时区, 旧计划: 页.计划 })
      页.计划 = 算.计划
      return { 写: true, 键: 事项键(夜, x), 同源: x.来源?.会话 === 会话 && (x.来源?.宿主 || 'dsh') === 宿主,
        变动: 算.变 ? { 目标夜: 夜, 前: 算.旧, 后: 算.计划 } : null, 消息: '撤掉了',
        约定ID: x.约定ID || '', 约定提醒: x.约定ID ? { 约定ID: x.约定ID, 动作: '撤', 字段: x.字段, 值: x.值, 原值: '', 目标夜: 夜 } : null }
    })
    return r.ok ? { ok: true, 消息: r.消息, 变动: r.变动 || null, 约定ID: r.约定ID || '', 约定提醒: r.约定提醒 || null } : 拒(r.错 || '没撤成')
  }
  if (动作 === '提意愿') {
    const 字段 = String(参.字段 || '').trim()
    if (!字段们.includes(字段)) return { ok: false, 错: '字段只能是 ' + 字段们.join(' / '), 消息: '字段只能是 ' + 字段们.join(' / ') }
    const 解析 = 解析时刻文本(参.值, { 字段, 现在, 时区, 目标夜: 参.目标夜 })
    if (!解析.ok) return { ok: false, 错: 解析.错, 消息: 解析.错 }
    const 目标 = 解析.目标夜
    const 请求类型 = String(参.类型 || '自身意愿').trim()
    let 类型 = ['用户指定', '约定', '自身意愿'].includes(请求类型) ? 请求类型 : '自身意愿'
    let 重定 = ''
    if (类型 === '用户指定' && !主人) { 类型 = '约定'; 重定 = '（说话人没核验成主人，按约定记）' }
    const 备注 = 净文(参.备注, 40)
    const 原因 = 净文(参.原因, 40)
    const 约求 = 净约定ID(参.约定ID)
    if (!约求.ok) return 拒(约求.错)
    const 当前夜 = 目标夜(现在, 时区)
    if (目标 < 当前夜) return 拒('这晚已经过去了，未修改历史计划')
    const r = 提交(数据 => {
      清旧夜(数据, 当前夜, 现在)
      const 夜数据 = 夜数据取(数据, 目标)
      const 前计划 = 夜数据.计划 && 夜数据.计划.入睡 ? 夜数据.计划 : null
      const 键 = 摘要号([目标, 宿主, 会话, 类型, 字段, 事项ID])
      const 旧项 = 会话 ? 夜数据.意愿.find(x => 事项键(目标, x) === 键) : null
      // 2026-12-20（复核）：同一事项显式换了不同的约定ID = 换绑，不能悄悄把旧的换掉
      if (!约求.空 && 旧项 && 旧项.约定ID && String(旧项.约定ID) !== 约求.值) {
        return 拒('这一项原本跟着约定 ' + 旧项.约定ID + '；换成 ' + 约求.值 + ' 就是换绑。改时间 / 改值不用带约定ID（会沿用原来的），要换绑请先撤掉原意愿再重新提')
      }
      // 约定ID：显式给了用给的；同一事项改值沿用旧的；都没有就新生成一个（回执里会把编号告诉她）
      const 约定ID = (约求.空 ? '' : 约求.值) || 旧项?.约定ID || 新约定ID()
      const 项 = { id: 新意愿ID(), 目标夜: 目标, 节: '作息', 字段, 值: 解析.值, 类型,
        来源: { 会话, 宿主, 说话人 }, 备注, 原因, 原消息: 净文(原消息, 60),
        于: new Date(现在).toISOString(), 操作号, 版本: 0, 约定ID,
        ...(事项ID ? { 事项ID } : {}), ...(顺序.时间 ? { 来源时间: 顺序.时间 } : {}) }
      if (会话) 夜数据.意愿 = 夜数据.意愿.filter(x => 事项键(目标, x) !== 键)
      夜数据.意愿.push(项)
      const 算 = 算计划(夜数据, { 目标夜: 目标, 时区, 旧计划: 前计划 })
      夜数据.计划 = 算.计划
      return { 写: true, 键, 变动: 算.变 ? { 目标夜: 目标, 前: 算.旧, 后: 算.计划 } : null, 消息: '记下了：' + 字段 + ' ' + 解析.值 + '（' + 类型 + '）' + 重定, 项,
        约定ID, 约定提醒: { 约定ID, 动作: 旧项 ? '改' : '新', 字段, 值: 解析.值, 原值: 旧项?.值 || '', 目标夜: 目标 } }
    })
    if (!r || !r.ok) return { ok: false, 错: (r && r.错) || '没写成', 消息: (r && r.错) || '没写成', 已记过: Boolean(r && r.已记过) }
    const 摘 = 计划摘要(卡id, { 现在, 时区, 夜: 目标 })
    return { ok: true, 消息: (r.消息 || '记下了') + '；' + (摘.ok ? 摘.文本.split('\n').filter((l) => l.startsWith('协调结果') || l.startsWith('冲突')).join('；') : ''), 变动: r.变动 || null, 目标夜: 目标, 项: r.项 || null, 约定ID: r.约定ID || '', 约定提醒: r.约定提醒 || null }
  }
  return { ok: false, 错: '动作只能是 看 / 提意愿 / 撤意愿 / 定习惯（关联由宿主处理）', 消息: '动作只能是 看 / 提意愿 / 撤意愿 / 定习惯（关联由宿主处理）' }
}

/** 按约定ID 找还在计划里的安排（给「未了 / 记忆」那边改完后的反向提醒用）。
 *  2026-12-20（复核）：只算还没过期的目标夜（按卡时区），旧页留着给固定起床跨午结算用，查询时不删。 */
export function 按约定ID找意愿(卡id, 约定ID, { 现在 = Date.now(), 时区 = '' } = {}) {
  const 约 = String(约定ID || '').trim().toLowerCase()
  if (!约定ID样式.test(约)) return { ok: false, 错: '约定ID 不对', 列表: [] }
  const 读 = 读每日计划(卡id)
  if (!读.ok) return { ok: false, 错: 读.错, 列表: [] }
  const 当前夜 = 目标夜(现在, 时区)
  const 列表 = []
  for (const [夜, 页] of Object.entries(读.数据.计划 || {})) {
    if (!页 || !Array.isArray(页.意愿)) continue
    if (!是日期(夜) || 夜 < 当前夜) continue
    for (const x of 页.意愿) {
      if (x && String(x.约定ID || '') === 约) {
        列表.push({ 目标夜: 夜, id: String(x.id || ''), 字段: x.字段, 值: x.值, 类型: x.类型, 备注: x.备注 || '', 会话: x.来源?.会话 || '', 于: x.于 || '' })
      }
    }
  }
  列表.sort((a, b) => String(a.目标夜).localeCompare(String(b.目标夜)))
  return { ok: true, 列表 }
}

// ── 给睡眠结算用：固定起床 → 有效醒来时刻 ──────────────────────────────
/** 若这一夜有「固定起床」且 睡起 < W <= now，返回 { 时刻: ms, 目标夜 }，否则 null。坏文件当没有。 */
export function 取固定起床(卡id, 睡起, now = Date.now(), 时区 = '') {
  try {
    if (!卡id || !睡起 || !now) return null
    const 读 = 读每日计划(卡id)
    if (!读.ok) return null
    const 夜 = 目标夜(睡起, 时区)
    // 另一间可能已先提交今晚的计划并归档了昨夜。睡眠归属取入睡时的目标夜。
    const 夜数据 = 读.数据.计划[夜] || 读.数据.最近夜晚.findLast(x => x.目标夜 === 夜)
    const 固定 = 夜数据 && 夜数据.计划 && 夜数据.计划.起床 && 夜数据.计划.起床.固定
    if (!固定) return null
    const ms = Date.parse(String(固定))
    if (!Number.isFinite(ms)) return null
    if (ms > Number(睡起) && ms <= Number(now)) return { 时刻: ms, 目标夜: 夜 }
    return null
  } catch { return null }
}

// ── 注入用：当前计划 + 到点起床提醒（一次） ───────────────────────────
function 领起床提醒(卡id, 现在, 时区, 条件) {
  try {
    const r = 改每日计划(卡id, (数据) => {
      const 夜 = 目标夜(现在, 时区)
      const 夜数据 = 数据.计划[夜]
      const 固定 = 夜数据?.计划?.起床?.固定
      const ms = Date.parse(固定)
      if (!Number.isFinite(ms) || ms > 现在 || 夜数据.已提醒.起床 === 固定 || !条件(ms, 夜)) return { ok: false, 无: true }
      夜数据.已提醒.起床 = 固定
      return { 写: true, 时刻: ms, 夜 }
    })
    if (r && r.ok && r.写) return { 时刻: r.时刻, 夜: r.夜 }
  } catch { /* ignore */ }
  return null
}

/**
 * 组一段只读注入文字（当前计划在前，提醒在后）。关睡眠 / 没计划 / 坏文件都返回空串。
 * 选项：{ 现在, 时区, 开, 在睡, 醒于 }（开 = 这个会话没关睡眠）
 */
export function 取计划注入(卡id, { 现在 = Date.now(), 时区 = '', 开 = true, 在睡 = false, 醒于 = 0, 夜 = '' } = {}) {
  try {
    if (!开 || !卡id) return ''
    const 读 = 读每日计划(卡id)
    if (!读.ok || 读.缺) return ''
    const 数据 = 读.数据
    const 目标 = 是日期(夜) ? 夜 : 目标夜(现在, 时区)
    const 夜数据 = 数据.计划[目标]
    if (!夜数据 || !Array.isArray(夜数据.意愿) || !夜数据.意愿.length) return ''
    const 计划 = 夜数据.计划 && 夜数据.计划.入睡 ? 夜数据.计划 : 算计划(夜数据, { 目标夜: 目标, 时区, 旧计划: 夜数据.计划 }).计划
    const 行 = []
    const 时 = (iso) => iso ? 时刻话(Date.parse(iso), 时区) : ''
    const 入片 = []
    if (!在睡 && 计划.入睡.目标) 入片.push('预计 ' + 时(计划.入睡.目标) + ' 入睡')
    const 起床日 = iso => {
      const d = 时区片(Date.parse(iso), 时区), n = 时区片(现在, 时区)
      const 差 = Date.UTC(d.y, d.m - 1, d.d) - Date.UTC(n.y, n.m - 1, n.d)
      return 差 === 0 ? '今天' : 差 === 86400000 ? '明天' : 日期串(d.y, d.m, d.d)
    }
    if (计划.起床.固定) 入片.push(起床日(计划.起床.固定) + ' ' + 时(计划.起床.固定) + ' 固定起床')
    else if (计划.起床.希望) 入片.push('希望' + 起床日(计划.起床.希望) + ' ' + 时(计划.起床.希望) + ' 起床')
    if (入片.length) {
      行.push('今日计划：' + 入片.join('、') + (计划.依据 && 计划.依据.length ? '；依据：' + 计划.依据.join('、') : ''))
    } else if (在睡) {
      行.push('今日计划：已经入睡了')
    }
    // 自动注入只带约束，不把别处的备注自动传过来。主动「看」仍可查看。
    const 限们 = []
    for (const x of 夜数据.意愿) {
      if (!x || !['最早入睡', '最晚入睡'].includes(String(x.字段))) continue
      限们.push((String(x.类型) || '自身意愿') + '：' + String(x.字段) + ' ' + String(x.值))
    }
    if (限们.length) 行.push('时间限制：' + 限们.join('；'))
    if (Array.isArray(计划.冲突) && 计划.冲突.length) 行.push('冲突：' + 计划.冲突.join('；') + '——请她自己协商，别默默删掉任一项')
    // 到点起床提醒（一次）
    if (计划.起床.固定) {
      const ms = Date.parse(String(计划.起床.固定))
      if (Number.isFinite(ms) && ms <= 现在) {
        const 已醒 = Number(醒于) >= ms
        if (!已醒) {
          const 领 = 领起床提醒(卡id, 现在, 时区, (m) => m === ms && (在睡 || 现在 - m < 12 * 3600000))
          if (领) 行.push('提醒：说好的 ' + 时刻话(ms, 时区) + ' 起床时间已过，' + (在睡 ? '还记着在睡' : '记得起来') + '（只提醒这一次）')
        }
      }
    }
    return 行.join('\n')
  } catch { return '' }
}

/** 这个会话关没关睡眠（给外部钩子读配置用）。 */
export function 睡关(配置, 会话键) {
  const 名单 = 纯对象(配置).不记睡眠会话
  if (!Array.isArray(名单) || !名单.length) return false
  const k = String(会话键 || '').replace(/^session-/, '')
  return 名单.some((x) => String(x || '').replace(/^session-/, '') === k)
}

export const 每日计划常量 = { 字段们, 等级 }
