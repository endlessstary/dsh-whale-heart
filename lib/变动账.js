// lib/变动账.js —— 跨 harness 的卡级变动账（事件账）与每会话播报游标（2026-12-19）
//
// 做什么：同一张人设卡的会话（DSH / Codex / Claude Code）里，心情 / 睡眠 / 关系的状态由卡级数据共享。
//   这里只补「哪里发生了变化、什么时候、在哪个宿主哪个会话里发生的」——追加式事件账 + 每会话游标。
//   · 状态本体仍在 卡数据.js；事件只做提示，读侧以状态为准。
//   · 读写都在 人设卡数据/<卡id>/ 下：变动账.json（最多 300 条，环形裁）、变动游标.json（最多 200 个会话）。
//   · 文件锁 + 原子写；坏账 / 坏游标不覆盖、不挡状态；事件追加失败由调用方（index.js）记 diag，不重做状态。
//   · 绑定代次（卡id#本会话版本）：首次绑定 / 甲→乙→甲重绑，代次变了 —— 从当前最新序号重新起起点。
//
// 游标语义是「已提供」，不宣称模型已读：
//   读的时候固定上限 H（当前最新序号）；只扫游标之后到 H 的；先排除本会话自己的、不允许的类别、过期记录，
//   再合并（同一睡眠段ID的入睡与醒来合成一段经历）、取最近最多 3 条；确认后只推进到 H（取新旧较大值），
//   期间新来的 H+1 留在下一轮。被过滤的记录也算扫过（因为游标推到 H）。
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { createHash, randomBytes } from 'node:crypto'
import { homedir } from 'node:os'
import { join, dirname } from 'node:path'
import { writeFileAtomicSync } from './atomic-file.mjs'
import { 带文件锁 } from './文件锁.mjs'
import { 卡数据目录, 读卡心情睡眠 } from './卡数据.js'

export const 变动账上限 = 300
export const 游标上限 = 200
export const 播报最多 = 3
export const 播报字数上限 = 200
export const 播报过期毫秒 = 24 * 3600000

export const 变动账文件 = (卡id) => join(卡数据目录(卡id), '变动账.json')
export const 变动游标文件 = (卡id) => join(卡数据目录(卡id), '变动游标.json')

const 新账本ID = () => 'vg-' + randomBytes(8).toString('hex')
const 新事件ID = () => 'ev-' + randomBytes(6).toString('hex')

function 读json(文件) {
  let 文 = ''
  try { 文 = readFileSync(文件, 'utf8') } catch (e) {
    const 码 = String((e && e.code) || '')
    if (码 === 'ENOENT') return { 缺: true }
    return { 错: '读不了（' + (码 || (e && e.message) || '未知错误') + '）' }
  }
  try { return { 值: JSON.parse(文.replace(/^\uFEFF/, '')) } }
  catch (e) { return { 错: 'JSON 坏了（' + String((e && e.message) || e).slice(0, 60) + '）' } }
}
function 写json(文件, 值) {
  try {
    mkdirSync(dirname(文件), { recursive: true })
    writeFileAtomicSync(文件, JSON.stringify(值, null, 2))
    return { ok: true }
  } catch (e) { return { ok: false, 错: String((e && e.message) || e) } }
}

function 空账() { return { 版本: 1, 账本ID: 新账本ID(), 下个序号: 1, 条目: [] } }

function 查账结构(值) {
  if (!值 || typeof 值 !== 'object' || Array.isArray(值)) return { ok: false, 错: '变动账格式不对' }
  if (!Array.isArray(值.条目)) return { ok: false, 错: '变动账条目格式不对' }
  const 账本ID = typeof 值.账本ID === 'string' && 值.账本ID ? 值.账本ID : ''
  if (!账本ID) return { ok: false, 错: '变动账缺账本ID' }
  const 条目 = 值.条目.filter((x) => x && typeof x === 'object' && Number.isFinite(Number(x.序号)))
  const 最大 = 条目.reduce((a, x) => Math.max(a, Number(x.序号) || 0), 0)
  const 下个 = Math.max(Number(值.下个序号) || 0, 最大 + 1, 1)
  return { ok: true, 账: { 版本: 1, 账本ID, 下个序号: Math.floor(下个), 条目 } }
}

/** 读变动账：缺（还没记过事件）和读不了分开。 */
export function 读变动账(卡id) {
  if (!卡id) return { ok: true, 缺: true, 账: null }
  const r = 读json(变动账文件(卡id))
  if (r.缺) return { ok: true, 缺: true, 账: null }
  if (r.错) return { ok: false, 缺: false, 账: null, 错: '变动账' + r.错 }
  const 验 = 查账结构(r.值)
  if (!验.ok) return { ok: false, 缺: false, 账: null, 错: 验.错 }
  return { ok: true, 缺: false, 账: 验.账 }
}

const 摘要净 = (v) => {
  let s = String(v == null ? '' : v).replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/(?:[A-Za-z]:[\\/]|\\\\)[^\s，。；;、"'）)]+/g, '[路径]').trim()
  if (s.length > 120) s = s.slice(0, 120) + '…'
  return s
}
const 纯对象 = (v) => (v && typeof v === 'object' && !Array.isArray(v)) ? v : {}
const 深拷 = (v) => { try { return JSON.parse(JSON.stringify(v)) } catch { return v } }

/**
 * 追加一条事件（状态写入成功之后调用；失败只返回错，不重做状态）。
 * 事件：{ 类, 动作, 宿主, 会话, 会话显示?, 状态版本?, 摘要?, 细节?, 于? }；卡 / id / 序号由这里补。
 */
export function 记事件(卡id, 事件) {
  if (!卡id) return { ok: false, 错: '缺卡 id' }
  const e0 = 纯对象(事件)
  const 类 = String(e0.类 || '').trim()
  const 动作 = String(e0.动作 || '').trim()
  if (!类 || !动作) return { ok: false, 错: '事件缺类或动作' }
  const 文件 = 变动账文件(卡id)
  try {
    return 带文件锁(文件, () => {
      const 读 = 读变动账(卡id)
      if (!读.ok) return { ok: false, 错: 读.错 }
      const 账 = 读.缺 ? 空账() : 读.账
      const 序号 = 账.下个序号
      const 于 = (() => {
        const t = Date.parse(String(e0.于 || ''))
        return Number.isFinite(t) ? new Date(t).toISOString() : new Date().toISOString()
      })()
      const 条 = {
        id: 新事件ID(),
        序号,
        于,
        卡: String(卡id),
        类: 类.slice(0, 12),
        动作: 动作.slice(0, 16),
        宿主: String(e0.宿主 || 'dsh').slice(0, 20),
        会话: String(e0.会话 || '').slice(0, 120),
        会话显示: String(e0.会话显示 || '').slice(0, 40),
        状态版本: e0.状态版本 === undefined ? 于 : (String(e0.状态版本 || '').slice(0, 40)),
        摘要: 摘要净(e0.摘要),
        细节: 深拷(纯对象(e0.细节)),
      }
      账.条目.push(条)
      if (账.条目.length > 变动账上限) 账.条目 = 账.条目.slice(-变动账上限)
      账.下个序号 = 序号 + 1
      const 写 = 写json(文件, 账)
      if (!写.ok) return { ok: false, 错: 写.错 }
      return { ok: true, id: 条.id, 序号, 账本ID: 账.账本ID }
    }, { 名字: '变动账' })
  } catch (e) { return { ok: false, 错: String((e && e.message) || e) } }
}

/** 当前最新序号（账不存在 = 0）。 */
export function 当前最新(卡id) {
  const r = 读变动账(卡id)
  if (!r.ok) return { ok: false, 错: r.错 }
  if (r.缺) return { ok: true, 序号: 0, 账本ID: '' }
  return { ok: true, 序号: r.账.下个序号 - 1, 账本ID: r.账.账本ID }
}

// ── 游标 ──────────────────────────────────────────────────────────────
function 空游标(账本ID = '') { return { 版本: 1, 账本ID, 会话: {} } }
function 查游标结构(值) {
  if (!值 || typeof 值 !== 'object' || Array.isArray(值)) return { ok: false, 错: '变动游标格式不对' }
  const 账本ID = typeof 值.账本ID === 'string' ? 值.账本ID : ''
  const 原 = (值.会话 && typeof 值.会话 === 'object' && !Array.isArray(值.会话)) ? 值.会话 : {}
  const 会话 = {}
  for (const [k, v] of Object.entries(原)) {
    if (!k || !v || typeof v !== 'object' || Array.isArray(v)) continue
    const 已读 = Number(v.已读)
    if (!Number.isFinite(已读) || 已读 < 0) continue
    会话[k] = {
      已读: Math.floor(已读),
      于: String(v.于 || ''),
      ...(v.绑定代次 ? { 绑定代次: String(v.绑定代次) } : {}),
    }
  }
  return { ok: true, 游标: { 版本: 1, 账本ID, 会话 } }
}
export function 读变动游标(卡id) {
  if (!卡id) return { ok: true, 缺: true, 游标: null }
  const r = 读json(变动游标文件(卡id))
  if (r.缺) return { ok: true, 缺: true, 游标: null }
  if (r.错) return { ok: false, 缺: false, 游标: null, 错: '变动游标' + r.错 }
  const 验 = 查游标结构(r.值)
  if (!验.ok) return { ok: false, 缺: false, 游标: null, 错: 验.错 }
  return { ok: true, 缺: false, 游标: 验.游标 }
}
function 剪游标(会话, 当前键 = '') {
  const 顺 = Object.entries(会话).sort((a, b) => String(b[1].于 || '').localeCompare(String(a[1].于 || '')))
  const 留 = 顺.slice(0, Math.max(1, 游标上限 - 1)).map(([k]) => k)
  if (当前键 && !留.includes(当前键)) 留.unshift(当前键)
  const 新 = {}
  for (const k of 留.slice(0, 游标上限)) if (会话[k]) 新[k] = 会话[k]
  return 新
}

/** 建起点：把游标直接设到当前最新（首次绑定 / 换卡 / 重绑时用）。代次变了就整份换代次。 */
export function 建起点(卡id, 会话键, 绑定代次 = '') {
  const key = String(会话键 || '').trim()
  if (!卡id || !key) return { ok: false, 错: '缺卡 id 或会话键' }
  const 新 = 当前最新(卡id)
  if (!新.ok) return { ok: false, 错: 新.错 }
  const 文件 = 变动游标文件(卡id)
  try {
    return 带文件锁(文件, () => {
      const 读 = 读变动游标(卡id)
      // 账本还没建时游标记的账本 ID 是空的：账本第一次建出来时还认这份游标（不是重建，别当换账本）
      let 游标 = (读.ok && !读.缺 && 读.游标 && (读.游标.账本ID === 新.账本ID || 读.游标.账本ID === '')) ? 读.游标 : 空游标(新.账本ID)
      游标.账本ID = 新.账本ID
      游标.会话 = { ...(游标.会话 || {}) }
      游标.会话[key] = { 已读: 新.序号, 于: new Date().toISOString(), ...(绑定代次 ? { 绑定代次: String(绑定代次) } : {}) }
      游标.会话 = 剪游标(游标.会话, key)
      const 写 = 写json(文件, 游标)
      return 写.ok ? { ok: true, 序号: 新.序号, 账本ID: 新.账本ID } : { ok: false, 错: 写.错 }
    }, { 名字: '变动游标' })
  } catch (e) { return { ok: false, 错: String((e && e.message) || e) } }
}

/**
 * 确认这次播报「已提供到 上限」：游标只往前推到 max(旧已读, 上限)，期间新来的 H+1 留给下一轮。
 * 账本 ID 对不上（或游标坏了）时按新账本重建一份（只留本会话）。
 */
export function 确认播报(卡id, 会话键, 上限, { 账本ID = '', 绑定代次 = '', 新起点 = false } = {}) {
  const key = String(会话键 || '').trim()
  const H = Math.max(0, Math.floor(Number(上限) || 0))
  if (!卡id || !key) return { ok: false, 错: '缺卡 id 或会话键' }
  const 新 = 当前最新(卡id)
  if (!新.ok) return { ok: false, 错: 新.错 }
  if (账本ID && 新.账本ID && 账本ID !== 新.账本ID) return { ok: false, 错: '账本已变，旧确认不算' }
  const 账ID = 新.账本ID || 账本ID || ''
  const 文件 = 变动游标文件(卡id)
  try {
    return 带文件锁(文件, () => {
      const 读 = 读变动游标(卡id)
      // 空账本 ID 的游标 = 账本还没建的时候建的起点：账本第一次出现时继续认它；账本换了新 ID 就不认旧游标了
      const 同账 = Boolean(读.ok && !读.缺 && 读.游标 && (读.游标.账本ID === '' || (账ID && 读.游标.账本ID === 账ID)))
      const 游标 = 同账 ? 读.游标 : 空游标(账ID)
      游标.账本ID = 账ID
      游标.会话 = { ...(游标.会话 || {}) }
      const 旧 = 游标.会话[key] || null
      const 旧读 = 旧 ? Number(旧.已读) || 0 : 0
      // 2026-12-19（GPT 实现复核 #5）：迟到的确认不能冲掉重绑后的新游标 ——
      //   游标已经是另一个绑定代次时，旧代次的确认直接拒绝（已读序号不动、代次不改回去）。
      //   新绑定第一次读（新起点: true）的确认才允许把游标换到新代次，并从该次读到的上限重新起算。
      const 旧代 = 旧 ? String(旧.绑定代次 || '') : ''
      const 新代请求 = 绑定代次 ? String(绑定代次) : ''
      // 2026-12-19（二次复核 #5）：新代次的「设置权」留给绑定流程（建起点）；
      //   确认播报带着新起点标记时，也只接受「同一张卡、数字版本更高」的代次（或旧游标本来就没代次）——
      //   迟到的旧首次确认（数字更小 / 别的卡）一律拒绝，不能把游标改回去。版本按数字比（10 > 2）。
      const 拆代 = (txt) => {
        const i = String(txt || '').lastIndexOf('#')
        if (i < 0) return null
        const 卡 = String(txt).slice(0, i)
        const v = Number(String(txt).slice(i + 1))
        return (卡 && Number.isInteger(v) && v >= 0) ? { 卡, v } : null
      }
      const 旧拆 = 拆代(旧代)
      const 新拆 = 拆代(新代请求)
      let 换绑新起 = false
      if (同账 && 旧 && 新代请求 && 旧代 && 旧代 !== 新代请求) {
        if (新起点) {
          if (!旧拆) 换绑新起 = true
          else if (新拆 && 新拆.卡 === 旧拆.卡 && 新拆.v > 旧拆.v) 换绑新起 = true
        }
        if (!换绑新起) return { ok: false, 错: '绑定已重绑，旧确认不算', 旧代次: true, 已读: 旧读 }
      }
      const 新读 = 换绑新起 ? H : Math.max(旧读, H)
      const 新代 = 新代请求 || 旧代
      // 没变化就不写盘（否则每一轮没有新变化时也会重写游标文件）
      if (同账 && 旧 && 旧读 === 新读 && String(旧.绑定代次 || '') === 新代) return { ok: true, 已读: 新读, 未写: true }
      游标.会话[key] = {
        已读: 新读,
        于: new Date().toISOString(),
        ...(新代 ? { 绑定代次: 新代 } : {}),
      }
      游标.会话 = 剪游标(游标.会话, key)
      const 写 = 写json(文件, 游标)
      return 写.ok ? { ok: true, 已读: 游标.会话[key].已读 } : { ok: false, 错: 写.错 }
    }, { 名字: '变动游标' })
  } catch (e) { return { ok: false, 错: String((e && e.message) || e) } }
}

// ── 睡眠段 ID（旧的报睡没有段号时按「卡 id + 报睡起点」派生，同一段在各端认得出同一个号） ──
export function 派生睡眠段ID(卡id, 睡起) {
  const t = Number(睡起) || 0
  return 'sg-' + createHash('sha1').update('sleep-seg|' + String(卡id || '') + '|' + String(t)).digest('hex').slice(0, 16)
}
export function 新睡眠段ID() { return 'sg-' + randomBytes(8).toString('hex') }

// ── 读未读：过滤 → 合并 → 取最近 N 条（不写盘） ──────────────────────────
const 宿主名 = (h) => {
  const s = String(h || '').toLowerCase()
  return s === 'dsh' ? 'DSH' : s === 'codex' ? 'Codex' : s === 'claude' ? 'Claude Code' : String(h || '别处')
}
const 补零 = (n) => String(n).padStart(2, '0')
function 时话(iso, 现在) {
  const t = Date.parse(String(iso || ''))
  if (!Number.isFinite(t)) return ''
  const d = new Date(t), n = new Date(现在)
  const 同天 = d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate()
  const 昨 = new Date(现在); 昨.setDate(昨.getDate() - 1)
  const 是昨 = d.getFullYear() === 昨.getFullYear() && d.getMonth() === 昨.getMonth() && d.getDate() === 昨.getDate()
  const hm = 补零(d.getHours()) + ':' + 补零(d.getMinutes())
  if (同天) return '今天 ' + hm
  if (是昨) return '昨天 ' + hm
  return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + hm
}
function 时长话(小时) {
  const 分 = Math.max(0, Math.round((Number(小时) || 0) * 60))
  if (分 < 60) return 分 + ' 分钟'
  const 时 = Math.floor(分 / 60), 余 = 分 % 60
  return 时 + ' 小时' + (余 ? ' ' + 余 + ' 分钟' : '')
}
const 属性话 = (细节) => {
  const d = 纯对象(细节)
  if (d.小睡) return '，算小睡'
  if (d.被叫醒) return '，没睡够'
  return ''
}
const 来源话 = (e) => {
  const 显 = String((e && e.会话显示) || '').trim()
  if (显) return '在 ' + 宿主名(e.宿主) + ' 的「' + 显 + '」里'
  return '在 ' + 宿主名(e.宿主) + ' 的另一间会话里'
}
function 钟点话(值) {
  const t = typeof 值 === 'number' ? 值 : Date.parse(String(值 || ''))
  if (!Number.isFinite(t)) return ''
  const d = new Date(t)
  return 补零(d.getHours()) + ':' + 补零(d.getMinutes())
}
function 作息一句(条, 现在, 选项 = {}) {
  const d = 纯对象(条.细节)
  const 前 = 纯对象(d.前), 后 = 纯对象(d.后)
  const 时 = 时话(条.于, 现在)
  const 头 = 时 ? 时 + '，你' + 来源话(条) : '你' + 来源话(条)
  const 在睡 = Boolean(选项.已入睡)
  const 入睡后 = 纯对象(后.入睡), 入睡前 = 纯对象(前.入睡)
  const 起床后 = 纯对象(后.起床), 起床前 = 纯对象(前.起床)
  const 片 = []
  const a0 = 钟点话(入睡前.目标), a1 = 钟点话(入睡后.目标)
  if (!在睡 && a0 !== a1) {
    if (a1 && !a0) 片.push('预计 ' + a1 + ' 入睡')
    else if (a1 && a0) 片.push('预计入睡从 ' + a0 + ' 调整到 ' + a1)
    else if (a0 && !a1) 片.push('取消了预定的入睡时间')
  }
  const 早0 = 钟点话(入睡前.最早), 早1 = 钟点话(入睡后.最早)
  if (!在睡 && 早0 !== 早1) {
    if (早1 && 早0) 片.push('最早入睡从 ' + 早0 + ' 调整到 ' + 早1)
    else if (早1) 片.push('最早 ' + 早1 + ' 入睡')
    else if (早0) 片.push('取消了最早入睡的下限')
  }
  const 晚0 = 钟点话(入睡前.最晚), 晚1 = 钟点话(入睡后.最晚)
  if (!在睡 && 晚0 !== 晚1) {
    if (晚1 && 晚0) 片.push('最晚入睡从 ' + 晚0 + ' 调整到 ' + 晚1)
    else if (晚1) 片.push('最晚 ' + 晚1 + ' 入睡')
    else if (晚0) 片.push('取消了最晚入睡的限制')
  }
  const 固0 = 钟点话(起床前.固定), 固1 = 钟点话(起床后.固定)
  if (固0 !== 固1) {
    if (固1 && !固0) 片.push('固定 ' + 固1 + ' 起床')
    else if (固1 && 固0) 片.push('固定起床时间从 ' + 固0 + ' 调整到 ' + 固1)
    else if (固0 && !固1) 片.push('取消了固定起床时间')
  }
  const 希0 = 钟点话(起床前.希望), 希1 = 钟点话(起床后.希望)
  if (固0 === 固1 && 希0 !== 希1 && 希1) 片.push((希0 ? '起床时间从 ' + 希0 + ' 调整到 ' : '希望 ') + 希1 + ' 起床')
  if (片.length) return 头 + '把这一晚的作息安排调整了：' + 片.join('、') + '。'
  return 头 + '的作息安排有更新。'
}
function 一句事件(条, 现在, 选项 = {}) {
  const d = 纯对象(条.细节)
  const 时 = 时话(条.于, 现在)
  const 头 = 时 ? 时 + '，你' + 来源话(条) : '你' + 来源话(条)
  if (条.类 === '睡眠') {
    if (条.动作 === '去睡') return 头 + '说要去睡觉。'
    if (条.动作 === '继续睡') return 头 + '说还要继续睡。'
    if (条.动作 === '不睡') return 头 + (d.纠正 ? '纠正：那一觉其实没睡着。' : '说先不睡了。')
    if (条.动作 === '醒') {
      const 时长 = Number.isFinite(Number(d.睡了小时)) ? '（睡了约 ' + 时长话(d.睡了小时) + 属性话(d) + '）' : 属性话(d).replace(/^，/, '（') + (属性话(d) ? '）' : '')
      const 固定 = d.固定起 && d.醒来 ? '（按固定起床 ' + 钟点话(d.醒来) + ' 结算）' : ''
      return 头 + '醒了过来' + 固定 + 时长 + '。'
    }
  }
  if (条.类 === '作息') return 作息一句(条, 现在, 选项)
  if (条.类 === '心情') return 头 + '写下了此刻的心情。'
  if (条.类 === '关系') return 头 + '对某个人的关系有了新的变化。'
  return 头 + (条.摘要 || '有些变化') + '。'
}
function 整段一句(合并, 现在) {
  const 条们 = 合并.事件们
  const 首 = 条们[0], 末 = 条们[条们.length - 1]
  if (末?.细节?.纠正) return 一句事件(末, 现在)
  const 睡 = 条们.find((x) => x.动作 === '醒')
  const 入 = 条们.find((x) => x.动作 === '去睡' || x.动作 === '继续睡')
  if (睡 && 入) {
    const d = 纯对象(睡.细节)
    const 时1 = 时话(入.于, 现在), 时2 = 时话(睡.于, 现在)
    const 时长 = Number.isFinite(Number(d.睡了小时)) ? '，这一觉睡了约 ' + 时长话(d.睡了小时) + 属性话(d) : ''
    return (时1 ? 时1 + '，你' + 来源话(入) : '你' + 来源话(入)) + (入.动作 === '继续睡' ? '说还要接着睡' : '说要去睡觉')
      + '；' + (时2 ? 时2 + ' ' : '') + 来源话(睡) + '醒了过来' + 时长 + '。'
  }
  return 条们.map((x) => 一句事件(x, 现在)).join('')
}

/**
 * 扫描未读事件（不写盘、不推进游标）。
 * 选项：{ 绑定代次?, 允许类?, 最多?, 过期毫秒?, 现在?, 当前话? }
 * 返回 { ok, 上限(固定上限 H), 账本ID, 首次, 条目们(合并后的候选，按时间从新到旧), 跳过数, 总数, 错? }
 */
export function 扫描未读(卡id, 会话键, 选项 = {}) {
  const key = String(会话键 || '').trim()
  if (!卡id || !key) return { ok: false, 错: '缺卡 id 或会话键', 上限: 0, 账本ID: '', 首次: false, 条目们: [], 跳过数: 0, 总数: 0 }
  const 读账 = 读变动账(卡id)
  if (!读账.ok) return { ok: false, 错: 读账.错, 上限: 0, 账本ID: '', 首次: false, 条目们: [], 跳过数: 0, 总数: 0 }
  const 账 = 读账.缺 ? null : 读账.账
  const 账本ID = 账 ? 账.账本ID : ''
  const 上限 = 账 ? 账.下个序号 - 1 : 0
  const 读游 = 读变动游标(卡id)
  // 坏游标当空（不挡注入 / 不挡播报）：接下来按「首次」从当前最新起，确认时会把坏游标重建成新的
  const 游标 = (读游.ok && !读游.缺 && 读游.游标) ? 读游.游标 : null
  const 代次 = 选项 && 选项.绑定代次 ? String(选项.绑定代次) : ''
  const 记录 = 游标 && 游标.会话 ? 游标.会话[key] : null
  // 账本 ID：空 = 游标是在账本还没建时建的起点，这份账本第一次出现时继续认它
  const 同账 = Boolean(游标 && 账本ID && (游标.账本ID === 账本ID || 游标.账本ID === ''))
  const 代次同 = !代次 || (记录 && String(记录.绑定代次 || '') === 代次)
  if (!账 || !记录 || !同账 || !代次同) {
    // 第一次看 / 换卡重绑 / 账本重建：从当前最新起，不补发积压
    return { ok: true, 上限, 账本ID, 首次: true, 条目们: [], 跳过数: 0, 总数: 0, 游标已读: 记录 && 同账 ? Number(记录.已读) || 0 : 0 }
  }
  const 从 = Math.max(0, Number(记录.已读) || 0)
  const 允许类 = Array.isArray(选项.允许类) ? 选项.允许类.map(String) : ['睡眠', '心情', '关系', '作息']
  const 现在 = Number.isFinite(Number(选项.现在)) ? Number(选项.现在) : Date.now()
  const 过期 = Number.isFinite(Number(选项.过期毫秒)) ? Number(选项.过期毫秒) : 播报过期毫秒
  const 最多 = Math.max(1, Math.min(9, Number(选项.最多) || 播报最多))
  const 当前话 = String(选项.当前话 || '')
  // 先过滤：只扫游标之后到 H 的；本会话自己的不播；不允许的类别不播（也不计入跳过数）；过期的不播
  // 2026-12-19（GPT 实现复核）：先核对条目的卡 ID 与所在目录一致 —— 错卡的条目不计数、不合并、不渲染
  const 过们 = []
  for (const e of 账.条目) {
    const 序 = Number(e.序号) || 0
    if (序 <= 从 || 序 > 上限) continue
    if (String(e.卡 == null ? '' : e.卡) !== String(卡id)) continue
    if (String(e.会话 || '') === key) continue
    if (!允许类.includes(String(e.类 || ''))) continue
    const t = Date.parse(String(e.于 || ''))
    if (Number.isFinite(t) && 现在 - t > 过期) continue
    过们.push(e)
  }
  // 合并：同一睡眠段ID 的入睡与醒来合成一段经历；作息变化同一目标夜只留最后一条（最终差异）
  const 合并们 = []
  const 按段 = new Map()
  const 按夜 = new Map()
  for (const e of 过们) {
    const d = 纯对象(e.细节)
    const 段 = e.类 === '睡眠' ? String(d.睡眠段ID || '') : ''
    const 夜 = e.类 === '作息' ? String(d.目标夜 || '') : ''
    if (段) {
      if (!按段.has(段)) { const 项 = { 类: '睡眠', 段, 事件们: [] }; 按段.set(段, 项); 合并们.push(项) }
      按段.get(段).事件们.push(e)
    } else if (夜) {
      if (!按夜.has(夜)) { const 项 = { 类: '作息', 夜, 事件们: [] }; 按夜.set(夜, 项); 合并们.push(项) }
      按夜.get(夜).事件们.push(e)
    } else {
      合并们.push({ 类: e.类, 事件们: [e] })
    }
  }
  for (const m of 合并们) {
    m.事件们.sort((a, b) => (Number(a.序号) || 0) - (Number(b.序号) || 0))
    if (m.类 === '作息' && m.事件们.length > 1) m.事件们 = [m.事件们[m.事件们.length - 1]]
    m.末序号 = Math.max(...m.事件们.map((x) => Number(x.序号) || 0))
  }
  const 总数 = 合并们.length
  合并们.sort((a, b) => b.末序号 - a.末序号)
  const 取 = 合并们.slice(0, 最多)
  const 跳过数 = 总数 - 取.length
  return { ok: true, 上限, 账本ID, 首次: false, 条目们: 取, 跳过数, 总数, 游标已读: 从, 当前话 }
}

/** 组装播报正文（只读；不推进游标）。没内容时 文本=''。 */
export function 取播报(卡id, 会话键, 选项 = {}) {
  const 扫 = 扫描未读(卡id, 会话键, 选项)
  if (!扫.ok) return { ok: false, 错: 扫.错, 文本: '', 上限: 扫.上限 || 0, 账本ID: '', 首次: false }
  if (扫.首次 || !扫.条目们.length) return { ok: true, 文本: '', 上限: 扫.上限, 账本ID: 扫.账本ID, 首次: 扫.首次, 跳过数: 0 }
  const 现在 = Number.isFinite(Number(选项.现在)) ? Number(选项.现在) : Date.now()
  const 当前话 = String(选项.当前话 || '')
  let 在睡 = false
  try {
    const 睡读 = 读卡心情睡眠(卡id)
    if (睡读 && 睡读.ok) 在睡 = Boolean(睡读.数据 && 睡读.数据.睡眠 && Number(睡读.数据.睡眠.报睡) > 0)
  } catch { 在睡 = false }
  const 行们 = []
  // 条目们是从新到旧挑的最近几条；显示时按时间从旧到新
  for (const m of [...扫.条目们].reverse()) {
    if (m.类 === '睡眠' && m.事件们.length > 1) { 行们.push(整段一句(m, 现在)); continue }
    const e = m.事件们[0]
    if (m.类 === '关系') {
      const d = 纯对象(e.细节)
      const 名们 = Array.isArray(d.名字们) ? d.名字们.map(String).filter(Boolean) : []
      const 中 = 名们.find((n) => 当前话 && 当前话.includes(n))
      // 关系变化优先只描述用户当前提及的人；没提到就不点名（不泄露别的会话里聊到的人）
      let 句 = 一句事件(e, 现在)
      if (中) 句 = 句.replace('对某个人的关系有了新的变化', '对「' + 中.slice(0, 20) + '」的关系有了新的变化')
      行们.push(句)
      continue
    }
    行们.push(一句事件(e, 现在, { 已入睡: 在睡 }))
  }
  const 头 = '【别处的变化（只供参考）】'
  let 文本 = 头 + '\n' + 行们.filter(Boolean).join('\n')
  if (扫.跳过数 > 0) 文本 += '\n（另有 ' + 扫.跳过数 + ' 条更早的变化没列出）'
  if (文本.length > 播报字数上限) {
    // 太长：从最旧的行开始丢（保留最新的），必要时截断
    const 尾巴 = 扫.跳过数 > 0 ? '\n（另有 ' + 扫.跳过数 + ' 条更早的变化没列出）' : ''
    while (行们.length > 1 && (头 + '\n' + 行们.join('\n') + 尾巴).length > 播报字数上限) 行们.shift()
    文本 = 头 + '\n' + 行们.join('\n') + 尾巴
    if (文本.length > 播报字数上限) 文本 = 文本.slice(0, 播报字数上限 - 1) + '…'
  }
  return { ok: true, 文本, 上限: 扫.上限, 账本ID: 扫.账本ID, 首次: false, 跳过数: 扫.跳过数 }
}

/** 给外部钩子 / DSH 用时的小工具：除了「自动播报」总开关外，哪些类能播。 */
export function 可播类(配置0, 会话键, { 外部 = false } = {}) {
  const 配 = 纯对象(配置0)
  if (配.注入 === false || 配.自动变动播报 === false) return []
  const 关 = (名单) => {
    if (!Array.isArray(名单) || !名单.length) return false
    const k = String(会话键 || '').replace(/^session-/, '')
    return 名单.some((x) => String(x || '').replace(/^session-/, '') === k)
  }
  const 允许 = []
  if (!关(配.不记睡眠会话)) 允许.push('睡眠')
  if (!关(配.不记睡眠会话)) 允许.push('作息')
  if (!关(配.不记心情会话) && (!外部 || 配.外部注入心情 !== false)) 允许.push('心情')
  if (!关(配.不记关系会话) && (!外部 || 配.外部注入人物 !== false)) 允许.push('关系')
  return 允许
}

/** 绑定代次：卡 id + 本会话版本（绑定 / 换卡 / 重绑后变了；用它判断游标是否还属于这次绑定）。 */
export function 绑定代次(卡id, 本会话版本) {
  if (!卡id) return ''
  const v = Number.isFinite(Number(本会话版本)) ? Number(本会话版本) : 0
  return String(卡id) + '#' + v
}

/**
 * 外部钩子用的：读一份 config.json（2026-12-19 GPT 实现复核：区分「还没建」和「建了但读不了 / 坏了」）。
 *   缺文件 → { ok: true, 缺: true, 配置: {} }（默认开）；
 *   存在但读不了 / JSON 坏 / 不是对象 → { ok: false, 错 }（新增的自动播报与外部叫醒这次跳过，不影响聊天）。
 */
export function 读播报配置() {
  let 文 = ''
  try { 文 = readFileSync(join(homedir(), '.dsh', 'emotion-memory', 'config.json'), 'utf8') } catch (e) {
    if (e && e.code === 'ENOENT') return { ok: true, 缺: true, 配置: {} }
    return { ok: false, 错: '配置读不了' }
  }
  try {
    const j = JSON.parse(文.replace(/^\uFEFF/, ''))
    if (!j || typeof j !== 'object' || Array.isArray(j)) return { ok: false, 错: '配置格式不对' }
    return { ok: true, 缺: false, 配置: j }
  } catch { return { ok: false, 错: '配置坏了' } }
}
