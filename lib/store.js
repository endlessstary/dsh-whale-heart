// store.js —— 派生自 xsy822/dsh-emotion-memory（原作者 xiaoshiyan，MIT；见 LICENSE-dsh-emotion-memory），已修改。
import { readFileSync, writeFileSync, existsSync, readdirSync, copyFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { 本地日期 } from './日期.js'
// 2026-12-12：写入统一走记忆后端（它那边有分层 / 原子写 / 备份）
import { 写入一条记忆 } from './记忆后端.js'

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
      // 2026-12-19：继承来的指纹只作展示，也不放电
      if (!a || a.补盖 || a.继承自 || !(Number(a.P) < -0.1)) continue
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
//
// 2026-12-12（合并第三步之二）：**实现搬到记忆后端了**（`写入一条记忆`），这里只留个薄包装。
//   原来的写法是直接 readFile/writeFile 写会话文件：既没有分层标，也绕过了原子写和备份。
//   现在「她主动记」和「判定落账」走的是同一个写入函数，字段（affect / 场 / 续 / ref.原话 / covers）
//   一个不少；判重、事实键收敛、自动扩词仍只在 remember 工具里做，落账不碰。
export function 追加记忆(会话, 字段 = {}) {
  return 写入一条记忆(会话, 字段)
}
