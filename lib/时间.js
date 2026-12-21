// lib/时间.js —— 时间线索与「时间造成的联想」（2026-12-19，第十项②）
//
// 做什么：把「现在是夜里 / 今天是某个节日」当成一条线索，去勾记忆里「同一夜 / 同一个节日」的事；
// 和「场」联动：同一场（场 id 相同，或续链连着）的兄弟条一起算被时间勾住。
// 纯函数：不读时钟、不碰磁盘，时间由调用方传进来。
//
// 说明：
//   · 夜里 = 22:00–04:59（默认；可传 参.夜起 / 参.夜止 改窗口）；
//   · 节日 = 公历常见节日 + 农历节日（春节 / 元宵 / 端午 / 七夕 / 中秋 / 重阳 / 腊八 / 小年 / 除夕）
//     + 公历里会动的清明 / 冬至（2000–2099 的节气算法）；
//   · 农历用 Node 自带的 Intl 中国历（不引三方依赖）；闰月不套节日。

const 夜起 = 22
const 夜止 = 5

export const 时间默认 = {
  夜起,
  夜止,
  夜词: ['凌晨', '深夜', '半夜', '夜里', '夜晚', '熬夜', '睡前', '晚安', '月亮', '星空'],
}

const 农历月号 = {
  正月: 1, 一月: 1, 二月: 2, 三月: 3, 四月: 4, 五月: 5, 六月: 6,
  七月: 7, 八月: 8, 九月: 9, 十月: 10, 十一月: 11, 冬月: 11, 腊月: 12, 十二月: 12,
}

// 农历节日（月-日）
const 农历节日 = {
  '1-1': '春节',
  '1-15': '元宵节',
  '2-2': '龙抬头',
  '5-5': '端午节',
  '7-7': '七夕',
  '7-15': '中元节',
  '8-15': '中秋节',
  '9-9': '重阳节',
  '12-8': '腊八节',
  '12-23': '小年',
  '12-24': '小年',
}

// 公历节日（月-日）
const 公历节日 = {
  '1-1': '元旦',
  '2-14': '情人节',
  '3-8': '妇女节',
  '5-1': '劳动节',
  '5-4': '青年节',
  '6-1': '儿童节',
  '9-10': '教师节',
  '10-1': '国庆节',
  '12-24': '平安夜',
  '12-25': '圣诞节',
}

// 节日别称：记忆正文里提到这些也算
const 节日别名 = {
  春节: ['春节', '过年', '年夜饭', '拜年', '压岁钱'],
  元宵节: ['元宵', '汤圆'],
  端午节: ['端午', '粽子', '龙舟'],
  七夕: ['七夕', '乞巧'],
  中元节: ['中元', '鬼节'],
  中秋节: ['中秋', '月饼', '赏月'],
  重阳节: ['重阳', '登高'],
  腊八节: ['腊八', '腊八粥'],
  小年: ['小年', '祭灶'],
  除夕: ['除夕', '年夜饭', '守岁', '跨年'],
  元旦: ['元旦', '跨年', '新年'],
  清明节: ['清明', '扫墓', '踏青'],
  冬至: ['冬至', '饺子', '汤圆'],
  国庆节: ['国庆'],
  圣诞节: ['圣诞'],
  平安夜: ['平安夜'],
  情人节: ['情人节'],
  劳动节: ['劳动节', '五一'],
  儿童节: ['儿童节', '六一'],
  教师节: ['教师节'],
  妇女节: ['妇女节', '三八'],
  青年节: ['青年节', '五四'],
  龙抬头: ['龙抬头', '二月二'],
}

// 清明 / 冬至：公历日期会动（2000–2099 常用节气算法，Y 取年份后两位）。
// 清明 = floor(Y×0.2422 + 4.81) − floor(Y/4)；冬至 = floor(Y×0.2422 + 21.94) − floor(Y/4)。
function 节气日(年, 常数) {
  if (!(年 >= 2000 && 年 <= 2099)) return 0
  const Y = 年 % 100
  return Math.floor(Y * 0.2422 + 常数) - Math.floor(Y / 4)
}

const 时区格式缓存 = new Map()
function 时区格式(时区) {
  const key = String(时区 || '')
  if (时区格式缓存.has(key)) return 时区格式缓存.get(key)
  let f = null
  try {
    f = new Intl.DateTimeFormat('en-CA', {
      timeZone: key, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hour12: false,
    })
  } catch { f = null }
  时区格式缓存.set(key, f)
  return f
}

let 农历格式器
let 农历格式查过 = false
function 农历格式() {
  if (农历格式查过) return 农历格式器
  农历格式查过 = true
  try {
    农历格式器 = new Intl.DateTimeFormat('zh-CN-u-ca-chinese', {
      year: 'numeric', month: 'long', day: 'numeric', timeZone: 'Asia/Shanghai',
    })
  } catch { 农历格式器 = null }
  return 农历格式器
}

function 取部分(时间, 时区 = '') {
  const d = 时间 instanceof Date ? 时间 : new Date(时间 === undefined || 时间 === null ? Date.now() : 时间)
  const t = Number.isFinite(d.getTime()) ? d : new Date()
  if (时区) {
    const f = 时区格式(时区)
    if (f) {
      try {
        const p = Object.fromEntries(f.formatToParts(t).map((x) => [x.type, x.value]))
        const 年 = Number(p.year), 月 = Number(p.month), 日 = Number(p.day)
        const 小时 = (Number(p.hour) % 24) + (Number(p.minute) || 0) / 60
        return { 年, 月, 日, 小时, 星期: new Date(Date.UTC(年, 月 - 1, 日)).getUTCDay() }
      } catch { /* 格式化失败就退回本地 */ }
    }
  }
  return { 年: t.getFullYear(), 月: t.getMonth() + 1, 日: t.getDate(), 小时: t.getHours() + t.getMinutes() / 60, 星期: t.getDay() }
}

function 农历(年, 月, 日) {
  try {
    const f = 农历格式()
    if (!f) return null
    // UTC 04:00 = 北京时间当天中午，避免跨日
    const d = new Date(Date.UTC(年, 月 - 1, 日, 4))
    const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]))
    const 原 = String(p.month || '')
    const 闰 = /^闰/.test(原)
    const 名 = 原.replace(/^闰/, '')
    const 月号 = 农历月号[名] || 0
    const 日号 = Number(p.day) || 0
    return { 月: 月号, 日: 日号, 闰, 原文: 原 }
  } catch { return null }
}

function 加一天(年, 月, 日) {
  const t = new Date(Date.UTC(年, 月 - 1, 日) + 86400000)
  return { 年: t.getUTCFullYear(), 月: t.getUTCMonth() + 1, 日: t.getUTCDate() }
}

/** 这一天是什么节日（可多个）。没有就是 []。 */
export function 节日名们(时间 = Date.now(), 时区 = '') {
  const p = 取部分(时间, 时区)
  const 出 = []
  const 加 = (x) => { if (x && !出.includes(x)) 出.push(x) }
  const 公 = 公历节日[p.月 + '-' + p.日]
  if (公) 加(公)
  if (p.月 === 4 && p.日 === 节气日(p.年, 4.81)) 加('清明节')
  if (p.月 === 12 && p.日 === 节气日(p.年, 21.94)) 加('冬至')
  const 今 = 农历(p.年, p.月, p.日)
  if (今 && !今.闰) 加(农历节日[今.月 + '-' + 今.日])
  const 明 = 加一天(p.年, p.月, p.日)
  const 明日 = 农历(明.年, 明.月, 明.日)
  if (明日 && !明日.闰 && 明日.月 === 1 && 明日.日 === 1) 加('除夕')
  return 出
}

/** 此刻的时间线索：钟点 / 时段 / 是不是夜里 / 今天是什么节日。 */
export function 时间线索(时间 = Date.now(), 时区 = '', 参 = {}) {
  const p = 取部分(时间, 时区)
  const 起 = Number.isFinite(Number(参.夜起)) ? Number(参.夜起) : 夜起
  const 止 = Number.isFinite(Number(参.夜止)) ? Number(参.夜止) : 夜止
  const 夜 = 起 <= 止 ? (p.小时 >= 起 && p.小时 < 止) : (p.小时 >= 起 || p.小时 < 止)
  const 时段 = p.小时 < 5 ? '深夜' : p.小时 < 9 ? '早上' : p.小时 < 12 ? '上午'
    : p.小时 < 17 ? '下午' : p.小时 < 19 ? '傍晚' : p.小时 < 22 ? '晚上' : '夜晚'
  const 两 = (n) => String(n).padStart(2, '0')
  return {
    年: p.年, 月: p.月, 日: p.日, 日期: p.年 + '-' + 两(p.月) + '-' + 两(p.日),
    星期: p.星期, 小时: Math.round(p.小时 * 100) / 100, 时段, 夜,
    节日: 节日名们(时间, 时区), 时区: String(时区 || ''),
  }
}

/** 一条记忆和当前时间线索对不对得上；对得上返回缘由（'同节日·中秋' / '夜里' …），对不上返回 ''。 */
export function 时间匹配(m, 线, 参 = {}) {
  if (!m || !线) return ''
  const 文 = String(m.text || '')
  const 时区 = String((线 && 线.时区) || '')
  const 原时 = m.at || m.createdAt
  // ① 节日：正文提到今天的节日，或者这件事当初就发生在同一个节日
  for (const 名 of (Array.isArray(线.节日) ? 线.节日 : [])) {
    const 别 = 节日别名[名] || [名]
    if (别.some((w) => w && 文.includes(w))) return '节日·' + 名
    if (原时 && 节日名们(原时, 时区).includes(名)) return '同节日·' + 名
  }
  // ② 夜里：正文说的是夜里的事，或者当初就发生在夜里
  if (线.夜) {
    const 夜词 = Array.isArray(参.夜词) && 参.夜词.length ? 参.夜词 : 时间默认.夜词
    if (夜词.some((w) => w && 文.includes(w))) return '夜里'
    if (原时) {
      const p = 取部分(原时, 时区)
      const 起 = Number.isFinite(Number(参.夜起)) ? Number(参.夜起) : 夜起
      const 止 = Number.isFinite(Number(参.夜止)) ? Number(参.夜止) : 夜止
      const 夜 = 起 <= 止 ? (p.小时 >= 起 && p.小时 < 止) : (p.小时 >= 起 || p.小时 < 止)
      if (夜) return '夜里'
    }
  }
  return ''
}

/** 事件组：同一场（场 id 相同，或续链连着）的记忆分到一组；没有场的条不进组。
 *  返回 Map<记忆id, 组根>。 */
export function 事件组(条目们 = []) {
  const 父 = new Map()
  const 找 = (x) => {
    if (!父.has(x)) 父.set(x, x)
    let p = 父.get(x)
    if (p !== x) { p = 找(p); 父.set(x, p) }
    return p
  }
  const 并 = (a, b) => {
    if (!a || !b) return
    const ra = 找(a), rb = 找(b)
    if (ra !== rb) 父.set(ra, rb)
  }
  for (const m of 条目们) {
    const 场 = String((m && m.场) || '')
    const 续 = String((m && m.续) || '')
    if (场) 找(场)
    if (场 && 续) 并(场, 续)
  }
  const 出 = new Map()
  for (const m of 条目们) {
    const id = String((m && m.id) || '')
    if (!id) continue
    const 场 = String(m.场 || '')
    if (场) 出.set(id, 找(场))
  }
  return 出
}

/** 时间勾住了哪些记忆：先直接匹配（同节日 / 夜里），再按「场 / 续」把同场兄弟一起带上。
 *  返回 Map<记忆id, { 缘由, 直接 }>；没有被勾住的返回空 Map。 */
export function 时间相关(库 = [], 线 = null, 参 = {}) {
  const 出 = new Map()
  const 条目们 = (Array.isArray(库) ? 库 : []).filter((m) => m && m.id)
  if (!条目们.length || !线) return 出
  const 直接 = new Map()
  for (const m of 条目们) {
    const 由 = 时间匹配(m, 线, 参)
    if (由) 直接.set(String(m.id), 由)
  }
  if (!直接.size) return 出
  const 组 = 事件组(条目们)
  const 组中 = new Map()
  for (const m of 条目们) {
    const id = String(m.id)
    const g = 组.get(id)
    if (!g) continue
    if (!组中.has(g)) 组中.set(g, [])
    组中.get(g).push(id)
  }
  for (const [id, 由] of 直接) 出.set(id, { 缘由: 由, 直接: true })
  for (const [id, 由] of 直接) {
    const g = 组.get(id)
    if (!g) continue
    for (const 兄弟 of (组中.get(g) || [])) {
      if (!出.has(兄弟)) 出.set(兄弟, { 缘由: '同场·' + 由, 直接: false })
    }
  }
  return 出
}
