// lib/换卡.js —— 换卡时会话层记忆的封存 / 继承（2026-12-19）
//   规则见开发侧方案文档（不进包）：
//   · 会话层记忆按「条目的 人设卡 归属」认人：换了卡以后旧卡的条自然看不见（封存），换回去又回来。
//   · 没有 人设卡 的老条在换卡那一刻盖上旧卡（或无卡归属 已归属:true），不漏给新卡。
//   · 继承：只复制本会话会话层存活且旧卡看得见的条；新 id、独立副本、保留 继承自 血统；
//     命中次数 / 最近想起清零；链只在副本（+ 被去重映射到目标已有条）里重建；
//     取代关系只在继承范围内保留（被取代的新条不在范围就整条不继承）；情感指纹保留但标「继承自…当时」只作展示；
//     原话只复制快照、不带旧会话坐标。
//   · 换卡记录落 换卡记录.json（锁 + 原子写，坏文件不覆盖），供 DSH 截断与外部钩子提示用。
import { readFileSync, existsSync, copyFileSync, writeFileSync, unlinkSync, renameSync, mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { writeFileAtomicSync } from './atomic-file.mjs'
import { 带文件锁 } from './文件锁.mjs'
import { 拼人设文本 } from './人设卡.js'

export const 换卡记录上限 = 200

export function 默认配置目录() {
  return process.env.DSH_HOME || join(homedir(), '.dsh')
}

export const 换卡记录文件 = (配置目录 = 默认配置目录()) => join(配置目录, 'emotion-memory', '换卡记录.json')

export const 记忆库目录 = (配置目录 = 默认配置目录()) => join(配置目录, 'fish-memory')

/** 跟 记忆后端.js 同一套文件名转义（按字转义，不把不同的字折成同一个）。 */
export const 文件名安全 = (名) => String(名 == null ? '' : 名).replace(/[^a-zA-Z0-9_~-]/g, (ch) => '~' + ch.codePointAt(0).toString(16).toUpperCase().padStart(4, '0'))

/** 会话键（去掉 session- 前缀）。 */
export function 规范键(会话) {
  return String(会话 == null ? '' : 会话).trim().replace(/^session-/, '')
}

/** 记忆归类模式：读 fish-memory-config.json（读不了就按 session）。 */
export function 读记忆模式(配置目录 = 默认配置目录()) {
  try {
    const c = JSON.parse(readFileSync(join(配置目录, 'fish-memory-config.json'), 'utf8').replace(/^\uFEFF/, ''))
    return String((c && c.模式) || 'session') === 'workspace' ? 'workspace' : 'session'
  } catch { return 'session' }
}

/** 按会话模式的会话库文件；工作区模式没有「本会话独占」的会话文件，返回 ''。 */
export function 本会话库文件(会话, 配置目录 = 默认配置目录()) {
  if (读记忆模式(配置目录) === 'workspace') return ''
  const k = 规范键(会话)
  if (!k) return ''
  return join(记忆库目录(配置目录), 文件名安全('session-' + k) + '.json')
}

// ---- 会话层可见性（纯函数）----

/**
 * 一条会话层记忆当前这张卡看不看得见。
 *   · 有卡：只认 人设卡 === 当前卡；没有人设卡、也没被明确归过（已归属）的老条仍按当前绑定兜底（0.10 兼容）。
 *   · 无卡：只认没有 人设卡 的条（含 已归属 的无卡条）。
 */
export function 会话层可见(m, 当前卡) {
  if (!m || typeof m !== 'object') return false
  const 卡 = String(当前卡 == null ? '' : 当前卡).trim()
  const 条卡 = m.人设卡 == null ? '' : String(m.人设卡)
  if (卡) {
    if (条卡 === 卡) return true
    if (条卡 === '' && !m.已归属) return true
    return false
  }
  return 条卡 === ''
}

const 已删id集 = (deleted) => new Set((Array.isArray(deleted) ? deleted : []).map((d) => String((d && d.id) ?? '')))
const 活条 = (m, 删ids) => Boolean(m && typeof m === 'object') && !删ids.has(String(m.id ?? '')) && !m.deletedAt

/**
 * 封存：把旧卡当前看得见、但还没有 人设卡 的老条盖成旧卡（旧卡为空则盖成「明确的空归属」）。
 * 已盖过卡的条不动。更新 editedAt，免得并发旧快照（更新时间更早）把它盖回去。
 * @returns {{ 记忆们: any[], 盖章: number, 计入: number }}
 */
export function 封存本会话(记忆们, 旧卡, 已删们 = [], 现在 = new Date().toISOString()) {
  const 旧 = String(旧卡 == null ? '' : 旧卡).trim()
  const 删ids = 已删id集(已删们)
  const 源 = Array.isArray(记忆们) ? 记忆们 : []
  let 盖章 = 0
  let 计入 = 0
  const 出 = 源.map((m) => {
    if (!m || typeof m !== 'object') return m
    if (!会话层可见(m, 旧) || !活条(m, 删ids)) return m
    计入 += 1
    const 条卡 = m.人设卡 == null ? '' : String(m.人设卡)
    if (条卡 !== '' || m.已归属) return m
    盖章 += 1
    return { ...m, 人设卡: 旧, ...(旧 ? {} : { 已归属: true }), editedAt: 现在 }
  })
  return { 记忆们: 出, 盖章, 计入 }
}

const 指纹标 = (源卡名, 源卡id) => String(源卡名 || 源卡id || '旧卡') + '当时'

/** 继承副本里的一条：字段按方案 v0.1 第 1.2 节处理。 */
function 造一条副本(m, { 源卡id, 源卡名, 目标卡id, 会话, 根id, 新id, 现在 }) {
  const 副 = JSON.parse(JSON.stringify(m || {}))
  delete 副.已归属
  delete 副.同卡来源
  // 2026-12-19（GPT 换卡复核 #3）：covers 是旧会话的多轮日志坐标；继承只带 ref 里的原话快照
  delete 副.covers
  副.id = 新id
  副.人设卡 = 目标卡id
  副.createdAt = 现在
  副.继承自 = {
    卡: String(源卡id || ''),
    卡名: String(源卡名 || ''),
    会话: String(会话 || ''),
    原id: String(m.id || ''),
    根id: String(根id || m.id || ''),
    于: 现在,
  }
  副.hits = 0
  副.lastHit = null
  副.reinforcedAt = null
  副.lastReinforcedDay = null
  副.related = []
  副.relatedAt = null
  delete 副.vec
  delete 副.vec法
  if (副.affect && typeof 副.affect === 'object') {
    副.affect = { ...副.affect, 继承自: 指纹标(源卡名, 源卡id) }
  }
  if (m.ref && typeof m.ref === 'object') {
    副.ref = {
      ...(m.ref.原话 ? { 原话: String(m.ref.原话) } : {}),
      ...(m.ref.at ? { at: String(m.ref.at) } : {}),
      继承快照: true,
    }
  } else {
    delete 副.ref
  }
  副.链 = []
  副.editedAt = 现在
  return 副
}

/**
 * 造继承副本（纯函数）。
 * @param {object} 参
 * @param {any[]} 参.源记忆们      旧卡在这间会话看得见的会话层条（调用方已按可见性筛好；这里再筛掉已删 / 没 id 的）
 * @param {string} 参.源卡id
 * @param {string} 参.源卡名
 * @param {string} 参.目标卡id
 * @param {any[]} 参.目标已有们    目标卡在这间会话当前看得见的会话层条（去重用）
 * @param {string} 参.会话
 * @param {string} 参.现在
 * @returns {{ 副本们: any[], 跳过: {id:string,因为:string}[], 映射: Map<string,string> }}
 */
export function 造继承副本({
  源记忆们 = [], 源卡id = '', 源卡名 = '', 目标卡id = '', 目标已有们 = [], 会话 = '', 现在 = new Date().toISOString(),
} = {}) {
  const 源卡 = String(源卡id || '')
  const 目标卡 = String(目标卡id || '')
  const 源们 = (Array.isArray(源记忆们) ? 源记忆们 : []).filter((m) => m && typeof m === 'object' && m.id != null && !m.deletedAt)
  const 源id = new Set(源们.map((m) => String(m.id)))

  // 目标已有：血统根 → id；正文 + at → id
  const 已有血统 = new Map()
  const 已有文时 = new Map()
  for (const e of (Array.isArray(目标已有们) ? 目标已有们 : [])) {
    if (!e || typeof e !== 'object' || e.id == null || e.deletedAt) continue
    const eid = String(e.id)
    const 根 = String((e.继承自 && (e.继承自.根id || e.继承自.原id)) || eid)
    已有血统.set(根, eid)
    if (!已有血统.has(eid)) 已有血统.set(eid, eid)
    if (e.text) 已有文时.set(String(e.text) + '\u0000' + String(e.at || ''), eid)
  }

  // 第一遍：定每条的处置（复制 / 去重跳过 / 丢掉）
  const 处置 = new Map() // id -> { kind: 'copy' | 'skip' | 'drop', 去重到?, 因为? }
  for (const m of 源们) {
    const id = String(m.id)
    if (处置.has(id)) continue
    const 根 = String((m.继承自 && (m.继承自.根id || m.继承自.原id)) || id)
    if (已有血统.has(根)) { 处置.set(id, { kind: 'skip', 去重到: 已有血统.get(根), 因为: '血统相同' }); continue }
    const 文时 = m.text ? String(m.text) + '\u0000' + String(m.at || '') : ''
    if (文时 && 已有文时.has(文时)) { 处置.set(id, { kind: 'skip', 去重到: 已有文时.get(文时), 因为: '正文和发生时间相同' }); continue }
    处置.set(id, { kind: 'copy' })
  }

  // 「已被取代」新条不在继承范围（会丢）的，旧条也不继承 —— 不让过时事实在目标卡里复活
  let 又变 = true
  while (又变) {
    又变 = false
    for (const m of 源们) {
      const id = String(m.id)
      const d = 处置.get(id)
      if (!d || d.kind !== 'copy' || !m['已被取代']) continue
      const 谁 = String(m['已被取代'].被谁 || '')
      const 谁处 = 处置.get(谁)
      if (!源id.has(谁) || !谁处 || 谁处.kind === 'drop') {
        处置.set(id, { kind: 'drop', 因为: '取代它的那条不在继承范围' })
        又变 = true
      }
    }
  }

  const 映射 = new Map()
  const 跳过 = []
  for (const m of 源们) {
    const id = String(m.id)
    const d = 处置.get(id)
    if (d.kind === 'skip') {
      映射.set(id, d.去重到)
      跳过.push({ id, 因为: d.因为 })
    } else if (d.kind === 'drop') {
      // 丢了就不映射（指向它的链跟着丢）
      if (m['已被取代']) 映射.delete(id)
    } else {
      映射.set(id, 'em' + randomUUID().slice(0, 10))
    }
  }

  const 副本们 = []
  for (const m of 源们) {
    const id = String(m.id)
    const d = 处置.get(id)
    if (d.kind !== 'copy') continue
    const 根 = String((m.继承自 && (m.继承自.根id || m.继承自.原id)) || id)
    const 副 = 造一条副本(m, { 源卡id: 源卡, 源卡名, 目标卡id: 目标卡, 会话, 根id: 根, 新id: 映射.get(id), 现在 })
    // 链：只留映射得到的（副本自己 / 去重后目标已有的那条）
    if (Array.isArray(m.链) && m.链.length) {
      const 见 = new Set()
      const 新链 = []
      for (const x of m.链) {
        const 旧 = String((x && x.id) || '')
        if (!旧 || !映射.has(旧)) continue
        const 新 = String(映射.get(旧))
        if (!新 || 新 === 副.id || 见.has(新)) continue
        见.add(新)
        新链.push({ ...x, id: 新 })
      }
      if (新链.length) 副.链 = 新链
      else delete 副.链
    } else delete 副.链
    // 取代：被谁一定在映射里（上面已保证）
    if (m['已被取代']) {
      const 谁 = String(m['已被取代'].被谁 || '')
      if (映射.has(谁)) 副['已被取代'] = { ...m['已被取代'], 被谁: String(映射.get(谁)) }
      else delete 副['已被取代']
    } else delete 副['已被取代']
    副本们.push(副)
  }
  return { 副本们, 跳过, 映射 }
}

// ---- 换卡记录 ----

export function 空换卡记录() {
  return { version: 1, records: [] }
}

function 干净化记录(原) {
  const 出 = 空换卡记录()
  if (!原 || typeof 原 !== 'object' || Array.isArray(原)) return 出
  const 表 = Array.isArray(原.records) ? 原.records : []
  for (const r of 表) {
    if (!r || typeof r !== 'object' || Array.isArray(r)) continue
    const 条 = {
      id: String(r.id || ('switch-' + randomUUID().slice(0, 12))),
      会话: 规范键(r.会话),
      宿主: String(r.宿主 || 'dsh'),
      从: String(r.从 || ''),
      到: String(r.到 || ''),
      模式: r.模式 === '继承' ? '继承' : '封存',
      于: String(r.于 || ''),
      版本: Number.isInteger(r.版本) ? r.版本 : 0,
      封存条数: Number(r.封存条数) || 0,
      继承条数: Number(r.继承条数) || 0,
      继承跳过: Array.isArray(r.继承跳过) ? r.继承跳过.filter((x) => x && x.id).map((x) => ({ id: String(x.id), 因为: String(x.因为 || '') })) : [],
      截断: (() => {
        const t = (r.截断 && typeof r.截断 === 'object') ? r.截断 : {}
        const 状态 = ['待', '已完成', '无需', '失败'].includes(t.状态) ? t.状态 : '无需'
        return {
          状态,
          ...(t.于 ? { 于: String(t.于) } : {}),
          ...(t.错 ? { 错: String(t.错) } : {}),
          ...(Number.isInteger(t.标记seq) ? { 标记seq: t.标记seq } : {}),
        }
      })(),
    }
    出.records.push(条)
  }
  有界记录(出)
  return 出
}

function 有界记录(记录) {
  const 表 = 记录.records
  if (表.length <= 换卡记录上限) return
  let 超 = 表.length - 换卡记录上限
  for (let i = 0; i < 表.length && 超 > 0;) {
    // 先丢最旧的「截断不是待」的；待截断的尽量留着
    if (表[i].截断 && 表[i].截断.状态 !== '待') { 表.splice(i, 1); 超 -= 1 } else i += 1
  }
  while (表.length > 换卡记录上限) 表.shift()
}

/** 读换卡记录：没有文件 = 空；坏了 / 读不了 = ok:false（换卡据此拒绝，不当空账覆盖）。 */
export function 读换卡记录(文件 = 换卡记录文件()) {
  if (!existsSync(文件)) return { ok: true, 记录: 空换卡记录(), 缺: true }
  try {
    const 原 = JSON.parse(readFileSync(文件, 'utf8').replace(/^\uFEFF/, ''))
    if (!原 || typeof 原 !== 'object' || Array.isArray(原)) return { ok: false, 错: '换卡记录格式不对' }
    if ('records' in 原 && !Array.isArray(原.records)) return { ok: false, 错: '换卡记录 records 格式不对' }
    return { ok: true, 记录: 干净化记录(原) }
  } catch (e) { return { ok: false, 错: '换卡记录读不了：' + ((e && e.message) || e) } }
}

/** 读-改-写换卡记录（跨进程锁 + 原子写）。回调返回 { 写: true, ... } 才写盘。 */
export function 改换卡记录(文件, 改, 选项 = {}) {
  try {
    return 带文件锁(文件, () => {
      const r = 读换卡记录(文件)
      if (!r.ok) return r
      const 账 = r.记录
      const 果 = 改(账)
      if (!果 || !果.写) return 果 || { ok: false, 错: '没有改动' }
      有界记录(账)
      writeFileAtomicSync(文件, JSON.stringify(账, null, 2))
      return { ...果, ok: true, 记录: 账 }
    }, { 名字: '换卡记录', ...(选项 && typeof 选项 === 'object' ? 选项 : {}) })
  } catch (e) { return { ok: false, 错: '换卡记录写不了：' + ((e && e.message) || e) } }
}

/** 记一条换卡记录。 */
export function 记换卡记录(文件, 条) {
  return 改换卡记录(文件, (账) => {
    const 新 = {
      id: (条 && 条.id) || ('switch-' + randomUUID().slice(0, 12)),
      会话: 规范键(条 && 条.会话),
      宿主: String((条 && 条.宿主) || 'dsh'),
      从: String((条 && 条.从) || ''),
      到: String((条 && 条.到) || ''),
      模式: 条 && 条.模式 === '继承' ? '继承' : '封存',
      于: String((条 && 条.于) || new Date().toISOString()),
      版本: Number.isInteger(条 && 条.版本) ? 条.版本 : 0,
      封存条数: Number(条 && 条.封存条数) || 0,
      继承条数: Number(条 && 条.继承条数) || 0,
      继承跳过: Array.isArray(条 && 条.继承跳过) ? 条.继承跳过 : [],
      截断: (条 && 条.截断 && typeof 条.截断 === 'object') ? 条.截断 : { 状态: '无需' },
    }
    // 同一间会话又换了一次：旧记录里还没做的「待截断」作废（以最新一次换卡为准）
    for (const 旧 of 账.records) {
      if (旧.会话 === 新.会话 && 旧.宿主 === 新.宿主 && 旧.截断 && 旧.截断.状态 === '待') {
        旧.截断 = { 状态: '无需', 于: 新.于, 错: '被之后的换卡覆盖，没做' }
      }
    }
    账.records.push(新)
    return { 写: true, 条: 新 }
  })
}

/** 某间会话最近一次换卡记录（没有就 null；只按记录里的 会话 + 宿主 找）。 */
export function 最新换卡记录(文件 = 换卡记录文件(), 会话 = '', 宿主 = '') {
  const r = 读换卡记录(文件)
  if (!r.ok) return { ok: false, 记录: null, 错: r.错 }
  const k = 规范键(会话)
  const h = String(宿主 || '')
  const 同会 = r.记录.records.filter((x) => x.会话 === k)
  const 对该宿主 = h ? 同会.filter((x) => x.宿主 === h) : 同会
  // 2026-12-19（GPT 二轮复核）：旧版本把外部会话的接回记录误写成 dsh；没有对应宿主记录时退到同键最新一条
  const 们 = 对该宿主.length ? 对该宿主 : 同会
  return { ok: true, 记录: 们.length ? 们[们.length - 1] : null }
}

/** 这间会话有没有待做的上下文截断：只看最近一条换卡记录，截断状态是 待 / 失败 才算（失败下一轮重试）。 */
export function 待截断记录(会话, 宿主 = 'dsh', 文件 = 换卡记录文件()) {
  const r = 最新换卡记录(文件, 会话, 宿主)
  if (!r.ok) return { ok: false, 记录: null, 错: r.错 }
  const t = r.记录 && r.记录.截断
  return { ok: true, 记录: (t && (t.状态 === '待' || t.状态 === '失败')) ? r.记录 : null }
}

/** 删掉一条记录（换卡失败回滚用）。 */
export function 删换卡记录(文件, id) {
  return 改换卡记录(文件, (账) => {
    const 前 = 账.records.length
    账.records = 账.records.filter((x) => x.id !== String(id))
    return 账.records.length !== 前 ? { 写: true } : { ok: true, 写: false }
  })
}

/**
 * 改某间会话最近一条换卡记录的截断状态（DSH 截断成功后调用，或失败时记错）。
 * @returns {{ok:boolean, 条?:object, 错?:string}}
 */
export function 改截断状态(文件 = 换卡记录文件(), { 会话 = '', 宿主 = '', 状态 = '', 于 = '', 错 = '', 标记seq = null, 记录id = '' } = {}) {
  return 改换卡记录(文件, (账) => {
    const k = 规范键(会话)
    let 目标 = null
    if (记录id) 目标 = 账.records.find((x) => x.id === String(记录id)) || null
    else {
      const 们 = 账.records.filter((x) => x.会话 === k && (!宿主 || x.宿主 === String(宿主)))
      if (们.length) 目标 = 们[们.length - 1]
    }
    if (!目标) return { ok: false, 错: '没找到这间会话的换卡记录' }
    if (!['待', '已完成', '无需', '失败'].includes(状态)) return { ok: false, 错: '截断状态不对' }
    目标.截断 = {
      状态,
      ...(于 ? { 于: String(于) } : {}),
      ...(错 ? { 错: String(错) } : {}),
      ...(Number.isInteger(标记seq) ? { 标记seq: Number(标记seq) } : {}),
    }
    return { 写: true, 条: 目标 }
  })
}

/**
 * 外部宿主（Codex / Claude Code）的上下文归属提示（2026-12-19）：
 *   外部宿主改不了自己的对话上下文，每轮由 UserPromptSubmit 钩子把这段贴给 AI，让它知道换卡之前那些话不属于当前人设卡。
 *   没有换卡记录、记录读不了、会话为空都返回 ''（不打断钩子）。
 */
export function 换卡提示(会话, 宿主 = 'codex', 配置目录 = 默认配置目录()) {
  try {
    const h = String(宿主 || 'codex')
    let 键 = String(会话 == null ? '' : 会话).trim()
    if (!键) return ''
    if (h === 'dsh') 键 = 规范键(键)
    else if (!键.startsWith(h + ':')) 键 = h + ':' + 键.replace(/^session-/, '')
    const r = 最新换卡记录(换卡记录文件(配置目录), 键, h)
    if (!r.ok || !r.记录) return ''
    const 记 = r.记录
    let 卡们 = []
    try {
      const j = JSON.parse(readFileSync(join(配置目录, 'emotion-memory', '人设卡.json'), 'utf8').replace(/^\uFEFF/, ''))
      卡们 = Array.isArray(j && j.卡) ? j.卡 : []
    } catch { /* 名字取不到就用 id */ }
    const 名 = (id) => {
      if (!id) return '无卡'
      const c = 卡们.find((x) => x && String(x.id) === String(id))
      return c ? String(c.名 || id) : String(id)
    }
    let 时 = ''
    try {
      const t = Date.parse(记.于 || '')
      if (t) 时 = new Date(t).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })
    } catch { 时 = '' }
    return '【换卡提示】本会话' + (时 ? '在 ' + 时 + ' ' : '') + '从「' + 名(记.从) + '」换到了「' + 名(记.到) +
      '」。在那之前的对话属于旧人设卡，不属于当前人设卡；只作背景参考，不要当作当前人设卡的经历、承诺或口吻。'
  } catch { return '' }
}

// ---- 换卡忙检查（2026-12-19 GPT 二轮复核 #1）：这间会话还在回复 / 工具运行 / 判定收尾时先不换卡 ----
const 换卡忙检查们 = new Set()

export function 注册换卡忙检查(fn) {
  if (typeof fn === 'function') 换卡忙检查们.add(fn)
  return () => 换卡忙检查们.delete(fn)
}

export function 跑换卡忙检查(参) {
  for (const fn of [...换卡忙检查们]) {
    try {
      const r = fn(参)
      if (r && r.ok === false) return { ok: false, busy: true, error: r.error || r.错 || '当前会话还有一轮在收尾，请稍后再换卡' }
    } catch (e) {
      return { ok: false, busy: true, error: '换卡忙检查失败（保守起见先不换）：' + ((e && e.message) || e) }
    }
  }
  return { ok: true }
}

// ---- 换卡前收尾钩子（2026-12-19；由 index.js 注册：把旧卡还没落盘的事件/待补记收尾）----
const 换卡前钩子们 = new Set()

export function 注册换卡前钩子(fn) {
  if (typeof fn === 'function') 换卡前钩子们.add(fn)
  return () => 换卡前钩子们.delete(fn)
}

/** 换卡提交前（还没动绑定、也没动记忆库）同步跑一遍；任一钩子返回 ok:false 就取消这次换卡。 */
export function 跑换卡前钩子(参) {
  for (const fn of [...换卡前钩子们]) {
    try {
      const r = fn(参)
      if (r && r.ok === false) return { ok: false, error: r.error || r.错 || '换卡前收尾没成，这次没换卡' }
    } catch (e) {
      return { ok: false, error: '换卡前收尾失败：' + ((e && e.message) || e) }
    }
  }
  return { ok: true }
}

// ---- 外部宿主三档换卡提示（2026-12-19，GPT 换卡复核）----
//   换卡后第一轮：完整新人设 + 换卡说明 + 继承方式；第二、三轮：简短身份和归属提醒；之后：一句身份标记。
//   外部宿主没有可靠的「上下文重建」信号：SessionStart 本来就会重新注入完整人设；状态文件读不了也按第一档（宁可重复完整人设）。
const 提示状态路径 = (键, 宿主, 配置目录 = 默认配置目录()) =>
  join(配置目录, 'emotion-memory', '换卡提示状态', 文件名安全(String(宿主 || 'codex') + '-' + 键) + '.json')

export function 取换卡提示档(会话, 宿主 = 'codex', { 轮次 = '', 配置目录 = 默认配置目录() } = {}) {
  try {
    const h = String(宿主 || 'codex')
    let 键 = String(会话 == null ? '' : 会话).trim()
    if (!键) return { 档: 0, 文本: '' }
    if (!键.startsWith(h + ':')) 键 = h + ':' + 键.replace(/^session-/, '')
    const r = 最新换卡记录(换卡记录文件(配置目录), 键, h)
    if (!r.ok || !r.记录) return { 档: 0, 文本: '' }
    const 记 = r.记录
    let 卡们 = []
    try {
      const j = JSON.parse(readFileSync(join(配置目录, 'emotion-memory', '人设卡.json'), 'utf8').replace(/^\uFEFF/, ''))
      卡们 = Array.isArray(j && j.卡) ? j.卡 : []
    } catch { /* 名字取不到就用 id */ }
    const 找卡 = (id) => 卡们.find((x) => x && String(x.id) === String(id) && !x.删除于) || null
    const 旧卡 = 记.从 ? 找卡(记.从) : null
    const 新卡 = 记.到 ? 找卡(记.到) : null
    const 旧名 = 记.从 ? (旧卡 ? 旧卡.名 : String(记.从)) : '无卡'
    const 新名 = 记.到 ? (新卡 ? 新卡.名 : String(记.到)) : '无卡'
    const st文件 = 提示状态路径(键, h, 配置目录)
    let st = null
    try { st = JSON.parse(readFileSync(st文件, 'utf8').replace(/^\uFEFF/, '')) } catch { st = null }
    const 轮 = String(轮次 == null ? '' : 轮次)
    let 档 = 1
    if (st && st.记录id === 记.id) {
      if (轮 && st.最后轮次 === 轮) 档 = Math.max(1, Math.min(4, Number(st.最后档) || 1))
      else 档 = Math.max(1, Math.min(4, Number(st.档) || 1))
    }
    let 时 = ''
    try {
      const t = Date.parse(记.于 || '')
      if (t) 时 = new Date(t).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })
    } catch { 时 = '' }
    let 文本 = ''
    if (档 === 1) {
      const 路 = 记.从 === 记.到 ? '' : (时 ? '在 ' + 时 + ' ' : '') + '从「' + 旧名 + '」换到了「' + 新名 + '」'
      文本 = '【换卡提示】本会话' + (路 || '换过人设卡') + '。在那之前的对话属于旧人设卡，不属于当前人设卡；只作背景参考，不要当作当前人设卡的经历、承诺或口吻。'
      if (记.模式 === '继承') {
        文本 += '\n本次是继承会话记忆：旧卡会话层的存活记忆以独立副本继承过来（带「继承自' + 旧名 + '当时」标记，情感指纹只作展示）；区域 / 全局 / 心情 / 关系 / 日记 / 人设卡都不继承。'
      } else if (记.到) {
        文本 += '\n本次是封存原有记忆：旧卡的会话层记忆留在旧卡，当前人设卡看不见、联想不到。'
      }
      if (新卡) {
        const 人设 = 拼人设文本(新卡)
        if (人设) 文本 += '\n\n' + 人设
      } else {
        文本 += '\n当前没有绑定人设卡（无卡）：旧人设卡的设定失效，不要继续沿用旧人设。'
      }
    } else if (档 <= 3) {
      文本 = 新卡
        ? '【换卡提示】当前人设是「' + 新名 + '」。换卡前的对话不属于当前人设卡，不作为当前人设卡亲历；继承来的记忆以「继承自…当时」标记为准。'
        : '【换卡提示】当前没有绑定人设卡；旧人设卡设定失效，换卡前的对话不属于当前人设卡。'
    } else {
      文本 = 新卡 ? '当前人设：「' + 新名 + '」。换卡前的对话不属于当前人设卡。' : '当前没有绑定人设卡；旧人设卡设定失效。'
    }
    // 同一个轮次重复提交不重复消耗档位；没给轮次就按每次调用推进
    const 同轮 = Boolean(轮 && st && st.记录id === 记.id && st.最后轮次 === 轮)
    if (!同轮) {
      try {
        mkdirSync(join(配置目录, 'emotion-memory', '换卡提示状态'), { recursive: true })
        writeFileAtomicSync(st文件, JSON.stringify({
          记录id: 记.id, 档: Math.min(4, 档 + 1), 最后档: 档, 最后轮次: 轮, 于: new Date().toISOString(),
        }, null, 2))
      } catch { /* 状态写不了：下次仍按保守的档位 */ }
    }
    return { 档, 文本, 记录: 记 }
  } catch { return { 档: 0, 文本: '' } }
}

// ---- 执行换卡（给 人设绑定.js 在 人设卡 锁里调用）----

/**
 * 改会话层记忆文件（封存 / 继承）+ 写换卡记录。只动 本会话 的 session-*.json；不碰绑定表（调用方随后改）。
 * 失败时不留下改了一半的记忆文件：写前备份，失败恢复。
 * @returns {{ ok: boolean, 错?: string, 封存条数?: number, 继承条数?: number, 继承跳过?: any[], 记录id?: string, 改?: boolean }}
 */
export function 改会话记忆文件({
  会话 = '', 宿主 = 'dsh', 从 = '', 从名 = '', 到 = '', 到名 = '', 模式 = '封存', 版本 = 0,
  选项 = {}, 现在 = new Date().toISOString(), 配置目录 = 默认配置目录(),
} = {}) {
  const 键 = 规范键(会话)
  if (!键) return { ok: false, 错: '缺会话' }
  const 旧 = String(从 || '')
  const 新 = String(到 || '')
  const 模 = 模式 === '继承' ? '继承' : '封存'
  const 记录文件 = 选项.记录文件 || 换卡记录文件(配置目录)
  const 要记 = 选项.记记录 !== false

  if (读记忆模式(配置目录) === 'workspace') {
    if (模 === '继承') {
      return {
        ok: false, 错: '工作区模式下会话层和区域层在同一个共用库里分不开，不能继承会话记忆；请改用封存（或把记忆归类模式切回按会话）',
        码: '工作区不继承',
      }
    }
    // 工作区模式：按卡筛选本身就是封存，不用改记忆文件
    let 封存条数 = 0
    if (要记) {
      const 账 = 读换卡记录(记录文件)
      if (!账.ok) return { ok: false, 错: 账.错 }
      const 记 = 记换卡记录(记录文件, {
        会话: 键, 宿主, 从: 旧, 到: 新, 模式: 模, 于: 现在, 版本,
        封存条数: 0, 继承条数: 0, 继承跳过: [],
        截断: { 状态: 宿主 === 'dsh' ? '待' : '无需' },
      })
      if (!记.ok) return { ok: false, 错: 记.错 || '换卡记录没写成' }
      return { ok: true, 封存条数: 0, 继承条数: 0, 继承跳过: [], 记录id: 记.条.id, 改: false }
    }
    return { ok: true, 封存条数: 0, 继承条数: 0, 继承跳过: [], 改: false }
  }

  const 文件 = 选项.会话文件 || 本会话库文件(键, 配置目录)
  let 盘 = null
  let 原文 = ''
  const 原来有 = existsSync(文件)
  if (原来有) {
    try {
      原文 = readFileSync(文件, 'utf8')
      盘 = JSON.parse(原文.replace(/^\uFEFF/, ''))
    } catch (e) {
      return { ok: false, 错: '这间会话的记忆库读不了（' + ((e && e.message) || e) + '），换卡没有执行' }
    }
    if (!盘 || typeof 盘 !== 'object' || Array.isArray(盘) || !Array.isArray(盘.memories)) {
      return { ok: false, 错: '这间会话的记忆库格式不对，换卡没有执行' }
    }
  } else {
    盘 = { version: 2, policy: {}, memories: [], traces: [], deleted: [] }
  }
  if (!Array.isArray(盘.deleted)) 盘.deleted = []

  const 删ids = 已删id集(盘.deleted)
  const 旧可见条 = 盘.memories.filter((m) => m && typeof m === 'object' && 会话层可见(m, 旧) && 活条(m, 删ids))
  const 封 = 封存本会话(盘.memories, 旧, 盘.deleted, 现在)
  let 新记忆们 = 封.记忆们
  let 副本们 = []
  let 跳过 = []
  if (模 === '继承') {
    // 2026-12-19（GPT 换卡复核）：老条先归属给旧卡，再算目标已有条 —— 否则无卡老条会被同时当成甲和乙的可见条，
    //   被「血统相同」误判跳过复制，链接还指回甲原件
    const 目标已有们 = 封.记忆们.filter((m) => m && typeof m === 'object' && 会话层可见(m, 新) && 活条(m, 删ids))
    const 造 = 造继承副本({ 源记忆们: 旧可见条, 源卡id: 旧, 源卡名: 从名, 目标卡id: 新, 目标已有们, 会话: 键, 现在 })
    副本们 = 造.副本们
    跳过 = 造.跳过
    新记忆们 = [...新记忆们, ...副本们]
  }
  const 有改 = 封.盖章 > 0 || 副本们.length > 0

  // 写前先核对换卡记录（坏账就别动记忆）
  if (要记) {
    const 账 = 读换卡记录(记录文件)
    if (!账.ok) return { ok: false, 错: 账.错 }
  }
  let 备份 = ''
  if (有改) {
    try {
      if (原来有) {
        const 戳 = 现在.replace(/[:.]/g, '-').slice(0, 23)
        备份 = 文件 + '.bak-换卡-' + 戳
        copyFileSync(文件, 备份)
      }
      writeFileAtomicSync(文件, JSON.stringify({ ...盘, memories: 新记忆们 }, null, 2))
    } catch (e) {
      return { ok: false, 错: '会话记忆没写进去：' + ((e && e.message) || e), 未改: true }
    }
  }

  let 记录id = ''
  if (要记) {
    const 记 = 记换卡记录(记录文件, {
      会话: 键, 宿主, 从: 旧, 到: 新, 模式: 模, 于: 现在, 版本,
      封存条数: 模 === '继承' ? 旧可见条.length : 封.计入,
      继承条数: 副本们.length, 继承跳过: 跳过,
      截断: { 状态: 宿主 === 'dsh' ? '待' : '无需' },
    })
    if (!记.ok) {
      // 回滚记忆文件，别留下没有换卡记录的改了一半状态
      if (有改) {
        try {
          if (备份 && existsSync(备份)) { if (existsSync(文件)) unlinkSync(文件); renameSync(备份, 文件) }
          else if (原来有) writeFileSync(文件, 原文, 'utf8')
          else if (existsSync(文件)) unlinkSync(文件)
        } catch { /* 尽量回滚 */ }
      }
      return { ok: false, 错: 记.错 || '换卡记录没写成，已撤回记忆改动' }
    }
    记录id = 记.条.id
  }
  return {
    ok: true, 封存条数: 模 === '继承' ? 旧可见条.length : 封.计入,
    继承条数: 副本们.length, 继承跳过: 跳过, 记录id, 改: 有改,
    备份文件: 备份, 原来有, 记录文件,
  }
}

// ---- 每会话的换卡边界（2026-12-19，GPT 换卡复核 #3）----
//   「最新一次换卡之后，这个会话的上下文截断做了没有」另存一份（每会话一个文件），
//   换卡记录.json 只当历史；历史坏了 / 被上限挤掉都不影响判断待截断。
const 边界目录 = (配置目录 = 默认配置目录()) => join(配置目录, 'emotion-memory', '换卡边界')
const 边界路径 = (会话, 宿主 = 'dsh', 配置目录 = 默认配置目录()) => join(边界目录(配置目录), 文件名安全(String(宿主 || 'dsh') + '-' + 规范键(会话)) + '.json')
export const 换卡边界文件 = (会话, 宿主 = 'dsh', 配置目录 = 默认配置目录()) => 边界路径(会话, 宿主, 配置目录)

export function 读换卡边界(会话, 宿主 = 'dsh', 配置目录 = 默认配置目录()) {
  const k = 规范键(会话)
  if (!k) return { ok: true, 边界: null }
  const 文件 = 边界路径(k, 宿主, 配置目录)
  if (!existsSync(文件)) return { ok: true, 边界: null }
  try {
    const j = JSON.parse(readFileSync(文件, 'utf8').replace(/^\uFEFF/, ''))
    if (!j || typeof j !== 'object' || Array.isArray(j)) return { ok: false, 错: '换卡边界格式不对' }
    // 2026-12-19（GPT 二轮复核 #4）：缺必要字段 / 类型不对的边界不算数（不能当成「不用截断」直接放行）
    const 必需 = (typeof j.会话 === 'string' && j.会话 === k) &&
      (typeof j.宿主 === 'string' && j.宿主 === String(宿主 || 'dsh')) &&
      typeof j.待截断 === 'boolean' &&
      typeof j.卡id === 'string' &&
      Number.isInteger(j.版本) && j.版本 >= 0 &&
      typeof j.记录id === 'string' && j.记录id.length > 0 &&
      (j.旧卡id === undefined || typeof j.旧卡id === 'string') &&
      (j.错 === undefined || typeof j.错 === 'string')
    if (!必需) return { ok: false, 错: '换卡边界缺必要字段或格式不对' }
    return { ok: true, 边界: j }
  } catch (e) { return { ok: false, 错: '换卡边界读不了：' + ((e && e.message) || e) } }
}

export function 写换卡边界(会话, 边界, 宿主 = 'dsh', 配置目录 = 默认配置目录()) {
  try {
    const k = 规范键(会话)
    if (!k) return { ok: false, 错: '缺会话' }
    return 带文件锁(边界路径(k, 宿主, 配置目录), () => {
      mkdirSync(边界目录(配置目录), { recursive: true })
      writeFileAtomicSync(边界路径(k, 宿主, 配置目录), JSON.stringify({ ...边界, 会话: k, 宿主: String(宿主 || 'dsh') }, null, 2))
      return { ok: true }
    }, { 名字: '换卡边界' })
  } catch (e) { return { ok: false, 错: '换卡边界写不了：' + ((e && e.message) || e) } }
}

export function 删换卡边界(会话, 宿主 = 'dsh', 配置目录 = 默认配置目录()) {
  try {
    const 文件 = 边界路径(会话, 宿主, 配置目录)
    if (existsSync(文件)) unlinkSync(文件)
    return { ok: true }
  } catch (e) { return { ok: false, 错: (e && e.message) || String(e) } }
}

/** 换卡失败时把会话记忆文件恢复成备份 / 删掉这次新建的（给 人设绑定.js 在绑定写盘失败时调用）。 */
export function 撤回会话记忆({ 会话 = '', 备份文件 = '', 原来有 = true, 配置目录 = 默认配置目录(), 会话文件 = '' } = {}) {
  try {
    const 文件 = 会话文件 || 本会话库文件(会话, 配置目录)
    if (!文件) return { ok: false, 错: '找不到会话记忆文件' }
    if (备份文件 && existsSync(备份文件)) {
      if (existsSync(文件)) unlinkSync(文件)
      renameSync(备份文件, 文件)
      return { ok: true }
    }
    if (!原来有) {
      if (existsSync(文件)) unlinkSync(文件)
      return { ok: true }
    }
    return { ok: false, 错: '找不到备份' }
  } catch (e) { return { ok: false, 错: (e && e.message) || String(e) } }
}
