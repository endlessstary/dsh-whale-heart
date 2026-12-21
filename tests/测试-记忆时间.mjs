import './_isolated.mjs'
// 测试：记忆的「什么时候」和「什么时候写的」分开（2026-12-06）
//   node 测试-记忆时间.mjs
//   覆盖：at 用传入的消息时间、createdAt 用写入时刻、ref.at 跟 at 一致、不传 at 时落现在。

import { readFileSync, existsSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { 追加记忆 } from '../lib/store.js'

let 过 = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) { 过++; console.log('✓ ' + 名 + (详情 ? '  ' + 详情 : '')) } else { console.log('✗ ' + 名 + '  ' + 详情); process.exitCode = 1 } }

const sid = 'session-time-' + Date.now()
const 文件 = join(homedir(), '.dsh', 'fish-memory', sid + '.json')
const 说的时候 = Date.parse('2026-12-05T02:49:00+08:00')

const 一 = 追加记忆(sid, {
  text: '主人提醒我睡前把尾巴卸下来',
  importance: 0.6,
  ref: { session: sid, seq: 51398 },
  at: 说的时候,
})
const 二 = 追加记忆(sid, { text: '第二条：不传 at 的', importance: 0.4 })

try {
  验('at = 消息时间（不是写入时刻）', 一.at === new Date(说的时候).toISOString(), 一.at)
  验('createdAt = 写入时刻，跟 at 分开', 一.createdAt !== 一.at && Math.abs(Date.parse(一.createdAt) - Date.now()) < 5 * 60000, 一.createdAt)
  验('ref.at 跟 at 一致（出处也按说话时间）', 一.ref && 一.ref.at === 一.at, JSON.stringify(一.ref))
  验('不传 at 就落现在', Math.abs(Date.parse(二.at) - Date.now()) < 5 * 60000 && 二.at === 二.createdAt)
  // 落盘文件里也是这两个值
  const j = JSON.parse(readFileSync(文件, 'utf8'))
  const 存 = (j.memories || []).find((m) => m.id === 一.id)
  验('文件里 at 存对了', 存 && 存.at === 一.at && 存.createdAt === 一.createdAt)
} finally {
  for (const f of [文件, 文件 + '.bak', 文件 + '.bak-affect']) { try { if (existsSync(f)) unlinkSync(f) } catch { /* ignore */ } }
}

console.log('\n全过 ' + 过 + ' 项')
