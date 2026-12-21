// 已绑定的场景和物品随人设共享。未了留在会话书。外部预览不建账、不取锁、不认领。
import fs from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { randomUUID, createHash } from 'node:crypto'
import { 读人设库, 解析会话卡 } from './人设卡.js'
import { 卡数据目录, 关系文件, 读卡关系 } from './卡数据.js'
import { 书文件, 读关系书, 写关系书 } from './关系存储.js'
import { 带文件锁 } from './文件锁.mjs'
import { writeFileAtomicSync } from './atomic-file.mjs'
import { 可认领, 旧账主人 } from './旧账认领.js'
import { 规范化景物 } from './景物.js'

const 根 = () => join(homedir(), '.dsh')
const 路径 = name => join(根(), 'emotion-memory', name + '.json')
export const 景物文件 = id => join(卡数据目录(id), '景物.json')
const 是表 = v => v && typeof v === 'object' && !Array.isArray(v)
const 纯 = s => String(s || '').trim().replace(/^session-/, '')
function 读(f) {
  try {
    const j = JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, ''))
    if (!是表(j)) throw Error('格式不对')
    return j
  } catch (e) { if (e.code === 'ENOENT') return null; throw e }
}
function 默认家(c) {
  const id = 读(join(根(), 'worlds', 'default', 'life.json'))?.homeSessionId
  return 纯(id || (Array.isArray(c.绑定会话) ? c.绑定会话[0] : c.绑定会话))
}
function 校验(表, 旧 = false) {
  if (!是表(表)) throw Error('景物表损坏')
  const 见 = new Set()
  for (const [k, t] of Object.entries(表)) {
    if (!是表(t) || !k || Object.hasOwn(Object.prototype, k)) throw Error('景物条目损坏')
    if (旧 && !t.编号) continue
    if (!Array.isArray(t.并自 ?? [])) throw Error('合并记录损坏')
    for (const id of [t.编号, ...(t.并自 || [])]) {
      if (typeof id !== 'string' || !id || 见.has(id)) throw Error('景物编号缺失或重复')
      见.add(id)
    }
  }
}
function 读卡(id) {
  const j = 读(景物文件(id))
  if (!j) return null
  if (j.版本 !== 1 || !是表(j.人来源 || {}) || (j.认领 && !是表(j.认领))) throw Error('景物账版本或来源异常')
  校验(j.景物)
  return j
}
function 冲突(表) {
  const 叫法 = new Map()
  for (const [k, t] of Object.entries(表)) {
    for (const n of new Set([k, t.显示, ...(Array.isArray(t.别名) ? t.别名 : [])].filter(Boolean))) {
      if (!叫法.has(n)) 叫法.set(n, [])
      叫法.get(n).push(k)
    }
  }
  return [...叫法].filter(([, 键]) => 键.length > 1).map(([名字, 键]) => ({ 名字, 键 }))
}

export function 合旧景物(列, 家) {
  const 分组 = new Map()
  for (const { 会话, 表 } of 列) {
    校验(表, true)
    for (const [k, t] of Object.entries(表)) {
      if (!分组.has(k)) 分组.set(k, [])
      分组.get(k).push({ 会话, t, 时: Date.parse(t.更新 || t.首次) || 0 })
    }
  }
  const 景物 = {}, 人来源 = {}
  const 时间 = new Date().toISOString()
  for (const [k, 组] of 分组) {
    组.sort((a, b) => b.时 - a.时 || Number(b.会话 === 家) - Number(a.会话 === 家))
    const 项 = 组.map(x => x.t)
    const 取 = 字 => 项.find(t => String(t[字] || '').trim())?.[字]
    const 并 = 字 => [...new Set(项.flatMap(t => Array.isArray(t[字]) ? t[字] : []))]
    const 首次 = 项.map(t => t.首次 || t.更新).filter(v => Number.isFinite(Date.parse(v))).sort((a,b) => Date.parse(a)-Date.parse(b))[0]
    const 编号 = 取('编号') || randomUUID()
    const 并自 = [...new Set([...并('并自'), ...项.map(t => t.编号)].filter(id => id && id !== 编号))]
    景物[k] = 规范化景物({
      ...项[0], 编号, 并自, 首次, 显示: 取('显示'), 看法: 取('看法'), 总结: 取('总结'),
      看法于: 项.find(t => t.看法)?.看法于, 图: 组.find(x => x.会话 === 家)?.t.图 || 取('图'),
      别名: 并('别名'), 标签: 并('标签'), 次数: Math.max(...项.map(t => Number(t.次数) || 0)),
    })
    人来源[k] = 来源(组[0].会话, 时间)
  }
  校验(景物)
  return { 版本: 1, 景物, 人来源, 认领: { 时间, 来源会话: 列.map(x => x.会话), 条目数: 分组.size, 冲突: 冲突(景物) } }
}
function 来源(会话, 时间 = new Date().toISOString()) {
  const 宿主 = 会话.match(/^(codex|claude[^:]*):/)?.[1] || 'dsh'
  return { 宿主, 会话, 时间 }
}
function 初次(id, 家, 关, 提交) {
  const 库 = 读人设库(路径('人设卡'))
  const 列 = [], 待确认 = []
  for (const [会话, 卡] of Object.entries(库.绑定)) {
    if (卡 !== id || 关(会话)) continue
    const 已有 = 旧账主人('景物', 会话, 家)
    if (已有 && 已有 !== id) continue
    const 旧 = 读(书文件(会话, 家))
    if (!旧 || 旧.景物 === undefined) continue
    校验(旧.景物, true)
    if (!Object.keys(旧.景物).length) continue
    if (!可认领('景物', 会话, 家, id, 提交)) { 待确认.push(会话); continue }
    列.push({ 会话, 表: 旧.景物 })
  }
  const j = 合旧景物(列, 家)
  j.认领.待确认 = 待确认
  return j
}
const 写 = (f, j) => writeFileAtomicSync(f, JSON.stringify(j, null, 2))
function 身份(key) {
  const r = 解析会话卡(路径('人设卡'), key)
  if (!r.ok) throw Error('绑定不可用')
  return { id: r.卡?.id || '', 版本: r.本会话版本 || 0 }
}

export function 景物账(key, { 只读 = true, 配置, 家 } = {}) {
  try {
    key = 纯(key)
    const c = 配置 ?? 读(路径('config')) ?? {}
    const 关 = k => Array.isArray(c.不记关系会话) && c.不记关系会话.some(x => 纯(x) === k)
    if (关(key)) return { 表: {}, 关: true }
    const { id, 版本 } = 身份(key)
    家 ??= 默认家(c)
    let j, 旁本 = false
    if (id) {
      j = 读卡(id)
      if (!j && 只读) j = 初次(id, 家, 关, false)
      if (!j) j = 带文件锁(景物文件(id), () => {
        const 已 = 读卡(id)
        if (已) return 已
        const 新 = 初次(id, 家, 关, true)
        if (身份(key).id !== id) throw Error('换卡中')
        新.来源 = 来源(key)
        写(景物文件(id), 新)
        return 新
      })
    } else {
      旁本 = !可认领('景物', key, 家, '')
      const 选 = { 默认: 家, 旁本 }
      const f = 书文件(key, 家, 旁本)
      // 单查景物不能抢先建一本空的默认账，否则更早的 state 里的人际与未了会丢掉认领机会。
      j = 读(f) || {}
      if (j.错) throw Error(j.错)
      if (j.景物 === undefined) j.景物 = {}
      校验(j.景物, true)
      if (!只读 && Object.values(j.景物).some(t => !t.编号)) {
        j = 带文件锁(f, () => {
          const 新 = 读关系书(key, 选)
          if (新.错 || 身份(key).id) throw Error('会话状态已变化')
          校验(新.景物, true)
          for (const t of Object.values(新.景物)) t.编号 ||= randomUUID()
          校验(新.景物)
          if (!写关系书(key, { 景物: 新.景物 }, 选).ok) throw Error('景物编号保存失败')
          return 新
        })
      }
    }
    const 撞 = 冲突(j.景物)
    const 待 = (j.认领?.待确认 || []).filter(k => !旧账主人('景物', k, 家)).length
    const 提示 = (撞.length ? '有 ' + 撞.length + ' 个叫法重名，请核对后再决定是否并入。' : '') +
      (待 ? '有 ' + 待 + ' 本旧景物账归属待确认，未自动导入。' : '')
    return { 表: j.景物, 卡id: id, key, 版本, 家, 旁本, 提示 }
  } catch { return { 表: {}, 错: '景物卡或认领记录读不了，请检查原文件' } }
}

// 持锁后比对读入的原表，拒绝用并发旧快照替换新表。
export function 提交景物(基, 表) {
  if (!基 || 基.错 || 基.关) return false
  const { key, 卡id: id, 版本, 家, 旁本 } = 基
  try {
    校验(表)
    return 带文件锁(id ? 景物文件(id) : 书文件(key, 家, 旁本), () => {
      const 现 = 身份(key)
      if (现.id !== id || 现.版本 !== 版本) return false
      const 需迁 = !id && !旁本 && key === 家 && !fs.existsSync(书文件(key, 家))
      const 旧 = 需迁 ? 读(路径('state')) : null
      const j = id ? 读卡(id) : 读关系书(key, { 默认: 家, 旁本, 旧关系: 旧?.关系, 旧未了: 旧?.未了 })
      if (!j || j.错 || JSON.stringify(j.景物) !== JSON.stringify(基.表)) return false
      if (!id) return 写关系书(key, { 景物: 表 }, { 默认: 家, 旁本 }).ok
      j.来源 = 来源(key)
      j.人来源 ||= {}
      for (const [k, t] of Object.entries(表)) {
        if (JSON.stringify(t) !== JSON.stringify(j.景物[k])) j.人来源[k] = j.来源
      }
      for (const k of Object.keys(j.人来源)) if (!Object.hasOwn(表,k)) delete j.人来源[k]
      j.景物 = 表
      写(景物文件(id), j)
      return true
    })
  } catch { return false }
}

// 只向主人面板返回来源、数量和确认指纹，不把未认领内容交给模型。
// 当前会话的旧账未确权（包括首次认领时关了关系的会话），可手动补入缺项。

function 待接(key, 家, 栏) {
  const r = 解析会话卡(路径('人设卡'), key)
  const id = r.卡?.id
  if (!r.ok || !id || !['景物','关系'].includes(栏)) return null
  if (栏 === '关系' && key !== 家) return null
  const 归属 = 旧账主人(栏, key, 家)
  if (归属 && 归属 !== id) return null
  const 目标 = 栏 === '景物' ? 读卡(id) : 读卡关系(id).数据
  if (!目标 || (栏 === '关系' ? 目标.认领?.从 : 目标.认领?.来源会话?.includes(key))) return null
  if (栏 === '关系' && !可认领(栏,key,家,id,false,true)) return null
  const 旧 = 读(书文件(key, 家))?.[栏]
  if (!是表(旧) || !Object.keys(旧).length) return null
  if (栏 === '景物') 校验(旧,true)
  const 现 = 目标[栏] || {}
  const 补 = Object.fromEntries(Object.entries(旧).filter(([k,t]) => !Object.hasOwn(现,k) &&
    !Object.hasOwn(Object.prototype,k) && 是表(t)))
  const 数 = Object.keys(补).length
  if (!数) return null
  const 签 = createHash('sha256').update(JSON.stringify([key,家,栏,id,r.卡.名,r.本会话版本,旧,目标])).digest('hex')
  return { id, 目标, 补, 信息: { 会话:key, 栏, 签, 数, 名:r.卡.名, 跳过:Object.keys(旧).length-数 } }
}
export function 待确认旧账(key, 家) {
  const 列 = []
  for (const 栏 of ['关系','景物']) {
    try {
      const r = 待接(key, 家, 栏)
      if (r) 列.push(r.信息)
    } catch { /* 无法核实，面板不提供导入按钮 */ }
  }
  return 列
}
export function 确认旧账({ 会话:key, 栏, 签 }, 家) {
  return 带文件锁(路径('人设卡'), () => {
    const { id } = 身份(key)
    if (!id || !签 || !['关系','景物'].includes(栏)) throw Error('请重新核对人设卡')
    const f = 栏 === '景物' ? 景物文件(id) : 关系文件(id)
    return 带文件锁(f, () => {
      const r = 待接(key, 家, 栏)
      if (!r || r.信息.签 !== 签) throw Error('旧账或绑定已变化，请刷新后重试')
      const j = r.目标
      const 加 = 栏 === '景物' ? 合旧景物([{ 会话:key, 表:r.补 }], 家).景物 : r.补
      j[栏] = { ...j[栏], ...加 }
      j.来源 = { ...来源(key), 主人确认:true }
      j.人来源 ||= {}
      for (const k of Object.keys(加)) j.人来源[k] = j.来源
      if (栏 === '景物') {
        校验(j.景物)
        j.认领 ||= {}
        j.认领.来源会话 = [...(j.认领.来源会话 || []), key]
        j.认领.待确认 = (j.认领.待确认 || []).filter(k => k !== key)
        j.认领.冲突 = 冲突(j.景物)
        j.认领.条目数 = Object.keys(j.景物).length
      } else j.认领 = { 从:key, 时间:j.来源.时间, 人数:r.信息.数, 主人确认:true }
      if (!可认领(栏,key,家,id,true,true)) throw Error('其他人设已认领')
      写(f,j)
      return { ok:true, 数:r.信息.数 }
    })
  })
}
