// lib/候选待用.js —— 外部 harness 的 UserPromptSubmit → Stop 之间暂存这一轮用户说的话（2026-12-18 第七项）
//
// 为什么：Codex 的 Stop 事件里只有 `last_assistant_message`，没有用户这一轮的原话；
//   候选要照着「用户说的话」生成，所以 UserPromptSubmit 钩子顺手把原话按「线程 + 轮次」记到
//   ~/.dsh/emotion-memory/外部落账待用.json，Stop 时按同样的键取回来。
//   只是桥的暂存：最多留 60 条、超过 24 小时的当过期清掉；不是记忆、不进任何库。
//
// 2026-12-19 GPT 复核 #3：暂存键带上宿主 + 轮次，并记下提交时的人设卡 id / 绑定版本：
//   · Codex 有 turn_id → 键 codex|<线程>|<轮次>；收尾按同一轮次取，不同轮次不串；
//   · Claude Code 没有可靠轮次 → 键 claude|<线程>|（轮次留空）；如果上一条还没收尾又来了一条，
//     新记录标 `重叠: true`，Stop 遇到重叠 / 歧义就跳过，不勉强配对；
//   · 卡 id / 绑定版本用来在 Stop 与写候选前核对：中途换过卡就跳过旧轮的候选。
import { readFileSync, mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { writeFileAtomicSync } from './atomic-file.mjs'
import { 带文件锁 } from './文件锁.mjs'

export const 待用上限条 = 60
export const 待用过期毫秒 = 24 * 3600 * 1000

export function 落账待用文件() {
  return join(homedir(), '.dsh', 'emotion-memory', '外部落账待用.json')
}

/** 外部落账候选开着没：config.json 里 `外部落账候选 === false` 就是关；
 *  2026-12-19（GPT 复核 #4）：首次没有配置文件按默认开；已有配置读不了 / JSON 坏了 / 类型不对 → 按关处理。 */
export function 落账候选开着(文件 = join(homedir(), '.dsh', 'emotion-memory', 'config.json')) {
  let 文 = ''
  try {
    文 = readFileSync(文件, 'utf8').replace(/^\uFEFF/, '')
  } catch (e) {
    if (e && e.code === 'ENOENT') return true   // 首次没配置：默认开
    return false
  }
  let j = null
  try { j = JSON.parse(文) } catch { return false }
  if (!j || typeof j !== 'object' || Array.isArray(j)) return false
  if (Object.prototype.hasOwnProperty.call(j, '外部落账候选')) {
    if (typeof j.外部落账候选 !== 'boolean') return false
    if (j.外部落账候选 === false) return false
  }
  return true
}

function 读账(文件) {
  let 文 = ''
  try { 文 = readFileSync(文件, 'utf8') } catch (e) {
    if (e && e.code === 'ENOENT') return { ok: true, 待用: {} }
    return { ok: false, 错: '待用读不了' }
  }
  let j = null
  try { j = JSON.parse(文.replace(/^\uFEFF/, '')) } catch { return { ok: false, 错: '待用 JSON 坏了' } }
  if (!j || typeof j !== 'object' || Array.isArray(j)) return { ok: false, 错: '待用结构不对' }
  if (j.待用 !== undefined && (!j.待用 || typeof j.待用 !== 'object' || Array.isArray(j.待用))) return { ok: false, 错: '待用结构不对' }
  return { ok: true, 待用: j.待用 || {} }
}

function 过期(条, 现在 = Date.now()) {
  const 时 = Date.parse(String((条 && 条.于) || '')) || 0
  return !时 || 现在 - 时 > 待用过期毫秒
}

function 键Of(宿主, 线程, 轮次) {
  const h = String(宿主 || 'codex').trim().toLowerCase() || 'codex'
  const t = String(线程 || '').trim()
  const r = h === 'claude' ? '' : String(轮次 || '').trim()
  return { 键: h + '|' + t + '|' + r, 宿主: h, 线程: t, 轮次: r }
}

/** 记下「某线程这一轮用户说了什么」。
 *  选项：{ 卡id, 绑定版本, 文件 }；宿主缺省 codex、轮次缺省 ''（Claude）。 */
export function 记待用(线程号, 轮次, 话, 选项 = {}) {
  const 宿主 = String((选项 && 选项.宿主) || 'codex').trim().toLowerCase() || 'codex'
  const 线 = String(线程号 || '').trim()
  const 轮 = String(轮次 == null ? '' : 轮次).trim()
  const 文 = String(话 == null ? '' : 话).trim()
  if (!线 || !文) return { ok: false, 错: '缺线程 / 话' }
  if (宿主 !== 'claude' && !轮) return { ok: false, 错: '缺轮次' }
  const 文件 = (选项 && 选项.文件) || 落账待用文件()
  try {
    return 带文件锁(文件, () => {
      const 读 = 读账(文件)
      if (!读.ok) return 读
      const 现在 = Date.now()
      const 旧 = 读.待用
      const 留 = {}
      for (const [k, v] of Object.entries(旧)) if (!过期(v, 现在)) 留[k] = v
      const { 键 } = 键Of(宿主, 线, 轮)
      const 前 = 留[键]
      const 重叠 = 宿主 === 'claude' && Boolean(前 && !过期(前, 现在))
      留[键] = {
        宿主, 线程: 线, 轮次: 宿主 === 'claude' ? '' : 轮, 话: 文.slice(0, 4000), 于: new Date(现在).toISOString(),
        卡id: String((选项 && 选项.卡id) || ''),
        绑定版本: Number.isInteger(Number(选项 && 选项.绑定版本)) ? Number(选项.绑定版本) : Number(选项 && 选项.绑定版本) || 0,
        // 2026-12-19（GPT 实现复核 #6）：本会话版本（别的会话换卡不影响这个数）；老文件没有这个字段
        ...(选项 && 选项.本会话版本 !== undefined && Number.isInteger(Number(选项.本会话版本)) ? { 本会话版本: Number(选项.本会话版本) } : {}),
        ...(重叠 ? { 重叠: true } : {}),
      }
      const 列 = Object.entries(留).sort((a, b) => String((b[1] && b[1].于) || '').localeCompare(String((a[1] && a[1].于) || ''))).slice(0, 待用上限条)
      try {
        mkdirSync(dirname(文件), { recursive: true })
        writeFileAtomicSync(文件, JSON.stringify({ 版本: 2, 待用: Object.fromEntries(列) }, null, 2) + '\n')
      } catch { return { ok: false, 错: '待用没写进去' } }
      return { ok: true }
    }, { 名字: '落账待用' })
  } catch (e) { return { ok: false, 错: String((e && e.message) || e) } }
}

/** 取「这一轮用户说的话」+ 提交时的卡信息；线程 + 轮次都对得上、且没过期才给，否则 null。 */
export function 取待用(线程号, 轮次, 选项 = {}) {
  const 宿主 = String((选项 && 选项.宿主) || 'codex').trim().toLowerCase() || 'codex'
  const 线 = String(线程号 || '').trim()
  const 轮 = String(轮次 == null ? '' : 轮次).trim()
  if (!线) return null
  if (宿主 !== 'claude' && !轮) return null
  const 文件 = (选项 && 选项.文件) || 落账待用文件()
  const 读 = 读账(文件)
  if (!读.ok) return null
  const { 键 } = 键Of(宿主, 线, 轮)
  const 条 = 读.待用[键]
  if (!条 || 过期(条)) return null
  if (条.宿主 && String(条.宿主) !== 宿主) return null
  if (宿主 !== 'claude' && String(条.轮次 || '') !== 轮) return null
  return {
    话: String(条.话 || ''),
    轮次: String(条.轮次 || ''),
    宿主, 线程: 线,
    卡id: typeof 条.卡id === 'string' ? 条.卡id : undefined,
    绑定版本: Number.isInteger(Number(条.绑定版本)) ? Number(条.绑定版本) : undefined,
    本会话版本: Number.isInteger(Number(条.本会话版本)) ? Number(条.本会话版本) : undefined,
    重叠: Boolean(条.重叠),
    于: String(条.于 || ''),
  }
}

/** 用完之后清掉这一条（Claude 没有可靠轮次，Stop 处理完就清，避免下一轮错配）。 */
export function 清待用(线程号, 轮次, 选项 = {}) {
  const 宿主 = String((选项 && 选项.宿主) || 'codex').trim().toLowerCase() || 'codex'
  const 线 = String(线程号 || '').trim()
  const 轮 = String(轮次 == null ? '' : 轮次).trim()
  if (!线) return { ok: false }
  const 文件 = (选项 && 选项.文件) || 落账待用文件()
  try {
    return 带文件锁(文件, () => {
      const 读 = 读账(文件)
      if (!读.ok) return 读
      const { 键 } = 键Of(宿主, 线, 轮)
      if (!Object.prototype.hasOwnProperty.call(读.待用, 键)) return { ok: true }
      const 留 = { ...读.待用 }
      delete 留[键]
      try {
        mkdirSync(dirname(文件), { recursive: true })
        writeFileAtomicSync(文件, JSON.stringify({ 版本: 2, 待用: 留 }, null, 2) + '\n')
      } catch { return { ok: false, 错: '待用没写进去' } }
      return { ok: true }
    }, { 名字: '落账待用' })
  } catch (e) { return { ok: false, 错: String((e && e.message) || e) } }
}
