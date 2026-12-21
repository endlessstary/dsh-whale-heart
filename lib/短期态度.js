// lib/短期态度.js —— 临时态度偏移（2026-12-20，按 GPT《短期态度与关联影响方案 v0.1》第一/二步）
//
// 和「长期三轴 / 四轴」分开：
//   · 长期值在 关系.json / 景物.json 里，慢慢处出来；
//   · 这里只算「此刻残留多少情绪」：每条按自己的半衰期衰减，合计按轴封顶，再叠到长期值上给展示。
// 纯函数、传时间：假时钟 / 重启 / 刷新都不会重置衰减。
import { randomUUID } from 'node:crypto'

export const 短期默认 = {
  // 方案 v0.1：可先只配直接 4 小时、联想 1 小时两档
  半衰小时: { 直接: 4, 联想: 1 },
  轴上限: {
    人际: { 亲: 0.20, 敌: 0.25, 信: 0.10 },
    景物: { 好恶: 0.20, 吸引: 0.20, 怕: 0.15, 熟: 0 },
  },
  轴范围: {
    人际: { 亲: [0, 1], 敌: [0, 1], 信: [0, 1] },
    景物: { 好恶: [-1, 1], 吸引: [-1, 1], 怕: [0, 1], 熟: [0, 1] },
  },
  // 关联档位：按 A 本轮直接情感偏移的最大绝对值 × 系数，作为 B 的单轴上限
  关联档: { 仅同名: 0.10, 同类: 0.25, 共同经历: 0.50 },
  缓和保留: 0.4,
  最多条: 500,
}

export const 短期轴们 = {
  人际: ['亲', '敌', '信'],
  景物: ['好恶', '吸引', '怕', '熟'],
}

const 夹 = (v, 小, 大) => Math.max(小, Math.min(大, v))
const 数 = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : NaN)
/** 2026-12-21（GPT 组合复核 #8）：严格取数 —— 只认有限数字和数字字符串；布尔 / 数组 / 对象 / null 都算无效（NaN）。 */
export function 严数(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : NaN
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v)
    return Number.isFinite(n) ? n : NaN
  }
  return NaN
}
const 文 = (v, 长 = 64) => String(v == null ? '' : v).trim().slice(0, 长)

function 规范对象(对象) {
  return 对象 === '景物' ? '景物' : '人际'
}

function 时间ms(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : NaN
  if (typeof v === 'string' && v.trim()) {
    const ms = Date.parse(v)
    return Number.isFinite(ms) ? ms : NaN
  }
  return NaN
}

/** 校验一条短期记录。返回 { ok, 条, 错 }；不合法时整条拒绝（非有限数、非正半衰期、坏时间等）。 */
export function 校验短期条(原, { 对象 = '人际' } = {}) {
  const 类 = 规范对象(对象)
  if (!原 || typeof 原 !== 'object' || Array.isArray(原)) return { ok: false, 错: '短期态度要是一条记录' }
  const 事件ID = 文(原.事件ID, 64)
  if (!事件ID) return { ok: false, 错: '缺事件ID' }
  const 发生于ms = 时间ms(原.发生于)
  if (!Number.isFinite(发生于ms)) return { ok: false, 错: '发生于时间不对' }
  const 来源 = 文(原.来源 || '直接', 20) || '直接'
  const 影响类原 = 文(原.影响类, 8)
  const 影响类 = 影响类原 === '关联' ? '关联' : (影响类原 === '直接' ? '直接' : (来源 === '关联' ? '关联' : '直接'))
  const 半默认 = 短期默认.半衰小时[影响类 === '关联' ? '联想' : '直接']
  const 半衰小时 = 原.半衰小时 === undefined || 原.半衰小时 === null ? 半默认 : 数(原.半衰小时)
  if (!Number.isFinite(半衰小时) || 半衰小时 <= 0) return { ok: false, 错: '半衰小时要是正数' }
  if (!原.偏移 || typeof 原.偏移 !== 'object' || Array.isArray(原.偏移)) return { ok: false, 错: '偏移要是一个对象' }
  const 偏移 = {}
  for (const k of 短期轴们[类]) {
    if (原.偏移[k] === undefined || 原.偏移[k] === null) continue
    const v = 数(原.偏移[k])
    if (!Number.isFinite(v)) return { ok: false, 错: '偏移「' + k + '」不是有效数字' }
    if (v !== 0) 偏移[k] = v
  }
  if (!Object.keys(偏移).length) return { ok: false, 错: '偏移至少要有一个有效轴' }
  const 缓和 = []
  if (Array.isArray(原.缓和)) {
    for (const m of 原.缓和) {
      if (!m || typeof m !== 'object' || Array.isArray(m)) continue
      const mms = 时间ms(m.时间)
      const 保留 = 数(m.保留)
      const 操作号 = 文(m.操作号, 64)
      if (!Number.isFinite(mms) || !Number.isFinite(保留) || 保留 < 0 || 保留 > 1 || !操作号) continue
      if (缓和.some((x) => x.操作号 === 操作号)) continue
      缓和.push({ 时间: new Date(mms).toISOString(), 保留, 操作号 })
    }
    缓和.sort((a, b) => Date.parse(a.时间) - Date.parse(b.时间))
  }
  // 2026-12-20（GPT 再复核 · 额外建议）：合成联想记录记下贡献它的直接事件号列表；任一来源撤销时一起撤
  const 来源事件们 = [...new Set((Array.isArray(原.来源事件) ? 原.来源事件 : (typeof 原.来源事件 === 'string' ? [原.来源事件] : []))
    .map((x) => 文(x, 64)).filter(Boolean))].slice(0, 8)
  const 条 = {
    事件ID,
    来源,
    影响类,
    ...(原.来源对象编号 ? { 来源对象编号: 文(原.来源对象编号, 64) } : {}),
    ...(原.来源记忆 ? { 来源记忆: 文(原.来源记忆, 64) } : {}),
    ...(来源事件们.length ? { 来源事件: 来源事件们 } : {}),
    // 2026-12-21（GPT 分支后复核 #3）：关联记录的档位（选优用）与所属轮次标识（同轮同目标只留证据最充分的一条）
    ...(typeof 原.档 === 'string' && ['仅同名', '同类', '共同经历'].includes(原.档) ? { 档: 原.档 } : {}),
    ...(原.本轮 ? { 本轮: 文(原.本轮, 64) } : {}),
    发生于: new Date(发生于ms).toISOString(),
    半衰小时,
    偏移,
    ...(原.原因类 ? { 原因类: 文(原.原因类, 20) } : {}),
    ...(原.备注 ? { 备注: 文(原.备注, 80) } : {}),
    缓和,
    ...(原.撤销 && typeof 原.撤销 === 'object' && Number.isFinite(时间ms(原.撤销.时间)) && 文(原.撤销.操作号, 64)
      ? { 撤销: { 时间: new Date(时间ms(原.撤销.时间)).toISOString(), 操作号: 文(原.撤销.操作号, 64) } }
      : {}),
  }
  return { ok: true, 条 }
}

/** 把存着的数组清成合法条目（坏的跳过，不抛）；同一 事件ID+影响类 只留第一条。 */
export function 规范短期态度(原, { 对象 = '人际', 最多条 = 短期默认.最多条 } = {}) {
  const 类 = 规范对象(对象)
  const 源 = Array.isArray(原) ? 原 : []
  const 见 = new Set()
  const 出 = []
  for (const x of 源) {
    const v = 校验短期条(x, { 对象: 类 })
    if (!v.ok) continue
    const 键 = v.条.事件ID + '|' + v.条.影响类
    if (见.has(键)) continue
    见.add(键)
    出.push(v.条)
  }
  const 限 = Math.max(1, Number(最多条) || 短期默认.最多条)
  return 出.length > 限 ? 出.slice(-限) : 出
}

/** 一条记录此刻还剩多少系数（0~1）：半衰 + 已生效的缓和相乘。负时间差按 0。 */
export function 剩余系数(条, { 现在 = Date.now() } = {}) {
  const 原 = (条 && typeof 条 === 'object') ? 条 : {}
  const 起 = 时间ms(原.发生于)
  const 半 = 数(原.半衰小时)
  if (!Number.isFinite(起) || !Number.isFinite(半) || 半 <= 0) return 0
  if (原.撤销 && typeof 原.撤销 === 'object') {
    const ms = 时间ms(原.撤销.时间)
    if (Number.isFinite(ms) && ms <= Number(现在)) return 0
  }
  const 时 = Math.max(0, (Number(现在) - 起) / 3600000)
  let 余 = Math.pow(0.5, 时 / 半)
  for (const m of (Array.isArray(原.缓和) ? 原.缓和 : [])) {
    const ms = 时间ms(m && m.时间)
    const 保留 = 数(m && m.保留)
    if (!Number.isFinite(ms) || ms > Number(现在)) continue
    if (Number.isFinite(保留) && 保留 >= 0 && 保留 <= 1) 余 *= 保留
  }
  return Math.max(0, Math.min(1, 余))
}

/** 所有短期记录加起来（按各自半衰期衰减、乘缓和；按轴上限夹住）。不合法记录跳过。 */
export function 短期和(录, { 对象 = '人际', 现在 = Date.now() } = {}) {
  const 类 = 规范对象(对象)
  const 轴们 = 短期轴们[类]
  const 上限 = 短期默认.轴上限[类]
  const 和 = Object.fromEntries(轴们.map((k) => [k, 0]))
  const 时点 = Number(现在)
  for (const raw of (Array.isArray(录) ? 录 : [])) {
    const v = 校验短期条(raw, { 对象: 类 })
    if (!v.ok) continue
    const 条 = v.条
    const 余 = 剩余系数(条, { 现在: 时点 })
    if (!余) continue
    for (const k of 轴们) {
      if (条.偏移[k] !== undefined) 和[k] += 条.偏移[k] * 余
    }
  }
  for (const k of 轴们) 和[k] = 夹(和[k], -(Number(上限[k]) || 0), Number(上限[k]) || 0)
  return 和
}

/** 长期值 + 短期合计，再夹回轴范围。给出的是「此刻表现」，不要写回长期值。 */
export function 当前值(长期 = {}, 短期 = {}, 对象 = '人际') {
  const 类 = 规范对象(对象)
  const 轴们 = 短期轴们[类]
  const 范围 = 短期默认.轴范围[类]
  const 出 = {}
  for (const k of 轴们) {
    const 长 = Number.isFinite(Number(长期 && 长期[k])) ? Number(长期[k]) : 0
    const 短 = Number.isFinite(Number(短期 && 短期[k])) ? Number(短期[k]) : 0
    出[k] = 夹(长 + 短, 范围[k][0], 范围[k][1])
  }
  return 出
}

/** 只读：长期值 / 短期合计 / 当前值一起拿。展示层用 当前，写回长期时用 长期。 */
export function 读当前(长期 = {}, 录 = [], { 对象 = '人际', 现在 = Date.now() } = {}) {
  const 类 = 规范对象(对象)
  const 短期 = 短期和(录, { 对象: 类, 现在 })
  return { 长期: 长期 || {}, 短期, 当前: 当前值(长期, 短期, 类) }
}

/**
 * 加一条短期记录。同一 事件ID+影响类 只留一次（幂等：重复投递返回原数组，不叠两次）。
 * 返回 { ok, 录, 条?, 重复?, 错? }。
 */
export function 加短期态度(录, 原条 = {}, { 对象 = '人际', 现在 = Date.now(), 最多条 = 短期默认.最多条 } = {}) {
  const 类 = 规范对象(对象)
  const 旧 = Array.isArray(录) ? 录.slice() : []
  const 补 = { ...原条 }
  if (补.发生于 === undefined || 补.发生于 === null || 补.发生于 === '') 补.发生于 = new Date(Number(现在) || Date.now()).toISOString()
  const v = 校验短期条(补, { 对象: 类 })
  if (!v.ok) return { ok: false, 错: v.错, 录: 旧 }
  const 键 = v.条.事件ID + '|' + v.条.影响类
  const 已 = 旧.some((x) => {
    const w = 校验短期条(x, { 对象: 类 })
    return w.ok && w.条.事件ID + '|' + w.条.影响类 === 键
  })
  if (已) return { ok: true, 录: 旧, 重复: true, 条: v.条 }
  const 新 = [...旧, v.条]
  const 限 = Math.max(1, Number(最多条) || 短期默认.最多条)
  return { ok: true, 录: 新.length > 限 ? 新.slice(-限) : 新, 条: v.条 }
}

/**
 * 按事件编号部分缓和（道歉被接受等）：保留原剩余量的 保留 比例；记录操作号，同一次道歉重复送达只生效一次。
 * 返回 { ok, 录, 条?, 重复?, 错? }。
 */
export function 缓和短期态度(录, { 事件ID = '', 操作号 = '', 保留 = 短期默认.缓和保留, 时间 = Date.now(), 对象 = '人际' } = {}) {
  const 类 = 规范对象(对象)
  const 旧 = Array.isArray(录) ? 录.slice() : []
  const 指 = 文(事件ID, 64)
  const 号 = 文(操作号, 64)
  const 留 = 数(保留)
  const 时 = 时间ms(时间)
  if (!指) return { ok: false, 错: '要给事件ID', 录: 旧 }
  if (!号) return { ok: false, 错: '要给操作号', 录: 旧 }
  if (!Number.isFinite(留) || 留 < 0 || 留 > 1) return { ok: false, 错: '保留比例要在 0~1', 录: 旧 }
  if (!Number.isFinite(时)) return { ok: false, 错: '缓和时间不对', 录: 旧 }
  const 下标 = 旧.findIndex((x) => {
    const w = 校验短期条(x, { 对象: 类 })
    return w.ok && w.条.事件ID === 指
  })
  if (下标 < 0) return { ok: false, 错: '没有事件「' + 指 + '」的短期态度', 录: 旧 }
  const v = 校验短期条(旧[下标], { 对象: 类 })
  if (!v.ok) return { ok: false, 错: '那条记录不合法：' + v.错, 录: 旧 }
  if (v.条.缓和.some((m) => m.操作号 === 号)) return { ok: true, 录: 旧, 重复: true, 条: v.条 }
  const 新条 = { ...v.条, 缓和: [...v.条.缓和, { 时间: new Date(时).toISOString(), 保留: 留, 操作号: 号 }].sort((a, b) => Date.parse(a.时间) - Date.parse(b.时间)) }
  const 新 = 旧.slice()
  新[下标] = 新条
  return { ok: true, 录: 新, 条: 新条 }
}

/** 关联档位系数（仅同名 / 同类 / 共同经历）；未知档按最保守的 仅同名。 */
export function 关联系数(档 = '仅同名') {
  return Object.prototype.hasOwnProperty.call(短期默认.关联档, 档) ? 短期默认.关联档[档] : 短期默认.关联档.仅同名
}

/**
 * 给「被联想到的对象 B」的单轴上限：A 本轮直接偏移的最大绝对值 × 关联系数，再受 B 自己的轴上限约束。
 * 只当上限用：B 的方向和幅度还要由 B 自身证据决定；多个理由取最强一档，不相加。
 */
export function 关联上限(直接偏移 = {}, { 档 = '仅同名', 对象 = '景物', 系数 = null } = {}) {
  const 类 = 规范对象(对象)
  const 轴们 = 短期轴们[类]
  let 最大 = 0
  for (const k of 轴们) {
    const v = Number(直接偏移 && 直接偏移[k])
    if (Number.isFinite(v)) 最大 = Math.max(最大, Math.abs(v))
  }
  const 系 = 系数 !== null && Number.isFinite(Number(系数)) ? 夹(Number(系数), 0, 1) : 关联系数(档)
  const 自身上限 = Math.max(...轴们.map((k) => Number(短期默认.轴上限[类][k]) || 0))
  return Math.max(0, Math.min(自身上限, 最大 * 系))
}

/** 新事件 ID（给写入方用；跨端转发时应沿用原事件号，不要重新生成）。 */
export function 新事件ID(前缀 = 'evt') {
  return String(前缀 || 'evt') + '-' + randomUUID().slice(0, 8)
}

/**
 * 把评估 / 判定给出的短期项们接到一条目标（人或景物）的 短期态度 列表上。
 * 一项一个事件号（同一轮多条时 基础号:0 / :1…）；重复投递同一事件号时按 加短期态度 的幂等去重。
 */
export function 加评估短期(录, 项们 = [], { 对象 = '人际', 事件ID = '', 现在 = Date.now(), 来源 = '直接相处', 原因类 = '', 影响类 = '直接' } = {}) {
  const 类 = 规范对象(对象)
  let 新 = Array.isArray(录) ? 录 : []
  const 基 = 文(事件ID, 48) || 新事件ID('evt')
  const 项列 = Array.isArray(项们) ? 项们 : []
  for (let i = 0; i < 项列.length; i += 1) {
    const 项 = 项列[i]
    if (!项 || typeof 项 !== 'object' || Array.isArray(项)) continue
    const 条 = {
      事件ID: 基 + (i ? ':' + i : ''),
      来源: 项.来源 || 来源,
      影响类: 项.影响类 || 影响类,
      ...(项.来源对象编号 ? { 来源对象编号: 项.来源对象编号 } : {}),
      ...(项.来源记忆 ? { 来源记忆: 项.来源记忆 } : {}),
      发生于: 项.发生于 || new Date(Number(现在) || Date.now()).toISOString(),
      ...(项.半衰小时 !== undefined && 项.半衰小时 !== null ? { 半衰小时: 项.半衰小时 } : {}),
      偏移: 项.偏移,
      ...(项.原因类 || 原因类 ? { 原因类: 项.原因类 || 原因类 } : {}),
    }
    const r = 加短期态度(新, 条, { 对象: 类, 现在 })
    if (r.ok) 新 = r.录
  }
  return 新
}

/** 主人撤销一条误判的短期影响：记录留着（事件号仍占着，撤销本事也查得到），之后不再计入。 */
export function 撤销短期态度(录, { 事件ID = '', 操作号 = '', 时间 = Date.now(), 对象 = '人际' } = {}) {
  const 类 = 规范对象(对象)
  const 旧 = Array.isArray(录) ? 录.slice() : []
  const 指 = 文(事件ID, 64)
  const 号 = 文(操作号, 64)
  const 时 = 时间ms(时间)
  if (!指) return { ok: false, 错: '要给事件ID', 录: 旧 }
  if (!号) return { ok: false, 错: '要给操作号', 录: 旧 }
  if (!Number.isFinite(时)) return { ok: false, 错: '撤销时间不对', 录: 旧 }
  const 下标 = 旧.findIndex((x) => {
    const w = 校验短期条(x, { 对象: 类 })
    return w.ok && w.条.事件ID === 指
  })
  if (下标 < 0) return { ok: false, 错: '没有事件「' + 指 + '」的短期态度', 录: 旧 }
  const v = 校验短期条(旧[下标], { 对象: 类 })
  if (!v.ok) return { ok: false, 错: '那条记录不合法：' + v.错, 录: 旧 }
  if (v.条.撤销) return { ok: true, 录: 旧, 重复: true, 条: v.条 }
  const 新条 = { ...v.条, 撤销: { 时间: new Date(时).toISOString(), 操作号: 号 } }
  const 新 = 旧.slice()
  新[下标] = 新条
  return { ok: true, 录: 新, 条: 新条 }
}

/**
 * 来源事件被主人撤销时，连它带出的关联记录一起撤销（2026-12-20 GPT 复核 #4）：只标撤销、保留历史。
 * 匹配 事件ID === 来源事件ID + ':联'（或以其开头，给同来源多条留余量）。返回 { 录, 数 }。
 */
export function 随来源撤销(录, { 来源事件ID = '', 操作号 = '', 时间 = Date.now(), 对象 = '人际' } = {}) {
  const 类 = 规范对象(对象)
  const 基 = 文(来源事件ID, 64)
  const 号 = 文(操作号, 64)
  const 时 = 时间ms(时间)
  const 旧 = Array.isArray(录) ? 录.slice() : []
  if (!基 || !号 || !Number.isFinite(时)) return { 录: 旧, 数: 0 }
  let 数 = 0
  const 出 = 旧.map((x) => {
    const v = 校验短期条(x, { 对象: 类 })
    if (!v.ok) return x
    if (v.条.影响类 !== '关联') return x
    const id = String(v.条.事件ID || '')
    // 2026-12-20（GPT 再复核 · 额外建议）：合成联想记着贡献事件列表 —— 任一来源被撤，整条联想先撤
    const 由它 = (Array.isArray(v.条.来源事件) && v.条.来源事件.includes(基)) || id === 基 + ':联' || id.startsWith(基 + ':联')
    if (!由它) return x
    if (v.条.撤销) return x
    数 += 1
    return { ...v.条, 撤销: { 时间: new Date(时).toISOString(), 操作号: 号 } }
  })
  return { 录: 出, 数 }
}

/**
 * 主人撤销一条短期影响（2026-12-21 GPT 分支后复核 #2）：先撤这条，再扫更新后的整本（含目标自己）把带出的关联一起撤。
 *   · 合并过的条目里可能同时躺着 e 和 e:联，跳过目标就会漏掉同卡的关联；
 *   · 重复撤销也照样补扫关联（已撤销的不改原撤销时间 / 操作号）；
 * 表 = { 名: 条 }（关系表或景物表）。返回 { ok, 重复?, 表, 关联撤销, 改了, 错? }。
 */
export function 撤销短期及关联(表 = {}, { 名 = '', 事件ID = '', 操作号 = '', 时间 = Date.now(), 对象 = '人际' } = {}) {
  const 类 = 规范对象(对象)
  const 源 = (表 && typeof 表 === 'object' && !Array.isArray(表)) ? 表 : {}
  const 名0 = String(名 || '').trim()
  const 旧 = 源[名0]
  if (!旧 || typeof 旧 !== 'object') return { ok: false, 错: '账上没有「' + 名0 + '」', 表: 源, 关联撤销: 0, 改了: false }
  const r = 撤销短期态度(旧.短期态度, { 事件ID, 操作号, 时间, 对象: 类 })
  if (!r.ok) return { ok: false, 错: r.错 || '没撤成', 表: 源, 关联撤销: 0, 改了: false }
  const 重复 = Boolean(r.重复)
  let 联撤 = 0
  const 新表 = { ...源, [名0]: { ...旧, 短期态度: r.录 } }
  for (const [k, 条] of Object.entries(新表)) {
    if (!条 || typeof 条 !== 'object') continue
    const 扫 = 随来源撤销(条.短期态度, { 来源事件ID: 事件ID, 操作号, 时间, 对象: 类 })
    if (扫.数) { 新表[k] = { ...条, 短期态度: 扫.录 }; 联撤 += 扫.数 }
  }
  return { ok: true, 重复, 表: 新表, 关联撤销: 联撤, 改了: !重复 || 联撤 > 0 }
}

// 档位强弱（只用于联想的「谁更充分」比较）：共同经历 > 同类 > 仅同名
const 档强 = { 仅同名: 1, 同类: 2, 共同经历: 3 }

/**
 * 2026-12-21（GPT 组合复核 #3/#7）：两条联想记录谁更充分 —— 档位 → 幅度 → 来源编号 → 事件号；
 * 规则确定、与返回 / 合并先后无关。a 更强返回 true。
 */
export function 联想更强(a, b) {
  const 评 = (x) => ({
    档: 档强[String((x && x.档) || '仅同名')] || 0,
    幅: Math.max(0, ...Object.values((x && x.偏移) || {}).map((v) => Math.abs(Number(v) || 0))),
    源: String((x && x.来源对象编号) || ''),
    事件: String((x && x.事件ID) || ''),
  })
  const A = 评(a)
  const B = 评(b)
  if (A.档 !== B.档) return A.档 > B.档
  if (Math.abs(A.幅 - B.幅) > 1e-9) return A.幅 > B.幅
  if (A.源 !== B.源) return A.源 < B.源
  return A.事件 < B.事件
}

/**
 * 合并条目后（2026-12-21 GPT 分支后复核 #2 + 组合复核 #7）：
 *   ① 同一事件既有直接记录、又有它带出的关联记录时，把关联记录标撤销（保留历史、避免双算）；
 *   ② 再对有明确轮号的有效联想按轮号分组，同组只留最充分的一条（档 → 幅度 → 来源 → 事件号），其余标撤销；
 *      没有轮号的老记录不归成一轮，原样保留。
 * 返回 { 录, 数 }；不改原数组。
 */
export function 合并去重联想(录, { 对象 = '人际', 现在 = Date.now(), 操作号 = 'merge' } = {}) {
  const 类 = 规范对象(对象)
  const 旧 = Array.isArray(录) ? 录.slice() : []
  const 验 = 旧.map((x) => { const v = 校验短期条(x, { 对象: 类 }); return v.ok ? v.条 : null })
  const 时 = new Date(时间ms(现在) || Date.now()).toISOString()
  const 直接号 = new Set()
  for (const t of 验) if (t && t.影响类 !== '关联' && !t.撤销) 直接号.add(String(t.事件ID))
  let 数 = 0
  let 出 = 旧.map((x, i) => {
    const t = 验[i]
    if (!t || t.影响类 !== '关联' || t.撤销) return x
    const id = String(t.事件ID || '')
    const 由它 = (Array.isArray(t.来源事件) && t.来源事件.some((z) => 直接号.has(String(z))))
      || [...直接号].some((z) => id === z + ':联' || id.startsWith(z + ':联'))
    if (!由它) return x
    数 += 1
    return { ...t, 撤销: { 时间: 时, 操作号: 文(操作号 + ':' + id, 64) } }
  })
  // ② 同一轮号（非空）的有效联想分组，只留最充分的一条
  const 组 = new Map()
  for (let i = 0; i < 出.length; i += 1) {
    const t = 验[i]
    if (!t || t.影响类 !== '关联') continue
    const 活 = 出[i] && typeof 出[i] === 'object' ? (出[i].撤销 ? null : 出[i]) : null
    if (!活) continue
    const 轮 = String(t.本轮 || '').trim()
    if (!轮) continue
    if (!组.has(轮)) 组.set(轮, [])
    组.get(轮).push(i)
  }
  for (const [轮, 位们] of 组) {
    if (位们.length < 2) continue
    let 胜位 = 位们[0]
    for (const i of 位们.slice(1)) if (联想更强(出[i], 出[胜位])) 胜位 = i
    for (const i of 位们) {
      if (i === 胜位) continue
      const t = 验[i]
      数 += 1
      出[i] = { ...t, 撤销: { 时间: 时, 操作号: 文(操作号 + ':轮:' + 轮 + ':' + String(t.事件ID || ''), 64) } }
    }
  }
  return { 录: 出, 数 }
}

/**
 * 一跳关联：按 A 本轮直接偏移的最大绝对值 × 关联系数，给 B 的单轴上限；把 B 自己的证据偏移夹进这个上限。
 * 「仅同名」只是想到、还没确认关系时给最保守的档；B 的方向 / 幅度仍由 B 自己的证据给，不机械照抄 A。
 */
export function 夹关联偏移(直接偏移 = {}, B偏移 = {}, { 档 = '仅同名', 对象 = '景物', 系数 = null } = {}) {
  const 类 = 规范对象(对象)
  const 上限 = 关联上限(直接偏移, { 档, 对象: 类, 系数 })
  const 出 = {}
  for (const k of 短期轴们[类]) {
    const v = 数(B偏移 && B偏移[k])
    if (!Number.isFinite(v) || v === 0) continue
    const 轴顶 = Math.min(上限, Number(短期默认.轴上限[类][k]) || 0)
    const 夹后 = 夹(v, -轴顶, 轴顶)
    if (夹后 !== 0) 出[k] = 夹后
  }
  return { 偏移: 出, 上限 }
}

/** 生成一条「来源=关联」的短期记录（只当上限用；无有效偏移返回 null）。 */
export function 生成关联条({ 事件ID = '', 来源对象编号 = '', 发生于, 偏移 = {}, 来源偏移 = {}, 档 = '仅同名', 对象 = '景物', 原因类 = '', 来源记忆 = '', 来源事件 = [], 本轮 = '', 半衰小时 } = {}) {
  const 类 = 规范对象(对象)
  const 夹好 = 夹关联偏移(来源偏移, 偏移, { 档, 对象: 类 })
  if (!Object.keys(夹好.偏移).length) return null
  const 条 = {
    事件ID,
    来源: '关联',
    影响类: '关联',
    ...(来源对象编号 ? { 来源对象编号: 文(来源对象编号, 64) } : {}),
    ...(来源记忆 ? { 来源记忆: 文(来源记忆, 64) } : {}),
    发生于: 发生于 === undefined || 发生于 === null || 发生于 === '' ? new Date().toISOString() : 发生于,
    半衰小时: 半衰小时 === undefined || 半衰小时 === null ? 短期默认.半衰小时.联想 : 半衰小时,
    偏移: 夹好.偏移,
    ...(原因类 ? { 原因类: 文(原因类, 20) } : {}),
    ...(Array.isArray(来源事件) && 来源事件.length ? { 来源事件 } : {}),
    ...(档 ? { 档 } : {}),
    ...(本轮 ? { 本轮: 文(本轮, 64) } : {}),
  }
  const v = 校验短期条(条, { 对象: 类 })
  return v.ok ? v.条 : null
}

/**
 * 同轮同目标、同一「来源记忆」的重复项合并（2026-12-20 GPT 再复核 #2）：
 *   · 同一记忆在判定里给了多条：不同轴保留、同轴只取先到的那条（明确规则：先到胜）；合成一条 → 一份加分。
 *   · 没有来源记忆的项原样保留（独立直接体验不去重）。
 * 返回新数组，不改原对象。
 */
export function 合并来源记忆项(项们 = []) {
  const 出 = []
  const 位 = new Map()
  for (const 原 of (Array.isArray(项们) ? 项们 : [])) {
    if (!原 || typeof 原 !== 'object' || Array.isArray(原)) continue
    const 忆 = 文(原.来源记忆, 64)
    if (!忆) { 出.push(原); continue }
    if (!位.has(忆)) {
      出.push({ ...原, 偏移: { ...(原.偏移 && typeof 原.偏移 === 'object' ? 原.偏移 : {}) } })
      位.set(忆, 出.length - 1)
      continue
    }
    const 中 = 出[位.get(忆)]
    for (const [k, v] of Object.entries(原.偏移 || {})) {
      if (中.偏移[k] === undefined) 中.偏移[k] = v
    }
  }
  return 出
}

/**
 * 活跃明细（给判定 / 面板 / 注入用）：此刻还剩下的每条短期记录，带 余（剩余系数）和 当前偏移（偏移×余）。
 * 撤销的、坏条、系数低于门槛的跳过。按发生于从旧到新。
 */
export function 活跃明细(录, { 对象 = '人际', 现在 = Date.now(), 门槛 = 0.001 } = {}) {
  const 类 = 规范对象(对象)
  const 时 = Number(现在)
  const 门 = Math.max(0, Number(门槛 ?? 0.001) || 0)
  const 出 = []
  for (const raw of (Array.isArray(录) ? 录 : [])) {
    const v = 校验短期条(raw, { 对象: 类 })
    if (!v.ok) continue
    const 条 = v.条
    const 余 = 剩余系数(条, { 现在: 时 })
    if (余 < 门) continue
    const 当前偏移 = {}
    for (const k of 短期轴们[类]) {
      if (条.偏移[k] !== undefined) 当前偏移[k] = Math.round(条.偏移[k] * 余 * 1000000) / 1000000
    }
    if (!Object.keys(当前偏移).length) continue
    出.push({ ...条, 余, 当前偏移 })
  }
  return 出.sort((a, b) => Date.parse(a.发生于) - Date.parse(b.发生于))
}

/** 回忆冷却：目标条目上最近 冷却小时 内已有「来源记忆 = 该记忆」的短期记录，就先不再从同一条回忆起感受。 */
export function 回忆冷却中(录, { 记忆ID = '', 现在 = Date.now(), 冷却小时 = 6, 对象 = '人际' } = {}) {
  const 类 = 规范对象(对象)
  const id = 文(记忆ID, 64)
  if (!id) return false
  const 窗 = Math.max(0, Number(冷却小时 ?? 6)) * 3600000
  const 时 = Number(现在)
  for (const raw of (Array.isArray(录) ? 录 : [])) {
    const v = 校验短期条(raw, { 对象: 类 })
    if (!v.ok) continue
    if (v.条.来源记忆 !== id) continue
    const 起 = Date.parse(v.条.发生于)
    if (Number.isFinite(起) && 时 - 起 < 窗) return true
  }
  return false
}

/**
 * 反复发生的直接经历（方案 §四 · 只提示复核）：同一目标、同一原因类、近 天数 天里 ≥ 次数 条不同事件的直接记录。
 * 返回 [{ 原因类, 次数 }]（最多 2 条）。只数与不数，不自动改长期值、不算失约。
 */
export function 反复发生(录, { 对象 = '人际', 现在 = Date.now(), 天数 = 14, 次数 = 3 } = {}) {
  const 类 = 规范对象(对象)
  const 时 = Number(现在)
  const 窗 = Math.max(1, Number(天数) || 14) * 86400000
  const 门 = Math.max(2, Number(次数) || 3)
  const 见 = new Map()
  for (const raw of (Array.isArray(录) ? 录 : [])) {
    const v = 校验短期条(raw, { 对象: 类 })
    if (!v.ok) continue
    const 条 = v.条
    if (条.影响类 !== '直接' || 条.撤销) continue
    // 2026-12-20（GPT 复核 #6）：想起同一段旧事不算「新发生的经历」——同一记忆想起三次不该凑成「反复发生」
    if (条.来源 === '回忆' || 条.来源记忆) continue
    const 起 = Date.parse(条.发生于)
    if (!Number.isFinite(起) || 时 - 起 > 窗 || 起 > 时) continue
    const 因 = String(条.原因类 || '').trim()
    if (!因) continue
    if (!见.has(因)) 见.set(因, new Set())
    见.get(因).add(条.事件ID)
  }
  const 出 = []
  for (const [原因类, 集] of 见) if (集.size >= 门) 出.push({ 原因类, 次数: 集.size })
  return 出.sort((a, b) => b.次数 - a.次数).slice(0, 2)
}

/** 回忆触发冷却：按「人设卡 / 记忆编号 / 目标」各一条；冷却期内不重复触发（读只读，返回能不能）。 */
export function 回忆冷却可触发(表 = {}, { 人设卡 = '', 记忆ID = '', 目标 = '', 现在 = Date.now(), 冷却小时 = 6 } = {}) {
  if (!记忆ID || !目标) return false
  const 键 = [String(人设卡 || ''), String(记忆ID || ''), String(目标 || '')].join('|')
  const 上 = Number(表 && 表[键]) || 0
  const 窗 = Math.max(0, Number(冷却小时 ?? 6)) * 3600000
  return !(上 > 0 && Number(现在) - 上 < 窗)
}

/** 记一次回忆触发时刻（返回新表；只留最近 200 条）。 */
export function 记回忆触发(表 = {}, { 人设卡 = '', 记忆ID = '', 目标 = '', 现在 = Date.now() } = {}) {
  if (!记忆ID || !目标) return { ...(表 || {}) }
  const 键 = [String(人设卡 || ''), String(记忆ID || ''), String(目标 || '')].join('|')
  const 新 = { ...(表 || {}), [键]: Number(现在) || Date.now() }
  const 键们 = Object.keys(新)
  if (键们.length > 200) {
    const 保 = 键们.sort((a, b) => Number(新[a]) - Number(新[b])).slice(-200)
    const 出 = {}
    for (const k of 保) 出[k] = 新[k]
    return 出
  }
  return 新
}
