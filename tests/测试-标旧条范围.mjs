// 测试：标旧条只收「这一条事实键」那一组（2026-12-13，外部复核第二轮）
//   node 测试-标旧条范围.mjs
//   覆盖：给「测量平台.采样频率」记新值时，只把它自己的旧条标成已被取代；
//         「灯塔.颜色」那组的旧记录不许被牵连。
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const 临时 = mkdtempSync(join(tmpdir(), 'dsh-supersede-'))
process.env.DSH_HOME = 临时
mkdirSync(join(临时, 'fish-memory'), { recursive: true })
const sid = 'session-sup'
const 文件 = join(临时, 'fish-memory', sid + '.json')
const 条 = (id, text, 键, at) => ({ id, text, 事实键: 键, at, createdAt: at, importance: 0.5, category: 'event' })
const 库 = (memories) => ({ version: 2, purgeEpoch: '', policy: {}, traces: [], deleted: [], memories })

writeFileSync(文件, JSON.stringify(库([
  条('s1', '测量平台的采样频率设为每秒十次', '测量平台.采样频率', '2026-11-01T00:00:00.000Z'),
  条('l1', '灯塔的颜色是深蓝', '灯塔.颜色', '2026-11-02T00:00:00.000Z'),
  条('s2', '测量平台的采样频率调到每分钟一次', '测量平台.采样频率', '2026-11-03T00:00:00.000Z'),
  条('l2', '灯塔的颜色改成浅白', '灯塔.颜色', '2026-11-04T00:00:00.000Z'),
]), null, 2), 'utf8')

const { 标旧条 } = await import('../lib/记忆后端.js')

let 过 = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) { 过++; console.log('✓ ' + 名 + (详情 ? '  ' + 详情 : '')) } else { console.log('✗ ' + 名 + '  ' + 详情); process.exitCode = 1 } }
const 读 = () => JSON.parse(readFileSync(文件, 'utf8'))

// 给「测量平台.采样频率」记一条新的（s2 是当前最新），只收这一组
const r = 标旧条(sid, 's2', [], '测量平台.采样频率')
const 后 = 读()
const 取 = (id) => (后.memories || []).find((m) => m.id === id) || {}
验('调用成功', r.作废的.length >= 1, JSON.stringify(r.作废的))
验('采样频率的旧条 s1 被标成已被取代', Boolean(取('s1').已被取代), JSON.stringify(取('s1').已被取代))
验('采样频率的最新 s2 没被标', !取('s2').已被取代)
验('灯塔的旧条 l1 没被牵连', !取('l1').已被取代, JSON.stringify(取('l1').已被取代))
验('灯塔的最新 l2 没被牵连', !取('l2').已被取代, JSON.stringify(取('l2').已被取代))

try { rmSync(临时, { recursive: true, force: true }) } catch { /* ignore */ }
console.log('\n全过 ' + 过 + ' 项')
