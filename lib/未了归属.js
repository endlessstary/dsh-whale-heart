// lib/未了归属.js —— 未了（会话层）按「创建它的人设卡」归属（2026-12-20 二次复核）
//   · 新条带 人设卡 字段（'' = 无卡）；老条没字段 = 历史未知。
//   · 封存换卡时：会话第一次换卡前，把还没字段的旧条盖成旧卡（无卡盖 ''）；已经换过卡又没字段的保留待确认。
//   · 读取 / 处理只看「当前卡」的条；更新总是写回整本，不拿筛选后的数组覆盖别的卡。
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { 书文件, 读关系书, 写关系书 } from './关系存储.js'
import { 读换卡记录, 换卡记录文件, 规范键 } from './换卡.js'
import { 带文件锁 } from './文件锁.mjs'

const 纯 = (v) => String(v == null ? '' : v).trim().replace(/^session-/, '')

export function 默认家会话() {
  try {
    const j = JSON.parse(readFileSync(join(homedir(), '.dsh', 'worlds', 'default', 'life.json'), 'utf8').replace(/^\uFEFF/, ''))
    const id = 纯(j && j.homeSessionId)
    if (id) return id
  } catch { /* 没装世界控制台 */ }
  try {
    const c = JSON.parse(readFileSync(join(homedir(), '.dsh', 'emotion-memory', 'config.json'), 'utf8').replace(/^\uFEFF/, ''))
    const 列 = Array.isArray(c && c.绑定会话) ? c.绑定会话 : (c && c.绑定会话 ? [c.绑定会话] : [])
    return 列.map(纯).filter(Boolean)[0] || ''
  } catch { return '' }
}

/** 这间会话有没有换过卡（换卡记录里有它）。读不了就当「有」，宁可保守。 */
export function 有换卡史(会话, 记录文件 = '') {
  try {
    const 账 = 读换卡记录(记录文件 || 换卡记录文件())
    if (!账.ok) return true
    const k = 规范键(会话)
    return (账.记录.records || []).some((r) => r && 规范键(r.会话) === k)
  } catch { return true }
}

/** 未了归属可见性：有字段的按 人设卡 等于当前卡；没字段的旧条：没换过卡才算当前卡，换过卡留待确认。 */
export function 未了归属可见(表, { 卡id = '', 换过 = false } = {}) {
  const 卡 = String(卡id || '')
  const 可见 = []
  const 待确认 = []
  for (const x of (Array.isArray(表) ? 表 : [])) {
    if (!x || typeof x !== 'object') continue
    if (Object.prototype.hasOwnProperty.call(x, '人设卡')) {
      if (String(x.人设卡 == null ? '' : x.人设卡) === 卡) 可见.push(x)
      continue
    }
    if (换过) 待确认.push(x)
    else 可见.push(x)
  }
  return { 可见, 待确认 }
}

/** 换卡那一刻给还没归属的未了盖上旧卡（首次换卡才盖；已经换过卡的旧条保留待确认）。 */
export function 封存未了({ 会话, 旧卡id = '', 已换过卡, 记录文件 = '' } = {}) {
  const 空 = { ok: true, 盖: 0, 回滚: () => {} }
  const key = String(会话 || '')
  if (!key) return 空
  const 换过 = 已换过卡 === undefined ? 有换卡史(key, 记录文件) : Boolean(已换过卡)
  if (换过) return 空
  const 家 = 默认家会话()
  const f = 书文件(key, 家)
  if (!existsSync(f)) return 空
  try {
    return 带文件锁(f, () => {
      const 读 = 读关系书(key, { 默认: 家 })
      if (读.错) return { ok: false, 错: '未了账读不了（' + 读.错 + '）' }
      const 表 = Array.isArray(读.未了) ? 读.未了 : []
      const 旧表 = 表.map((x) => (x && typeof x === 'object') ? { ...x } : x)
      let 盖 = 0
      const 新 = 表.map((x) => {
        if (!x || typeof x !== 'object') return x
        if (Object.prototype.hasOwnProperty.call(x, '人设卡')) return x
        盖 += 1
        return { ...x, 人设卡: String(旧卡id == null ? '' : 旧卡id) }
      })
      if (!盖) return 空
      const 写 = 写关系书(key, { 未了: 新 }, { 默认: 家 })
      if (!写.ok) return { ok: false, 错: 写.错 || '未了没写进去' }
      return { ok: true, 盖, 回滚: () => { try { 写关系书(key, { 未了: 旧表 }, { 默认: 家 }) } catch { /* ignore */ } } }
    }, { 名字: '未了归属' })
  } catch (e) { return { ok: false, 错: String((e && e.message) || e) } }
}
