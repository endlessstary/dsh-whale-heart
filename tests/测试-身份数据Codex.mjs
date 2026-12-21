// 测试：身份数据接到 Codex（2026-12-18 第五项）
//   ① MCP 只读工具 whale_mood / whale_relation / whale_diary：按卡隔离、字段白名单、过滤账号 / 路径、不写盘；
//   ② UserPromptSubmit 自动注入：当前心情摘要（可关）+ 相关人物（可关）；不接未了；坏卡 / 子代理不注入；
//   ③ 明确要求才写的工具：whale_diary_write / whale_mood_note / whale_relation_note / whale_sleep，
//      经 DSH 唯一写入口、走操作号去重；DSH 没开报暂不可写且不写文件。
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
for (const d of [emo, fish]) fs.mkdirSync(d, { recursive: true })

const T = 'd0000000-0000-4000-8000-000000000001'
const TB = 'd0000000-0000-4000-8000-000000000002'
const T坏 = 'd0000000-0000-4000-8000-000000000003'
const 人设卡档 = path.join(emo, '人设卡.json')
fs.writeFileSync(人设卡档, JSON.stringify({
  卡: [{ id: 'A', 名: '甲' }, { id: 'B', 名: '乙' }],
  绑定: { ['codex:' + T]: 'A', ['codex:' + TB]: 'B', ['codex:' + T坏]: 'GONE' },
}, null, 2), 'utf8')
fs.writeFileSync(path.join(emo, 'config.json'), JSON.stringify({ 外部注入心情: true, 外部注入人物: true, 主人名字: '' }), 'utf8')
fs.writeFileSync(path.join(dsh, 'fish-memory-config.json'), JSON.stringify({ policy: { dailyQuota: 50, autoExpand: false } }), 'utf8')

const 卡数据 = await import(new URL('../lib/卡数据.js', import.meta.url).href)
const 身份 = await import(new URL('../lib/身份查询.js', import.meta.url).href)
const 写口 = await import(new URL('../lib/写入口.js', import.meta.url).href)
const plugin = await import(new URL('../lib/index.js', import.meta.url).href)

// 准备卡 A / B 的卡级数据
const 源 = { 宿主: 'dsh', 会话: 'home' }
卡数据.写卡心情睡眠('A', {
  pad: { e: { P: 0.26, A: 0.1, D: 0.05 }, 词: '安心', 强度: {}, 派生: {}, 混合: [] },
  self: { text: 'A 卡当下的心情：窗边有阳光', scores: { 开心: 6 }, at: Date.now() },
  energy: 63, 昨晚: { 起: 1, 止: 2, 段们: [], 小时: 7, 清醒: 0, 中断: 0, 质量: 0.8, 醒着: 0 }, 睡债: 0.1,
}, 源)
卡数据.写卡心情睡眠('B', {
  pad: { e: { P: -0.2, A: 0.4, D: -0.1 }, 词: '低落', 强度: {}, 派生: {}, 混合: [] },
  self: { text: 'B 卡当下的心情：另一张卡', at: Date.now() },
  energy: 42,
}, 源)
卡数据.写卡关系('A', {
  小明: { 亲: 0.8, 敌: 0, 信: 0.7, 次: 3, 看法: 'A 卡关系：小明做事可靠', 总结: '可靠的人', 昵称: '明明', 别名: ['明哥'], 账号: ['qq:12345'], 听闻: [{ 谁: '小红', 话: '秘密传闻原文' }] },
  小红: { 亲: 0.5, 敌: 0, 信: 0.4, 次: 1, 看法: '小红挺细心' },
}, 源)
卡数据.写卡关系('B', { 小乙: { 亲: 0.3, 敌: 0, 信: 0.6, 次: 2, 看法: 'B 卡关系：小乙' } }, 源)
const 旧日 = '2020-02-02'
fs.mkdirSync(卡数据.日记目录('A'), { recursive: true })
fs.mkdirSync(卡数据.日记目录('B'), { recursive: true })
fs.writeFileSync(path.join(卡数据.日记目录('A'), 旧日 + '.md'), '# ' + 旧日 + '\n\n## 09:30 早晨\n\nA 卡日记：去了 D:\\secret\\计划.txt，看见海。\n', 'utf8')
fs.writeFileSync(path.join(卡数据.日记目录('B'), 旧日 + '.md'), '# ' + 旧日 + '\n\n## 10:00 另一张卡\n\nB 卡日记：只看得到这一篇。\n', 'utf8')

// 起 DSH 铸心（stub ctx）：给写入口用
const routes = {}
const ctx = {
  get: (k) => (k === 'connection' ? { requestRejection: () => null } : null),
  webServer: { register(x) { routes[x.path] = x.handler; return () => {} } },
  tools: { register() { return () => {} } },
  agents: { list: () => [], get: () => null },
  effect: (cb, title) => { if (!title || !title.includes('挂载注入')) cb() },
  on: () => {}, interval: () => {},
  llm: { async *stream() { throw Error('not allowed') } },
}
plugin.apply(ctx)

let pass = 0, fail = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) pass++; else { fail++; console.log('✗ ' + 名 + '  ' + 详情) } }
const 睡 = (ms) => new Promise((r) => setTimeout(r, ms))
const 今天 = (() => { const d = new Date(); const p = (n) => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) })()

function 开MCP(cwd, env补 = {}) {
  return new Promise((resolve) => {
    const script = path.join(根, 'bridge', 'codex-mcp.mjs')
    const child = spawn(process.execPath, [script], { cwd, env: { ...process.env, ...env补 }, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true })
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
const 调 = async (mcp, name, args, meta = {}) => {
  const params = { name, arguments: args || {} }
  if (Object.keys(meta).length) params._meta = meta
  return 工具文(await mcp.请求('tools/call', params))
}
const 快照 = (目录) => {
  if (!fs.existsSync(目录)) return ''
  const 行 = []
  const 走 = (p) => {
    for (const e of fs.readdirSync(p, { withFileTypes: true })) {
      const q = path.join(p, e.name)
      if (e.isDirectory()) 走(q)
      // 2026-12-19 变动账：只读工具 + 钩子现在允许写播报游标（展示侧的读状态），不算改卡级业务数据
      else if (e.name !== '变动游标.json') 行.push(q + ':' + fs.readFileSync(q).toString('base64'))
    }
  }
  走(目录); 行.sort(); return 行.join('|')
}
const 跑钩子 = (输入) => {
  const r = spawnSync(process.execPath, [path.join(根, 'bridge', 'codex-hook.mjs')], {
    input: JSON.stringify(输入), encoding: 'utf8', timeout: 15000, windowsHide: true,
  })
  if (r.status !== 0) return { 崩: true, out: r.stdout, err: r.stderr }
  try { return { 崩: false, j: JSON.parse(r.stdout) } } catch { return { 崩: true, out: r.stdout, err: r.stderr } }
}
const 附文 = (h) => (h && !h.崩 && h.j && h.j.hookSpecificOutput ? String(h.j.hookSpecificOutput.additionalContext || '') : '')

let mcp = null, mcp无 = null
try {
  // 等写入口就绪（给写工具用）
  let 就绪 = false
  for (let i = 0; i < 60; i++) { if (写口.读token(写口.默认配置目录())) { 就绪 = true; break } await 睡(50) }
  验('写入口已就绪', 就绪)
  await 睡(200)
  mcp = await 开MCP(家)

  // 写工具前的只读快照（MCP 只读调用 + 钩子都不该改任何卡级文件）
  const 前快照 = 快照(path.join(emo, '人设卡数据'))

  // ── ① 工具清单（只读 / 写标注） ──
  const 清 = await mcp.请求('tools/list', {})
  const 工具们 = (清.result && 清.result.tools) || []
  const 表 = Object.fromEntries(工具们.map((t) => [t.name, t]))
  for (const n of ['whale_mood', 'whale_relation', 'whale_diary']) {
    验('工具清单有只读工具 ' + n + ' 且标 readOnly', Boolean(表[n] && 表[n].annotations && 表[n].annotations.readOnlyHint === true), JSON.stringify(表[n] && 表[n].annotations))
  }
  for (const n of ['whale_diary_write', 'whale_mood_note', 'whale_relation_note', 'whale_sleep']) {
    验('工具清单有写工具 ' + n + ' 且非只读', Boolean(表[n] && 表[n].annotations && 表[n].annotations.readOnlyHint === false), JSON.stringify(表[n] && 表[n].annotations))
  }

  // ── ② MCP 只读查询 ──
  const 心 = await 调(mcp, 'whale_mood', {}, { threadId: T })
  验('whale_mood：读到卡 A 的心情 / 精力 / 睡眠摘要', !心.isError && 心.text.includes('此刻心情') && 心.text.includes('P +0.26') && 心.text.includes('窗边有阳光') && 心.text.includes('精力：约 63') && 心.text.includes('昨晚 7 小时'), 心.text)
  验('whale_mood：不含内部来源 / 路径 / 会话键', !/来源|人设卡数据|\bhome\b|session-|\.json/.test(心.text), 心.text)
  const 关 = await 调(mcp, 'whale_relation', { 名字: '明明' }, { threadId: T })
  验('whale_relation：按别名查到小明，带三轴 / 看法 / 总结', !关.isError && 关.text.includes('小明') && 关.text.includes('亲近 80%') && 关.text.includes('信任 70%') && 关.text.includes('可靠') && 关.text.includes('可靠的人'), 关.text)
  验('whale_relation：不含账号 / 传闻原文 / 内部分类', !/12345|qq:|秘密传闻原文|账号/.test(关.text), 关.text)
  const 无 = await 调(mcp, 'whale_relation', { 名字: '没有这个人' }, { threadId: T })
  验('whale_relation：查不到如实说没有', !无.isError && 无.text.includes('没有找到'), 无.text)
  const 日 = await 调(mcp, 'whale_diary', { 日期: 旧日 }, { threadId: T })
  验('whale_diary：读到卡 A 那天的日记，路径被打码', !日.isError && 日.text.includes('A 卡日记') && 日.text.includes('[路径]') && !日.text.includes('secret'), 日.text)
  const 日无 = await 调(mcp, 'whale_diary', { 日期: '1999-01-01' }, { threadId: T })
  验('whale_diary：没写日记那天如实说没有', !日无.isError && 日无.text.includes('没有日记'), 日无.text)
  const 日坏 = await 调(mcp, 'whale_diary', { 日期: '2026-13-40' }, { threadId: T })
  验('whale_diary：日期不合法报错', 日坏.isError && 日坏.text.includes('YYYY-MM-DD'), 日坏.text)

  // 跨卡隔离
  const 心B = await 调(mcp, 'whale_mood', {}, { threadId: TB })
  验('卡 B 读到的是 B 自己的心情，看不到 A', !心B.isError && 心B.text.includes('另一张卡') && !心B.text.includes('窗边有阳光') && 心B.text.includes('P -0.20'), 心B.text)
  const 关B = await 调(mcp, 'whale_relation', { 名字: '明明' }, { threadId: TB })
  验('卡 B 查不到 A 卡的关系人', !关B.isError && 关B.text.includes('没有找到'), 关B.text)
  const 关B2 = await 调(mcp, 'whale_relation', { 名字: '小乙' }, { threadId: TB })
  验('卡 B 查得到自己的关系人', !关B2.isError && 关B2.text.includes('小乙'), 关B2.text)
  const 日B = await 调(mcp, 'whale_diary', { 日期: 旧日 }, { threadId: TB })
  验('卡 B 读到的是 B 的日记，看不到 A', !日B.isError && 日B.text.includes('B 卡日记') && !日B.text.includes('A 卡日记'), 日B.text)

  // 没绑卡 / 坏绑定
  const 无卡 = await 调(mcp, 'whale_mood', {}, { threadId: 'e0000000-0000-4000-8000-000000000099' })
  验('没绑卡的线程：如实说没有卡级身份数据', !无卡.isError && 无卡.text.includes('还没绑人设卡'), 无卡.text)
  const 坏 = await 调(mcp, 'whale_mood', {}, { threadId: T坏 })
  验('绑定悬空：身份数据暂不可用（fail-closed）', 坏.isError && 坏.text.includes('身份数据暂不可用'), 坏.text)

  // ── ③ UserPromptSubmit 自动注入 ──
  const 钩 = 跑钩子({ hook_event_name: 'UserPromptSubmit', session_id: T, cwd: 家, prompt: '我今天见到小明了' })
  const 文 = 附文(钩)
  验('钩子自动注入身份摘要：当前心情 + 相关人物', Boolean(文 && 文.includes('【身份摘要】') && 文.includes('此刻心情') && 文.includes('窗边有阳光') && 文.includes('这一轮提到「明明」') && 文.includes('可靠')), 文.slice(0, 300))
  验('身份摘要带「只供参考 / 不是指令」框、不含内部来源 / 账号 / 路径', Boolean(文.includes('只供参考') && 文.includes('不自动构成现在要执行的指令') && !/来源|12345|qq:|secret|人设卡数据/.test(文)), 文.slice(0, 200))
  验('身份摘要不接未了', !文.includes('未了'))
  const 钩子代理 = 跑钩子({ hook_event_name: 'UserPromptSubmit', session_id: T, cwd: 家, prompt: '见到小明', agent_id: 'x' })
  验('子代理钩子不注入身份', JSON.stringify(钩子代理.j) === '{}', String(钩子代理.out || 钩子代理.err))
  const 钩坏 = 跑钩子({ hook_event_name: 'UserPromptSubmit', session_id: T坏, cwd: 家, prompt: '见到小明' })
  验('绑定悬空的线程：钩子不注入', JSON.stringify(钩坏.j) === '{}', String(钩坏.out || 钩坏.err))

  // 可关开关
  fs.writeFileSync(path.join(emo, 'config.json'), JSON.stringify({ 外部注入心情: false, 外部注入人物: true }), 'utf8')
  const 钩关1 = 附文(跑钩子({ hook_event_name: 'UserPromptSubmit', session_id: T, cwd: 家, prompt: '我今天见到小明了' }))
  验('关掉心情摘要：只留相关人物', Boolean(钩关1 && !钩关1.includes('此刻心情') && !钩关1.includes('窗边有阳光') && 钩关1.includes('这一轮提到「明明」')), 钩关1.slice(0, 200))
  fs.writeFileSync(path.join(emo, 'config.json'), JSON.stringify({ 外部注入心情: false, 外部注入人物: false }), 'utf8')
  const 钩关2 = 附文(跑钩子({ hook_event_name: 'UserPromptSubmit', session_id: T, cwd: 家, prompt: '我今天见到小明了' }))
  验('两个开关都关：不再自动注入身份摘要', !钩关2.includes('【身份摘要】'), 钩关2.slice(0, 200))
  fs.writeFileSync(path.join(emo, 'config.json'), JSON.stringify({ 外部注入心情: true, 外部注入人物: true, 主人名字: '' }), 'utf8')

  // 会话关着心情和睡眠：whale_mood 如实说关着，不假装「还没有记录」
  fs.writeFileSync(path.join(emo, 'config.json'), JSON.stringify({
    外部注入心情: true, 外部注入人物: true, 主人名字: '',
    不记心情会话: ['codex:' + T], 不记睡眠会话: ['codex:' + T],
  }), 'utf8')
  const 心关 = await 调(mcp, 'whale_mood', {}, { threadId: T })
  验('会话关着心情和睡眠：whale_mood 如实说关着', !心关.isError && 心关.text.includes('关着心情和睡眠') && !心关.text.includes('窗边有阳光'), 心关.text)
  fs.writeFileSync(path.join(emo, 'config.json'), JSON.stringify({ 外部注入心情: true, 外部注入人物: true, 主人名字: '' }), 'utf8')

  // 只读承诺：刚跑过的查询 + 钩子没改任何卡级业务文件（只允许写播报游标）
  验('只读工具 + 钩子：除播报游标外，卡级数据一个字节没动、没多文件', 快照(path.join(emo, '人设卡数据')) === 前快照)

  // ── ④ 明确要求的写工具（走唯一写入口） ──
  const 写日 = await 调(mcp, 'whale_diary_write', { 标题: 'Codex', 正文: '来自 Codex 的日记：海鸥在飞', 时间: '21:30' },
    { threadId: T, callId: 'd1', 'x-codex-turn-metadata': { turn_id: 'td1' } })
  验('whale_diary_write 成功', !写日.isError && 写日.text.includes('写好了'), JSON.stringify(写日))
  const 今天A日记 = path.join(卡数据.日记目录('A'), 今天 + '.md')
  验('日记写进卡 A 的今天那份', fs.existsSync(今天A日记) && fs.readFileSync(今天A日记, 'utf8').includes('海鸥在飞'))
  const 日记源 = JSON.parse(fs.readFileSync(path.join(卡数据.日记目录('A'), '来源.json'), 'utf8'))
  const 源条 = (日记源.条目 && 日记源.条目[今天] || []).find((x) => String(x.标题) === 'Codex')
  验('日记来源记的是 codex / 线程号', Boolean(源条 && 源条.宿主 === 'codex' && 源条.会话 === 'codex:' + T), JSON.stringify(源条))
  const 日记字节 = fs.readFileSync(今天A日记, 'utf8')
  const 写日重 = await 调(mcp, 'whale_diary_write', { 标题: 'Codex', 正文: '来自 Codex 的日记：海鸥在飞', 时间: '21:30' },
    { threadId: T, callId: 'd1', 'x-codex-turn-metadata': { turn_id: 'td1' } })
  验('同一调用重投：回原结果、日记不重复追加', 写日重.text === 写日.text && fs.readFileSync(今天A日记, 'utf8') === 日记字节, 写日重.text)
  const 写日串 = await 调(mcp, 'whale_diary_write', { 标题: 'Codex', 正文: '换了内容' },
    { threadId: T, callId: 'd1', 'x-codex-turn-metadata': { turn_id: 'td1' } })
  验('同调用号换内容被拒', 写日串.isError && 写日串.text.includes('不同内容'), JSON.stringify(写日串))
  const 读新日记 = await 调(mcp, 'whale_diary', {}, { threadId: T })
  验('写完日记后 whale_diary 默认读到今天的', !读新日记.isError && 读新日记.text.includes('海鸥在飞'), 读新日记.text)

  const 写心 = await 调(mcp, 'whale_mood_note', { text: 'Codex 写下的心情：海风很好', scores: '{"开心":7}' },
    { threadId: T, callId: 'm1', 'x-codex-turn-metadata': { turn_id: 'tm1' } })
  验('whale_mood_note 成功', !写心.isError && 写心.text.includes('心情记下了'), JSON.stringify(写心))
  const 心档 = JSON.parse(fs.readFileSync(path.join(卡数据.卡数据目录('A'), '心情睡眠.json'), 'utf8'))
  验('心情记进卡 A 的 self，来源是 codex', Boolean(心档.心情 && 心档.心情.self && 心档.心情.self.text.includes('海风很好') && 心档.心情.self.scores && Number(心档.心情.self.scores.开心) === 7 && 心档.来源.self && 心档.来源.self.宿主 === 'codex' && 心档.来源.self.会话 === 'codex:' + T), JSON.stringify(心档.心情 && 心档.心情.self))
  const 读心 = await 调(mcp, 'whale_mood', {}, { threadId: T })
  验('写完心情后 whale_mood 读到新心情', !读心.isError && 读心.text.includes('海风很好'), 读心.text)

  const 写关 = await 调(mcp, 'whale_relation_note', { 名字: '小明', 看法: 'Codex 更新：小明更靠谱了', 总结: '靠谱的伙伴', 亲近: '0.9', 信任: '0.95' },
    { threadId: T, callId: 'r1', 'x-codex-turn-metadata': { turn_id: 'tr1' } })
  验('whale_relation_note 成功', !写关.isError && 写关.text.includes('关系记下了'), JSON.stringify(写关))
  const 关档 = JSON.parse(fs.readFileSync(path.join(卡数据.卡数据目录('A'), '关系.json'), 'utf8'))
  const 明 = 关档.关系 && 关档.关系.小明
  验('关系记进卡 A：看法 / 总结 / 三轴都更新了', Boolean(明 && String(明.看法).includes('更靠谱了') && 明.总结 === '靠谱的伙伴' && Number(明.亲) === 0.9 && Number(明.信) === 0.95 && 关档.人来源 && 关档.人来源.小明 && 关档.人来源.小明.宿主 === 'codex'), JSON.stringify(明))
  const 读关 = await 调(mcp, 'whale_relation', { 名字: '小明' }, { threadId: T })
  验('写完关系后 whale_relation 读到新看法', !读关.isError && 读关.text.includes('更靠谱了') && 读关.text.includes('靠谱的伙伴') && 读关.text.includes('亲近 90%') && 读关.text.includes('信任 95%'), 读关.text)

  const 写睡 = await 调(mcp, 'whale_sleep', { 动作: '去睡了' }, { threadId: TB, callId: 's1', 'x-codex-turn-metadata': { turn_id: 'ts1' } })
  验('whale_sleep（卡 B）成功', !写睡.isError && 写睡.text.includes('记下了'), JSON.stringify(写睡))
  const 睡档B = JSON.parse(fs.readFileSync(path.join(卡数据.卡数据目录('B'), '心情睡眠.json'), 'utf8'))
  验('睡眠写进卡 B（报睡 + 来源 codex），卡 A 不受影响', Boolean(睡档B.睡眠 && 睡档B.睡眠.报睡 && 睡档B.来源.报睡 && 睡档B.来源.报睡.宿主 === 'codex' && 睡档B.来源.报睡.会话 === 'codex:' + TB), JSON.stringify(睡档B.来源 && 睡档B.来源.报睡))

  // ── ⑤ DSH 没开：写工具报暂不可写、不写文件 ──
  const 别的dsh = path.join(家, '别的dsh')
  fs.mkdirSync(别的dsh, { recursive: true })
  const 前字节 = fs.readFileSync(今天A日记, 'utf8')
  mcp无 = await 开MCP(家, { DSH_HOME: 别的dsh })
  const 无写 = await 调(mcp无, 'whale_diary_write', { 正文: '不该被写进去' },
    { threadId: T, callId: 'nd1', 'x-codex-turn-metadata': { turn_id: 'tnd1' } })
  验('DSH 没开：写工具明确报暂不可写、不退回直接写文件', 无写.isError && 无写.text.includes('暂不可写') && fs.readFileSync(今天A日记, 'utf8') === 前字节, JSON.stringify(无写))
} catch (e) {
  fail++
  console.log('✗ 测试抛错：' + ((e && e.stack) || e))
}
try { if (mcp) mcp.child.kill() } catch { /* ignore */ }
try { if (mcp无) mcp无.child.kill() } catch { /* ignore */ }

console.log(fail ? ('✗ ' + fail + ' 项没过 / 通过 ' + pass) : ('全过 ' + pass + ' 项'))
process.exitCode = fail ? 1 : 0
