// 测试：工作区的老名字回退不许认成别人的库（2026-12-14，外部复核第二轮）
//   node 测试-工作区避让.mjs
//   覆盖：折过的老名字正好是另一个工作区的名字时，不认它；自己的老名字照认；
//         新名字存在时一律用新的。
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs'
import { join, basename } from 'node:path'
import { tmpdir } from 'node:os'

const 临时 = mkdtempSync(join(tmpdir(), 'ws-avoid-'))
process.env.DSH_HOME = 临时
const 库 = join(临时, 'fish-memory')
const 表目 = join(临时, 'storages')
mkdirSync(库, { recursive: true })
mkdirSync(表目, { recursive: true })
// 两个只差「点 / 下划线」的工作区
const 工作区 = {
  a: { path: 'D:\\demo.v1', title: '点', sessionIds: ['s1'] },
  b: { path: 'D:\\demo_v1', title: '下划线', sessionIds: ['s2'] },
  c: { path: 'D:\\solo', title: '独一份', sessionIds: ['s3'] },
}
writeFileSync(join(表目, 'workspace.json'), JSON.stringify({ tables: { workspaces: 工作区 } }), 'utf8')

const 后端 = await import('../lib/记忆后端.js')
const { 选区域文件, 文件名安全 } = 后端.__测试
const 目录名 = 后端.工作区目录名

let 过 = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) { 过++; console.log('✓ ' + 名 + (详情 ? '  ' + 详情 : '')) } else { console.log('✗ ' + 名 + '  ' + 详情); process.exitCode = 1 } }
const 造 = (名) => writeFileSync(join(库, 名), JSON.stringify({ version: 2, policy: {}, memories: [], traces: [], deleted: [] }), 'utf8')
const 名 = (p) => (p ? basename(p) : '')

const 甲名 = 目录名(工作区.a.path)   // --D-demo.v1--
const 乙名 = 目录名(工作区.b.path)   // --D-demo_v1--
const 丙名 = 目录名(工作区.c.path)   // --D-solo--

// ① 库里只有「折过的老名字」：它其实是 demo_v1 的（乙的原名）
{
  const 折 = 'ws_' + 甲名.replace(/[^a-zA-Z0-9_-]/g, '_') + '.json' // = ws_--D-demo_v1--.json
  造(折)
  验('折名确实撞上另一个工作区', 折 === 'ws_' + 乙名 + '.json', 折)
  const 甲选 = 选区域文件(甲名)
  验('demo.v1 不来认那个文件', 名(甲选) !== 折, 名(甲选))
  验('它改用自己的新名字', 名(甲选) === 文件名安全('ws_' + 甲名) + '.json', 名(甲选))
  const 乙选 = 选区域文件(乙名)
  验('demo_v1 认它（那本来就是它的）', 名(乙选) === 折, 名(乙选))
}

// ② 自己的老名字（折过、又没跟别人撞）照认
{
  const 折 = 'ws_' + 丙名.replace(/[^a-zA-Z0-9_-]/g, '_') + '.json'
  造(折)
  验('独一份工作区的老名字照认', 名(选区域文件(丙名)) === 折, 名(选区域文件(丙名)))
}

// ③ 新名字存在时一律用新的
{
  const 新 = 文件名安全('ws_' + 丙名) + '.json'
  造(新)
  验('新名字优先', 名(选区域文件(丙名)) === 新, 名(选区域文件(丙名)))
}

try { rmSync(临时, { recursive: true, force: true }) } catch { /* ignore */ }
console.log('\n全过 ' + 过 + ' 项')
