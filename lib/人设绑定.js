// lib/人设绑定.js —— 人设卡的全部改动操作（2026-12-18）
//   卡库还是 人设卡.json：DSH 面板、外部写入口、CLI 都走这里的同一组「读-改-写」函数。
//   · 同一进程里用 人设卡排队 串行；跨进程用 人设卡.json.lock 加锁（见 人设卡.js）。
//   · 绑定的改动一律让 绑定版本 +1（在 写人设库 里算）；传 预期版本 时做乐观锁。
//   · 只改人设卡，不碰记忆库；读不了（文件坏了）就报错、不覆盖。
import { mkdirSync, readFileSync, existsSync, writeFileSync, rmSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import {
  读人设库, 写人设库, 新卡id, 唯一卡名, 校验卡名, 人设字段, 人设卡加锁,
} from './人设卡.js'
import { 改会话记忆文件, 撤回会话记忆, 删换卡记录, 跑换卡前钩子, 写换卡边界, 删换卡边界, 跑换卡忙检查, 读换卡记录, 规范键, 换卡记录文件, 换卡边界文件 } from './换卡.js'
import { 封存未了 } from './未了归属.js'
import * as 变动账 from './变动账.js'

export const 默认人设卡文件 = () => join(homedir(), '.dsh', 'emotion-memory', '人设卡.json')

const 宿主支持 = new Map([['codex', 'codex'], ['claude', 'claude']])

/** DSH 的会话键：去掉 session- 前缀（和 规范化人设库 / 管理接口一致）。 */
export function 规范会话键(v) {
  return String(v == null ? '' : v).trim().replace(/^session-/, '')
}

/** 线程号 → 绑定表里的逻辑键（接受 codex:<id> / claude:<id> 或裸 id）。宿主：codex / claude。 */
export function 会话逻辑键(线程号, 宿主 = 'codex') {
  const h = 宿主支持.get(String(宿主 || '').toLowerCase())
  if (!h) throw new Error('目前只支持 codex / claude 会话（宿主：' + String(宿主 || '') + '）')
  let id = String(线程号 == null ? '' : 线程号).trim()
  if (id.startsWith(h + ':')) id = id.slice(h.length + 1)
  else if (id.startsWith('codex:')) id = id.slice('codex:'.length)
  else if (id.startsWith('claude:')) id = id.slice('claude:'.length)
  if (!id || id.length > 128 || !/^[A-Za-z0-9._:-]+$/.test(id)) throw new Error('线程号格式不对：' + String(线程号 || ''))
  return h + ':' + id
}

/** 绑定表的键推断宿主：codex:<id> = codex、claude:<id> = claude；其余像 uuid / session- 的算 DSH。 */
export function 键的宿主(key) {
  const s = String(key || '')
  if (s.startsWith('codex:')) return { 宿主: 'codex', 线程: s.slice('codex:'.length) }
  if (s.startsWith('claude:')) return { 宿主: 'claude', 线程: s.slice('claude:'.length) }
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)) return { 宿主: 'dsh', 线程: s }
  return { 宿主: '未知', 线程: s }
}

// 同一进程内的人设卡操作队列（DSH 面板和写入口共用这一条）
let 人设队列 = Promise.resolve()
export function 人设卡排队(任务) {
  const p = 人设队列.then(任务, 任务)
  人设队列 = p.catch(() => {})
  return p
}

function 读库(文件) {
  try { return { ok: true, 库: 读人设库(文件) } } catch (e) {
    return { ok: false, error: '读人设卡失败：' + ((e && e.message) || e) }
  }
}

/** 通用「读库 → 校验预期版本 → 改 → 原子写」；回调返回 { 写: true, ... } 才会写盘。 */
function 改库(文件, 改, 选项 = {}) {
  try {
    mkdirSync(dirname(文件), { recursive: true })
    return 人设卡加锁(文件, () => {
      const r = 读库(文件)
      if (!r.ok) return r
      const 库 = r.库
      if (选项 && 选项.预期版本 !== undefined && 选项.预期版本 !== null) {
        const 预期 = Number(选项.预期版本)
        if (!Number.isInteger(预期) || 预期 !== (库.绑定版本 || 0)) {
          return { ok: false, error: '人设卡已变化（有人刚改过绑定），请重试', 版本: 库.绑定版本 || 0, 库 }
        }
      }
      let 结果
      try { 结果 = 改(库) } catch (e) { return { ok: false, error: (e && e.message) || String(e) } }
      if (!结果 || !结果.写) return 结果 || { ok: false, error: '没有改动' }
      try {
        const 新库 = 写人设库(文件, 库)
        const 出 = { ...结果, ok: true, 库: 新库, 版本: 新库.绑定版本 || 0 }
        delete 出.写
        return 出
      } catch (e) { return { ok: false, error: '写人设卡失败：' + ((e && e.message) || e) } }
    }, 选项)
  } catch (e) { return { ok: false, error: '写人设卡失败：' + ((e && e.message) || e) } }
}

/** 列出现有绑定（含 DSH 的），卡名取现役卡。 */
export function 列出绑定(文件 = 默认人设卡文件()) {
  const r = 读库(文件)
  if (!r.ok) return r
  const 卡byid = new Map(((r.库.卡 || []).filter((x) => x && !x.删除于)).map((x) => [x.id, x]))
  const 绑定们 = Object.entries(r.库.绑定 || {}).map(([键, 卡id]) => {
    const { 宿主, 线程 } = 键的宿主(键)
    const 卡 = 卡byid.get(String(卡id))
    return { 键, 宿主, 线程, 卡id: String(卡id), 卡名: 卡 ? 卡.名 : '（卡不在了）' }
  }).sort((a, b) => a.键.localeCompare(b.键))
  return { ok: true, 绑定: 绑定们, 卡: [...卡byid.values()].map((x) => ({ id: x.id, 名: x.名 })), 版本: r.库.绑定版本 || 0 }
}

/** 换卡方式：封存（默认）/ 继承；英文写法也认。 */
export function 规范模式(v) {
  const s = String(v == null ? '' : v).trim().toLowerCase()
  if (!s || s === '封存' || s === 'seal') return { ok: true, 模式: '封存' }
  if (s === '继承' || s === 'inherit') return { ok: true, 模式: '继承' }
  return { ok: false, error: '换卡方式只认「封存」或「继承」' }
}

/** 人设卡文件加锁（跨进程）；回调里同步做读写。 */
function 加锁做(文件, 任务, 选项 = {}) {
  try {
    mkdirSync(dirname(文件), { recursive: true })
    return 人设卡加锁(文件, 任务, 选项)
  } catch (e) { return { ok: false, error: '写人设卡失败：' + ((e && e.message) || e) } }
}

/**
 * 换卡 / 解绑的核心（必须在 人设卡 锁里调用）：
 *   先改会话层记忆文件（封存 / 继承 + 换卡记录）→ 再改绑定表；绑定写失败就撤回记忆改动与记录。
 * 同卡重绑 = 未变，不碰记忆。
 */
function 换卡核心(文件, 请求, 选项 = {}) {
  const r = 读库(文件)
  if (!r.ok) return r
  const 库 = r.库
  if (选项 && 选项.预期版本 !== undefined && 选项.预期版本 !== null) {
    const 预期 = Number(选项.预期版本)
    if (!Number.isInteger(预期) || 预期 !== (库.绑定版本 || 0)) {
      return { ok: false, error: '人设卡已变化（有人刚改过绑定），请重试', 版本: 库.绑定版本 || 0, 库 }
    }
  }
  const 键 = String(请求.键 || '')
  if (!键) return { ok: false, error: '缺会话', 库 }
  const 宿主 = String(请求.宿主 || 键的宿主(键).宿主 || 'codex')
  const 旧id = String(库.绑定[键] || '')
  const 旧卡 = (库.卡 || []).find((x) => x && x.id === 旧id && !x.删除于) || null
  let 新卡 = null
  if (!请求.解绑) {
    const 引 = String(请求.卡引用 == null ? '' : 请求.卡引用).trim()
    if (!引) return { ok: false, error: '要给一张人设卡的名字或 id', 库 }
    const 现役 = (库.卡 || []).filter((x) => x && !x.删除于)
    新卡 = 现役.find((x) => x.id === 引) || 现役.find((x) => x.名 === 引)
    if (!新卡) return { ok: false, error: '没有这张现役人设卡：' + 引, 卡们: 现役.map((x) => ({ id: x.id, 名: x.名 })), 库 }
  }
  const 新id = 新卡 ? 新卡.id : ''
  if (旧id === 新id) {
    return {
      ok: true, 未变: true, 键, 宿主: 键的宿主(键).宿主,
      卡: 新卡 ? { id: 新卡.id, 名: 新卡.名 } : null,
      旧卡: 旧卡 ? { id: 旧卡.id, 名: 旧卡.名 } : null,
      版本: 库.绑定版本 || 0, 库,
    }
  }
  const 模验 = 请求.解绑 ? { ok: true, 模式: '封存' } : 规范模式(请求.模式)
  if (!模验.ok) return { ok: false, error: 模验.error, 库 }
  // 从「无卡」绑第一张卡：没有旧卡可继承，旧的空归属记忆按封存处理（不交给新卡）
  if (!旧id && 模验.模式 === '继承') 模验.模式 = '封存'
  // 2026-12-19（GPT 二轮复核 #1）：这间会话还在回复 / 工具运行 / 判定收尾时，先不换卡
  const 忙 = 跑换卡忙检查({ 会话: 键, 宿主, 从: 旧id, 到: 新id, 模式: 模验.模式 })
  if (!忙 || 忙.ok === false) {
    return { ok: false, busy: true, error: (忙 && 忙.error) || '当前会话还有一轮回复 / 判定在收尾，请稍后再换卡', 版本: 库.绑定版本 || 0, 库 }
  }
  const 新版本 = (库.绑定版本 || 0) + 1
  // 2026-12-19（GPT 换卡复核 #1）：换卡前先让旧卡把没落盘的事件 / 待补记收尾；收不尾就取消这次换卡。
  const 前 = 跑换卡前钩子({
    会话: 键, 宿主, 从: 旧id, 从名: 旧卡 ? 旧卡.名 : '', 到: 新id, 到名: 新卡 ? 新卡.名 : '',
    模式: 模验.模式, 版本: 新版本,
  })
  if (!前 || 前.ok === false) {
    return { ok: false, error: (前 && (前.error || 前.错)) || '换卡前收尾没成，这次没换卡', 版本: 库.绑定版本 || 0, 库 }
  }
  // 2026-12-20（二次复核）：换卡前先看这间会话以前有没有换过卡（首次换卡才给旧未了盖旧卡）
  const 换过卡 = (() => {
    try {
      const 账 = 读换卡记录((选项 && 选项.记录文件) || 换卡记录文件())
      return !账.ok || (账.记录.records || []).some((r) => r && 规范键(r.会话) === 规范键(键))
    } catch { return true }
  })()
  const 改记 = 改会话记忆文件({
    会话: 键, 宿主, 从: 旧id, 从名: 旧卡 ? 旧卡.名 : '', 到: 新id, 到名: 新卡 ? 新卡.名 : '',
    模式: 模验.模式, 版本: 新版本,
    ...(选项 && 选项.记录文件 ? { 选项: { 记录文件: 选项.记录文件 } } : {}),
  })
  if (!改记.ok) {
    return { ok: false, error: 改记.错 || '换卡没成', ...(改记.码 ? { 码: 改记.码 } : {}), 版本: 库.绑定版本 || 0, 库 }
  }
  // 2026-12-20（二次复核）：未了跟着创建它的卡走；封存换卡时旧条盖旧卡（归属不明留待确认），不交给新卡
  const 未了封 = 封存未了({ 会话: 键, 旧卡id: 旧id, 已换过卡: 换过卡, 记录文件: (选项 && 选项.记录文件) || '' })
  if (!未了封.ok) {
    if (改记.改) 撤回会话记忆({ 会话: 键, 备份文件: 改记.备份文件, 原来有: 改记.原来有 })
    if (改记.记录id) 删换卡记录(改记.记录文件, 改记.记录id)
    return { ok: false, error: '换卡前的未了没封存好：' + (未了封.错 || '写不进去') + '，这次没换卡', 版本: 库.绑定版本 || 0, 库 }
  }
  let 边界已写 = false
  try {
    if (请求.解绑) delete 库.绑定[键]
    else 库.绑定[键] = 新id
    // 2026-12-19（GPT 换卡复核 #3）：最新未完成边界跟绑定一起落盘（每会话一个文件，换卡记录只作历史）
    const 边 = 写换卡边界(键, {
      卡id: 新id, 版本: 新版本, 旧卡id: 旧id, 旧版本: 库.绑定版本 || 0,
      记录id: 改记.记录id || '', 模式: 模验.模式, 于: new Date().toISOString(),
      待截断: 宿主 === 'dsh', 错: '',
    }, 宿主)
    if (!边.ok) throw new Error(边.错 || '换卡边界没写成')
    边界已写 = true
    const 新库 = 写人设库(文件, 库)
    // 2026-12-19（变动账）：绑上 / 换到一张卡时，按本次绑定记下播报起点（当前最新序号）；
    //   之后别处发生的变动才会播，离开期间积压的不补发；同卡重绑走上面的「未变」不算新绑定。
    try {
      if (新id) {
        const 本版 = (新库.会话版本 && Number.isInteger(新库.会话版本[键])) ? 新库.会话版本[键] : (新库.绑定版本 || 0)
        变动账.建起点(新id, 键, 变动账.绑定代次(新id, 本版))
      }
    } catch { /* 起点没建上不影响绑定：首次播报会从当前最新起 */ }
    return {
      ok: true, 未变: false, 键, 宿主: 键的宿主(键).宿主,
      卡: 新卡 ? { id: 新卡.id, 名: 新卡.名 } : null,
      旧卡: 旧卡 ? { id: 旧卡.id, 名: 旧卡.名 } : null,
      版本: 新库.绑定版本 || 0,
      模式: 模验.模式,
      封存条数: 改记.封存条数 || 0,
      继承条数: 改记.继承条数 || 0,
      继承跳过: 改记.继承跳过 || [],
      ...(改记.记录id ? { 记录id: 改记.记录id } : {}),
      库: 新库,
    }
  } catch (e) {
    // 绑定没写进去 → 撤回记忆改动与换卡记录（别留下改了一半的状态）
    try { 未了封.回滚() } catch { /* ignore */ }
    if (改记.改) 撤回会话记忆({ 会话: 键, 备份文件: 改记.备份文件, 原来有: 改记.原来有 })
    if (改记.记录id) 删换卡记录(改记.记录文件, 改记.记录id)
    if (边界已写) 删换卡边界(键, 宿主)
    return { ok: false, error: '写人设卡失败：' + ((e && e.message) || e), 版本: 库.绑定版本 || 0, 库 }
  }
}

/** 绑定 / 换卡：线程号 + 卡名或卡 id。同卡重绑 = 未变，不写盘。传 预期版本 时做乐观锁；模式缺省封存。 */
export function 绑定会话(文件, 线程号, 卡引用, 宿主 = 'codex', 选项 = {}) {
  let key
  try { key = 会话逻辑键(线程号, 宿主) } catch (e) { return { ok: false, error: (e && e.message) || String(e) } }
  return 加锁做(文件, () => 换卡核心(文件, {
    键: key, 宿主: 键的宿主(key).宿主, 解绑: false, 卡引用, 模式: 选项 && 选项.模式,
  }, 选项), 选项)
}

/** 解绑：删掉这间会话的绑定（会话变成「无卡」组），按封存处理。本来没绑 = 未变。传 预期版本 时做乐观锁。 */
export function 解绑会话(文件, 线程号, 宿主 = 'codex', 选项 = {}) {
  let key
  try { key = 会话逻辑键(线程号, 宿主) } catch (e) { return { ok: false, error: (e && e.message) || String(e) } }
  return 加锁做(文件, () => 换卡核心(文件, {
    键: key, 宿主: 键的宿主(key).宿主, 解绑: true,
  }, 选项), 选项)
}

/** 人设卡管理：新建一张现役卡；给了 会话 就顺手把这间会话绑上去（换卡规则照旧：缺省封存）。 */
export function 新建卡(文件, 体 = {}, 选项 = {}) {
  const 会话 = 规范会话键(体 && 体.会话)
  if (会话) {
    const 忙 = 跑换卡忙检查({ 会话, 宿主: 宿主of会话键(会话), 模式: (体 && 体.模式) || '封存' })
    if (忙 && 忙.ok === false) return 忙
  }
  const 建 = 改库(文件, (库) => {
    const 验名 = 校验卡名(库.卡, (体 && 体.名) ? 体.名 : 唯一卡名(库.卡))
    if (!验名.ok) return { ok: false, error: 验名.error }
    const 卡 = { id: 新卡id(库.卡), 名: 验名.名, 更新于: new Date().toISOString() }
    for (const k of 人设字段) 卡[k] = ''
    库.卡.push(卡)
    return { 写: true, 新卡: 卡.id }
  }, 选项)
  if (!建 || !建.ok || !会话) return 建
  const 绑 = 绑定卡(文件, { 会话, 卡: 建.新卡, 模式: (体 && 体.模式) || '封存' }, 选项)
  if (!绑 || !绑.ok) return { ...绑, 新卡: 建.新卡, 已新建: true, error: (绑 && 绑.error) || '人设卡新建了，但没绑上会话' }
  return { ...绑, 新卡: 建.新卡 }
}

/** 人设卡管理：改卡名 / 四段字（只改给了的字段）。 */
export function 保存卡(文件, 体 = {}, 选项 = {}) {
  return 改库(文件, (库) => {
    const id = String((体 && (体.卡 || 体.id)) || '').trim()
    const 卡 = 库.卡.find((x) => x.id === id && !x.删除于)
    if (!卡) return { ok: false, error: '找不到这张现役人设卡（可能已删）' }
    const 字段 = (体 && 体.字段 && typeof 体.字段 === 'object' && !Array.isArray(体.字段)) ? 体.字段 : {}
    if (Object.prototype.hasOwnProperty.call(字段, '名')) {
      const 验名 = 校验卡名(库.卡, 字段.名, id)
      if (!验名.ok) return { ok: false, error: 验名.error }
      卡.名 = 验名.名
    }
    for (const k of 人设字段) {
      if (!Object.prototype.hasOwnProperty.call(字段, k)) continue
      const v = 字段[k]
      卡[k] = String(v == null ? '' : v).replace(/\r\n?/g, '\n').trim().slice(0, 8000)
    }
    卡.更新于 = new Date().toISOString()
    return { 写: true }
  }, 选项)
}

/** 人设卡管理：DSH 会话绑卡 / 换卡 / 不绑卡（卡为空 = 解绑，按封存处理）；模式缺省封存。 */
export function 绑定卡(文件, 体 = {}, 选项 = {}) {
  const 会话 = 规范会话键(体 && 体.会话)
  if (!会话) return { ok: false, error: '缺会话' }
  const 卡 = String((体 && (体.卡 || 体.id)) || '').trim()
  return 加锁做(文件, () => 换卡核心(文件, {
    键: 会话, 宿主: 'dsh', 解绑: !卡, 卡引用: 卡, 模式: 体 && 体.模式,
  }, 选项), 选项)
}

/** 会话键 → 宿主（外部键带前缀；其余算 DSH）。 */
function 宿主of会话键(k) {
  const s = String(k || '')
  if (s.startsWith('codex:')) return 'codex'
  if (s.startsWith('claude:')) return 'claude'
  return 'dsh'
}

/** 人设卡管理：软删（进「已删人设卡」；先按换卡流程封存原绑定的会话、记上下文截断，再摘绑定并记下原绑定）。 */
export function 删卡(文件, 体 = {}, 选项 = {}) {
  return 加锁做(文件, () => {
    const r = 读库(文件)
    if (!r.ok) return r
    const 库 = r.库
    if (选项 && 选项.预期版本 !== undefined && 选项.预期版本 !== null) {
      const 预期 = Number(选项.预期版本)
      if (!Number.isInteger(预期) || 预期 !== (库.绑定版本 || 0)) {
        return { ok: false, error: '人设卡已变化（有人刚改过绑定），请重试', 版本: 库.绑定版本 || 0, 库 }
      }
    }
    const id = String((体 && (体.卡 || 体.id)) || '').trim()
    const 卡 = 库.卡.find((x) => x.id === id && !x.删除于)
    if (!卡) return { ok: false, error: '找不到这张现役人设卡（可能已删）', 库 }
    const 原绑定 = Object.entries(库.绑定).filter(([, v]) => v === id).map(([k]) => k)
    // 2026-12-19（GPT 二轮复核 #1）：批量先检查所有目标会话忙不忙，有忙的就整次不删
    for (const 会话 of 原绑定) {
      const 忙 = 跑换卡忙检查({ 会话, 宿主: 宿主of会话键(会话), 从: id, 到: '', 模式: '封存' })
      if (忙 && 忙.ok === false) return { ok: false, busy: true, error: '会话 ' + 会话 + ' 还有一轮在收尾，这次没删卡，请稍后：' + (忙.error || ''), 版本: 库.绑定版本 || 0, 库 }
    }
    const 新版本 = (库.绑定版本 || 0) + (原绑定.length ? 1 : 0)
    const 现在 = new Date().toISOString()
    const 做过 = []
    // 2026-12-19（GPT 二轮复核 #4）：回滚要恢复「换卡记录 + 每会话边界」原本的样子；
    //   以前只删新记录/新边界，会把之前还没完成的截断任务一起弄没（旧记录被标成被覆盖）
    const 记录文件 = (选项 && 选项.记录文件) ? 选项.记录文件 : 换卡记录文件()
    const 原记录档 = existsSync(记录文件) ? readFileSync(记录文件) : null
    const 原边界们 = new Map()
    for (const 会话 of 原绑定) {
      const p = 换卡边界文件(会话, 宿主of会话键(会话))
      原边界们.set(p, existsSync(p) ? readFileSync(p) : null)
    }
    const 回滚 = () => {
      for (const x of 做过.reverse()) {
        try {
          if (x.改.改) 撤回会话记忆({ 会话: x.会话, 备份文件: x.改.备份文件, 原来有: x.改.原来有 })
        } catch { /* 尽量回滚 */ }
      }
      for (const [p, 原档] of 原边界们) {
        try { if (原档 === null) rmSync(p, { force: true }); else writeFileSync(p, 原档) } catch { /* 尽量恢复 */ }
      }
      try { if (原记录档 === null) rmSync(记录文件, { force: true }); else writeFileSync(记录文件, 原记录档) } catch { /* 尽量恢复 */ }
    }
    // 原绑定的每间会话：旧卡收尾 → 封存旧卡会话层 + 写换卡记录 → 写每会话边界（待截断）
    for (const 会话 of 原绑定) {
      const 宿主 = 宿主of会话键(会话)
      const 前 = 跑换卡前钩子({ 会话, 宿主, 从: id, 从名: 卡.名, 到: '', 到名: '', 模式: '封存', 版本: 新版本 })
      if (!前 || 前.ok === false) { 回滚(); return { ok: false, error: (前 && (前.error || 前.错)) || '删卡前旧卡收尾没成，这次没删', 版本: 库.绑定版本 || 0, 库 } }
      const 改 = 改会话记忆文件({
        会话, 宿主, 从: id, 从名: 卡.名, 到: '', 到名: '', 模式: '封存', 版本: 新版本,
        ...(选项 && 选项.记录文件 ? { 选项: { 记录文件: 选项.记录文件 } } : {}),
      })
      if (!改.ok) { 回滚(); return { ok: false, error: 改.错 || '封存旧卡记忆没成，这次没删卡', 版本: 库.绑定版本 || 0, 库 } }
      const 边 = 写换卡边界(会话, {
        卡id: '', 版本: 新版本, 旧卡id: id, 旧版本: 库.绑定版本 || 0,
        记录id: 改.记录id || '', 模式: '封存', 于: 现在, 待截断: 宿主 === 'dsh', 错: '',
      }, 宿主)
      if (!边.ok) {
        做过.push({ 会话, 宿主, 改, 边界已写: false })
        回滚()
        return { ok: false, error: 边.错 || '删卡边界没写成，这次没删卡', 版本: 库.绑定版本 || 0, 库 }
      }
      做过.push({ 会话, 宿主, 改, 边界已写: true })
    }
    try {
      卡.删除于 = 现在
      if (原绑定.length) 卡.原绑定 = 原绑定
      for (const 会话 of 原绑定) delete 库.绑定[会话]
      卡.更新于 = 现在
      const 新库 = 写人设库(文件, 库)
      return { ok: true, 写: true, 已摘绑定: 原绑定.length, 库: 新库, 版本: 新库.绑定版本 || 0, message: '已移进「已删人设卡」，记忆都留着' + (原绑定.length ? '；旧卡的会话已封存，下次说话会换成新的上下文起点' : '') }
    } catch (e) {
      回滚()
      return { ok: false, error: '写人设卡失败：' + ((e && e.message) || e), 版本: 库.绑定版本 || 0, 库 }
    }
  }, 选项)
}

/** 人设卡管理：恢复一张已删卡（沿用原 id）。默认只恢复卡，不抢回任何会话；传 接回 数组才按正常换卡流程把空着的会话接回。 */
export function 恢复卡(文件, 体 = {}, 选项 = {}) {
  const id = String((体 && (体.卡 || 体.id)) || '').trim()
  const 要接 = Array.isArray(体 && 体.接回) ? 体.接回.map(规范会话键).filter(Boolean) : []
  // 批量接回前先检查所有目标忙不忙（有忙的就整次不恢复，免得恢复了一半接不回来）
  for (const 会话 of 要接) {
    const 忙 = 跑换卡忙检查({ 会话, 宿主: 宿主of会话键(会话), 到: id, 模式: '封存' })
    if (忙 && 忙.ok === false) return { ok: false, busy: true, error: '会话 ' + 会话 + ' 还有一轮在收尾，这次没恢复卡，请稍后：' + (忙.error || '') }
  }
  let 原绑定 = []
  const r = 改库(文件, (库) => {
    const 卡 = 库.卡.find((x) => x.id === id && x.删除于)
    if (!卡) return { ok: false, error: '找不到这张已删人设卡' }
    const 验名 = 校验卡名(库.卡, 卡.名, id)
    if (!验名.ok) return { ok: false, error: 验名.error + '；先把现役同名卡改名或删掉，再恢复这张' }
    原绑定 = Array.isArray(卡.原绑定) ? 卡.原绑定.map(规范会话键).filter(Boolean) : []
    delete 卡.删除于
    delete 卡.原绑定
    卡.名 = 验名.名
    卡.更新于 = new Date().toISOString()
    return { 写: true }
  }, 选项)
  if (!r || !r.ok) return r
  // 候选：原绑定里当前没有被别的现役卡占着的会话
  const 候选 = []
  for (const 会话 of 原绑定) {
    const 现 = r.库 && r.库.绑定 ? r.库.绑定[会话] : ''
    const 占着 = 现 && (r.库.卡 || []).some((x) => x.id === 现 && !x.删除于)
    if (!占着) 候选.push(会话)
  }
  const 接回 = []
  const 冲突 = []
  const 失败 = []
  for (const 会话 of 要接) {
    if (!原绑定.includes(会话)) { 冲突.push(会话); continue }
    const 现 = r.库 && r.库.绑定 ? r.库.绑定[会话] : ''
    if (现 && (r.库.卡 || []).some((x) => x.id === 现 && !x.删除于)) { 冲突.push(会话); continue }
    const 绑 = 绑定卡(文件, { 会话, 卡: id, 模式: '封存' })
    if (绑 && 绑.ok) 接回.push(会话)
    else 失败.push({ 会话, 错: (绑 && 绑.error) || '没接回' })
  }
  const 后 = 读库(文件)
  return {
    ...r, 库: 后.ok ? 后.库 : r.库, 版本: 后.ok ? (后.库.绑定版本 || 0) : r.版本,
    候选, 接回, 冲突, 失败,
    message: '人设卡已恢复' + (接回.length ? '，并接回了 ' + 接回.length + ' 个会话' : '') +
      (!要接.length && 候选.length ? '；原来绑过的会话可在【人设卡管理】里勾选接回' : ''),
  }
}

/** 恢复卡之后：把勾选的、当前空着的会话按正常换卡流程（封存）接回这张现役卡；已被别的卡占着的不抢。 */
export function 接回会话(文件, 体 = {}, 选项 = {}) {
  const id = String((体 && (体.卡 || 体.id)) || '').trim()
  const 会话们 = Array.isArray(体 && 体.会话们) ? 体.会话们 : (体 && 体.会话 ? [体.会话] : [])
  const 读 = 读库(文件)
  if (!读.ok) return 读
  if (!读.库.卡.some((x) => x.id === id && !x.删除于)) return { ok: false, error: '找不到这张现役人设卡', 库: 读.库 }
  const 接回 = []
  const 冲突 = []
  const 失败 = []
  // 先全部检查忙不忙，有忙的就整次不接回（不留一半）
  for (const 原 of 会话们) {
    const 会话 = 规范会话键(原)
    if (!会话) continue
    const 现 = 读.库.绑定[会话]
    if (现 && 现 !== id && 读.库.卡.some((x) => x.id === 现 && !x.删除于)) continue
    const 忙 = 跑换卡忙检查({ 会话, 宿主: 宿主of会话键(会话), 到: id, 模式: '封存' })
    if (忙 && 忙.ok === false) return { ok: false, busy: true, error: '会话 ' + 会话 + ' 还有一轮在收尾，这次没接回，请稍后：' + (忙.error || ''), 库: 读.库 }
  }
  for (const 原 of 会话们) {
    const 会话 = 规范会话键(原)
    if (!会话) continue
    const 现 = 读.库.绑定[会话]
    if (现 && 现 !== id && 读.库.卡.some((x) => x.id === 现 && !x.删除于)) { 冲突.push(会话); continue }
    // 2026-12-19（GPT 二轮复核）：接回也按会话键认宿主（codex: / claude: / DSH），别统统写成 dsh
    const 绑 = 加锁做(文件, () => 换卡核心(文件, { 键: 会话, 宿主: 宿主of会话键(会话), 解绑: false, 卡引用: id, 模式: '封存' }, {}), {})
    if (绑 && 绑.ok) { if (!绑.未变) 接回.push(会话) } else 失败.push({ 会话, 错: (绑 && (绑.error || 绑.错)) || '没接回' })
  }
  const 后 = 读库(文件)
  return { ok: true, 接回, 冲突, 失败, 库: 后.ok ? 后.库 : 读.库, 版本: 后.ok ? (后.库.绑定版本 || 0) : 0, message: 接回.length ? '接回了 ' + 接回.length + ' 个会话' : '没有会话被接回' }
}

/** 人设卡管理：从卡库里移除一张已删卡（彻底删卡的最后一步；名下记忆由调用方先清掉）。 */
export function 移除已删卡(文件, 体 = {}, 选项 = {}) {
  return 改库(文件, (库) => {
    const id = String((体 && (体.卡 || 体.id)) || '').trim()
    const 卡 = 库.卡.find((x) => x.id === id)
    if (!卡) return { ok: false, error: '找不到这张人设卡' }
    if (!卡.删除于) return { ok: false, error: '先把这张人设卡删进「已删人设卡」，再彻底删除' }
    库.卡 = 库.卡.filter((x) => x.id !== id)
    for (const [会话, 卡id] of Object.entries(库.绑定)) if (卡id === id) delete 库.绑定[会话]
    return { 写: true }
  }, 选项)
}
