// lib/卡数据.js —— 人设卡自己的身份数据（2026-12-18 第四项）
//   同卡 = 同一个人：心情 / 精力 / 睡眠、关系、日记都按人设卡各存一份，跨会话 / 跨 harness 共用。
//   目录：~/.dsh/emotion-memory/人设卡数据/<卡id>/
//     · 心情睡眠.json —— { 版本, 心情:{字段...}, 睡眠:{字段...}, 来源:{字段:{宿主,会话,时间}}, 认领? }
//     · 关系.json     —— { 版本, 关系:{人:...}, 来源:{宿主,会话,时间}, 人来源:{人:{宿主,会话,时间}}, 认领? }
//     · 日记/<YYYY-MM-DD>.md + 来源.json（每条日记的写入来源）
//   写入都带跨进程文件锁、读-改-写、原子写；旧文件（state.json / 关系/默认.json / 日记根目录）不删不改。
import fs from 'node:fs'
import { join, dirname } from 'node:path'
import { homedir } from 'node:os'
import { writeFileAtomicSync } from './atomic-file.mjs'
import { 带文件锁 } from './文件锁.mjs'

export const 心情字段 = [
  'pad', 'padAt', 'self', '底', '余震', '伤口', '余波记', '事录', '好录', '分心录',
  'lastConfidence', 'lastReason', 'lastJudgeAt',
]

export const 睡眠字段 = [
  'energy', 'energyAt', '醒于', '报睡', '报睡段', '报睡工具', '续睡', '叫醒在',
  '睡点们', '醒点们', '睡眠记录', '昨睡', '昨晚', '小睡', '睡债', '惯性', '睡过', '自由恢复',
  '刚睡过', '睡于', '睡压', '上一觉',
]

const 心情集 = new Set(心情字段)
const 睡眠集 = new Set(睡眠字段)
const 是日期 = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''))

const 卡目录名 = (卡id) => String(卡id == null ? '' : 卡id).replace(/[^A-Za-z0-9._-]/g, (c) => '~' + c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0'))

export const 卡数据根 = () => join(homedir(), '.dsh', 'emotion-memory', '人设卡数据')
export const 卡数据目录 = (卡id) => join(卡数据根(), 卡目录名(卡id))
export const 心情睡眠文件 = (卡id) => join(卡数据目录(卡id), '心情睡眠.json')
export const 关系文件 = (卡id) => join(卡数据目录(卡id), '关系.json')
export const 日记目录 = (卡id) => join(卡数据目录(卡id), '日记')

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

function 来源干净(来源) {
  const s = (来源 && typeof 来源 === 'object') ? 来源 : {}
  const 出 = { 宿主: String(s.宿主 || 'dsh').slice(0, 40), 会话: String(s.会话 || '').slice(0, 120) }
  if (s.时间) 出.时间 = String(s.时间)
  return 出
}

function 空心情睡眠() {
  return { 版本: 1, 心情: {}, 睡眠: {}, 来源: {}, 接管: {} }
}

function 查心情睡眠结构(值) {
  if (!值 || typeof 值 !== 'object' || Array.isArray(值)) return { ok: false, 错: '心情睡眠文件格式不对' }
  if (值.心情 !== undefined && (!值.心情 || typeof 值.心情 !== 'object' || Array.isArray(值.心情))) return { ok: false, 错: '心情睡眠文件「心情」格式不对' }
  if (值.睡眠 !== undefined && (!值.睡眠 || typeof 值.睡眠 !== 'object' || Array.isArray(值.睡眠))) return { ok: false, 错: '心情睡眠文件「睡眠」格式不对' }
  if (值.来源 !== undefined && (!值.来源 || typeof 值.来源 !== 'object' || Array.isArray(值.来源))) return { ok: false, 错: '心情睡眠文件「来源」格式不对' }
  if (值.接管 !== undefined && (!值.接管 || typeof 值.接管 !== 'object' || Array.isArray(值.接管))) return { ok: false, 错: '心情睡眠文件「接管」格式不对' }
  const 数据 = 空心情睡眠()
  数据.心情 = { ...(值.心情 || {}) }
  数据.睡眠 = { ...(值.睡眠 || {}) }
  数据.来源 = { ...(值.来源 || {}) }
  数据.接管 = { ...(值.接管 || {}) }
  if (值.认领 && typeof 值.认领 === 'object') 数据.认领 = 值.认领
  return { ok: true, 数据 }
}

/** 读卡的心情睡眠：没有文件 = 缺（调用方可认领 / 走旧位置）；坏了 = 错。 */
export function 读卡心情睡眠(卡id) {
  if (!卡id) return { ok: true, 缺: true, 数据: 空心情睡眠() }
  const r = 读json(心情睡眠文件(卡id))
  if (r.缺) return { ok: true, 缺: true, 数据: 空心情睡眠() }
  if (r.错) return { ok: false, 错: '心情睡眠数据' + r.错 }
  const v = 查心情睡眠结构(r.值)
  if (!v.ok) return v
  return { ok: true, 缺: false, 数据: v.数据 }
}

function 改心情睡眠(卡id, 改法) {
  if (!卡id) return { ok: false, 错: '缺卡 id' }
  const 文件 = 心情睡眠文件(卡id)
  try {
    return 带文件锁(文件, () => {
      const r = 读卡心情睡眠(卡id)
      if (!r.ok) return r
      const 数据 = r.数据
      const 改果 = 改法(数据, r.缺)
      if (!改果 || !改果.写) return 改果 || { ok: false, 错: '没有改动' }
      const 写 = 写json(文件, 数据)
      if (!写.ok) return 写
      return { ok: true, 数据 }
    }, { 名字: '卡级心情睡眠数据' })
  } catch (e) { return { ok: false, 错: String((e && e.message) || e) } }
}

/** 带文件锁的读-改-写（给 wake_check 这类要在锁里核对再改的操作用）：改法(数据) 返回 { 写: true } 才落盘。 */
export function 改卡心情睡眠(卡id, 改法) {
  return 改心情睡眠(卡id, 改法)
}

/** 按字段写卡的心情睡眠（只写给了的字段；字段值传 undefined 表示删掉这个字段）。 */
export function 写卡心情睡眠(卡id, 改动, 来源 = {}, 核对 = null) {
  const 字 = (改动 && typeof 改动 === 'object' && !Array.isArray(改动)) ? 改动 : {}
  const 新来源 = 来源干净(来源)
  return 改心情睡眠(卡id, (数据) => {
    if (核对 && !核对(数据)) return { ok: false, 错: '状态已变化' }
    let 动 = 0
    for (const [k, v] of Object.entries(字)) {
      const 组 = 心情集.has(k) ? '心情' : 睡眠集.has(k) ? '睡眠' : ''
      if (!组) continue
      if (v === undefined) delete 数据[组][k]
      else 数据[组][k] = v
      数据.来源[k] = { ...新来源, ...(新来源.时间 ? {} : { 时间: new Date().toISOString() }) }
      // 这组字段已经由卡级接管：以后卡上缺这个字段（或整组）就不再回退会话本地备份
      数据.接管 = (数据.接管 && typeof 数据.接管 === 'object') ? 数据.接管 : {}
      数据.接管[组] = true
      动++
    }
    if (!动) return { ok: false, 错: '没有要写的字段' }
    return { 写: true }
  })
}

/** 认领：卡级心情睡眠文件还不存在时，用旧位置（家）的内容建一份；文件已在就不动。 */
export function 认领卡心情睡眠(卡id, 初 = {}, 来源 = {}) {
  const 新来源 = 来源干净(来源)
  return 改心情睡眠(卡id, (数据, 缺) => {
    if (!缺) return { ok: true, 已存在: true }
    let 动 = 0
    let 心动 = 0, 睡动 = 0
    for (const [k, v] of Object.entries(初.心情 || {})) if (心情集.has(k) && v !== undefined) { 数据.心情[k] = v; 数据.来源[k] = { ...新来源, 认领: true, 时间: 新来源.时间 || new Date().toISOString() }; 心动++; 动++ }
    for (const [k, v] of Object.entries(初.睡眠 || {})) if (睡眠集.has(k) && v !== undefined) { 数据.睡眠[k] = v; 数据.来源[k] = { ...新来源, 认领: true, 时间: 新来源.时间 || new Date().toISOString() }; 睡动++; 动++ }
    // 被认领的那一组从这次起由卡级接管（未认领那一组照旧让会话本地备份能用）
    数据.接管 = (数据.接管 && typeof 数据.接管 === 'object') ? 数据.接管 : {}
    if (心动) 数据.接管.心情 = true
    if (睡动) 数据.接管.睡眠 = true
    数据.认领 = { 从: String(初.从 || 来源.会话 || ''), 时间: new Date().toISOString(), 字段数: 动 }
    return { 写: true, 动 }
  })
}

function 查关系结构(值) {
  if (!值 || typeof 值 !== 'object' || Array.isArray(值)) return { ok: false, 错: '卡关系文件格式不对' }
  if (值.关系 !== undefined && (!值.关系 || typeof 值.关系 !== 'object' || Array.isArray(值.关系))) return { ok: false, 错: '卡关系文件「关系」格式不对' }
  return { ok: true }
}

/** 关系书的修订号：每次成功写入 +1（老书没有这个字段 = 0）。2026-12-21 用于写入时核对「读到的版本还是不是现在这版」。 */
const 修订从 = (数据) => {
  const n = Number(数据 && 数据.修订)
  return Number.isInteger(n) && n >= 0 ? n : 0
}

export function 读卡关系(卡id) {
  if (!卡id) return { ok: true, 缺: true, 关系: {}, 修订: 0 }
  const r = 读json(关系文件(卡id))
  if (r.缺) return { ok: true, 缺: true, 关系: {}, 修订: 0, 数据: { 版本: 1, 关系: {}, 来源: {}, 人来源: {} } }
  if (r.错) return { ok: false, 错: '卡关系数据' + r.错 }
  const v = 查关系结构(r.值)
  if (!v.ok) return v
  return {
    ok: true, 缺: false,
    关系: (r.值.关系 && typeof r.值.关系 === 'object') ? r.值.关系 : {},
    修订: 修订从(r.值),
    数据: r.值,
  }
}

function 拼关系书(r, 关系表, 新来源) {
  const 旧表 = r.缺 ? {} : (r.数据.关系 || {})
  const 人来源 = (!r.缺 && r.数据 && r.数据.人来源 && typeof r.数据.人来源 === 'object') ? { ...r.数据.人来源 } : {}
  for (const 名 of Object.keys(关系表)) {
    if (JSON.stringify(旧表[名]) !== JSON.stringify(关系表[名])) 人来源[名] = { ...新来源 }
  }
  for (const 名 of Object.keys(人来源)) if (!(名 in 关系表)) delete 人来源[名]
  const 当前修订 = r.缺 ? 0 : 修订从(r.数据)
  return {
    当前修订,
    书: {
      版本: 1,
      修订: 当前修订 + 1,
      关系: 关系表,
      来源: { ...新来源 },
      人来源,
      ...((!r.缺 && r.数据 && r.数据.认领) ? { 认领: r.数据.认领 } : {}),
    },
  }
}

/**
 * 写卡关系整本（调用方已从最新读到的表算好；来源 / 人来源记下谁改的）。文件坏了拒绝覆盖。
 * 2026-12-21：可带 选项.期望修订（读卡关系 返回的 修订）—— 进了锁再读一遍，版本对不上就拒写
 *   （{ ok:false, 冲突:true, 错 }），不拿旧快照的整本盖掉别人刚写进去的人。
 */
export function 写卡关系(卡id, 关系表, 来源 = {}, 选项 = {}) {
  if (!卡id) return { ok: false, 错: '缺卡 id' }
  if (!关系表 || typeof 关系表 !== 'object' || Array.isArray(关系表)) return { ok: false, 错: '关系表格式不对' }
  const 文件 = 关系文件(卡id)
  const 新来源 = 来源干净(来源)
  if (!新来源.时间) 新来源.时间 = new Date().toISOString()
  const 期望 = 选项 && 选项.期望修订
  try {
    return 带文件锁(文件, () => {
      const r = 读卡关系(卡id)
      if (!r.ok) return r
      const 当前修订 = r.缺 ? 0 : 修订从(r.数据)
      if (期望 !== undefined && 期望 !== null && Number(期望) !== 当前修订) {
        return { ok: false, 冲突: true, 错: '关系账在读取之后被别处改过（读的是第 ' + String(期望) + ' 版，现在是第 ' + 当前修订 + ' 版）；这次没写，请重读再算' }
      }
      const 拼 = 拼关系书(r, 关系表, 新来源)
      const 写 = 写json(文件, 拼.书)
      if (!写.ok) return 写
      return { ok: true, 修订: 拼.书.修订 }
    }, { 名字: '卡级关系数据' })
  } catch (e) { return { ok: false, 错: String((e && e.message) || e) } }
}

/**
 * 2026-12-21（GPT 组合再复核 #2）：带文件锁的读-改-写。
 *   改法(关系表, { 修订, 缺, 数据 }) 拿到的是一份副本；返回 { 写: true, ... } 才落盘。
 *   读、算、写都在同一把锁里，别的写入插不进来（不丢更新，也不用拿旧快照整本盖）。
 *   返回 { ok, 写?, 冲突?, 错?, 关系?, 修订?, ...改法返回的其余字段 }。
 */
export function 改卡关系(卡id, 改法, 来源 = {}) {
  if (!卡id) return { ok: false, 错: '缺卡 id' }
  if (typeof 改法 !== 'function') return { ok: false, 错: '缺改法' }
  const 文件 = 关系文件(卡id)
  const 新来源 = 来源干净(来源)
  if (!新来源.时间) 新来源.时间 = new Date().toISOString()
  try {
    return 带文件锁(文件, () => {
      const r = 读卡关系(卡id)
      if (!r.ok) return r
      const 当前修订 = r.缺 ? 0 : 修订从(r.数据)
      const 旧表 = r.缺 ? {} : (r.数据.关系 || {})
      let 表
      try { 表 = JSON.parse(JSON.stringify(旧表)) } catch (e) { return { ok: false, 错: '关系表复制失败：' + String((e && e.message) || e) } }
      let 果
      try { 果 = 改法(表, { 修订: 当前修订, 缺: r.缺, 数据: r.数据 || null }) } catch (e) { return { ok: false, 错: String((e && e.message) || e) } }
      if (!果 || typeof 果 !== 'object') return { ok: false, 错: '改法没有返回结果' }
      if (果.ok === false) return 果
      if (果.写 !== true) return { ...果, ok: true, 写: false, 关系: 表, 修订: 当前修订 }
      const 拼 = 拼关系书(r, 表, 新来源)
      const 写 = 写json(文件, 拼.书)
      if (!写.ok) return 写
      const { 写: _写, ...余 } = 果
      return { ...余, ok: true, 写: true, 关系: 表, 修订: 拼.书.修订 }
    }, { 名字: '卡级关系数据' })
  } catch (e) { return { ok: false, 错: String((e && e.message) || e) } }
}

/** 认领卡关系：卡关系文件不存在时，用旧位置（家）的「关系」表建一份（未了 / 景物不搬）。 */
export function 认领卡关系(卡id, 关系表, 来源 = {}, 从 = '') {
  if (!卡id) return { ok: false, 错: '缺卡 id' }
  const 文件 = 关系文件(卡id)
  const 新来源 = 来源干净(来源)
  if (!新来源.时间) 新来源.时间 = new Date().toISOString()
  try {
    return 带文件锁(文件, () => {
      const r = 读卡关系(卡id)
      if (!r.ok) return r
      if (!r.缺) return { ok: true, 已存在: true }
      const 表 = (关系表 && typeof 关系表 === 'object' && !Array.isArray(关系表)) ? 关系表 : {}
      const 人来源 = {}
      for (const 名 of Object.keys(表)) 人来源[名] = { ...新来源, 认领: true }
      const 书 = {
        版本: 1,
        修订: 1,
        关系: 表,
        来源: { ...新来源, 认领: true },
        人来源,
        认领: { 从: String(从 || 来源.会话 || ''), 时间: new Date().toISOString(), 人数: Object.keys(表).length },
      }
      const 写 = 写json(文件, 书)
      if (!写.ok) return 写
      return { ok: true, 修订: 1 }
    }, { 名字: '卡级关系数据' })
  } catch (e) { return { ok: false, 错: String((e && e.message) || e) } }
}

const 日记来源文件 = (卡id) => join(日记目录(卡id), '来源.json')

function 查日记来源(值) {
  if (!值 || typeof 值 !== 'object' || Array.isArray(值)) return { 版本: 1, 条目: {} }
  const 出 = { 版本: 1, 条目: (值.条目 && typeof 值.条目 === 'object' && !Array.isArray(值.条目)) ? { ...值.条目 } : {} }
  if (值.认领 && typeof 值.认领 === 'object') 出.认领 = 值.认领
  return 出
}

export function 读卡日记来源(卡id) {
  const r = 读json(日记来源文件(卡id))
  if (r.缺) return { ok: true, 缺: true, 数据: { 版本: 1, 条目: {} } }
  if (r.错) return { ok: false, 错: '卡日记来源' + r.错 }
  return { ok: true, 缺: false, 数据: 查日记来源(r.值) }
}

/** 记一条日记的写入来源（按天追加；失败不挡日记本身）。 */
export function 记卡日记来源(卡id, 天, 条 = {}) {
  if (!卡id || !是日期(天)) return { ok: false, 错: '缺卡 id 或日期不对' }
  const 文件 = 日记来源文件(卡id)
  try {
    return 带文件锁(文件, () => {
      const r = 读卡日记来源(卡id)
      if (!r.ok) return r
      const 数据 = r.数据
      const 列 = Array.isArray(数据.条目[天]) ? 数据.条目[天].slice() : []
      列.push({
        时间: String(条.时间 || '').slice(0, 20),
        标题: String(条.标题 || '').slice(0, 40),
        宿主: String(条.宿主 || 'dsh').slice(0, 40),
        会话: String(条.会话 || '').slice(0, 120),
        记录于: String(条.记录于 || new Date().toISOString()),
      })
      数据.条目[天] = 列.slice(-200)
      const 写 = 写json(文件, 数据)
      if (!写.ok) return 写
      return { ok: true }
    }, { 名字: '卡级日记来源' })
  } catch (e) { return { ok: false, 错: String((e && e.message) || e) } }
}

/** 认领日记：卡日记目录不存在时建出来，把旧位置（家的根目录）的日期 md 复制过来；旧文件不动。 */
export function 认领卡日记(卡id, 旧根目录, 来源 = {}) {
  if (!卡id) return { ok: false, 错: '缺卡 id' }
  const 目 = 日记目录(卡id)
  try {
    if (fs.existsSync(目)) return { ok: true, 已存在: true, 抄了: 0 }
    fs.mkdirSync(目, { recursive: true })
    let 抄了 = 0
    const 旧 = String(旧根目录 || '').trim()
    if (旧 && fs.existsSync(旧)) {
      let 名们 = []
      try { 名们 = fs.readdirSync(旧).filter((n) => /^\d{4}-\d{2}-\d{2}\.md$/.test(String(n))) } catch { 名们 = [] }
      for (const 名 of 名们) {
        try {
          fs.copyFileSync(join(旧, 名), join(目, 名))
          抄了++
        } catch { /* 单个文件抄不过去不挡别的 */ }
      }
    }
    const 数据 = 查日记来源({})
    数据.认领 = { 从: 旧, 文件数: 抄了, 时间: new Date().toISOString(), 会话: String((来源 && 来源.会话) || '') }
    try { writeFileAtomicSync(日记来源文件(卡id), JSON.stringify(数据, null, 2)) } catch { /* 来源记不上不挡认领 */ }
    return { ok: true, 已存在: false, 抄了 }
  } catch (e) { return { ok: false, 错: String((e && e.message) || e) } }
}
