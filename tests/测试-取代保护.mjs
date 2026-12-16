// 测试：remember 第二步「标旧条」的失败保护（2026-12-13 外部复核第二轮）
//   node 测试-取代保护.mjs
//   覆盖：新条落盘之后才标旧条；标失败时旧条保持原样（还能召回）；同一事实键收敛也在这一步。
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, chmodSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const 临时 = mkdtempSync(join(tmpdir(), 'dsh-supersede-'))
process.env.DSH_HOME = 临时
mkdirSync(join(临时, 'fish-memory'), { recursive: true })
const sid = 'session-supertest'
const 文件 = join(临时, 'fish-memory', sid + '.json')

const 条 = (id, text, extra = {}) => ({
  id, text, at: '2026-12-05T00:00:00.000Z', createdAt: '2026-12-05T00:00:00.000Z',
  importance: 0.5, category: 'event', hits: 0, ...extra,
})
const 库 = (memories) => ({ version: 2, purgeEpoch: '', policy: {}, traces: [], deleted: [], memories })
const 写 = (memories) => writeFileSync(文件, JSON.stringify(库(memories), null, 2), 'utf8')
const 读 = () => JSON.parse(readFileSync(文件, 'utf8'))
const 找 = (id) => (读().memories || []).find((m) => String(m.id) === id)

const m = await import('../lib/记忆后端.js')
const 标旧条 = m.标旧条

let 过 = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) { 过++; console.log('✓ ' + 名 + (详情 ? '  ' + 详情 : '')) } else { console.log('✗ ' + 名 + '  ' + 详情); process.exitCode = 1 } }

// ① 正常：新条已经在库里，标旧条成功
{
  写([条('old1', '旧的说法'), 条('new1', '新的说法')])
  const r = 标旧条(sid, 'new1', [{ id: 'old1', 为什么: '新记的这条说它取代了它' }])
  验('标旧条成功', r.作废的.includes('old1') && !r.错, JSON.stringify(r))
  验('旧条真的被标了「已被取代」', Boolean(找('old1') && 找('old1').已被取代), JSON.stringify(找('old1') && 找('old1').已被取代))
  验('新条没被动', Boolean(找('new1') && !找('new1').已被取代))
}

// ② 写盘失败：旧条必须保持原样（还能召回），并如实返回失败
if (process.platform === 'win32') {
  写([条('old2', '另一种旧说法'), 条('new2', '另一种新说法')])
  chmodSync(文件, 0o444)
  let r = null
  try { r = 标旧条(sid, 'new2', [{ id: 'old2', 为什么: '测试' }]) } catch (error) { r = { 错: String(error.message) } }
  chmodSync(文件, 0o666)
  验('写不进去时要报失败', Boolean(r && (r.错 || (r.层失败 && r.层失败.length))), JSON.stringify(r))
  验('旧条没被标成「已被取代」', Boolean(找('old2') && !找('old2').已被取代), JSON.stringify(找('old2') && 找('old2').已被取代))
  验('新条还在', Boolean(找('new2')))
} else {
  console.log('− 只读文件那项（跳过：不是 Windows）')
}

// ③ 同一事实键：交给这一步收敛，旧键条被标（时间要分得开——同一时刻它会「分不出谁新」就不收）
{
  写([条('k1', '拼团还没开', { 事实键: '拼团.状态', at: '2026-12-05T00:00:00.000Z' }),
    条('k2', '拼团开了', { 事实键: '拼团.状态', at: '2026-12-06T00:00:00.000Z' })])
  const r = 标旧条(sid, 'k2', [], '拼团.状态')
  验('按键收敛：旧的被标「已被取代」', r.作废的.includes('k1') && Boolean(找('k1').已被取代), JSON.stringify(r))
  验('按键收敛：新的留着', Boolean(找('k2') && !找('k2').已被取代))
}

// ④ 什么都没要标 → 不写盘、不报错
{
  const 前 = readFileSync(文件, 'utf8')
  const r = 标旧条(sid, 'k2', [], '')
  验('没东西可标时静默返回', r.作废的.length === 0 && !r.错 && readFileSync(文件, 'utf8') === 前, JSON.stringify(r))
}

try { rmSync(临时, { recursive: true, force: true }) } catch { /* ignore */ }
console.log('\n' + 过 + ' 项通过')
