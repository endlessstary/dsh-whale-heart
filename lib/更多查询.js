// lib/更多查询.js —— Codex 等外部入口的更多只读查询（2026-12-18 第六项）
//
// 给 bridge/codex-mcp.mjs 的按需工具用（whale_todo / whale_scene / whale_plan / whale_common /
// whale_photo / whale_link；whale_who 在 身份查询.js，记忆本身用 whale_recall）。
//
// 只读约定：
//   · 只读文件：不建账、不迁移、不认领、不改名、不写 diag；
//   · 读失败 ≠ 空：读不了就明确说「读不了」，不冒充「没有」；
//   · 输出只带字段白名单：不输出账号 / 绝对路径 / 内部来源 / 「系统推」等诊断字段；
//   · 人设卡文件坏了 / 绑定悬空 → 身份数据暂不可用（不退回无卡组）；
//   · 未了 / 此刻手头 / 目标栈是会话层数据，按本线程自己的会话（codex:<threadId>）读，不跟人设卡跨会话共享。
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { 景物账 } from './景物账.js'
import { 书文件 } from './关系存储.js'
import { 读索引结果 } from './图片.js'
import { 规范化景物, 认景物名, 显示名 as 景物显示名 } from './景物.js'
import { 读链, 有效强 } from './链接.js'
import { loadStore只读 } from './记忆后端.js'
import { 线程卡 } from './身份查询.js'
import { codex会话键 } from './只读桥.js'
import { 外部会话键 } from './外部会话.js'
import { 读换卡记录, 规范键 as 规范换卡键 } from './换卡.js'
import { 未了归属可见 } from './未了归属.js'
import { 短期和, 当前值 } from './短期态度.js'

const 情绪目录 = () => join(homedir(), '.dsh', 'emotion-memory')
const 纯 = (v) => String(v == null ? '' : v).trim().replace(/^session-/, '')

function 读JSON档(文件) {
  let 文 = ''
  try { 文 = readFileSync(文件, 'utf8') } catch (e) {
    const 码 = (e && e.code) === 'ENOENT'
    return { ok: false, 缺: 码, 错: 码 ? '缺' : '读不了' }
  }
  try { return { ok: true, 值: JSON.parse(文.replace(/^\uFEFF/, '')) } }
  catch { return { ok: false, 缺: false, 错: 'JSON 坏了' } }
}

function 读配置() {
  const r = 读JSON档(join(情绪目录(), 'config.json'))
  if (r.缺) return { ok: true, 值: {}, 错: '' }
  if (!r.ok) return { ok: false, 值: {}, 错: '配置读不了' }
  const v = r.值
  if (!v || typeof v !== 'object' || Array.isArray(v)) return { ok: false, 值: {}, 错: '配置读不了' }
  return { ok: true, 值: v, 错: '' }
}

function 关了(名单, key) {
  if (!Array.isArray(名单) || !名单.length) return false
  const k = 纯(key)
  if (!k) return false
  return 名单.some((x) => 纯(x) && 纯(x) === k)
}

function 净(文, 上限 = 300) {
  let s = String(文 == null ? '' : 文)
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/(?:[A-Za-z]:[\\/]|\\\\)[^\s，。；;、"'）)]+/g, '[路径]')
    .trim()
  if (s.length > 上限) s = s.slice(0, 上限) + '…'
  return s
}
const 净单行 = (文, 上限 = 300) => 净(文, 上限).replace(/\s+/g, ' ').trim()

const 空书 = () => ({ 关系: {}, 未了: [], 景物: {} })

/** 只读一本关系书（未了 / 景物）：**不建账、不迁移**；文件不存在 → 空书。 */
function 读书只读(key) {
  const r = 读JSON档(书文件(key))
  if (!r.ok) {
    if (r.缺) return { ok: true, 缺: true, 书: 空书() }
    return { ok: false, 错: '关系账这会儿读不了' }
  }
  const 书 = r.值
  if (!书 || typeof 书 !== 'object' || Array.isArray(书)) return { ok: false, 错: '关系账这会儿读不了' }
  if (书.关系 !== undefined && (!书.关系 || typeof 书.关系 !== 'object' || Array.isArray(书.关系))) return { ok: false, 错: '关系账这会儿读不了' }
  if (书.未了 !== undefined && !Array.isArray(书.未了)) return { ok: false, 错: '关系账这会儿读不了' }
  if (书.景物 !== undefined && (!书.景物 || typeof 书.景物 !== 'object' || Array.isArray(书.景物))) return { ok: false, 错: '关系账这会儿读不了' }
  return { ok: true, 书: { 关系: 书.关系 || {}, 未了: Array.isArray(书.未了) ? 书.未了 : [], 景物: 书.景物 || {} } }
}

/** 只读会话自己的那一段状态（不初始化、不认领、不写盘）。 */
function 读会话状态只读(key) {
  const r = 读JSON档(join(情绪目录(), 'state.json'))
  if (!r.ok) return r.缺 ? { ok: true, 会话: {} } : { ok: false, 错: '会话状态这会儿读不了' }
  const j = r.值
  if (!j || typeof j !== 'object' || Array.isArray(j)) return { ok: false, 错: '会话状态这会儿读不了' }
  const 表 = j.sessions && typeof j.sessions === 'object' && !Array.isArray(j.sessions) ? j.sessions : {}
  const s = 表[key]
  return { ok: true, 会话: (s && typeof s === 'object' && !Array.isArray(s)) ? s : {} }
}

function 日期(ms) {
  const n = Number(ms)
  if (!Number.isFinite(n) || n <= 0) return ''
  const d = new Date(n), p = (x) => String(x).padStart(2, '0')
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate())
}

const 号 = (v) => { const n = Number(v) || 0; return (n >= 0 ? '+' : '') + (Math.round(n * 100) / 100).toFixed(2) }
const 号01 = (v) => { const n = Math.max(0, Math.min(1, Number(v) || 0)); return Math.round(n * 100) + '%' }

// ── 未了（会话层） ──
/** 只看本线程自己的未了清单；默认只看还待着的（状态写「全部」连已完 / 已废一起看）。 */
export function 查未了(线程号, { 状态 = '待', 上限 = 30, 宿主 = 'codex' } = {}) {
  const 卡 = 线程卡(线程号, 宿主)
  if (!卡.ok) return { ok: false, 错: 卡.错, 文本: '' }
  const key = 外部会话键(宿主, 线程号).逻辑
  const 书 = 读书只读(key)
  if (!书.ok) return { ok: false, 错: '待办清单这会儿读不了', 文本: '' }
  // 2026-12-20（二次复核）：只列当前卡看得到的未了（换卡前归属不明的留待确认，不算当前卡）
  let 换过 = true
  try {
    const 账 = 读换卡记录()
    if (账 && 账.ok) {
      const k = 规范换卡键(key)
      换过 = (账.记录.records || []).some((r) => r && 规范换卡键(r.会话) === k)
    }
  } catch { 换过 = true }
  const 归属可见 = 未了归属可见(书.书.未了, { 卡id: String(卡.卡id || ''), 换过 })
  const 全 = 归属可见.可见.filter((x) => x && typeof x === 'object')
  const 待确认句 = 归属可见.待确认.length ? '\n（另有 ' + 归属可见.待确认.length + ' 条换卡前归属未明的未了，没列出来；换回原卡或核对后再处理）' : ''
  const 状 = String(状态 == null ? '' : 状态).trim()
  const 全部 = 状 === '全部' || 状 === 'all'
  const 筛 = 全.filter((x) => 全部 || x.状态 === '待')
  if (!筛.length) return { ok: true, 文本: (全部 ? '未了清单现在是空的。' : '待着的未了：一条也没有。') + 待确认句 }
  const 排 = 筛.slice().sort((a, b) => {
    const a待 = a.状态 === '待' ? 1 : 0, b待 = b.状态 === '待' ? 1 : 0
    if (a待 !== b待) return b待 - a待
    const 意在 = (Number(b.在意) || 0) - (Number(a.在意) || 0)
    if (意在) return 意在
    return (Number(b.起于) || 0) - (Number(a.起于) || 0)
  })
  const n = Math.max(1, Math.min(100, Number(上限) || 30))
  const 行们 = 排.slice(0, n).map((x) => {
    const id = String(x.id || '')
    const 段 = ['· ' + id + '  ' + 净单行(x.事, 80)]
    const 欠 = String(x.欠方 || '对方')
    段.push('（' + 净单行(欠, 8) + (x.谁 ? '：' + 净单行(x.谁, 16) : '') + '）')
    if (x.状态 === '完') 段.push('[已完]')
    else if (x.状态 === '废') 段.push('[已废]')
    const 属 = []
    if (Number.isFinite(Number(x.在意))) 属.push('在意 ' + (Math.round(Number(x.在意) * 100) / 100))
    if (Number(x.期限) > 0) 属.push('期限 ' + 日期(x.期限))
    if (x.默契) 属.push('默契')
    if (x.预警) 属.push('预警过')
    if (x.约定ID) 属.push('约定 ' + String(x.约定ID))
    if (属.length) 段.push('；' + 属.join('，'))
    return 段.join(' ')
  })
  return {
    ok: true,
    文本: (全部 ? '未了清单（全部）' : '待着的未了') + ' ' + 筛.length + ' 条：\n' + 行们.join('\n')
      + (筛.length > n ? '\n（只列了前 ' + n + ' 条）' : '') + 待确认句,
  }
}

// ── 景物卡（同卡共享，无卡看本会话） ──
// 2026-12-20（短期态度）：展示用此刻（长期 + 短期合计）；原条目的长期值不动
function 景物此刻(t) {
  const 短 = 短期和(t.短期态度, { 对象: '景物', 现在: Date.now() })
  const 有 = ['好恶', '吸引', '怕', '熟'].some((k) => Math.abs(短[k]) >= 0.001)
  return { 有, 现: 有 ? 当前值(t, 短, '景物') : t }
}
function 景物详文本(键, t) {
  const 显 = 景物显示名(t, 键)
  const 行们 = []
  const 此 = 景物此刻(t)
  行们.push('【景物】' + 净单行(显 || 键, 24) + (显 && 显 !== 键 ? '（键名 ' + 净单行(键, 24) + '）' : '') + ' · ' + t.类)
  行们.push('好恶 ' + 号(t.好恶) + ' / 吸引 ' + 号(t.吸引) + ' / 惧怕 ' + 号01(t.怕) + ' / 熟悉 ' + 号01(t.熟))
  if (此.有) 行们.push('此刻（含短期，长期值不变）：好恶 ' + 号(此.现.好恶) + ' / 吸引 ' + 号(此.现.吸引) + ' / 惧怕 ' + 号01(此.现.怕) + ' / 熟悉 ' + 号01(此.现.熟))
  if (t.看法) 行们.push('看法：' + 净单行(t.看法, 300))
  if (t.总结) 行们.push('总结：' + 净单行(t.总结, 80))
  if (Array.isArray(t.别名) && t.别名.length) 行们.push('别名：' + t.别名.map((x) => 净单行(x, 16)).filter(Boolean).join('、'))
  if (Array.isArray(t.标签) && t.标签.length) 行们.push('标签：' + t.标签.map((x) => 净单行(x, 12)).filter(Boolean).join('、'))
  if (t.图) 行们.push('配图：' + 净单行(t.图, 40))
  return 行们.join('\n')
}

/** 看当前绑定可见的景物卡；不给名字就列清单，给名字 / 显示名 / 别名就查那一条（撞名列候选，不猜）。 */
export function 查景物(线程号, { 名字 = '', 类 = '', 宿主 = 'codex' } = {}) {
  const 卡 = 线程卡(线程号, 宿主)
  if (!卡.ok) return { ok: false, 错: 卡.错, 文本: '' }
  const 配置 = 读配置()
  const key = 外部会话键(宿主, 线程号).逻辑
  if (关了(配置.值.不记关系会话, key)) return { ok: true, 文本: '这个会话关着关系账。' }
  const 账 = 景物账(key)
  if (!配置.ok || 账.错) return { ok: false, 错: '景物卡这会儿读不了', 文本: '' }
  const 表 = 账.表
  const 要类 = String(类 == null ? '' : 类).trim()
  if (要类 && !['场景', '物品'].includes(要类)) return { ok: false, 错: '类只能写「场景」或「物品」', 文本: '' }
  const 名 = String(名字 == null ? '' : 名字).trim()
  if (名) {
    const 认 = 认景物名(表, 名)
    if (认.多个 && 认.多个.length) {
      const 候选 = 认.多个.map((k) => '「' + 净单行(景物显示名(规范化景物(表[k]), k) || k, 24) + '」（键名「' + 净单行(k, 24) + '」）').join('、')
      return { ok: true, 文本: '「' + 净单行(名, 30) + '」对得上不止一条景物：' + 候选 + '。请写键名再查。' }
    }
    if (!认.键名) return { ok: true, 文本: '景物账里没有「' + 净单行(名, 30) + '」这条。' }
    const t = 规范化景物(表[认.键名])
    if (要类 && t.类 !== 要类) return { ok: true, 文本: '「' + 净单行(名, 30) + '」是' + t.类 + '，不是' + 要类 + '。' }
    return { ok: true, 文本: 景物详文本(认.键名, t) }
  }
  const 键们 = Object.keys(表).filter((k) => !要类 || 规范化景物(表[k]).类 === 要类)
  if (!键们.length) return { ok: true, 文本: 要类 ? ('景物账里还没有' + 要类 + '。') : '景物账还是空的。' }
  const n = 30
  const 行们 = 键们.slice(0, n).map((k) => {
    const t = 规范化景物(表[k])
    const 显 = 景物显示名(t, k)
    const 记得 = t.总结 || t.看法
    const 此 = 景物此刻(t)
    const 值 = 此.有 ? 此.现 : t
    return '· [' + t.类 + '] ' + 净单行(显 || k, 20) + (显 && 显 !== k ? '（键名 ' + 净单行(k, 20) + '）' : '')
      + '  好恶 ' + 号(值.好恶) + ' / 吸引 ' + 号(值.吸引) + ' / 惧怕 ' + 号01(值.怕) + ' / 熟悉 ' + 号01(值.熟) + (此.有 ? '（此刻含短期）' : '')
      + (记得 ? '  「' + 净单行(记得, 40) + '」' : '')
  })
  return {
    ok: true,
    文本: (账.提示 || '') + '景物卡 ' + 键们.length + ' 条' + (要类 ? '（' + 要类 + '）' : '') + '：\n' + 行们.join('\n')
      + (键们.length > n ? '\n（只列了前 ' + n + ' 条）' : ''),
  }
}

// ── 此刻手头 + 目标栈（会话层） ──
export function 查台面(线程号, 宿主 = 'codex') {
  const 卡 = 线程卡(线程号, 宿主)
  if (!卡.ok) return { ok: false, 错: 卡.错, 文本: '' }
  const key = 外部会话键(宿主, 线程号).逻辑
  const st = 读会话状态只读(key)
  if (!st.ok) return { ok: false, 错: st.错, 文本: '' }
  const s = st.会话 || {}
  const 计 = Array.isArray(s.短期计划) ? s.短期计划.filter((x) => x && typeof x === 'object') : []
  const 栈 = Array.isArray(s.目标栈) ? s.目标栈.filter((x) => x && typeof x === 'object') : []
  const 台 = 计.length
    ? 计.map((x, i) => (i + 1) + '. ' + 净单行(x.事, 40) + (Array.isArray(x.并了) && x.并了.length ? '（并了 ' + x.并了.length + ' 句相近的）' : '')).join('  ')
    : '空的'
  const 栈话 = 栈.length ? 栈.map((x) => 净单行(x.事, 30)).join(' ← ') : '空的'
  return { ok: true, 文本: '此刻手头：' + 台 + '\n目标栈：' + 栈话 }
}

// ── 通用称呼名单（全局配置） ──
export function 查通用称呼(线程号, 宿主 = 'codex') {
  const 卡 = 线程卡(线程号, 宿主)
  if (!卡.ok) return { ok: false, 错: 卡.错, 文本: '' }
  const c = 读配置()
  if (!c.ok) return { ok: false, 错: '配置读不了', 文本: '' }
  const 列 = String(c.值.通用称呼 || '').split(/[,，、\s]+/).map((s) => s.trim()).filter(Boolean)
  return { ok: true, 文本: 列.length ? ('现在的通用称呼：' + 列.join('、')) : '通用称呼名单现在是空的。' }
}

// ── 图库（全局图库 + 本线程挂卡） ──
export function 查图库(线程号, { 上限 = 30, 宿主 = 'codex' } = {}) {
  const 卡 = 线程卡(线程号, 宿主)
  if (!卡.ok) return { ok: false, 错: 卡.错, 文本: '' }
  const 配置 = 读配置()
  const key = 外部会话键(宿主, 线程号).逻辑
  let 景 = {}
  if (!关了(配置.值.不记关系会话, key)) {
    const 账 = 景物账(key)
    if (账.错) return { ok: false, 错: '图库这会儿读不了（景物账读不了）', 文本: '' }
    景 = 账.表
  }
  const r = 读索引结果(情绪目录())
  if (r.错) return { ok: false, 错: '图库这会儿读不了', 文本: '' }
  const 图们 = Object.entries((r.索引 && r.索引.图) || {})
    .map(([id, t]) => ({ id, ...(t && typeof t === 'object' ? t : {}) }))
    .sort((a, b) => String(b.保存于 || '').localeCompare(String(a.保存于 || '')))
  if (!图们.length) return { ok: true, 文本: '图库还是空的。' }
  const 大小表 = new Map()
  for (const x of 图们) {
    const b = Number(x.字节) || 0
    if (b) 大小表.set(b, (大小表.get(b) || 0) + 1)
  }
  const 挂图 = new Map()
  for (const [k, v] of Object.entries(景)) {
    const t = 规范化景物(v)
    if (t.图 && !挂图.has(t.图)) 挂图.set(t.图, 景物显示名(t, k) || k)
  }
  const n = Math.max(1, Math.min(100, Number(上限) || 30))
  const 行们 = 图们.slice(0, n).map((x) => {
    const 段 = []
    if (String(x.说明 || '').trim()) 段.push(净单行(x.说明, 60))
    if (Array.isArray(x.标签) && x.标签.length) 段.push('标签：' + x.标签.map((t) => 净单行(t, 12)).filter(Boolean).join('、'))
    if (Number(x.宽) > 0 && Number(x.高) > 0) 段.push(Math.round(Number(x.宽)) + '×' + Math.round(Number(x.高)))
    if (Number(x.字节) > 0) 段.push(Math.round((Number(x.字节) / 1024) * 10) / 10 + 'KB')
    const 挂 = 挂图.get(x.id)
    const b = Number(x.字节) || 0
    const 同 = b && (大小表.get(b) || 0) > 1 ? '  （和另外 ' + (大小表.get(b) - 1) + ' 张同大小，可能重复）' : ''
    return '· ' + 净单行(x.id, 40) + '  ' + (段.join(' · ') || '（没写说明）')
      + (挂 ? '  → 挂在「' + 净单行(挂, 20) + '」' : '  → 还没挂') + 同
  })
  return {
    ok: true,
    文本: '图库 ' + 图们.length + ' 张：\n' + 行们.join('\n') + (图们.length > n ? '\n（只列了前 ' + n + ' 张）' : ''),
  }
}

// ── 记忆链（只读本线程能看到的记忆库） ──
/** 看记忆之间的链：给「记忆」编号看它连着谁（支持前几位），不给就列全库最强的几条。 */
export function 查记忆链(线程号, { 记忆 = '', 上限 = 10, 工作区 = '', 宿主 = 'codex' } = {}) {
  const 会话 = 外部会话键(宿主, 线程号)
  if (!会话) return { ok: false, 错: '缺线程号', 文本: '' }
  const 读选项 = { 只读: true, 核实: true, ...(工作区 ? { 工作区: String(工作区) } : {}) }
  let 原始 = null
  try { 原始 = loadStore只读(会话.后端, true, 读选项) } catch { return { ok: false, 错: '记忆暂不可用', 文本: '' } }
  const 库 = (原始 && Array.isArray(原始.memories) ? 原始.memories : []).filter((m) => m && typeof m === 'object')
  const 找一条 = (id原) => {
    const id = String(id原 == null ? '' : id原).trim()
    if (!id) return null
    const 全 = 库.find((m) => String(m.id) === id)
    if (全) return 全
    const 们 = 库.filter((m) => String(m.id || '').startsWith(id))
    return 们.length === 1 ? 们[0] : null
  }
  const 文 = (m) => {
    if (!m) return '（这条已经找不到了）'
    const t = 净单行(m.text, 40)
    return t || '（没有正文）'
  }
  const 现在 = Date.now()
  const 链行 = (甲, 链) => {
    const 对 = 库.find((m) => String(m.id) === String(链 && 链.id))
    const 天 = Number(链 && 链.at) ? Math.max(0, (现在 - Number(链.at)) / 86400000) : null
    return '· ' + String((链 && 链.id) || '') + '  ' + 文(对) + '  ｜ 强 ' + 有效强(链, 现在).toFixed(2)
      + '（' + String((链 && 链.源) || '?') + ' ×' + Number((链 && 链.次) || 0) + '）'
      + (天 !== null ? '，' + (天 < 1 ? '今天' : Math.round(天) + ' 天前') : '')
      + (对 ? '' : '（对方已不在）')
  }
  const 甲id = String(记忆 == null ? '' : 记忆).trim()
  const n = Math.max(1, Math.min(20, Number(上限) || 10))
  if (甲id) {
    const 甲 = 找一条(甲id)
    if (!甲) return { ok: true, 文本: '这个线程能看到的记忆库里没有编号「' + 净单行(甲id, 20) + '」这一条。' }
    const 链们 = (读链(甲) || []).filter((x) => x && x.id).slice().sort((a, b) => 有效强(b, 现在) - 有效强(a, 现在))
    if (!链们.length) return { ok: true, 文本: '「' + 文(甲) + '」还没有连过任何一条。' }
    return { ok: true, 文本: '「' + 文(甲) + '」连着 ' + 链们.length + ' 条：\n' + 链们.slice(0, n).map((c) => 链行(甲, c)).join('\n') }
  }
  const 全 = []
  const 见过 = new Set()
  for (const m of 库) {
    for (const c of (读链(m) || [])) {
      if (!c || !c.id) continue
      const a = String(m.id), b = String(c.id)
      const 键 = a < b ? a + '|' + b : b + '|' + a
      if (见过.has(键)) continue
      见过.add(键)
      全.push({ 甲: m, 链: c })
    }
  }
  全.sort((x, y) => 有效强(y.链, 现在) - 有效强(x.链, 现在))
  if (!全.length) return { ok: true, 文本: '现在还没有任何链（两条记忆被一起想起过才会连）。' }
  const 行们 = 全.slice(0, n).map((x) => '· 「' + 文(x.甲) + '」 ⇄ 「' + 文(库.find((m) => String(m.id) === String(x.链.id))) + '」  ｜ 强 '
    + 有效强(x.链, 现在).toFixed(2) + '（' + String(x.链.源 || '?') + ' ×' + Number(x.链.次 || 0) + '）')
  return { ok: true, 文本: '全库最强的 ' + 行们.length + ' 条链：\n' + 行们.join('\n') }
}
