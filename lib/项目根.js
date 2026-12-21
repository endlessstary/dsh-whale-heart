// lib/项目根.js —— 「项目根 → 区域库文件」的归属表（2026-12-18）
//   文件：~/.dsh/emotion-memory/项目根.json；只有唯一写入口（DSH 进程内）改它，面板 / CLI list / 桥只读。
//   记录：根[规范化根路径] = { 根, 键, 文件, 来源?, 确认于? }；线程[codex:<id>] = { 根, 确认于? }。
//   归属不明（表坏了 / 没登记 / 对不上）时由 记忆后端.核实工作区 停用对应区域，不自动认领旧文件。
import { readFileSync, existsSync, mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { writeFileAtomicSync } from './atomic-file.mjs'
import { 带文件锁 } from './文件锁.mjs'

export const 项目根表文件 = () => join(homedir(), '.dsh', 'emotion-memory', '项目根.json')

export function 空项目根表() {
  return { 版本: 1, 根: {}, 线程: {} }
}

/** 规范化根路径：正斜杠、去尾斜杠、小写（Windows 比较用，和 工作区目录名 的折名口径配套）。 */
export function 归一项目根路径(路径) {
  return String(路径 == null ? '' : 路径).trim().replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
}

function 干净化(表) {
  const 出 = 空项目根表()
  const 根原 = (表 && 表.根 && typeof 表.根 === 'object' && !Array.isArray(表.根)) ? 表.根 : {}
  for (const [k0, v] of Object.entries(根原)) {
    if (!v || typeof v !== 'object' || Array.isArray(v)) continue
    const k = 归一项目根路径(k0)
    const 根 = String(v.根 || '').trim().replace(/\\/g, '/')
    const 键 = String(v.键 || '').trim()
    const 文件 = String(v.文件 || '').trim()
    if (!k || !根 || !键) continue
    if (文件 && /[\\/]/.test(文件)) continue
    出.根[k] = {
      根, 键,
      ...(文件 ? { 文件 } : {}),
      ...(v.来源 ? { 来源: String(v.来源).slice(0, 60) } : {}),
      ...(v.确认于 ? { 确认于: String(v.确认于) } : {}),
    }
  }
  const 线程原 = (表 && 表.线程 && typeof 表.线程 === 'object' && !Array.isArray(表.线程)) ? 表.线程 : {}
  for (const [k0, v] of Object.entries(线程原)) {
    const k = String(k0 || '').trim()
    const 根 = typeof v === 'string' ? 归一项目根路径(v) : (v && typeof v === 'object' && !Array.isArray(v) ? 归一项目根路径(v.根) : '')
    if (!k || !根) continue
    出.线程[k] = { 根, ...(v && typeof v === 'object' && v.确认于 ? { 确认于: String(v.确认于) } : {}) }
  }
  return 出
}

/** 读归属表：没有文件 = 空表；结构坏了 / 读不了 = ok:false（调用方据此停用区域，别当空表）。 */
export function 读项目根表(文件 = 项目根表文件()) {
  if (!existsSync(文件)) return { ok: true, 表: 空项目根表(), 缺: true }
  let 原
  try { 原 = JSON.parse(readFileSync(文件, 'utf8').replace(/^\uFEFF/, '')) }
  catch (e) { return { ok: false, 错: '项目根表读不了：' + ((e && e.message) || e) } }
  if (!原 || typeof 原 !== 'object' || Array.isArray(原)) return { ok: false, 错: '项目根表格式不对' }
  if ('根' in 原 && (!原.根 || typeof 原.根 !== 'object' || Array.isArray(原.根))) return { ok: false, 错: '项目根表「根」格式不对' }
  if ('线程' in 原 && (!原.线程 || typeof 原.线程 !== 'object' || Array.isArray(原.线程))) return { ok: false, 错: '项目根表「线程」格式不对' }
  return { ok: true, 表: 干净化(原) }
}

/** 读-改-写归属表（带跨进程锁）；回调返回 { 写: true, 表 } 才落盘。 */
export function 改项目根表(文件, 改) {
  try {
    mkdirSync(dirname(文件), { recursive: true })
    return 带文件锁(文件, () => {
      const r = 读项目根表(文件)
      if (!r.ok) return r
      const 改果 = 改(r.表)
      if (!改果 || !改果.写) return 改果 || { ok: false, 错: '没有改动' }
      const 干净 = 干净化(改果.表 || r.表)
      writeFileAtomicSync(文件, JSON.stringify(干净, null, 2))
      return { ok: true, 表: 干净 }
    }, { 名字: '项目根表' })
  } catch (e) { return { ok: false, 错: '写项目根表失败：' + ((e && e.message) || e) } }
}
