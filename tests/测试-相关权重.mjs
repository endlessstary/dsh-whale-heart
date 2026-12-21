import './_isolated.mjs'
// 测试：词的「分量」（2026-12-06，IDF + 泛词表 + 单字过门槛）
//   node 测试-相关权重.mjs
//   覆盖：泛词不算证据、高频词降权、稀有单词可以一个词过门槛、语料太小时整段回退老行为。

import { existsSync, unlinkSync } from 'node:fs'
import { 检索 } from '../lib/memory.js'
import { 库路径, saveStore, blank } from '../lib/记忆后端.js'

let 过 = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) { 过++; console.log('✓ ' + 名 + (详情 ? '  ' + 详情 : '')) } else { console.log('✗ ' + 名 + '  ' + 详情); process.exitCode = 1 } }
const 有 = (r, id) => r.some((x) => x.条 && x.条.id === id)
const 查 = (k, 词, 选项 = {}) => 检索(k, { 词, P: 0.15, A: -0.1, 上限: 10, 半衰天: 14, ...选项 })

// 造一个大一点的库（≥30 条才会启用 IDF）；「稀有词」要 ≤2% 的条数才算（≤0.02），
// 所以 filler 给 60 条，T1 的「鲸羽」才真正稀有。里面：
//   T1 有稀有词「鲸羽」；T2 有泛词「今天」；T3 有「白米饭」；60 条填充都带「主人」（模拟高频词）
const k = 'session-idftest-' + Date.now()
const 文件 = 库路径(k)
const 库 = blank()
const now = new Date().toISOString()
库.memories = [
  { id: 'T1', text: '测试：这次要用的暗号是鲸羽', at: now, importance: 0.6 },
  { id: 'T2', text: '测试：今天要记得喝水', at: now, importance: 0.6 },
  { id: 'T3', text: '测试：白米饭煮好了', at: now, importance: 0.6 },
]
for (let i = 0; i < 60; i++) 库.memories.push({ id: 'F' + i, text: '测试填充第' + i + '条：主人在场，随手记一下', at: now, importance: 0.4 })
saveStore(k, 库)
try {
  // ① 稀有单词：整个问法就一个词，且它有分量 → 门槛 2 也放行（不然「改名」永远想不起来）
  验('稀有单词过一个词的门槛', 有(查(k, '鲸羽', { 门槛: 2 }), 'T1'))
  验('稀有单词在门槛 1 下也命中', 有(查(k, '鲸羽', { 门槛: 1 }), 'T1'))

  // ② 泛词：光靠「今天」不该想起任何事（哪怕某条记忆里就有「今天」）
  验('泛词「今天」不算证据', !有(查(k, '今天', { 门槛: 1 }), 'T2'))
  // 换个问法带上具体词就照常能找：白米饭 + 今天
  验('泛词不挡真正的词', 有(查(k, '今天的白米饭', { 门槛: 1 }), 'T3'))

  // ③ 高频词降权：一半以上的记忆都有「主人」→ 没有区分度，单给「主人」想不起事
  验('高频词「主人」单给不算', !有(查(k, '主人', { 门槛: 1 }), 'F0'))
  验('高频词 + 稀有词一起就命中', 有(查(k, '主人 鲸羽', { 门槛: 2 }), 'T1'))

  // ④ 语料太小时整段回退（<30 条不做 IDF）—— 复用一个小库测「一个检索词不够门槛 2」
  const 小 = 'session-idftest-small-' + Date.now()
  const 小文件 = 库路径(小)
  const 小库 = blank()
  小库.memories = [
    { id: 'S1', text: '测试：正文里没有那个词', at: now, importance: 0.6, related: ['部署'] },
    { id: 'S2', text: '测试：另一条', at: now, importance: 0.6 },
  ]
  saveStore(小, 小库)
  try {
    验('小库：检索词一个不够门槛 2（回退老行为）', !有(查(小, '部署', { 门槛: 2, 用检索词: true }), 'S1'))
    验('小库：门槛 1 仍能靠检索词找到', 有(查(小, '部署', { 门槛: 1, 用检索词: true }), 'S1'))
  } finally {
    for (const f of [小文件, 小文件 + '.bak', 小文件 + '.bak-affect']) { try { if (existsSync(f)) unlinkSync(f) } catch { /* ignore */ } }
  }
} finally {
  for (const f of [文件, 文件 + '.bak', 文件 + '.bak-affect']) { try { if (existsSync(f)) unlinkSync(f) } catch { /* ignore */ } }
}

console.log('\n全过 ' + 过 + ' 项')
