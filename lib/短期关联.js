// lib/短期关联.js —— 短期态度 · 一跳联想的候选收集与结果解析（2026-12-20，方案 v0.1 第三步）
//
// 只做纯计算：给 A（本轮被直接评价的人 / 景物）找可能的 B 候选、把模型的关联输出夹进合法上限。
// 写盘与调用模型留在 index.js（需要写入口、锁和归属核对）。
import { 规范化景物 } from './景物.js'
import { 生成关联条 } from './短期态度.js'

const 文 = (v, n = 40) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n)
const 档强 = { 仅同名: 1, 同类: 2, 共同经历: 3 }
const 强档 = (a, b) => ((档强[a] || 0) >= (档强[b] || 0) ? a : b)
const 是档 = (x) => Object.prototype.hasOwnProperty.call(档强, x)

function 景词们(名, 条) {
  const t = 规范化景物(条 || {})
  return [...new Set([名, t.显示, ...(Array.isArray(t.别名) ? t.别名 : [])]
    .map((x) => String(x || '').trim()).filter((x) => x.length >= 2))]
}
function 人词们(名, 条) {
  const t = 条 || {}
  return [...new Set([名, t.显示, t.昵称, t.全名, ...(Array.isArray(t.别名) ? t.别名 : [])]
    .map((x) => String(x || '').trim()).filter((x) => x.length >= 2))]
}
function 共词们(甲词, 乙词) {
  const 出 = []
  for (const a of 甲词) {
    for (const b of 乙词) {
      if (a === b || (a.length >= 2 && b.length >= 2 && (a.includes(b) || b.includes(a)))) {
        if (!出.includes(a.length >= b.length ? a : b)) 出.push(a.length >= b.length ? a : b)
      }
    }
  }
  return 出
}

/**
 * 景物 A 的关联候选 B（没在本轮被直接提到的那些）。
 * 证据档（取最强）：共景（传了 共景(甲编号, 乙编号) 且为真）→ 共同经历；
 *   同类（同类且有共同叫法或共同标签）→ 同类；只剩共同叫法 → 仅同名。
 * 返回 [{ 名, 编号, 显示, 类, 标签, 别名, 档, 共词 }]，按档从强到弱、最近更新在前，最多 最多 个。
 */
export function 景关联候选(表 = {}, 直接名们 = [], { 最多 = 4, 共景 = null, 排除们 = null } = {}) {
  // 2026-12-21（GPT 分支后复核 #3）：证据只由「本次计算的来源」（直接名们）给出；
  //   排除名单另外传（本轮全部直接对象），免得 A1→B 的证据被拿给 A2 用。
  const 直接列 = [...new Set((Array.isArray(直接名们) ? 直接名们 : []).filter(Boolean))]
  const 排除集 = new Set([...直接列, ...(Array.isArray(排除们) ? 排除们 : []).filter(Boolean)])
  const 乙们 = []
  for (const [名, 原] of Object.entries(表 || {})) {
    if (排除集.has(名)) continue
    const 条 = 规范化景物(原)
    if (!条.编号) continue
    乙们.push({ 名, 条, 词: 景词们(名, 条) })
  }
  const 得 = new Map()
  for (const 甲 of 直接列) {
    const 甲条 = 规范化景物((表 || {})[甲] || {})
    const 甲词 = 景词们(甲, 甲条)
    for (const 乙 of 乙们) {
      const 共词 = 共词们(甲词, 乙.词)
      const 共签 = Array.isArray(甲条.标签) && Array.isArray(乙.条.标签) && 甲条.标签.some((x) => 乙.条.标签.includes(x))
      let 档 = ''
      if (共词.length) 档 = (甲条.类 === 乙.条.类) ? '同类' : '仅同名'
      else if (甲条.类 === 乙.条.类 && 共签) 档 = '同类'
      let 共忆 = false
      try {
        if (typeof 共景 === 'function' && 甲条.编号 && 乙.条.编号) 共忆 = Boolean(共景(甲条.编号, 乙.条.编号))
      } catch { 共忆 = false }
      if (共忆) 档 = '共同经历'
      if (!档) continue
      const 旧 = 得.get(乙.名)
      if (!旧 || 档强[档] > 档强[旧.档] || (档强[档] === 档强[旧.档] && 共词.join('').length > 旧.共词.join('').length)) {
        得.set(乙.名, {
          名: 乙.名, 编号: 乙.条.编号, 显示: 乙.条.显示 || 乙.名, 类: 乙.条.类,
          标签: 乙.条.标签 || [], 别名: 乙.条.别名 || [], 档, 共词,
          更新: Date.parse(乙.条.更新 || '') || 0,
        })
      }
    }
  }
  return [...得.values()]
    .sort((a, b) => (档强[b.档] - 档强[a.档]) || (b.更新 - a.更新))
    .slice(0, Math.max(1, Number(最多) || 4))
    .map(({ 更新, ...x }) => x)
}

/**
 * 人际 A（本轮说话人）的关联候选 B：本轮话里提到的人（档=同类）或名字有共同叫法的人（档=仅同名）。
 * 排除目标自己。
 */
export function 人关联候选(表 = {}, 目标名 = '', 话 = '', { 最多 = 4 } = {}) {
  const 甲 = String(目标名 || '').trim()
  if (!甲) return []
  const 甲条 = (表 || {})[甲] || {}
  const 甲词 = 人词们(甲, 甲条)
  const 文话 = String(话 || '')
  const 得 = []
  for (const [名, 条] of Object.entries(表 || {})) {
    if (名 === 甲) continue
    if (!条 || typeof 条 !== 'object') continue
    const 词 = 人词们(名, 条)
    const 共词 = 共词们(甲词, 词)
    const 提到 = 词.some((w) => w.length >= 2 && 文话.includes(w))
    let 档 = ''
    if (提到) 档 = '同类'
    else if (共词.length) 档 = '仅同名'
    if (!档) continue
    得.push({
      名, 编号: String((条 && (条.编号 || 条.内部编号)) || ''), 显示: String((条 && (条.显示 || 条.昵称)) || 名),
      档, 共词, 最近: Number(条 && 条.最近) || 0,
    })
  }
  return 得
    .sort((a, b) => (档强[b.档] - 档强[a.档]) || (b.最近 - a.最近))
    .slice(0, Math.max(1, Number(最多) || 4))
    .map(({ 最近, ...x }) => x)
}

/** 解析关联判定模型的 JSON：{ 对象: 候选序号(1 起) | null, 档, 偏移, 由 }。失败返回 null。 */
export function 解析关联回(text) {
  const s = String(text || '')
  const a = s.indexOf('{')
  const b = s.lastIndexOf('}')
  if (a < 0 || b <= a) return null
  let o = null
  try { o = JSON.parse(s.slice(a, b + 1)) } catch { return null }
  if (!o || typeof o !== 'object' || Array.isArray(o)) return null
  // 2026-12-21（GPT 分支后复核 #6）：显式 null 直接放弃（不再回退到旧键），布尔 / 数组 / 对象一律不算；
  //   序号与偏移只认合法数字和约定的数字字符串。
  const 有主 = Object.prototype.hasOwnProperty.call(o, '对象')
  const 原 = 有主 ? o.对象 : (Object.prototype.hasOwnProperty.call(o, '候选') ? o.候选 : o.对象序号)
  const 取数 = (v) => {
    if (typeof v === 'number') return Number.isFinite(v) ? v : NaN
    if (typeof v === 'string' && v.trim() !== '') { const n = Number(v); return Number.isFinite(n) ? n : NaN }
    return NaN
  }
  if (原 === null || 原 === undefined || 原 === '') return null
  const 序号 = 取数(原)
  if (!Number.isInteger(序号) || 序号 < 1 || 序号 > 10) return null
  const 档 = 是档(String(o.档 || '')) ? String(o.档) : '仅同名'
  const 源 = (o.偏移 && typeof o.偏移 === 'object' && !Array.isArray(o.偏移)) ? o.偏移 : o
  const 偏 = {}
  for (const [k, 名们] of [['好恶', ['好恶']], ['吸引', ['吸引']], ['怕', ['怕', '惧怕']], ['熟', ['熟', '熟悉']], ['亲', ['亲']], ['敌', ['敌', '敌视']], ['信', ['信', '信任']]]) {
    const v0 = 名们.map((x) => 源[x]).find((x) => x !== undefined && x !== null && x !== '')
    const v = 取数(v0)
    if (Number.isFinite(v) && v !== 0) 偏[k] = v
  }
  if (!Object.keys(偏).length) return null
  return { 对象: 序号, 档, 偏移: 偏, 由: 文(o.由 || o.原因 || o.reason, 40) }
}

/**
 * 把「模型选的候选 + 偏移」夹成一条合法的关联短期记录（来源=关联，影响类=关联）。
 * 景物：好恶 / 吸引 / 怕 可用，熟 恒为 0；人际：只改亲近（不写信任 / 敌视）。
 * 候选序号超出候选列表、没有有效偏移、档不能夹出非零 → 返回 null。
 * 来源对象编号 是 A（本轮被直接评价的那个对象）的永久编号 / 内部编号 —— 记录写在 B 的条目里，指向来源 A。
 */
export function 建关联条({ 候选们 = [], 解 = null, 直接偏移 = {}, 事件ID = '', 发生于, 对象 = '景物', 来源编号 = '', 来源事件 = [], 本轮 = '' } = {}) {
  if (!解 || !Array.isArray(候选们)) return null
  const 候 = 候选们[Number(解.对象) - 1]
  if (!候) return null
  const 类 = 对象 === '景物' ? '景物' : '人际'
  const 档 = 强档(是档(候.档) ? 候.档 : '仅同名', 是档(解.档) ? 解.档 : '仅同名')
  let 净 = {}
  const 源 = (解.偏移 && typeof 解.偏移 === 'object') ? 解.偏移 : {}
  if (类 === '景物') {
    for (const k of ['好恶', '吸引', '怕']) {
      const v = Number(源[k])
      if (Number.isFinite(v) && v !== 0) 净[k] = v
    }
  } else {
    const v = Number(源.亲)
    if (Number.isFinite(v) && v !== 0) 净 = { 亲: v }
  }
  if (!Object.keys(净).length) return null
  let 条 = null
  try {
    条 = 生成关联条({
      事件ID: 文(事件ID, 64), 来源对象编号: 文(来源编号, 64), 发生于,
      偏移: 净, 来源偏移: 直接偏移, 档, 对象: 类,
      原因类: 文(解.由 || (候.档 === '仅同名' ? '同名' : 候.档), 20),
      来源事件: Array.isArray(来源事件) ? 来源事件 : [],
      本轮: 文(本轮, 64),
    })
  } catch { 条 = null }
  if (!条) return null
  return { 条, 候选: 候, 档 }
}
