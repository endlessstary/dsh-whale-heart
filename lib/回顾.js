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
  if (!m.ref || !m.ref.session || !Number(m.ref.seq)) return false   // 没有出处坐标，回读不了原话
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

/** 被回看的概率：当时越显著越容易被想起（0.2 ~ 0.6）。 */
export function 回顾概率(m) {
  const 显 = Number(m && m.affect && m.affect.显著性) || 0
  return Math.max(0.15, Math.min(0.6, 0.2 + 0.4 * 显))
}

/**
 * 挑一条：优先「当时情绪显著 / 重要」的，再带一点随机，免得老挑同几条。
 * 返回记忆对象或 null。
 */
export function 挑选一条(条目们 = [], now = Date.now(), 参 = {}) {
  const 候 = (Array.isArray(条目们) ? 条目们 : []).filter((m) => 能回顾(m, now, 参))
  if (!候.length) return null
  const 打分 = (m) => {
    const 显 = Number(m.affect && m.affect.显著性) || 0
    const 重 = Number(m.importance) || 0.4
    return 显 * 1.2 + 重 + Math.random() * 0.8
  }
  return 候.slice().sort((a, b) => 打分(b) - 打分(a))[0]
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

/** 给模型看的提示：原话 + 当时怎么理解的 + 现在的关系。 */
export function 组提示(m, { 原话 = '', 关系 = '' } = {}) {
  const 系统 = '你在帮她「回头看」一段几天前的旧对话：把当时的原话重新读一遍，判断说话人当时真正的意图。'
    + '只依据给出的原话，不要脑补；看不出来就说「说不准」。只输出一个 JSON 对象，不要解释、不要 markdown。'
  const 当时 = String(m.text || '').slice(0, 120)
  const 心情 = m.affect && m.affect.词 ? '（当时记下的心情：' + m.affect.词 + '）' : ''
  const 用户 = '原话：「' + 净(原话).slice(0, 400) + '」\n'
    + '当时她的理解是：「' + 当时 + '」' + 心情 + '\n'
    + (关系 ? '说话人和她的关系：' + 关系 + '\n' : '')
    + '现在重新读，这句话的意图更像哪一种：真心夸 / 客套 / 嘲讽 / 安慰 / 敷衍 / 说教 / 说不准？\n'
    + '输出形如：{"现在":"嘲讽","依据":"用「哟」开头、后面那句明显夸张","置信":72,"一句话":"当时以为是夸，现在看像在阴阳。"}\n'
    + '置信 0~100：原话里没有足够线索就给 40 以下、类型写「说不准」。'
  return { 系统, 用户 }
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
    return {
      现在,
      依据: String(j.依据 || '').trim().slice(0, 120),
      置信,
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
      + (x.依据 ? '：' + String(x.依据).slice(0, 50) : '')
      + (Number.isFinite(Number(x.置信)) ? '（置信 ' + Number(x.置信) + '）' : '')
  }).join('；')
}

// ── 从会话日志里取旧原话（2026-12-07）──────────────────────────────
// 为什么需要它：回想的是 3~30 天前的事，那些消息早就不在 DSH 的实时事件窗里了
// （snapshotEvents 只带最近一截）。不读日志的话，「回顾」会永远卡在「原话取不到」。
// 做法：找到 ~/.dsh/sessions/<工作区>/session-<id>/session.v4.jsonl.zstd，
// 逐帧解压、边解边找 seq；找到就停。一次回顾只读一次，通常几秒。
import { readdirSync, existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import zlib from 'node:zlib'

const 帧头 = Buffer.from([0x28, 0xb5, 0x2f, 0xfd])
const 日志缓存 = new Map()   // sid → Map(seq → 文本)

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
  let 表 = 日志缓存.get(sid)
  if (表 && 表.has(n)) return 表.get(n)
  const p = 找日志(sid)
  if (!p) return ''
  let buf
  try { buf = readFileSync(p) } catch { return '' }
  if (!表) { 表 = new Map(); 日志缓存.set(sid, 表) }
  // 逐帧解压；解到就停
  let i = 0
  while (i < buf.length) {
    const 下 = buf.indexOf(帧头, i + 1)
    const 段 = buf.subarray(i, 下 < 0 ? buf.length : 下)
    i = 下 < 0 ? buf.length : 下
    let 文 = ''
    try { 文 = zstd(段) } catch { continue }
    for (const l of 文.split('\n')) {
      if (!l) continue
      try {
        const j = JSON.parse(l)
        if (j && j.type === 'user/message' && Number(j.seq) === n) {
          const t = 文本从事件(j)
          if (t) { 表.set(n, t); return t }
        }
      } catch { /* 半行，跳过 */ }
    }
  }
  // 整个日志翻完都没有：记一笔「没有」，免得同一条反复解压几十兆
  表.set(n, '')
  return ''
}

function zstd(buf) {
  // Node 24 自带 zstd；老版本没有就返回 ''
  try { return zlib.zstdDecompressSync(buf).toString('utf8') } catch { return '' }
}

