// 测试：旧全局文件（长期.json）迁移不许拿读失败当空表（2026-12-13，外部复核第二轮）
//   node 测试-旧全局迁移.mjs
//   覆盖：两份都能读 → 合并；任一份读不了 / JSON 坏了 → 一份都不动（不并、不改名、不覆盖）。
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const 临时 = fs.mkdtempSync(path.join(os.tmpdir(), 'legacy-move-'))
process.env.DSH_HOME = 临时
const 目录 = path.join(临时, 'fish-memory')
fs.mkdirSync(目录, { recursive: true })
const 新 = path.join(目录, '全局.json')
const 老 = path.join(目录, '长期.json')

const 条 = (id, text) => ({ id, text, at: '2026-11-11T08:00:00.000Z', createdAt: '2026-11-11T08:00:00.000Z', importance: 0.5 })
const 库 = (memories) => ({ version: 2, policy: {}, traces: [], deleted: [], memories })
const 写 = (p, j) => fs.writeFileSync(p, typeof j === 'string' ? j : JSON.stringify(j, null, 2), 'utf8')
const 字节 = (p) => fs.readFileSync(p, 'utf8')

const { loadStore } = await import('../lib/记忆后端.js')

let 过 = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) { 过++; console.log('✓ ' + 名 + (详情 ? '  ' + 详情 : '')) } else { console.log('✗ ' + 名 + '  ' + 详情); process.exitCode = 1 } }
const 清 = () => { for (const f of fs.readdirSync(目录)) fs.rmSync(path.join(目录, f), { recursive: true, force: true }) }

// ① 两份都能读：并进来，旧文件改名，备份也在
{
  清()
  写(新, 库([条('g1', '新的全局那条')]))
  写(老, 库([条('lg1', '旧全局甲'), 条('lg2', '旧全局乙')]))
  const s = loadStore('session-x')
  验('合并后三条都在', s.memories.length === 3 && ['g1', 'lg1', 'lg2'].every((i) => s.memories.some((m) => m.id === i)), s.memories.map((m) => m.id).join(','))
  验('旧文件改名走了', !fs.existsSync(老))
  验('改名后的备份在', fs.readdirSync(目录).some((f) => f.startsWith('长期.json.bak-已并入')))
  验('并之前留了全局的备份', fs.readdirSync(目录).some((f) => f.startsWith('全局.json.bak-并旧全局前')))
}

// ② 全局.json 是坏 JSON：一份都不动
{
  清()
  写(新, '{ 这不是 JSON')
  写(老, 库([条('lg1', '旧全局甲')]))
  const 新前 = 字节(新), 老前 = 字节(老)
  let 崩 = false
  try { loadStore('session-x') } catch { 崩 = true }
  验('坏 JSON 时 loadStore 不崩', !崩)
  验('全局.json 一个字节没动', 字节(新) === 新前)
  验('长期.json 没被改名', fs.existsSync(老) && 字节(老) === 老前)
  验('没有悄悄写备份', !fs.readdirSync(目录).some((f) => f.startsWith('全局.json.bak')))
}

// ③ 全局.json 读不了（路径占成目录）
{
  清()
  fs.mkdirSync(新)
  写(老, 库([条('lg1', '旧全局甲')]))
  const 老前 = 字节(老)
  let 崩 = false
  try { loadStore('session-x') } catch { 崩 = true }
  验('读不了时 loadStore 不崩', !崩)
  验('长期.json 没被动', fs.existsSync(老) && 字节(老) === 老前)
  验('全局.json 还是那个目录', fs.statSync(新).isDirectory())
}

// ④ 长期.json 坏了：不并、不改名
{
  清()
  写(新, 库([条('g1', '新的那条')]))
  写(老, '{ 坏的')
  const 新前 = 字节(新), 老前 = 字节(老)
  loadStore('session-x')
  验('旧文件坏了 → 全局不动', 字节(新) === 新前)
  验('旧文件坏了 → 它自己也不动', fs.existsSync(老) && 字节(老) === 老前)
}

// ⑤ 旧文件是空的（没记忆）：改名走，全局不动
{
  清()
  写(新, 库([条('g1', '新的那条')]))
  写(老, 库([]))
  const 新前 = 字节(新)
  loadStore('session-x')
  验('空的旧文件 → 全局不动', 字节(新) === 新前)
  验('空的旧文件 → 改名走', !fs.existsSync(老))
}

try { fs.rmSync(临时, { recursive: true, force: true }) } catch { /* ignore */ }
console.log('\n全过 ' + 过 + ' 项')
