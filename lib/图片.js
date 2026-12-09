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

export function 读索引(数据目录) {
  const 空 = { 版本, 图: {} }
  const j = 读JSON(索引路径(数据目录))
  if (!j || typeof j !== 'object' || !j.图 || typeof j.图 !== 'object') return 空
  return { 版本, 图: j.图 }
}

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
  writeFileSync(索引路径(数据目录), JSON.stringify(清, null, 2), 'utf8')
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
    const id = 'img-' + randomUUID().replace(/-/g, '').slice(0, 16)
    const 文件 = id + 后
    copyFileSync(源, join(目, 文件))
    const 索引 = 读索引(数据目录)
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
    写索引(数据目录, 索引)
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

/** 删一张图（文件 + 索引）。只删库里的副本，不碰原文件。 */
export function 删图(数据目录, id) {
  const 键 = String(id || '').trim()
  if (!/^img-[a-z0-9]{6,40}$/i.test(键)) return { ok: false, error: 'id 不对' }
  const 索引 = 读索引(数据目录)
  const t = 索引.图[键]
  if (!t) return { ok: false, error: '库里没有这张' }
  try { rmSync(join(图片目录(数据目录), t.文件), { force: true }) } catch { /* ignore */ }
  delete 索引.图[键]
  写索引(数据目录, 索引)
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
