import './_isolated.mjs'
// 测试：唤醒下限（2026-12-08，C：高唤醒记忆的检索新鲜度不归零）
//   node 测试-唤醒下限.mjs
//   覆盖：高唤醒留底、低唤醒不受影响、唤醒下限 0 = 关掉、没有指纹不参与、补盖的指纹不参与、封顶 1。
import fs from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { 检索, 盖章 } from '../lib/memory.js'
import { 追加记忆 } from '../lib/store.js'

let 过 = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) { 过++; console.log('✓ ' + 名 + (详情 ? '  ' + 详情 : '')) } else { console.log('✗ ' + 名 + '  ' + 详情); process.exitCode = 1 } }
const 天 = 86400000
const 现在 = Date.now()
const 老 = new Date(现在 - 400 * 天).toISOString()
const 基 = { 新鲜: 0.20, 重要: 0.15, 相关: 0.60, 心境: 0.05, 访问加成: 0.08 }

const sid = 'floor' + 现在.toString(36)
const 条们 = {
  强: 追加记忆(sid, { text: '那次真的把我吓坏了', importance: 0.5, affect: { P: -0.6, A: 0.8, D: 0.2, 词: '恐惧' }, at: 老 }),
  平: 追加记忆(sid, { text: '那天天气不错', importance: 0.5, affect: { P: 0.1, A: 0.05, D: 0.1, 词: '平常' }, at: 老 }),
  无指纹: 追加记忆(sid, { text: '很久以前的一件小事', importance: 0.5, affect: null, at: 老 }),
  补盖: 追加记忆(sid, { text: '后来补盖过指纹的事', importance: 0.5, affect: null, at: 老 }),
}

// 补盖的指纹不是「当时」，不参与留底：写完再盖一次（带 补盖 标记）
盖章(sid, 条们.补盖.id, { P: -0.6, A: 0.8, D: 0.2, 词: '恐惧' }, { 补盖: true })

const 跑 = (唤醒下限, 词) => {
  const r = 检索(sid, { 词, P: 0, A: 0, 上限: 10, 半衰天: 14, 分词: '二元组', 门槛: 1, 权重: { ...基, 唤醒下限 } })
  const m = new Map(r.map((x) => [x.条.id, x]))
  return (k) => m.get(条们[k].id)
}

// ① 关掉（0）＝纯指数衰减
{
  const 取 = 跑(0, '吓坏了 天气 小事 补盖')
  const 强 = 取('强') && 取('强').项.新鲜
  验('关掉时高唤醒的新鲜度趋零', 强 != null && 强 < 0.01, String(强))
}
// ② 开着：高唤醒留底（0.25 × 显著性）
{
  const 取 = 跑(0.25, '吓坏了 天气 小事 补盖')
  const 强 = 取('强')
  const 平 = 取('平')
  验('高唤醒留底', 强 && 强.项.新鲜 >= 0.1, 强 && String(强.项.新鲜))
  // 显著性 = min(1, max(0.15, (|P|+|A|)/2)) = 0.7 → 留底 = 0.25 × 0.7 = 0.175
  验('留底 = 唤醒下限 × 显著性（0.25×0.7≈0.18）', 强 && Math.abs(强.项.新鲜 - 0.175) < 0.01, 强 && String(强.项.新鲜))
  // 低唤醒也有一个最低显著性 0.15 → 留底 0.25 × 0.15 ≈ 0.04，但比高唤醒小得多
  验('低唤醒的留底很小（≈0.04）', 平 && 平.项.新鲜 < 0.05, 平 && String(平.项.新鲜))
  验('开盘后高唤醒分更高', 强 && 平 && 强.分 > 平.分, (强 && 强.分) + ' vs ' + (平 && 平.分))
}
// ③ 没有指纹 / 补盖的指纹都不参与
{
  const 取 = 跑(0.25, '吓坏了 天气 小事 补盖')
  const 无 = 取('无指纹')
  const 补 = 取('补盖')
  验('没有指纹的不留底', 无 && 无.项.新鲜 < 0.01, 无 && String(无.项.新鲜))
  验('补盖的指纹不参与留底', 补 && 补.项.新鲜 < 0.01, 补 && String(补.项.新鲜))
}
// ④ 封顶：唤醒下限 1 × 显著 1 也不会超过 1
{
  const sid2 = 'floor2' + 现在.toString(36)
  const m = 追加记忆(sid2, { text: '最强烈的一次', importance: 0.5, affect: { P: 1, A: 1, D: 1, 词: '恐惧' }, at: 老 })
  const r = 检索(sid2, { 词: '最强烈', P: 0, A: 0, 上限: 5, 半衰天: 14, 分词: '二元组', 门槛: 1, 权重: { ...基, 唤醒下限: 1 } })
  const 中 = r.find((x) => x.条.id === m.id)
  验('留底封顶在 1 以内', 中 && 中.项.新鲜 <= 1 && 中.项.新鲜 > 0.9, 中 && String(中.项.新鲜))
  try { fs.unlinkSync(join(homedir(), '.dsh', 'fish-memory', 'session-' + sid2 + '.json')) } catch { /* ignore */ }
}

// 清理
try { fs.unlinkSync(join(homedir(), '.dsh', 'fish-memory', 'session-' + sid + '.json')) } catch { /* ignore */ }
验('临时会话已清理', !fs.existsSync(join(homedir(), '.dsh', 'fish-memory', 'session-' + sid + '.json')))

console.log('\n全过 ' + 过 + ' 项')
