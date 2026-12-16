import './_isolated.mjs'
// 测试：语义那一路（2026-12-06）
//   node 测试-语义.mjs
//   覆盖：模型文件检查、向量形状、余弦、语义独有候选的进出、门槛、补向量的 vec法 戳。
//   模型没装（或跑不起来）时，跟模型有关的几项会标「跳过」，字面/边界项照测。

import { existsSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { 向量, 余弦, 检索融合, 检索, 模型在, 向量法, 语义模型目录, 该补向量 } from '../lib/memory.js'
import { 库路径, saveStore, blank } from '../lib/记忆后端.js'

let 过 = 0
let 跳 = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) { 过++; console.log('✓ ' + 名 + (详情 ? '  ' + 详情 : '')) } else { console.log('✗ ' + 名 + '  ' + 详情); process.exitCode = 1 } }
const 略 = (名, 为什么) => { 跳++; console.log('− ' + 名 + '（跳过：' + 为什么 + '）') }

// ① 模型文件检查（不加载）
{
  验('假目录不算就绪', 模型在(join(homedir(), '.dsh', '不存在-的-目录')) === false)
  if (existsSync(join(homedir(), '.dsh', 'emotion-memory', 'models', 'bge-small-zh'))) {
    验('真目录有模型', 模型在() === true, 语义模型目录)
  } else {
    略('真目录有模型', '本机未安装本地语义模型')
  }
}

// ② 余弦小账
{
  验('自己跟自己 = 1', Math.abs(余弦([1, 0, 0], [1, 0, 0]) - 1) < 1e-9)
  验('正交 = 0', 余弦([1, 0], [0, 1]) === 0)
  验('长度不同 = 0', 余弦([1, 0], [1, 0, 0]) === 0)
}

// ③ 向量
const 甲 = await 向量('岁岁说要给我买白米饭')
const 乙 = await 向量('今天天气不错，出门散步')
const 问 = await 向量('买饭')
if (!甲 || !乙 || !问) 略('向量 & 语义检索', '本地模型没跑起来（依赖或模型文件缺）')
else {
  验('向量是 512 维', 甲.length === 512, 'dim=' + 甲.length)
  验('向量已归一（自己跟自己≈1）', Math.abs(余弦(甲, 甲) - 1) < 1e-6)
  验('换说法比不相干更像', 余弦(问, 甲) > 余弦(问, 乙) + 0.05, '买饭↔白米饭 ' + 余弦(问, 甲).toFixed(3) + ' vs 买饭↔天气 ' + 余弦(问, 乙).toFixed(3))

  // 补向量的「该不该算」判据：戳对得上就跳过，没戳或戳不同就重算
  验('没有向量 → 该补', 该补向量({ text: 'x' }) === true)
  验('戳对得上 → 不补', 该补向量({ vec: [1, 2], vec法: 向量法 }) === false)
  验('戳不同 → 重补', 该补向量({ vec: [1, 2], vec法: 'old-pooling' }) === true)

  // 造一个临时库：两条记忆，只有语义能对上（库里会并进全局层，所以断言用「在不在」而不是「第一条是谁」）
  const k = 'session-semtest-' + Date.now()
  const 文件 = 库路径(k)
  const 库 = blank()
  库.memories = [
    { id: 'A', text: '岁岁说要给我买白米饭', at: new Date().toISOString(), importance: 0.6, vec: 甲.map((x) => Math.round(x * 1000) / 1000), vec法: 向量法 },
    { id: 'B', text: '今天天气不错，出门散步', at: new Date().toISOString(), importance: 0.6, vec: 乙.map((x) => Math.round(x * 1000) / 1000), vec法: 向量法 },
  ]
  saveStore(k, 库)
  try {
    验('字面这条路找不到「买饭」', 检索(k, { 词: '买饭', P: 0, A: 0, 上限: 5, 门槛: 1 }).filter((x) => x.条.id === 'A').length === 0)
    const r = 检索融合(k, { 词: '买饭', P: 0, A: 0, 上限: 5, 门槛: 1, 语义门槛: 0.55 }, 问)
    验('语义把「白米饭」那条带出来了', r.some((x) => x.条.id === 'A'), '命中 ' + r.length + ' 条')
    验('不相干的那条没被带出来', !r.some((x) => x.条.id === 'B'))
    // 只放宽门槛那一项：语义独有候选才会出现（不然这里永远空）
    const 严 = 检索融合(k, { 词: '买饭', P: 0, A: 0, 上限: 5, 门槛: 1, 语义门槛: 0.99 }, 问)
    验('门槛调高就一条都带不出', !严.some((x) => x.条.id === 'A' || x.条.id === 'B'))
  } finally {
    for (const f of [文件, 文件 + '.bak', 文件 + '.bak-affect']) { try { if (existsSync(f)) unlinkSync(f) } catch { /* ignore */ } }
  }
}

console.log('\n全过 ' + 过 + ' 项' + (跳 ? '，跳过 ' + 跳 + ' 项' : ''))
