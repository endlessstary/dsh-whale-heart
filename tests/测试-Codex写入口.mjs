// 测试：唯一写入口 / Codex remember（2026-12-18）
//   ① DSH 铸心在跑时，bridge 的 whale_remember 经本机命名管道把 remember 交给 DSH 进程内统一写；
//   ② 写进去的记在绑定的人设卡名下（跨卡不可见），scope=region 落到显式工作区，外部来源可追溯；
//   ③ 同一事实键的更新走 remember 原语义（旧条标「已被取代」）；
//   ④ 写请求在服务端串行排队（并发两条都落盘、不互相覆盖）；
//   ⑤ DSH 没开（没有写入口）→ 明确「暂不可写」，不偷偷直接写文件。
import './_isolated.mjs'
import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import readline from 'node:readline'
import { fileURLToPath } from 'node:url'

const 根 = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const 家 = process.env.USERPROFILE
const dsh = process.env.DSH_HOME
const fish = path.join(dsh, 'fish-memory')
const emo = path.join(家, '.dsh', 'emotion-memory')
const 项目 = path.join(家, 'proj')
for (const d of [fish, emo, 项目, path.join(dsh, 'storages')]) fs.mkdirSync(d, { recursive: true })

const idA = '00000000-0000-4000-8000-0000000000aa'
const idB = '00000000-0000-4000-8000-0000000000bb'
const 卡路径 = path.join(emo, '人设卡.json')
fs.writeFileSync(卡路径, JSON.stringify({
  卡: [{ id: 'A', 名: '甲' }, { id: 'B', 名: '乙' }],
  绑定: { ['codex:' + idA]: 'A', ['codex:' + idB]: 'B' },
}, null, 2), 'utf8')
fs.writeFileSync(path.join(emo, 'config.json'), JSON.stringify({ 记忆门槛: 0.05, 一次想起几条: 3 }), 'utf8')
fs.writeFileSync(path.join(dsh, 'storages', 'workspace.json'), JSON.stringify({
  tables: { workspaces: { wproj: { path: 项目, title: 'proj', sessionIds: [] } } },
}), 'utf8')

let pass = 0, fail = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) pass++; else { fail++; console.log('✗ ' + 名 + '  ' + 详情) } }
const 睡 = (ms) => new Promise((r) => setTimeout(r, ms))

// 起 DSH 插件（stub ctx）：会挂上写入口命名管道
const plugin = await import(new URL('../lib/index.js', import.meta.url).href)
const 后端 = await import(new URL('../lib/记忆后端.js', import.meta.url).href)
const 写口 = await import(new URL('../lib/写入口.js', import.meta.url).href)
const registered = {}, routes = {}
const ctx = {
  get: (k) => (k === 'connection' ? { requestRejection: () => null } : null),
  webServer: { register(x) { routes[x.path] = x.handler; return () => {} } },
  tools: { register(x) { registered[x.name] = x; return () => {} } },
  agents: { list: () => [], get: () => null },
  effect: (cb, title) => { if (!title || !title.includes('挂载注入')) cb() },
  on: () => {}, interval: () => {},
  llm: { async *stream() { throw Error('not allowed') } },
}

function 开MCP(cwd) {
  return new Promise((resolve) => {
    const script = path.join(根, 'bridge', 'codex-mcp.mjs')
    const child = spawn(process.execPath, [script], { cwd, env: process.env, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true })
    const pending = new Map(); let id = 1
    const rl = readline.createInterface({ input: child.stdout })
    rl.on('line', (line) => {
      let m; try { m = JSON.parse(line) } catch { return }
      if (m.id !== undefined && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id) }
    })
    const 请求 = (method, params) => new Promise((res, rej) => {
      const mid = id++
      const t = setTimeout(() => { pending.delete(mid); rej(new Error('MCP 超时 ' + method)) }, 20000)
      pending.set(mid, (m) => { clearTimeout(t); res(m) })
      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: mid, method, params }) + '\n')
    })
    ;(async () => {
      await 请求('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '0.0.1' } })
      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n')
      resolve({ child, 请求 })
    })().catch(() => resolve({ child, 请求 }))
  })
}
function 工具文(r) {
  try { return { text: r.result && r.result.content && r.result.content[0] && r.result.content[0].text, isError: Boolean(r.result && r.result.isError) } } catch { return { text: '', isError: true } }
}

try {
  // plugin.apply 挂写入口（在开 MCP 之后；写入口需要一点时间 listen）
  plugin.apply(ctx)
  // 等写入口就绪：重试第一条请求
  let 就绪 = false
  for (let i = 0; i < 40; i++) {
    try { if (fs.existsSync(写口.写入口token文件(写口.默认配置目录()))) { 就绪 = true; break } } catch { /* ignore */ }
    await 睡(50)
  }
  验('DSH 起了写入口（token 文件出现）', 就绪, 写口.写入口token文件(写口.默认配置目录()))
  await 睡(150)

  // —— MCP 子进程：先确认有 whale_remember，再做第一条 remember ——
  let mcp = null
  // （上面 开MCP 在 apply 前已经开了；这里再开一个，免得 initialize 时序乱）
  mcp = await 开MCP(项目)
  const tools = await mcp.请求('tools/list', {})
  const 名们 = (tools.result && tools.result.tools || []).map((t) => t.name)
  验('MCP 暴露 whale_recall 和 whale_remember', 名们.includes('whale_recall') && 名们.includes('whale_remember'), 名们.join(','))

  let 回 = await mcp.请求('tools/call', {
    name: 'whale_remember',
    arguments: { text: '甲卡写入口测试：蓝色海湾的苹果酒记在这里', importance: 0.8, scope: 'global' },
    _meta: { threadId: idA, callId: 'call-1', 'x-codex-turn-metadata': { turn_id: 'turn-1' } },
  })
  let w = 工具文(回)
  验('whale_remember 成功并回记下了', !w.isError && Boolean(w.text) && w.text.includes('记下了'), JSON.stringify(w))

  // 写进去的记在甲卡名下、在全局层、外部来源带 thread/turn/call
  const 存 = 后端.loadStore('session-codex:' + idA, true, { 工作区: 项目 })
  const 条 = (存.memories || []).find((m) => String(m.text || '').includes('甲卡写入口测试'))
  验('经写入口写进了全局层（能读到）', Boolean(条), (存.memories || []).map((m) => m.text).join(' | ').slice(0, 200))
  验('人设卡归属是甲卡', Boolean(条 && 条.人设卡 === 'A'), JSON.stringify(条 && { 人设卡: 条.人设卡 }))
  验('外部来源可追溯（codex:<线程>｜turn｜call）', Boolean(条 && String(条.外部来源 || '').includes('codex:' + idA) && String(条.外部来源 || '').includes('turn:turn-1') && String(条.外部来源 || '').includes('call:call-1')), String(条 && 条.外部来源))
  const 全局文件 = JSON.parse(fs.readFileSync(path.join(fish, '全局.json'), 'utf8'))
  验('全局.json 里那条也挂着甲卡', (全局文件.memories || []).some((m) => String(m.text || '').includes('甲卡写入口测试') && m.人设卡 === 'A'))

  // 跨卡读不到：乙卡会话 recall 同一句 → 没有
  const 乙读 = 工具文(await mcp.请求('tools/call', { name: 'whale_recall', arguments: { query: '蓝色海湾的苹果酒记在这里' }, _meta: { threadId: idB } }))
  验('乙卡会话查不到甲卡这条', !乙读.isError && !String(乙读.text || '').includes('甲卡写入口测试'), String(乙读.text || ''))

  // 同一调用重投：返回原结果、不强化、不再写盘；同号不同内容被拒
  const 前存 = fs.readFileSync(path.join(fish, '全局.json'), 'utf8')
  const 重投 = 工具文(await mcp.请求('tools/call', {
    name: 'whale_remember',
    arguments: { text: '甲卡写入口测试：蓝色海湾的苹果酒记在这里', importance: 0.8, scope: 'global' },
    _meta: { threadId: idA, callId: 'call-1', 'x-codex-turn-metadata': { turn_id: 'turn-1' } },
  }))
  验('同一调用重投：回原结果、不强化、不再写盘', !重投.isError && 重投.text === w.text && !重投.text.includes('更牢') && fs.readFileSync(path.join(fish, '全局.json'), 'utf8') === 前存, JSON.stringify(重投))
  const 串号 = 工具文(await mcp.请求('tools/call', {
    name: 'whale_remember',
    arguments: { text: '同一个调用号却换了内容', scope: 'global' },
    _meta: { threadId: idA, callId: 'call-1', 'x-codex-turn-metadata': { turn_id: 'turn-1' } },
  }))
  验('同一调用号不同内容被拒', 串号.isError && String(串号.text || '').includes('不同内容'), JSON.stringify(串号))

  // 不同调用号的真实 A→B→A 照常成立
  const 开关记 = async (text, callId) => 工具文(await mcp.请求('tools/call', {
    name: 'whale_remember',
    arguments: { text, importance: 0.8, scope: 'global', fact_key: '写入口.开关' },
    _meta: { threadId: idA, callId, 'x-codex-turn-metadata': { turn_id: 'turn-2' } },
  }))
  const 开1 = await 开关记('写入口开关：最初是打开的', 'sw-1')
  const 关2 = await 开关记('写入口开关：现在改成关闭了', 'sw-2')
  const 开3 = await 开关记('写入口开关：又改回打开了', 'sw-3')
  const 开关全 = JSON.parse(fs.readFileSync(path.join(fish, '全局.json'), 'utf8')).memories.filter((m) => m.事实键 === '写入口.开关')
  const 开关现 = 开关全.filter((m) => !m['已被取代'])
  验('不同调用号的 A→B→A 只留最后一条现值', !开1.isError && !关2.isError && !开3.isError && 开关现.length === 1 && String(开关现[0].text || '').includes('又改回打开了') && 开关全.length === 3, JSON.stringify({ 现: 开关现.map((x) => x.text), 全: 开关全.length }))

  // —— 同事实键更新：旧条标「已被取代」——
  回 = await mcp.请求('tools/call', {
    name: 'whale_remember',
    arguments: { text: '甲卡写入口测试：苹果酒其实在银色沙滩', importance: 0.8, scope: 'global', fact_key: '写入口.苹果酒', supersedes: 条 && 条.id, supersede_reason: '变更' },
    _meta: { threadId: idA },
  })
  w = 工具文(回)
  验('第二条事实键 remember 成功', !w.isError && String(w.text || '').includes('记下了'), JSON.stringify(w))
  const 存2 = 后端.loadStore('session-codex:' + idA, true, { 工作区: 项目 })
  const 旧 = (存2.memories || []).find((m) => String(m.text || '').includes('蓝色海湾的苹果酒记在这里'))
  const 新 = (存2.memories || []).find((m) => String(m.text || '').includes('苹果酒其实在银色沙滩'))
  验('同事实键新条记下了且旧条被标「已被取代」', Boolean(新 && 新.事实键 === '写入口.苹果酒' && 旧 && 旧['已被取代'] && String(旧['已被取代'].被谁) === String(新.id)), JSON.stringify({ 新: 新 && 新.id, 旧: 旧 && 旧['已被取代'] }))

  // —— region 层走显式工作区 ——
  回 = await mcp.请求('tools/call', {
    name: 'whale_remember',
    arguments: { text: '甲卡写入口区域测试：蓝色海湾的葡萄在项目里', importance: 0.5, scope: 'region' },
    _meta: { threadId: idA },
  })
  w = 工具文(回)
  验('scope=region 写成功（显式工作区生效）', !w.isError && String(w.text || '').includes('记下了'), JSON.stringify(w))
  const 区域库 = 后端.loadStore('session-codex:' + idA, true, { 工作区: 项目 })
  const 区条 = (区域库.memories || []).find((m) => String(m.text || '').includes('甲卡写入口区域测试'))
  验('区域那条在（读得到）', Boolean(区条), '')
  const 区文件 = path.join(fish, 'ws_' + 后端.工作区目录名(项目) + '.json')
  验('区域文件里也有那条且挂甲卡', fs.existsSync(区文件) && JSON.parse(fs.readFileSync(区文件, 'utf8')).memories.some((m) => String(m.text || '').includes('甲卡写入口区域测试') && m.人设卡 === 'A'))

  // —— 并发两条：服务端排队，都落盘 ——
  const [c1, c2] = await Promise.all([
    mcp.请求('tools/call', { name: 'whale_remember', arguments: { text: '并发写入一：蓝色海湾的第一条', importance: 0.5, scope: 'global' }, _meta: { threadId: idA } }),
    mcp.请求('tools/call', { name: 'whale_remember', arguments: { text: '并发写入二：蓝色海湾的第二条', importance: 0.5, scope: 'global' }, _meta: { threadId: idA } }),
  ])
  验('两条并发 remember 都回成功', !工具文(c1).isError && !工具文(c2).isError, JSON.stringify([工具文(c1), 工具文(c2)]))
  const 全局3 = JSON.parse(fs.readFileSync(path.join(fish, '全局.json'), 'utf8')).memories || []
  验('两条并发记忆都在（没互相覆盖）', 全局3.some((m) => String(m.text || '').includes('并发写入一')) && 全局3.some((m) => String(m.text || '').includes('并发写入二')))

  // —— DSH 没开：没有服务 → 明确暂不可写，且不偷偷建/写文件 ——
  const 别的 = path.join(家, '别的dsh')
  fs.mkdirSync(path.join(别的, 'emotion-memory'), { recursive: true })
  fs.writeFileSync(path.join(别的, 'emotion-memory', '.writer-token'), 'deadbeef', 'utf8')
  const 无 = await 写口.发写请求({ op: 'remember', harness: 'codex', threadId: idA, workspace: 项目, args: { text: '不该被写进去' } }, { 配置目录: 别的, 超时毫秒: 3000 })
  验('没有写入口时明确报暂不可写', 无.ok === false && /暂不可写/.test(String(无.error || '')), JSON.stringify(无))
  验('没有写入口时不写文件', !fs.existsSync(path.join(别的, 'fish-memory')))

  // 缺线程号 / 空 text
  w = 工具文(await mcp.请求('tools/call', { name: 'whale_remember', arguments: { text: '无主的记忆' } }))
  验('缺 threadId 时 whale_remember 报暂不可写', w.isError && String(w.text || '').includes('暂不可写'), JSON.stringify(w))

  mcp.child.kill()
} catch (e) {
  fail++
  console.log('✗ 测试抛错：' + ((e && e.stack) || e))
}

console.log(fail ? ('✗ ' + fail + ' 项没过 / 通过 ' + pass) : ('全过 ' + pass + ' 项'))
process.exitCode = fail ? 1 : 0
