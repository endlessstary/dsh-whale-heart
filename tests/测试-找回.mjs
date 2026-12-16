// 测试：找回（2026-12-12 第二轮）
//   node 测试-找回.mjs
//   覆盖：① 同一个 id 在两层都有删除标记时，找回后真的看得见（别的层的标记会被清掉）
//         ② 只在一层有标记（正常情况）
//         ③ 不带 restoreIds 的保存不会复活已删的记忆（对照，别把删除给弄坏了）
//         ④ 目标层写不进去时要**报失败**，不能假装成功（Windows 只读文件；别的系统跳过）
//   全程在临时 DSH_HOME 里跑，不碰真数据。

import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, chmodSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const 临时 = mkdtempSync(join(tmpdir(), 'dsh-find-back-'))
process.env.DSH_HOME = 临时

let 过 = 0
let 跳 = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) { 过++; console.log('✓ ' + 名 + (详情 ? '  ' + 详情 : '')) } else { console.log('✗ ' + 名 + '  ' + 详情); process.exitCode = 1 } }
const 略 = (名, 为什么) => { 跳++; console.log('− ' + 名 + '（跳过：' + 为什么 + '）') }

// 造一个「session 模式」的会话：区域层靠 ~/.dsh/sessions/<工作区>/<会话> 认出来
const 工作区 = 'wsdemo'
const sid = 'sess1'
mkdirSync(join(临时, 'sessions', 工作区, sid), { recursive: true })
mkdirSync(join(临时, 'fish-memory'), { recursive: true })
const 库 = (memories, deleted) => JSON.stringify({ version: 2, purgeEpoch: '', policy: {}, memories, traces: [], deleted }, null, 2)
const 盘 = (f) => join(临时, 'fish-memory', f)
const 读盘 = (f) => JSON.parse(readFileSync(盘(f), 'utf8'))
const 条 = { id: 'mm1', text: '这条在两层都有删除标记', at: '2026-12-01T00:00:00.000Z' }
writeFileSync(盘('全局.json'), 库([], [{ ...条 }]))
writeFileSync(盘(`ws_${工作区}.json`), 库([], [{ ...条 }]))
writeFileSync(盘(`${sid}.json`), 库([], []))

const m = await import('../lib/记忆后端.js')
const 看 = () => {
  const d = m.loadStore(sid)
  return { 可见: d.memories.map((x) => String(x.id)), 删: d.deleted.map((x) => String(x.id)) }
}

// 跟路由一样的动作：从合并视图的 deleted 里摘出来 → 塞回 memories → saveStore(restoreIds) → 收尾
const 找回 = (id) => {
  const data = m.loadStore(sid)
  const i = data.deleted.findIndex((x) => String(x.id) === String(id))
  if (i < 0) return { ok: false, message: '合并视图里没有这个标记' }
  const x = data.deleted.splice(i, 1)[0]
  delete x.deletedAt
  data.memories.push(x)
  m.saveStore(sid, data, { restoreIds: [String(id)] })
  return m.__测试.找回收尾(sid, [String(id)])
}

// ① 两层都有标记
{
  const 前 = 看()
  验('找回前合并视图里看不见', 前.可见.length === 0 && 前.删.length === 1, JSON.stringify(前))
  const 收 = 找回('mm1')
  const 后 = 看()
  验('找回接口说成功', 收.ok, 收.message || '')
  验('找回后真的看得见', 后.可见.includes('mm1'), JSON.stringify(后))
  验('全局层里已经有它', 读盘('全局.json').memories.some((x) => x.id === 'mm1'))
  验('区域层的删除标记被清掉了', !读盘(`ws_${工作区}.json`).deleted.some((x) => x.id === 'mm1'),
    JSON.stringify(读盘(`ws_${工作区}.json`).deleted))
}

// ③ 对照：不带 restoreIds 的保存不会把已删的复活
{
  writeFileSync(盘('全局.json'), 库([], [{ ...条, id: 'mm2' }]))
  const data = m.loadStore(sid)
  // 只多记一条新的，别碰 deleted
  data.memories.push({ id: 'mm9', text: '新记的一条', at: '2026-12-02T00:00:00.000Z' })
  m.saveStore(sid, data)
  const 后 = 看()
  验('普通保存不会复活已删的', !后.可见.includes('mm2'), JSON.stringify(后))
  验('新记的还在', 后.可见.includes('mm9'))
}

// ② 只在一层有标记（正常情况）：再删一次、再找回一次
{
  writeFileSync(盘('全局.json'), 库([], [{ ...条, id: 'mm3' }]))
  const 收 = 找回('mm3')
  验('单层标记也能找回', 收.ok && 看().可见.includes('mm3'), 收.message || '')
}

// ④ 目标层写不进去 → 必须报失败
{
  writeFileSync(盘('全局.json'), 库([], [{ ...条, id: 'mm4' }]))
  if (process.platform === 'win32') {
    chmodSync(盘('全局.json'), 0o444)   // Windows 上就是把只读属性打开：rename 覆盖会被拒
    let 抛了 = ''
    try { 找回('mm4') } catch (error) { 抛了 = String((error && error.message) || error) }
    验('全局层写不进去时抛错（不假装成功）', /全局层写入失败/.test(抛了), 抛了.slice(0, 80))
    验('这条没丢，还在已删里', 读盘('全局.json').deleted.some((x) => x.id === 'mm4'))
    chmodSync(盘('全局.json'), 0o666)
  } else {
    略('只读文件挡住写入', '不是 Windows，chmod 挡不住 rename')
  }
}

// ⑤ 一份没人看的旧 长期.json 坏了，不该把「已找回」判成失败（GPT 第二轮复核）
{
  writeFileSync(盘('全局.json'), 库([], [{ ...条, id: 'mm7' }]))
  // 旧长期.json 只在「全局.json 不存在」时才被当全局层读；这里它坏了也只是个没人看的旧文件
  writeFileSync(盘('长期.json'), '\ufeff{ 这不是 JSON')
  const 收 = 找回('mm7')
  验('旧文件坏了也能找回', 收.ok && 看().可见.includes('mm7'), 收.message || '')
  if (收.提示) 验('提示里说明旧文件没清理', /旧文件/.test(收.提示), 收.提示)
  rmSync(盘('长期.json'), { force: true })
}

try { rmSync(临时, { recursive: true, force: true }) } catch { /* ignore */ }
console.log('\n' + 过 + ' 项通过' + (跳 ? '，' + 跳 + ' 项跳过' : ''))
if (existsSync(临时)) console.log('（临时目录没清掉：' + 临时 + '）')
