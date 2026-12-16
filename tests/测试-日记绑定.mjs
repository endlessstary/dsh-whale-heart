import './_isolated.mjs'
// 测试：日记按会话分本（2026-12-06）
//   node 测试-日记绑定.mjs
//   覆盖：默认会话沿用根目录、其他会话用子目录、没默认会话时回退根目录、两本互不干扰。

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { 会话日记目录, 写日记 } from '../lib/日记.js'

let 过 = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) { 过++; console.log('✓ ' + 名 + (详情 ? '  ' + 详情 : '')) } else { console.log('✗ ' + 名 + '  ' + 详情); process.exitCode = 1 } }

const 根 = path.join(os.tmpdir(), 'whale-diary-' + process.pid)
fs.rmSync(根, { recursive: true, force: true })

// ① 路径
{
  验('默认会话 → 根目录', 会话日记目录(根, 'session-abc', 'abc') === 根)
  验('带前缀也认', 会话日记目录(根, 'session-abc', 'session-abc') === 根)
  验('其他会话 → 子目录', 会话日记目录(根, 'xyz', 'abc') === path.join(根, '会话-xyz'))
  验('没给默认会话 → 回退根目录（老行为）', 会话日记目录(根, 'xyz', '') === 根)
  验('没给会话 → 根目录', 会话日记目录(根, '', 'abc') === 根)
  验('没给根 → 空串', 会话日记目录('', 'xyz', 'abc') === '')
}

// ② 两本互不干扰
{
  const 本A = 会话日记目录(根, 'abc', 'abc')
  const 本B = 会话日记目录(根, 'xyz', 'abc')
  验('A 是根、B 是子目录', 本A === 根 && 本B === path.join(根, '会话-xyz'))
  const r1 = 写日记({ 目录: 本A, 天: '2026-12-06', 标题: '家的', 正文: '这是默认会话写的一句。', 时间: '21:00' })
  const r2 = 写日记({ 目录: 本B, 天: '2026-12-06', 标题: '别人的', 正文: '这是另一个会话写的一句。', 时间: '21:05' })
  验('两本都写成功', r1.ok && r2.ok, JSON.stringify([r1.ok, r2.ok]))
  const a = fs.readFileSync(path.join(本A, '2026-12-06.md'), 'utf8')
  const b = fs.readFileSync(path.join(本B, '2026-12-06.md'), 'utf8')
  验('A 只有 A 的句子', a.includes('这是默认会话写的一句') && !a.includes('这是另一个会话写的一句'))
  验('B 只有 B 的句子', b.includes('这是另一个会话写的一句') && !b.includes('这是默认会话写的一句'))
  验('同一句标题也没串', a.includes('家的') && !a.includes('别人的'))
}

// ③ 没默认会话时大家都写根目录（兼容老行为）
{
  const 老根 = path.join(根, '老')
  const 目 = 会话日记目录(老根, 'zzz', '')
  const r = 写日记({ 目录: 目, 天: '2026-12-06', 标题: '老', 正文: '没有默认会话时落到根目录。' })
  验('回退根目录能写', r.ok && r.文件 === path.join(老根, '2026-12-06.md'), String(r.文件 || r.error))
}

try { fs.rmSync(根, { recursive: true, force: true }) } catch { /* ignore */ }
console.log('\n全过 ' + 过 + ' 项')
