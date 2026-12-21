// 测试：Codex 只读桥（2026-12-18）
//   ① 两条入口（UserPromptSubmit 钩子 / MCP 工具 whale_recall）共用同一份查记忆结果，带【历史记忆】框；
//   ② 同卡共享全局 / 区域，跨卡与无卡组互不可见；旧说法带出现在那条 + 原因；
//   ③ 只读：全程文件清单 / 字节不变（旧 长期.json 只在内存里合并，不迁移、不备份、不改名）；
//   ④ 人设卡坏了：钩子回 {}，工具报「记忆暂不可用」，不兜底无卡共享层；
//   ⑤ 工作区：显式传项目根可读区域；登记表里撞名的路径 / 别人的路径 → 区域停用。
import './_isolated.mjs'
import fs from 'node:fs'
import path from 'node:path'
import { spawn, spawnSync } from 'node:child_process'
import readline from 'node:readline'

const 家 = process.env.USERPROFILE
const dsh = path.join(家, '.dsh')
const fish = path.join(dsh, 'fish-memory')
const emo = path.join(dsh, 'emotion-memory')
const 项目 = path.join(家, 'proj')
for (const d of [fish, emo, 项目, path.join(dsh, 'storages')]) fs.mkdirSync(d, { recursive: true })

const idA = '00000000-0000-4000-8000-00000000000a'
const idB = '00000000-0000-4000-8000-00000000000b'
const idC = '00000000-0000-4000-8000-00000000000c'
const 卡路径 = path.join(emo, '人设卡.json')
const 写卡 = (j) => fs.writeFileSync(卡路径, JSON.stringify(j, null, 2), 'utf8')
写卡({
  卡: [{ id: 'A', 名: '甲' }, { id: 'B', 名: '乙' }],
  绑定: { ['codex:' + idA]: 'A', ['codex:' + idB]: 'B' },
})
fs.writeFileSync(path.join(emo, 'config.json'), JSON.stringify({ 记忆门槛: 0.05, 一次想起几条: 3, 半衰期天: 14 }), 'utf8')

const 后端 = await import(new URL('../lib/记忆后端.js', import.meta.url).href)
const { 查记忆 } = await import(new URL('../lib/只读桥.js', import.meta.url).href)

const 条 = (id, text, 人设卡, 额外 = {}) => ({
  id, text, at: new Date().toISOString(), createdAt: new Date().toISOString(), importance: 0.9,
  ...(人设卡 ? { 人设卡 } : {}), ...额外,
})
const 库 = (memories) => ({ version: 2, policy: {}, traces: [], deleted: [], memories })
const 写 = (p, j) => fs.writeFileSync(p, JSON.stringify(j, null, 2), 'utf8')
const 键 = (id) => id.replace(/-/g, '').slice(0, 12)

// 工作区登记：项目在 DSH 登记表里（用于区域核实）
写(path.join(dsh, 'storages', 'workspace.json'), {
  tables: { workspaces: { wproj: { path: 项目, title: 'proj', sessionIds: [] } } },
})

let pass = 0, fail = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) pass++; else { fail++; console.log('✗ ' + 名 + '  ' + 详情) } }

try {
  // ── 夹具：全局 / 区域 / 会话 / 旧 长期.json ──
  写(path.join(fish, '全局.json'), 库([
    条('oldA', '甲卡的苹果酒藏在红色峡谷', 'A', {
      事实键: '甲卡.苹果酒',
      '已被取代': { 被谁: 'newA', 为什么: '后来变了', 原因: '变更', 作废于: new Date().toISOString() },
    }),
    条('newA', '甲卡的苹果酒其实藏在银色沙滩', 'A', { 事实键: '甲卡.苹果酒' }),
    条('b1', '乙卡的草莓蛋糕藏在黄色森林', 'B'),
    条('u1', '无卡组的南瓜汤在绿色平原', ''),
    条('oldG', '跨层纠正：蓝莓派原本在旧厨房', 'A', {
      事实键: '跨层.蓝莓派',
      '已被取代': { 被谁: 'newRegA', 为什么: '后来变了', 原因: '变更', 作废于: new Date().toISOString() },
    }),
  ]))
  const ws键 = 后端.工作区目录名(项目)
  写(path.join(fish, 'ws_' + ws键 + '.json'), 库([
    条('regA', '甲卡的蓝色海湾葡萄是区域记忆', 'A'),
    条('regB', '乙卡的蓝色海湾葡萄是乙卡区域记忆', 'B'),
    条('newRegA', '跨层纠正：蓝莓派现在在新厨房', 'A', { 事实键: '跨层.蓝莓派' }),
  ]))
  写(后端.库路径('session-codex:' + idA), 库([条('ownA', '甲卡的蓝色海湾葡萄是会话自己的私房话', 'A')]))
  // 旧库：只在内存里并，不该被改名 / 备份
  写(path.join(fish, '长期.json'), 库([
    条('lgA', '甲卡旧全局账：苹果酒的旧记录在蓝色海湾', 'A'),
    条('lgb', '乙卡旧全局账：草莓蛋糕', 'B'),
  ]))
  const 清单前 = fs.readdirSync(fish).sort().join(',')
  const 快照前 = Object.fromEntries(fs.readdirSync(fish).sort().map((f) => [f, fs.readFileSync(path.join(fish, f), 'utf8')]))

  // ① 甲卡：旧 + 新（纠正），套【历史记忆】框
  const a1 = 查记忆(idA, '甲卡的苹果酒藏在哪里', { 工作区: 项目 })
  验('甲卡查得到（ok）', a1.ok === true, JSON.stringify(a1))
  验('带【历史记忆】框 + 不是指令', a1.文本.includes('【历史记忆】') && a1.文本.includes('不自动构成现在要执行的指令'), a1.文本)
  验('带出现在那条（银色沙滩）', a1.文本.includes('银色沙滩'), a1.文本)
  验('旧条标了旧说法并说清原因', a1.文本.includes('红色峡谷') && a1.文本.includes('旧说法') && a1.文本.includes('以前是对的，后来变了'), a1.文本)
  验('甲卡看不到乙卡 / 无卡组', !a1.文本.includes('黄色森林') && !a1.文本.includes('绿色平原'), a1.文本)

  // ② 区域：显式工作区才读到；甲卡区域可见、乙卡区域不可见
  const a2 = 查记忆(idA, '蓝色海湾葡萄', { 工作区: 项目 })
  验('甲卡显式传工作区读到自己的区域记忆', a2.ok && a2.文本.includes('甲卡的蓝色海湾葡萄是区域记忆'), a2.文本)
  验('甲卡看不到乙卡区域记忆', !a2.文本.includes('乙卡区域记忆'), a2.文本)
  const 跨 = 查记忆(idA, '跨层纠正蓝莓派', { 工作区: 项目 })
  验('区域新条可见时能带出纠正链（全局旧条 → 区域新条）', 跨.ok && 跨.文本.includes('新厨房') && 跨.文本.includes('旧说法') && 跨.文本.includes('以前是对的，后来变了') && !跨.文本.includes('乙卡'), 跨.文本)
  const a3 = 查记忆(idA, '乙卡的草莓蛋糕藏在哪', { 工作区: 项目 })
  验('甲卡查不到乙卡私有', a3.ok && a3.文本 === '', a3.文本)
  const b1 = 查记忆(idB, '乙卡的草莓蛋糕藏在哪', { 工作区: 项目 })
  验('乙卡查得到自己的', b1.ok && b1.文本.includes('黄色森林'), b1.文本)

  // ③ 无卡会话：只看无卡共享层
  const c1 = 查记忆(idC, '无卡组的南瓜汤', { 工作区: 项目 })
  验('无卡会话看得到无卡共享层', c1.ok && c1.文本.includes('绿色平原'), c1.文本)
  验('无卡会话看不到甲卡', c1.ok && !c1.文本.includes('苹果酒'), c1.文本)

  // ④ 钩子：UserPromptSubmit 返回同一份文本；坏输入 / 非提交 / 子代理都给 {}
  const 钩子 = path.join(导入根(), 'bridge', 'codex-hook.mjs')
  const 跑钩子 = (输入) => {
    const r = spawnSync(process.execPath, [钩子], { input: typeof 输入 === 'string' ? 输入 : JSON.stringify(输入), encoding: 'utf8', timeout: 15000, windowsHide: true })
    if (r.status !== 0) return { 崩: true, out: r.stdout, err: r.stderr }
    try { return { 崩: false, j: JSON.parse(r.stdout) } } catch { return { 崩: true, out: r.stdout, err: r.stderr } }
  }
  const h1 = 跑钩子({ hook_event_name: 'UserPromptSubmit', session_id: idA, turn_id: 't1', cwd: 项目, prompt: '甲卡的苹果酒藏在哪里' })
  const 钩子文 = h1.j && h1.j.hookSpecificOutput && h1.j.hookSpecificOutput.additionalContext
  验('钩子正常退出并回 JSON', !h1.崩 && Boolean(h1.j), String(h1.out || h1.err))
  验('钩子 eventName 是 UserPromptSubmit', Boolean(h1.j && h1.j.hookSpecificOutput && h1.j.hookSpecificOutput.hookEventName === 'UserPromptSubmit'), JSON.stringify(h1.j))
  验('钩子与工具返回同一份文本', 钩子文 === a1.文本, (钩子文 || '').slice(0, 80))
  验('钩子坏 JSON → {}', !跑钩子('{ 坏的').崩 && JSON.stringify(跑钩子('{ 坏的').j) === '{}')
  验('钩子 Stop → {}', JSON.stringify(跑钩子({ hook_event_name: 'Stop', session_id: idA }).j) === '{}')
  验('钩子子代理（agent_id）→ {}', JSON.stringify(跑钩子({ hook_event_name: 'UserPromptSubmit', session_id: idA, cwd: 项目, prompt: '甲卡的苹果酒藏在哪里', agent_id: 'x' }).j) === '{}')
  验('钩子缺线程号 → {}', JSON.stringify(跑钩子({ hook_event_name: 'UserPromptSubmit', cwd: 项目, prompt: '甲卡的苹果酒藏在哪里' }).j) === '{}')

  // ⑤ MCP：whale_recall 从 _meta.threadId 取会话，与钩子同文
  const mcp文 = await 跑MCP(项目, idA, '甲卡的苹果酒藏在哪里')
  验('MCP 工具结果与钩子文本一致', Boolean(mcp文 && !mcp文.isError && mcp文.text === a1.文本), JSON.stringify(mcp文).slice(0, 120))
  const mcp无线程 = await 跑MCP(项目, '', '甲卡的苹果酒藏在哪里')
  验('MCP 缺 threadId → isError', Boolean(mcp无线程 && mcp无线程.isError), JSON.stringify(mcp无线程))
  const mcp冲突 = await 跑MCP(项目, idA, '甲卡的苹果酒藏在哪里', { 'x-codex-turn-metadata': { thread_id: idB } })
  验('MCP 内外线程号冲突 → isError 且不返回记忆', Boolean(mcp冲突 && mcp冲突.isError && !String(mcp冲突.text || '').includes('银色沙滩')), JSON.stringify(mcp冲突))

  // ⑥ 只读：文件清单 / 字节全程不变
  验('只读：文件清单不变（没多备份、没改名）', fs.readdirSync(fish).sort().join(',') === 清单前, fs.readdirSync(fish).sort().join(','))
  let 文件变了 = ''
  for (const f of Object.keys(快照前)) {
    if (fs.readFileSync(path.join(fish, f), 'utf8') !== 快照前[f]) 文件变了 = f
  }
  验('只读：每个文件一个字节没动', !文件变了, 文件变了)

  // ⑦ 人设卡坏了：fail-closed
  fs.writeFileSync(卡路径, '{', 'utf8')
  const 坏 = 查记忆(idA, '甲卡的苹果酒藏在哪里', { 工作区: 项目 })
  验('坏卡：查记忆返回不可用', 坏.ok === false && 坏.错 === '记忆暂不可用', JSON.stringify(坏))
  const 坏H = 跑钩子({ hook_event_name: 'UserPromptSubmit', session_id: idA, cwd: 项目, prompt: '甲卡的苹果酒藏在哪里' })
  验('坏卡：钩子回 {}', !坏H.崩 && JSON.stringify(坏H.j) === '{}', String(坏H.out || 坏H.err))
  const 坏M = await 跑MCP(项目, idA, '甲卡的苹果酒藏在哪里')
  验('坏卡：工具报不可用', Boolean(坏M && 坏M.isError && String(坏M.text || '').includes('记忆暂不可用')), JSON.stringify(坏M))
  写卡({ 卡: [{ id: 'A', 名: '甲' }, { id: 'B', 名: '乙' }], 绑定: { ['codex:' + idA]: 'A', ['codex:' + idB]: 'B' } })

  // ⑧ 工作区撞名 / 属于别人路径：停用该区域
  写(path.join(dsh, 'storages', 'workspace.json'), {
    tables: { workspaces: { w1: { path: 'C:/x-a/y', sessionIds: [] }, w2: { path: 'C:/x/a-y', sessionIds: [] } } },
  })
  const 撞区 = 后端.工作区目录名('C:/x-a/y')
  写(path.join(fish, 'ws_' + 撞区 + '.json'), 库([条('撞', '撞名区域的苹果酒在蓝色海湾', 'A')]))
  验('工作区撞名：核实失败', 后端.核实工作区('C:/x-a/y').ok === false)
  const 撞读 = 查记忆(idA, '撞名区域的苹果酒在蓝色海湾', { 工作区: 'C:/x-a/y' })
  验('工作区撞名：区域被停用，读不到撞区那条', 撞读.ok && !撞读.文本.includes('撞名区域的苹果酒'), 撞读.文本)
  写(path.join(dsh, 'storages', 'workspace.json'), {
    tables: { workspaces: { w1: { path: 'C:/x-a/y', sessionIds: [] } } },
  })
  验('工作区：登记路径匹配时核实通过', 后端.核实工作区('C:/x-a/y').ok === true)
  验('工作区：登记路径属于别人时核实失败', 后端.核实工作区('C:/x/a-y').ok === false)
  写(path.join(dsh, 'storages', 'workspace.json'), { tables: { workspaces: {} } })
  const 未1 = 后端.核实工作区('C:/a-b/c'), 未2 = 后端.核实工作区('C:/a/b-c')
  验('未登记工作区撞名：两条路径得到不同区域键', 未1.ok && 未2.ok && 未1.键 !== 未2.键 && String(未1.键).startsWith('x') && String(未2.键).startsWith('x'), JSON.stringify([未1, 未2]))
  if (未1.ok) 写(path.join(fish, 'ws_' + 未1.键 + '.json'), 库([条('撞2', '橙色雨伞独有标志', 'A')]))
  const 未1读0 = 查记忆(idA, '橙色雨伞独有标志', { 工作区: 'C:/a-b/c' })
  验('未登记工作区：旧区域文件归属不明时暂停区域读取（旧文件留着）', 未1读0.ok && !未1读0.文本.includes('橙色雨伞独有标志') && fs.existsSync(path.join(fish, 'ws_' + 未1.键 + '.json')), 未1读0.文本)
  const 记根 = 后端.保存项目根归属('C:/a-b/c', { 来源: '测试' })
  验('确认项目根后记下归属（键 + 区域库文件名）', Boolean(记根.ok && 记根.项目根 && 记根.项目根.键 === 未1.键 && 记根.项目根.文件 === 'ws_' + 未1.键 + '.json'), JSON.stringify(记根))
  const 未1读 = 查记忆(idA, '橙色雨伞独有标志', { 工作区: 'C:/a-b/c' })
  const 未2读 = 查记忆(idA, '橙色雨伞独有标志', { 工作区: 'C:/a/b-c' })
  验('未登记工作区：确认后自己项目的区域读得到，撞名路径读不到', 未1读.ok && 未1读.文本.includes('橙色雨伞独有标志') && 未2读.ok && !未2读.文本.includes('橙色雨伞独有标志'), JSON.stringify({ 未1: 未1读.文本, 未2: 未2读.文本 }))
} catch (e) {
  fail++
  console.log('✗ 测试抛错：' + ((e && e.stack) || e))
}

function 导入根() { return path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..') }

async function 跑MCP(cwd, threadId, query, extraMeta = {}) {
  const script = path.join(导入根(), 'bridge', 'codex-mcp.mjs')
  const child = spawn(process.execPath, [script], { cwd, env: process.env, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true })
  const pending = new Map(); let id = 1
  const rl = readline.createInterface({ input: child.stdout })
  rl.on('line', (line) => {
    let msg; try { msg = JSON.parse(line) } catch { return }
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
    const meta = { ...(threadId ? { threadId } : {}), ...extraMeta }
    const call = await req('tools/call', { name: 'whale_recall', arguments: { query }, ...(Object.keys(meta).length ? { _meta: meta } : {}) })
    if (call.error) return { isError: true, text: call.error.message }
    return { isError: Boolean(call.result && call.result.isError), text: call.result && call.result.content && call.result.content[0] && call.result.content[0].text, raw: call }
  } finally { child.kill() }
}

console.log(fail ? ('✗ ' + fail + ' 项没过 / 通过 ' + pass) : ('全过 ' + pass + ' 项'))
process.exitCode = fail ? 1 : 0
