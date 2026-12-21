// 旧书两栏分别确权。先保留来源归属再写目的账，崩溃时只允许同卡重试。
import fs from 'node:fs'
import { basename, join } from 'node:path'
import { 卡数据根, 卡数据目录 } from './卡数据.js'
import { 带文件锁 } from './文件锁.mjs'
import { writeFileAtomicSync } from './atomic-file.mjs'
import { 读换卡记录, 读换卡边界, 规范键 } from './换卡.js'
import { 书文件 } from './关系存储.js'

const 文件 = () => join(卡数据根(), '旧账认领.json')
const 来源键 = (栏, key, 家) => 栏 + '/' + basename(书文件(key, 家)).toLowerCase()
function 读取(路径) {
  try { return JSON.parse(fs.readFileSync(路径, 'utf8').replace(/^\uFEFF/, '')) }
  catch (e) { if (e.code === 'ENOENT') return undefined; throw e }
}
function 读账() {
  const j = 读取(文件())
  if (j === undefined) return { 版本: 1, 归属: {} }
  if (j?.版本 !== 1 || !j.归属 || typeof j.归属 !== 'object' || Array.isArray(j.归属)) throw Error('旧账认领记录异常')
  return j
}

// 老版本只在目标人际账上记了认领.从。换了家的会话号，默认.json 仍是同一份。
function 旧人际归属() {
  let 目录
  try { 目录 = fs.readdirSync(卡数据根(), { withFileTypes: true }) }
  catch (e) { if (e.code === 'ENOENT') return []; throw e }
  return 目录.filter(d => d.isDirectory() && 读取(join(卡数据根(), d.name, '关系.json'))?.认领?.从).map(d => d.name)
}

export function 旧账主人(栏, key, 家) {
  const 已 = 读账().归属[来源键(栏, key, 家)]
  if (已 !== undefined && !已?.卡id) throw Error('旧账归属异常')
  return 已?.卡id || ''
}

export function 可认领(栏, key, 家, 卡id, 提交 = false, 主人确认 = false) {
  const 查 = () => {
    const 账 = 读账()
    const k = 来源键(栏, key, 家)
    const 已 = 账.归属[k]
    if (已 !== undefined) {
      if (!已?.卡id) throw Error('旧账归属异常')
      return 已.卡id === 卡id
    }
    const 历史 = 读换卡记录()
    if (!历史.ok) throw Error('换卡记录读不了')
    const 宿主 = String(key).match(/^(codex|claude):/)?.[1] || 'dsh'
    const 界 = 读换卡边界(key, 宿主)
    if (!界.ok) throw Error('换卡边界读不了')
    if (!主人确认 && 界.边界?.旧卡id && 界.边界.旧卡id !== 卡id) return false
    if (!主人确认 && 历史.记录.records.some(r => r.会话 === 规范键(key) &&
      [r.从, r.到].some(id => id && id !== 卡id))) return false
    if (规范键(key) === 规范键(家)) {
      const 他卡 = 旧人际归属().some(id => id !== basename(卡数据目录(卡id)))
      if (他卡 && (栏 === '关系' || !主人确认)) return false
    }
    if (提交 && 卡id) {
      账.归属[k] = { 卡id, 会话: key, 主人确认, 时间: new Date().toISOString() }
      writeFileAtomicSync(文件(), JSON.stringify(账, null, 2))
    }
    return true
  }
  return 提交 ? 带文件锁(文件(), 查, { 名字: '旧账认领' }) : 查()
}
