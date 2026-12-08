import { readFileSync, writeFileSync, existsSync, readdirSync, copyFileSync, mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { 本地日期 } from './日期.js'
import { 脱敏 } from './脱敏.js'

// 夜间「情绪脱钩」（2026-12-01）：负性的记忆过一夜，内容留着，情绪电荷淡一点。
// 依据 Walker & van der Helm (2009) 的 SFSR 模型（sleep to remember, sleep to forget）：
// REM 既巩固内容，又给这条记忆的情绪「放电」——细节记得住，扎人的那根刺先软掉。
// 每条记忆每天最多脱钩一次（记 脱钩 = 日期），只在「至少隔了一天」之后才动。
export function 情绪脱钩({ P倍 = 0.85, A倍 = 0.925, 最少天 = 1 } = {}) {
  const 目录 = join(homedir(), '.dsh', 'fish-memory')
  let 文件们 = []
  try { 文件们 = readdirSync(目录).filter((f) => f.startsWith('session-') && f.endsWith('.json')) } catch { return { 动了: 0, 条: 0 } }
  const 今 = 本地日期()
  let 动了文件 = 0
  let 动了条 = 0
  for (const f of 文件们) {
    const p = join(目录, f)
    let j
    try { j = JSON.parse(readFileSync(p, 'utf8').replace(/^\uFEFF/, '')) } catch { continue }
    let 本动 = false
    for (const m of (Array.isArray(j.memories) ? j.memories : [])) {
      const a = m && m.affect
      // 补盖的指纹不是这条记忆的「情绪电荷」，没什么可放电的（2026-12-05）
      if (!a || a.补盖 || !(Number(a.P) < -0.1)) continue
      if (m.脱钩 === 今) continue
      const 源时 = a.at ?? m.at ?? m.createdAt ?? 0
      const 时 = typeof 源时 === 'number' ? 源时 : Date.parse(String(源时))
      if (!时 || (Date.now() - 时) < 最少天 * 86400000) continue
      a.P = Math.round(Number(a.P) * P倍 * 1000) / 1000
      a.A = Math.round(Number(a.A) * A倍 * 1000) / 1000
      m.脱钩 = 今
      本动 = true
      动了条 += 1
    }
    if (本动) {
      try { copyFileSync(p, p + '.bak-脱钩') } catch { /* 备份失败不挡写入 */ }
      writeFileSync(p, JSON.stringify(j, null, 2), 'utf8')
      动了文件 += 1
    }
  }
  return { 动了: 动了文件, 条: 动了条 }
}

// 往 fish-memory 的会话文件里追加一条记忆（保持"只有一份记录"）
// ref：这条记忆出自哪儿 —— { session: 'session-xxx', seq: 2451 }，seq 是那次对话里
// 「对方那句话」在会话事件流里的序号。核记忆时按它直接回读原话，不用靠时间窗猜（2026-12-01）
export function 追加记忆(会话, { text, importance = 0.5, tags = [], affect = null, 来源 = '铸心', ref = null, covers = null, 场 = '', 续 = '', at = null, 原话 = '' }) {
  const id = String(会话 || '').trim().replace(/^session-/, '')
  if (!id || !text) return null
  const 目录 = join(homedir(), '.dsh', 'fish-memory')
  // 目录不在就先建：正常是 fish-memory 自己建的，但测试环境 / 首装时可能还没有
  try { mkdirSync(目录, { recursive: true }) } catch { /* 建不了就让下面的写入自己报错 */ }
  const f = join(目录, `session-${id}.json`)
  let j = { version: 2, policy: {}, memories: [], traces: [], deleted: [] }
  try { if (existsSync(f)) j = JSON.parse(readFileSync(f, 'utf8')) } catch { /* 文件坏了就重开一个 */ }
  j.memories = Array.isArray(j.memories) ? j.memories : []
  // 2026-12-08：隐私屏蔽（开关打开才动）—— 正文和「原话」都洗，原话是回顾要回读的那句，最容易漏
  const 洗文 = 脱敏(String(text == null ? '' : text)).文
  const 洗话 = 原话 ? 脱敏(String(原话)).文 : ''
  const 现在 = new Date().toISOString()
  // 2026-12-06：at 该是「这件事什么时候发生 / 什么时候说的」，不是「什么时候写进来的」。
  //   一场事会跨好几轮、到边界才落盘，用写入时刻会把凌晨说的话记成中午（她 12-05 发现的那条）。
  //   createdAt 才是写入时刻；两个字段各管各的。
  const 发生 = (() => {
    const 原 = at
    const t = Number(原) || Date.parse(String(原 || '')) || 0
    return t ? new Date(t).toISOString() : 现在
  })()
  const 条 = {
    id: 'em' + randomUUID().slice(0, 10),
    text: String(洗文).slice(0, 300),
    at: 发生,
    createdAt: 现在,
    category: 'event',
    hits: 0,
    lastHit: null,
    importance: Math.max(0, Math.min(1, Number(importance) || 0.5)),
    emotion: null,
    tags: Array.isArray(tags) ? tags.slice(0, 6) : [],
    source: 来源,
    related: [],
    ...(ref && ref.session && Number(ref.seq) ? { ref: { session: String(ref.session), seq: Number(ref.seq), at: 发生, ...(洗话 ? { 原话: String(洗话).slice(0, 200) } : {}) } } : {}),
    ...(Array.isArray(covers) && covers.length > 1 ? { covers: covers.filter((x) => x && x.session && Number(x.seq)).slice(0, 8) } : {}),
    // 同一场事被切成几条落盘时，它们带同一个场 id：想起一条就把兄弟条一起带上（2026-12-05 B）
    ...(场 ? { 场: String(场).slice(0, 40) } : {}),
    // 续：这条接着上一场（同一件事隔了一会儿又聊起来）。检索命中时顺着它把前后段带出来。
    ...(续 ? { 续: String(续).slice(0, 40) } : {}),
    affect: affect
      ? { P: Number(affect.P) || 0, A: Number(affect.A) || 0, D: Number(affect.D) || 0, 词: String(affect.词 || ''), 显著性: Math.min(1, Math.round(100 * Math.max(0.15, (Math.abs(Number(affect.A) || 0) + Math.abs(Number(affect.P) || 0)) / 2)) / 100), at: Date.now() }
      : null,
  }
  j.memories.push(条)
  writeFileSync(f, JSON.stringify(j, null, 2), 'utf8')
  return 条
}
