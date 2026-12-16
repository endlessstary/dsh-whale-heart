// 测试：删除重试 / 清空已删 / 补写去重（2026-12-13 第二轮外部复核）
//   node 测试-删除重试.mjs
//   覆盖：① 场已记过要认回收站（删掉的那条不能被补写复活）；
//         ② 合并视图看不见、层文件里还活着时，层里收起来能把它挪进「已删」；
//         ③ 清层记录把各层里的本体和删档标记都清掉；清空已删能扫出层里残留的删档 id。
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, readdirSync, existsSync as fs存在 } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const 临时 = mkdtempSync(join(tmpdir(), 'dsh-del-'))
process.env.DSH_HOME = 临时
mkdirSync(join(临时, 'fish-memory'), { recursive: true })
const sid = 'session-deltest'
const 会话 = join(临时, 'fish-memory', sid + '.json')
const 全局 = join(临时, 'fish-memory', '全局.json')
const 条 = (id, text, extra = {}) => ({ id, text, at: '2026-12-05T00:00:00.000Z', createdAt: '2026-12-05T00:00:00.000Z', importance: 0.5, category: 'event', ...extra })
const 库 = (memories, deleted = []) => ({ version: 2, purgeEpoch: '', policy: {}, traces: [], memories, deleted })
const 写 = (p, j) => writeFileSync(p, JSON.stringify(j, null, 2), 'utf8')
const 读 = (p) => JSON.parse(readFileSync(p, 'utf8'))
const fs_count = (d) => (fs存在(d) ? readdirSync(d).filter((f) => f.endsWith('.json')).length : 0)

const m = await import('../lib/记忆后端.js')
const { 场已记过, 层里收起来, 清层记录, 层里的删档id们, 批量清掉, 还在回收站里 } = m.__测试

let 过 = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) { 过++; console.log('✓ ' + 名 + (详情 ? '  ' + 详情 : '')) } else { console.log('✗ ' + 名 + '  ' + 详情); process.exitCode = 1 } }

// ① 场已记过：活动记录 / 回收站 / 都没有
{
  写(全局, 库([条('m1', '还在的', { 场: '场-A' })], [条('m2', '删掉的', { 场: '场-B' })]))
  写(会话, 库([]))
  验('活动记录里的场 → 认得', 场已记过(sid, '场-A') === true)
  验('回收站里的场 → 也认得（补写不能复活它）', 场已记过(sid, '场-B') === true)
  验('没记过的场 → false', 场已记过(sid, '场-C') === false)
  // 2026-12-13（外部复核）：传裸 id 也要读对文件（库名永远是 session-<id>.json）
  验('传裸 id「deltest」也读得到（不是读成 deltest.json）', 场已记过('deltest', '场-A') === true, String(场已记过('deltest', '场-A')))
}

// ② 合并视图看不见、层里还活着：层里收起来要把它挪进「已删」
{
  // 会话层有一个删除标记，全局层里本体还在 —— 上次删了一半的样子
  写(会话, 库([], [条('m3', '删了一半的那条')]))
  写(全局, 库([条('m3', '删了一半的那条')]))
  const 收 = 层里收起来(sid, 'm3')
  验('层里收起来成功', 收 && 收.ok, JSON.stringify(收))
  const 全球 = 读(全局)
  验('全局层的本体挪进了「已删」', (全球.memories || []).every((x) => x.id !== 'm3') && (全球.deleted || []).some((x) => x.id === 'm3'),
    JSON.stringify({ mem: 全球.memories.length, del: (全球.deleted || []).length }))
}

// ③ 清层记录：本体和删档标记都清掉；层里的删档 id 扫得出来
{
  写(会话, 库([], [条('m4', '会话层删档')]))
  写(全局, 库([], [条('m4', '全局层删档'), 条('m5', '另一条')]))
  验('层里的删档 id 能扫出来', 层里的删档id们(sid).includes('m4'), JSON.stringify(层里的删档id们(sid)))
  const 清 = 清层记录(sid, ['m4'])
  验('清层记录成功', 清 && !清.失败.length, JSON.stringify(清))
  验('清完层里扫不到了', !层里的删档id们(sid).includes('m4'), JSON.stringify(层里的删档id们(sid)))
  验('没让清的那条还在', (读(全局).deleted || []).some((x) => x.id === 'm5'))
}

// ④ 批量清掉：勾选里含「已经找回来」的 id，不能把它一起清掉（2026-12-13 外部复核）
{
  const 甲 = 条('b1', '刚找回来的那条')
  const 乙 = 条('b2', '还在回收站的')
  写(会话, 库([甲], [乙]))
  const data = 读(会话)
  const r = 批量清掉(sid, data, ['b1', 'b2'])
  验('批量清掉只清真在回收站的（清掉 1 条）', r.ok && r.清掉 === 1, JSON.stringify(r))
  const 后 = 读(会话)
  验('刚找回来的那条还在 memories 里', (后.memories || []).some((x) => x.id === 'b1'), JSON.stringify((后.memories || []).map((x) => x.id)))
  验('回收站那条清掉了', !(后.deleted || []).some((x) => x.id === 'b2'), JSON.stringify((后.deleted || []).map((x) => x.id)))
}

// ⑤ 2026-12-13（第三轮）：跨会话找回的那条，不能因为 A 还留着旧标记就被清掉
{
  const 已回 = 条('c1', 'B 找回来的那条')
  写(会话, 库([], [条('c1', 'B 找回来的那条')]))   // A 这边还挂着删档标记（上次删一半留下的）
  写(全局, 库([已回], []))                          // B 已经把它找回来了：全局层里是活的
  验('还有一层活着 → 不算在回收站里', 还在回收站里(sid, 'c1') === false)
  const data = 读(会话)
  读(全局) // 确认可读
  const r = 批量清掉(sid, data, ['c1'])
  验('批量清掉拒绝销毁已找回的', r.ok === false && /已经找回/.test(r.message), JSON.stringify(r))
  验('全局层那本体还在', (读(全局).memories || []).some((x) => x.id === 'c1'))
  验('会话层过期的删档标记被清掉了', !(读(会话).deleted || []).some((x) => x.id === 'c1'), JSON.stringify((读(会话).deleted || []).map((x) => x.id)))
}

// ⑥ 同文不同 id：清一条无关的已删，不能连带删掉同文的另一条
{
  const 同文 = '同一句正文'
  写(会话, 库([条('d1', 同文)], [条('d2', 同文)]))   // d1 活着、d2 在回收站，正文一样
  写(全局, 库([条('d3', 同文)], []))                 // 全局还有一条同文的活动记录
  const data = 读(会话)
  const r = 批量清掉(sid, data, ['d2'])
  验('同文用例：清掉的是 d2', r.ok === true && r.清掉 === 1, JSON.stringify(r))
  验('同文的活动记录 d1 还在', (读(会话).memories || []).some((x) => x.id === 'd1'), JSON.stringify((读(会话).memories || []).map((x) => x.id)))
  验('全局的同文记录 d3 还在', (读(全局).memories || []).some((x) => x.id === 'd3'), JSON.stringify((读(全局).memories || []).map((x) => x.id)))
}

// ⑦ 销毁前另存：三层都要存到，不是只有会话那份
{
  写(会话, 库([], [条('e1', '会话层的删档')]))
  写(全局, 库([], [条('e2', '全局层的删档')]))
  const 销毁前 = join(临时, 'fish-memory', '销毁前')
  const 前 = fs_count(销毁前)
  const r = m.__测试.批量清掉(sid, { memories: [], deleted: [条('e1', '会话层的删档'), 条('e2', '全局层的删档')] }, ['e1', 'e2'])
  验('批量清掉两条成功', r.ok && r.清掉 === 2, JSON.stringify(r))
  const 后 = fs_count(销毁前)
  验('销毁前另存有文件', 后 > 前, String(前) + ' → ' + String(后))
  const 名们 = readdirSync(销毁前).join(' ')
  验('会话层存了', 名们.includes('session-deltest'), 名们)
  验('全局层也存了', 名们.includes('全局'), 名们)
}

// ⑧ 2026-12-13（第二轮）：某一层文件坏了（读不了）时，不许把它当「已经找回」清掉标记
{
  const 全局坏 = '{ 这不是 JSON'
  写(会话, 库([], [条('f1', '唯一副本在坏掉的全局里')]))
  writeFileSync(全局, 全局坏, 'utf8')
  const 会话前 = readFileSync(会话, 'utf8')
  const r = m.__测试.批量清掉(sid, 读(会话), ['f1'])
  验('读不了的那层 → 拒绝销毁', r.ok === false && /读不了/.test(r.message), JSON.stringify(r))
  验('会话层的删档标记没被清掉（副本还在）', readFileSync(会话, 'utf8') === 会话前)
  验('坏掉的全局文件一个字没动', readFileSync(全局, 'utf8') === 全局坏)
  写(全局, 库([]))
}

// ⑨ 备份做不成就别销毁：把「销毁前」占成一个文件，让 mkdir 失败
{
  写(会话, 库([], [条('g1', '这条本来能清')]))
  const 销毁前 = join(临时, 'fish-memory', '销毁前')
  rmSync(销毁前, { recursive: true, force: true })
  writeFileSync(销毁前, '占位', 'utf8')
  const r = m.__测试.批量清掉(sid, 读(会话), ['g1'])
  验('备份失败 → 不销毁', r.ok === false && /备份/.test(r.message), JSON.stringify(r))
  验('记录还在「已删」里', (读(会话).deleted || []).some((x) => x.id === 'g1'))
  rmSync(销毁前, { force: true })
}

try { rmSync(临时, { recursive: true, force: true }) } catch { /* ignore */ }
console.log('\n' + 过 + ' 项通过')
