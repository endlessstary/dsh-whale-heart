// 测试：同卡共享身份数据（2026-12-18 第四项）
//   ① 家 → 人设卡的认领：心情睡眠（state.json 家会话那段）、关系（关系/默认.json 的「关系」表）、日记（日记根目录）；
//      旧文件不删不改，未了留会话，旧景物保留副本并迁入卡级景物账里。
//   ② 同卡两个会话：A 写心情 / 关系 / 日记 / 睡眠，B 看得到；不同卡的会话看不到。
//   ③ 会话开关：关掉心情 / 睡眠 / 关系 / 日记的会话不读也不写卡级数据。
//   ④ 无卡会话照旧按会话存。
//   ⑤ 卡级文件并发写不同字段都落盘（跨进程文件锁）。
import './_isolated.mjs'
import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'

const 根 = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const 家 = process.env.USERPROFILE
const dsh = process.env.DSH_HOME
const emo = path.join(dsh, 'emotion-memory')
const fish = path.join(dsh, 'fish-memory')
for (const d of [emo, fish, path.join(emo, '关系'), path.join(emo, '日记'), path.join(dsh, 'worlds', 'default')]) fs.mkdirSync(d, { recursive: true })

const 卡文件 = path.join(emo, '人设卡.json')
fs.writeFileSync(卡文件, JSON.stringify({
  卡: [{ id: 'A', 名: '甲' }, { id: 'B', 名: '乙' }],
  绑定: { home: 'A', s2: 'A', s3: 'B', work: 'A' },
}, null, 2), 'utf8')
fs.writeFileSync(path.join(dsh, 'worlds', 'default', 'life.json'), JSON.stringify({ homeSessionId: 'home' }), 'utf8')
fs.writeFileSync(path.join(dsh, 'fish-memory-config.json'), JSON.stringify({ policy: { dailyQuota: 50, autoExpand: false } }), 'utf8')
fs.writeFileSync(path.join(emo, 'config.json'), JSON.stringify({ 记忆门槛: 0.05, 一次想起几条: 3 }), 'utf8')

const 现在 = Date.now()
const 旧心情 = {
  pad: { e: { P: 0.25, A: 0.1, D: 0.05 }, 词: '安心', 强度: {}, 派生: {}, 混合: [] },
  padAt: 现在 - 60000,
  self: { text: '旧家的心情：窗台有阳光', scores: { 开心: 6 }, at: 现在 - 120000 },
  底: { P: 0.2, A: 0.1, D: 0.05, at: 现在 - 86400000 },
  energy: 63, energyAt: 现在 - 60000, 醒于: 现在 - 3 * 3600000,
  睡点们: [23], 醒点们: [7],
  睡眠记录: [{ 起: 现在 - 10 * 3600000, 止: 现在 - 3 * 3600000 }],
  昨睡: { 起: 现在 - 10 * 3600000, 止: 现在 - 3 * 3600000, 小时: 7, 醒着: 0, 中断: 0, 质量: 0.8 },
  睡债: 0.1,
  history: [{ at: 现在, 理由: '家的旧记录', 置信: 80, 评估: {}, pad: { P: 0.25, A: 0.1, D: 0.05 }, 词: '安心', 精力: 63 }],
  短期计划: ['家的旧短期计划'],
  目标栈: ['家的旧目标'],
  当前关系: { 名: '小明' },
}
fs.writeFileSync(path.join(emo, 'state.json'), JSON.stringify({ sessions: { home: 旧心情, s2: {} } }, null, 2), 'utf8')

const 旧关系 = {
  版本: 1,
  关系: {
    小明: { 亲: 0.8, 敌: 0, 信: 0.7, 次: 3, 看法: '旧家关系：可靠', 昵称: '明明' },
    小红: { 亲: 0.5, 敌: 0, 信: 0.4, 次: 1 },
  },
  未了: [{ id: 'todo-1', 事: '旧未了：买鱼粮', 欠方: '对方' }],
  景物: { 海岸: { 好恶: 0.8, 吸引: 0.7, 怕: 0, 熟: 0.9, 看法: '旧景物：喜欢海岸' } },
}
fs.writeFileSync(path.join(emo, '关系', '默认.json'), JSON.stringify(旧关系, null, 2), 'utf8')
fs.writeFileSync(path.join(emo, '关系', '会话-s2.json'), JSON.stringify({ 版本: 1, 关系: { 旧s2: { 亲: 0.2, 敌: 0, 信: 0.2, 次: 1 } }, 未了: [], 景物: {} }, null, 2), 'utf8')
const 旧日记文 = '# 2020-01-02\n\n## 09:30 早晨\n\n旧的根目录日记：海风很软。\n'
fs.writeFileSync(path.join(emo, '日记', '2020-01-02.md'), 旧日记文, 'utf8')

const 旧关系字节 = fs.readFileSync(path.join(emo, '关系', '默认.json'), 'utf8')
const 旧s2关系字节 = fs.readFileSync(path.join(emo, '关系', '会话-s2.json'), 'utf8')

// ── 起插件：几个会话的 agent 各有一份工具表 ──
const 插件 = await import(new URL('../lib/index.js', import.meta.url).href)
const 卡数据 = await import(new URL('../lib/卡数据.js', import.meta.url).href)
const routes = {}
const agents = new Map()
function 造agent(id) {
  const session = { id: 'session-' + id, snapshotEvents: () => [] }
  const tools = {}
  const agent = {
    session, options: {},
    ctx: {
      on() {},
      systemPrompt: { section() { return () => {} }, context() { return () => {} } },
      tools: { register(t) { tools[t.name] = t; return () => {} } },
    },
    tools,
  }
  agents.set('session-' + id, agent)
  return agent
}
const A家 = 造agent('home'), A2 = 造agent('s2'), A3 = 造agent('s3'), A工 = 造agent('work'), A无 = 造agent('nocard')
const ctx = {
  get: (k) => (k === 'connection' ? { requestRejection: () => null } : null),
  webServer: { register(x) { routes[x.path] = x.handler; return () => {} } },
  tools: { register() { return () => {} } },
  agents: { list: () => [...agents.values()], get: (id) => agents.get(id) || null },
  sessions: { get: (id) => (agents.get(id) || {}).session || null },
  sessionTitle: { get: () => null },
  effect: (cb, title) => { if (!title || !title.includes('挂载注入')) cb() },
  on: () => {}, interval: () => {},
  llm: { async *stream() { throw Error('not allowed') } },
}
const 实例 = 插件.apply(ctx)
const 配置 = 实例.配置()

let pass = 0, fail = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) pass++; else { fail++; console.log('✗ ' + 名 + '  ' + 详情) } }

const 调 = async (pathUrl) => {
  let out = ''
  const 路 = pathUrl.split('?')[0]
  const req = new Request('http://127.0.0.1:3080' + pathUrl, { method: 'GET', headers: { origin: 'http://127.0.0.1:3080' } })
  await routes[路](req, { writeHead() {}, end(x) { out = String(x || '') } })
  try { return JSON.parse(out) } catch { return null }
}
const 今天 = (() => { const d = new Date(); const p = (n) => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) })()
const 卡档 = (卡id) => path.join(emo, '人设卡数据', 卡id)
const 读JSON = (p) => JSON.parse(fs.readFileSync(p, 'utf8'))
const 字节 = (p) => fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null

try {
  验('四个会话的工具都挂上了', Boolean(A家.tools.emo_mood && A2.tools.emo_sleep && A3.tools.emo_diary && A工.tools.emo_trust && A无.tools.emo_mood))

  // ── ① 认领 + 同卡共享：s2 写心情 → 家读得到 ──
  const 写心情 = await A2.tools.emo_mood.execute({ text: '新心情：小鲸鱼在窗边晒太阳', scores: JSON.stringify({ 开心: 7 }) })
  验('s2 写心情成功', Boolean(写心情 && 写心情.ok), JSON.stringify(写心情))
  const 心文件 = path.join(卡档('A'), '心情睡眠.json')
  验('卡级 心情睡眠.json 建出来了', fs.existsSync(心文件))
  const 心档 = 读JSON(心文件)
  验('心情睡眠认领了家旧字段（PAD / 精力 / 睡觉记录）', Boolean(心档.心情 && 心档.心情.pad && Number(心档.心情.pad.e.P) === 0.25 && Number(心档.睡眠.energy) === 63 && Array.isArray(心档.睡眠.睡点们) && 心档.认领 && 心档.认领.从 === 'home'), JSON.stringify({ pad: 心档.心情 && 心档.心情.pad, energy: 心档.睡眠 && 心档.睡眠.energy, 认领: 心档.认领 }))
  验('s2 写的新心情落在卡级文件里、带写入来源', Boolean(心档.心情.self && 心档.心情.self.text.includes('窗边晒太阳') && 心档.来源 && 心档.来源.self && 心档.来源.self.会话 === 's2' && 心档.来源.self.宿主 === 'dsh'), JSON.stringify(心档.来源 && 心档.来源.self))
  验('认领的旧字段也有来源（认领标记）', Boolean(心档.来源 && 心档.来源.pad && 心档.来源.pad.认领 === true))
  const 家态 = await 调('/dsh-whale-heart/state?session=home')
  const 二态 = await 调('/dsh-whale-heart/state?session=s2')
  const 三态 = await 调('/dsh-whale-heart/state?session=s3')
  验('家风：读到 s2 写的心情与认领的旧 PAD / 精力', Boolean(家态 && 家态.ok && 家态.self && 家态.self.text.includes('窗边晒太阳') && Math.abs(Number(家态.pad.P) - 0.25) < 1e-9 && Number(家态.energy) === 63), JSON.stringify(家态 && { self: 家态.self && 家态.self.text, P: 家态.pad && 家态.pad.P, energy: 家态.energy }))
  验('同卡 s2 自己也读到同一份', Boolean(二态 && 二态.self && 二态.self.text.includes('窗边晒太阳')))
  验('不同卡 s3 看不到 A 卡的心情 / PAD / 精力', Boolean(三态 && (!三态.self || !三态.self.text.includes('窗边晒太阳')) && Math.abs(Number(三态.pad.P) - 0.25) > 1e-9 && Number(三态.energy) !== 63), JSON.stringify(三态 && { self: 三态.self && 三态.self.text, P: 三态.pad && 三态.pad.P, energy: 三态.energy }))
  验('旧 state.json 里家那段旧心情字段还在（没被删 / 没被改成卡级副本）', (() => {
    const j = 读JSON(path.join(emo, 'state.json'))
    const h = j.sessions && j.sessions.home
    return Boolean(h && h.self && h.self.text.includes('旧家的心情') && Number(h.energy) === 63 && Array.isArray(h.短期计划) && h.短期计划.includes('家的旧短期计划'))
  })())

  // 会话层字段仍留会话：s2 的 state 里不囤共享的心情副本，家旧的 session 字段还在
  验('会话 state 里不囤共享字段副本（s2 没有 pad/energy 字段）', (() => {
    const j = 读JSON(path.join(emo, 'state.json'))
    const s = j.sessions && j.sessions.s2
    return Boolean(s && !Object.prototype.hasOwnProperty.call(s, 'pad') && !Object.prototype.hasOwnProperty.call(s, 'energy'))
  })())

  // ── ② 关系：s2 写关系 → 认领家的关系 + 新数据落在卡级 关系.json；家风看得到；s3 看不到；未了/景物仍在旧书 ──
  const 写信任 = await A2.tools.emo_trust.execute({ 名字: '新朋友', 亲近: '0.7', 信: '0.8' })
  验('s2 写关系成功', Boolean(写信任 && 写信任.ok), JSON.stringify(写信任))
  const 关文件 = path.join(卡档('A'), '关系.json')
  const 关档 = 读JSON(关文件)
  验('卡级关系认领了家的关系表 + 新朋友', Boolean(关档.关系 && 关档.关系.小明 && 关档.关系.小红 && 关档.关系.新朋友 && Number(关档.关系.新朋友.亲) === 0.7 && 关档.认领 && 关档.认领.从 === 'home'), JSON.stringify(Object.keys(关档.关系 || {})))
  验('卡级人际账不带未了或景物，景物另存', !('未了' in 关档) && !('景物' in 关档) && !('旧s2' in 关档.关系))
  验('关系来源 / 人来源记下了 s2', Boolean(关档.来源 && 关档.来源.会话 === 's2' && 关档.人来源 && 关档.人来源.新朋友 && 关档.人来源.新朋友.会话 === 's2' && 关档.人来源.小明 && 关档.人来源.小明.认领 === true), JSON.stringify({ 来源: 关档.来源, 新: 关档.人来源 && 关档.人来源.新朋友 }))
  const 家态2 = await 调('/dsh-whale-heart/state?session=home')
  const 三态2 = await 调('/dsh-whale-heart/state?session=s3')
  const 家关系名 = (家态2 && Array.isArray(家态2.关系) ? 家态2.关系 : []).map((x) => x.名)
  验('家风看到同卡新增的关系（新朋友 / 小明 / 小红）', ['新朋友', '小明', '小红'].every((n) => 家关系名.includes(n)), JSON.stringify(家关系名))
  const 三关系名 = (三态2 && Array.isArray(三态2.关系) ? 三态2.关系 : []).map((x) => x.名)
  验('不同卡 s3 看不到 A 卡的关系', !三关系名.includes('新朋友') && !三关系名.includes('小明'), JSON.stringify(三关系名))
  验('旧关系/默认.json 一个字节没动（未了 / 景物留里面）', 字节(path.join(emo, '关系', '默认.json')) === 旧关系字节)
  验('旧 关系/会话-s2.json 没被碰', 字节(path.join(emo, '关系', '会话-s2.json')) === 旧s2关系字节)

  // ── ③ 日记：s2 写 → 卡级 日记/；认领根目录旧 md；家读得到；s3 看不到；来源记下 ──
  const 写日记 = await A2.tools.emo_diary.execute({ 标题: '午后', 正文: '新日记：同一条鱼在晒太阳' })
  验('s2 写日记成功', Boolean(写日记 && 写日记.ok), JSON.stringify(写日记))
  const 卡日记目 = 卡数据.日记目录('A')
  const 今天卡日记 = path.join(卡日记目, 今天 + '.md')
  验('卡级日记写进了 人设卡数据/A/日记/今天.md', fs.existsSync(今天卡日记) && fs.readFileSync(今天卡日记, 'utf8').includes('同一条鱼在晒太阳'))
  验('认领了家的根目录旧日记（旧文件原样也在）', fs.existsSync(path.join(卡日记目, '2020-01-02.md')) && fs.readFileSync(path.join(卡日记目, '2020-01-02.md'), 'utf8') === 旧日记文 && fs.readFileSync(path.join(emo, '日记', '2020-01-02.md'), 'utf8') === 旧日记文)
  验('新日记没有写进旧根目录 / 没进别的卡', !fs.existsSync(path.join(emo, '日记', 今天 + '.md')) && !fs.existsSync(卡数据.日记目录('B')))
  const 日记来源 = 读JSON(path.join(卡日记目, '来源.json'))
  验('卡级日记来源记下今天那条（dsh / s2）并记下认领', Boolean(日记来源.认领 && 日记来源.认领.文件数 >= 1 && Array.isArray(日记来源.条目 && 日记来源.条目[今天]) && 日记来源.条目[今天].some((x) => x.会话 === 's2' && x.宿主 === 'dsh' && String(x.标题).includes('午后'))), JSON.stringify(日记来源))
  const 家日 = await 调('/dsh-whale-heart/diary?session=home&day=' + 今天)
  const 三今 = await 调('/dsh-whale-heart/diary?session=s3&day=' + 今天)
  const 家旧 = await 调('/dsh-whale-heart/diary?session=home&day=2020-01-02')
  验('家风日记看得到 s2 写的今天那条 + 旧根目录那天的（认领）', Boolean(家日 && 家日.ok && 家日.md.includes('同一条鱼在晒太阳') && 家旧 && 家旧.ok && 家旧.md.includes('海风很软')))
  验('不同卡 s3 看不到 A 卡今天的日记', Boolean(三今 && 三今.ok && !String(三今.md || '').includes('同一条鱼在晒太阳')), JSON.stringify(三今))

  // ── ④ 睡眠 / 精力：s2 去睡（假时钟），家醒来结算 → 卡级精力 / 昨睡同步；s3 看不到 ──
  const 真now = Date.now
  let 假now = 真now()
  try {
    Date.now = () => 假now
    const 去睡 = await A2.tools.emo_sleep.execute({ 动作: '去睡了' })
    验('s2 去睡了成功', Boolean(去睡 && 去睡.ok), JSON.stringify(去睡))
    const 心睡1 = 读JSON(心文件)
    验('睡觉状态写进卡级（报睡 / 来源= s2）', Boolean(心睡1.睡眠 && 心睡1.睡眠.报睡 && 心睡1.来源.报睡 && 心睡1.来源.报睡.会话 === 's2'), JSON.stringify(心睡1.来源 && 心睡1.来源.报睡))
    假now = 假now + 5 * 3600000
    const 醒了 = await A家.tools.emo_sleep.execute({ 动作: '醒了' })
    验('家醒来结算成功', Boolean(醒了 && 醒了.ok), JSON.stringify(醒了))
  } finally { Date.now = 真now }
  const 心睡2 = 读JSON(心文件)
  验('跨会话结算：精力 / 睡过 / 昨睡 落进卡级、报睡清掉', Boolean(!('报睡' in (心睡2.睡眠 || {})) && Number(心睡2.睡眠.energy) > 63 && Number(心睡2.睡眠.睡过) === 5 && 心睡2.睡眠.昨睡 && 心睡2.来源.energy && 心睡2.来源.energy.会话 === 'home'), JSON.stringify({ 报睡: 心睡2.睡眠 && 心睡2.睡眠.报睡, energy: 心睡2.睡眠 && 心睡2.睡眠.energy, 睡过: 心睡2.睡眠 && 心睡2.睡眠.睡过, 源: 心睡2.来源 && 心睡2.来源.energy }))
  const 二态3 = await 调('/dsh-whale-heart/state?session=s2')
  const 三态3 = await 调('/dsh-whale-heart/state?session=s3')
  验('同卡 s2 看到同一份精力与昨睡；s3 看不到', Boolean(二态3 && Number(二态3.energy) === Number(心睡2.睡眠.energy) && 二态3.睡眠 && 二态3.睡眠.昨睡 && 三态3 && 三态3.睡眠 && !三态3.睡眠.昨睡 && Number(三态3.energy) !== Number(心睡2.睡眠.energy)), JSON.stringify({ s2: 二态3 && 二态3.energy, s3: 三态3 && 三态3.energy }))
  验('旧 state.json 家那段旧睡眠字段保留着（没把卡级副本写回去）', (() => {
    const h = 读JSON(path.join(emo, 'state.json')).sessions.home
    return Boolean(h && Number(h.energy) === 63 && Array.isArray(h.睡点们) && h.睡点们.includes(23))
  })())

  // ── ⑤ 会话开关：work 会话关了四样 → 不读也不写卡级数据 ──
  const 心前 = 字节(心文件), 关前 = 字节(关文件), 日前 = 字节(今天卡日记)
  配置.不记心情会话 = ['work']
  配置.不记睡眠会话 = ['work']
  配置.不记关系会话 = ['work']
  配置.不记日记会话 = ['work']
  const 工心 = await A工.tools.emo_mood.execute({ text: '工作会话的心情不该写进卡', scores: JSON.stringify({ 开心: 2 }) })
  const 工睡 = await A工.tools.emo_sleep.execute({ 动作: '去睡了' })
  const 工信 = await A工.tools.emo_trust.execute({ 名字: '工作朋友', 亲近: '0.9' })
  const 工日 = await A工.tools.emo_diary.execute({ 标题: '工作', 正文: '工作会话的日记不该进卡' })
  验('关掉四样的工作会话：心情只能写进自己的会话，睡眠 / 关系 / 日记被拒', Boolean(工心 && 工心.ok && 工睡 && 工睡.ok === false && 工信 && 工信.ok === false && 工日 && 工日.ok === false), JSON.stringify({ 心: 工心, 睡: 工睡, 信: 工信, 日: 工日 }))
  验('关掉睡眠的会话：DSH 工具被拒、不写本地报睡', Boolean(工睡 && 工睡.ok === false && !(读JSON(path.join(emo, 'state.json')).sessions.work || {}).报睡), JSON.stringify(工睡))
  验('工作会话没碰卡级心情睡眠 / 关系 / 日记', 字节(心文件) === 心前 && 字节(关文件) === 关前 && 字节(今天卡日记) === 日前)
  const 工态 = await 调('/dsh-whale-heart/state?session=work')
  验('工作会话读不到卡级的自己 / 精力 / 关系', Boolean(工态 && !(工态.self && String(工态.self.text || '').includes('窗边晒太阳')) && Number(工态.energy) !== Number(心睡2.睡眠.energy) && Array.isArray(工态.关系) && !工态.关系.some((x) => x.名 === '新朋友' || x.名 === '小明')), JSON.stringify(工态 && { self: 工态.self && 工态.self.text, energy: 工态.energy, 关系: (工态.关系 || []).map((x) => x.名) }))
  const 工日读 = await 调('/dsh-whale-heart/diary?session=work&day=' + 今天)
  验('关掉日记的工作会话读不到卡级日记', Boolean(工日读 && 工日读.ok && !String(工日读.md || '').includes('同一条鱼在晒太阳')), JSON.stringify(工日读))

  // ── ⑥ 无卡会话：照旧按会话存，不碰任何卡级数据 ──
  const 心前2 = 字节(心文件), 关前2 = 字节(关文件)
  const 无信 = await A无.tools.emo_trust.execute({ 名字: '无卡朋友', 亲近: '0.6' })
  验('无卡会话写关系成功、落在旧 关系/会话-nocard.json', Boolean(无信 && 无信.ok && fs.existsSync(path.join(emo, '关系', '会话-nocard.json')) && 字节(path.join(emo, '关系', '会话-nocard.json')).includes('无卡朋友')), JSON.stringify(无信))
  const 无心 = await A无.tools.emo_mood.execute({ text: '无卡会话的心情', scores: JSON.stringify({ 开心: 3 }) })
  验('无卡会话写心情落在自己的 state，不碰卡级文件', Boolean(无心 && 无心.ok && 字节(心文件) === 心前2 && 字节(关文件) === 关前2 && (读JSON(path.join(emo, 'state.json')).sessions.nocard || {}).self && JSON.stringify(读JSON(path.join(emo, 'state.json')).sessions.nocard.self.text).includes('无卡会话')))

  // ── ⑦ 并发写卡级心情睡眠（跨进程文件锁）：两个进程各写各的字段，都留得下 ──
  const 子脚本 = path.join(家, '卡数据并发子.mjs')
  const 模地址 = pathToFileURL(path.join(根, 'lib', '卡数据.js')).href
  fs.writeFileSync(子脚本, [
    `import { 写卡心情睡眠 } from ${JSON.stringify(模地址)}`,
    `const 谁 = process.argv[2]`,
    `for (let i = 0; i < 15; i++) {`,
    `  const 改 = 谁 === 'A' ? { self: { text: 'A-' + i } } : { energy: 50 + i }`,
    `  写卡心情睡眠('C', 改, { 宿主: 'test', 会话: 谁 })`,
    `}`,
  ].join('\n'), 'utf8')
  const 跑子 = (谁) => new Promise((resolve, reject) => {
    const c = spawn(process.execPath, [子脚本, 谁], { env: process.env, stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true })
    let err = ''
    c.stderr.setEncoding('utf8'); c.stderr.on('data', (d) => { err += d })
    c.on('error', reject)
    c.on('close', (code) => code === 0 ? resolve() : reject(new Error('子进程 ' + 谁 + ' 退出 ' + code + '：' + err)))
  })
  await Promise.all([跑子('A'), 跑子('B')])
  const 并档 = 读JSON(path.join(卡档('C'), '心情睡眠.json'))
  验('并发写不同字段：两个进程写的都落盘、不互相覆盖', Boolean(并档.心情 && 并档.心情.self && String(并档.心情.self.text).startsWith('A-') && 并档.睡眠 && Number(并档.睡眠.energy) >= 50 && Number(并档.睡眠.energy) <= 64), JSON.stringify({ self: 并档.心情 && 并档.心情.self, energy: 并档.睡眠 && 并档.睡眠.energy }))
} catch (e) {
  fail++
  console.log('✗ 测试抛错：' + ((e && e.stack) || e))
}

console.log(fail ? ('✗ ' + fail + ' 项没过 / 通过 ' + pass) : ('全过 ' + pass + ' 项'))
process.exitCode = fail ? 1 : 0
