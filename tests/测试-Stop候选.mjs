// 测试：Stop 落账候选 / Stop 去重（2026-12-18 第七项）
//   ① UserPromptSubmit 暂存这一轮用户原话（缺轮次号不存）；Stop 把「用户原话 + 助手最后的话」发给写入口 op=stop_candidates；
//   ② 只生成候选（外部落账候选.json），不动记忆库 / 卡级数据；
//   ③ 与该轮显式记下的事实核对（外部来源 codex:<线程>｜turn:<轮次>）：像的记进「略过」，不当候选；
//   ④ 空正文 / stop_hook_active / 子代理 / 缺轮次号 / 缺用户原话 → 不生成；
//   ⑤ 同一轮 Stop 重投（相同内容）回原回执、不重调模型；同轮不同内容被拒；关掉 外部落账候选 不生成；
//   ⑥ 候选账坏了不覆盖（报错），候选账只留最近 200 轮。
import './_isolated.mjs'
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const 根 = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const 家 = process.env.USERPROFILE
const dsh = process.env.DSH_HOME
const emo = path.join(dsh, 'emotion-memory')
const fish = path.join(dsh, 'fish-memory')
for (const d of [emo, fish]) fs.mkdirSync(d, { recursive: true })

const T = 'a0000000-0000-4000-8000-000000000001'
fs.writeFileSync(path.join(emo, '人设卡.json'), JSON.stringify({ 卡: [{ id: 'A', 名: '甲' }], 绑定: { ['codex:' + T]: 'A' } }, null, 2), 'utf8')
const 写配 = (额外 = {}) => fs.writeFileSync(path.join(emo, 'config.json'), JSON.stringify({ 外部落账候选: true, 外部落账模型: 'test/m', 主人名字: '', ...额外 }), 'utf8')
写配()

const 后端 = await import(new URL('../lib/记忆后端.js', import.meta.url).href)
const 候选账 = await import(new URL('../lib/候选账.js', import.meta.url).href)
const 待用 = await import(new URL('../lib/候选待用.js', import.meta.url).href)
const 写口 = await import(new URL('../lib/写入口.js', import.meta.url).href)
const plugin = await import(new URL('../lib/index.js', import.meta.url).href)

// 这一轮显式记下的那条（外部来源带 turn:t1）；另一条是别的轮次的不该被核对上
const 显式文 = '以后 DSH / 插件改完由主人自己重启，不要替他自动安排重启'
const 记 = (id, text, turn) => ({
  id, text, at: new Date().toISOString(), createdAt: new Date().toISOString(), importance: 0.8, 人设卡: 'A',
  ...(turn ? { 外部来源: 'codex:' + T + '｜turn:' + turn + '｜call:c1' } : {}),
})
fs.writeFileSync(后端.库路径('session-codex:' + T), JSON.stringify({
  version: 2, policy: {}, traces: [], deleted: [],
  memories: [记('mExp', 显式文, 't1'), 记('mOld', '上一轮显式记下的别的事', 't0')],
}, null, 2), 'utf8')

// 假模型：按顺序吐出队列里的回答；记调用次数
const 模型回 = []
let 模型调用 = 0
const ctx = {
  get: (k) => (k === 'connection' ? { requestRejection: () => null } : null),
  webServer: { register(x) { return () => {} } },
  tools: { register() { return () => {} } },
  agents: { list: () => [], get: () => null },
  effect: (cb, title) => { if (!title || !title.includes('挂载注入')) cb() },
  on: () => {}, interval: () => {},
  llm: {
    async *stream() {
      模型调用++
      const 文 = 模型回.shift() ?? '{"候选":[]}'
      yield { type: 'text-delta', text: 文 }
    },
  },
}
plugin.apply(ctx)

let pass = 0, fail = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) pass++; else { fail++; console.log('✗ ' + 名 + '  ' + 详情) } }
const 睡 = (ms) => new Promise((r) => setTimeout(r, ms))
const 跑钩子 = (输入) => {
  const r = spawnSync(process.execPath, [path.join(根, 'bridge', 'codex-hook.mjs')], {
    input: JSON.stringify(输入), encoding: 'utf8', timeout: 15000, windowsHide: true,
  })
  if (r.status !== 0) return { 崩: true, out: r.stdout, err: r.stderr }
  try { return { 崩: false, j: JSON.parse(r.stdout) } } catch { return { 崩: true, out: r.stdout, err: r.stderr } }
}
const 提 = (turn, prompt) => 跑钩子({ hook_event_name: 'UserPromptSubmit', session_id: T, turn_id: turn, prompt, cwd: 家, model: 'x', permission_mode: 'default', transcript_path: null })
const 停 = (turn, last, 额外 = {}) => 跑钩子({
  hook_event_name: 'Stop', session_id: T, turn_id: turn, last_assistant_message: last, cwd: 家,
  model: 'x', permission_mode: 'default', stop_hook_active: false, transcript_path: null, ...额外,
})
const 读候选 = () => 候选账.读候选账()
const 等候选 = async (键, 到 = 3000) => {
  const 起 = Date.now()
  while (Date.now() - 起 < 到) {
    const r = 读候选()
    if (r.ok && r.账.候选[键]) return r.账.候选[键]
    await 睡(80)
  }
  return null
}
const 快照 = (目录) => {
  if (!fs.existsSync(目录)) return ''
  const 行 = []
  const 走 = (p) => {
    for (const e of fs.readdirSync(p, { withFileTypes: true })) {
      const q = path.join(p, e.name)
      if (fs.lstatSync(q).isSymbolicLink()) continue
      if (fs.statSync(q).isDirectory()) 走(q)
      // 2026-12-19 变动账：钩子允许写播报游标（展示侧读状态），不算动卡级业务数据
      else if (e.name !== '变动游标.json') 行.push(q + ':' + fs.readFileSync(q).toString('base64'))
    }
  }
  走(目录); 行.sort(); return 行.join('|')
}
const 库前 = fs.readFileSync(后端.库路径('session-codex:' + T), 'utf8')
const 卡前 = 快照(path.join(emo, '人设卡数据'))

try {
  let 就绪 = false
  for (let i = 0; i < 60; i++) { if (写口.读token(写口.默认配置目录())) { 就绪 = true; break } await 睡(50) }
  验('写入口已就绪', 就绪)
  await 睡(200)

  // ① UserPromptSubmit 暂存（有轮次号才存）
  const 钩前 = 提('t1', '以后插件改完我自己重启，你别安排重启了')
  验('UserPromptSubmit 正常回包', !钩前.崩 && 钩前.j && typeof 钩前.j === 'object')
  const 待用档 = path.join(emo, '外部落账待用.json')
  验('UserPromptSubmit 把这一轮用户原话暂存下来', fs.existsSync(待用档) && 待用.取待用(T, 't1', { 宿主: 'codex' })?.话 === '以后插件改完我自己重启，你别安排重启了', fs.existsSync(待用档) ? fs.readFileSync(待用档, 'utf8').slice(0, 200) : '没有文件')
  const 无轮次前 = 待用.取待用(T, 't9', { 宿主: 'codex' })
  跑钩子({ hook_event_name: 'UserPromptSubmit', session_id: T, prompt: '没有轮次号的那句', cwd: 家 })
  验('UserPromptSubmit 缺轮次号不暂存', 待用.取待用(T, 't9', { 宿主: 'codex' }) === 无轮次前 && 待用.取待用(T, 't1', { 宿主: 'codex' })?.话 === '以后插件改完我自己重启，你别安排重启了')

  // ② Stop：生成候选 + 与该轮显式记下的核对
  模型回.push(JSON.stringify({
    候选: [
      { 文本: 显式文, 重要度: 0.9, 理由: '约定' },
      { 文本: '主人要本肥鱼试着做一个 MCP 服务器', 重要度: 0.6, 理由: '约定' },
    ],
  }))
  const 停1 = 停('t1', '好的，以后 DSH 改完由你自己重启，我不安排啦。')
  验('Stop 钩子输出 {}、没崩', !停1.崩 && JSON.stringify(停1.j) === '{}', String(停1.out || 停1.err))
  const 键1 = T + '|t1'
  const 条1 = await 等候选(键1)
  验('候选账记下了这一轮', Boolean(条1), JSON.stringify(读候选().ok ? Object.keys(读候选().账.候选) : 读候选()))
  if (条1) {
    验('与本轮显式记下的那条像的 → 记进「略过」，不当候选', 条1.略过.length === 1 && String(条1.略过[0].因为).includes('mExp') && 条1.候选们.length === 1 && 条1.候选们[0].文本 === '主人要本肥鱼试着做一个 MCP 服务器' && 条1.候选们[0].重要度 === 0.6, JSON.stringify(条1))
    验('候选账记了模型 / 用户原话 / 助手话 / 本轮显式那条', 条1.模型 === 'test/m' && 条1.用户.includes('自己重启') && 条1.助手.includes('不安排啦') && Array.isArray(条1.显式) && 条1.显式.some((x) => x.id === 'mExp') && !条1.显式.some((x) => x.id === 'mOld'), JSON.stringify(条1.显式))
  }
  验('生成候选后模型只调了一次', 模型调用 === 1, String(模型调用))
  const 库中 = JSON.parse(fs.readFileSync(后端.库路径('session-codex:' + T), 'utf8')).memories
  验('只生成候选：记忆库一条没多、正文没变', 库中.length === 2 && JSON.stringify(库中.map((m) => m.text)) === JSON.stringify([显式文, '上一轮显式记下的别的事']), JSON.stringify(库中.map((m) => m.id)))

  // ③ 同一轮 Stop 重投（相同内容）：回原回执、不重调模型、候选不变
  const 候选前 = fs.readFileSync(候选账.落账候选文件(), 'utf8')
  停('t1', '好的，以后 DSH 改完由你自己重启，我不安排啦。')
  await 睡(500)
  验('同一轮 Stop 重投：不重调模型', 模型调用 === 1, String(模型调用))
  验('同一轮 Stop 重投：候选账原样', fs.readFileSync(候选账.落账候选文件(), 'utf8') === 候选前)
  // 同一轮换了助手正文：同调用号不同内容被拒
  停('t1', '换了一句完全不同的话')
  await 睡(500)
  验('同一轮 Stop 换了内容：不生成、不覆盖', 模型调用 === 1 && fs.readFileSync(候选账.落账候选文件(), 'utf8') === 候选前)

  // ④ 空正文 / stop_hook_active / 子代理 / 缺轮次号 / 缺用户原话 → 不生成
  提('t2', '今晚要早点睡')
  停('t2', null)
  停('t2', '   ')
  停('t2', '该睡了', { stop_hook_active: true })
  停('t2', '该睡了', { agent_id: 'sub-1', agent_type: 'worker' })
  停('', '该睡了')
  停('t3', '没有暂存过用户原话的一轮')
  await 睡(400)
  const 候4 = 读候选()
  验('空正文 / stop_hook_active / 子代理 / 缺轮次号 / 缺用户原话：都没生成', 模型调用 === 1 && !(候4.ok && (候4.账.候选[T + '|t2'] || 候4.账.候选[T + '|t3'])), JSON.stringify(候4.ok ? Object.keys(候4.账.候选) : 候4))

  // ⑤ 新的一轮正常生成
  模型回.push(JSON.stringify({ 候选: [{ 文本: '主人喜欢在夜里做铸心', 重要度: 0.7, 理由: '偏好' }], 别的: 1 }))
  const 停2 = 停('t2', '晚安，早点睡~')
  const 条2 = await 等候选(T + '|t2')
  await 睡(200)
  验('新的一轮正常生成候选（模型第二次调用）', 模型调用 === 2 && Boolean(条2), String(模型调用))
  验('第二轮候选内容对', Boolean(条2 && 条2.候选们.length === 1 && 条2.候选们[0].文本 === '主人喜欢在夜里做铸心' && 条2.候选们[0].重要度 === 0.7), JSON.stringify(条2))

  // ⑥ 关掉 外部落账候选：不暂存、不生成
  写配({ 外部落账候选: false })
  const 暂存前 = fs.readFileSync(待用档, 'utf8')
  提('t4', '关着的时候说的这句') // 关着 → 不暂存
  验('关掉候选时 UserPromptSubmit 不暂存', fs.readFileSync(待用档, 'utf8') === 暂存前)
  停('t4', '关着的时候的回话')
  await 睡(400)
  验('关掉候选时 Stop 不生成', 模型调用 === 2 && !(读候选().账.候选[T + '|t4']), String(模型调用))
  写配()

  // ⑦ 显式记忆 / 卡级数据全程没被候选动过
  验('记忆库文件一个字节没变', fs.readFileSync(后端.库路径('session-codex:' + T), 'utf8') === 库前)
  验('卡级业务数据一个字节没变（播报游标除外）', 快照(path.join(emo, '人设卡数据')) === 卡前)

  // ⑧ 候选账单元：坏了不覆盖；只留最近 200 轮
  const 临时 = path.join(家, '候选账测试.json')
  fs.writeFileSync(临时, '{ 坏 json', 'utf8')
  const 坏r = 候选账.记候选('k', { 候选们: [] }, 临时)
  验('候选账坏了：报错不覆盖', 坏r.ok === false && fs.readFileSync(临时, 'utf8') === '{ 坏 json', JSON.stringify(坏r))
  fs.rmSync(临时, { force: true })
  for (let i = 0; i < 205; i++) 候选账.记候选('线|轮' + i, { 时间: new Date(Date.now() + i).toISOString() }, 临时)
  const 账满 = 候选账.读候选账(临时)
  验('候选账只留最近 200 轮', 账满.ok && Object.keys(账满.账.候选).length === 200 && !账满.账.候选['线|轮0'] && Boolean(账满.账.候选['线|轮204']), String(Object.keys(账满.账.候选).length))
  fs.rmSync(临时, { force: true })
} catch (e) {
  fail++
  console.log('✗ 测试抛错：' + ((e && e.stack) || e))
}

console.log(fail ? ('✗ ' + fail + ' 项没过 / 通过 ' + pass) : ('全过 ' + pass + ' 项'))
process.exitCode = fail ? 1 : 0
