import './_isolated.mjs'
// 测试：换卡封存 / 继承（2026-12-19）
//   node tests/测试-换卡封存继承.mjs
//   覆盖：同卡可见性 / 封存 / 继承副本字段 / A→B→A 去重 / 链与取代只在继承范围内 /
//         原话快照不读旧日志 / 情感指纹只展示 / 解绑按封存 / 无卡→卡 / 乐观锁 / 工作区不继承 / 坏记录不覆盖
import fs from 'node:fs'
import path from 'node:path'

const 家 = process.env.USERPROFILE
const dsh = path.join(家, '.dsh')
const fish = path.join(dsh, 'fish-memory')
const emo = path.join(dsh, 'emotion-memory')
for (const d of [fish, emo]) fs.mkdirSync(d, { recursive: true })
const 卡路径 = path.join(emo, '人设卡.json')
const 写j = (p, j) => fs.writeFileSync(p, JSON.stringify(j, null, 2), 'utf8')
const 读j = (p) => JSON.parse(fs.readFileSync(p, 'utf8'))

const A = 'card-A'
const B = 'card-B'
写j(卡路径, { 卡: [{ id: A, 名: '甲鱼' }, { id: B, 名: '乙鱼' }], 绑定: { s1: A, s2: A }, 绑定版本: 0 })

const 换卡 = await import(new URL('../lib/换卡.js', import.meta.url).href)
const 绑定 = await import(new URL('../lib/人设绑定.js', import.meta.url).href)
const 后端 = await import(new URL('../lib/记忆后端.js', import.meta.url).href)
const 记忆 = await import(new URL('../lib/memory.js', import.meta.url).href)
const 回忆 = await import(new URL('../lib/回忆.js', import.meta.url).href)
const 回顾 = await import(new URL('../lib/回顾.js', import.meta.url).href)

let 过 = 0, 败 = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) { 过++; console.log('✓ ' + 名) } else { 败++; console.log('✗ ' + 名 + '  ' + 详情) } }

const t1 = '2026-12-10T08:00:00.000Z'
const t2 = '2026-12-11T08:00:00.000Z'
const t3 = '2026-12-12T08:00:00.000Z'
const 场 = (s) => path.join(fish, 'session-' + s + '.json')
const 条 = (id, text, 人设卡, 额外 = {}) => ({
  id, text, at: t1, createdAt: t1, category: 'event', importance: 0.8, tags: ['测试'], source: '测试',
  related: [], ...(人设卡 ? { 人设卡 } : {}), ...额外,
})
const 库 = (memories, deleted = []) => ({ version: 2, policy: {}, traces: [], deleted, memories })

写j(场('s1'), 库([
  条('e1', '甲卡旧事：蓝鲸在海底吐泡泡，海面有月光照着它', A, {
    hits: 5, lastHit: 123, reinforcedAt: t2, lastReinforcedDay: '2026-12-11',
    related: ['蓝鲸'], relatedAt: t2,
    affect: { P: 0.3, A: 0.2, D: 0, 词: '开心', 显著性: 0.5, at: 456 },
    ref: { session: 'session-s1', seq: 12, at: t1, 原话: '原始原话甲' },
    链: [{ id: 'e2', 强: 1, 源: '联想', 次: 2, at: 789 }, { id: 'hidden-x', 强: 0.5, 源: '联想', 次: 1, at: 789 }],
    事实键: '约定.地点',
  }),
  条('e2', '甲卡旧事第二段：月光照在沙地上', A, { at: t2 }),
  条('e3', '甲卡过时说法：海里只有咸鱼', A, { at: t1, '已被取代': { 被谁: 'e4', 为什么: '后来更正', 作废于: t2 } }),
  条('e4', '甲卡现行说法：海里也有鲸鱼娘', A, { at: t2 }),
  条('e5', '甲卡孤儿旧说法', A, { '已被取代': { 被谁: 'gone-id', 为什么: '更新条已经不在了' } }),
  条('u1', '没盖卡的老事：旧沙发底下有糖', '', { at: t3 }),
]), [
  条('d1', '甲卡已删旧事', A, { deletedAt: t2 }),
])
写j(场('s2'), 库([
  条('s2-own', '甲卡另一间会话自己的事', A),
  条('s2-b', '乙卡另一间会话的事', B),
]))
// A 的全局层记忆（不该被继承）
写j(path.join(fish, '全局.json'), 库([
  条('gA', '甲卡全局层：海盐糖', A),
  条('gB', '乙卡全局层：红峡谷蛋糕', B),
]))

const 读会话 = (s) => 读j(场(s))

try {
  // ① A → B 封存
  const r1 = 绑定.绑定卡(卡路径, { 会话: 's1', 卡: B, 模式: '封存', 预期版本: 0 })
  验('A→B 封存成功、版本 +1', Boolean(r1.ok && r1.未变 === false && r1.版本 === 1 && r1.模式 === '封存'), JSON.stringify({ ok: r1.ok, e: r1.error, v: r1.版本 }))
  验('封存条数 = 旧卡可见的存活条（6 条）', r1.封存条数 === 6, String(r1.封存条数))
  const 盘1 = 读会话('s1')
  const 新u1 = 盘1.memories.find((m) => m.id === 'u1')
  验('没有归属的老条被盖成旧卡 A', 新u1 && 新u1.人设卡 === A && !新u1.已归属, JSON.stringify(新u1 && { 卡: 新u1.人设卡, 已归属: 新u1.已归属 }))
  const 看B = 后端.loadStore('session-s1').memories.map((m) => m.id)
  验('B 看不到 A 的会话层旧条（封存）', !看B.includes('e1') && !看B.includes('e2') && !看B.includes('u1') && !看B.includes('e4'), 看B.join(','))
  const 跨A = 后端.同卡会话层('session-s2')
  验('A 的另一间会话仍能手动翻到 A 封存的会话层（含盖过章的老条）', 跨A.some((m) => m.id === 'e1') && 跨A.some((m) => m.id === 'u1') && !跨A.some((m) => m.id === 'gA'), 跨A.map((m) => m.id).join(','))
  const 记1 = 换卡.最新换卡记录(换卡.换卡记录文件(), 's1', 'dsh')
  验('换卡记录：A→B 封存、截断待生效', Boolean(记1.ok && 记1.记录 && 记1.记录.从 === A && 记1.记录.到 === B && 记1.记录.模式 === '封存' && 记1.记录.截断.状态 === '待'), JSON.stringify(记1.记录))
  const 旧链 = 盘1.memories.find((m) => m.id === 'e1')
  验('封存不改条目里的链 / 指纹（原件还在）', 旧链.链.length === 2 && 旧链.affect.P === 0.3 && 记忆.指纹可用(旧链) === true)

  // B 在自己的会话层写一条：合并写入不能把封存的旧条弄丢
  const B条 = 后端.写入一条记忆('session-s1', { text: '乙卡新事：红峡谷的蛋糕', importance: 0.7, at: '2026-12-13T08:00:00.000Z' })
  const 盘2 = 读会话('s1')
  验('B 写入新条：盖 B、封存的 A 条仍在盘上', Boolean(B条 && 盘2.memories.some((m) => m.id === B条.id && m.人设卡 === B) && 盘2.memories.some((m) => m.id === 'e1') && 盘2.memories.some((m) => m.id === 'u1')), JSON.stringify({ B: B条 && B条.人设卡, ids: 盘2.memories.map((m) => m.id) }))
  const 看B2 = 后端.loadStore('session-s1').memories
  验('B 看得见新条、仍看不见 A 旧条', 看B2.some((m) => m.id === B条.id) && !看B2.some((m) => m.id === 'e1'))

  // ② B → A 继承：A 恢复自己的旧条 + 继承 B 期间的新条
  const r2 = 绑定.绑定卡(卡路径, { 会话: 's1', 卡: A, 模式: '继承' })
  验('B→A 继承成功', Boolean(r2.ok && r2.未变 === false && r2.模式 === '继承'), JSON.stringify({ ok: r2.ok, e: r2.error }))
  验('B→A 继承：源是 B 的 1 条（不继承区域 / 全局）', r2.继承条数 === 1 && r2.封存条数 === 1, JSON.stringify({ 承: r2.继承条数, 封: r2.封存条数 }))
  const 看A = 后端.loadStore('session-s1').memories
  const 回A旧 = 看A.find((m) => m.id === 'e1')
  验('回到 A：A 原来的会话层旧条恢复', Boolean(回A旧 && 回A旧.text.includes('蓝鲸')))
  const B副 = 看A.find((m) => m.继承自 && m.继承自.原id === B条.id)
  验('A 拿到 B 新条的独立副本（新 id、人设卡 A、继承自 B）', Boolean(B副 && B副.id !== B条.id && B副.人设卡 === A && B副.继承自.卡 === B && B副.继承自.卡名 === '乙鱼' && B副.继承自.根id === B条.id && B副.继承自.会话 === 's1'), JSON.stringify(B副 && { id: B副.id, 卡: B副.人设卡, 承: B副.继承自 }))
  验('A 看不到 B 的原始条（只看到副本）', !看A.some((m) => m.id === B条.id) && 看A.filter((m) => m.text.includes('红峡谷的蛋糕')).length === 1)
  const 盘3 = 读会话('s1')
  验('原件还在：B 的原始条仍标 B（封存给 B）', 盘3.memories.some((m) => m.id === B条.id && m.人设卡 === B))
  验('全局 / 区域层没被复制进会话层', !盘3.memories.some((m) => m.id === 'gA' || m.id === 'gB'))

  // ③ A → B 继承：副本字段 / 去重 / 链 / 取代
  const r3 = 绑定.绑定卡(卡路径, { 会话: 's1', 卡: B, 模式: '继承' })
  验('A→B 继承成功', Boolean(r3.ok && r3.模式 === '继承'), JSON.stringify({ ok: r3.ok, e: r3.error }))
  const 盘4 = 读会话('s1')
  const 新B = 后端.loadStore('session-s1').memories
  const e1副 = 新B.find((m) => m.继承自 && m.继承自.原id === 'e1')
  验('继承副本：新 id、人设卡 B、继承自 A、根 id = e1（第二次继承根还是 e1）', Boolean(e1副 && e1副.id !== 'e1' && e1副.人设卡 === B && e1副.继承自.卡 === A && e1副.继承自.卡名 === '甲鱼' && e1副.继承自.原id === 'e1' && e1副.继承自.根id === 'e1'), JSON.stringify(e1副 && e1副.继承自))
  验('副本保留正文 / 发生时间 / 重要度 / 标签', Boolean(e1副 && e1副.text === '甲卡旧事：蓝鲸在海底吐泡泡，海面有月光照着它' && e1副.at === t1 && e1副.importance === 0.8 && Array.isArray(e1副.tags) && e1副.tags.includes('测试')))
  验('副本命中次数 / 最近想起 / 强化记录 / 相关词清零', Boolean(e1副 && e1副.hits === 0 && e1副.lastHit === null && e1副.reinforcedAt === null && e1副.lastReinforcedDay === null && Array.isArray(e1副.related) && e1副.related.length === 0 && e1副.relatedAt === null))
  验('副本带继承时间、旧条不带继承自', Boolean(e1副 && typeof e1副.继承自.于 === 'string' && !盘4.memories.find((m) => m.id === 'e1').继承自))
  const e2副 = 新B.find((m) => m.继承自 && m.继承自.原id === 'e2')
  验('链只在副本集合内重建：指到副本 e2、丢掉看不见的 hidden-x、不指原件', Boolean(e1副 && e2副 && Array.isArray(e1副.链) && e1副.链.length === 1 && e1副.链[0].id === e2副.id && !e1副.链.some((x) => x.id === 'hidden-x' || x.id === 'e2')), JSON.stringify(e1副 && e1副.链))
  const e3副 = 新B.find((m) => m.继承自 && m.继承自.原id === 'e3')
  const e4副 = 新B.find((m) => m.继承自 && m.继承自.原id === 'e4')
  验('取代关系只在继承范围内保留：被谁改指副本 e4', Boolean(e3副 && e4副 && e3副['已被取代'] && e3副['已被取代'].被谁 === e4副.id), JSON.stringify(e3副 && e3副['已被取代']))
  验('取代它的新条不在继承范围 → 这条旧条不继承（e5）', !新B.some((m) => m.继承自 && m.继承自.原id === 'e5'))
  验('已删不继承（d1）', !盘4.memories.some((m) => m.继承自 && m.继承自.原id === 'd1') && !新B.some((m) => m.继承自 && m.继承自.原id === 'd1'))
  验('血统去重：回 A 时拿到的 B 副本不再被复制回 B（A 的 e1 原件也没被重复复制）', !盘4.memories.some((m) => m.继承自 && m.继承自.原id === B副.id) && r3.继承跳过.some((x) => x.id === B副.id && x.因为 === '血统相同'), JSON.stringify(r3.继承跳过.slice(0, 5)))
  验('B 原有的 B 新条（原件）自然可见、不重复', 新B.some((m) => m.id === B条.id) && 新B.filter((m) => m.text === '乙卡新事：红峡谷的蛋糕').length === 1)

  // 情感指纹只作展示
  验('副本保留情感指纹并标「继承自甲鱼当时」', Boolean(e1副 && e1副.affect && e1副.affect.P === 0.3 && e1副.affect.词 === '开心' && e1副.affect.继承自 === '甲鱼当时'), JSON.stringify(e1副 && e1副.affect))
  验('继承指纹不算可用指纹（不进同调 / 余波 / 情绪桥 / 再巩固）', 记忆.指纹可用(e1副) === false && 记忆.指纹可用(旧链) === true)
  验('回顾优先分不吃继承指纹的显著度', 回顾.回顾优先分({ ...e1副, 置信: 90, importance: 0.2 }) < 回顾.回顾优先分({ ...e1副, affect: { 词: '开心', 显著性: 0.9 }, 置信: 90, importance: 0.2 }) + 1)

  // 原话快照
  验('副本 ref 只有原话快照、没有旧会话坐标', Boolean(e1副 && e1副.ref && e1副.ref.继承快照 === true && e1副.ref.原话 === '原始原话甲' && !e1副.ref.session && !e1副.ref.seq && !e1副.ref.继承快照 === false), JSON.stringify(e1副 && e1副.ref))
  const 出话 = 回忆.出处话(e1副, '')
  验('出处话：继承自甲鱼当时 + 原话快照，不指向旧会话日志', 出话.includes('继承自甲鱼当时') && 出话.includes('原话快照') && 出话.includes('原始原话甲') && !出话.includes('session-s1'), 出话)
  验('回顾允许带快照的继承条（不依赖旧会话日志）', 回顾.能回顾({ ...e1副, at: t1 }, Date.parse('2026-12-15T00:00:00Z')) === true)
  const 句 = 记忆.成句({ 条: e1副 }, { 库: 新B })
  验('成句带继承来源标记', 句.includes('继承自甲鱼当时'), 句)

  // ④ 继承副本正常参与 B 的检索
  const 检 = 记忆.检索('session-s1', { 词: '蓝鲸在海底吐泡泡', 上限: 5, 半衰天: 14, 用检索词: true })
  验('继承副本正常参与 B 的检索（带来源标记）', 检.some((x) => x.text && x.text.includes('蓝鲸')), 检.map((x) => x.text).join(' | '))

  // ⑤ 解绑按封存
  const r4 = 绑定.绑定卡(卡路径, { 会话: 's1', 卡: '' })
  验('解绑成功（模式固定封存）', Boolean(r4.ok && r4.未变 === false && r4.模式 === '封存' && r4.旧卡 && r4.旧卡.id === B && r4.卡 === null), JSON.stringify({ ok: r4.ok, e: r4.error, 模式: r4.模式, 旧卡: r4.旧卡 && r4.旧卡.id }))
  const 无卡看 = 后端.loadStore('session-s1').memories.map((m) => m.id)
  验('解绑后无卡会话看不到 B 的条（封存）', !无卡看.includes('e1') && !无卡看.includes(B条.id) && !无卡看.includes(e1副.id), 无卡看.join(','))
  const 记解 = 换卡.最新换卡记录(换卡.换卡记录文件(), 's1', 'dsh')
  验('解绑也记换卡记录（B→无卡、封存、截断待）', Boolean(记解.ok && 记解.记录 && 记解.记录.从 === B && 记解.记录.到 === '' && 记解.记录.模式 === '封存' && 记解.记录.截断.状态 === '待'))

  // ⑥ 无卡 → 卡：旧的无卡记忆封存（不交给新卡）
  写j(场('s4'), 库([条('n1', '无卡时期的老事：青色平原', '', { at: t3 })]))
  写j(卡路径, { 卡: [{ id: A, 名: '甲鱼' }, { id: B, 名: '乙鱼' }], 绑定: { s1: '', s2: A }, 绑定版本: 读j(卡路径).绑定版本 || 0 })
  const r5 = 绑定.绑定卡(卡路径, { 会话: 's4', 卡: B, 模式: '继承' })
  验('无卡→B：显式继承按封存处理（没有旧卡可继承）', Boolean(r5.ok && r5.模式 === '封存' && r5.继承条数 === 0), JSON.stringify({ ok: r5.ok, 模式: r5.模式, 承: r5.继承条数 }))
  const 盘s4 = 读会话('s4')
  const n1 = 盘s4.memories.find((m) => m.id === 'n1')
  验('无卡旧条被盖成「明确无卡」（人设卡空 + 已归属）', Boolean(n1 && n1.人设卡 === '' && n1.已归属 === true), JSON.stringify(n1 && { 卡: n1.人设卡, 归: n1.已归属 }))
  验('B 看不到无卡时期旧条', !后端.loadStore('session-s4').memories.some((m) => m.id === 'n1'))

  // ⑦ 乐观锁 / 同卡不变：都不动记忆
  const 前卡 = fs.readFileSync(卡路径, 'utf8')
  const 前记 = fs.readFileSync(换卡.换卡记录文件(), 'utf8')
  const 错版 = 绑定.绑定卡(卡路径, { 会话: 's4', 卡: A, 模式: '继承' }, { 预期版本: 0 })
  验('预期版本不对：拒绝、绑定与换卡记录都不动', Boolean(错版.ok === false && String(错版.error).includes('人设卡已变化') && fs.readFileSync(卡路径, 'utf8') === 前卡 && fs.readFileSync(换卡.换卡记录文件(), 'utf8') === 前记), JSON.stringify({ ok: 错版.ok, e: 错版.error }))
  const 同 = 绑定.绑定卡(卡路径, { 会话: 's4', 卡: B, 模式: '继承' })
  验('同卡再绑：未变，不写记录、不碰记忆', Boolean(同.ok && 同.未变 === true && fs.readFileSync(换卡.换卡记录文件(), 'utf8') === 前记), JSON.stringify({ ok: 同.ok, 未变: 同.未变 }))

  // ⑧ 工作区模式：明确不能继承，绑定 / 记录不动
  fs.writeFileSync(path.join(dsh, 'fish-memory-config.json'), JSON.stringify({ 模式: 'workspace' }), 'utf8')
  const 前卡2 = fs.readFileSync(卡路径, 'utf8')
  const 前记2 = fs.readFileSync(换卡.换卡记录文件(), 'utf8')
  const 工 = 绑定.绑定卡(卡路径, { 会话: 's4', 卡: A, 模式: '继承' })
  验('工作区模式：继承被明确拒绝、不写绑定 / 记录', Boolean(工.ok === false && 工.码 === '工作区不继承' && String(工.error).includes('工作区') && fs.readFileSync(卡路径, 'utf8') === 前卡2 && fs.readFileSync(换卡.换卡记录文件(), 'utf8') === 前记2), JSON.stringify({ ok: 工.ok, e: 工.error, 码: 工.码 }))
  fs.writeFileSync(path.join(dsh, 'fish-memory-config.json'), JSON.stringify({ 模式: 'session' }), 'utf8')

  // ⑨ 坏换卡记录：拒绝换卡，不覆盖坏文件、不改绑定和记忆
  fs.writeFileSync(换卡.换卡记录文件(), '{ 坏的', 'utf8')
  const 前卡3 = fs.readFileSync(卡路径, 'utf8')
  const 前会话 = fs.readFileSync(场('s1'), 'utf8')
  const 坏 = 绑定.绑定卡(卡路径, { 会话: 's1', 卡: A, 模式: '封存' })
  验('换卡记录坏了：拒绝换卡、不覆盖坏文件、绑定与记忆都不动', Boolean(坏.ok === false && fs.readFileSync(换卡.换卡记录文件(), 'utf8') === '{ 坏的' && fs.readFileSync(卡路径, 'utf8') === 前卡3 && fs.readFileSync(场('s1'), 'utf8') === 前会话), JSON.stringify({ ok: 坏.ok, e: 坏.error }))

  // ⑩ 换卡记录：改截断状态 / 按会话取最新
  fs.writeFileSync(换卡.换卡记录文件(), JSON.stringify({ version: 1, records: [] }), 'utf8')
  const 记 = 换卡.记换卡记录(换卡.换卡记录文件(), { 会话: 'session-x', 宿主: 'dsh', 从: A, 到: B, 模式: '封存', 版本: 9 })
  const 改 = 换卡.改截断状态(换卡.换卡记录文件(), { 会话: 'x', 宿主: 'dsh', 状态: '已完成', 于: '2026-12-19T10:00:00.000Z', 标记seq: 77 })
  const 新记 = 换卡.最新换卡记录(换卡.换卡记录文件(), 'session-x', 'dsh')
  验('换卡记录：可改截断状态、按会话取最新', Boolean(记.ok && 改.ok && 新记.ok && 新记.记录 && 新记.记录.截断.状态 === '已完成' && 新记.记录.截断.标记seq === 77), JSON.stringify(新记.记录 && 新记.记录.截断))
} catch (e) {
  败++
  console.log('✗ 测试抛错：' + ((e && e.stack) || e))
}

console.log(败 ? ('✗ ' + 败 + ' 项没过 / 通过 ' + 过) : ('全过 ' + 过 + ' 项'))
process.exitCode = 败 ? 1 : 0
