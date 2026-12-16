// 测试：关系账按会话分本（2026-12-06）
//   node 测试-关系分本.mjs
//   覆盖：书文件命名、默认会话从旧顶层迁移、其他会话不继承、写回保留另一部分、名字并集。

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const 假家 = fs.mkdtempSync(path.join(os.tmpdir(), 'whale-rel-'))
process.env.USERPROFILE = 假家
process.env.HOME = 假家

const { 书文件, 读关系书, 写关系书, 全部关系名 } = await import('../lib/关系存储.js')

let 过 = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) { 过++; console.log('✓ ' + 名 + (详情 ? '  ' + 详情 : '')) } else { console.log('✗ ' + 名 + '  ' + 详情); process.exitCode = 1 } }
const 目录 = path.join(假家, '.dsh', 'emotion-memory', '关系')

// ① 文件命名
{
  验('默认会话 → 默认.json', 书文件('abc', 'abc').endsWith(path.join('关系', '默认.json')), 书文件('abc', 'abc'))
  验('带 session- 前缀也认', 书文件('session-abc', 'session-abc').endsWith('默认.json'))
  验('其他会话 → 会话-x.json', 书文件('xyz', 'abc').endsWith(path.join('关系', '会话-xyz.json')))
  验('没给会话 → 默认.json', 书文件('', 'abc').endsWith('默认.json'))
}

// ② 默认会话第一次读：从旧顶层迁一份
{
  const 旧关系 = { 岁岁: { 亲: 0.82, 敌: 0, 信: 0.79, 次: 12 } }
  const 旧未了 = [{ 事: '给他画一张画', 欠方: '我', 状态: '待' }]
  const 读 = 读关系书('abc', { 默认: 'abc', 旧关系, 旧未了 })
  验('默认会话迁移了关系', 读.关系 && 读.关系.岁岁 && 读.关系.岁岁.亲 === 0.82, JSON.stringify(读.关系))
  验('默认会话迁移了未了', Array.isArray(读.未了) && 读.未了.length === 1)
  验('迁移标记为 true', 读.迁移 === true)
  验('书文件真的写出来了', fs.existsSync(path.join(目录, '默认.json')))
  const 再读 = 读关系书('abc', { 默认: 'abc', 旧关系: { 别人: {} } })
  验('第二次读用文件、不再迁移', 再读.迁移 === false && 再读.关系.岁岁.亲 === 0.82)
}

// ③ 其他会话：不继承默认那本
{
  const 读 = 读关系书('xyz', { 默认: 'abc', 旧关系: { 岁岁: { 亲: 0.82 } } })
  验('其他会话从空开始', 读.关系 && Object.keys(读.关系).length === 0, JSON.stringify(读.关系))
  const 写 = 写关系书('xyz', { 关系: { 小黑: { 亲: 0.3 } } }, { 默认: 'abc' })
  验('写进去的只有自己的卡', Object.keys(写.关系).length === 1 && Boolean(写.关系.小黑))
  const 默认本 = 读关系书('abc', { 默认: 'abc' })
  验('默认那本没被污染', Object.keys(默认本.关系).length === 1 && Boolean(默认本.关系.岁岁))
}

// ④ 写回时保留另一部分
{
  写关系书('xyz', { 关系: { 小黑: { 亲: 0.4 } } }, { 默认: 'abc' })
  写关系书('xyz', { 未了: [{ 事: '答应他的糖', 状态: '待' }] }, { 默认: 'abc' })
  const 读 = 读关系书('xyz', { 默认: 'abc' })
  验('写未了不冲掉关系', 读.关系.小黑.亲 === 0.4 && 读.未了.length === 1, JSON.stringify({ 关系: 读.关系, 未了: 读.未了 }))
  写关系书('xyz', { 关系: { 小黑: { 亲: 0.5 } } }, { 默认: 'abc' })
  const 读2 = 读关系书('xyz', { 默认: 'abc' })
  验('写关系不冲掉未了', 读2.未了.length === 1 && 读2.关系.小黑.亲 === 0.5)
}

// ⑤ 名字并集（给词典用）
{
  写关系书('abc', { 关系: { 岁岁: { 亲: 0.82, 昵称: '岁之' } } }, { 默认: 'abc' })
  const 名 = 全部关系名()
  验('并集里有两条鱼的人', 名.includes('岁岁') && 名.includes('小黑'), JSON.stringify(名))
  验('昵称也收进来', 名.includes('岁之'), JSON.stringify(名))
  验('不重复', new Set(名).size === 名.length)
}

try { fs.rmSync(假家, { recursive: true, force: true }) } catch { /* ignore */ }
console.log('\n全过 ' + 过 + ' 项')
