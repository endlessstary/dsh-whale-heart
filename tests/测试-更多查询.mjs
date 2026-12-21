// 测试：其他 emo_* 的只读面接到 Codex（2026-12-18 第六项）
//   whale_who / whale_todo / whale_scene / whale_plan / whale_common / whale_photo / whale_link
//   ① 按线程读：关系账（卡级）/ 未了 / 景物 / 台面 / 目标栈（会话层）/ 通用称呼（全局）/ 图库（全局+本线程挂卡）/ 记忆链（本线程能看到的库）；
//   ② 字段白名单：不含账号 / 绝对路径 / 内部来源 / 系统推 / 诊断字段；
//   ③ 只读：读不来就说「读不了」（不冒充没有）；不建账、不写任何文件；
//   ④ 人设卡坏了 / 悬空 → 身份数据暂不可用；关着关系账的会话如实说；
//   ⑤ 未了 / 景物书的会话文件名对 codex:<线程号> 做转义（':' → ~003A）。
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
for (const d of [emo, fish, path.join(emo, '关系'), path.join(emo, '图片')]) fs.mkdirSync(d, { recursive: true })

const T = 'f0000000-0000-4000-8000-000000000001'
const TB = 'f0000000-0000-4000-8000-000000000002'
const T坏 = 'f0000000-0000-4000-8000-000000000003'
const T坏书 = 'f0000000-0000-4000-8000-000000000004'
const T关 = 'f0000000-0000-4000-8000-000000000005'
const T新 = 'f0000000-0000-4000-8000-000000000006'
const 人设卡档 = path.join(emo, '人设卡.json')
fs.writeFileSync(人设卡档, JSON.stringify({
  卡: [{ id: 'A', 名: '甲' }, { id: 'B', 名: '乙' }],
  绑定: {
    ['codex:' + T]: 'A', ['codex:' + TB]: 'B', ['codex:' + T坏]: 'GONE',
    ['codex:' + T坏书]: 'B', ['codex:' + T关]: 'A',
  },
}, null, 2), 'utf8')
fs.writeFileSync(path.join(emo, 'config.json'), JSON.stringify({
  通用称呼: '大肥鱼,小鱼',
  主人名字: '',
  不记关系会话: ['codex:' + T关],
}), 'utf8')

const 卡数据 = await import(new URL('../lib/卡数据.js', import.meta.url).href)
const 关系存储 = await import(new URL('../lib/关系存储.js', import.meta.url).href)
const 后端 = await import(new URL('../lib/记忆后端.js', import.meta.url).href)

// 夹具：卡级关系（A 卡）
卡数据.写卡关系('A', {
  小明: {
    亲: 0.8, 敌: 0, 信: 0.7, 次: 3, 最近: Date.now() - 3600e3,
    看法: '做事可靠', 总结: '可靠的人', 昵称: '明明', 全名: '李明', 别名: ['明哥'],
    账号: ['qq:12345'], 听闻: [{ 谁: '小红', 话: '秘密传闻原文' }],
  },
  小红: { 亲: 0.5, 敌: 0, 信: 0.4, 次: 1, 看法: '挺细心' },
}, { 宿主: 'dsh', 会话: 'home' })

// 夹具：T 的未了 / 景物（会话层关系书，文件名转义过）
const T书路径 = 关系存储.书文件('codex:' + T)
if (!T书路径.includes('~003A')) throw Error('书文件没有转义：' + T书路径)
fs.writeFileSync(T书路径, JSON.stringify({
  版本: 1,
  关系: {},
  未了: [
    { id: 't1aaaaaa', 事: '给主人画一张画', 欠方: '我', 谁: '主人', 在意: 0.8, 状态: '待', 起于: Date.now() - 1000 },
    { id: 't2bbbbbb', 事: '一起去海边', 欠方: '对方', 谁: '主人', 在意: 0.5, 状态: '待', 期限: Date.now() + 5 * 86400000, 起于: Date.now() - 2000 },
    { id: 't3cccccc', 事: '早就做完的事', 欠方: '我', 谁: '', 在意: 0.4, 状态: '完', 起于: Date.now() - 9000, 完了于: Date.now() - 100 },
    { id: 't4dddddd', 事: '旧约定在 D:\\secret\\计划.txt', 欠方: '一起', 在意: 0.2, 状态: '待', 起于: Date.now() - 3000, 默契: true },
  ],
  景物: {
    大白饭: {
      类: '物品', 显示: '白米饭', 别名: ['米饭'], 标签: ['食物'], 好恶: 0.9, 吸引: 0.8, 怕: 0.05, 熟: 0.9,
      看法: '看见 D:\\secret\\饭.txt 就很开心', 总结: '松软的大白饭', 图: 'img-aaaaaa1', 次数: 5,
      系统推: [{ at: Date.now(), 由: '内部诊断', 好恶: 0.1, 吸引: 0, 怕: 0, 熟: 0, 强度: 0.5 }],
    },
    海岸: { 类: '场景', 好恶: 0.6, 吸引: 0.5, 怕: 0.1, 熟: 0.6, 看法: '海风很舒服' },
    甲: { 类: '物品', 显示: '同名', 好恶: 0.1 },
    乙: { 类: '物品', 显示: '同名', 好恶: 0.2 },
  },
}, null, 2), 'utf8')

// T坏书：关系书是坏 JSON（读不了要如实说）
fs.writeFileSync(关系存储.书文件('codex:' + T坏书), '{ 这不是 JSON', 'utf8')

// 夹具：T 的会话状态（此刻手头 + 目标栈）
fs.writeFileSync(path.join(emo, 'state.json'), JSON.stringify({
  sessions: {
    ['codex:' + T]: {
      短期计划: [{ 事: '写第6项 D:\\secret\\项.txt', 源: '手动', 重要度: 0.8 }],
      目标栈: [{ 事: '跨harness适配', 源: '手动' }],
    },
  },
}, null, 2), 'utf8')

// 夹具：全局图库索引
fs.writeFileSync(path.join(emo, '图片', '索引.json'), JSON.stringify({
  版本: 1,
  图: {
    'img-aaaaaa1': { 文件: 'img-aaaaaa1.png', 说明: '白米饭的照片 D:\\secret\\p.png', 标签: ['图像', '食物'], 保存于: '2026-12-18T10:00:00.000Z', 来源: '她收的', 宽: 800, 高: 600, 字节: 2048 },
    'img-bbbbbb2': { 文件: 'img-bbbbbb2.png', 说明: '另一张，同大小', 标签: ['梗图'], 保存于: '2026-12-18T09:00:00.000Z', 来源: '她收的', 宽: 400, 高: 300, 字节: 2048 },
    'img-cccccc3': { 文件: 'img-cccccc3.png', 说明: '没挂的', 标签: [], 保存于: '2026-12-18T08:00:00.000Z', 来源: '她收的', 宽: 100, 高: 100, 字节: 300 },
  },
}, null, 2), 'utf8')

// 夹具：T 的会话记忆库（带链；一条 B 卡的不该被看到）
const 记 = (id, text, 链, 人设卡 = 'A') => ({
  id, text, at: new Date().toISOString(), createdAt: new Date().toISOString(), importance: 0.8, 人设卡,
  ...(链 ? { 链 } : {}),
})
const 库 = (memories) => ({ version: 2, policy: {}, traces: [], deleted: [], memories })
fs.writeFileSync(后端.库路径('session-codex:' + T), JSON.stringify(库([
  记('mA1', '甲卡的苹果酒藏在 D:\\secret\\仓.txt', [{ id: 'mA2', 强: 0.4, 源: '联想', 次: 2, at: Date.now() }]),
  记('mA2', '甲卡的银色沙滩', [{ id: 'mA1', 强: 0.4, 源: '联想', 次: 2, at: Date.now() }]),
])), 'utf8')
// 全局层：按人设卡筛（B 卡的链不该出现在 A 卡线程的 whale_link 里）
fs.writeFileSync(path.join(fish, '全局.json'), JSON.stringify(库([
  记('gA1', '全局里甲卡的旧事', [{ id: 'mA2', 强: 0.6, 源: '联想', 次: 3, at: Date.now() }], 'A'),
  记('gB1', '全局里乙卡的隐藏链接', [{ id: 'mA2', 强: 0.95, 源: '联想', 次: 9, at: Date.now() }], 'B'),
])), 'utf8')

let pass = 0, fail = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) pass++; else { fail++; console.log('✗ ' + 名 + '  ' + 详情) } }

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
const 工具文 = (r) => {
  try { return { text: String(r.result.content[0].text || ''), isError: Boolean(r.result.isError) } } catch { return { text: '', isError: true } }
}
const 调 = async (mcp, name, args, threadId) => {
  return 工具文(await mcp.请求('tools/call', { name, arguments: args || {}, _meta: { threadId } }))
}
const 快照 = (目录) => {
  if (!fs.existsSync(目录)) return ''
  const 行 = []
  const 走 = (p) => {
    for (const e of fs.readdirSync(p, { withFileTypes: true })) {
      const q = path.join(p, e.name)
      if (fs.lstatSync(q).isSymbolicLink()) continue   // 模型目录是挂进来的 junction，不算测试数据
      if (fs.statSync(q).isDirectory()) 走(q)
      else 行.push(q + ':' + fs.readFileSync(q).toString('base64'))
    }
  }
  走(目录); 行.sort(); return 行.join('|')
}

let mcp = null
try {
  mcp = await 开MCP(家)
  const 前快照 = 快照(emo)

  // ── ① 工具清单 ──
  const 清 = await mcp.请求('tools/list', {})
  const 工具们 = (清.result && 清.result.tools) || []
  const 表 = Object.fromEntries(工具们.map((t) => [t.name, t]))
  for (const n of ['whale_who', 'whale_todo', 'whale_scene', 'whale_plan', 'whale_common', 'whale_photo', 'whale_link']) {
    验('工具清单有只读工具 ' + n + ' 且标 readOnly', Boolean(表[n] && 表[n].annotations && 表[n].annotations.readOnlyHint === true), JSON.stringify(表[n] && 表[n].annotations))
  }

  // ── ② whale_who ──
  const 谁 = await 调(mcp, 'whale_who', { 名字: '明明' }, T)
  验('whale_who：按别名查到小明（全名 / 昵称 / 别名 / 聊过 / 最近）', !谁.isError && 谁.text.includes('小明') && 谁.text.includes('李明') && 谁.text.includes('明明') && 谁.text.includes('明哥') && 谁.text.includes('聊过 3 次') && 谁.text.includes('小时前'), 谁.text)
  验('whale_who：不含账号 / 传闻原文', !/12345|qq:|秘密传闻原文/.test(谁.text), 谁.text)
  const 谁无 = await 调(mcp, 'whale_who', { 名字: '没有这个人' }, T)
  验('whale_who：查不到如实说没有', !谁无.isError && 谁无.text.includes('账上没有'), 谁无.text)
  const 谁无卡 = await 调(mcp, 'whale_who', { 名字: '明明' }, T新)
  验('whale_who：没绑卡如实说没有卡级数据', !谁无卡.isError && 谁无卡.text.includes('还没绑人设卡'), 谁无卡.text)
  const 谁坏 = await 调(mcp, 'whale_who', { 名字: '明明' }, T坏)
  验('whale_who：绑定悬空报身份数据暂不可用', 谁坏.isError && 谁坏.text.includes('身份数据暂不可用'), 谁坏.text)

  // ── ③ whale_todo ──
  const 待 = await 调(mcp, 'whale_todo', {}, T)
  验('whale_todo：默认只看待着的（含在意 / 期限 / 默契 / 路径打码）', !待.isError && 待.text.includes('画一张画') && 待.text.includes('一起去海边') && 待.text.includes('在意 0.8') && 待.text.includes('期限 20') && 待.text.includes('默契') && 待.text.includes('[路径]') && !待.text.includes('早就做完'), 待.text)
  验('whale_todo：不泄露绝对路径 / 内部字段', !/secret|提过|上次|已扣/.test(待.text), 待.text)
  const 全 = await 调(mcp, 'whale_todo', { 状态: '全部' }, T)
  验('whale_todo 状态=全部：超连已完 / 已废一起看', !全.isError && 全.text.includes('早就做完的事') && 全.text.includes('[已完]'), 全.text)
  const 空 = await 调(mcp, 'whale_todo', {}, T新)
  验('whale_todo：没书的线程如实说一条也没有', !空.isError && 空.text.includes('一条也没有'), 空.text)
  const 坏书 = await 调(mcp, 'whale_todo', {}, T坏书)
  验('whale_todo：关系书坏了如实说读不了（不冒充空的）', 坏书.isError && 坏书.text.includes('待办清单这会儿读不了'), 坏书.text)

  // ── ④ whale_scene ──
  const 景列 = await 调(mcp, 'whale_scene', {}, T)
  验('whale_scene：列清单（显示名 / 键名 / 四轴 / 总结）', !景列.isError && 景列.text.includes('白米饭（键名 大白饭）') && 景列.text.includes('海岸') && 景列.text.includes('好恶 +0.90') && 景列.text.includes('惧怕 5%') && 景列.text.includes('松软的大白饭'), 景列.text)
  验('whale_scene：清单不含系统推 / 内部诊断', !/系统推|内部诊断/.test(景列.text), 景列.text)
  const 景详 = await 调(mcp, 'whale_scene', { 名字: '白米饭' }, T)
  验('whale_scene：按显示名查到那一条（四轴 / 看法 / 总结 / 别名 / 标签 / 配图）', !景详.isError && 景详.text.includes('【景物】白米饭（键名 大白饭）') && 景详.text.includes('好恶 +0.90 / 吸引 +0.80 / 惧怕 5% / 熟悉 90%') && 景详.text.includes('看法：') && 景详.text.includes('[路径]') && 景详.text.includes('松软的大白饭') && 景详.text.includes('别名：米饭') && 景详.text.includes('标签：食物') && 景详.text.includes('配图：img-aaaaaa1'), 景详.text)
  验('whale_scene：详页不含绝对路径 / 系统推', !/secret|系统推|内部诊断/.test(景详.text), 景详.text)
  const 景别 = await 调(mcp, 'whale_scene', { 名字: '米饭' }, T)
  验('whale_scene：按别名也能查到同一条', !景别.isError && 景别.text.includes('大白饭') && 景别.text.includes('松软的大白饭'), 景别.text)
  const 景撞 = await 调(mcp, 'whale_scene', { 名字: '同名' }, T)
  验('whale_scene：显示名撞两条列候选、不猜', !景撞.isError && 景撞.text.includes('不止一条') && 景撞.text.includes('「甲」') && 景撞.text.includes('「乙」'), 景撞.text)
  const 景无 = await 调(mcp, 'whale_scene', { 名字: '没有这个景物' }, T)
  验('whale_scene：查不到如实说没有', !景无.isError && 景无.text.includes('没有'), 景无.text)
  const 景场 = await 调(mcp, 'whale_scene', { 类: '场景' }, T)
  验('whale_scene：按类筛只剩场景', !景场.isError && 景场.text.includes('海岸') && !景场.text.includes('白米饭'), 景场.text)
  const 景坏类 = await 调(mcp, 'whale_scene', { 类: '动物' }, T)
  验('whale_scene：类写错报错', 景坏类.isError && 景坏类.text.includes('场景'), 景坏类.text)
  const 景关 = await 调(mcp, 'whale_scene', {}, T关)
  验('whale_scene：关着关系账的会话如实说关着', !景关.isError && 景关.text.includes('关着关系账'), 景关.text)
  const 景空 = await 调(mcp, 'whale_scene', {}, T新)
  验('whale_scene：没书的线程说景物账是空的', !景空.isError && 景空.text.includes('空的'), 景空.text)
  const 景坏书 = await 调(mcp, 'whale_scene', {}, T坏书)
  验('whale_scene：关系书坏了如实说读不了', 景坏书.isError && 景坏书.text.includes('景物卡这会儿读不了'), 景坏书.text)

  // ── ⑤ whale_plan ──
  const 台 = await 调(mcp, 'whale_plan', {}, T)
  验('whale_plan：读到此刻手头 + 目标栈，路径打码', !台.isError && 台.text.includes('此刻手头：1. 写第6项') && 台.text.includes('[路径]') && 台.text.includes('目标栈：跨harness适配') && !台.text.includes('secret'), 台.text)
  const 台空 = await 调(mcp, 'whale_plan', {}, T新)
  验('whale_plan：没记录的线程如实说空的', !台空.isError && 台空.text.includes('此刻手头：空的') && 台空.text.includes('目标栈：空的'), 台空.text)

  // ── ⑥ whale_common ──
  const 通 = await 调(mcp, 'whale_common', {}, T)
  验('whale_common：读到通用称呼名单', !通.isError && 通.text.includes('大肥鱼、小鱼'), 通.text)

  // ── ⑦ whale_photo ──
  const 图 = await 调(mcp, 'whale_photo', {}, T)
  验('whale_photo：列出图库（说明打码 / 标签 / 尺寸 / 挂卡 / 可能重复）', !图.isError && 图.text.includes('图库 3 张') && 图.text.includes('img-aaaaaa1') && 图.text.includes('[路径]') && 图.text.includes('标签：图像、食物') && 图.text.includes('800×600') && 图.text.includes('挂在「白米饭」') && 图.text.includes('可能重复') && 图.text.includes('还没挂'), 图.text)
  验('whale_photo：不泄露文件路径 / 内部来源', !/secret|\.png|她收的/.test(图.text), 图.text)
  const 图关 = await 调(mcp, 'whale_photo', {}, T关)
  验('whale_photo：关系关着时景物不读（仍能列图）', !图关.isError && 图关.text.includes('图库 3 张') && !图关.text.includes('挂在「白米饭」'), 图关.text)
  const 图坏书 = await 调(mcp, 'whale_photo', {}, T坏书)
  验('whale_photo：景物账坏了如实说读不了', 图坏书.isError && 图坏书.text.includes('图库这会儿读不了'), 图坏书.text)

  // ── ⑧ whale_link ──
  const 链 = await 调(mcp, 'whale_link', {}, T)
  验('whale_link：全库最强链（会话层 + 全局里 A 卡的链，路径打码）', !链.isError && 链.text.includes('苹果酒') && 链.text.includes('银色沙滩') && 链.text.includes('全局里甲卡的旧事') && 链.text.includes('强 0.60') && 链.text.includes('强 0.40') && 链.text.includes('联想 ×3') && 链.text.includes('联想 ×2') && 链.text.includes('[路径]') && !链.text.includes('secret'), 链.text)
  验('whale_link：全局层里 B 卡的链看不到', !链.text.includes('隐藏链接'), 链.text)
  const 链一 = await 调(mcp, 'whale_link', { 记忆: 'mA1' }, T)
  验('whale_link：给编号看它连着谁（支持前几位）', !链一.isError && 链一.text.includes('连着 1 条') && 链一.text.includes('银色沙滩') && 链一.text.includes('联想 ×2'), 链一.text)
  const 链全 = await 调(mcp, 'whale_link', { 记忆: 'gA1' }, T)
  验('whale_link：全局里 A 卡的记忆也查得到', !链全.isError && 链全.text.includes('连着 1 条') && 链全.text.includes('银色沙滩') && 链全.text.includes('强 0.60'), 链全.text)
  const 链无 = await 调(mcp, 'whale_link', { 记忆: 'zzz' }, T)
  验('whale_link：没有的编号如实说', !链无.isError && 链无.text.includes('没有编号'), 链无.text)
  const 链坏 = await 调(mcp, 'whale_link', {}, T坏)
  验('whale_link：绑定悬空报记忆暂不可用', 链坏.isError && 链坏.text.includes('记忆暂不可用'), 链坏.text)

  // ── ⑨ 只读承诺：一个新线程的空查也没建任何文件；所有查询前后整个目录没变 ──
  const 空后书 = fs.existsSync(关系存储.书文件('codex:' + T新))
  验('查一个没书的线程不会给它新建关系书', 空后书 === false)
  验('只读工具全程没改 / 没多任何文件', 快照(emo) === 前快照)
} catch (e) {
  fail++
  console.log('✗ 测试抛错：' + ((e && e.stack) || e))
}
try { if (mcp) mcp.child.kill() } catch { /* ignore */ }

console.log(fail ? ('✗ ' + fail + ' 项没过 / 通过 ' + pass) : ('全过 ' + pass + ' 项'))
process.exitCode = fail ? 1 : 0
