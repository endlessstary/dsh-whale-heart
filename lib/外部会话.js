// lib/外部会话.js —— 外部 harness（Codex / Claude Code）的会话键约定 + Claude Code 的「会话 ↔ 工作区」指针（2026-12-18 第八项）
//
// 会话键约定（和 Codex 那套一样）：
//   · 绑定表用逻辑键 <宿主>:<会话号>（codex:<threadId> / claude:<session_id>）
//   · 传给记忆后端的会话号用 session-<宿主>:<会话号>（文件名 session-<宿主>~003A<id>.json）
// Claude Code 的 MCP tools/call 不带 session_id（只有 _meta["claudecode/toolUseId"]），
//   所以由钩子（bridge/claude-hook.mjs）在每次 SessionStart / UserPromptSubmit / Stop 时把「会话号 ↔ 工作区」写进
//   ~/.dsh/emotion-memory/外部会话指针.json；MCP（bridge/claude-mcp.mjs）按自己的 cwd 取最近的那个会话。
//   指针对不上（cwd 不在任何指针里 / 过期）就返回 null，调用方再考虑环境变量兜底，绝不乱猜一个会话。
import { readFileSync, mkdirSync, realpathSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { writeFileAtomicSync } from './atomic-file.mjs'
import { 带文件锁 } from './文件锁.mjs'

export const 外部宿主 = (宿主) => {
  const h = String(宿主 == null ? '' : 宿主).trim().toLowerCase()
  return h === 'claude' ? 'claude' : 'codex'
}

/** 宿主 + 会话号 → { 宿主, 会话号, 逻辑, 后端 }；会话号前带 '<宿主>:' 前缀也认（会去掉）。 */
export function 外部会话键(宿主, 会话号) {
  const h = 外部宿主(宿主)
  let id = String(会话号 == null ? '' : 会话号).trim()
  if (id.startsWith(h + ':')) id = id.slice(h.length + 1)
  else if (id.startsWith('codex:')) id = id.slice('codex:'.length)
  else if (id.startsWith('claude:')) id = id.slice('claude:'.length)
  if (!id) return null
  return { 宿主: h, 线程号: id, 逻辑: h + ':' + id, 后端: 'session-' + h + ':' + id }
}

export const 外部指针文件 = () => join(homedir(), '.dsh', 'emotion-memory', '外部会话指针.json')
export const 指针上限条 = 100
export const 指针过期毫秒 = 7 * 24 * 3600 * 1000

/** 工作区规范化（比较用）：绝对路径 + realpath（有的话）+ 正斜杠 + 去尾斜杠 + 小写。 */
export function 规范指针工作区(路径) {
  let q = String(路径 == null ? '' : 路径).trim()
  if (!q) return ''
  try {
    q = resolve(q)
    try { q = realpathSync.native(q) } catch { try { q = realpathSync(q) } catch { /* 留 resolve 的 */ } }
  } catch { /* 留原样 */ }
  return q.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
}

function 读指针账(文件) {
  let 文 = ''
  try { 文 = readFileSync(文件, 'utf8') } catch (e) {
    if (e && e.code === 'ENOENT') return { ok: true, 指针: {} }
    return { ok: false, 错: '会话指针读不了' }
  }
  let j = null
  try { j = JSON.parse(文.replace(/^\uFEFF/, '')) } catch { return { ok: false, 错: '会话指针 JSON 坏了' } }
  if (!j || typeof j !== 'object' || Array.isArray(j)) return { ok: false, 错: '会话指针结构不对' }
  if (j.指针 !== undefined && (!j.指针 || typeof j.指针 !== 'object' || Array.isArray(j.指针))) return { ok: false, 错: '会话指针结构不对' }
  return { ok: true, 指针: j.指针 || {} }
}

const 过期 = (条, 现在 = Date.now()) => {
  const 时 = Date.parse(String((条 && 条.于) || '')) || 0
  return !时 || 现在 - 时 > 指针过期毫秒
}

/** 记下「这个 Claude Code 会话现在在这个工作区」（钩子每次事件都调；越过期清掉、最多 100 条）。 */
export function 记Claude指针(会话号, 工作区, 文件 = 外部指针文件()) {
  const id = String(会话号 == null ? '' : 会话号).trim()
  const 键 = 规范指针工作区(工作区)
  if (!id || !键) return { ok: false, 错: '缺会话号或工作区' }
  try {
    return 带文件锁(文件, () => {
      const 读 = 读指针账(文件)
      if (!读.ok) return 读
      const 现在 = Date.now()
      const 留 = {}
      for (const [k, v] of Object.entries(读.指针)) if (!过期(v, 现在)) 留[k] = v
      留[键] = { 会话号: id, 工作区: 键, 于: new Date(现在).toISOString() }
      const 列 = Object.entries(留).sort((a, b) => String((b[1] && b[1].于) || '').localeCompare(String((a[1] && a[1].于) || ''))).slice(0, 指针上限条)
      try {
        mkdirSync(dirname(文件), { recursive: true })
        writeFileAtomicSync(文件, JSON.stringify({ 版本: 1, 指针: Object.fromEntries(列) }, null, 2) + '\n')
      } catch { return { ok: false, 错: '会话指针没写进去' } }
      return { ok: true }
    }, { 名字: '外部会话指针' })
  } catch (e) { return { ok: false, 错: String((e && e.message) || e) } }
}

/**
 * 按工作区取最近的 Claude Code 会话：只认规范化后**完全一样**的工作区（2026-12-19 GPT 复核：
 *   不再往上 / 往下猜父子目录 —— 子目录里另一张卡的会话会把父目录这个进程的身份带偏）。
 * 过期（>7 天）不算。返回 { 会话号, 工作区, 于 } 或 null。
 */
export function 取Claude会话(工作区, 文件 = 外部指针文件()) {
  const 键 = 规范指针工作区(工作区)
  if (!键) return null
  const 读 = 读指针账(文件)
  if (!读.ok) return null
  const 现在 = Date.now()
  const 们 = Object.entries(读.指针)
    .map(([k, v]) => ({ 键: k, 会话号: String((v && v.会话号) || ''), 于: String((v && v.于) || '') }))
    .filter((x) => x.会话号 && !过期({ 于: x.于 }, 现在))
  if (!们.length) return null
  const 同 = 们.find((x) => x.键 === 键)
  if (同) return { 会话号: 同.会话号, 工作区: 同.键, 于: 同.于 }
  return null
}
