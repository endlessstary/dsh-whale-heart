// 测试：换层（移层）的失败处理（2026-12-13 外部复核）
//   node 测试-移层.mjs
//   覆盖：正常移动；源层写不进去 → 目标层那份要撤回来（不留两份）；目标层文件坏了 → 直接停、不覆盖；
//         两端都有（上次挪一半）→ 只删源层那份。
//   用 Windows 只读文件模拟「被占着」；不是 Windows 就跳过那几项。

import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, chmodSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const 临时 = mkdtempSync(join(tmpdir(), 'dsh-move-'))
process.env.DSH_HOME = 临时
mkdirSync(join(临时, 'fish-memory'), { recursive: true })
const sid = 'session-movetest'
const 会话 = join(临时, 'fish-memory', sid + '.json')
const 全局 = join(临时, 'fish-memory', '全局.json')
const 条 = (id, text) => ({ id, text, at: '2026-12-05T00:00:00.000Z', createdAt: '2026-12-05T00:00:00.000Z', importance: 0.5, category: 'event' })
const 库 = (memories) => ({ version: 2, purgeEpoch: '', policy: {}, traces: [], deleted: [], memories })
const 写 = (p, j) => writeFileSync(p, JSON.stringify(j, null, 2), 'utf8')
const 读 = (p) => JSON.parse(readFileSync(p, 'utf8'))
const 有 = (p, id) => (读(p).memories || []).some((m) => String(m.id) === id)

const m = await import('../lib/记忆后端.js')
const 移层 = m.__测试.移层

let 过 = 0
let 跳 = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) { 过++; console.log('✓ ' + 名 + (详情 ? '  ' + 详情 : '')) } else { console.log('✗ ' + 名 + '  ' + 详情); process.exitCode = 1 } }
const 略 = (名, 为什么) => { 跳++; console.log('− ' + 名 + '（跳过：' + 为什么 + '）') }

// ① 正常：全局 → 会话
{
  写(全局, 库([条('mm1', '全局里的一条')]))
  写(会话, 库([]))
  const 结果 = 移层(sid, 'mm1', '会话')
  验('正常移层成功', 结果 && 结果.ok, JSON.stringify(结果))
  验('全局层里没了', !有(全局, 'mm1'))
  验('会话层里有了', 有(会话, 'mm1'))
}

// ② 源层被占：目标层那份要撤回来
if (process.platform === 'win32') {
  写(全局, 库([条('mm2', '源层被占时的一条')]))
  写(会话, 库([]))
  chmodSync(全局, 0o444)
  let 结果 = null
  try { 结果 = 移层(sid, 'mm2', '会话') } catch (error) { 结果 = { ok: false, error: String(error.message) } }
  chmodSync(全局, 0o666)
  验('源层写不进去时报失败', 结果 && 结果.ok === false, JSON.stringify(结果).slice(0, 110))
  验('目标层那份撤回来了（没留两份）', !有(会话, 'mm2'))
  验('源层原记录还在', 有(全局, 'mm2'))
} else {
  略('源层被占', '不是 Windows')
}

// ③ 目标层文件坏了：直接停，不许覆盖
{
  writeFileSync(全局, '{ 这不是 JSON', 'utf8')   // 故意写坏（别再 JSON.stringify，那会写成一个合法字符串）
  写(会话, 库([条('mm3', '要从会话挪到全局的一条')]))
  const 结果 = 移层(sid, 'mm3', '全局')
  验('目标层坏了要报错', 结果 && 结果.ok === false, JSON.stringify(结果).slice(0, 110))
  验('坏掉的目标文件没被覆盖', readFileSync(全局, 'utf8') === '{ 这不是 JSON')
  验('源层那条还留着', 有(会话, 'mm3'))
}

// ④ 两端都有（上次挪一半）：只删源层那份，不报「已经在这一层了」就完事
{
  写(全局, 库([条('mm4', '两端都有的那条')]))
  写(会话, 库([条('mm4', '两端都有的那条')]))
  const 结果 = 移层(sid, 'mm4', '会话')
  验('两端都有时也能收干净', 结果 && 结果.ok, JSON.stringify(结果))
  验('源层（全局）那份删掉了', !有(全局, 'mm4'))
  验('目标层（会话）留着一份', 有(会话, 'mm4'))
}

// ⑤ 目标层是 `[]`（合法 JSON、但不是库）：报错，源层那条还在，目标文件不被改写
{
  writeFileSync(全局, '[]', 'utf8')
  写(会话, 库([条('mm5', '要从会话挪到全局的一条')]))
  const 结果 = 移层(sid, 'mm5', '全局')
  验('目标层是 [] 时要报错', 结果 && 结果.ok === false, JSON.stringify(结果).slice(0, 110))
  验('源层那条还留着', 有(会话, 'mm5'))
  验('目标文件没被改写', readFileSync(全局, 'utf8') === '[]')
}

// ⑥ 目标层已有同 ID、内容不一样（改过的版本）：报冲突，两边都原样
{
  写(全局, 库([条('mm6', '全局里改过的版本')]))
  写(会话, 库([条('mm6', '会话里原来的版本')]))
  const 结果 = 移层(sid, 'mm6', '全局')
  验('同 ID 内容不一样时报冲突', 结果 && 结果.ok === false && 结果.码 === 409, JSON.stringify(结果).slice(0, 110))
  验('全局那份原样没动', 读(全局).memories.find((m) => m.id === 'mm6').text === '全局里改过的版本')
  验('会话那份原样没动', 读(会话).memories.find((m) => m.id === 'mm6').text === '会话里原来的版本')
}

try { rmSync(临时, { recursive: true, force: true }) } catch { /* ignore */ }
console.log('\n' + 过 + ' 项通过' + (跳 ? '，' + 跳 + ' 项跳过' : ''))
