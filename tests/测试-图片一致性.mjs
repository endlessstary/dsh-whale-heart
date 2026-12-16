// 测试：图片库的文件与索引一致性（2026-12-15，GPT 复核 #02）
//   node 测试-图片一致性.mjs
import { mkdtempSync, writeFileSync, readFileSync, existsSync, readdirSync, rmSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { 存图, 删图, 读索引, 读索引结果 } from '../lib/图片.js'

let 过 = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) { 过++; console.log('✓ ' + 名) } else { console.log('✗ ' + 名 + '  ' + 详情); process.exitCode = 1 } }

const 数据 = mkdtempSync(join(tmpdir(), 'whale-img-cons-'))
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')
const 源 = join(数据, 'a.png')
writeFileSync(源, PNG)
const 图目 = join(数据, '图片')
const 索引路 = join(图目, '索引.json')
const 无临时 = () => readdirSync(图目).filter((f) => /\.tmp/.test(f)).length === 0

try {
  // ① 正常收图（原子写，无临时文件残留）
  const r1 = 存图(数据, 源, { 说明: '第一张' })
  验('正常收图', r1.ok === true, JSON.stringify(r1))
  验('索引和文件都在', existsSync(索引路) && existsSync(join(图目, r1.id + '.png')))
  验('写索引没留临时文件', 无临时())

  // ② 索引坏了：收图不能把索引当空表盖掉
  const 坏 = '{坏掉的'
  writeFileSync(索引路, 坏)
  const 前 = readdirSync(图目).filter((f) => f.endsWith('.png')).length
  const r2 = 存图(数据, 源, { 说明: '第二张' })
  验('索引坏了 → 收图报错', r2.ok === false && /读不了/.test(r2.error || ''), r2.error)
  验('坏索引原样留着（没被空表盖掉）', readFileSync(索引路, 'utf8') === 坏)
  验('索引坏的收图没多拷贝文件', readdirSync(图目).filter((f) => f.endsWith('.png')).length === 前)
  验('读索引结果带错', Boolean(读索引结果(数据).错))

  // ③ 索引坏了：删图也不能猜
  const 原图 = join(图目, r1.id + '.png')
  const r3 = 删图(数据, r1.id)
  验('索引坏了 → 删图报错', r3.ok === false && /读不了/.test(r3.error || ''), r3.error)
  验('图文件没动', existsSync(原图))

  // ④ 恢复索引，收第二张；把图文件换成同名目录（模拟删不掉）
  writeFileSync(索引路, JSON.stringify({ 版本: 1, 图: { [r1.id]: { 文件: r1.id + '.png', 保存于: new Date().toISOString() } } }))
  const r4 = 存图(数据, 源, { 说明: '第二张' })
  验('索引恢复后能收图', r4.ok === true, JSON.stringify(r4))
  const 二路 = join(图目, r4.id + '.png')
  rmSync(二路, { force: true })
  mkdirSync(二路)
  const r5 = 删图(数据, r4.id)
  验('图删不掉 → 报错', r5.ok === false && /删不掉/.test(r5.error || ''), r5.error)
  验('删不掉时索引恢复原样（还列着这张）', Boolean(读索引(数据).图[r4.id]))
  验('删不掉时文件（目录）还在', existsSync(二路))
  验('没有临时文件残留', 无临时())
  rmSync(二路, { recursive: true, force: true })
  const r6 = 删图(数据, r4.id)
  验('清掉障碍后能删成功', r6.ok === true && !existsSync(二路) && !读索引(数据).图[r4.id], JSON.stringify(r6))
} finally {
  try { rmSync(数据, { recursive: true, force: true }) } catch { /* ignore */ }
}
console.log(`结果: ${过} 通过`)
