// 测试：Claude Code 适配（2026-12-18 第八项）
//   ① 会话键 claude:<session_id> / session-claude:<id>；人设卡绑定 / 读桥 / 身份查询 / 写入口都认 claude；
//   ② 钩子：SessionStart 人设注入、UserPromptSubmit 记忆 + 身份摘要 + 暂存原话、Stop 只生成候选（和显式记下的事实核对）；
//   ③ 钩子写的「会话 ↔ 工作区」指针（MCP 拿不到 session_id，按 cwd 取最近会话；环境变量兜底；没指针不猜）；
//   ④ Claude MCP：工具表和 Codex 同一份；写工具经唯一写入口（harness=claude、操作号=claudecode/toolUseId 去重）；
//   ⑤ 绑定 CLI 认 claude:<id> / --claude。
import './_isolated.mjs'
import fs from 'node:fs'
import path from 'node:path'
import { spawn, spawnSync } from 'node:child_process'
import readline from 'node:readline'
import { fileURLToPath } from 'node:url'

const 根 = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const 家 = process.env.USERPROFILE
const dsh = process.env.DSH_HOME
const emo = path.join(dsh, 'emotion-memory')
const fish = path.join(dsh, 'fish-memory')
const 项目 = path.join(家, 'claude项目')
for (const d of [emo, fish, 项目]) fs.mkdirSync(d, { recursive: true })

const S = 'd1111111-1111-4111-8111-111111111111'
const S2 = 'd2222222-2222-4222-8222-222222222222'
const 人设卡档 = path.join(emo, '人设卡.json')
fs.writeFileSync(人设卡档, JSON.stringify({
  卡: [{ id: 'A', 名: '甲', 她是谁: '我是甲卡里的鲸鱼娘', '她是什么样的鱼': '胖尾巴', '她会如何说话': '', 补充: '' }, { id: 'B', 名: '乙' }],
  绑定: { ['claude:' + S]: 'A' },
}, null, 2), 'utf8')
fs.writeFileSync(path.join(emo, 'config.json'), JSON.stringify({
  外部落账候选: true, 外部落账模型: 'test/m', 主人名字: '主人', 记忆门槛: 0.05, 一次想起几条: 3, 半衰期天: 14,
}), 'utf8')

const 外部会话 = await import(new URL('../lib/外部会话.js', import.meta.url).href)
const 卡数据 = await import(new URL('../lib/卡数据.js', import.meta.url).href)
const 后端 = await import(new URL('../lib/记忆后端.js', import.meta.url).href)
const 候选账 = await import(new URL('../lib/候选账.js', import.meta.url).href)
const 待用 = await import(new URL('../lib/候选待用.js', import.meta.url).href)
const 写口 = await import(new URL('../lib/写入口.js', import.meta.url).href)
const plugin = await import(new URL('../lib/index.js', import.meta.url).href)

// 夹具：卡级身份数据（A 卡）
卡数据.写卡心情睡眠('A', {
  pad: { e: { P: 0.2, A: 0.1, D: 0.1 }, 词: '安心' }, self: { text: '克拉德会话里的心情', at: Date.now() }, energy: 70,
}, { 宿主: 'dsh', 会话: 'home' })
卡数据.写卡关系('A', { 小明: { 亲: 0.8, 敌: 0, 信: 0.7, 次: 3, 看法: '靠谱' } }, { 宿主: 'dsh', 会话: 'home' })

// 夹具：全局记忆（给 UserPromptSubmit 查记忆用）
const 库 = (memories) => ({ version: 2, policy: {}, traces: [], deleted: [], memories })
fs.writeFileSync(path.join(fish, '全局.json'), JSON.stringify(库([
  { id: 'g1', text: '主人说在克劳德代码里也要记住：苹果酒藏在红色峡谷', at: new Date().toISOString(), createdAt: new Date().toISOString(), importance: 0.8, 人设卡: 'A' },
])), 'utf8')

// 假模型（给 Stop 候选用）
const 模型回 = []
let 模型调用 = 0
const ctx = {
  get: (k) => (k === 'connection' ? { requestRejection: () => null } : null),
  webServer: { register() { return () => {} } },
  tools: { register() { return () => {} } },
  agents: { list: () => [], get: () => null },
  effect: (cb, title) => { if (!title || !title.includes('挂载注入')) cb() },
  on: () => {}, interval: () => {},
  llm: { async *stream() { 模型调用++; yield { type: 'text-delta', text: 模型回.shift() ?? '{"候选":[]}' } } },
}
plugin.apply(ctx)

let pass = 0, fail = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) pass++; else { fail++; console.log('✗ ' + 名 + '  ' + 详情) } }
const 睡 = (ms) => new Promise((r) => setTimeout(r, ms))
const 跑钩子 = (输入, 工作区 = 项目) => {
  const r = spawnSync(process.execPath, [path.join(根, 'bridge', 'claude-hook.mjs')], {
    input: JSON.stringify(输入), encoding: 'utf8', timeout: 15000, windowsHide: true, cwd: 工作区,
  })
  if (r.status !== 0) return { 崩: true, out: r.stdout, err: r.stderr }
  try { return { 崩: false, j: JSON.parse(r.stdout) } } catch { return { 崩: true, out: r.stdout, err: r.stderr } }
}
const 附文 = (h) => (h && !h.崩 && h.j && h.j.hookSpecificOutput ? String(h.j.hookSpecificOutput.additionalContext || '') : '')

function 开MCP(入口, cwd, env补 = {}) {
  return new Promise((resolve) => {
    const env = { ...process.env, ...env补 }
    if (!('CLAUDE_CODE_SESSION_ID' in env补)) delete env.CLAUDE_CODE_SESSION_ID
    if (!('CLAUDE_SESSION_ID' in env补)) delete env.CLAUDE_SESSION_ID
    const child = spawn(process.execPath, [path.join(根, 'bridge', 入口)], { cwd, env, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true })
    child.on('error', () => {})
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
const 工具文 = (r) => {
  try { return { text: String(r.result.content[0].text || ''), isError: Boolean(r.result.isError) } } catch { return { text: '', isError: true } }
}
const 调 = async (mcp, name, args, toolUseId = '') => {
  const params = { name, arguments: args || {} }
  if (toolUseId) params._meta = { 'claudecode/toolUseId': toolUseId }
  return 工具文(await mcp.请求('tools/call', params))
}
const 读候选 = () => 候选账.读候选账()
const 等候选 = async (找, 到 = 3000) => {
  const 起 = Date.now()
  while (Date.now() - 起 < 到) {
    const r = 读候选()
    if (r.ok) { const hit = Object.entries(r.账.候选).find(([k, v]) => 找(k, v)); if (hit) return hit }
    await 睡(80)
  }
  return null
}

let mcpS = null, mcp无 = null
try {
  // ── ① 会话键单元 ──
  const 键 = 外部会话.外部会话键('claude', S)
  验('claude 会话键：逻辑 claude:<id> / 后端 session-claude:<id>', 键.逻辑 === 'claude:' + S && 键.后端 === 'session-claude:' + S, JSON.stringify(键))
  验('codex 会话键不变', 外部会话.外部会话键('codex', 'abc').逻辑 === 'codex:abc' && 外部会话.外部会话键('codex', 'codex:abc').逻辑 === 'codex:abc')
  验('带 claude: 前缀的会话号也认', 外部会话.外部会话键('claude', 'claude:' + S).逻辑 === 'claude:' + S)

  // ── ② 指针单元 ──
  const 子 = path.join(项目, '子目录')
  fs.mkdirSync(子, { recursive: true })
  外部会话.记Claude指针(S, 项目)
  验('指针：按工作区取回同一个会话', 外部会话.取Claude会话(项目)?.会话号 === S)
  验('指针：子目录不猜（不再往上 / 往下套父子目录）', 外部会话.取Claude会话(子) === null)
  验('指针：别的工作区找不到（不猜）', 外部会话.取Claude会话(path.join(家, '别处')) === null)
  // 一个新会话盖掉同一个工作区的指针；旧的不能在别的工作区被认
  外部会话.记Claude指针(S2, 项目)
  验('指针：同一工作区取最近的会话', 外部会话.取Claude会话(项目)?.会话号 === S2)
  外部会话.记Claude指针(S, 项目) // 切回 S 给后面的钩子 / MCP 用

  // ── ③ 钩子：SessionStart ──
  const 起钩 = 跑钩子({ hook_event_name: 'SessionStart', session_id: S, cwd: 项目, source: 'startup' })
  验('SessionStart：注入绑定的人设卡', 附文(起钩).includes('我是甲卡里的鲸鱼娘') && 附文(起钩).includes('胖尾巴'), 附文(起钩).slice(0, 80))
  验('SessionStart 输出带 hookEventName', 起钩.j?.hookSpecificOutput?.hookEventName === 'SessionStart')
  const 起无卡 = 跑钩子({ hook_event_name: 'SessionStart', session_id: S2, cwd: 项目 })
  验('SessionStart：没绑卡的会话不注入', JSON.stringify(起无卡.j) === '{}', JSON.stringify(起无卡.j))
  const 起代理 = 跑钩子({ hook_event_name: 'SessionStart', session_id: S, cwd: 项目, agent_id: 'sub' })
  验('SessionStart：子代理不注入', JSON.stringify(起代理.j) === '{}')

  // ── ④ 钩子：UserPromptSubmit ──
  const 提钩 = 跑钩子({ hook_event_name: 'UserPromptSubmit', session_id: S, cwd: 项目, prompt: '苹果酒在哪来着' })
  const 提文 = 附文(提钩)
  验('UserPromptSubmit：注入记忆（历史记忆框 + 命中的那条）', 提文.includes('【历史记忆】') && 提文.includes('苹果酒藏在红色峡谷'), 提文.slice(0, 120))
  验('UserPromptSubmit：带【身份摘要】（心情 + 这一轮提到的人）', 提文.includes('【身份摘要】') && 提文.includes('克拉德会话里的心情'), 提文.slice(0, 200))
  验('UserPromptSubmit 顺手暂存了这轮用户原话（给 Stop）', 待用.取待用(S, '', { 宿主: 'claude' })?.话 === '苹果酒在哪来着')
  验('钩子把会话指到了这个工作区', 外部会话.取Claude会话(项目)?.会话号 === S)

  // ── ⑤ Claude MCP：按指针拿到会话，读卡级数据 ──
  await 睡(150)
  mcpS = await 开MCP('claude-mcp.mjs', 项目)
  const 清 = await mcpS.请求('tools/list', {})
  const 工具们 = (清.result && 清.result.tools) || []
  验('Claude MCP 和 Codex 共用同一份工具表（24 个，含 whale_daily_plan）', 工具们.length === 24, String(工具们.length))
  const 心 = await 调(mcpS, 'whale_mood', {})
  验('Claude MCP：按指针取会话，读到绑定卡的心情（心情 / 精力）', !心.isError && 心.text.includes('克拉德会话里的心情') && 心.text.includes('精力：约 70'), 心.text)
  const 关 = await 调(mcpS, 'whale_relation', { 名字: '小明' })
  验('Claude MCP：读到关系', !关.isError && 关.text.includes('小明') && 关.text.includes('靠谱'), 关.text)

  // ── ⑥ Claude MCP：写工具经唯一写入口（harness=claude；操作号=claudecode/toolUseId 去重） ──
  const 记 = await 调(mcpS, 'whale_remember', { text: '主人在 Claude Code 里说：以后用苹果酒祭海', importance: 0.7 }, 'toolu_r1')
  验('whale_remember（Claude）成功', !记.isError && 记.text.includes('记下了'), JSON.stringify(记))
  const 库路径 = 后端.库路径('session-claude:' + S)
  const 记档 = JSON.parse(fs.readFileSync(库路径, 'utf8')).memories
  const 新条 = 记档.find((m) => String(m.text).includes('苹果酒祭海'))
  验('记忆落在 session-claude 库、人设卡 A、外部来源带 claude 宿主 / turn / call', Boolean(新条 && 新条.人设卡 === 'A' && 新条.外部来源 === 'claude:' + S + '｜turn:claude｜call:toolu_r1'), JSON.stringify(新条 && { 卡: 新条.人设卡, 源: 新条.外部来源 }))
  const 记重 = await 调(mcpS, 'whale_remember', { text: '主人在 Claude Code 里说：以后用苹果酒祭海', importance: 0.7 }, 'toolu_r1')
  验('同一 toolUseId 重投：回原回执、不重复写', 记重.text === 记.text && JSON.parse(fs.readFileSync(库路径, 'utf8')).memories.filter((m) => String(m.text).includes('苹果酒祭海')).length === 1, 记重.text)
  const 记换 = await 调(mcpS, 'whale_remember', { text: '同一个调用号却换了内容' }, 'toolu_r1')
  验('同一 toolUseId 换内容：被拒', 记换.isError && 记换.text.includes('不同内容'), JSON.stringify(记换))

  const 心写 = await 调(mcpS, 'whale_mood_note', { text: '在 Claude Code 里的心情：海风很好' }, 'toolu_m1')
  验('whale_mood_note（Claude）成功', !心写.isError && 心写.text.includes('心情记下了'), JSON.stringify(心写))
  const 心档 = JSON.parse(fs.readFileSync(path.join(卡数据.卡数据目录('A'), '心情睡眠.json'), 'utf8'))
  验('卡级心情记上了 self（来源的会话是 claude:<id>、宿主 codex? → claude）', Boolean(心档.心情?.self?.text?.includes('海风很好') && 心档.来源?.self?.会话 === 'claude:' + S && 心档.来源?.self?.宿主 === 'claude'), JSON.stringify(心档.来源?.self))

  const 未写 = await 调(mcpS, 'whale_todo_write', { action: '加', 事: '和 Claude Code 一起把第 8 项测完' }, 'toolu_t1')
  验('whale_todo_write（Claude）成功', !未写.isError && 未写.text.includes('记下了'), JSON.stringify(未写))
  const 未书 = path.join(emo, '关系', '会话-claude~003A' + S + '.json')
  验('未了落在会话-claude~003A<id>.json（文件名转义 + 宿主）', fs.existsSync(未书) && JSON.parse(fs.readFileSync(未书, 'utf8')).未了?.[0]?.事 === '和 Claude Code 一起把第 8 项测完')
  const 未读 = await 调(mcpS, 'whale_todo', {})
  验('whale_todo 读得到', !未读.isError && 未读.text.includes('和 Claude Code 一起把第 8 项测完'), 未读.text)

  const 台写 = await 调(mcpS, 'whale_plan_write', { action: '加', 事: 'Claude 台面' }, 'toolu_p1')
  验('whale_plan_write（Claude）成功、落在 state 的 claude:<id> 里', !台写.isError && JSON.parse(fs.readFileSync(path.join(emo, 'state.json'), 'utf8')).sessions['claude:' + S]?.短期计划?.[0]?.事 === 'Claude 台面', JSON.stringify(台写) + ' ' + JSON.stringify(JSON.parse(fs.readFileSync(path.join(emo, 'state.json'), 'utf8')).sessions['claude:' + S] || null))

  // ── ⑦ 钩子：Stop 候选（只生成候选；和显式记下的那条核对：像的进略过） ──
  模型回.push(JSON.stringify({ 候选: [
    { 文本: '主人在 Claude Code 里说：以后用苹果酒祭海', 重要度: 0.7, 理由: '约定' },
    { 文本: '主人要把第 8 项 Claude Code 适配先测一遍', 重要度: 0.6, 理由: '计划' },
  ] }))
  const 停钩 = 跑钩子({ hook_event_name: 'Stop', session_id: S, cwd: 项目, stop_hook_active: false, last_assistant_message: '好的，苹果酒的事记下了，第 8 项也测过了。' })
  验('Stop 钩子输出 {}、没崩', !停钩.崩 && JSON.stringify(停钩.j) === '{}', String(停钩.out || 停钩.err))
  const 候选 = await 等候选((k, v) => v && v.宿主 === 'claude' && v.线程 === S)
  验('Stop（Claude）：候选账记下了这一轮', Boolean(候选), JSON.stringify(读候选().ok ? Object.keys(读候选().账.候选) : 读候选()))
  if (候选) {
    const [, 条] = 候选
    验('Stop（Claude）：和显式记下的那条像的进「略过」、新的一条留作候选', 条.略过.length === 1 && 条.略过[0].文本.includes('苹果酒祭海') && 条.候选们.length === 1 && 条.候选们[0].文本.includes('第 8 项 Claude Code 适配'), JSON.stringify(条))
    验('候选账的轮次是 claude 的哈希、模型是配置的、用户原话是暂存那句', String(条.轮次).startsWith('c') && 条.模型 === 'test/m' && String(条.用户).includes('苹果酒'), JSON.stringify({ 轮次: 条.轮次, 模型: 条.模型 }))
  }
  验('Stop 候选没往记忆库写东西（苹果酒祭海只 1 条）', JSON.parse(fs.readFileSync(库路径, 'utf8')).memories.filter((m) => String(m.text).includes('苹果酒祭海')).length === 1)
  const 停重 = 跑钩子({ hook_event_name: 'Stop', session_id: S, cwd: 项目, stop_hook_active: false, last_assistant_message: '好的，苹果酒的事记下了，第 8 项也测过了。' })
  await 睡(400)
  验('同一轮 Stop 重投：不重调模型（回原回执）', 模型调用 === 1, String(模型调用))
  const 停空 = 跑钩子({ hook_event_name: 'Stop', session_id: S, cwd: 项目, stop_hook_active: false, last_assistant_message: '' })
  const 停活 = 跑钩子({ hook_event_name: 'Stop', session_id: S, cwd: 项目, stop_hook_active: true, last_assistant_message: '还在干活的一轮' })
  const 停代 = 跑钩子({ hook_event_name: 'Stop', session_id: S, cwd: 项目, agent_id: 'sub', last_assistant_message: '子代理的话' })
  await 睡(300)
  验('空正文 / stop_hook_active / 子代理：都不生成、不调模型', 模型调用 === 1 && !停空.崩 && !停活.崩 && !停代.崩, String(模型调用))

  // ── ⑧ 没指针 / 没环境变量：Claude MCP 不猜会话 ──
  fs.mkdirSync(path.join(家, '别处'), { recursive: true })
  mcp无 = await 开MCP('claude-mcp.mjs', path.join(家, '别处'), {})
  const 无 = await 调(mcp无, 'whale_mood', {})
  验('没指针的 Claude MCP：明确说找不到会话（不猜一个）', 无.isError && 无.text.includes('找不到这个 Claude Code 会话'), 无.text)

  // ── ⑨ 环境变量兜底 ──
  const 环 = await 开MCP('claude-mcp.mjs', path.join(家, '别处'), { CLAUDE_CODE_SESSION_ID: S })
  const 环心 = await 调(环, 'whale_mood', {})
  验('环境变量 CLAUDE_CODE_SESSION_ID 兜底', !环心.isError && 环心.text.includes('海风很好'), 环心.text)
  try { 环.child.kill() } catch { /* ignore */ }

  // ── ⑩ 绑定 CLI 认 claude ──
  const 跑CLI = (args) => new Promise((resolve) => {
    const child = spawn(process.execPath, [path.join(根, 'bridge', 'whale-bind.mjs'), ...args], { env: process.env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true })
    let out = ''; let err = ''
    child.stdout.setEncoding('utf8'); child.stderr.setEncoding('utf8')
    child.stdout.on('data', (c) => { out += c }); child.stderr.on('data', (c) => { err += c })
    const t = setTimeout(() => { try { child.kill() } catch { /* ignore */ } }, 25000)
    child.on('close', (status) => { clearTimeout(t); resolve({ stdout: out, stderr: err, status }) })
    child.on('error', (e) => { clearTimeout(t); resolve({ stdout: out, stderr: err + String(e && e.message), status: null }) })
  })
  const 绑 = await 跑CLI(['bind', S2, '甲', '--claude', '--json'])
  let 绑j = null; try { 绑j = JSON.parse(绑.stdout) } catch { /* ignore */ }
  验('whale-bind bind --claude 成功（键 claude:<id>）', Boolean(绑j && 绑j.ok && 绑j.键 === 'claude:' + S2 && 绑j.宿主 === 'claude'), 绑.stdout + 绑.stderr + ' status=' + 绑.status + ' err=' + (绑.error && 绑.error.message))
  const 卡档 = JSON.parse(fs.readFileSync(人设卡档, 'utf8'))
  验('人设卡.json 里绑定键是 claude:<id>', 卡档.绑定['claude:' + S2] === 'A', JSON.stringify(卡档.绑定))
  const 列 = await 跑CLI(['list', '--json'])
  let 列j = null; try { 列j = JSON.parse(列.stdout) } catch { /* ignore */ }
  验('list 里能看出 claude 宿主', Boolean(列j && 列j.ok && 列j.绑定.some((b) => b.宿主 === 'claude' && b.线程 === S2)), 列.stdout.slice(0, 200))
  const 解 = await 跑CLI(['unbind', 'claude:' + S2, '--json'])
  let 解j = null; try { 解j = JSON.parse(解.stdout) } catch { /* ignore */ }
  验('whale-bind unbind claude:<id> 成功', Boolean(解j && 解j.ok && 解j.键 === 'claude:' + S2), 解.stdout + 解.stderr)
} catch (e) {
  fail++
  console.log('✗ 测试抛错：' + ((e && e.stack) || e))
}
try { if (mcpS) mcpS.child.kill() } catch { /* ignore */ }
try { if (mcp无) mcp无.child.kill() } catch { /* ignore */ }

console.log(fail ? ('✗ ' + fail + ' 项没过 / 通过 ' + pass) : ('全过 ' + pass + ' 项'))
process.exitCode = fail ? 1 : 0
