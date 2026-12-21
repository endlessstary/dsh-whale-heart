// 测试：emo_* 的修改类开放给 Codex（2026-12-18 第六项后半）
//   whale_todo_write / whale_scene_write / whale_plan_write / whale_common_write /
//   whale_memory_manage / whale_relation_manage / whale_photo_write —— 全部经唯一写入口；
//   参数白名单、绑定 / 关系开关、失败提示；操作号去重（同号同内容回原回执、同号不同内容拒绝）；DSH 没开不写文件。
import './_isolated.mjs'
import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import readline from 'node:readline'
import { fileURLToPath } from 'node:url'

const 根 = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const 家 = process.env.USERPROFILE
const dsh = process.env.DSH_HOME
const emo = path.join(dsh, 'emotion-memory')
const fish = path.join(dsh, 'fish-memory')
for (const d of [emo, fish, path.join(emo, '图片')]) fs.mkdirSync(d, { recursive: true })

const T = 'c0000000-0000-4000-8000-000000000001'
const TB = 'c0000000-0000-4000-8000-000000000002'
const T关 = 'c0000000-0000-4000-8000-000000000003'
const 人设卡档 = path.join(emo, '人设卡.json')
fs.writeFileSync(人设卡档, JSON.stringify({
  卡: [{ id: 'A', 名: '甲' }, { id: 'B', 名: '乙' }],
  绑定: { ['codex:' + T]: 'A', ['codex:' + TB]: 'B', ['codex:' + T关]: 'A' },
}, null, 2), 'utf8')
const 写配 = (额外 = {}) => fs.writeFileSync(path.join(emo, 'config.json'), JSON.stringify({
  外部落账候选: false, 主人名字: '主人', 通用称呼: '', 不记关系会话: ['codex:' + T关], ...额外,
}), 'utf8')
写配()

const 卡数据 = await import(new URL('../lib/卡数据.js', import.meta.url).href)
const 后端 = await import(new URL('../lib/记忆后端.js', import.meta.url).href)
const 写口 = await import(new URL('../lib/写入口.js', import.meta.url).href)
const plugin = await import(new URL('../lib/index.js', import.meta.url).href)

// 夹具：卡级关系（A 卡）
卡数据.写卡关系('A', {
  小明: { 亲: 0.8, 敌: 0, 信: 0.7, 次: 3, 昵称: '小明', 别名: [], 看法: '靠谱' },
  小红: { 亲: 0.5, 敌: 0, 信: 0.5, 次: 2, 看法: '细心' },
}, { 宿主: 'dsh', 会话: 'home' })

// 夹具：T 的会话记忆库
const 时刻 = Date.now()
const 条 = (id, text, 额外 = {}) => ({
  id, text, at: new Date(时刻).toISOString(), createdAt: new Date(时刻).toISOString(), importance: 0.5, 人设卡: 'A', ...额外,
})
const 旧刻 = new Date(时刻 - 3600e3).toISOString()
fs.writeFileSync(后端.库路径('session-codex:' + T), JSON.stringify({
  version: 2, policy: {}, traces: [], deleted: [],
  memories: [
    条('m1', '甲卡的第一条', { 链: [{ id: 'm2', 强: 0.4, 源: '联想', 次: 2, at: 时刻 }] }),
    条('m2', '甲卡的第二条', { at: new Date(时刻 + 1000).toISOString(), createdAt: new Date(时刻 + 1000).toISOString(), 链: [{ id: 'm1', 强: 0.4, 源: '联想', 次: 2, at: 时刻 }] }),
    条('m3', '甲卡的第三条（旧说法）', { at: 旧刻, createdAt: 旧刻, 事实键: '主人.约定' }),
    条('m5', '甲卡的第五条（已取代）', { at: 旧刻, createdAt: 旧刻, 事实键: '主人.旧事', '已被取代': { 被谁: 'mX', 为什么: '后来变了', 原因: '变更', 作废于: 旧刻 } }),
  ],
}, null, 2), 'utf8')

// 夹具：一张源图
const 源图 = path.join(家, '源图.png')
fs.writeFileSync(源图, Buffer.from('fake-png-bytes'))
fs.writeFileSync(path.join(emo, '图片', '索引.json'), JSON.stringify({ 版本: 1, 图: {} }, null, 2), 'utf8')

// 起 DSH 铸心（stub ctx）：只为了起写入口
const ctx = {
  get: (k) => (k === 'connection' ? { requestRejection: () => null } : null),
  webServer: { register() { return () => {} } },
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
const 调 = async (mcp, name, args, meta = {}) => 工具文(await mcp.请求('tools/call', { name, arguments: args || {}, _meta: meta }))
const 写 = (mcp, name, args, thread, call, turn = 'turn1') => 调(mcp, name, args, {
  threadId: thread, callId: call, 'x-codex-turn-metadata': { turn_id: turn },
})
const 读卡关 = () => JSON.parse(fs.readFileSync(path.join(卡数据.卡数据目录('A'), '关系.json'), 'utf8')).关系
const 读库 = (thread = T) => JSON.parse(fs.readFileSync(后端.库路径('session-codex:' + thread), 'utf8')).memories
const 读未了 = () => {
  const p = path.join(emo, '关系', '会话-codex~003A' + T + '.json')
  return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')).未了 || [] : []
}

let mcp = null, mcp无 = null
try {
  let 就绪 = false
  for (let i = 0; i < 60; i++) { if (写口.读token(写口.默认配置目录())) { 就绪 = true; break } await 睡(50) }
  验('写入口已就绪', 就绪)
  await 睡(200)
  mcp = await 开MCP(家)

  // ── ① 工具清单标记 ──
  const 清 = await mcp.请求('tools/list', {})
  const 表 = Object.fromEntries(((清.result && 清.result.tools) || []).map((t) => [t.name, t]))
  for (const n of ['whale_todo_write', 'whale_scene_write', 'whale_plan_write', 'whale_common_write', 'whale_memory_manage', 'whale_relation_manage', 'whale_photo_write']) {
    验('工具清单有写工具 ' + n + ' 且非只读', Boolean(表[n] && 表[n].annotations && 表[n].annotations.readOnlyHint === false), JSON.stringify(表[n] && 表[n].annotations))
  }

  // ── ② whale_todo_write ──
  const 加1 = await 写(mcp, 'whale_todo_write', { action: '加', 事: '给主人画一张画', 欠方: '我', 谁: '主人', 在意: '0.8' }, T, 'c1')
  验('whale_todo_write 加成功', !加1.isError && 加1.text.includes('记下了'), JSON.stringify(加1))
  验('未了落到本线程的关系书里（1 条，欠方我）', 读未了().length === 1 && 读未了()[0].欠方 === '我' && 读未了()[0].事 === '给主人画一张画', JSON.stringify(读未了()))
  const 加重 = await 写(mcp, 'whale_todo_write', { action: '加', 事: '给主人画一张画', 欠方: '我', 谁: '主人', 在意: '0.8' }, T, 'c1')
  验('同操作号重投：回原回执、未了不重复加', 加重.text === 加1.text && 读未了().length === 1, JSON.stringify(加重))
  const 加换 = await 写(mcp, 'whale_todo_write', { action: '加', 事: '换了内容' }, T, 'c1')
  验('同操作号换内容被拒', 加换.isError && 加换.text.includes('不同内容'), JSON.stringify(加换))
  const 空事 = await 写(mcp, 'whale_todo_write', { action: '加' }, T, 'c2')
  验('缺「事」报错', 空事.isError && 空事.text.includes('什么事'), JSON.stringify(空事))
  const 未了id = 读未了()[0].id
  const 看完 = await 写(mcp, 'whale_todo_write', { action: '完', id: 未了id.slice(0, 6) }, T, 'c3')
  验('whale_todo_write 完成功', !看完.isError && 看完.text.includes('标的做完了'), JSON.stringify(看完))
  const 未读 = await 调(mcp, 'whale_todo', {}, { threadId: T })
  验('标完后 whale_todo 默认看不到待着的了', !未读.isError && 未读.text.includes('一条也没有'), 未读.text)

  // ── ③ whale_scene_write ──
  const 景写 = await 写(mcp, 'whale_scene_write', { 名字: '大白饭', 改名为: '白米饭', 类: '物品', 好恶: 0.9, 吸引: 0.8, 惧怕: 0.05, 熟悉: 0.9, 看法: '最喜欢白米饭了', 总结: '软软的大白饭', 别名: '米饭', 标签: '食物' }, T, 's1')
  验('whale_scene_write 新建景物成功（含改名 / 别名 / 标签）', !景写.isError && 景写.text.includes('新开了一张卡') && 景写.text.includes('以后就叫它「白米饭」'), JSON.stringify(景写))
  const 景读 = await 调(mcp, 'whale_scene', { 名字: '白米饭' }, { threadId: T })
  验('写完 whale_scene 能按显示名读到（四轴 / 看法 / 别名 / 标签）', !景读.isError && 景读.text.includes('大白饭') && 景读.text.includes('好恶 +0.90') && 景读.text.includes('吸引 +0.80') && 景读.text.includes('惧怕 5%') && 景读.text.includes('熟悉 90%') && 景读.text.includes('最喜欢白米饭了') && 景读.text.includes('别名：米饭') && 景读.text.includes('标签：食物'), 景读.text)
  验('whale_remember 接收 place', 表.whale_remember.inputSchema.properties.place?.type === 'string')
  const 景改 = await 写(mcp, 'whale_scene_write', { 名字:'白米饭', 看法:'从前没留意，现在喜欢它的香味' }, T, 'scene-edit')
  验('外部改看法也收到核对总结的提醒', !景改.isError && 景改.text.includes('系统提醒'), 景改.text)
  const 景关 = await 写(mcp, 'whale_scene_write', { 名字: '海岸', 好恶: 0.5 }, T关, 's2')
  验('关系关着的会话：景物写不了', 景关.isError && 景关.text.includes('没开关系'), JSON.stringify(景关))
  const 景建空 = await 写(mcp, 'whale_scene_write', { 名字: '不存在的东西' }, T, 's3')
  验('只给名字没带态度：不新建（提示名字打错）', 景建空.isError && 景建空.text.includes('没建'), JSON.stringify(景建空))

  // ── ④ whale_plan_write ──
  const 台加 = await 写(mcp, 'whale_plan_write', { action: '加', 事: '写第6项' }, T, 'p1')
  验('whale_plan_write 加台面成功', !台加.isError && 台加.text.includes('放上去了'), JSON.stringify(台加))
  const 台读 = await 调(mcp, 'whale_plan', {}, { threadId: T })
  验('台面读得到刚加的那条', !台读.isError && 台读.text.includes('此刻手头：1. 写第6项'), 台读.text)
  const 台去 = await 写(mcp, 'whale_plan_write', { action: '去', 事: '1' }, T, 'p2')
  验('whale_plan_write 去台面成功', !台去.isError && 台去.text.includes('拿掉了'), JSON.stringify(台去))
  const 栈压 = await 写(mcp, 'whale_plan_write', { action: '压', 事: '总任务' }, T, 'p3')
  验('whale_plan_write 压栈成功', !栈压.isError && 栈压.text.includes('压进去了'), JSON.stringify(栈压))
  const 台读2 = await 调(mcp, 'whale_plan', {}, { threadId: T })
  验('目标栈读得到', !台读2.isError && 台读2.text.includes('目标栈：总任务'), 台读2.text)
  const 栈弹 = await 写(mcp, 'whale_plan_write', { action: '弹' }, T, 'p4')
  验('whale_plan_write 弹栈成功', !栈弹.isError && 栈弹.text.includes('弹掉了「总任务」'), JSON.stringify(栈弹))
  const 台坏 = await 写(mcp, 'whale_plan_write', { action: '看' }, T, 'p5')
  验('台面写工具不收「看」（提示看用 whale_plan）', 台坏.isError && 台坏.text.includes('whale_plan'), JSON.stringify(台坏))

  // ── ⑤ whale_common_write ──
  const 通加 = await 写(mcp, 'whale_common_write', { action: '加', 称呼: '大肥鱼' }, T, 'n1')
  验('whale_common_write 加成功', !通加.isError && 通加.text.includes('加上了「大肥鱼」'), JSON.stringify(通加))
  const 通读 = await 调(mcp, 'whale_common', {}, { threadId: T })
  验('通用称呼读得到刚加的', !通读.isError && 通读.text.includes('大肥鱼'), 通读.text)
  const 通去 = await 写(mcp, 'whale_common_write', { action: '去', 称呼: '大肥鱼' }, T, 'n2')
  验('whale_common_write 去成功', !通去.isError && 通去.text.includes('去掉了「大肥鱼」'), JSON.stringify(通去))

  // ── ⑥ whale_memory_manage ──
  const 重 = await 写(mcp, 'whale_memory_manage', { action: '改重要度', 记忆: 'm1', 重要度: 0.9 }, T, 'w1')
  验('memory_manage 改重要度成功', !重.isError && 重.text.includes('重要度改成 0.9'), JSON.stringify(重))
  验('记忆库：m1 importance=0.9、正文没动', 读库().find((m) => m.id === 'm1').importance === 0.9 && 读库().find((m) => m.id === 'm1').text === '甲卡的第一条')
  const 键 = await 写(mcp, 'whale_memory_manage', { action: '改事实键', 记忆: 'm2', 键: '主人.约定', 合并: true }, T, 'w2')
  验('memory_manage 改事实键 + 合并：m2 设上键、m3 被标取代', !键.isError && 键.text.includes('标签改成「主人.约定」') && 键.text.includes('已被取代'), JSON.stringify(键))
  验('库里 m2 有键、m3 已被取代（m3 还留着）', (() => { const 库 = 读库(); const m2 = 库.find((m) => m.id === 'm2'); const m3 = 库.find((m) => m.id === 'm3'); return m2.事实键 === '主人.约定' && Boolean(m3['已被取代']) })())
  const 清键 = await 写(mcp, 'whale_memory_manage', { action: '清事实键', 记忆: 'm2' }, T, 'w3')
  验('memory_manage 清事实键成功', !清键.isError && 清键.text.includes('标签清掉了'), JSON.stringify(清键))
  const 撤 = await 写(mcp, 'whale_memory_manage', { action: '撤销取代', 记忆: 'm5' }, T, 'w4')
  验('memory_manage 撤销取代成功（m5 放回来了）', !撤.isError && 撤.text.includes('把这条放回来了') && !读库().find((m) => m.id === 'm5')['已被取代'], JSON.stringify(撤))
  const 断 = await 写(mcp, 'whale_memory_manage', { action: '链断开', 记忆: 'm1', 对方: 'm2' }, T, 'w5')
  验('memory_manage 链断开成功', !断.isError && 断.text.includes('断开了') && (读库().find((m) => m.id === 'm1').链 || []).length === 0, JSON.stringify(断))
  const 强 = await 写(mcp, 'whale_memory_manage', { action: '链加强', 记忆: 'm1', 对方: 'm2' }, T, 'w6')
  验('memory_manage 链加强成功', !强.isError && 强.text.includes('加强了这一对') && (读库().find((m) => m.id === 'm1').链 || []).some((c) => c.id === 'm2'), JSON.stringify(强))
  const 清链 = await 写(mcp, 'whale_memory_manage', { action: '链清理' }, T, 'w7')
  验('memory_manage 链清理成功', !清链.isError, JSON.stringify(清链))

  // ── ⑦ whale_relation_manage ──
  const 起名 = await 写(mcp, 'whale_relation_manage', { action: '起名', 名字: '小明', 叫法: '明明' }, T, 'r1')
  验('relation_manage 起名成功', !起名.isError && 起名.text.includes('以后就叫「明明」'), JSON.stringify(起名))
  验('卡级关系：小明.昵称=明明', 读卡关().小明.昵称 === '明明', JSON.stringify(读卡关().小明))
  const 加别 = await 写(mcp, 'whale_relation_manage', { action: '加别名', 名字: '小明', 别名: '明哥' }, T, 'r2')
  验('relation_manage 加别名成功', !加别.isError && (读卡关().小明.别名 || []).includes('明哥'), JSON.stringify(加别) + ' | ' + JSON.stringify(读卡关().小明))
  const 删别 = await 写(mcp, 'whale_relation_manage', { action: '删别名', 名字: '小明', 删别名: '明哥' }, T, 'r3')
  验('relation_manage 删别名成功', !删别.isError && !(读卡关().小明.别名 || []).includes('明哥'), JSON.stringify(删别))
  const 全 = await 写(mcp, 'whale_relation_manage', { action: '记全名', 名字: '小明', 全名: '李明' }, T, 'r4')
  验('relation_manage 记全名成功', !全.isError && 读卡关().小明.全名 === '李明', JSON.stringify(全))
  const 并 = await 写(mcp, 'whale_relation_manage', { action: '并账', 保留: '小明', 并入: '小红', 理由: '主人确认是同一个人' }, T, 'r5')
  验('relation_manage 并账成功、小红并进小明', !并.isError && 并.text.includes('并好了：小红 → 小明') && !读卡关().小红 && Boolean(读卡关().小明), JSON.stringify(并))
  const 关写 = await 写(mcp, 'whale_relation_manage', { action: '起名', 名字: '小明', 叫法: 'x' }, T关, 'r6')
  验('关系关着的会话：关系写不了', 关写.isError && 关写.text.includes('关着关系账'), JSON.stringify(关写))
  const 无卡写 = await 写(mcp, 'whale_relation_manage', { action: '起名', 名字: '小明', 叫法: 'x' }, 'c0000000-0000-4000-8000-000000000099', 'r7')
  验('无卡线程：关系写不了（要绑卡）', 无卡写.isError && 无卡写.text.includes('还没绑人设卡'), JSON.stringify(无卡写))

  // ── ⑧ whale_photo_write ──
  const 收 = await 写(mcp, 'whale_photo_write', { action: '收', 路径: 源图, 说明: '测试图', 标签: '梗图' }, T, 'ph1')
  验('photo_write 收图成功', !收.isError && 收.text.includes('收进图库了：img-'), JSON.stringify(收))
  const 新图 = 收.text.match(/img-[a-z0-9]+/)?.[0] || ''
  验('图库里有这张（文件 + 索引）', Boolean(新图) && fs.existsSync(path.join(emo, '图片', 新图 + '.png')) && JSON.parse(fs.readFileSync(path.join(emo, '图片', '索引.json'), 'utf8')).图[新图]?.来源 === '外部（codex）收的')
  const 配 = await 写(mcp, 'whale_photo_write', { action: '配', 图: 新图, 名字: '大白饭' }, T, 'ph2')
  验('photo_write 配图成功', !配.isError && 配.text.includes('挂到「白米饭」上了'), JSON.stringify(配))
  const 图读 = await 调(mcp, 'whale_photo', {}, { threadId: T })
  验('whale_photo 读得到挂在白米饭上', !图读.isError && 图读.text.includes(新图) && 图读.text.includes('挂在「白米饭」'), 图读.text)
  const 删挂 = await 写(mcp, 'whale_photo_write', { action: '删', 图: 新图 }, T, 'ph3')
  验('还挂在卡上的图删不了（提示先取下来）', 删挂.isError && 删挂.text.includes('还挂在卡上'), JSON.stringify(删挂))
  const 取 = await 写(mcp, 'whale_scene_write', { 名字: '白米饭', 配图: '' }, T, 'ph4')
  验('scene_write 取下图成功', !取.isError, JSON.stringify(取))
  const 删 = await 写(mcp, 'whale_photo_write', { action: '删', 图: 新图 }, T, 'ph5')
  验('取下后 photo_write 删图成功（只删图库那份，源图还在）', !删.isError && 删.text.includes('删掉 1 张') && fs.existsSync(源图) && !fs.existsSync(path.join(emo, '图片', 新图 + '.png')), JSON.stringify(删))

  // ── ⑨ 写入口对未知 action / 缺参的失败提示 ──
  const 乱 = await 写(mcp, 'whale_memory_manage', { action: '乱来', 记忆: 'm1' }, T, 'z1')
  验('未知 action 报错并列出可用值', 乱.isError && 乱.text.includes('改重要度'), JSON.stringify(乱))

  // ── ⑩ DSH 没开：不写文件 ──
  const 别的dsh = path.join(家, '别的dsh')
  fs.mkdirSync(别的dsh, { recursive: true })
  mcp无 = await 开MCP(家, { DSH_HOME: 别的dsh })
  const 前库 = fs.readFileSync(后端.库路径('session-codex:' + T), 'utf8')
  const 无写 = await 写(mcp无, 'whale_memory_manage', { action: '改重要度', 记忆: 'm1', 重要度: 1 }, T, 'z2')
  验('DSH 没开：明确报暂不可写、记忆库没动', 无写.isError && 无写.text.includes('暂不可写') && fs.readFileSync(后端.库路径('session-codex:' + T), 'utf8') === 前库, JSON.stringify(无写))
} catch (e) {
  fail++
  console.log('✗ 测试抛错：' + ((e && e.stack) || e))
}
try { if (mcp) mcp.child.kill() } catch { /* ignore */ }
try { if (mcp无) mcp无.child.kill() } catch { /* ignore */ }

console.log(fail ? ('✗ ' + fail + ' 项没过 / 通过 ' + pass) : ('全过 ' + pass + ' 项'))
process.exitCode = fail ? 1 : 0
