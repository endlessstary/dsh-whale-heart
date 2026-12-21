// lib/操作账.js —— 写入口的外部操作回执账（2026-12-18，跨重启去重）
//   文件：~/.dsh/emotion-memory/写入口操作.json；只由唯一写入口改，读-改-写带文件锁与原子写。
//   每条：操作键（宿主/线程/轮次/调用号）→ { 摘要, 状态, 回, 补做?, 时间, 序号 }；有界（最多 500 条，丢最旧的）。
//   状态：'完成'（回执原样重放，不重做）/ '部分'（跨层写了一半；重投时先核对再补做剩余步骤）。
import { readFileSync, existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { writeFileAtomicSync } from './atomic-file.mjs'
import { 带文件锁 } from './文件锁.mjs'

export const 操作账上限 = 500

export const 操作账文件 = () => join(homedir(), '.dsh', 'emotion-memory', '写入口操作.json')

export function 空操作账() {
  return { 版本: 1, 记录: {}, 序号: 0 }
}

function 干净化(原) {
  const 出 = 空操作账()
  if (!原 || typeof 原 !== 'object' || Array.isArray(原)) return 出
  出.序号 = Number.isInteger(原.序号) && 原.序号 >= 0 ? 原.序号 : 0
  const 记原 = (原.记录 && typeof 原.记录 === 'object' && !Array.isArray(原.记录)) ? 原.记录 : {}
  for (const [k, v] of Object.entries(记原)) {
    if (!k) continue
    // 2026-12-19（GPT 复核 #6）：单条回执坏了**不能悄悄当没这条**（不然旧操作重投会再跑一遍、把新事实倒回去）。
    //   读的时候把它标成「损坏」原样留着；写入口遇到这个键直接拒绝重放，并提示人工核对。
    if (v && typeof v === 'object' && !Array.isArray(v) && v.损坏 === true) {
      const 条 = { 损坏: true, 原始: v.原始, ...(v.时间 ? { 时间: String(v.时间) } : {}), ...(Number.isInteger(v.序号) ? { 序号: v.序号 } : {}) }
      出.记录[k] = 条
      if (Number.isInteger(条.序号) && 条.序号 > 出.序号) 出.序号 = 条.序号
      continue
    }
    if (!v || typeof v !== 'object' || Array.isArray(v) || typeof v.摘要 !== 'string' || !v.摘要) {
      出.记录[k] = { 损坏: true, 原始: v }
      continue
    }
    const 条 = {
      状态: v.状态 === '部分' ? '部分' : '完成',
      摘要: v.摘要,
      ...(v.回 && typeof v.回 === 'object' ? { 回: v.回 } : {}),
      ...(v.补做 && typeof v.补做 === 'object' && !Array.isArray(v.补做) ? { 补做: v.补做 } : {}),
      ...(v.时间 ? { 时间: String(v.时间) } : {}),
      ...(Number.isInteger(v.序号) ? { 序号: v.序号 } : {}),
      ...(v.宿主 ? { 宿主: String(v.宿主) } : {}),
      ...(v.线程 ? { 线程: String(v.线程) } : {}),
      ...(v.轮次 ? { 轮次: String(v.轮次) } : {}),
      ...(v.调用 ? { 调用: String(v.调用) } : {}),
    }
    出.记录[k] = 条
    if (条.序号 > 出.序号) 出.序号 = 条.序号
  }
  有界(出)
  return 出
}

function 有界(账) {
  const 键们 = Object.keys(账.记录 || {})
  if (键们.length <= 操作账上限) return
  键们.sort((a, b) => (Number(账.记录[a].序号) || 0) - (Number(账.记录[b].序号) || 0))
  let 超 = 键们.length - 操作账上限
  // 先丢最旧的「完成」，「部分」（还没补完）和「损坏」（要留给人核对）尽量留着等核对
  for (const k of 键们) {
    if (超 <= 0) break
    if (账.记录[k] && !账.记录[k].损坏 && 账.记录[k].状态 === '完成') { delete 账.记录[k]; 超-- }
  }
  for (const k of 键们) {
    if (超 <= 0) break
    if (账.记录[k] && !账.记录[k].损坏) { delete 账.记录[k]; 超-- }
  }
}

/** 读回执账：没有文件 = 空账；文件坏了 / 读不了 = ok:false（写入口据此拒绝执行，别当空账覆盖）。 */
export function 读操作账(文件 = 操作账文件()) {
  if (!existsSync(文件)) return { ok: true, 账: 空操作账(), 缺: true }
  try {
    const 原 = JSON.parse(readFileSync(文件, 'utf8').replace(/^\uFEFF/, ''))
    if (!原 || typeof 原 !== 'object' || Array.isArray(原)) return { ok: false, 错: '写入口操作账格式不对' }
    if ('记录' in 原 && (!原.记录 || typeof 原.记录 !== 'object' || Array.isArray(原.记录))) return { ok: false, 错: '写入口操作账「记录」格式不对' }
    return { ok: true, 账: 干净化(原) }
  } catch (e) { return { ok: false, 错: '写入口操作账读不了：' + ((e && e.message) || e) } }
}

/** 读-改-写回执账（带跨进程锁）；回调返回 { 写: true } 才落后盘。 */
export function 改操作账(文件, 改) {
  try {
    return 带文件锁(文件, () => {
      const r = 读操作账(文件)
      if (!r.ok) return r
      const 账 = r.账
      const 改果 = 改(账)
      if (!改果 || !改果.写) return 改果 || { ok: false, 错: '没有改动' }
      有界(账)
      writeFileAtomicSync(文件, JSON.stringify(账, null, 2))
      return { ok: true, 账 }
    }, { 名字: '写入口操作账' })
  } catch (e) { return { ok: false, 错: '写入口操作账写不了：' + ((e && e.message) || e) } }
}

/** 新记一条操作（给新序号；超过上限自动丢最旧的）。 */
export function 记操作(文件, 键, 记录) {
  return 改操作账(文件, (账) => {
    账.序号 = (Number(账.序号) || 0) + 1
    账.记录[键] = { ...记录, 序号: 账.序号, 时间: 记录 && 记录.时间 ? 记录.时间 : new Date().toISOString() }
    return { 写: true }
  })
}
