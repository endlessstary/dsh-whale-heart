import './_isolated.mjs'
// 测试：同卡其他会话的「会话层」记忆——手动看得到，自动不算（2026-12-19）
//   node 测试-同卡会话层查看.mjs
//   覆盖：① 同卡别的会话的会话层可取；自己的不算；无卡没有卡可跨 → 空；
//         ② 只取同一张卡的：别的卡整本跳过（连里面旧卡归属的条也不带出）；同卡会话里没盖卡的也算；
//            未绑卡的会话只取带着这张卡归属的条；
//         ③ 手动查看（emo_recall 的检索 / 拼出来、whale_recall）带上并标来源；自动路径不带；
//         ④ 同卡来源不落盘；只读不动文件；坏会话文件跳过不炸。
import fs from 'node:fs'
import path from 'node:path'
import { spawn, spawnSync } from 'node:child_process'
import readline from 'node:readline'

const 家 = process.env.USERPROFILE
const dsh = path.join(家, '.dsh')
const fish = path.join(dsh, 'fish-memory')
const emo = path.join(dsh, 'emotion-memory')
for (const d of [fish, emo]) fs.mkdirSync(d, { recursive: true })

const idA = '00000000-0000-4000-8000-0000000000a1'
const idB = '00000000-0000-4000-8000-0000000000b2'
const idD = '00000000-0000-4000-8000-0000000000d4'
const idU = '00000000-0000-4000-8000-0000000000e5'
const idC = '00000000-0000-4000-8000-0000000000c3'
const idX = 'thr-x-0001'
const idY = 'thr-y-0002'

const 写 = (p, j) => fs.writeFileSync(p, JSON.stringify(j, null, 2), 'utf8')
const 库 = (memories) => ({ version: 2, policy: {}, traces: [], deleted: [], memories })
const 条 = (id, text, 人设卡) => ({
  id, text, at: new Date().toISOString(), createdAt: new Date().toISOString(), importance: 0.8,
  ...(人设卡 ? { 人设卡 } : {}),
})

fs.writeFileSync(path.join(emo, 'config.json'), JSON.stringify({ 记忆门槛: 0.05, 一次想起几条: 3, 半衰期天: 14 }), 'utf8')
写(path.join(emo, '人设卡.json'), {
  卡: [{ id: 'A', 名: '甲' }, { id: 'B', 名: '乙' }],
  绑定: {
    [idA]: 'A', [idB]: 'A', [idD]: 'A', [idC]: 'B',
    ['codex:' + idX]: 'A', ['codex:' + idY]: 'A',
  },
})

const 后端 = await import(new URL('../lib/记忆后端.js', import.meta.url).href)
const { 读记忆, 检索融合, 成句 } = await import(new URL('../lib/memory.js', import.meta.url).href)
const { 拼出来 } = await import(new URL('../lib/回忆.js', import.meta.url).href)
const { 查记忆 } = await import(new URL('../lib/只读桥.js', import.meta.url).href)

const 场 = (会话) => path.join(fish, 会话 + '.json')
写(场('session-' + idA), 库([条('ownA', '甲卡会话A自己的秘密：在蓝色海湾捡到一只紫色海螺，留给本会话', 'A')]))
写(场('session-' + idB), 库([条('otherB', '甲卡会话B说过：紫罗兰色的信封藏在旧衣柜里', 'A')]))
写(场('session-' + idD), 库([条('dNoCard', '甲卡会话D早期的紫罗兰色记录，没盖卡字段', '')]))
写(场('session-' + idU), 库([
  条('uStamp', '无卡会话里带着甲卡归属的一条：紫罗兰色的钥匙', 'A'),
  条('uNone', '无卡会话的无归属一条：紫罗兰色的雨伞', ''),
]))
写(场('session-' + idC), 库([
  条('cB', '乙卡会话的紫罗兰色秘密，别让甲卡看到', 'B'),
  条('cOldA', '乙卡会话里旧甲卡紫罗兰色记忆，也不该带出来', 'A'),
]))
写(后端.库路径('session-codex:' + idX), 库([条('xOwn', '甲卡Codex线程X自己的紫罗兰色记录', 'A')]))
写(后端.库路径('session-codex:' + idY), 库([条('yOther', '甲卡另一个Codex线程Y的紫罗兰色旧事', 'A')]))
fs.writeFileSync(path.join(fish, 'session-broken.json'), '{ 坏的', 'utf8')
写(path.join(fish, 'ws_test.json'), 库([条('wsA', '甲卡区域层的紫罗兰色记忆，不是会话层', 'A')]))

let 过 = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) { 过++; console.log('✓ ' + 名) } else { console.log('✗ ' + 名 + '  ' + 详情); process.exitCode = 1 } }

const 清单前 = fs.readdirSync(fish).sort().join(',')
const 快照前 = Object.fromEntries(fs.readdirSync(fish).sort().map((f) => [f, fs.readFileSync(path.join(fish, f), 'utf8')]))

// ① 同卡会话层：取谁、不取谁
const 跨 = 后端.同卡会话层('session-' + idA)
const 跨id = 跨.map((m) => m.id).sort()
验('同卡别的会话的会话层能取到（绑同卡的 B / D + 另一个同卡线程 Y）', 跨id.includes('otherB') && 跨id.includes('dNoCard') && 跨id.includes('yOther'), 跨id.join(','))
验('未绑卡但带着这张卡归属的条也能取到（uStamp）', 跨id.includes('uStamp'), 跨id.join(','))
验('自己的那本不算（ownA）', !跨id.includes('ownA'))
验('无卡会话里无归属的条不算（uNone）', !跨id.includes('uNone'))
验('别的卡条目不会带出（cB）；明确标着甲卡归属的旧条（cOldA）算甲卡封存的，仍可手动翻到', !跨id.includes('cB') && 跨id.includes('cOldA'), 跨id.join(','))
验('区域层文件不在这里扫（wsA）', !跨id.includes('wsA'))
验('坏会话文件跳过不炸', 跨id.length === 6, 跨id.join(','))
const 来源 = Object.fromEntries(跨.map((m) => [m.id, m.同卡来源 && m.同卡来源.会话]))
验('每条都标了来源会话', 来源.otherB === idB && 来源.yOther === 'codex:' + idY && 来源.uStamp === idU, JSON.stringify(来源))
验('无卡会话没有卡可跨 → 空', 后端.同卡会话层('session-' + idU).length === 0)
验('别的卡取不到甲卡的会话层', 后端.同卡会话层('session-' + idC).every((m) => m.id !== 'otherB' && m.id !== 'uStamp'))
验('人设卡没绑的会话为空', 后端.同卡会话层('session-没这个').length === 0)

// ② 自动路径不带：读记忆 / 普通检索看不到别会话的会话层
const 本库 = 读记忆('session-' + idA).条目
验('读记忆（自动路径用的）只有本会话可见的（ownA）', 本库.some((m) => m.id === 'ownA') && !本库.some((m) => m.id === 'otherB' || m.id === 'uStamp'))
const 权重 = { 新鲜: 0.2, 重要: 0.15, 相关: 0.6, 心境: 0.05, 过期降权: 0.35 }
const 搜普通 = 检索融合('session-' + idA, { 词: '紫罗兰色的信封藏在旧衣柜里', 上限: 10, 门槛: 1, 用检索词: true, 分词: '二元组', 权重 }, null)
验('普通检索（不传条目覆盖）不会带出同卡别的会话的会话层', !搜普通.some((x) => x.条 && x.条.id === 'otherB'), 搜普通.map((x) => x.条 && x.条.id).join(','))

// ③ 手动路径带上并标来源
const 合并 = [...本库, ...跨]
const 搜手动 = 检索融合('session-' + idA, { 词: '紫罗兰色的信封藏在旧衣柜里', 上限: 10, 门槛: 1, 用检索词: true, 分词: '二元组', 权重, 条目: 合并 }, null)
const 中 = 搜手动.find((x) => x.条 && x.条.id === 'otherB')
验('手动检索（传条目覆盖）能带出同卡别的会话的会话层', Boolean(中), 搜手动.map((x) => x.条 && x.条.id).join(','))
验('成句会标「来自同卡另一间会话」', Boolean(中) && 成句(中, { 库: 合并 }).includes('来自同卡另一间会话'))
const 拼 = 拼出来(中 ? [{ m: 中.条, 分: 中.分 }] : [{ m: 跨[0], 分: 0.8 }], { 词: '紫罗兰色的信封', 库: 合并 })
验('拼出来带来源和说明', 拼.includes('同卡另一间会话') && 拼.includes('不算进自动注入 / 联想 / 忽然想起'), 拼.slice(0, 160))
const 拼普通 = 拼出来([{ m: 本库[0], 分: 0.8 }], { 词: '紫色海螺', 库: 本库 })
验('不是同卡来源的结果不写这句说明', !拼普通.includes('同卡另一间会话'), 拼普通.slice(0, 100))
验('同卡来源只是内存里的标记，没被写进文件', !fs.readFileSync(场('session-' + idB), 'utf8').includes('同卡来源'))

// ④ 只读桥：手动 whale_recall 带同卡会话层；钩子（自动）不带
const 手动 = 查记忆(idX, '紫罗兰色的信封藏在旧衣柜里', { 含同卡会话层: true })
验('查记忆（手动开关开）：带出同卡别的会话的会话层', 手动.ok && 手动.文本.includes('信封藏在旧衣柜里') && 手动.文本.includes('来自同卡另一间会话'), 手动.文本.slice(0, 200))
验('查记忆（手动）：返回条们标了 同卡会话', 手动.ok && 手动.条们.some((x) => x.id === 'otherB' && x.同卡会话 === idB), JSON.stringify(手动.条们))
const 自动查 = 查记忆(idX, '紫罗兰色的信封藏在旧衣柜里', {})
验('查记忆（默认 / 钩子用的自动路径）：不带同卡别的会话的会话层', 自动查.ok && !自动查.文本.includes('旧衣柜'), 自动查.文本.slice(0, 120))
const 跨卡 = 查记忆(idX, '乙卡会话的紫罗兰色秘密，别让甲卡看到', { 含同卡会话层: true })
验('手动也看不到别的卡的会话层', 跨卡.ok && !跨卡.文本.includes('别让甲卡看到'), 跨卡.文本.slice(0, 120))

// 钩子实跑：UserPromptSubmit 自动注入不含同卡别的会话
const 钩子 = path.join(path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..'), 'bridge', 'codex-hook.mjs')
const 钩 = spawnSync(process.execPath, [钩子], { input: JSON.stringify({ hook_event_name: 'UserPromptSubmit', session_id: idX, cwd: 家, prompt: '紫罗兰色的信封藏在旧衣柜里' }), encoding: 'utf8', timeout: 15000, windowsHide: true })
let 钩文 = ''
try { const j = JSON.parse(钩.stdout || '{}'); 钩文 = (j && j.hookSpecificOutput && j.hookSpecificOutput.additionalContext) || '' } catch { 钩文 = '' }
验('钩子自动注入不含同卡别的会话（旧衣柜不出现）', !钩文.includes('旧衣柜'), 钩文.slice(0, 120))

// ⑤ 只读：文件清单 / 字节一个没动
验('只读：文件清单不变', fs.readdirSync(fish).sort().join(',') === 清单前)
let 变了 = ''
for (const f of Object.keys(快照前)) if (fs.readFileSync(path.join(fish, f), 'utf8') !== 快照前[f]) 变了 = f
验('只读：每个文件一个字节没动', !变了, 变了)

// ⑥ MCP 手动工具 whale_recall 走的是「手动」这条路
const mcp = await 跑MCP(idX, '紫罗兰色的信封藏在旧衣柜里')
验('MCP whale_recall 带出同卡别的会话的会话层并标来源', Boolean(mcp && !mcp.isError && String(mcp.text || '').includes('旧衣柜') && String(mcp.text || '').includes('来自同卡另一间会话')), JSON.stringify(mcp).slice(0, 200))

console.log('\n全过 ' + 过 + ' 项')

async function 跑MCP(threadId, query) {
  const script = path.join(path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..'), 'bridge', 'codex-mcp.mjs')
  const child = spawn(process.execPath, [script], { cwd: 家, env: process.env, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true })
  const pending = new Map()
  let id = 1
  const rl = readline.createInterface({ input: child.stdout })
  rl.on('line', (line) => {
    let msg
    try { msg = JSON.parse(line) } catch { return }
    if (msg.id !== undefined && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id) }
  })
  const req = (method, params) => new Promise((res, rej) => {
    const mid = id++
    const t = setTimeout(() => { pending.delete(mid); rej(new Error('MCP 超时 ' + method)) }, 15000)
    pending.set(mid, (m) => { clearTimeout(t); res(m) })
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: mid, method, params }) + '\n')
  })
  try {
    await req('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '0.0.1' } })
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n')
    const call = await req('tools/call', { name: 'whale_recall', arguments: { query }, _meta: { threadId } })
    if (call.error) return { isError: true, text: call.error.message }
    return { isError: Boolean(call.result && call.result.isError), text: call.result && call.result.content && call.result.content[0] && call.result.content[0].text }
  } finally { child.kill() }
}
