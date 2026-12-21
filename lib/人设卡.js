// lib/人设卡.js —— 人设卡（2026-12-17）：一份「她是怎样的一条鱼」，
// 存成卡库（多张卡）+ 会话绑定；每张卡四段字。
// 只读 / 写自己的数据文件，拼给提示词的文本由 人设文本(库, 会话) 给。
import { readFileSync, existsSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { writeFileAtomicSync } from './atomic-file.mjs'
import { 带文件锁 } from './文件锁.mjs'

/** 四段在页面和提示词里的固定顺序。 */
export const 人设字段 = ['她是谁', '她是什么样的鱼', '她会如何说话', '补充']

const 字段上限 = 8000
const 名字上限 = 40

function 文本(v, 上限 = 字段上限) {
  if (v == null) return ''
  const s = String(v).replace(/\r\n?/g, '\n').trim()
  return s.length > 上限 ? s.slice(0, 上限) : s
}

export function 空人设库() {
  return { 卡: [], 绑定: {}, 绑定版本: 0, 会话版本: {} }
}

/** 卡是不是在「已删人设卡」里（软删：卡档和 id 还留着，方便恢复）。 */
export function 是已删卡(卡) {
  return Boolean(卡 && 卡.删除于)
}

/** 把盘上/请求里来的东西整理成能用的形状：丢坏条目，绑定只留指向现役卡的，会话键去掉 session- 前缀。 */
export function 规范化人设库(原) {
  const 出 = 空人设库()
  const 见 = new Set()
  const 活id = new Set()
  for (const x of Array.isArray(原 && 原.卡) ? 原.卡 : []) {
    if (!x || typeof x !== 'object') continue
    const id = String(x.id || '').trim()
    if (!id || 见.has(id)) continue
    见.add(id)
    const 删于 = String(x.删除于 || '').trim()
    const 原绑定 = 删于 && Array.isArray(x.原绑定)
      ? [...new Set(x.原绑定.map((v) => String(v || '').trim().replace(/^session-/, '')).filter(Boolean))]
      : []
    const 卡 = {
      id,
      名: 文本(x.名, 名字上限) || '没起名的人设卡',
      更新于: String(x.更新于 || ''),
      ...(删于 ? { 删除于: 删于, ...(原绑定.length ? { 原绑定 } : {}) } : {}),
    }
    for (const k of 人设字段) 卡[k] = 文本(x[k])
    出.卡.push(卡)
    if (!删于) 活id.add(id)
  }
  const 绑定原 = (原 && 原.绑定 && typeof 原.绑定 === 'object') ? 原.绑定 : {}
  for (const [k0, v0] of Object.entries(绑定原)) {
    const k = String(k0 || '').trim().replace(/^session-/, '')
    const id = String(v0 || '').trim()
    if (!k || !id || !活id.has(id)) continue
    出.绑定[k] = id
  }
  // 2026-12-18（GPT 复核 #2）：绑定版本（每次绑定表改了 +1，甲→乙→甲也会变）
  出.绑定版本 = (原 && Number.isInteger(原.绑定版本) && 原.绑定版本 >= 0) ? 原.绑定版本 : 0
  // 2026-12-19（GPT 二轮复核 #3）：每个会话最后一次绑定变更的版本（别的会话换卡不影响它）
  const 版本原 = (原 && 原.会话版本 && typeof 原.会话版本 === 'object' && !Array.isArray(原.会话版本)) ? 原.会话版本 : {}
  for (const [k0, v0] of Object.entries(版本原)) {
    const k = String(k0 || '').trim().replace(/^session-/, '')
    if (!k || !(Number.isInteger(v0) && v0 >= 0)) continue
    出.会话版本[k] = v0
  }
  return 出
}

export function 活跃卡们(库) {
  return 规范化人设库(库).卡.filter((x) => !x.删除于)
}

export function 已删卡们(库) {
  return 规范化人设库(库).卡.filter((x) => x.删除于)
}

export function 读人设库(文件) {
  if (!existsSync(文件)) return 空人设库()
  const 原文 = readFileSync(文件, 'utf8')
  const 去BOM = 原文 && 原文.charCodeAt(0) === 0xFEFF ? 原文.slice(1) : 原文
  const 原 = JSON.parse(去BOM)
  // 2026-12-18（GPT 复核）：结构坏了要报错，别在 CLI / 管理页里把它规范成空表又写回去
  if (!原 || typeof 原 !== 'object' || Array.isArray(原)) throw new Error('人设卡文件格式不对')
  if ('卡' in 原 && !Array.isArray(原.卡)) throw new Error('人设卡列表格式不对')
  if ('绑定' in 原 && (!原.绑定 || typeof 原.绑定 !== 'object' || Array.isArray(原.绑定))) throw new Error('人设卡绑定表格式不对')
  if ('绑定版本' in 原 && !(Number.isInteger(原.绑定版本) && 原.绑定版本 >= 0)) throw new Error('人设卡绑定版本格式不对')
  if ('会话版本' in 原 && (!原.会话版本 || typeof 原.会话版本 !== 'object' || Array.isArray(原.会话版本))) throw new Error('人设卡会话版本格式不对')
  if (原.会话版本 && typeof 原.会话版本 === 'object') {
    for (const v of Object.values(原.会话版本)) {
      if (!(Number.isInteger(v) && v >= 0)) throw new Error('人设卡会话版本格式不对')
    }
  }
  return 规范化人设库(原)
}

export function 写人设库(文件, 库) {
  const 干净 = 规范化人设库(库)
  // 2026-12-18（GPT 复核 #2）：绑定表一改，版本自动 +1（包括甲→乙→甲）。
  //   旧文件坏了就拒绝写回（别把它冲成空表）；没改绑定（只改卡文本）则版本不动。
  let 旧 = null
  if (existsSync(文件)) {
    try { 旧 = 读人设库(文件) } catch (e) { throw new Error('人设卡文件坏了，没有写回：' + ((e && e.message) || e)) }
  }
  const 旧绑 = JSON.stringify(旧 ? 旧.绑定 : {})
  const 新绑 = JSON.stringify(干净.绑定)
  const 旧版 = 旧 && Number.isInteger(旧.绑定版本) && 旧.绑定版本 >= 0 ? 旧.绑定版本 : 0
  const 传入版 = Number.isInteger(干净.绑定版本) && 干净.绑定版本 >= 0 ? 干净.绑定版本 : 0
  const 此次版 = 旧绑 !== 新绑 ? Math.max(旧版, 传入版) + 1 : Math.max(旧版, 传入版)
  干净.绑定版本 = 此次版
  // 2026-12-19（GPT 二轮复核 #3）：按会话记版本 —— 只把这次变了的键写成新版本；
  //   没变的键保留原值（旧库第一次升级时按旧全局版本补一份，旧的待截断边界还能对上）
  const 新会话版本 = { ...(干净.会话版本 || {}) }
  const 旧绑定 = (旧 && 旧.绑定 && typeof 旧.绑定 === 'object') ? 旧.绑定 : {}
  const 所有键 = new Set([...Object.keys(旧绑定), ...Object.keys(干净.绑定 || {})])
  for (const k of 所有键) {
    const 变 = String(旧绑定[k] || '') !== String((干净.绑定 || {})[k] || '')
    if (变) 新会话版本[k] = 此次版
    else if (!Number.isInteger(新会话版本[k])) 新会话版本[k] = 旧版
  }
  干净.会话版本 = 新会话版本
  writeFileAtomicSync(文件, JSON.stringify(干净, null, 2))
  return 干净
}

/** 人设卡的跨进程文件锁（2026-12-18）：同一份 人设卡.json 的「读-改-写」一次只让一个进程做。 */
export function 人设卡加锁(文件, 任务, 选项 = {}) {
  return 带文件锁(文件, 任务, { 名字: '人设卡文件', ...(选项 && typeof 选项 === 'object' ? 选项 : {}) })
}

/**
 * 读人设卡文件并解析某个会话的绑定，给「读不了 / 卡对不上」留出单独的状态（2026-12-18 复核）：
 *   { ok: true, 卡: null }   → 没绑定（无卡）
 *   { ok: true, 卡: {...} }  → 绑了一张现役卡
 *   { ok: false, 错, 态 }    → 读不了 / 文件坏了 / 绑的卡已删或悬空 —— 调用方别当成无卡
 */
export function 解析会话卡(文件, 会话) {
  const k = String(会话 == null ? '' : 会话).trim().replace(/^session-/, '')
  if (!k) return { ok: true, 卡: null, 版本: 0 }
  if (!existsSync(文件)) return { ok: true, 卡: null, 版本: 0 }
  let 原
  try {
    const 原文 = readFileSync(文件, 'utf8')
    const 去BOM = 原文 && 原文.charCodeAt(0) === 0xFEFF ? 原文.slice(1) : 原文
    原 = JSON.parse(去BOM)
  } catch (e) {
    return { ok: false, 错: '读人设卡失败：' + ((e && e.message) || e), 态: '坏' }
  }
  if (!原 || typeof 原 !== 'object' || Array.isArray(原)) return { ok: false, 错: '人设卡文件格式不对', 态: '坏' }
  if ('绑定' in 原 && (!原.绑定 || typeof 原.绑定 !== 'object' || Array.isArray(原.绑定))) {
    return { ok: false, 错: '人设卡绑定表格式不对', 态: '坏' }
  }
  if ('绑定版本' in 原 && !(Number.isInteger(原.绑定版本) && 原.绑定版本 >= 0)) return { ok: false, 错: '人设卡绑定版本格式不对', 态: '坏' }
  if ('会话版本' in 原 && (!原.会话版本 || typeof 原.会话版本 !== 'object' || Array.isArray(原.会话版本))) return { ok: false, 错: '人设卡会话版本格式不对', 态: '坏' }
  if (原.会话版本 && typeof 原.会话版本 === 'object' && Object.values(原.会话版本).some((v) => !(Number.isInteger(v) && v >= 0))) {
    return { ok: false, 错: '人设卡会话版本格式不对', 态: '坏' }
  }
  const 绑定版本 = Number.isInteger(原.绑定版本) && 原.绑定版本 >= 0 ? 原.绑定版本 : 0
  const 绑定原 = 原.绑定 || {}
  const 本会话版本 = (原.会话版本 && Number.isInteger(原.会话版本[k]) && 原.会话版本[k] >= 0) ? 原.会话版本[k] : 绑定版本
  let id = ''
  for (const [k0, v0] of Object.entries(绑定原)) {
    if (String(k0 || '').trim().replace(/^session-/, '') === k && v0) { id = String(v0).trim(); break }
  }
  if (!id) {
    // 绑定的卡被软删后，绑定表里那一条会被摘掉、记进已删卡的「原绑定」；
    // 这种会话不能当成无卡组（别让它读到无归属的共享层）
    const 卡们 = Array.isArray(原.卡) ? 原.卡 : []
    const 原绑 = 卡们.find((x) => x && x.删除于 && Array.isArray(x.原绑定) &&
      x.原绑定.some((z) => String(z || '').trim().replace(/^session-/, '') === k))
    if (原绑) return { ok: false, 错: '绑定的人设卡「' + (原绑.名 || 原绑.id || '') + '」已删除', 态: '已删', 本会话版本 }
    return { ok: true, 卡: null, 版本: 绑定版本, 本会话版本 }
  }
  const 卡们 = Array.isArray(原.卡) ? 原.卡 : []
  const 找到 = 卡们.find((x) => x && String(x.id || '').trim() === id)
  if (!找到) return { ok: false, 错: '绑定的人设卡「' + id + '」不在了', 态: '悬空', 本会话版本 }
  if (找到.删除于) return { ok: false, 错: '绑定的人设卡「' + (找到.名 || id) + '」已删除', 态: '已删', 本会话版本 }
  const 干净 = 规范化人设库(原)
  const 卡 = 干净.卡.find((x) => x.id === id && !x.删除于)
  if (!卡) return { ok: false, 错: '绑定的人设卡「' + id + '」无效', 态: '无效', 本会话版本 }
  return { ok: true, 卡, 版本: 绑定版本, 本会话版本 }
}

/**
 * 绑定快照（2026-12-18）：给外部写入口在「收到请求」那一刻记下这间会话的卡与绑定版本，
 * 提交时再复核。版本每次绑定表变化都会 +1，所以甲→乙→甲也会让旧快照对不上。
 */
export function 取绑定快照(文件, 会话) {
  const r = 解析会话卡(文件, 会话)
  if (!r.ok) {
    return { ok: false, 版本: Number.isInteger(r.版本) ? r.版本 : null, 本会话版本: Number.isInteger(r.本会话版本) ? r.本会话版本 : null, 卡id: '', 态: r.态 || '坏', 错: r.错 || '人设卡对不上' }
  }
  return {
    ok: true,
    版本: Number.isInteger(r.版本) ? r.版本 : 0,
    本会话版本: Number.isInteger(r.本会话版本) ? r.本会话版本 : (Number.isInteger(r.版本) ? r.版本 : 0),
    卡id: r.卡 ? r.卡.id : '',
    态: r.卡 ? '有卡' : '无卡',
  }
}

export function 取会话卡(库, 会话) {
  const 干净 = 规范化人设库(库)
  const k = String(会话 == null ? '' : 会话).trim().replace(/^session-/, '')
  const id = 干净.绑定[k] || ''
  return 干净.卡.find((x) => x.id === id && !x.删除于) || null
}

/** 四段拼给提示词；空卡 / 空段不出现。 */
export function 拼人设文本(卡) {
  if (!卡 || typeof 卡 !== 'object') return ''
  const 段们 = 人设字段
    .map((k) => { const v = 文本(卡[k]); return v ? { 名: k, 文: v } : null })
    .filter(Boolean)
  if (!段们.length) return ''
  const 名 = 文本(卡.名, 名字上限) || '没起名的人设卡'
  return '【人设卡：' + 名 + '】\n' + 段们.map((x) => x.名 + '：\n' + x.文).join('\n\n')
}

export function 人设文本(库, 会话) {
  return 拼人设文本(取会话卡(库, 会话))
}

export function 新卡id(已有卡们 = []) {
  const 有 = new Set((已有卡们 || []).map((x) => String((x && x.id) || '')))
  for (let i = 0; i < 20; i++) {
    const id = 'persona-' + randomUUID().slice(0, 8)
    if (!有.has(id)) return id
  }
  return 'persona-' + Date.now().toString(36)
}

/** 新建时的默认卡名：不传就「新的人设卡」，撞了加数字。 */
export function 唯一卡名(卡们 = [], 想 = '') {
  const 活卡们 = (卡们 || []).filter((x) => x && !x.删除于)
  const 有 = new Set(活卡们.map((x) => String(x.名 || '').toLowerCase()))
  const 基 = 文本(想, 名字上限) || '新的人设卡'
  if (!有.has(基.toLowerCase())) return 基
  for (let n = 2; n < 1000; n++) {
    const 试 = 基 + ' ' + n
    if (!有.has(试.toLowerCase())) return 试
  }
  return 基 + ' ' + Date.now().toString(36)
}

export function 校验卡名(卡们 = [], 名 = '', 自己id = '') {
  const n = 文本(名, 名字上限)
  if (!n) return { ok: false, error: '卡名不能是空的' }
  const 撞 = (卡们 || []).find((x) => x && !x.删除于 && x.id !== 自己id && String(x.名 || '').toLowerCase() === n.toLowerCase())
  if (撞) return { ok: false, error: '已经有一张叫「' + n + '」的人设卡了' }
  return { ok: true, 名: n }
}
