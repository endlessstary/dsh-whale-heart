// memory.js —— 铸心的存储层（2026-11-03，铸心模型 0.1）
//
// 目标：一份记录里既有"说了什么"，也有"说的时候心里什么状态"。
// 记忆条目 = { id, text, tags, at, 类别, 重要度, 情感指纹 {P,A,D,词}, 显著性 }
//
// 存储直接落在 fish-memory 的会话 JSON 里（那里已经有 40 条真记忆），
// 我们不复制一份，只在每条上补一个 affect 字段 —— 这样"记忆只有一份"。

import { readFileSync, writeFileSync, existsSync, copyFileSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { 词们 as 词级分词, 设额外词 as 设分词额外词 } from './分词.js'

// 2026-12-03（A：数据层合并）：存储读写都走 dsh-fish-memory 的库 API。
// 以前自己拼 ~/.dsh/fish-memory/session-<id>.json —— 那份路径不认识工作区模式、
// 也不认识以后的三层（长期 / 区域 / 会话），还会和它的原子写互相覆盖。
// 现在路径、合并、备份、原子写都在 fish-memory 一处；记忆仍然只有一份。
// 没装 fish-memory（单独安装这个插件）时退回直读文件，行为跟以前一样。
let 外部库 = null
try { 外部库 = await import('./记忆后端.js') } catch { try { 外部库 = await import('dsh-fish-memory') } catch { 外部库 = null } }

const 根 = join(homedir(), '.dsh', 'fish-memory')

/** 会话 → fish-memory 的库键（它的库文件名是 session-<id>.json） */
const 库键 = (会话) => {
  const id = String(会话 || '').trim().replace(/^session-/, '')
  return id ? 'session-' + id : ''
}

function 文件(会话) {
  const k = 库键(会话)
  if (!k) return null
  return join(根, k + '.json')
}

/** 库文件路径：装了 fish-memory 就问它（工作区模式会算），没装就按老路径 */
function 库路径(k) {
  try { if (外部库 && typeof 外部库.库路径 === 'function') return 外部库.库路径(k) } catch { /* ignore */ }
  return join(根, k + '.json')
}

/** 写回：走 saveStore（按 id 合并 + 原子写 + 备份）；它失败就报失败，不拿旧快照硬写 */
function 存库(会话, 原始) {
  const k = 库键(会话)
  if (!k) return false
  if (外部库 && typeof 外部库.saveStore === 'function') {
    try { 外部库.saveStore(k, 原始); return true } catch { return false }
  }
  try { writeFileSync(库路径(k), JSON.stringify(原始, null, 2), 'utf8'); return true } catch { return false }
}

/**
 * 这条的指纹能不能当「当时的心情」用（2026-12-05）。
 * 补盖（affect.补盖）的不算 —— 那是后来某一轮拿当时的心情补的，不是这条记忆「当时」的心境。
 * 看见补盖的指纹：检索不加心境一致分、余波不拉、联想情绪桥不走、再巩固不动它。
 */
export const 指纹可用 = (m) => Boolean(m && m.affect && !m.affect.补盖)

export function 读记忆(会话) {
  const k = 库键(会话)
  if (!k) return { 条目: [], 原始: null, 路径: null }
  if (外部库 && typeof 外部库.loadStore === 'function') {
    try {
      const 原始 = 外部库.loadStore(k)
      return { 条目: Array.isArray(原始.memories) ? 原始.memories : [], 原始, 路径: 库路径(k) }
    } catch { /* 掉回直读 */ }
  }
  const f = 文件(会话)
  if (!f || !existsSync(f)) return { 条目: [], 原始: null, 路径: f }
  try {
    const j = JSON.parse(readFileSync(f, 'utf8'))
    return { 条目: Array.isArray(j.memories) ? j.memories : [], 原始: j, 路径: f }
  } catch (e) {
    return { 条目: [], 原始: null, 路径: f, 错: e.message }
  }
}

// 这个会话还没有记忆文件时，建一份空库（导入到新会话时用）
export function 建记忆文件(会话) {
  const k = 库键(会话)
  if (!k) return null
  const 空 = (外部库 && typeof 外部库.blank === 'function')
    ? 外部库.blank()
    : { version: 2, policy: {}, memories: [], traces: [], deleted: [] }
  if (!存库(会话, 空)) return null
  return { 原始: 空, 路径: 库路径(k) }
}

// 给一条记忆盖情感指纹（写的时候顺手记下当时的 PAD + 词 + 显著性）
// 选.补盖 = true 时留痕：这条的指纹**不是写的时候**记的，是后来某一轮拿当时的心情补上的（2026-12-05）。
//   补盖的指纹照样能算（心境一致、余波），但面板和注入不能再自称「当时心里」——那是假的。
export function 盖章(会话, id, 指纹, 选 = {}) {
  const { 原始, 路径 } = 读记忆(会话)
  if (!原始) return false
  const 条 = (原始.memories || []).find((m) => m.id === id)
  if (!条) return false
  条.affect = {
    P: Number(指纹.P) || 0,
    A: Number(指纹.A) || 0,
    D: Number(指纹.D) || 0,
    词: String(指纹.词 || ''),
    显著性: Math.min(1, Math.round(100 * Math.max(0.15, (Math.abs(Number(指纹.A) || 0) + Math.abs(Number(指纹.P) || 0)) / 2)) / 100),
    at: Date.now(),
    ...(选.补盖 ? { 补盖: true, 补盖于: Date.now() } : {}),
  }
  try { if (路径) copyFileSync(路径, 路径 + '.bak-affect') } catch { /* 备份失败不挡路 */ }
  if (!存库(会话, 原始)) return false
  return true
}

// 检索：先看相关，再看新鲜、重要、心境。
// 之前只按新鲜/重要/心情打分，结果不管聊什么都想起"重庆人"那种最"重"的旧事 —— 跑了偏。
//   分 = 0.20×新鲜 + 0.15×重要 + 0.60×相关 + 0.05×心境一致（相关为主，心情只微调）
// 相关用中文字二元组重合（够土，但稳）：一句话里没一个共同的词，就不该硬想起来。
// 切词：中文按二元组（滤掉虚词），英文按整个词 —— 英文不能切两字母，
// 否则 "word" 和 "workspace" 的 "wo"、"or" 会算成一回事。
// 2026-12-06 修：这个表是「按字」滤的，但原来里面混着「如果 / 因为 / 所以 / 但是 / 而且 / 或者 / 如若 / 以为」
// 这些**词**——被按字拆开后，"果""以""为""是""而""且""或""者"全成了虚字，
// 于是「苹果」「以为」「作者」这类词连二元组都进不去（实测「苹果」切出来是空集）。
// 这里只留单字虚词，多字连词交给二元组自然处理。
const 虚字 = new Set('的了是我你他她它在有和就也都这那不一个上下来去说要会能对得着过还很太没无与把给让从到于其之等吧呢啊吗嘛呀哦嗯')

function 中文二元组(t) {
  const out = new Set()
  for (let i = 0; i < t.length - 1; i++) {
    const a = t[i]
    const b = t[i + 1]
    if (虚字.has(a) || 虚字.has(b)) continue
    out.add(a + b)
  }
  return out
}

// 自家词典（昵称、外号、圈内黑话）：整词也当一个 token，别被二元组切碎
let 词典 = []
export function 设词典(词们 = []) {
  词典 = [...new Set((词们 || []).map((w) => String(w || '').trim()).filter((w) => w.length >= 2))].slice(0, 800)
  // 词级分词也用同一份：关系名/昵称/表情名不该被 FMM 切成碎片
  try { 设分词额外词(词典) } catch { /* 分词器不在也无所谓 */ }
}
export function 取词典() {
  return 词典
}

/**
 * 切词。
 * @param {string} t
 * @param {'二元组'|'词'} 模式  '词' = 二元组 ∪ 词级 token（FMM 切出来的词组），是二元组的超集
 */
export function 切词(t, 模式 = '二元组') {
  const 原 = String(t || '')
  const 中文段 = 原.replace(/[^\u4e00-\u9fa5]/g, ' ')
  const 词 = new Set()
  for (const 段 of 中文段.split(/\s+/)) {
    if (!段) continue
    for (const g of 中文二元组(段)) 词.add(g)
  }
  for (const w of 原.toLowerCase().match(/[a-z0-9]{3,}/g) || []) 词.add('w:' + w)
  // 中英混着写的短词（B站、Q版、40K、T恤）：整体当一个 token，别被「只留中文段」切没了
  for (const w of 原.match(/[A-Za-z]+[\u4e00-\u9fa5]+|[\u4e00-\u9fa5]+[A-Za-z]+|\d+[A-Za-z]{1,3}/g) || []) 词.add(w.toLowerCase())
  // 自家词典：出现的整词也当一个 token（大小写不敏感）
  try {
    for (const w of 词典) if (w && 原.includes(w)) 词.add(w)
  } catch { /* 词典坏了就当没有 */ }
  // 词级：再并上一层 FMM 切出来的词组（2026-12-06）；切不出的字不硬切，二元组已经兜住了
  if (模式 === '词') {
    try { for (const w of 词级分词(原)) 词.add(w) } catch { /* 分词器坏了就只用二元组 */ }
  }
  return 词
}

export function 检索(会话, {
  词 = '', P = 0, A = 0, 上限 = 3, 现在 = Date.now(), 半衰天 = 14,
  权重 = {}, 门槛 = 2, 用检索词 = false, 分词 = '二元组',
} = {}) {
  const w新 = Number.isFinite(Number(权重.新鲜)) ? Number(权重.新鲜) : 0.20
  const w重 = Number.isFinite(Number(权重.重要)) ? Number(权重.重要) : 0.15
  const w关 = Number.isFinite(Number(权重.相关)) ? Number(权重.相关) : 0.60
  const w心 = Number.isFinite(Number(权重.心境)) ? Number(权重.心境) : 0.05
  const 访问加成系数 = Number.isFinite(Number(权重.访问加成)) ? Number(权重.访问加成) : 0.08
  const { 条目 } = 读记忆(会话)
  if (!条目.length) return []
  const 话 = 切词(词, 分词)
  if (!话.size) return []

  // ── 词的「分量」（2026-12-06，IDF 思路）────────────────────────────
  // 只数重合、不区分词有多常见，会出两种毛病（评测-召回 第一次跑抓到的）：
  //   ① 「今天天气不错」靠一个「今天」就想起「夜间核对今天的新记忆」（负例只过 2/4）；
  //   ② 只给一个词（「改名」「JSONL」）时重合只有 1 个，被门槛 2 整个挡掉 —— 可人聊天就是这么问的。
  // 现在：越常见的词越轻（份量小、不算进门槛）；泛词单独列一份（光靠它们想不起事）；
  // 稀有词一个算两个：所以「改名」「鲸羽」这种单独一个词也够门槛，而「今天」「阿明」这种不算数。
  // 语料太小（<30 条）时 IDF 没意义，整段退回全 1 —— 行为跟以前完全一样。
  const 文件数 = 条目.length
  const 语料够大 = 文件数 >= 30
  const df = new Map()
  if (语料够大) {
    for (const m of 条目) {
      const 集 = 切词(String(m.text || ''), 分词)
      if (用检索词) for (const g of 切词((Array.isArray(m.related) ? m.related : []).join(' '), 分词)) 集.add(g)
      for (const g of 集) df.set(g, (df.get(g) || 0) + 1)
    }
  }
  // 通用词：光有它们对谁都能对上，不该算「想起一件事」的证据
  const 泛词 = new Set(['今天', '昨天', '明天', '现在', '时候', '什么', '怎么', '为什么', '怎么样', '可以', '知道', '觉得', '一个', '这个', '那个', '东西', '事情', '这样', '那样', '一直', '还是', '就是', '没有'])
  const 词份量 = (g) => {
    if (泛词.has(g)) return { 权: 0.2, 计: 0 }
    if (!语料够大) return { 权: 1, 计: 1 }
    const 占比 = (df.get(g) || 0) / 文件数
    if (占比 >= 0.5) return { 权: 0.2, 计: 0 }    // 一半以上的记忆都带它 → 没有区分度
    if (占比 <= 0.02) return { 权: 1.2, 计: 2 }   // 稀有词：一个就顶两个（「改名」「鲸羽」这种）
    return { 权: 1, 计: 1 }
  }

  const 命中 = []
  for (const m of 条目) {
    const 文 = String(m.text || '')
    const 正文词 = 切词(文, 分词)
    // C（2026-12-06）：记忆自带的「检索词」（related，扩词时生成的同义/上位/场景词）也算进相关，折 0.6。
    // 门槛按「命中个数」算；默认关，只有 emo_recall 这类明确来翻旧账的路径才开。
    const 词词 = 用检索词 ? 切词((Array.isArray(m.related) ? m.related : []).join(' '), 分词) : null
    let 权 = 0
    let 计 = 0
    let 正计 = 0
    for (const g of 话) {
      const 在正 = 正文词.has(g)
      if (!在正 && !(词词 && 词词.has(g))) continue
      const s = 词份量(g)
      权 += 在正 ? s.权 : s.权 * 0.6
      计 += s.计
      if (在正 && s.权 >= 0.8) 正计++
    }
    let 相关 = 话.size ? Math.min(1, 权 / Math.max(3, 话.size * 0.35)) : 0
    // 整个问法就一个词（「改名」「JSONL」）：只要它有分量，就让它过 —— 人聊天就是这么问的
    const 单字过 = 话.size === 1 && 正计 >= 1
    if (!单字过 && 计 < Number(门槛 || 2)) 相关 = 0   // 门槛可调：1=宽（召回高、误伤多），2=严（默认；稀有词一个算两个）

    const at = Date.parse(m.at || m.createdAt || 0) || 0
    const 天 = Math.max(0, (现在 - at) / 86400000)
    const 半衰 = Math.max(1, Number(半衰天) || 14)
    const 新鲜 = Math.exp(-天 / 半衰)
    // 重要 = 基础重要 + 访问加成（ACT-R 那套"越常被想起越重要"），不改存量值
    const 基础重要 = Math.max(0, Math.min(1, Number(m.importance) || 0.4))
    // 2026-12-08：访问加成要**随时间衰减**（对齐 ACT-R 的 B=ln(Σt^-d)，d≈0.5）。
    //   只涨不跌就是反刍：越被想起越容易被再想起，最后变成"看什么都像那件事"。
    //   没有 lastHit 的老条目按记下来那天算（保守、可解释）。
    const 上次想起 = Number(m.lastHit) || at || 现在
    const 距上次 = Math.max(0, (现在 - 上次想起) / 86400000)
    const 访问加成 = Math.log1p(Number(m.hits || 0)) * 访问加成系数 *
      (Number.isFinite(距上次) ? Math.pow(0.5, 距上次 / 半衰) : 1)
    const 重要 = Math.min(1, 基础重要 + 访问加成)

    let 一致 = 0
    if (指纹可用(m)) {
      if (Math.sign(m.affect.P) === Math.sign(P) && Math.abs(P) > 0.15) 一致 += 0.7
      if (Math.sign(m.affect.A) === Math.sign(A) && Math.abs(A) > 0.2) 一致 += 0.3
    }

    // 硬规矩：这一句和这条记忆没一点共同语言，就别想起来
    if (相关 <= 0) continue   // 完全没共同语言就不想起来（心情像也不行）
    const 分 = w新 * 新鲜 + w重 * 重要 + w关 * 相关 + w心 * 一致
    if (分 > 0.2) 命中.push({
      分: Math.round(分 * 100) / 100,
      相关: Math.round(相关 * 100) / 100,
      条: m, text: 文,
      // 分项：给「为什么想起这条」用（2026-11-26）
      项: {
        新鲜: Math.round(新鲜 * 100) / 100,
        重要: Math.round(重要 * 100) / 100,
        相关: Math.round(相关 * 100) / 100,
        一致: Math.round(一致 * 100) / 100,
        访问加成: Math.round(访问加成 * 100) / 100,
        权: { 新鲜: w新, 重要: w重, 相关: w关, 心境: w心 },
        合计: Math.round(分 * 100) / 100,
      },
    })
  }
  命中.sort((a, b) => b.分 - a.分)
  return 命中.slice(0, 上限)
}

// 被想起来一次：记一笔（遗忘时看这个数）
export function 记命中(会话, id) {
  if (!id) return
  const { 原始, 路径 } = 读记忆(会话)
  if (!原始) return
  const 条 = (原始.memories || []).find((m) => m.id === id)
  if (!条) return
  条.hits = Number(条.hits || 0) + 1
  条.lastHit = Date.now()
  存库(会话, 原始)
}

// 改一条记忆的重要度（2026-12-08）：每日核对时她可以自己把标错的改掉。
// 只动 importance（和它连着的 category 一起），不动正文、不动它所在的层。
export function 改重要度(会话, id, 值) {
  if (!id) return { ok: false, 错: '要给记忆 id（先用 emo_recall 查）' }
  const 数 = Number(值)
  if (!Number.isFinite(数)) return { ok: false, 错: '重要度要是数字（0~1）' }
  const { 原始 } = 读记忆(会话)
  if (!原始) return { ok: false, 错: '读不到记忆库' }
  const 全 = 原始.memories || []
  let 条 = 全.find((m) => String(m.id) === String(id))
  if (!条) {
    // 前几位也行（跟 emo_recall 一个习惯），但撞到多条就不猜
    const 候 = 全.filter((m) => String(m.id).startsWith(String(id)))
    if (候.length > 1) return { ok: false, 错: '这个编号对上好几条（' + 候.slice(0, 4).map((m) => m.id).join('、') + '），再多给几位' }
    条 = 候[0]
  }
  if (!条) return { ok: false, 错: '没这条（id 对不对？）' }
  const 旧 = Number(条.importance) || 0
  const 新 = Math.round(Math.max(0, Math.min(1, 数)) * 100) / 100
  条.importance = 新
  条.category = 新 >= 1 ? 'stable_profile' : 'event'
  if (!存库(会话, 原始)) return { ok: false, 错: '写不进去（记忆库那边可能没权限）' }
  return {
    ok: true, 旧, 新, text: String(条.text || ''),
    // 2026-12-08：被取代的旧记忆不进注入——改它只是留档。别让人以为"提了就会想起来"。
    取代: 条['已被取代'] ? String(条['已被取代'].为什么 || '被新的那条取代了') : '',
  }
}

// 回头看一眼（2026-12-07）：「当时以为……现在看……」只追加一条，不覆盖旧的理解。
// 第一版只写这个字段：不动 PAD、不动关系、不动词表。
export function 标回顾(会话, id, 回顾 = {}) {
  if (!id || !回顾) return false
  const { 原始 } = 读记忆(会话)
  if (!原始) return false
  const 条 = (原始.memories || []).find((m) => m.id === id)
  if (!条) return false
  条.回顾 = Array.isArray(条.回顾) ? 条.回顾 : []
  条.回顾.push({ at: Date.now(), ...回顾 })
  if (条.回顾.length > 5) 条.回顾 = 条.回顾.slice(-5)
  return 存库(会话, 原始)
}

// 再巩固：一条记忆被想起时，用当前状态微调它的指纹。
// 不是覆盖 —— 编码时的词保留（那是"当时"），另记 lastMood（"最近想起时"）。
export function 再巩固(会话, id, 当前, { 系数 = 0.15 } = {}) {
  if (!id) return false
  const { 原始, 路径 } = 读记忆(会话)
  if (!原始) return false
  const 条 = (原始.memories || []).find((m) => m.id === id)
  if (!指纹可用(条)) return false
  const a = 条.affect
  const 混 = (旧, 新) => {
    const o = Number(旧) || 0
    const n = Number(新) || 0
    return Math.round((o + (n - o) * 系数) * 1000) / 1000
  }
  条.affect = {
    ...a,
    P: 混(a.P, 当前 && 当前.P),
    A: 混(a.A, 当前 && 当前.A),
    D: 混(a.D, 当前 && 当前.D),
    显著性: Math.min(1, Math.max(0.15, (Math.abs(混(a.A, 当前 && 当前.A)) + Math.abs(混(a.P, 当前 && 当前.P))) / 2)),
    lastMood: String((当前 && 当前.词) || a.词 || ''),
    lastRecallAt: Date.now(),
  }
  if (!存库(会话, 原始)) return false
  return true
}

// 遗忘：把很久没被想起、又不重要的条挪到 deleted（可恢复，不物理删）
// 规则：超过 保留天 天 且 从没被想起 且 重要度 < 阈值
export function 遗忘(会话, { 保留天 = 180, 重要阈值 = 0.6 } = {}) {
  const { 原始, 路径 } = 读记忆(会话)
  if (!原始 || !Array.isArray(原始.memories)) return { 移走: 0 }
  原始.deleted = Array.isArray(原始.deleted) ? 原始.deleted : []
  const 现在 = Date.now()
  const 留下 = []
  let 移走 = 0
  for (const m of 原始.memories) {
    const at = Date.parse(m.at || m.createdAt || 0) || 0
    const 天 = Math.max(0, (现在 - at) / 86400000)
    const 想起过 = Number(m.hits || 0) > 0
    const 重要 = Number(m.importance) || 0
    if (天 >= 保留天 && !想起过 && 重要 < 重要阈值) {
      原始.deleted.push({ id: m.id, text: m.text, at: m.at, importance: 重要, deletedAt: 现在, 原因: '长期没被想起且不重要' })
      移走++
    } else 留下.push(m)
  }
  if (移走) {
    原始.memories = 留下
    存库(会话, 原始)
  }
  return { 移走 }
}

// 2026-12-08 晚（主人问「越久越难想起吗」之后加的）：不自主记忆也有年龄效应——
// 日记研究里，忽然想起的事偏向近期（Berntsen 1996；Schlagman 等 2007）。
// 但它是**概率下降**，不是排除：用幂律 `(天龄+1)^-指数` 给池内加权，
// 旧事仍留一条长尾（怀旧、周年那种），指数 0 = 完全不看年龄。
export function 自发权重(条, 指数 = 0.5, 现在 = Date.now()) {
  const 幂 = Math.max(0, Number(指数) || 0)
  const at = Date.parse((条 && (条.at || 条.createdAt)) || '') || 0
  const 天龄 = at ? Math.max(0, (现在 - at) / 86400000) : 0
  return 幂 ? Math.pow(天龄 + 1, -幂) : 1
}

// 一条记忆 → 注入用的一行（带当时心里的底色）
// 2026-12-01：从「该自己冒出来」的候选里挑一条 —— 先被话头勾住（共同二元组 ≥2），
// 其次看心情同不同调。（Berntsen：不自主记忆多由线索触发）
// 2026-12-08：加 须有钩 —— 没有线索时返回 null，不再"随便挑一条"。
//   回忆不是轮播：不该凭"最久没想起"这类规则硬挖，得被什么东西勾住。
// 2026-12-08 晚：线索不止字面共词 —— 补两种（都不新增数据，关系账/景物账里现成）：
//   · 人物钩：这一句提到的人（或正在说话的人，主人除外），跟记忆里提到的人对得上；
//   · 景物钩：这一句提到的景物（名字/显示名/别名），跟记忆里提到的那个对得上。
//   优先级：字面共词 > 人物 > 景物 > 心情同调（越往后越宽，越容易误伤）。
//   池内不再均匀随机：按 自发权重（幂律年龄折扣）加权，越久远越难被勾出来。
export function 挑自发(候, 话 = '', 此刻P = 0, { 须有钩 = false, 人 = [], 景 = [], 年龄指数 = 0.5, 现在 = Date.now() } = {}) {
  if (!Array.isArray(候) || !候.length) return null
  const 二元 = (t) => {
    const s = String(t || '').replace(/[\s，。、！？,.!?；;：:""''（）()【】\[\]]/g, '')
    const 出 = new Set()
    for (let i = 0; i + 1 < s.length; i += 1) 出.add(s.slice(i, i + 2))
    return 出
  }
  const 话二元 = 二元(话)
  const 共词 = (m) => { let 交 = 0; for (const x of 二元(m && m.text)) if (话二元.has(x)) 交 += 1; return 交 }
  const 有词 = (m, 词们) => {
    const t = String((m && m.text) || '')
    for (const w of (词们 || [])) {
      const s = String(w || '').trim()
      if (s.length >= 2 && t.includes(s)) return true
    }
    return false
  }
  const P = Number(此刻P) || 0
  const 同调 = (m) => {
    if (!指纹可用(m)) return false
    const p = Number(m.affect.P) || 0
    return Math.abs(p) >= 0.15 && Math.abs(P) >= 0.15 && p * P > 0
  }
  const 勾中 = 候.filter((m) => 共词(m) >= 2)
  const 人中 = 人.length ? 候.filter((m) => 有词(m, 人)) : []
  const 景中 = 景.length ? 候.filter((m) => 有词(m, 景)) : []
  const 同调们 = 候.filter(同调)
  if (须有钩 && !勾中.length && !人中.length && !景中.length && !同调们.length) return null
  const 池 = 勾中.length ? 勾中 : (人中.length ? 人中 : (景中.length ? 景中 : (同调们.length ? 同调们 : 候)))
  // 幂律年龄折扣：越久远越难，但不停死
  const 权们 = 池.map((m) => 自发权重(m, 年龄指数, 现在))
  const 总 = 权们.reduce((a, b) => a + b, 0)
  if (!(总 > 0)) return 池[Math.floor(Math.random() * 池.length)]
  let 剩 = Math.random() * 总
  for (let i = 0; i < 池.length; i += 1) {
    剩 -= 权们[i]
    if (剩 <= 0) return 池[i]
  }
  return 池[池.length - 1]
}

// 保留率 R 与「注入时有多具体」（2026-12-01）
export function 渐忘(条, 参 = {}) {
  const 半 = Math.max(1, Number(参.半衰期天) || 14)
  const I = Math.max(0, Math.min(1, Number(条 && 条.importance) || 0.5))
  const 次 = Math.max(0, Number(条 && 条.hits) || 0)
  // 2026-12-01：重要的事更耐用 —— 除了 (1+2I) 的基础加成，再乘 (1 + 4I²)。
  // 依据：情绪显著性 / 事件重要性会加强巩固（McGaugh 的唤醒-巩固；Verduyn 2015：
  // 重要性 + 反刍是时长的主因）。I=1 时稳约 70 天（一年后还有四成），I=0.5 约 19 天。
  const 稳 = (半 * (1 + 2 * I)) / 3 * (1 + 4 * I * I) * Math.min(6, 1 + 0.15 * 次)
  const 锚时 = 条 && (条.at || 条.createdAt || 条.updatedAt)
  const 时 = 锚时 ? Date.parse(锚时) : NaN
  const 天 = Number.isFinite(时) ? Math.max(0, (Date.now() - 时) / 86400000) : 0
  const R = Math.pow(1 + 天 / 稳, -0.5)
  const 文 = String((条 && 条.text) || '').replace(/\s+/g, ' ').trim()
  if (R >= 0.6) return { 文, 糊: '' }
  if (R >= 0.3) return { 文: 文.slice(0, 120), 糊: '（细节有点糊了）' }
  if (R >= 0.12) {
    const 首句 = (文.split(/[。；;！!？?]/)[0] || 文).trim()
    return { 文: 首句.slice(0, 40), 糊: '（具体记不清了）' }
  }
  return { 文: 文.slice(0, 12), 糊: '（只记得有这么件事，细节想不起来了）' }
}

export function 成句(命中, 参 = {}) {
  const m = 命中.条
  const a = m.affect
  // 补盖的指纹不是「当时」的心情，别在注入里冒充它（2026-12-05）
  const 底 = a && a.词 && !a.补盖 ? `（当时心里：${a.词}）` : ''
  // 同一件事的前后段（2026-12-05 B）：一件事被切成两场时，想起一条就把相邻那段也带上
  const 兄弟 = Array.isArray(命中.同场) ? 命中.同场 : []
  const 兄弟句 = 兄弟.length
    ? `（这件事前后还记着：${兄弟.map((x) => String((x && x.text) || '').replace(/\s+/g, ' ').slice(0, 60)).filter(Boolean).join('；')}）`
    : ''
  const 文 = String(m.text || '').replace(/\s+/g, ' ').slice(0, 90)
  const 桥 = 命中.桥文 ? '（' + 命中.桥文 + '）' : ''
  const 记 = 渐忘(m, 参)
  return '想起一件事：' + 记.文 + 记.糊 + 底 + 桥 + 兄弟句
}

// ── 语义这一路（2026-11-05 加；2026-12-06 真正接上）──────────────────
// 本地小模型 bge-small-zh-v1.5（q8 量化，24MB，CPU 跑），装不上就退回纯字面。
// 模型文件放 ~/.dsh/emotion-memory/models/bge-small-zh/（config.json、tokenizer.json、onnx/model_quantized.onnx…），
// 从 hf-mirror 下的（国内直连 huggingface 常常不通）。
// 池化用 cls：bge 这一系是用 CLS 训的，mean 会掉一截。
// 门槛 0.55 怎么来的：12-06 用 15 条真实记忆写换说法问句评了一轮 —— cls 下 R@1 13/15、R@3 15/15，
// 该中的那条相似度 0.61~0.79；不相干的问句（「今天天气不错」）最高只到 0.48，0.55 正好把两边分开。
export const 向量法 = 'bge-small-zh-q8-cls'
export const 语义模型目录 = join(homedir(), '.dsh', 'emotion-memory', 'models', 'bge-small-zh')

/** 模型文件在不在（设置页 / 测试用）—— 只查文件，不加载。 */
export function 模型在(目录 = 语义模型目录) {
  try {
    return existsSync(join(目录, 'onnx', 'model_quantized.onnx')) && existsSync(join(目录, 'tokenizer.json'))
  } catch { return false }
}

let 提P = null

// 取 @huggingface/transformers：先按正常解析，再顺着宿主那棵树找。
// 为什么不能只写 bare import（2026-12-06）：pnpm 的 profile 把它装在 profile 根上，
// 从插件目录里 import 照样解析得到；但开发目录（_pr 里那份）不在任何 node_modules 下面，
// 单测和「直接跑 lib」就跑不起来 —— 多这一条，开发目录也能跑。
async function 取语义库() {
  try { return await import('@huggingface/transformers') } catch { /* 往下找 */ }
  const 候选 = []
  try {
    if (process.env.DSH_HOST_MODULES) 候选.push(process.env.DSH_HOST_MODULES)
    const 家 = process.env.DSH_HOME || join(homedir(), '.dsh')
    if (process.env.APPDATA) 候选.push(join(process.env.APPDATA, 'npm', 'node_modules'))
    else 候选.push('/usr/local/lib/node_modules', '/usr/lib/node_modules')
    for (const p of (() => { try { return readdirSync(join(家, 'profiles')) } catch { return [] } })()) {
      候选.push(join(家, 'profiles', p, 'node_modules'))
    }
  } catch { /* ignore */ }
  const { pathToFileURL } = await import('node:url')
  for (const r of 候选) {
    try {
      const 包 = join(r, '@huggingface', 'transformers')
      const 描述 = join(包, 'package.json')
      if (!existsSync(描述)) continue
      const j = JSON.parse(readFileSync(描述, 'utf8'))
      const dot = j.exports && j.exports['.']
      const rel = typeof dot === 'string' ? dot : (dot && (dot.import || dot.default)) || j.module || j.main
      if (!rel) continue
      const 文件 = join(包, String(rel).replace(/^\.\//, ''))
      if (!existsSync(文件)) continue
      return await import(pathToFileURL(文件).href)
    } catch { /* 这家不行就下一家 */ }
  }
  return null
}

async function 取提() {
  if (!提P) {
    // 动态引入：依赖没装时插件照常跑，只是没有语义那一路
    提P = (async () => {
      const mod = await 取语义库()
      if (!mod) throw new Error('@huggingface/transformers 没装')
      return mod.pipeline('feature-extraction', 语义模型目录, { dtype: 'q8' })
    })().catch((e) => {
      提P = undefined
      throw e
    })
  }
  return 提P
}

export async function 向量(文本) {
  try {
    if (!模型在()) return null
    const 提 = await 取提()
    const r = await 提(String(文本 || '').slice(0, 500), { pooling: 'cls', normalize: true })
    return Array.from(r.data)
  } catch { return null }
}

export function 余弦(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return 0
  let n = 0
  for (let i = 0; i < a.length; i++) n += a[i] * b[i]
  return n
}

// 这条的向量该不该（重）算：没有向量，或者向量是别的池化/模型算的（vec法 对不上）
export const 该补向量 = (m) => !(Array.isArray(m.vec) && m.vec.length && m.vec法 === 向量法)

// 后台给缺向量的条目补上，不阻塞对话。
// 换了池化方式 / 换了模型，旧向量就不再同构 —— 靠 vec法 这个戳认出来，重算。
export async function 补向量(会话, 限 = 30) {
  const { 条目, 原始 } = 读记忆(会话)
  if (!原始) return 0
  let 补了 = 0
  for (const m of 条目) {
    if (补了 >= 限) break
    if (!该补向量(m)) continue
    const v = await 向量(m.text)
    if (v) { m.vec = v.map((x) => Math.round(x * 1000) / 1000); m.vec法 = 向量法; 补了++ }
  }
  if (补了) 存库(会话, 原始)
  return 补了
}

// 字面 + 向量，RRF 融合。问向量为 null 时就是纯字面。
export function 检索融合(会话, 选项 = {}, 问向量 = null) {
  const 字面 = 检索(会话, 选项)
  if (!问向量 || !Array.isArray(问向量)) return 字面
  const { 条目 } = 读记忆(会话)
  if (!条目.length) return 字面
  const 门槛 = Number.isFinite(Number(选项.语义门槛)) ? Number(选项.语义门槛) : 0.55
  const 上限 = Math.max(1, Math.min(20, Number(选项.语义上限) || 10))
  const 语义 = 条目
    .map((m) => ({ m, 分: (Array.isArray(m.vec) && m.vec.length) ? 余弦(问向量, m.vec) : 0 }))
    .filter((x) => x.分 >= 门槛)
    .sort((a, b) => b.分 - a.分)
    .slice(0, 上限)
  const 都 = new Map()
  const 拿 = (m) => {
    const id = m.id || String(m.text || '').slice(0, 20)
    if (!都.has(id)) 都.set(id, { 条: m, rrf: 0, 分: 0, text: String(m.text || ''), 项: null, 语义: 0, 来源: [] })
    return 都.get(id)
  }
  字面.forEach((x, i) => {
    const 现 = 拿(x.条)
    现.rrf += 1 / (60 + i + 1)
    现.分 = Math.max(现.分, Number(x.分) || 0)
    现.项 = x.项 || null
    现.来源.push('字面')
  })
  语义.forEach((x, i) => {
    const 现 = 拿(x.m)
    现.rrf += 1 / (60 + i + 1)
    现.语义 = Math.max(现.语义, Number(x.分) || 0)
    现.来源.push('向量')
  })
  return [...都.values()].sort((a, b) => b.rrf - a.rrf).map((x) => ({
    分: x.分,
    相关: (x.项 && x.项.相关) || 0,
    条: x.条, text: x.text,
    项: x.项,
    语义: Math.round(x.语义 * 100) / 100,
    rrf: Math.round(x.rrf * 10000) / 10000,
    来源: x.来源.join('+'),
  }))
}
