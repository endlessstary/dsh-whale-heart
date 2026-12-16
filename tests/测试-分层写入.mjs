// 测试：分层写入失败要退回会话层、并报出来（2026-12-13 外部复核）
//   node 测试-分层写入.mjs
//   覆盖：全局层写不进去 → 这条退回会话层（不丢）+ saveStore 返回「层失败」；
//         改并写同样带层失败；正常写入时层失败是空的。
//   用 Windows 只读文件模拟「被别的程序占着」；不是 Windows 就跳过那几项。

import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, chmodSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const 临时 = mkdtempSync(join(tmpdir(), 'dsh-layer-'))
process.env.DSH_HOME = 临时
mkdirSync(join(临时, 'fish-memory'), { recursive: true })
const sid = 'session-layertestdemo'
const 全 = join(临时, 'fish-memory', '全局.json')
const 写 = (p, 内容) => writeFileSync(p, JSON.stringify(内容, null, 2), 'utf8')
写(join(临时, 'fish-memory', sid + '.json'), { version: 2, purgeEpoch: '', policy: {}, traces: [], deleted: [], memories: [] })
写(全, { version: 2, purgeEpoch: '', policy: {}, traces: [], deleted: [], memories: [{ id: 'mmg0', text: '全局层原有的一条', at: '2026-12-01T00:00:00.000Z', createdAt: '2026-12-01T00:00:00.000Z', importance: 1, category: 'stable_profile' }] })

const m = await import('../lib/记忆后端.js')
const { 层标 } = await import('../lib/层.mjs')

let 过 = 0
let 跳 = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) { 过++; console.log('✓ ' + 名 + (详情 ? '  ' + 详情 : '')) } else { console.log('✗ ' + 名 + '  ' + 详情); process.exitCode = 1 } }
const 略 = (名, 为什么) => { 跳++; console.log('− ' + 名 + '（跳过：' + 为什么 + '）') }

// ① 正常写：层失败为空
{
  const d = m.loadStore(sid)
  const 条 = { id: 'mmn1', text: '正常写进全局层', at: '2026-12-02T00:00:00.000Z', createdAt: '2026-12-02T00:00:00.000Z', importance: 1, category: 'stable_profile' }
  d.memories.push(条)
  d[层标].长.add(String(条.id))
  const r = m.saveStore(sid, d)
  验('正常写不报层失败', Array.isArray(r && r.层失败) && r.层失败.length === 0, JSON.stringify(r && r.层失败))
  验('正常写真的进全局了', JSON.parse(readFileSync(全, 'utf8')).memories.some((x) => x.id === 'mmn1'))
}

// ② 全局层被占着：这条退回会话层，不丢，并且报层失败
if (process.platform === 'win32') {
  chmodSync(全, 0o444)
  let r = null
  try {
    const d = m.loadStore(sid)
    const 条 = { id: 'mmn2', text: '全局层写不进去的一条', at: '2026-12-03T00:00:00.000Z', createdAt: '2026-12-03T00:00:00.000Z', importance: 1, category: 'stable_profile' }
    d.memories.push(条)
    d[层标].长.add(String(条.id))
    r = m.saveStore(sid, d)
  } catch (error) { r = { 抛错: String(error.message) } }
  验('写不进去时报层失败', Array.isArray(r && r.层失败) && r.层失败.includes('全局'), JSON.stringify(r))
  验('这条退回了会话层（没丢）', m.loadStore(sid).memories.some((x) => String(x.id) === 'mmn2'))
  // 2026-12-13（外部复核）：退回的**只能是自己这条**，不能把全局层原有的那条也复制过来
  {
    const 基 = JSON.parse(readFileSync(join(临时, 'fish-memory', sid + '.json'), 'utf8'))
    const ids = (基.memories || []).map((x) => String(x.id))
    验('没把无关的全局记忆复制进会话层', !ids.includes('mmg0') && !ids.includes('mmn1') && ids.includes('mmn2'), JSON.stringify(ids))
  }

  // ③ 改并写也带层失败
  const 改 = m.改并写(sid, (data) => {
    const x = (data.memories || []).find((y) => String(y.id) === 'mmg0')
    if (x) x.importance = 0.9
    return { 改了: x ? 1 : 0, 跳过: [] }
  })
  验('改并写把层失败带出来', 改.ok && Array.isArray(改.层失败) && 改.层失败.length > 0, JSON.stringify(改.层失败))
  chmodSync(全, 0o666)
} else {
  略('只读文件挡写入', '不是 Windows，chmod 挡不住 rename')
}

// ④ 会话库被占：写入一条记忆要带「写库错」（不是层失败）
if (process.platform === 'win32') {
  const 库 = join(临时, 'fish-memory', sid + '.json')
  chmodSync(库, 0o444)
  let 条 = null
  try { 条 = m.写入一条记忆('layertestdemo', { text: '会话库被占时写的一条', importance: 0.5 }) } catch (error) { 条 = { 抛错: String(error.message) } }
  chmodSync(库, 0o666)
  验('会话库写不进去时带「写库错」', 条 && typeof 条.写库错 === 'string' && 条.写库错.length > 0, JSON.stringify(条).slice(0, 80))
  验('这条确实没落盘', !(条 && m.loadStore(sid).memories.some((x) => String(x.id) === String(条.id))))
}

// ⑤ 全局文件「存在但读不出来」：别把它当空层、把旧记忆全复制进会话层
{
  writeFileSync(全, '{ 这不是 JSON')
  const d = m.loadStore(sid)
  const 条 = { id: 'mmn3', text: '全局坏掉时写的一条', at: '2026-12-04T00:00:00.000Z', createdAt: '2026-12-04T00:00:00.000Z', importance: 1, category: 'stable_profile' }
  d.memories.push(条)
  d[层标].长.add(String(条.id))
  const r = m.saveStore(sid, d)
  验('坏文件只报层失败', Array.isArray(r.层失败) && r.层失败.includes('全局'), JSON.stringify(r && r.层失败))
  const 基 = JSON.parse(readFileSync(join(临时, 'fish-memory', sid + '.json'), 'utf8'))
  const ids = (基.memories || []).map((x) => String(x.id))
  验('没把读不出来的整层旧条复制过来', !ids.includes('mmg0') && !ids.includes('mmn1'), JSON.stringify(ids))
}

try { rmSync(临时, { recursive: true, force: true }) } catch { /* ignore */ }
console.log('\n' + 过 + ' 项通过' + (跳 ? '，' + 跳 + ' 项跳过' : ''))
