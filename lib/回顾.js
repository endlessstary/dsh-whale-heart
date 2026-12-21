// lib/回顾.js —— 「不定期回头看一眼」（2026-12-07，第一版：只记录、不改情绪、不改关系）
//
// 做什么：几天前发生的一件事，现在把原话再读一遍，问自己「当时我以为的是对的吗」——
//   当时以为在夸我，现在看是不是在嘲讽；当时以为是客套，现在看是不是真心。
// 依据：记忆是重建的（Loftus 传统；Croxton & Eddy 发现后来的评价会改写对当时行为的回忆）；
//   重新评估（reappraisal）会改变自传体记忆的情绪分量（UCD/Smoski 等）；但「反思」和「反刍」要分清
//   （Trapnell & Campbell 1999）——所以同一条限次数、隔时间，且只加一条「回顾」，不覆盖旧的理解。
//
// 第一版刻意保守：只写 `记忆.回顾` 一个字段，不动 PAD、不动关系、不动词表。
// 第二版再谈「回顾影响情绪/关系」和「自主加词」。

export const 回顾默认 = { 开: true, 最小天: 3, 最大天: 30, 间隔小时: 20, 最多: 2 }

// 2026-12-19（第十项①）：回顾候选放宽。
//   · 判定落账时把那一轮的置信记到记忆的 `置信` 字段（老条没有）；
//   · 记忆正文里写了「客套 / 敷衍 / 随口 …」的，也算当时没当真；
//   · 老条没有 `置信`：重要度 ≤ 低重要度（0.35）的当作「当时没太当回事」的兜底（不硬猜置信）。
export const 回顾放宽默认 = { 低置信线: 75, 低重要度: 0.35 }
const 客套敷衍词 = /(客套|敷衍|场面话|寒暄|应酬|随口一说|随口说说|随口说|只是客气|客气一下|客气话|客气地|客气得|没当回事|没放在心上|走个过场|礼貌性地|礼貌一下|打哈哈|糊弄)/g

export function 是客套敷衍(m) {
  const 文 = typeof m === 'string' ? m : String((m && m.text) || '')
  客套敷衍词.lastIndex = 0
  let 中
  while ((中 = 客套敷衍词.exec(文))) {
    const 前 = 文.slice(Math.max(0, 中.index - 10), 中.index)
    // 否定 / 劝告（「不是敷衍」「并不客套」「别敷衍」）不算
    if (/(不是|并非|没有|没|不|非|别|勿|而非|而不是|绝非|算不上|不算)[^。；！？\n]{0,6}$/.test(前)) continue
    return true
  }
  return false
}

/** 这条为什么算「存疑」（当时拿不准 / 没当回事 / 理解成客套敷衍）。不算就返回 ''。 */
export function 存疑缘由(m, 参 = {}) {
  if (!m || typeof m !== 'object') return ''
  const 线 = Number.isFinite(Number(参.低置信线)) && Number(参.低置信线) > 0 ? Number(参.低置信线) : 回顾放宽默认.低置信线
  const 低重 = Number.isFinite(Number(参.低重要度)) ? Number(参.低重要度) : 回顾放宽默认.低重要度
  const 们 = []
  const 置 = Number(m.置信)
  const 有置 = Number.isFinite(置) && 置 > 0
  if (有置 && 置 < 线) 们.push('当时判定置信只有 ' + Math.round(置))
  if (是客套敷衍(m)) 们.push('当时把这话理解成客套或敷衍')
  if (!有置) {
    const 重 = Number(m.importance)
    if (Number.isFinite(重) && 重 <= 低重) 们.push('当时没太当回事（重要度 ' + (Math.round(重 * 100) / 100) + '）')
  }
  return 们.join('，')
}

/** 是不是「存疑」的记忆：当时置信低 / 当时理解成客套敷衍 / （老条）没太当回事。 */
export function 是存疑(m, 参 = {}) {
  return Boolean(存疑缘由(m, 参))
}

/** 2026-12-19：继承来的情感指纹只作展示，不拿它抬回顾概率 / 优先分。 */
const 可用显 = (m) => {
  const a = m && m.affect
  return a && !a.继承自 ? Number(a.显著性) || 0 : 0
}

/** 回顾候选里的优先分：显著度 + 存疑加成（存疑的更值得重读）。 */
export function 回顾优先分(m, 参 = {}) {
  const 显 = 可用显(m)
  return 显 + (是存疑(m, 参) ? 0.6 : 0)
}

const 天 = 86400000

/** 这条记忆现在能不能被回头看一眼。
 *  2026-12-07 晚改：取消「最多 2 次」的硬上限——人不会回顾两次就停。
 *  改成**冷却时间随次数变长**：第一次隔 20 小时，之后每次 ×1.6，最长 30 天。
 *  重要的、情绪强的本来就会被更频繁想起，冷却也跟着更短（由调用方按显著性给概率）。 */
export function 能回顾(m, now = Date.now(), 参 = {}) {
  const 最小天 = Number(参.最小天) || 1
  const 最大天 = Number(参.最大天) || 365
  const 基础小时 = Number(参.间隔小时) || 20
  if (!m || !m.id || !m.text) return false
  // 2026-12-19：继承副本只有原话快照（ref.继承快照），不开旧会话日志；有快照也能回顾
  if (m.ref && m.ref.继承快照) {
    if (!String(m.ref.原话 || '').trim()) return false
  } else if (!m.ref || !m.ref.session || !Number(m.ref.seq)) return false   // 没有出处坐标，回读不了原话
  if (String(m.text).length < 16) return false
  const at = Date.parse(m.at || m.createdAt || 0) || 0
  if (!at) return false
  const 天龄 = (now - at) / 天
  if (天龄 < 最小天 || 天龄 > 最大天) return false
  const 旧 = Array.isArray(m.回顾) ? m.回顾 : []
  const 次 = 旧.length
  const 上次 = 次 ? Number(旧[次 - 1].at || 0) : 0
  if (!上次) return true
  const 冷却小时 = Math.min(720, 基础小时 * Math.pow(1.6, Math.min(8, 次)))
  return now - 上次 >= 冷却小时 * 3600000
}

/** 被回看的概率：当时越显著越容易被想起（0.2 ~ 0.6）；存疑的（当时拿不准 / 没当回事）
 *  底子上加 0.25、最多 0.85 —— 越该重读的越容易重读（2026-12-19，第十项①）。 */
export function 回顾概率(m, 参 = {}) {
  const 显 = 可用显(m)
  const 基 = Math.max(0.15, Math.min(0.6, 0.2 + 0.4 * 显))
  return 是存疑(m, 参) ? Math.min(0.85, 基 + 0.25) : 基
}

/**
 * 挑一条：优先「当时情绪显著 / 重要」的，再带一点随机，免得老挑同几条。
 * 2026-12-19（第十项①）：存疑的（当时置信低 / 理解成客套敷衍 / 老条低重要度）加分，
 *   不再被「显著 + 重要」的暖记忆一直压着。
 * 返回记忆对象或 null。
 */
export function 挑选一条(条目们 = [], now = Date.now(), 参 = {}) {
  const 候 = (Array.isArray(条目们) ? 条目们 : []).filter((m) => 能回顾(m, now, 参))
  if (!候.length) return null
  const 打分 = (m) => {
    const 显 = 可用显(m)
    const 重 = Number(m.importance) || 0.4
    return 显 * 1.2 + 重 + (是存疑(m, 参) ? 0.6 : 0) + Math.random() * 0.8
  }
  return 候.slice().sort((a, b) => 打分(b) - 打分(a))[0]
}

/** 放宽候选池：过得了「能回顾」而且算存疑的那些，按优先分排好。 */
export function 存疑候选(条目们 = [], now = Date.now(), 参 = {}) {
  return (Array.isArray(条目们) ? 条目们 : [])
    .filter((m) => 能回顾(m, now, 参) && 是存疑(m, 参))
    .sort((a, b) => 回顾优先分(b, 参) - 回顾优先分(a, 参))
}

/** 剥掉 DSH 塞在消息里的元信息（时间戳、system-reminder、间隔说明…），只留人话。 */
export function 净(t) {
  return String(t || '')
    .replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, ' ')
    .replace(/Time sampled while preparing turn[\s\S]*?(?=Browser time zone for this request|Interpret otherwise-unqualified|。|\n|$)/g, ' ')
    .replace(/Interpret otherwise-unqualified dates and times in this zone\.?/g, ' ')
    .replace(/Elapsed since the preceding (step context|model-visible message):[^。\n]*/g, ' ')
    .replace(/Browser time zone for this request:[^。\n]*?[。.]/g, ' ')
    .replace(/Current working directory:[^\n]*/g, ' ')
    .replace(/\s+/g, ' ').trim()
}

/** 给模型看的提示：原话 + 当时怎么理解的 + 现在的关系。
 *  2026-12-19（第十项①）：多问一句「当时当成哪一种」和「有没有翻转」；
 *  存疑的（当时置信低 / 理解成客套敷衍 / 老条低重要度）在提示里点明，请模型重点看有没有反了。 */
export function 组提示(m, { 原话 = '', 关系 = '', 放宽 = '' } = {}) {
  const 系统 = '你在帮她「回头看」一段几天前的旧对话：把当时的原话重新读一遍，判断说话人当时真正的意图。'
    + '只依据给出的原话，不要脑补；看不出来就说「说不准」。只输出一个 JSON 对象，不要解释、不要 markdown。'
    + '翻转怎么判：当时以为是好意的（真心夸/安慰），现在看却是客套/敷衍/嘲讽/说教 = 负向翻转；'
    + '当时以为是客套/敷衍/嘲讽/说教，现在看是真心夸/安慰 = 正向翻转；两边差不多 = 同向；看不出来 = 说不准。'
  const 当时 = String(m.text || '').slice(0, 120)
  const 心情 = m.affect && m.affect.词
    ? '（当时记下的心情：' + m.affect.词 + (m.affect.继承自 ? '；继承自' + String(m.affect.继承自) + '，只作展示' : '') + '）'
    : ''
  const 放宽句 = String(放宽 || '').trim()
    ? '（这条当时拿不太准：' + String(放宽).trim() + '。这次重读请重点看有没有翻转——当时没当回事、回头一看反而是真的，或者当时以为的其实是反的。）\n'
    : ''
  const 用户 = '原话：「' + 净(原话).slice(0, 400) + '」\n'
    + '当时她的理解是：「' + 当时 + '」' + 心情 + '\n'
    + (关系 ? '说话人和她的关系：' + 关系 + '\n' : '')
    + 放宽句
    + '当时她把这句话当成哪一种：真心夸 / 客套 / 嘲讽 / 安慰 / 敷衍 / 说教 / 说不准？\n'
    + '现在重新读，这句话的意图更像哪一种：真心夸 / 客套 / 嘲讽 / 安慰 / 敷衍 / 说教 / 说不准？\n'
    + '输出形如：{"当时以为":"真心夸","现在":"嘲讽","依据":"用「哟」开头、后面那句明显夸张","置信":72,"翻转":"负向","一句话":"当时以为是夸，现在看像在阴阳。"}\n'
    + '置信 0~100：原话里没有足够线索就给 40 以下、类型写「说不准」。'
  return { 系统, 用户 }
}

const 负向意图 = new Set(['客套', '敷衍', '嘲讽', '说教'])
const 正向意图 = new Set(['真心夸', '安慰'])
const 翻转们 = new Set(['负向', '正向', '同向', '说不准'])

/** 当时以为 → 现在看，算不算翻转。 */
export function 判翻转(当时以为, 现在) {
  const a = String(当时以为 || '').trim()
  const b = String(现在 || '').trim()
  const 知a = 正向意图.has(a) || 负向意图.has(a)
  const 知b = 正向意图.has(b) || 负向意图.has(b)
  if (!知a || !知b) return '说不准'
  const 负a = 负向意图.has(a)
  const 负b = 负向意图.has(b)
  if (负a !== 负b) return 负b ? '负向' : '正向'
  return '同向'
}

/** 解析模型输出；坏 JSON / 缺字段返回 null。 */
export function 解析回顾(文) {
  const s = String(文 || '')
  const a = s.indexOf('{')
  const b = s.lastIndexOf('}')
  if (a < 0 || b <= a) return null
  try {
    const j = JSON.parse(s.slice(a, b + 1))
    const 现在 = String(j.现在 || '').trim().slice(0, 12)
    if (!现在) return null
    const 置信 = Math.max(0, Math.min(100, Math.round(Number(j.置信) || 0)))
    const 当时以为 = String(j.当时以为 || j.当时类别 || '').trim().slice(0, 12)
    // 两边都给了就由代码判翻转（不被模型的措辞带偏）；只给一个才信模型写的
    let 翻转 = (当时以为 && 现在) ? 判翻转(当时以为, 现在) : String(j.翻转 || '').trim().slice(0, 6)
    if (!翻转们.has(翻转)) 翻转 = ''
    return {
      当时以为,
      现在,
      依据: String(j.依据 || '').trim().slice(0, 120),
      置信,
      翻转,
      一句话: String(j.一句话 || '').trim().slice(0, 120),
      原话: String(j.原话 || '').slice(0, 200),
    }
  } catch { return null }
}

/** 面板 / 注入用的一行。 */
export function 拼回顾(m, 上限 = 2) {
  const 旧 = Array.isArray(m && m.回顾) ? m.回顾 : []
  if (!旧.length) return ''
  return 旧.slice(-上限).map((x) => {
    const 时 = x.at ? new Date(Number(x.at)).toLocaleString('sv-SE', { timeZone: 'Asia/Shanghai' }).slice(0, 10) : ''
    return '回顾（' + 时 + '）：当时以为「' + String(x.当时 || '').slice(0, 40) + '」，现在看「' + String(x.现在 || '') + '」'
      + (x.当时以为 ? '（当时当成：' + String(x.当时以为).slice(0, 12) + '）' : '')
      + (x.翻转 === '负向' || x.翻转 === '正向' ? '（' + x.翻转 + '翻转）' : '')
      + (x.依据 ? '：' + String(x.依据).slice(0, 50) : '')
      + (Number.isFinite(Number(x.置信)) ? '（置信 ' + Number(x.置信) + '）' : '')
  }).join('；')
}

// ── 从会话日志里取旧原话（2026-12-07）──────────────────────────────
// 为什么需要它：回想的是 3~30 天前的事，那些消息早就不在 DSH 的实时事件窗里了
// （snapshotEvents 只带最近一截）。不读日志的话，「回顾」会永远卡在「原话取不到」。
// 做法：找到 ~/.dsh/sessions/<工作区>/session-<id>/session.v4.jsonl.zstd，
// 逐帧解压、边解边找 seq；找到就停。一次回顾只读一次，通常几秒。
import { readdirSync, existsSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import zlib from 'node:zlib'

const 帧头 = Buffer.from([0x28, 0xb5, 0x2f, 0xfd])
// sid → { 大小, 改时, 表: Map(seq → 文本) }
// 2026-12-19（GPT 复核 #8）：缓存要认文件大小 / 修改时间 —— 日志长了之后，
//   之前记下的「查无此条」会失效、重新查；解压报错不算「查无此条」，也不写进缓存。
const 日志缓存 = new Map()

function 找日志(sid) {
  const 根 = join(homedir(), '.dsh', 'sessions')
  let 目录们 = []
  try { 目录们 = readdirSync(根) } catch { return null }
  for (const d of 目录们) {
    for (const 名 of ['session.v4.jsonl.zstd', 'session.v3.jsonl.zstd']) {
      const p = join(根, d, 'session-' + sid, 名)
      if (existsSync(p)) return p
    }
  }
  return null
}

/** 只取「人说的话」的纯文本（剥掉注入）。找不到返回 ''。 */
function 文本从事件(j) {
  try {
    const 段 = j && j.data && Array.isArray(j.data.content) ? j.data.content : (j && Array.isArray(j.content) ? j.content : [])
    let t = ''
    for (const b of 段) if (b && typeof b.text === 'string') t += b.text
    return 净(t)
  } catch { return '' }
}

export function 读原话(会话, seq) {
  const sid = String(会话 || '').replace(/^session-/, '')
  const n = Number(seq)
  if (!sid || !Number(n)) return ''
  const p = 找日志(sid)
  if (!p) return ''
  let 大小 = 0, 改时 = 0
  try { const st = statSync(p); 大小 = Number(st.size) || 0; 改时 = Number(st.mtimeMs) || 0 } catch { return '' }
  let 档 = 日志缓存.get(sid)
  if (!档 || 档.大小 !== 大小 || 档.改时 !== 改时) {
    档 = { 大小, 改时, 表: new Map() }
    日志缓存.set(sid, 档)
  }
  if (档.表.has(n)) return 档.表.get(n)
  let buf
  try { buf = readFileSync(p) } catch { return '' }
  // 逐帧解压；解到就停
  let i = 0
  let 解压坏 = false
  while (i < buf.length) {
    const 下 = buf.indexOf(帧头, i + 1)
    const 段 = buf.subarray(i, 下 < 0 ? buf.length : 下)
    i = 下 < 0 ? buf.length : 下
    const 文 = zstd(段)
    if (文 === null) { 解压坏 = true; continue }
    for (const l of 文.split('\n')) {
      if (!l) continue
      try {
        const j = JSON.parse(l)
        if (j && j.type === 'user/message' && Number(j.seq) === n) {
          const t = 文本从事件(j)
          if (t) { 档.表.set(n, t); return t }
        }
      } catch { /* 半行，跳过 */ }
    }
  }
  // 整个日志翻完都没有：记一笔「没有」，免得同一条反复解压几十兆；
  //   但解压报错不算「真的没有」，不写缓存（下次还能重试）。
  if (!解压坏) 档.表.set(n, '')
  return ''
}

function zstd(buf) {
  // Node 24 自带 zstd；老版本没有 / 解压失败返回 null（和「解出来是空串」分开）
  try { return zlib.zstdDecompressSync(buf).toString('utf8') } catch { return null }
}

