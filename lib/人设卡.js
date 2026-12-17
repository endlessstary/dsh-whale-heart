// lib/人设卡.js —— 人设卡（2026-12-17）：一份「她是怎样的一条鱼」，
// 存成卡库（多张卡）+ 会话绑定；每张卡四段字。
// 只读 / 写自己的数据文件，拼给提示词的文本由 人设文本(库, 会话) 给。
import { readFileSync, existsSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { writeFileAtomicSync } from './atomic-file.mjs'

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
  return { 卡: [], 绑定: {} }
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
  return 规范化人设库(JSON.parse(去BOM))
}

export function 写人设库(文件, 库) {
  const 干净 = 规范化人设库(库)
  writeFileAtomicSync(文件, JSON.stringify(干净, null, 2))
  return 干净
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
