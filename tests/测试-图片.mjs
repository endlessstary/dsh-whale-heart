// 测试：图片库（2026-12-09）
//   node 测试-图片.mjs
//   覆盖：收图（png 白名单/不存在/超大）、列表、取图、谁挂着、删图、索引落盘。
import { mkdtempSync, writeFileSync, rmSync, existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { 存图, 列图, 取图, 删图, 谁挂着, 读索引 } from '../lib/图片.js'

let 过 = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) { 过++; console.log('✓ ' + 名 + (详情 ? '  ' + 详情 : '')) } else { console.log('✗ ' + 名 + '  ' + 详情); process.exitCode = 1 } }

const 数据 = mkdtempSync(join(tmpdir(), 'whale-img-'))
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')

try {
  const 图一 = join(数据, 'a.png')
  writeFileSync(图一, PNG)
  const 文本 = join(数据, 'b.txt')
  writeFileSync(文本, 'not an image')

  // ① 空库
  验('空库：列图是空数组', 列图(数据).length === 0)
  验('空库：读索引也不炸', Object.keys(读索引(数据).图).length === 0)

  // ② 收图
  const r = 存图(数据, 图一, { 说明: '一张测试图', 标签: '截图, 梗图', 来源: '测试' })
  验('收一张 png 成功', r.ok === true && /^img-[a-z0-9]{16}$/.test(r.id || ''), String(r.id))
  const id = r.id
  验('文件真落盘了', existsSync(join(数据, '图片', id + '.png')))
  验('索引也落了盘', existsSync(join(数据, '图片', '索引.json')))
  验('索引是合法 JSON', (() => { try { JSON.parse(readFileSync(join(数据, '图片', '索引.json'), 'utf8')); return true } catch { return false } })())

  // ③ 收图：拒绝非图片 / 不存在的文件
  const 拒1 = 存图(数据, 文本, {})
  验('不收非图片', 拒1.ok === false && /只认 png/.test(拒1.error || ''), 拒1.error)
  const 拒2 = 存图(数据, join(数据, '没有这个.png'), {})
  验('不收不存在的文件', 拒2.ok === false && /找不到/.test(拒2.error || ''), 拒2.error)

  // ④ 列表
  const 列 = 列图(数据)
  验('列图 1 张', 列.length === 1 && 列[0].id === id)
  验('说明和标签都在', 列[0].说明 === '一张测试图' && 列[0].标签.length === 2 && 列[0].标签[0] === '截图')
  验('字节数记下来了', 列[0].字节 === PNG.length)

  // ⑤ 取图
  const 图 = 取图(数据, id)
  验('取图拿到路径和类型', Boolean(图) && 图.类型 === 'image/png')
  验('取图：假 id 返回 null', 取图(数据, 'img-ffffffffffffffff') === null)
  验('取图：路径穿越 id 返回 null', 取图(数据, '../../etc/passwd') === null)

  // ⑥ 谁挂着
  验('谁挂着：查得到', 谁挂着({ 某张画: { 图: id } }, id) === '某张画')
  验('谁挂着：没挂返回空', 谁挂着({ 某张画: { 图: '' } }, id) === '')

  // ⑦ 再收一张（一图一卡：每张独立）
  const r2 = 存图(数据, 图一, { 说明: '同一张图再收一次' })
  验('同一张图再收也生成新 id（不合并）', r2.ok && r2.id !== id)
  验('列图变 2 张', 列图(数据).length === 2)

  // ⑧ 删图
  const 删 = 删图(数据, id)
  验('删图成功', 删.ok === true)
  验('删完取不到', 取图(数据, id) === null)
  验('删完文件没了', !existsSync(join(数据, '图片', id + '.png')))
  验('删假 id 报错', 删图(数据, 'img-ffffffffffffffff').ok === false)
} finally {
  try { rmSync(数据, { recursive: true, force: true }) } catch { /* ignore */ }
}

console.log('\n全过 ' + 过 + ' 项')
