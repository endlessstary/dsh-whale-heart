// 测试：她自己改事实键 / 撤销取代（2026-12-12）
//   node 测试-改键.mjs
//   覆盖：设键（前缀）、清键、万能键拒绝、编号撞多条、合并=true 收敛、不合并的对照、撤销取代。
//   全程在临时 DSH_HOME 里跑，不碰真数据。

import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, chmodSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const 临时 = mkdtempSync(join(tmpdir(), 'dsh-key-'))
process.env.DSH_HOME = 临时
mkdirSync(join(临时, 'fish-memory'), { recursive: true })

const sid = 'session-keytestdemo'
const 盘 = join(临时, 'fish-memory', sid + '.json')
const 造 = (memories) => writeFileSync(盘, JSON.stringify({ version: 2, purgeEpoch: '', policy: {}, memories, traces: [], deleted: [] }, null, 2))
const 读盘 = () => JSON.parse(readFileSync(盘, 'utf8'))
const 取 = (id) => 读盘().memories.find((m) => String(m.id) === id)

const m = await import('../lib/记忆后端.js')

let 过 = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) { 过++; console.log('✓ ' + 名 + (详情 ? '  ' + 详情 : '')) } else { console.log('✗ ' + 名 + '  ' + 详情); process.exitCode = 1 } }

const 条 = (id, text, at, 其余 = {}) => ({ id, text, at, createdAt: at, importance: 0.5, category: 'event', ...其余 })

// ① 设键（精确编号）
{
  造([条('mm0001', '岁岁身高一米七', '2026-12-01T00:00:00.000Z'), 条('mm0002', '别的事', '2026-12-01T00:00:00.000Z')])
  const r = m.改事实键(sid, 'mm0001', '岁岁.身高')
  验('设键成功', r.ok, r.错 || '')
  验('键写进去了', 取('mm0001').事实键 === '岁岁.身高')
  验('键来源标成「她改的」', 取('mm0001').键来源 === '她改的')
  验('正文不动', 取('mm0001').text === '岁岁身高一米七')
  验('别的条没被碰', !取('mm0002').事实键)
}

// ② 前缀
{
  const r = m.改事实键(sid, 'mm0002', '约定.别的')
  验('前缀能对上唯一一条', r.ok, r.错 || '')
}

// ③ 前缀撞多条
{
  造([条('mmabc1', '甲', '2026-12-01T00:00:00.000Z'), 条('mmabc2', '乙', '2026-12-01T00:00:00.000Z')])
  const r = m.改事实键(sid, 'mmabc', '岁岁.身高')
  验('前缀撞多条要报错', r.ok === false && /对上 2 条/.test(r.错), r.错 || '')
}

// ④ 万能键
{
  造([条('mm9', '今天吃了饭', '2026-12-01T00:00:00.000Z')])
  const r = m.改事实键(sid, 'mm9', '岁岁.内容')
  验('万能键被拒', r.ok === false && /太笼统/.test(r.错), r.错 || '')
  验('拒绝时不写盘', !取('mm9').事实键)
}

// ⑤ 清键
{
  造([条('mm8', '一条有键的', '2026-12-01T00:00:00.000Z', { 事实键: '岁岁.身高', 键来源: '清洗补键', 洗键过: '2026-12-12T00:00:00.000Z' })])
  const r = m.改事实键(sid, 'mm8', '')
  验('清键成功', r.ok, r.错 || '')
  验('键清掉了', !('事实键' in 取('mm8')) && !('键来源' in 取('mm8')))
  验('「洗键过」留着（别让下一轮重问）', Boolean(取('mm8').洗键过))
}

// ⑥ 合并=true：同一个键留最新
{
  造([
    条('mmold', '岁岁身高一米六八', '2026-12-01T00:00:00.000Z', { 事实键: '岁岁.身高' }),
    条('mmnew', '岁岁身高一米七', '2026-12-10T00:00:00.000Z', { 事实键: '岁岁.身高' }),
  ])
  const r = m.改事实键(sid, 'mmnew', '岁岁.身高', { 合并: true })
  验('合并成功', r.ok, r.错 || '')
  验('旧的被标「已被取代」', Boolean(取('mmold').已被取代), JSON.stringify(取('mmold').已被取代 || {}))
  验('最新那条没被标', !取('mmnew').已被取代)
  验('返回里报了作废', (r.作废 || []).includes('mmold'), JSON.stringify(r.作废))
}

// ⑦ 对照：不合并时两条都活着
{
  造([
    条('mmold2', '岁岁身高一米六八', '2026-12-01T00:00:00.000Z', { 事实键: '岁岁.身高' }),
    条('mmnew2', '岁岁身高一米七', '2026-12-10T00:00:00.000Z', { 事实键: '岁岁.身高' }),
  ])
  const r = m.改事实键(sid, 'mmnew2', '岁岁.身高')
  验('不合并时不标作废', r.ok && !取('mmold2').已被取代 && !取('mmnew2').已被取代)
}

// ⑧ 撤销取代
{
  造([条('mm5', '旧说法', '2026-12-01T00:00:00.000Z', { 已被取代: { 被谁: 'mm6', 为什么: '同一个「岁岁.身高」只留最新那条', 作废于: '2026-12-12T00:00:00.000Z' } })])
  const r = m.撤销取代一条(sid, 'mm5')
  验('撤销取代成功', r.ok, r.错 || '')
  验('「已被取代」摘掉了', !('已被取代' in 取('mm5')))
  验('返回里带了原来的理由', /只留最新/.test(r.原来 || ''), r.原来 || '')
  const r2 = m.撤销取代一条(sid, 'mm5')
  验('再撤一次报「本来就没被取代」', r2.ok === false && /本来就没被取代/.test(r2.错), r2.错 || '')
}

// ⑨ 会话名只给前几位（夜里核家库时只记得 0222dcd0 那几位）
{
  const 真 = join(临时, 'fish-memory', 'session-prefixdemo-aaaa-bbbb.json')
  writeFileSync(真, JSON.stringify({ version: 2, purgeEpoch: '', policy: {}, memories: [条('mmp1', '前缀会话里的条', '2026-12-01T00:00:00.000Z')], traces: [], deleted: [] }, null, 2))
  const r = m.改事实键('session-prefixdemo', 'mmp1', '约定.前缀')
  const 回 = JSON.parse(readFileSync(真, 'utf8'))
  验('会话名认前缀', r.ok && 回.memories[0].事实键 === '约定.前缀', r.错 || '')
}

// ⑩ 合并只收**指定的那个键**，别组不动（GPT 第二轮复核）
{
  造([
    条('mmc1', '物件颜色旧说法', '2026-12-01T00:00:00.000Z', { 事实键: '物件.颜色' }),
    条('mmc2', '物件颜色新说法', '2026-12-10T00:00:00.000Z', { 事实键: '物件.颜色' }),
    条('mmh1', '人物爱好旧说法', '2026-12-01T00:00:00.000Z', { 事实键: '人物.爱好' }),
    条('mmh2', '人物爱好新说法', '2026-12-10T00:00:00.000Z', { 事实键: '人物.爱好' }),
  ])
  const r = m.改事实键(sid, 'mmc2', '物件.颜色', { 合并: true })
  验('只收指定键时，本组旧的被标', r.ok && Boolean(取('mmc1').已被取代), r.错 || '')
  验('别组（人物.爱好）一个都不动', !取('mmh1').已被取代 && !取('mmh2').已被取代)
}

// ⑪ 清掉标签 = 已处理：下次洗键不该再补回来（GPT 第二轮复核）
{
  造([条('mmq', '手动清过的那条', '2026-12-01T00:00:00.000Z', { 事实键: '岁岁.身高', 键来源: '清洗补键' })])
  const r = m.改事实键(sid, 'mmq', '')
  验('清掉时补上「洗键过」', r.ok && Boolean(取('mmq').洗键过), r.错 || '')
  验('清掉时记下「她清的」（回退洗键别误清）', 取('mmq').洗过程 === '她清的', String(取('mmq').洗过程))
  验('键真的没了', !取('mmq').事实键)
}

// ⑫ 写不进去要报失败，不能假装成功（GPT 第二轮复核：全局层只会 diag 一句）
{
  造([])
  writeFileSync(join(临时, 'fish-memory', '全局.json'), JSON.stringify({
    version: 2, purgeEpoch: '', policy: {}, traces: [], deleted: [],
    memories: [条('mmg1', '全局层里的一条', '2026-12-01T00:00:00.000Z', { 事实键: '全局.旧键' })],
  }, null, 2))
  const 好 = m.改事实键(sid, 'mmg1', '全局.新键')
  验('全局层的条能改（对照）', 好.ok, 好.错 || '')
  const 全 = join(临时, 'fish-memory', '全局.json')
  chmodSync(全, 0o444)
  let 坏 = { ok: true }
  try { 坏 = m.改事实键(sid, 'mmg1', '全局.再改一次') } catch (error) { 坏 = { ok: false, 错: String(error.message) } }
  验('写不进去时报失败', 坏.ok === false, JSON.stringify(坏).slice(0, 90))
  验('盘上还是旧键，没被谎报成功', JSON.parse(readFileSync(全, 'utf8')).memories[0].事实键 === '全局.新键')
  chmodSync(全, 0o666)
  rmSync(全, { force: true })
}

try { rmSync(临时, { recursive: true, force: true }) } catch { /* ignore */ }
console.log('\n' + 过 + ' 项通过')
