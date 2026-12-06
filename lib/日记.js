// lib/日记.js —— 日记的唯一写入口（2026-12-05：从「鲸躯构架」收归到铸心）。
//
// 契约 v0.5：**日记整本归铸心** —— 格式、界面、读取、写入、排序都在这儿；
// 别的插件（鲸躯构架 / 贴吧轮）只调这里的写口，别再各自写一套（记忆那边就是吃了两套写入的亏）。
//
// 一天一个 md：~/.dsh/emotion-memory/日记/YYYY-MM-DD.md
//   # 2026-12-05
//   ## 09:30 早上
//   （她自己写的话）
//
// 写的时候**按时间插到该在的位置**，不是一律接末尾：不然 00:02 写的会堆在 23:00 的
// 「夜里回顾」下面，读起来是乱的。规则：
//   · 只认段头**写明了**的时间当锚（09:30 / （23:00） / 七点 / 早上 / 傍晚…）；
//   · 认不出的段落、和「回顾 / 收尾 / 回看」这种当天收口，都不当锚 —— 猜错位置比留在原地坏；
//   · 插队时先留一份 .bak-插队，再写临时文件改名（崩在半路不会留半截日记）。
import fs from 'node:fs'
import { join } from 'node:path'

const 收尾词 = ['回顾', '收尾', '回看']
const 时段词 = [
  ['半夜', 30], ['凌晨', 60], ['清晨', 360], ['早上', 420], ['早晨', 420],
  ['上午', 570], ['白天', 660], ['中午', 720], ['午后', 810], ['下午', 900],
  ['傍晚', 1080], ['入夜', 1140], ['晚场', 1230], ['晚上', 1230], ['夜里', 1290], ['夜晚', 1290],
]
const 中文位 = { 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 }

function 中文数(s) {
  if (s === '十') return 10
  if (s.length === 1) return 中文位[s] ?? null
  const m = /^(.?)十(.?)$/.exec(s)
  if (!m) return null
  const 十位 = m[1] ? 中文位[m[1]] : 1
  const 个位 = m[2] ? 中文位[m[2]] : 0
  if (十位 == null || 个位 == null) return null
  return 十位 * 10 + 个位
}

/** 段头 → 分钟数（0~1440）；认不出、或者是收尾段，返回 null。 */
function 段键(题) {
  const t = String(题 || '')
  let m = /^(\d{1,2}):(\d{2})/.exec(t)
  if (m) return Number(m[1]) * 60 + Number(m[2])
  m = /[（(](\d{1,2}):(\d{2})[）)]/.exec(t)
  if (m) return Number(m[1]) * 60 + Number(m[2])
  for (const w of 收尾词) if (t.includes(w)) return null
  m = /([一二三四五六七八九十两]{1,3})点/.exec(t)
  if (m) {
    const n = 中文数(m[1])
    if (n != null && n >= 0 && n <= 24) return n * 60
  }
  for (const [w, 分] of 时段词) if (t.includes(w)) return 分
  return null
}

/** 'HH:MM' → 分钟数 */
const 分钟 = (时) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(时 || ''))
  return m ? Number(m[1]) * 60 + Number(m[2]) : null
}

/**
 * 新段该插在哪儿。按「行首 ## 」切段，拼回去就是原文（不动别人的一个字）。
 * 规则就一条：插到**第一个写了钟点、且比它晚**的段落前面；没有就接末尾。
 *
 * 没有「零点刚过就排最前」这种特例 —— 那是错的：
 * 2026-12-05 当天 02:45 已经写了一篇，再写 03:03 就该排在它后面，不是塞到前面。
 * 而且这条路径永远写的是**今天**这份文件，00:0x 写的时候文件通常还空着，本来就排在最前。
 * @returns {{部: string[], 处: number}} 处 = 插在 部[处] 前面；处 === 部.length 表示接末尾
 */
function 算位置(原, 新键) {
  const 部 = 原.split(/\n(?=## )/)
  if (部.length < 2) return { 部, 处: 部.length }
  for (let i = 1; i < 部.length; i++) {
    const 题 = (/^##\s+([^\n]*)/.exec(部[i]) || [])[1] || ''
    const k = 段键(题)
    if (k != null && k > 新键) return { 部, 处: i }
  }
  return { 部, 处: 部.length }
}

/** 接在末尾时要补的换行：原文已经空一行了就别再加 */
function 接在末尾(原, 段) {
  const 尾 = 原.endsWith('\n\n') ? '' : 原.endsWith('\n') ? '\n' : '\n\n'
  return 尾 + 段
}

/** 先写临时文件再改名：崩在半路也不会留半截。 */
function 写原子(文件, 文本) {
  const 临时 = 文件 + '.tmp-' + process.pid
  fs.writeFileSync(临时, 文本, 'utf8')
  try {
    fs.renameSync(临时, 文件)
  } catch (e) {
    // Windows 上目标正被别的进程开着时改名会失败：退回直接写
    try {
      fs.writeFileSync(文件, 文本, 'utf8')
      try { fs.unlinkSync(临时) } catch { /* ignore */ }
    } catch {
      try { fs.unlinkSync(临时) } catch { /* ignore */ }
      throw e
    }
  }
}

/** 真的是那一天吗（2026-13-99、2026-02-30 都不算） */
const 是日期 = (s) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''))
  if (!m) return false
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3])
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return false
  const dt = new Date(y, mo - 1, d)
  return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d
}

/**
 * 写一段日记：按时间插到该在的位置（当天没有更晚的就接末尾）。
 * 返回 { ok, 文件, 天, 位置 } 或 { ok:false, error }。
 * @param {{目录: string, 天: string, 标题?: string, 正文: string, 时间?: string, 只追加?: boolean}} e
 *   时间 = 'HH:MM'（不传用现在）；只追加 = true 时不管时间、一律接末尾
 */
export function 写日记(e = {}) {
  const 目录 = String(e.目录 || '').trim()
  const 天 = String(e.天 || '').trim()
  if (!目录) return { ok: false, error: '没给日记目录' }
  if (!是日期(天)) return { ok: false, error: '日期不对（要 YYYY-MM-DD，而且得是真日子）' }
  const 正文 = String(e.正文 || '').trim()
  if (!正文) return { ok: false, error: '正文是空的，没写' }
  const 时 = /^\d{1,2}:\d{2}$/.test(String(e.时间 || '')) ? String(e.时间) : 现在时分()
  const 标题 = String(e.标题 || '').trim().slice(0, 20) || '随手记'
  const 段 = `## ${时} ${标题}\n\n${正文}\n`
  const 文件 = join(目录, 天 + '.md')

  try {
    fs.mkdirSync(目录, { recursive: true })

    // 当天还没有：新开一份
    if (!fs.existsSync(文件)) {
      fs.writeFileSync(文件, `# ${天}\n\n${段}`, 'utf8')
      return { ok: true, 文件, 天, 位置: '新开一天' }
    }

    const 原 = fs.readFileSync(文件, 'utf8').replace(/\r\n/g, '\n')

    if (e.只追加) {
      fs.appendFileSync(文件, 接在末尾(原, 段), 'utf8')
      return { ok: true, 文件, 天, 位置: '末尾（要求只追加）' }
    }

    const { 部, 处 } = 算位置(原, 分钟(时))

    // 没有比它更晚的段落：老样子接末尾（最常见，一次 append 就够）
    if (处 >= 部.length) {
      fs.appendFileSync(文件, 接在末尾(原, 段), 'utf8')
      return { ok: true, 文件, 天, 位置: '末尾' }
    }

    // 要插队：整篇重写，先滚一份上一次的备份
    const 新 = [...部.slice(0, 处), 段, ...部.slice(处)].join('\n')
    try { fs.copyFileSync(文件, 文件 + '.bak-插队') } catch { /* 备份失败不挡写 */ }
    写原子(文件, 新)

    if (处 <= 1) return { ok: true, 文件, 天, 位置: '最前' }
    const 后一段 = ((/^##\s+([^\n]*)/.exec(部[处]) || [])[1] || '').trim()
    return { ok: true, 文件, 天, 位置: 后一段 ? `插到「${后一段}」前面` : '插在中间' }
  } catch (err) {
    return { ok: false, error: String((err && err.message) || err) }
  }
}

/** 最近有日记的日子（新在前），给页面切换用 */
export function 有日记的日子(目录, 上限 = 400) {
  const 日子 = []
  try {
    for (const 名 of fs.readdirSync(目录)) {
      const m = /^(\d{4}-\d{2}-\d{2})\.md$/.exec(String(名))
      if (m) 日子.push(m[1])
    }
  } catch { /* 还没这个目录 */ }
  日子.sort()
  日子.reverse()
  return 日子.slice(0, Math.max(1, Number(上限) || 400))
}

/**
 * 某个会话的日记目录（2026-12-06：日记按会话分本）。
 *
 * 规则：
 *   · 默认会话（家）**沿用根目录** —— 历史 33 天、世界/贴吧写进来的内容一条都不用搬；
 *   · 其他会话用 `会话-<会话id>/` 子目录，第一次写的时候自动建；
 *   · 不知道默认会话时（比如还没配家会话），所有会话都用根目录（老行为，不吓人）。
 * @param {string} 根      日记根目录（一般是 ~/.dsh/emotion-memory/日记）
 * @param {string} 会话    当前会话 id（可带 session- 前缀）
 * @param {string} 默认会话 家会话 id（可带 session- 前缀）
 */
export function 会话日记目录(根, 会话 = '', 默认会话 = '') {
  const 根s = String(根 || '').trim()
  const id = String(会话 || '').trim().replace(/^session-/, '')
  const 默 = String(默认会话 || '').trim().replace(/^session-/, '')
  if (!根s) return ''
  if (!id || !默 || id === 默) return 根s
  return join(根s, '会话-' + id)
}

export function 现在时分() {  const d = new Date()
  const 两 = (n) => String(n).padStart(2, '0')
  return 两(d.getHours()) + ':' + 两(d.getMinutes())
}

/** 本地日期 YYYY-MM-DD（不能用 toISOString 的 UTC 日期：东八区凌晨会算成前一天） */
export function 今天() {
  const d = new Date()
  const 两 = (n) => String(n).padStart(2, '0')
  return d.getFullYear() + '-' + 两(d.getMonth() + 1) + '-' + 两(d.getDate())
}
