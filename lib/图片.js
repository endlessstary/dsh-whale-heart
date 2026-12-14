// lib/图片.js —— 铸心自己的图片库（2026-12-09）
//
// 为什么要有它：景物卡里「图像」这一类的物品（照片、油画、截图、梗图）光有态度没有图，
// 卡面就只是四个百分比。图库把图片存在插件自己的数据目录里，不依赖世界控制台的相册。
//
// 约定（2026-12-09，主人定的）：
//   · **一张图片一条关系卡**——同一角色 / 同一事物的不同图，感情和看法也可能不一样，
//     所以不把图攒成一册、也不做「相册」页；「相册」就是物品里标签含「图像」的那些卡。
//   · 图库只管**存图**（文件 + 索引），卡怎么想由她自己用 emo_scene 写；
//     存进来不等于建卡，挂到哪张卡也由她自己挑。
//   · 存储：`~/.dsh/emotion-memory/图片/<id>.<ext>` + `图片/索引.json`
//     索引：{ 版本: 1, 图: { [id]: { 文件, 说明, 标签, 保存于, 来源, 宽, 高, 字节 } } }
//
// 图片是原样拷贝（不做转码）：转码要装 sharp，而且会改掉她「看到的原图」。
import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync, statSync, rmSync } from 'node:fs'
import { join, extname } from 'node:path'
import { randomUUID } from 'node:crypto'
import { writeFileAtomicSync } from './atomic-file.mjs'

const 版本 = 1
export const 图片后缀 = ['.png', '.jpg', '.jpeg', '.webp', '.gif']

const 类型表 = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
}

function 读JSON(路径) {
  try {
    const s = readFileSync(路径, 'utf8')
    return JSON.parse(s && s.charCodeAt(0) === 0xFEFF ? s.slice(1) : s)
  } catch { return null }
}

export function 图片目录(数据目录) { return join(数据目录, '图片') }
function 索引路径(数据目录) { return join(图片目录(数据目录), '索引.json') }

/** 2026-12-15（GPT 复核 #02）：把「索引不存在」和「索引读不了」分开。
 *  以前读失败一律当空表 —— 收图时一写，旧索引就被空表盖掉了（图还在、全成了孤儿）。
 *  返回 { 索引, 新建?, 错? }；错有值时调用方**不能写**。 */
export function 读索引结果(数据目录) {
  const 空 = { 版本, 图: {} }
  const 路 = 索引路径(数据目录)
  let 文 = ''
  try { 文 = readFileSync(路, 'utf8') } catch (e) {
    const 码 = String((e && e.code) || '')
    if (码 === 'ENOENT') return { 索引: 空, 新建: true }
    return { 索引: 空, 错: '索引读不了（' + (码 || (e && e.message) || '未知错误') + '）' }
  }
  let j = null
  try { j = JSON.parse(文 && 文.charCodeAt(0) === 0xFEFF ? 文.slice(1) : 文) } catch { return { 索引: 空, 错: '索引 JSON 坏了' } }
  if (!j || typeof j !== 'object' || !j.图 || typeof j.图 !== 'object' || Array.isArray(j.图)) return { 索引: 空, 错: '索引内容不是一张图库表' }
  return { 索引: { 版本, 图: j.图 } }
}

export function 读索引(数据目录) { return 读索引结果(数据目录).索引 }

export function 写索引(数据目录, 索引) {
  const 目 = 图片目录(数据目录)
  mkdirSync(目, { recursive: true })
  const 清 = { 版本, 图: {} }
  for (const [id, t] of Object.entries((索引 && 索引.图) || {})) {
    if (!t || !t.文件) continue
    清.图[id] = {
      文件: String(t.文件),
      说明: String(t.说明 || '').slice(0, 300),
      标签: Array.isArray(t.标签) ? t.标签.map((x) => String(x || '').slice(0, 20)).filter(Boolean).slice(0, 8) : [],
      保存于: String(t.保存于 || new Date().toISOString()),
      来源: String(t.来源 || '').slice(0, 60),
      宽: Math.max(0, Math.round(Number(t.宽) || 0)),
      高: Math.max(0, Math.round(Number(t.高) || 0)),
      字节: Math.max(0, Math.round(Number(t.字节) || 0)),
    }
  }
  // 2026-12-15（GPT 复核 #02）：同目录临时文件 + 改名 —— 写一半崩了也不会把索引留成半截。
  writeFileAtomicSync(索引路径(数据目录), JSON.stringify(清, null, 2))
  return 清
}

/** 从本地文件收一张图进库。返回 { ok, id?, error? }。重复收同一张不合并（每张图是独立的一条）。 */
export function 存图(数据目录, 源路径, 参 = {}) {
  try {
    const 源 = String(源路径 || '').trim()
    if (!源) return { ok: false, error: '要给我一个图片路径' }
    if (!existsSync(源)) return { ok: false, error: '找不到这个文件：' + 源 }
    const 后 = extname(源).toLowerCase()
    if (!图片后缀.includes(后)) return { ok: false, error: '只认 png / jpg / webp / gif 这几种图片（这个是 ' + (后 || '没有后缀') + '）' }
    const 大 = statSync(源).size
    if (大 > 20 * 1024 * 1024) return { ok: false, error: '这张图有 ' + (大 / 1048576).toFixed(1) + 'MB，太大了（上限 20MB）' }
    const 目 = 图片目录(数据目录)
    mkdirSync(目, { recursive: true })
    // 2026-12-15（GPT 复核 #02）：索引读不了就不动（以前读失败当空表，一写就把旧索引盖掉了）
    const 读 = 读索引结果(数据目录)
    if (读.错) return { ok: false, error: '图库索引这会儿读不了（' + 读.错 + '），没存（原来那份没动）' }
    const id = 'img-' + randomUUID().replace(/-/g, '').slice(0, 16)
    const 文件 = id + 后
    const 路 = join(目, 文件)
    copyFileSync(源, 路)
    const 索引 = 读.索引
    索引.图[id] = {
      文件,
      说明: String(参.说明 || '').slice(0, 300),
      标签: Array.isArray(参.标签) ? 参.标签 : String(参.标签 || '').split(/[,，、\s]+/).filter(Boolean),
      保存于: new Date().toISOString(),
      来源: String(参.来源 || '本地文件').slice(0, 60),
      宽: 参.宽 || 0,
      高: 参.高 || 0,
      字节: 大,
    }
    try { 写索引(数据目录, 索引) } catch (e) {
      try { rmSync(路, { force: true }) } catch { /* 回滚不了也只能报错 */ }
      return { ok: false, error: '图像拷贝好了，但索引写不进去（' + String((e && e.code) || (e && e.message) || e) + '），这张没进库（库里的索引没动）' }
    }
    return { ok: true, id }
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) }
  }
}

/** 列表：按保存时间新的在前。 */
export function 列图(数据目录) {
  const 索引 = 读索引(数据目录)
  return Object.entries(索引.图)
    .map(([id, t]) => ({ id, ...t }))
    .sort((a, b) => String(b.保存于).localeCompare(String(a.保存于)))
}

/** 取一张图的真实文件；找不到返回 null。 */
export function 取图(数据目录, id) {
  const 键 = String(id || '').trim()
  if (!/^img-[a-z0-9]{6,40}$/i.test(键)) return null
  const t = 读索引(数据目录).图[键]
  if (!t) return null
  const 路 = join(图片目录(数据目录), t.文件)
  if (!existsSync(路)) return null
  return { 路径: 路, 类型: 类型表[extname(t.文件).toLowerCase()] || 'application/octet-stream', 条: t }
}

/** 删一张图（文件 + 索引）。只删库里的副本，不碰原文件。
 *  2026-12-15（GPT 复核 #02）：先原子写索引（去掉这一条）、再删文件；
 *  文件删不掉（被占 / 是只读 / 路径不对）就把索引恢复成原样再报错，不留「索引没了、文件还在」的半截账。 */
export function 删图(数据目录, id) {
  const 键 = String(id || '').trim()
  if (!/^img-[a-z0-9]{6,40}$/i.test(键)) return { ok: false, error: 'id 不对' }
  const 读 = 读索引结果(数据目录)
  if (读.错) return { ok: false, error: '图库索引这会儿读不了（' + 读.错 + '），没删' }
  if (读.新建) return { ok: false, error: '库里没有这张' }
  const 原 = 读.索引
  const t = 原.图[键]
  if (!t) return { ok: false, error: '库里没有这张' }
  const 新 = { 版本, 图: { ...原.图 } }
  delete 新.图[键]
  try { 写索引(数据目录, 新) } catch (e) {
    return { ok: false, error: '索引写不进去（' + String((e && e.code) || (e && e.message) || e) + '），没删' }
  }
  try {
    rmSync(join(图片目录(数据目录), t.文件), { force: true })
  } catch (e) {
    let 恢复 = true
    try { 写索引(数据目录, 原) } catch { 恢复 = false }
    return {
      ok: false,
      error: '图删不掉（' + String((e && e.code) || (e && e.message) || e) + '）'
        + (恢复 ? '，索引已恢复，这次没删成' : '；索引恢复也失败了，请再删一次'),
    }
  }
  return { ok: true }
}

/** 这张图挂在哪张景物卡上（反过来查，避免两张卡抢同一张图）。返回景物名或空。 */
export function 谁挂着(景表 = {}, id) {
  const 键 = String(id || '')
  if (!键) return ''
  for (const [名, 条] of Object.entries(景表 || {})) {
    if (条 && String(条.图 || '') === 键) return 名
  }
  return ''
}

/** 面板用：一行说明（给工具和列表用）。 */
export function 图的话(t = {}) {
  const 段 = []
  if (t.说明) 段.push(String(t.说明).slice(0, 60))
  if (Array.isArray(t.标签) && t.标签.length) 段.push('标签：' + t.标签.join('、'))
  if (t.宽 && t.高) 段.push(t.宽 + '×' + t.高)
  return 段.join(' · ') || '（没写说明）'
}
