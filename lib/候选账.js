// lib/候选账.js —— Stop 落账候选的账（2026-12-18 第七项）
//
// Stop 只生成候选：候选记在这里（~/.dsh/emotion-memory/外部落账候选.json），
// **不动记忆库、不动卡级数据**。同一线程同一轮只留一份（键 = `<线程>|<轮次>`），最多留最近 200 轮。
// 文件带跨进程锁 + 原子写；坏文件不覆盖（读不了就报错，等下一次/人工处理）。
import { readFileSync, mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { writeFileAtomicSync } from './atomic-file.mjs'
import { 带文件锁 } from './文件锁.mjs'

export const 候选账上限 = 200

export function 落账候选文件() {
  return join(homedir(), '.dsh', 'emotion-memory', '外部落账候选.json')
}

export function 读候选账(文件 = 落账候选文件()) {
  let 文 = ''
  try { 文 = readFileSync(文件, 'utf8') } catch (e) {
    if (e && e.code === 'ENOENT') return { ok: true, 账: { 版本: 1, 候选: {} } }
    return { ok: false, 错: '候选账读不了' }
  }
  let j = null
  try { j = JSON.parse(文.replace(/^\uFEFF/, '')) } catch { return { ok: false, 错: '候选账 JSON 坏了' } }
  if (!j || typeof j !== 'object' || Array.isArray(j)) return { ok: false, 错: '候选账结构不对' }
  if (j.候选 !== undefined && (!j.候选 || typeof j.候选 !== 'object' || Array.isArray(j.候选))) return { ok: false, 错: '候选账结构不对' }
  return { ok: true, 账: { 版本: 1, 候选: j.候选 || {} } }
}

/** 记一轮候选（同一键再写会覆盖这一轮这份）；只留最近 200 轮。 */
export function 记候选(键, 记录, 文件 = 落账候选文件()) {
  const k = String(键 || '').trim()
  if (!k) return { ok: false, 错: '缺候选键' }
  if (!记录 || typeof 记录 !== 'object' || Array.isArray(记录)) return { ok: false, 错: '候选记录不对' }
  const 写 = () => {
    const 读 = 读候选账(文件)
    if (!读.ok) return { ok: false, 错: 读.错 }
    const 账 = 读.账
    const 候 = { ...账.候选 }
    候[k] = { ...记录, 时间: new Date().toISOString() }
    const 列 = Object.entries(候).sort((a, b) => String((b[1] && b[1].时间) || '').localeCompare(String((a[1] && a[1].时间) || ''))).slice(0, 候选账上限)
    const 出 = { 版本: 1, 候选: Object.fromEntries(列) }
    try {
      mkdirSync(dirname(文件), { recursive: true })
      writeFileAtomicSync(文件, JSON.stringify(出, null, 2) + '\n')
    } catch { return { ok: false, 错: '候选账没写进去' } }
    return { ok: true, 键: k }
  }
  try {
    return 带文件锁(文件, 写, { 名字: '候选账' })
  } catch (e) { return { ok: false, 错: String((e && e.message) || e) } }
}
