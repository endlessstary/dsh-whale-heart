// 测试：GPT 短期态度复核（2026-12-20）六项修复 + 发起联想到这里落盘的完整路径
//   ① 存未了不再截断（别的人设卡的旧未了不被挤掉）
//   ② 评估带短期意图时：过滤掉也不转长期；无短期时正常计分
//   ③ 景物关联带上「这一句」、任务归属核验、错误有诊断（模型真的被调到）
//   ④ 等待期间撤销 A：B 不得记录；来源撤销时连带撤销关联记录（保留历史）
//   ⑤ 等待期间 B 被同名新编号卡替换：跳过；改名 / 合并（并自）仍认得出；无编号旧卡发任务前补号
//   ⑥ 反复发生不算「想起同一段旧事」
import './_isolated.mjs'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const 根 = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dsh = process.env.DSH_HOME
const emo = path.join(dsh, 'emotion-memory')
const fish = path.join(dsh, 'fish-memory')
for (const d of [emo, fish, path.join(emo, '关系'), path.join(dsh, 'worlds', 'default'), path.join(emo, '人设卡数据', 'A')]) fs.mkdirSync(d, { recursive: true })

const T1 = 'b0000000-0000-4000-8000-000000000001'
const 卡档 = path.join(emo, '人设卡.json')
const 写 = (f, j) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(j), 'utf8') }
const 读 = (f) => JSON.parse(fs.readFileSync(f, 'utf8'))
写(卡档, { 卡: [{ id: 'A', 名: '甲' }, { id: 'B', 名: '乙' }], 绑定: { ['codex:' + T1]: 'A' }, 绑定版本: 0, 会话版本: {} })
写(path.join(emo, 'config.json'), {
  注入: true, 自动变动播报: true, 节律时区: 'Asia/Shanghai', 首次引导: false, 关系账: true, 关系进注入: false,
  底色注入: false, 短期计划: false, 目标栈: false, 景物注入: false, 记忆注入: false, 向量检索: false, 自动扩词: false,
})
写(path.join(dsh, 'fish-memory-config.json'), { 模式: 'session', policy: { dailyQuota: 50, autoExpand: false } })
写(path.join(dsh, 'worlds', 'default', 'life.json'), { homeSessionId: 's1' })
写(path.join(emo, '人设卡数据', 'A', '关系.json'), { 版本: 1, 关系: { 小明: { 编号: 'id-xm', 亲: 0.3, 敌: 0, 信: 0.3, 次: 1 } }, 来源: {}, 人来源: {} })

const 真now = Date.now
const 每日计划 = await import(new URL('../lib/每日计划.js', import.meta.url).href)
const 写入口 = await import(new URL('../lib/写入口.js', import.meta.url).href)
const 只读桥 = await import(new URL('../lib/只读桥.js', import.meta.url).href)
const 更多查询 = await import(new URL('../lib/更多查询.js', import.meta.url).href)
const 人设绑定 = await import(new URL('../lib/人设绑定.js', import.meta.url).href)
const 短期态度 = await import(new URL('../lib/短期态度.js', import.meta.url).href)
const 关系 = await import(new URL('../lib/关系.js', import.meta.url).href)
const 短期联想 = await import(new URL('../lib/短期联想.js', import.meta.url).href)

let pass = 0, fail = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) pass++; else { fail++; console.log('✗ ' + 名 + '  ' + 详情) } }
const 近 = (a, b, 容差 = 1e-6) => Math.abs(Number(a) - Number(b)) <= 容差
const 睡 = (ms) => new Promise((r) => setTimeout(r, ms))

const agentsList = []
function 造agent(id) {
  const tools = {}
  const 会 = { id: 'session-' + id, snapshotEvents: () => [] }
  const a = {
    session: 会, tools, turnStops: [], options: { provider: 'offline', model: 'stub' }, sections: {}, 注入: () => '',
    ctx: {
      on() { return () => {} },
      systemPrompt: { context() { return () => {} }, section() { return () => {} } },
      tools: { register(t) { tools[t.name] = t; return () => {} } },
    },
  }
  agentsList.push(a)
  return a
}
造agent('s1')
const ctx = {
  get: (k) => (k === 'connection' ? { requestRejection: () => null } : null),
  webServer: { register() { return () => {} } },
  tools: { register() { return () => {} } },
  agents: { list: () => agentsList, get: (id) => agentsList.find((a) => a.session.id === id) || null },
  sessions: { get: (id) => { const a = agentsList.find((x) => x.session.id === id); return a ? a.session : null } },
  sessionTitle: { get: () => null },
  effect: (cb, title) => { if (!title || title.includes('挂载注入')) cb() },
  on() {}, interval() {},
  llm: { async *stream() { throw Error('offline') } },
}
const 插件 = await import(new URL('../lib/index.js', import.meta.url).href)
插件.apply(ctx)
await 睡(300)
for (let i = 0; i < 80 && !fs.existsSync(写入口.写入口token文件(dsh)); i += 1) await 睡(50)
await 睡(100)

let 序 = 0
const 写请求 = (op, args) => 写入口.发写请求({ op, harness: 'codex', threadId: T1, turnId: 't' + (++序), callId: 'c' + 序, args }, { 配置目录: dsh, 对象: '身份数据', 超时毫秒: 8000 })
const 未了文件 = () => {
  const f = fs.readdirSync(path.join(emo, '关系')).find((x) => x.includes('codex') && x.endsWith('.json'))
  return path.join(emo, '关系', f)
}
const T0 = Date.parse('2026-12-20T12:00:00+08:00')
const H = 3600000

try {
  // ① 存未了不截断：A 留 1 条 → 换到乙 → 乙 199 条 + 新加 1 条 → 甲那条还在；换回甲能查能结算
  const 加甲 = await 写请求('todo_write', { action: 'add', 事: '甲的约定', 欠方: '对方', 谁: '小明' })
  const 甲id = String(加甲.result && 加甲.result.message || '').match(/未了 #(t\w+)/)?.[1] || ''
  验('预备：甲写进 1 条未了', Boolean(甲id))
  let 版 = 读(卡档).绑定版本 || 0
  const 换乙 = 人设绑定.绑定卡(卡档, { 会话: 'codex:' + T1, 卡: 'B', 模式: '封存', 预期版本: 版 })
  验('封存换到乙卡', 换乙.ok, JSON.stringify(换乙))
  {
    const f = 未了文件()
    const j = 读(f)
    for (let i = 1; i < 200; i += 1) j.未了.push({ id: 'x' + i, 事: '乙' + i, 状态: '待', 人设卡: 'B' })
    写(f, j)
  }
  const 加乙 = await 写请求('todo_write', { action: 'add', 事: '乙新事项', 欠方: '我' })
  const 乙后 = 读(未了文件())
  验('写乙的新事项后：甲的旧未了没被挤掉（整本 201 条）', 加乙.result?.ok && 乙后.未了.length === 201 && 乙后.未了.some((x) => x.id === 甲id), JSON.stringify({ ok: 加乙.result?.ok, 数: 乙后.未了.length, 甲在: 乙后.未了.some((x) => x.id === 甲id) }))
  验('乙看不到甲的未了（归属仍按卡）', !更多查询.查未了(T1, {}).文本.includes('甲的约定'))
  版 = 读(卡档).绑定版本 || 0
  const 换回 = 人设绑定.绑定卡(卡档, { 会话: 'codex:' + T1, 卡: 'A', 模式: '封存', 预期版本: 版 })
  验('换回甲卡：甲的未了原 ID 查得到', 换回.ok && 更多查询.查未了(T1, {}).文本.includes('甲的约定'), 更多查询.查未了(T1, {}).文本)
  const 甲完 = await 写请求('todo_write', { action: '完', id: 甲id })
  验('换回甲卡后原 ID 能结算', 甲完.result?.ok, JSON.stringify(甲完))

  // ② 评估带短期意图（回忆）：命中与冷却都不转长期；不带短期时正常计分
  const 源 = fs.readFileSync(path.join(根, 'lib/index.js'), 'utf8')
  const piece = (a, b) => { const i = 源.indexOf(a); const j = 源.indexOf(b, i); if (i < 0 || j < 0) throw Error('找不到片段：' + a); return 源.slice(i, j) }
  const 接线 = (code, v) => Function(...Object.keys(v), '"use strict";' + code)(...Object.values(v))
  const 短块 = piece('const 短原 = (!只记在场', '// 2026-12-20（短期态度 · 针对性缓和）') + '; return [有短, 表下.小明.亲, 表下.小明.短期态度 || []]'
  const 跑评估 = (表新, 评估伤, 忆们 = ['m']) => 接线(短块, {
    现下: T0, 只记在场: false, 评估伤,
    想起来的: { 命中: true }, 想起给: { 命中: true, 记忆们: 忆们.map((id) => ({ id })) },
    表新, 核: { 目标: '小明' }, 短期事件号: () => 'evt-new', key: 'k', 本座: null, 抓轮: 1, 抓标: '',
    配置: { 主人名字: '' }, 渠道从: () => '', 身份: {}, 这一句: '', 主人号: false, 账号: '',
    记一次: 关系.记一次, 回忆冷却中: 短期态度.回忆冷却中, 加评估短期: 短期态度.加评估短期, 短期默认: 短期态度.短期默认,
    合并来源记忆项: 短期态度.合并来源记忆项,
  })
  const 表空 = { 小明: { 编号: 'id-xm', 亲: 0.4, 信: 0.3, 敌: 0 } }
  const eval短 = { 短期: [{ 偏移: { 亲: 0.1 }, 来源记忆: 'm', 来源: '回忆' }], desirability: 1, confidence: 100 }
  const 首次 = 跑评估(表空, eval短)
  验('回忆命中：写短期、长期亲近保持 0.40', 首次[0] === true && 近(首次[1], 0.40) && 首次[2].length === 1, JSON.stringify(首次))
  const 表冷却 = { 小明: { 编号: 'id-xm', 亲: 0.4, 信: 0.3, 敌: 0, 短期态度: [{ 事件ID: 'ev0', 来源: '回忆', 来源记忆: 'm', 发生于: new Date(T0 - 1 * H).toISOString(), 半衰小时: 4, 偏移: { 亲: 0.1 } }] } }
  const 冷却 = 跑评估(表冷却, eval短)
  验('回忆在冷却里：不写短期、也不转长期（仍 0.40，不变 0.43）', 冷却[0] === false && 近(冷却[1], 0.40), JSON.stringify(冷却))
  const 对照 = 跑评估(表空, { 短期: [], desirability: 1, confidence: 100 })
  验('对照：评估里没有短期时，长期仍按原规则计分（亲 > 0.40）', 对照[0] === false && 对照[1] > 0.40, JSON.stringify(对照))

  // ②b 同轮同目标同来源记忆：两条同轴只算一次；不同轴 / 不同记忆 / 无来源各按各的
  {
    const m同 = [{ 来源记忆: 'm', 偏移: { 亲: 0.03 } }, { 来源记忆: 'm', 偏移: { 亲: 0.03 } }]
    const 同 = 跑评估(表空, { 短期: m同, desirability: 1, confidence: 100 }, ['m'])
    const 短1 = 同[2].filter((x) => x.来源记忆 === 'm')
    验('同轮同记忆同轴两项：合并成 1 条、亲只加 0.03（不叠成 0.06）', 短1.length === 1 && 近(短期态度.短期和(短1, { 对象: '人际', 现在: T0 }).亲, 0.03), JSON.stringify(同[2]))
    const 异轴 = 跑评估(表空, { 短期: [{ 来源记忆: 'm', 偏移: { 亲: 0.03 } }, { 来源记忆: 'm', 偏移: { 敌: 0.05 } }], desirability: 1, confidence: 100 }, ['m'])
    验('同轮同记忆不同轴：合成 1 条、两轴都保留', 异轴[2].length === 1 && 近(异轴[2][0].偏移.亲, 0.03) && 近(异轴[2][0].偏移.敌, 0.05), JSON.stringify(异轴[2]))
    const 异忆 = 跑评估(表空, { 短期: [{ 来源记忆: 'm', 偏移: { 亲: 0.03 } }, { 来源记忆: 'm2', 偏移: { 亲: 0.03 } }], desirability: 1, confidence: 100 }, ['m', 'm2'])
    验('同轮不同记忆：各自保留，亲可加 0.06', 异忆[2].length === 2 && 近(短期态度.短期和(异忆[2], { 对象: '人际', 现在: T0 }).亲, 0.06), JSON.stringify(异忆[2]))
    const 无源 = 跑评估(表空, { 短期: [{ 偏移: { 亲: 0.03 } }, { 偏移: { 亲: 0.03 } }], desirability: 1, confidence: 100 }, [])
    验('无来源记忆的独立直接体验不去重（两条都留）', 无源[2].length === 2 && 近(短期态度.短期和(无源[2], { 对象: '人际', 现在: T0 }).亲, 0.06), JSON.stringify(无源[2]))
  }

  // ③/④/⑤ 景物关联：模拟读写 + 模拟模型走完整路径
  const 录A = (偏移, 事件ID = 'e') => ({ 事件ID, 发生于: new Date(T0).toISOString(), 半衰小时: 4, 偏移 })
  const 造景物依赖 = (初表, 小问, 选项 = {}) => {
    const 态 = { 表: JSON.parse(JSON.stringify(初表)), 存了: 0, 调用: 0, 提示: [], 日志: [], 错: [], 归属: 选项.归属 ?? { 卡: 'A' } }
    const 依赖 = {
      读景物全: () => ({ 表: 固态(态.表) }),
      存景物: (基, 表) => { 态.表 = JSON.parse(JSON.stringify(表)); 态.存了 += 1; return true },
      当前归属: () => 态.归属,
      归属相同: (a, b) => JSON.stringify(a) === JSON.stringify(b),
      小问: async (_c, _a, 系统, 用户, 上限) => { 态.调用 += 1; 态.提示.push(用户); return 小问(态, 系统, 用户, 上限) },
      记错: (标) => { 态.错.push(标) },
      记日志: (文) => { 态.日志.push(文) },
    }
    return { 态, 依赖 }
  }
  // 固态：模拟读盘，拿的是独立副本（免得函数里的原地改直接穿透到「表」）
  const 固态 = (表) => JSON.parse(JSON.stringify(表))

  const 景初 = () => ({
    海边小屋: { 编号: 'ga', 类: '场景', 显示: '海边小屋', 别名: ['小屋'], 好恶: 0.3, 短期态度: [录A({ 好恶: 0.06 })] },
    森林木屋: { 编号: 'gb', 类: '场景', 显示: '森林木屋', 别名: ['小屋'], 好恶: 0.1 },
  })
  {
    const { 态, 依赖 } = 造景物依赖(景初(), () => '{"对象":1,"档":"同类","偏移":{"好恶":0.012}}')
    await 短期联想.做景物关联({ ctx, agent: null, key: 'k', 甲名: '海边小屋', 甲条: { 编号: 'ga' }, 直接偏移: { 好恶: 0.06 }, 事件ID: 'e', 这一句: '听说海边小屋多了个电饭锅', 直接名们: ['海边小屋'], 任务归属: { 卡: 'A' }, 依赖 })
    const B = 态.表.森林木屋
    验('景物关联正常路径：模型被调 1 次、提示里带上这一句、B 入账且来源对象编号是 A', 态.调用 === 1 && 态.提示[0].includes('听说海边小屋多了个电饭锅') && Array.isArray(B.短期态度) && B.短期态度.length === 1 && B.短期态度[0].来源对象编号 === 'ga' && 近(B.短期态度[0].偏移.好恶, 0.012), JSON.stringify({ 调用: 态.调用, B: B.短期态度, 错: 态.错 }))
    验('景物关联：长期值 / 次数没被联想碰', B.好恶 === 0.1 && B.次数 === undefined)
  }
  {
    // 撤销 A（等待模型期间）：B 不得记录
    const { 态, 依赖 } = 造景物依赖(景初(), (s) => { s.表.海边小屋.短期态度 = 短期态度.撤销短期态度(s.表.海边小屋.短期态度, { 事件ID: 'e', 操作号: 'op', 对象: '景物' }).录; return '{"对象":1,"档":"同类","偏移":{"好恶":0.012}}' })
    await 短期联想.做景物关联({ ctx, agent: null, key: 'k', 甲名: '海边小屋', 甲条: { 编号: 'ga' }, 直接偏移: { 好恶: 0.06 }, 事件ID: 'e', 这一句: 'x', 直接名们: ['海边小屋'], 任务归属: { 卡: 'A' }, 依赖 })
    验('等待期间 A 被撤销：B 不写（撤销的留档不算还在）', 态.调用 === 1 && !态.表.森林木屋.短期态度, JSON.stringify(态.表.森林木屋))
  }
  {
    // 等待期间 B 被同名不同编号的新卡替换：跳过
    const { 态, 依赖 } = 造景物依赖(景初(), (s) => { s.表.森林木屋 = { 编号: 'new2', 类: '场景', 显示: '森林木屋', 别名: ['小屋'], 好恶: 0.2 }; return '{"对象":1,"档":"同类","偏移":{"好恶":0.012}}' })
    await 短期联想.做景物关联({ ctx, agent: null, key: 'k', 甲名: '海边小屋', 甲条: { 编号: 'ga' }, 直接偏移: { 好恶: 0.06 }, 事件ID: 'e', 这一句: 'x', 直接名们: ['海边小屋'], 任务归属: { 卡: 'A' }, 依赖 })
    验('等待期间 B 换成同名新编号卡：新卡不得记录', 态.调用 === 1 && !态.表.森林木屋.短期态度, JSON.stringify(态.表.森林木屋))
  }
  {
    // 任务归属变了：不调模型、不写
    const { 态, 依赖 } = 造景物依赖(景初(), () => '{"对象":1,"档":"同类","偏移":{"好恶":0.012}}')
    态.归属 = { 卡: 'B' }
    await 短期联想.做景物关联({ ctx, agent: null, key: 'k', 甲名: '海边小屋', 甲条: { 编号: 'ga' }, 直接偏移: { 好恶: 0.06 }, 事件ID: 'e', 这一句: 'x', 直接名们: ['海边小屋'], 任务归属: { 卡: 'A' }, 依赖 })
    验('任务归属对不上：景物关联不调模型、不写', 态.调用 === 0 && !态.表.森林木屋.短期态度)
  }
  {
    // 出错时记错（不空吞）
    const { 态, 依赖 } = 造景物依赖(景初(), () => { throw Error('模型炸了') })
    await 短期联想.做景物关联({ ctx, agent: null, key: 'k', 甲名: '海边小屋', 甲条: { 编号: 'ga' }, 直接偏移: { 好恶: 0.06 }, 事件ID: 'e', 这一句: 'x', 直接名们: ['海边小屋'], 任务归属: { 卡: 'A' }, 依赖 })
    验('关联出错写进记错（不再静默吞掉）', 态.错.length === 1 && /模型炸了/.test(态.错[0]), JSON.stringify(态.错))
  }
  {
    // B 改名（同一编号）：正例
    const { 态, 依赖 } = 造景物依赖(景初(), (s) => { s.表['林中小屋'] = s.表.森林木屋; delete s.表.森林木屋; return '{"对象":1,"档":"同类","偏移":{"好恶":0.012}}' })
    await 短期联想.做景物关联({ ctx, agent: null, key: 'k', 甲名: '海边小屋', 甲条: { 编号: 'ga' }, 直接偏移: { 好恶: 0.06 }, 事件ID: 'e', 这一句: 'x', 直接名们: ['海边小屋'], 任务归属: { 卡: 'A' }, 依赖 })
    验('等待期间 B 改名（编号不变）：按编号认得出，记录写进新名', 态.表['林中小屋'] && 态.表['林中小屋'].短期态度?.length === 1 && !态.表.森林木屋, JSON.stringify(态.表))
  }
  {
    // B 合并进另一条（旧编号进 并自）：正例
    const { 态, 依赖 } = 造景物依赖(景初(), (s) => { s.表['大木屋'] = { 编号: 'gc', 并自: ['gb'], 类: '场景', 好恶: 0.1 }; delete s.表.森林木屋; return '{"对象":1,"档":"同类","偏移":{"好恶":0.012}}' })
    await 短期联想.做景物关联({ ctx, agent: null, key: 'k', 甲名: '海边小屋', 甲条: { 编号: 'ga' }, 直接偏移: { 好恶: 0.06 }, 事件ID: 'e', 这一句: 'x', 直接名们: ['海边小屋'], 任务归属: { 卡: 'A' }, 依赖 })
    验('等待期间 B 被合并（旧编号在并自里）：记录写进合并后的卡', 态.表['大木屋'] && 态.表['大木屋'].短期态度?.length === 1, JSON.stringify(态.表))
  }
  {
    // A 一开始就撤销了：不调模型
    const 初 = 景初()
    初.海边小屋.短期态度 = 短期态度.撤销短期态度(初.海边小屋.短期态度, { 事件ID: 'e', 操作号: 'op', 对象: '景物' }).录
    const { 态, 依赖 } = 造景物依赖(初, () => '{"对象":1,"档":"同类","偏移":{"好恶":0.012}}')
    await 短期联想.做景物关联({ ctx, agent: null, key: 'k', 甲名: '海边小屋', 甲条: { 编号: 'ga' }, 直接偏移: { 好恶: 0.06 }, 事件ID: 'e', 这一句: 'x', 直接名们: ['海边小屋'], 任务归属: { 卡: 'A' }, 依赖 })
    验('A 已撤销：景物关联不调模型', 态.调用 === 0)
  }
  // 再复核 #3：等待期间 A 吸收 B / B 吸收 A / 二者并入同一张 → 最终同一个键，跳过；不能给 A 加 e:联
  {
    const 吸收 = (s) => { s.表.海边小屋 = { ...s.表.海边小屋, 并自: ['gb'] }; delete s.表.森林木屋; return '{"对象":1,"档":"同类","偏移":{"好恶":0.012}}' }
    const { 态, 依赖 } = 造景物依赖(景初(), 吸收)
    await 短期联想.做景物关联({ ctx, agent: null, key: 'k', 甲名: '海边小屋', 甲条: { 编号: 'ga' }, 直接偏移: { 好恶: 0.06 }, 事件ID: 'e', 这一句: 'x', 直接名们: ['海边小屋'], 任务归属: { 卡: 'A' }, 依赖 })
    验('二复核 #3：A 吸收 B 后 → 跳过，A 自己不长出 e:联', !态.表.海边小屋.短期态度.some((x) => x.事件ID === 'e:联') && 态.表.海边小屋.短期态度.length === 1, JSON.stringify(态.表.海边小屋.短期态度))
  }
  {
    const 被吸收 = (s) => { s.表.森林木屋 = { ...s.表.森林木屋, 并自: ['ga'] }; delete s.表.海边小屋; return '{"对象":1,"档":"同类","偏移":{"好恶":0.012}}' }
    const { 态, 依赖 } = 造景物依赖(景初(), 被吸收)
    await 短期联想.做景物关联({ ctx, agent: null, key: 'k', 甲名: '海边小屋', 甲条: { 编号: 'ga' }, 直接偏移: { 好恶: 0.06 }, 事件ID: 'e', 这一句: 'x', 直接名们: ['海边小屋'], 任务归属: { 卡: 'A' }, 依赖 })
    验('二复核 #3：B 吸收 A 后 → 跳过，不写', !Array.isArray(态.表.森林木屋.短期态度) || 态.表.森林木屋.短期态度.length === 0, JSON.stringify(态.表.森林木屋))
  }
  {
    const 并进C = (s) => { s.表.大屋 = { 编号: 'gc', 并自: ['ga', 'gb'], 类: '场景', 好恶: 0.1 }; delete s.表.海边小屋; delete s.表.森林木屋; return '{"对象":1,"档":"同类","偏移":{"好恶":0.012}}' }
    const { 态, 依赖 } = 造景物依赖(景初(), 并进C)
    await 短期联想.做景物关联({ ctx, agent: null, key: 'k', 甲名: '海边小屋', 甲条: { 编号: 'ga' }, 直接偏移: { 好恶: 0.06 }, 事件ID: 'e', 这一句: 'x', 直接名们: ['海边小屋'], 任务归属: { 卡: 'A' }, 依赖 })
    验('二复核 #3：二者并入同一张后 → 跳过，不写', !Array.isArray(态.表.大屋.短期态度) || 态.表.大屋.短期态度.length === 0, JSON.stringify(态.表.大屋))
  }

  // ④ 连带撤销：随来源撤销只撤这种关联记录，保留历史；直接 / 别的来源不动
  {
    const 录 = [
      短期态度.加短期态度([], { ...录A({ 亲: -0.15 }, 'e'), 来源: '直接相处' }, { 对象: '人际', 现在: T0 }).录[0],
    ]
    const 关联 = { 事件ID: 'e:联', 来源: '关联', 影响类: '关联', 来源对象编号: 'a', 发生于: new Date(T0).toISOString(), 半衰小时: 1, 偏移: { 亲: 0.02 } }
    const 别的 = { ...关联, 事件ID: 'x:联' }
    const 扫 = 短期态度.随来源撤销([...录, 关联, 别的], { 来源事件ID: 'e', 操作号: 'undo-1', 时间: T0 + 1000, 对象: '人际' })
    const 后关联 = 扫.录.find((x) => x.事件ID === 'e:联')
    验('随来源撤销：只撤 e:联，留撤销历史；直接记录与别的关联不动', 扫.数 === 1 && 后关联.撤销 && 后关联.撤销.操作号 === 'undo-1' && 后关联.偏移.亲 === 0.02 && !扫.录.find((x) => x.事件ID === 'e').撤销 && !扫.录.find((x) => x.事件ID === 'x:联').撤销, JSON.stringify(扫.录))
    const 再扫 = 短期态度.随来源撤销(扫.录, { 来源事件ID: 'e', 操作号: 'undo-2', 时间: T0 + 2000, 对象: '人际' })
    验('随来源撤销：已撤销的关联不重复改', 再扫.数 === 0)
  }

  // ③/④/⑤ 人际关联
  const 造人际依赖 = (初表, 小问, 选项 = {}) => {
    const 态 = { 表: JSON.parse(JSON.stringify(初表)), 存了: 0, 调用: 0, 提示: [], 日志: [], 错: [], 归属: 选项.归属 ?? { 卡: 'A' } }
    const 依赖 = {
      读关系表: () => JSON.parse(JSON.stringify(态.表)),
      存关系表: (_k, 表) => { 态.表 = JSON.parse(JSON.stringify(表)); 态.存了 += 1; return true },
      当前归属: () => 态.归属,
      归属相同: (a, b) => JSON.stringify(a) === JSON.stringify(b),
      小问: async (_c, _a, _系统, 用户, _上限) => { 态.调用 += 1; 态.提示.push(用户); return 小问(态, 用户) },
      记错: (标) => { 态.错.push(标) },
      记日志: (文) => { 态.日志.push(文) },
    }
    return { 态, 依赖 }
  }
  const 人初 = () => ({
    小明: { 编号: 'a', 亲: 0.6, 敌: 0.1, 信: 0.5, 短期态度: [录A({ 亲: -0.15 })] },
    小红: { 编号: 'b', 亲: 0.4, 敌: 0.1, 信: 0.4 },
  })
  const 人跑 = (态) => 短期联想.做人际关联({ ctx, agent: null, key: 'k', 甲名: '小明', 直接偏移: { 亲: -0.15 }, 事件ID: 'e', 这一句: '小红说小明坏话', 任务归属: { 卡: 'A' }, 依赖: 态.依赖 })
  {
    const { 态, 依赖 } = 造人际依赖(人初(), () => '{"对象":1,"档":"同类","偏移":{"亲":0.02}}')
    await 人跑({ 态, 依赖 })
    const B = 态.表.小红
    验('人际关联正常路径：B 入账、只改亲近、来源对象编号是 A 的内部编号', 态.调用 === 1 && Array.isArray(B.短期态度) && B.短期态度.length === 1 && 近(B.短期态度[0].偏移.亲, 0.02) && B.短期态度[0].偏移.敌 === undefined && B.短期态度[0].来源对象编号 === 'a' && B.亲 === 0.4, JSON.stringify(B))
  }
  {
    // 等待期间撤销 A → B 不写
    const { 态, 依赖 } = 造人际依赖(人初(), (s) => { s.表.小明.短期态度 = 短期态度.撤销短期态度(s.表.小明.短期态度, { 事件ID: 'e', 操作号: 'op' }).录; return '{"对象":1,"档":"同类","偏移":{"亲":0.02}}' })
    await 人跑({ 态, 依赖 })
    验('人际：等待期间 A 被撤销 → B 不写', 态.调用 === 1 && !态.表.小红.短期态度, JSON.stringify(态.表.小红))
  }
  {
    // 等待期间 B 换成同名新编号卡 → 跳过
    const { 态, 依赖 } = 造人际依赖(人初(), (s) => { s.表.小红 = { 编号: 'new-b', 亲: 0.4, 敌: 0.1, 信: 0.4 }; return '{"对象":1,"档":"同类","偏移":{"亲":0.02}}' })
    await 人跑({ 态, 依赖 })
    验('人际：B 换成同名新编号卡 → 新卡不得记录（不按名字写）', 态.调用 === 1 && !态.表.小红.短期态度, JSON.stringify(态.表.小红))
  }
  {
    // B 改名（编号不变）→ 认得出
    const { 态, 依赖 } = 造人际依赖(人初(), (s) => { s.表.小红帽 = s.表.小红; delete s.表.小红; return '{"对象":1,"档":"同类","偏移":{"亲":0.02}}' })
    await 人跑({ 态, 依赖 })
    验('人际：B 改名（编号不变）→ 按编号认得出，记录写进新名', 态.表.小红帽 && 态.表.小红帽.短期态度?.length === 1 && !态.表.小红, JSON.stringify(态.表))
  }
  {
    // B 被合并（旧编号在并自）→ 写进合并后的卡
    const { 态, 依赖 } = 造人际依赖(人初(), (s) => { s.表.小红花 = { 编号: 'c', 并自: ['b'], 亲: 0.5, 敌: 0.1, 信: 0.5 }; delete s.表.小红; return '{"对象":1,"档":"同类","偏移":{"亲":0.02}}' })
    await 人跑({ 态, 依赖 })
    验('人际：B 被合并（旧编号在并自里）→ 记录写进合并后的卡', 态.表.小红花 && 态.表.小红花.短期态度?.length === 1, JSON.stringify(态.表))
  }
  {
    // 无编号旧卡：发任务前补号
    const 初 = 人初()
    delete 初.小红.编号
    const { 态, 依赖 } = 造人际依赖(初, () => '{"对象":1,"档":"同类","偏移":{"亲":0.02}}')
    await 人跑({ 态, 依赖 })
    const B = 态.表.小红
    验('人际：无编号旧卡在发任务前补号，记录照写', 态.调用 === 1 && typeof B.编号 === 'string' && B.编号.length > 20 && B.短期态度?.length === 1, JSON.stringify({ 编号: B.编号, 短: B.短期态度 }))
  }
  {
    // 任务归属变了：不调模型
    const { 态, 依赖 } = 造人际依赖(人初(), () => '{"对象":1,"档":"同类","偏移":{"亲":0.02}}')
    态.归属 = { 卡: 'B' }
    await 人跑({ 态, 依赖 })
    验('人际：任务归属对不上 → 不调模型、不写', 态.调用 === 0 && !态.表.小红.短期态度)
  }
  {
    // 出错写记错
    const { 态, 依赖 } = 造人际依赖(人初(), () => { throw Error('模型炸了') })
    await 人跑({ 态, 依赖 })
    验('人际关联出错写进记错', 态.错.length === 1 && /模型炸了/.test(态.错[0]), JSON.stringify(态.错))
  }

  // 二复核 · 额外建议：合成联想的贡献事件列表；任一来源撤销 → 一起撤（保留历史）
  {
    const 初 = 人初()
    初.小明.短期态度.push(录A({ 亲: 0.02 }, 'e:1'))   // 2026-12-21：两条来源事件都要真的在（GPT 复核 #1）
    const { 态, 依赖 } = 造人际依赖(初, () => '{"对象":1,"档":"同类","偏移":{"亲":0.02}}')
    await 短期联想.做人际关联({ ctx, agent: null, key: 'k', 甲名: '小明', 直接偏移: { 亲: -0.15 }, 事件ID: 'e', 这一句: '小红说小明坏话', 任务归属: { 卡: 'A' }, 来源事件: ['e', 'e:1'], 依赖 })
    const 记录 = 态.表.小红.短期态度 && 态.表.小红.短期态度[0]
    验('合成联想：来源事件列表记下 e 与 e:1', Boolean(记录) && Array.isArray(记录.来源事件) && 记录.来源事件.join(',') === 'e,e:1', JSON.stringify(记录))
    const 撤一 = 短期态度.随来源撤销(态.表.小红.短期态度, { 来源事件ID: 'e', 操作号: 'undo-1', 时间: T0, 对象: '人际' })
    const 撤二 = 短期态度.随来源撤销(态.表.小红.短期态度, { 来源事件ID: 'e:1', 操作号: 'undo-2', 时间: T0, 对象: '人际' })
    验('任一来源被撤（e 或 e:1）→ 合成联想都跟着撤（保留记录）', 撤一.数 === 1 && 撤一.录[0].撤销 && 撤二.数 === 1 && 撤二.录[0].撤销, JSON.stringify({ 一: 撤一.录, 二: 撤二.录 }))
    const 无关 = 短期态度.随来源撤销(态.表.小红.短期态度, { 来源事件ID: '别的', 操作号: 'undo-3', 时间: T0, 对象: '人际' })
    验('别的来源撤销 → 不误伤', 无关.数 === 0)
  }

  // ⑥ 反复发生：回忆来的不算新经历
  {
    let 回忆录 = []
    for (let i = 2; i >= 0; i -= 1) {
      回忆录 = 短期态度.加评估短期(回忆录, [{ 偏移: { 亲: 0.1 }, 来源记忆: 'm', 来源: '回忆', 原因类: '开心' }], { 对象: '人际', 事件ID: 'ev' + i, 现在: T0 - i * 7 * H })
    }
    验('反复发生：同一记忆想起三次也不算（来源 回忆 / 带来源记忆）', 短期态度.反复发生(回忆录, { 对象: '人际', 现在: T0 }).length === 0, JSON.stringify(短期态度.反复发生(回忆录, { 对象: '人际', 现在: T0 })))
    let 直接录 = []
    for (let i = 0; i < 3; i += 1) {
      直接录 = 短期态度.加短期态度(直接录, { 事件ID: 'd' + i, 发生于: new Date(T0 - i * 3600000).toISOString(), 半衰小时: 4, 偏移: { 亲: -0.05 }, 原因类: '迟到' }, { 对象: '人际', 现在: T0 }).录
    }
    验('反复发生：真正的三次直接经历仍会提示', 短期态度.反复发生(直接录, { 对象: '人际', 现在: T0 }).length === 1)
  }
} catch (e) {
  fail++
  console.log('✗ 测试抛错：' + ((e && e.stack) || e))
} finally {
  Date.now = 真now
}

console.log(fail ? ('✗ ' + fail + ' 项没过 / 通过 ' + pass) : ('全过 ' + pass + ' 项'))
process.exit(fail ? 1 : 0)
