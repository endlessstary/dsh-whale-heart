import './_isolated.mjs'
// 测试：检索词（related）参与匹配（2026-12-06，C）
//   node 测试-检索词.mjs
//   覆盖：默认不用检索词、开了才用、折 0.6、门槛仍按命中个数算（注入那边不会因此变松）。
//   库会被并进全局层，所以断言只看「目标在不在」、不看条数。

import { existsSync, unlinkSync } from 'node:fs'
import { 检索 } from '../lib/memory.js'
import { 库路径, saveStore, blank } from '../lib/记忆后端.js'

let 过 = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) { 过++; console.log('✓ ' + 名 + (详情 ? '  ' + 详情 : '')) } else { console.log('✗ ' + 名 + '  ' + 详情); process.exitCode = 1 } }
const 有 = (r, id) => r.some((x) => x.条 && x.条.id === id)

const k = 'session-reltest-' + Date.now()
const 文件 = 库路径(k)
const 库 = blank()
库.memories = [
  // 正文里没有「部署/发版」，只在检索词里有
  { id: 'A', text: '测试丁：今天买了两斤苹果', at: new Date().toISOString(), importance: 0.6, related: ['发版', '部署', '上线', 'npm'] },
  { id: 'B', text: '测试丁：院子里晒被子', at: new Date().toISOString(), importance: 0.6, related: ['天气', '太阳'] },
  // 检索词里塞一个泛词，验证门槛没被它带松
  { id: 'C', text: '测试丁：随手记一笔', at: new Date().toISOString(), importance: 0.6, related: ['主人', 'B站'] },
]
saveStore(k, 库)
try {
  const 查 = (词, 选项 = {}) => 检索(k, { 词, P: 0, A: 0, 上限: 10, 半衰天: 14, 门槛: 1, ...选项 })

  验('默认不读检索词', !有(查('部署'), 'A'))
  验('开了检索词就找得到', 有(查('部署', { 用检索词: true }), 'A'))
  验('正文照旧:苹果', 有(查('苹果'), 'A'))
  验('不相干那条没被带出来', !有(查('部署', { 用检索词: true }), 'B'))
  验('检索词折 0.6（分比分项相关低）', (() => {
    const x = 查('部署', { 用检索词: true }).find((y) => y.条.id === 'A')
    return x && x.分 > 0 && x.项 && x.项.相关 > 0 && x.项.相关 <= 0.4   // 一个字命中 → 相关 ≈ 0.2
  })())
  // 门槛 2（注入那边用的严档）：只命中一个检索词 → 仍不出
  验('门槛 2 时一个检索词不够', !有(查('部署', { 用检索词: true, 门槛: 2 }), 'A'))
  验('门槛 2 时两个检索词够了', 有(查('发版 部署', { 用检索词: true, 门槛: 2 }), 'A'))
  // 泛词不该单独把 C 带出来（门槛 2）
  验('泛词「主人」门槛 2 不出', !有(查('主人', { 用检索词: true, 门槛: 2 }), 'C'))
  验('泛词「主人 B站」两个都中才出', 有(查('主人 B站', { 用检索词: true, 门槛: 2 }), 'C'))
  验('检索词那条也能按正文找到', 有(查('被子'), 'B'))
} finally {
  for (const f of [文件, 文件 + '.bak', 文件 + '.bak-affect']) { try { if (existsSync(f)) unlinkSync(f) } catch { /* ignore */ } }
}

console.log('\n全过 ' + 过 + ' 项')
