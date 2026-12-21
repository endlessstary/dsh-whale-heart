// 测试：GPT 分支后复核（2026-12-21）—— 多来源撤销 / 合并后再撤 / 两直接对象共候选 / 同轮链接 / 景物重投 / 关联解析
import './_isolated.mjs'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const 根 = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const 短期态度 = await import(new URL('../lib/短期态度.js', import.meta.url).href)
const 短期关联 = await import(new URL('../lib/短期关联.js', import.meta.url).href)
const 短期联想 = await import(new URL('../lib/短期联想.js', import.meta.url).href)
const 关系 = await import(new URL('../lib/关系.js', import.meta.url).href)
const 景物 = await import(new URL('../lib/景物.js', import.meta.url).href)

let pass = 0, fail = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) pass++; else { fail++; console.log('✗ ' + 名 + '  ' + 详情) } }
const 近 = (a, b, 容差 = 1e-6) => Math.abs(Number(a) - Number(b)) <= 容差
const T0 = Date.parse('2026-12-20T12:00:00+08:00')
const 事件 = (id, 偏移) => ({ 事件ID: id, 发生于: new Date(T0).toISOString(), 半衰小时: 4, 偏移 })

try {
  // ── ① 多来源撤销：基础号 + 全部贡献号都要在且未撤销；发请求前、回写前各查一次 ──
  const 人初表 = (选项 = {}) => {
    const 录 = [事件('e', { 亲: -0.15 })]
    if (选项.有次 !== false) 录.push(事件('e:1', { 亲: -0.02 }))
    if (选项.次已撤) 录[1] = { ...录[1], 撤销: { 时间: new Date(T0).toISOString(), 操作号: 'old' } }
    return { 小明: { 编号: 'a', 短期态度: 录 }, 小红: { 编号: 'b', 亲: 0.4, 敌: 0.1, 信: 0.4 } }
  }
  const 造人依赖 = (初表, 选项 = {}) => {
    let t = structuredClone(初表)
    let 调用 = 0
    const 依赖 = {
      读关系表: () => structuredClone(t),
      存关系表: (_k, x) => { t = structuredClone(x); return true },
      当前归属: () => ({ 卡id: 'A', 版本: 0 }),
      归属相同: (a, b) => JSON.stringify(a) === JSON.stringify(b),
      小问: async () => { 调用 += 1; if (选项.等待) 选项.等待(t); return '{"对象":1,"档":"同类","偏移":{"亲":0.02}}' },
      记错: (m) => { throw Error('记错：' + m) },
    }
    return { 依赖, 取: () => t, 调用: () => 调用 }
  }
  const 跑人 = (env, 来源事件 = ['e', 'e:1']) => 短期联想.做人际关联({ ctx: null, agent: null, key: 'k', 甲名: '小明', 直接偏移: { 亲: -0.15 }, 事件ID: 'e', 这一句: '小红来了', 任务归属: { 卡id: 'A', 版本: 0 }, 来源事件, 依赖: env.依赖 })
  {
    const a = 造人依赖(人初表())
    await 跑人(a)
    验('① 正常：两条来源都在 → 调模型 1 次、B 入账', a.调用() === 1 && a.取().小红.短期态度?.length === 1, JSON.stringify(a.取().小红))
  }
  {
    const a = 造人依赖(人初表(), { 等待: (t) => { t.小明.短期态度 = 短期态度.撤销短期态度(t.小明.短期态度, { 事件ID: 'e:1', 操作号: 'op', 对象: '人际' }).录 } })
    await 跑人(a)
    验('① 等待期间撤贡献号 e:1 → 回写被拦（B 不写）', a.调用() === 1 && !a.取().小红.短期态度, JSON.stringify(a.取().小红))
  }
  {
    const a = 造人依赖(人初表(), { 等待: (t) => { t.小明.短期态度 = 短期态度.撤销短期态度(t.小明.短期态度, { 事件ID: 'e', 操作号: 'op', 对象: '人际' }).录 } })
    await 跑人(a)
    验('① 等待期间撤基础号 e → 回写被拦', a.调用() === 1 && !a.取().小红.短期态度)
  }
  {
    const a = 造人依赖(人初表({ 有次: false }))
    await 跑人(a)
    验('① 起初就缺 e:1 → 不调模型、不写', a.调用() === 0 && !a.取().小红.短期态度)
  }
  {
    const a = 造人依赖(人初表({ 次已撤: true }))
    await 跑人(a)
    验('① e:1 起初已撤销 → 不调模型、不写', a.调用() === 0 && !a.取().小红.短期态度)
  }
  {
    const a = 造人依赖(人初表({ 有次: false }))
    await 跑人(a, [])   // 老调用只传基础号
    验('① 老调用只传基础号（没 来源事件）照旧', a.调用() === 1 && a.取().小红.短期态度?.length === 1)
  }

  // ── ② 合并后撤销：并两条保留历史且不让 e:联 双算；反方向同样；重复撤销可补扫 ──
  const 造关联后并 = async (留, 入) => {
    const a = 造人依赖(人初表({ 有次: false }))
    await 跑人(a, ['e'])
    const 并 = 关系.并两条(a.取(), 留, 入, '同一个人')
    return 并 ? 并.表 : {}
  }
  {
    const 并后 = await 造关联后并('小明', '小红')
    const 短 = 并后.小明?.短期态度 || []
    const 直 = 短.find((x) => x.事件ID === 'e')
    const 联 = 短.find((x) => x.事件ID === 'e:联')
    验('② 并两条（小红→小明）：e 还在，e:联 标撤销（留历史、不双算）', Boolean(直 && !直.撤销 && 联 && 联.撤销), JSON.stringify(短))
  }
  {
    const 并后 = await 造关联后并('小红', '小明')
    const 短 = 并后.小红?.短期态度 || []
    const 直 = 短.find((x) => x.事件ID === 'e')
    const 联 = 短.find((x) => x.事件ID === 'e:联')
    验('② 反方向（小明→小红）：同样 e 留、e:联 标撤销', Boolean(直 && !直.撤销 && 联 && 联.撤销), JSON.stringify(短))
  }
  {
    // 旧数据：合并时没去重过的表，e 和 e:联 同在一人条目里；撤 e 要把同卡的 e:联 也扫到
    const 表 = { 小明: { 编号: 'a', 短期态度: [事件('e', { 亲: -0.15 }), { 事件ID: 'e:联', 来源: '关联', 影响类: '关联', 来源对象编号: 'a', 发生于: new Date(T0).toISOString(), 半衰小时: 1, 偏移: { 亲: 0.02 } }] }, 小红: { 编号: 'b', 短期态度: [事件('x', { 亲: 0.05 })] } }
    const r = 短期态度.撤销短期及关联(表, { 名: '小明', 事件ID: 'e', 操作号: 'undo-1', 时间: T0 + 1000, 对象: '人际' })
    const 短 = r.表.小明.短期态度
    验('② 合并过的表里同时有 e 与 e:联：撤 e 连带撤同卡的 e:联（关联撤销 1）', r.ok && r.关联撤销 === 1 && 短.find((x) => x.事件ID === 'e').撤销 && 短.find((x) => x.事件ID === 'e:联').撤销 && !r.表.小红.短期态度[0].撤销, JSON.stringify(r))
  }
  {
    // 重复撤销：e 早已撤销，此时别的地方补冒出 e:联 —— 再点一次仍要补扫到，原撤销时间 / 操作号不动
    const 早 = { 时间: new Date(T0).toISOString(), 操作号: 'old-op' }
    const 表 = { 小明: { 编号: 'a', 短期态度: [{ ...事件('e', { 亲: -0.15 }), 撤销: 早 }] }, 小红: { 编号: 'b', 短期态度: [{ 事件ID: 'e:联', 来源: '关联', 影响类: '关联', 事件ID: 'e:联', 发生于: new Date(T0).toISOString(), 半衰小时: 1, 偏移: { 亲: 0.02 } }] } }
    const r = 短期态度.撤销短期及关联(表, { 名: '小明', 事件ID: 'e', 操作号: 'undo-2', 时间: T0 + 2000, 对象: '人际' })
    const 原 = r.表.小明.短期态度.find((x) => x.事件ID === 'e').撤销
    验('② 重复撤销：补扫到关联（关联撤销 1），原撤销时间 / 操作号不改', r.ok && r.重复 === true && r.关联撤销 === 1 && 原.操作号 === 'old-op' && r.表.小红.短期态度[0].撤销, JSON.stringify(r))
  }
  {
    // 无关事件不误伤
    const 表 = { 小明: { 编号: 'a', 短期态度: [事件('e', { 亲: -0.15 }), { 事件ID: 'y:联', 来源: '关联', 影响类: '关联', 发生于: new Date(T0).toISOString(), 半衰小时: 1, 偏移: { 亲: 0.02 }, 来源事件: ['y'] }] } }
    const r = 短期态度.撤销短期及关联(表, { 名: '小明', 事件ID: 'e', 操作号: 'undo-3', 时间: T0, 对象: '人际' })
    验('② 无关事件的关联记录不受影响', r.ok && r.关联撤销 === 0 && !r.表.小明.短期态度.find((x) => x.事件ID === 'y:联').撤销)
  }

  // ── ③ 两个直接对象共用候选：证据只由本次来源给、排除本轮全部直接对象；同轮同目标只留最充分的一条 ──
  const 景初表 = (两查 = false) => ({
    电饭锅: { 编号: 'a', 类: '物品', 别名: ['煮饭锅'], 好恶: 0.2, 短期态度: [事件('pa', { 好恶: 0.06 })] },
    海边小屋: { 编号: 'b', 类: '场景', 别名: ['小屋'], 好恶: 0.2, 短期态度: [事件('pb', { 好恶: 0.06 })] },
    森林木屋: { 编号: 'c', 类: '场景', 别名: 两查 ? ['小屋', '煮饭锅'] : ['小屋'], 好恶: 0.1 },
  })
  {
    const 表 = 景初表(false)
    const 候 = 短期关联.景关联候选(表, ['电饭锅'], { 排除们: ['海边小屋', '电饭锅'], 最多: 4 })
    验('③ 证据只来自本次来源：电饭锅单独算没有候选（森林木屋只和海边小屋共词）', 候.length === 0, JSON.stringify(候))
  }
  const 造景依赖 = (初表) => {
    let t = structuredClone(初表)
    let 调用 = 0
    const 依赖 = {
      读景物全: () => ({ 表: structuredClone(t) }),
      存景物: (_基, x) => { t = structuredClone(x); return true },
      当前归属: () => ({ 卡id: 'A', 版本: 0 }),
      归属相同: (a, b) => JSON.stringify(a) === JSON.stringify(b),
      小问: async () => { 调用 += 1; return '{"对象":1,"档":"同类","偏移":{"好恶":0.01}}' },
      记错: (m) => { throw Error('记错：' + m) },
    }
    return { 依赖, 取: () => t, 调用: () => 调用 }
  }
  {
    const 初 = 景初表(false)
    const env = 造景依赖(初)
    await 短期联想.做景物关联({ ctx: null, agent: null, key: 'k', 甲名: '电饭锅', 甲条: 初.电饭锅, 直接偏移: { 好恶: 0.06 }, 事件ID: 'pa', 这一句: '海边小屋里的电饭锅', 直接名们: ['海边小屋', '电饭锅'], 任务归属: { 卡id: 'A', 版本: 0 }, 本轮: 'r1', 依赖: env.依赖 })
    验('③ 单有 海边小屋↔森林木屋 的证据时，电饭锅这一路不调模型、不误记来源', env.调用() === 0 && !env.取().森林木屋.短期态度, JSON.stringify(env.取().森林木屋))
  }
  const 跑两来源 = async (顺序, 谁强 = '') => {
    const 初 = 景初表(true)
    const env = 造景依赖(初)
    const 调 = async (名, 事件ID) => {
      const 甲条 = structuredClone(初[名])
      const 依赖2 = { ...env.依赖, 小问: async () => { const base = env.依赖.小问; await base(); return 谁强 === 名 ? '{"对象":1,"档":"同类","偏移":{"好恶":0.015}}' : '{"对象":1,"档":"同类","偏移":{"好恶":0.01}}' } }
      await 短期联想.做景物关联({ ctx: null, agent: null, key: 'k', 甲名: 名, 甲条, 直接偏移: { 好恶: 0.06 }, 事件ID, 这一句: '海边小屋里的电饭锅', 直接名们: ['海边小屋', '电饭锅'], 任务归属: { 卡id: 'A', 版本: 0 }, 本轮: 'r1', 依赖: 依赖2 })
    }
    for (const [名, id] of 顺序) await 调(名, id)
    const 活 = (env.取().森林木屋.短期态度 || []).filter((x) => x && !x.撤销)
    return { 活, 全: env.取().森林木屋.短期态度 || [] }
  }
  {
    const 正 = await 跑两来源([['电饭锅', 'pa'], ['海边小屋', 'pb']])
    const 反 = await 跑两来源([['海边小屋', 'pb'], ['电饭锅', 'pa']])
    const 同 = (r) => r.活.length === 1 && r.活[0].事件ID === 'pa:联' && r.活[0].来源对象编号 === 'a' && 近(r.活[0].偏移.好恶, 0.01)
    验('③ 两路都指向同一目标（同档同幅）：只留 1 条，平手按来源编号定胜负（a 胜）', 同(正) && 同(反), JSON.stringify({ 正: 正.活, 反: 反.活 }))
    const 强顺序1 = await 跑两来源([['电饭锅', 'pa'], ['海边小屋', 'pb']], '海边小屋')
    const 强顺序2 = await 跑两来源([['海边小屋', 'pb'], ['电饭锅', 'pa']], '海边小屋')
    const 强同 = (r) => r.活.length === 1 && r.活[0].事件ID === 'pb:联' && 近(r.活[0].偏移.好恶, 0.015)
    验('③ 交换返回顺序：证据更强的那条胜出，落账一致（强的后到就换掉旧的）', 强同(强顺序1) && 强同(强顺序2), JSON.stringify({ 一: 强顺序1.活, 二: 强顺序2.活 }))
  }

  // ── ④ 同轮链接：本轮主路没选中就不连（不借上一轮的主条） ──
  {
    const 源 = fs.readFileSync(path.join(根, 'lib/index.js'), 'utf8')
    const piece = (a, b) => { const i = 源.indexOf(a); const j = 源.indexOf(b, i); if (i < 0 || j < 0) throw Error('找不到片段：' + a); return 源.slice(i, j) }
    const 块 = piece("const 主 = 本轮主 || ''", '} catch { /* 排不上就算了 */ }')
    const 跑 = (本轮主, 挑, 模块级) => Function('本轮主', '挑', '模块级', 'key', '链接默认', '"use strict";' + 块)(本轮主, 挑, 模块级, 'k', { 票: { 同轮: 0.15 } })
    const 模1 = {}
    跑('', { id: 'now' }, 模1)
    验('④ 本轮主路没选中：忽然想起不排同轮票（不会连上一轮主条）', !模1.链待 || (模1.链待.get('k') || []).length === 0)
    const 模2 = {}
    跑('main', { id: 'now' }, 模2)
    const 队 = (模2.链待 && 模2.链待.get('k')) || []
    验('④ 本轮有主路首条：同轮票照常入队 main→now', 队.length === 1 && 队[0].甲 === 'main' && 队[0].乙 === 'now' && 队[0].源 === '同轮')
    const 模3 = {}
    跑('now', { id: 'now' }, 模3)
    验('④ 主条与忽然想起同一条：不自连', !模3.链待 || (模3.链待.get('k') || []).length === 0)
  }

  // ── ⑤ 景物同号重投：长期 / 次数 / 系统推不重复加；短期仍幂等 ──
  {
    const 源 = fs.readFileSync(path.join(根, 'lib/index.js'), 'utf8')
    const piece = (a, b) => { const i = 源.indexOf(a); const j = 源.indexOf(b, i); if (i < 0 || j < 0) throw Error('找不到片段：' + a); return 源.slice(i, j) }
    const 代码 = piece('async function 推景物一条', 'function 四轴变化') + piece('function 四轴变化', '// 2026-12-19（变动账）') + '; return 推景物一条'
    let tab = 景物.写景物({}, '电饭锅', { 好恶: 0, 类: '物品' }).表
    let 模型回 = ''
    const env = {
      短期默认: 短期态度.短期默认, 短期和: 短期态度.短期和, 当前值: 短期态度.当前值, 规范短期态度: 短期态度.规范短期态度,
      加评估短期: 短期态度.加评估短期, 活跃明细: 短期态度.活跃明细, 回忆冷却中: 短期态度.回忆冷却中, 缓和短期态度: 短期态度.缓和短期态度,
      加短期态度: 短期态度.加短期态度, 撤销短期态度: 短期态度.撤销短期态度, 随来源撤销: 短期态度.随来源撤销, 撤销短期及关联: 短期态度.撤销短期及关联,
      合并去重联想: 短期态度.合并去重联想, 反复发生: 短期态度.反复发生, 合并来源记忆项: 短期态度.合并来源记忆项, 严数: 短期态度.严数,
      写景物: 景物.写景物, 扫景物: 景物.扫景物, 提到: 景物.提到, 景物句: 景物.景物句, 景物卡: 景物.景物卡, 景物默认: 景物.景物默认,
      算景物微调: 景物.算景物微调, 规范化景物: 景物.规范化景物, 物品标签: 景物.物品标签, 去别名们: 景物.去别名们, 认景物名: 景物.认景物名,
      景物显示名: 景物.显示名,
      当前归属: () => ({ 卡id: 'A', 版本: 0 }),
      归属相同: (a, b) => JSON.stringify(a) === JSON.stringify(b),
      读景物全: () => ({ 表: structuredClone(tab) }),
      存景物: (_基, t) => { tab = structuredClone(t); return true },
      推景物关联: async () => {},
      景物推系统: '',
      小问: async () => 模型回,
      appendFileSync: () => {},
      join: () => 'diag.log',
      目录: '',
    }
    const 推景物一条 = Function(...Object.keys(env), '"use strict";' + 代码)(...Object.values(env))
    const 调 = async (事件ID) => 推景物一条({}, null, 'k', '电饭锅', structuredClone(tab.电饭锅), '海边小屋里的电饭锅', { confidence: 100 }, {}, 事件ID, ['电饭锅'])

    模型回 = '{"相关":1,"好恶":1,"长期":"是","短期":{"好恶":0.04}}'
    await 调('evt-same')
    const 一 = structuredClone(tab.电饭锅)
    await 调('evt-same')
    const 二 = structuredClone(tab.电饭锅)
    验('⑤ 长+短同号重投：短期 1 条、长期好恶 0.12 只加一次、次数 2、系统推 1 条（带事件号）', 近(一.好恶, 0.12) && 一.次数 === 2 && 一.系统推.length === 1 && 一.系统推[0].事件ID === 'evt-same' && 一.短期态度.length === 1 && 近(二.好恶, 0.12) && 二.次数 === 2 && 二.系统推.length === 1 && 二.短期态度.length === 1, JSON.stringify({ 一: { 好恶: 一.好恶, 次: 一.次数, 推: 一.系统推, 短: 一.短期态度.length }, 二: { 好恶: 二.好恶, 次: 二.次数, 推: 二.系统推.length, 短: 二.短期态度.length } }))
    await 调('evt-new')
    const 新 = structuredClone(tab.电饭锅)
    验('⑤ 新事件号：照常再加一次（长期 0.24、次数 3、系统推 2、短期 2）', 近(新.好恶, 0.24) && 新.次数 === 3 && 新.系统推.length === 2 && 新.短期态度.length === 2, JSON.stringify({ 好恶: 新.好恶, 次: 新.次数, 推: 新.系统推.length, 短: 新.短期态度.length }))
  }
  {
    const 源 = fs.readFileSync(path.join(根, 'lib/index.js'), 'utf8')
    const piece = (a, b) => { const i = 源.indexOf(a); const j = 源.indexOf(b, i); if (i < 0 || j < 0) throw Error('找不到片段：' + a); return 源.slice(i, j) }
    const 代码 = piece('async function 推景物一条', 'function 四轴变化') + piece('function 四轴变化', '// 2026-12-19（变动账）') + '; return 推景物一条'
    let tab = 景物.写景物({}, '电饭锅', { 好恶: 0, 类: '物品' }).表
    let 模型回 = ''
    const env = {
      ...景物, 景物显示名: 景物.显示名, 短期默认: 短期态度.短期默认, 短期和: 短期态度.短期和, 当前值: 短期态度.当前值,
      规范短期态度: 短期态度.规范短期态度, 加评估短期: 短期态度.加评估短期, 活跃明细: 短期态度.活跃明细, 回忆冷却中: 短期态度.回忆冷却中,
      缓和短期态度: 短期态度.缓和短期态度, 加短期态度: 短期态度.加短期态度, 撤销短期态度: 短期态度.撤销短期态度, 随来源撤销: 短期态度.随来源撤销,
      撤销短期及关联: 短期态度.撤销短期及关联, 合并去重联想: 短期态度.合并去重联想, 反复发生: 短期态度.反复发生, 合并来源记忆项: 短期态度.合并来源记忆项, 严数: 短期态度.严数,
      当前归属: () => ({ 卡id: 'A', 版本: 0 }), 归属相同: (a, b) => JSON.stringify(a) === JSON.stringify(b),
      读景物全: () => ({ 表: structuredClone(tab) }), 存景物: (_基, t) => { tab = structuredClone(t); return true },
      推景物关联: async () => {}, 景物推系统: '', 小问: async () => 模型回, appendFileSync: () => {}, join: () => 'diag.log', 目录: '',
    }
    const 推景物一条 = Function(...Object.keys(env), '"use strict";' + 代码)(...Object.values(env))
    const 调 = async (事件ID) => 推景物一条({}, null, 'k', '电饭锅', structuredClone(tab.电饭锅), '海边小屋里的电饭锅', { confidence: 100 }, {}, 事件ID, ['电饭锅'])
    模型回 = '{"相关":1,"好恶":1,"长期":"是"}'
    await 调('evt-long'); await 调('evt-long')
    验('⑤ 仅长期同号重投：好恶只加一次（0.12）、次数 2、系统推 1', 近(tab.电饭锅.好恶, 0.12) && tab.电饭锅.次数 === 2 && tab.电饭锅.系统推.length === 1, JSON.stringify({ 好恶: tab.电饭锅.好恶, 次: tab.电饭锅.次数, 推: tab.电饭锅.系统推.length }))
  }
  {
    const 源 = fs.readFileSync(path.join(根, 'lib/index.js'), 'utf8')
    const piece = (a, b) => { const i = 源.indexOf(a); const j = 源.indexOf(b, i); if (i < 0 || j < 0) throw Error('找不到片段：' + a); return 源.slice(i, j) }
    const 代码 = piece('async function 推景物一条', 'function 四轴变化') + piece('function 四轴变化', '// 2026-12-19（变动账）') + '; return 推景物一条'
    let tab = 景物.写景物({}, '电饭锅', { 好恶: 0, 类: '物品' }).表
    let 模型回 = ''
    const env = {
      ...景物, 景物显示名: 景物.显示名, 短期默认: 短期态度.短期默认, 短期和: 短期态度.短期和, 当前值: 短期态度.当前值,
      规范短期态度: 短期态度.规范短期态度, 加评估短期: 短期态度.加评估短期, 活跃明细: 短期态度.活跃明细, 回忆冷却中: 短期态度.回忆冷却中,
      缓和短期态度: 短期态度.缓和短期态度, 加短期态度: 短期态度.加短期态度, 撤销短期态度: 短期态度.撤销短期态度, 随来源撤销: 短期态度.随来源撤销,
      撤销短期及关联: 短期态度.撤销短期及关联, 合并去重联想: 短期态度.合并去重联想, 反复发生: 短期态度.反复发生, 合并来源记忆项: 短期态度.合并来源记忆项, 严数: 短期态度.严数,
      当前归属: () => ({ 卡id: 'A', 版本: 0 }), 归属相同: (a, b) => JSON.stringify(a) === JSON.stringify(b),
      读景物全: () => ({ 表: structuredClone(tab) }), 存景物: (_基, t) => { tab = structuredClone(t); return true },
      推景物关联: async () => {}, 景物推系统: '', 小问: async () => 模型回, appendFileSync: () => {}, join: () => 'diag.log', 目录: '',
    }
    const 推景物一条 = Function(...Object.keys(env), '"use strict";' + 代码)(...Object.values(env))
    const 调 = async (事件ID) => 推景物一条({}, null, 'k', '电饭锅', structuredClone(tab.电饭锅), '海边小屋里的电饭锅', { confidence: 100 }, {}, 事件ID, ['电饭锅'])
    模型回 = '{"相关":1,"长期":"否","短期":{"好恶":0.04}}'
    await 调('evt-short'); await 调('evt-short')
    验('⑤ 仅短期同号重投：短期 1 条、长期 0、次数 1、无系统推', tab.电饭锅.短期态度.length === 1 && tab.电饭锅.好恶 === 0 && tab.电饭锅.次数 === 1 && !(tab.电饭锅.系统推 || []).length, JSON.stringify({ 好: tab.电饭锅.好恶, 次: tab.电饭锅.次数, 短: tab.电饭锅.短期态度.length, 推: tab.电饭锅.系统推 }))
  }

  // ── ⑥ 关联解析：显式 null 直接放弃；布尔 / 数组 / 对象不算；数字与数字字符串照常 ──
  {
    const 解 = (s) => 短期关联.解析关联回(s)
    验('⑥ {"对象":null,"候选":1,...} → null（不再回退到旧键）', 解('{"对象":null,"候选":1,"亲":0.02}') === null)
    验('⑥ 对象 / 偏移为布尔 → null', 解('{"对象":true,"亲":true}') === null && 解('{"对象":1,"亲":true}') === null)
    验('⑥ 对象为数组 / 对象 → null', 解('{"对象":[1],"亲":0.02}') === null && 解('{"对象":{"a":1},"亲":0.02}') === null)
    验('⑥ 偏移为数组 / 对象 → null', 解('{"对象":1,"亲":[0.02]}') === null && 解('{"对象":1,"偏移":{"亲":{"v":0.02}}}') === null)
    const 字串 = 解('{"对象":"2","偏移":{"亲":"0.03"}}')
    验('⑥ 数字字符串仍认：对象 "2"、亲 "0.03"', Boolean(字串) && 字串.对象 === 2 && 近(字串.偏移.亲, 0.03))
    const 旧 = 解('{"候选":1,"亲":0.02}')
    验('⑥ 主字段缺失时仍兼容旧键 候选', Boolean(旧) && 旧.对象 === 1 && 近(旧.偏移.亲, 0.02))
    const 正常 = 解('{"对象":1,"亲":0.02}')
    验('⑥ 正常数字照常解析', Boolean(正常) && 正常.对象 === 1 && 近(正常.偏移.亲, 0.02))
  }
} catch (e) {
  fail++
  console.log('✗ 测试抛错：' + ((e && e.stack) || e))
}

console.log(fail ? ('✗ ' + fail + ' 项没过 / 通过 ' + pass) : ('全过 ' + pass + ' 项'))
process.exit(fail ? 1 : 0)
