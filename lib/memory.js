// memory.js —— 铸心的存储层（2026-11-03，铸心模型 0.1）
// 派生自 xsy822/dsh-emotion-memory（原作者 xiaoshiyan，MIT；见 LICENSE-dsh-emotion-memory），已修改。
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
import { 加一票, 读链 } from './链接.js'
import { 层标 } from './层.mjs'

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

// 2026-12-13（外部复核 #11）：导出「整本写回」给导入用 —— 导入以前拿到的是**合并视图**
//   （会话 + 区域 + 全局），再把它整份写进会话文件，等于把全局那几条复制进会话层；
//   现在拿同一份合并视图交给 saveStore（按层拆回去），新加的条目没有层标、自然落进会话层。
export function 写整本(会话, 原始) {
  return 存库(会话, 原始)
}

/**
 * 这条的指纹能不能当「当时的心情」用（2026-12-05）。
 * 补盖（affect.补盖）的不算 —— 那是后来某一轮拿当时的心情补的，不是这条记忆「当时」的心境。
 * 看见补盖的指纹：检索不加心境一致分、余波不拉、联想情绪桥不走、再巩固不动它。
 */
export const 指纹可用 = (m) => Boolean(m && m.affect && !m.affect.补盖 && !m.affect.继承自)

export function 读记忆(会话, 读选项 = null) {
  const k = 库键(会话)
  if (!k) return { 条目: [], 原始: null, 路径: null }
  if (外部库 && typeof 外部库.loadStore === 'function') {
    // 2026-12-18：外部只读桥把 loadStore 的选项（只读 / 显式工作区 / 核实）透传进来；
    // 给了选项就按它来，读不了要如实抛（不能掉回直读绕开人设卡与分层过滤）。
    if (读选项 && typeof 读选项 === 'object') {
      const 原始 = 外部库.loadStore(k, Boolean(读选项.核实), 读选项)
      return { 条目: Array.isArray(原始.memories) ? 原始.memories : [], 原始, 路径: 库路径(k) }
    }
    try {
      const 原始 = 外部库.loadStore(k)
      return { 条目: Array.isArray(原始.memories) ? 原始.memories : [], 原始, 路径: 库路径(k) }
    } catch (e) {
      if (e && e.code === 'WHALE_SHARED_READ_FAILED') return { 条目: [], 原始: null, 路径: null, 错: e.message }
      // 其余情况保留原有兼容路径
    }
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

import { 同场短句 } from './景物联动.js'
export function 检索(会话, {
  关联命中 = null,
  词 = '', P = 0, A = 0, 上限 = 3, 现在 = Date.now(), 半衰天 = 14,
  权重 = {}, 门槛 = 2, 用检索词 = false, 分词 = '二元组',
  // 2026-12-12（分层配额）：两条新开关，只给「事实每轮」和分层用，默认关 = 老行为。
  只要事实 = false,   // 候选只留长期事实（stable_profile）
  不要新鲜 = false,   // 打分里去掉「新鲜」那一项（事实不该因为旧而沉底）
  读选项 = null,      // 2026-12-18：外部只读桥透传的 loadStore 选项（只读 / 显式工作区 / 核实）
  条目 = null,        // 2026-12-19：覆盖候选库（只给手动查看用；自动路径不传，照旧读本会话可见库）
} = {}) {
  const w新 = Number.isFinite(Number(权重.新鲜)) ? Number(权重.新鲜) : 0.20
  const w重 = Number.isFinite(Number(权重.重要)) ? Number(权重.重要) : 0.15
  const w关 = Number.isFinite(Number(权重.相关)) ? Number(权重.相关) : 0.60
  const w心 = Number.isFinite(Number(权重.心境)) ? Number(权重.心境) : 0.05
  const 访问加成系数 = Number.isFinite(Number(权重.访问加成)) ? Number(权重.访问加成) : 0.08
  const 库条目 = Array.isArray(条目) ? 条目 : 读记忆(会话, 读选项).条目
  if (!库条目.length) return []
  const 话 = 切词(词, 分词)
  if (!话.size && !关联命中) return []

  // ── 词的「分量」（2026-12-06，IDF 思路）────────────────────────────
  // 只数重合、不区分词有多常见，会出两种毛病（评测-召回 第一次跑抓到的）：
  //   ① 「今天天气不错」靠一个「今天」就想起「夜间核对今天的新记忆」（负例只过 2/4）；
  //   ② 只给一个词（「改名」「JSONL」）时重合只有 1 个，被门槛 2 整个挡掉 —— 可人聊天就是这么问的。
  // 现在：越常见的词越轻（份量小、不算进门槛）；泛词单独列一份（光靠它们想不起事）；
  // 稀有词一个算两个：所以「改名」「鲸羽」这种单独一个词也够门槛，而「今天」「阿明」这种不算数。
  // 语料太小（<30 条）时 IDF 没意义，整段退回全 1 —— 行为跟以前完全一样。
  const 文件数 = 库条目.length
  const 语料够大 = 文件数 >= 30
  const df = new Map()
  if (语料够大) {
    for (const m of 库条目) {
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
  // 2026-12-09：和记忆后端对齐 —— 只有「明确取代」的才算过期留档；
  //   自动判重（「跟新记的几乎一样」）仍然埋掉，除非新条带了事实键 / 点名取代（那说明是值变了，不是同一句说两遍）。
  const 由id = new Map(库条目.filter((x) => x && x.id).map((x) => [String(x.id), x]))
  const 是明确取代 = (m) => {
    const 为 = String((m && m['已被取代'] && m['已被取代'].为什么) || '')
    if (!/几乎一样/.test(为)) return true
    const 新条 = 由id.get(String((m && m['已被取代'] && m['已被取代'].被谁) || ''))
    return !!(新条 && (新条.事实键 || 新条.取代了))
  }
  for (const m of 库条目) {
    if (m && m['已被取代'] && !是明确取代(m)) continue   // 自动判重那类：埋掉，不参与检索
    // 2026-12-12（分层配额）：「事实每轮」只挑长期事实，事件不参与它那一轮
    if (只要事实 && m && m.category !== 'stable_profile') continue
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

    const 对上景物 = 关联命中?.(m)
    const 景物带出 = 相关 === 0 && 对上景物
    if (对上景物) 相关 = 1
    const at = Date.parse(m.at || m.createdAt || 0) || 0
    const 天 = Math.max(0, (现在 - at) / 86400000)
    const 半衰 = Math.max(1, Number(半衰天) || 14)
    // 2026-12-08：唤醒下限（借鉴 AFT 的「ACT-R 幂律 + arousal floor」；Cahill & McGaugh 1995）。
    //   高唤醒的事不该像普通事一样缩到零 —— 给它一个按「当时多显著」折算的下限，
    //   再旧也留一点点新鲜度（权重.唤醒下限 = 0 就关掉，回到纯指数衰减）。
    //   只认**真实指纹**：补盖的指纹不是「当时」，不参与。
    const 唤醒底 = Math.max(0, Math.min(1, Number(权重.唤醒下限) || 0))
    const 显著度 = 指纹可用(m) ? Math.max(0, Math.min(1, Number(m.affect.显著性) || Math.abs(Number(m.affect.A) || 0))) : 0
    const 新鲜 = Math.max(Math.exp(-天 / 半衰), 唤醒底 * 显著度)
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
    // 2026-12-12：事实那条路`不要新鲜`——长期事实的 at 是「记下来的那天」，
    //   按半衰期衰减的话，两个月前记下的约定会沉到 9 条事实的底部，而每层只有 1 个名额。
    //   事实的价值不在「新不新」，在「成不成立」：没被取代的旧约定和新的同样成立。
    //   ⚠ 去掉一项之后总量程变了（满分从 1.0 掉到 0.8），门槛 0.45 就变得更难过 —— 所以按
    //   「还剩下的权重之和」归一化，让同一个门槛在两条路上含义一致。普通回忆这条路不缩放（缩放=1）。
    const 分项新鲜 = 不要新鲜 ? 0 : w新 * 新鲜
    const 活跃总 = (不要新鲜 ? 0 : w新) + w重 + w关 + w心
    const 缩放 = 不要新鲜 && 活跃总 > 0 ? 1 / 活跃总 : 1
    let 分 = (分项新鲜 + w重 * 重要 + w关 * 相关 + w心 * 一致) * 缩放
    // 2026-12-09：**编年史**——事实更新后，带旧事实的记忆降权留档（默认 0.35，可配），
    //   不是删除：它依旧能被想起来，只是排在新的后面。后端召回那边是直接排除，
    //   这条是插件注入这条路的口径，两边现在对齐了「旧的不会被当成现在」。
    const 过期折 = Math.max(0, Math.min(1, Number(权重.过期降权 ?? 0.35)))
    const 已过期 = Boolean(m && m['已被取代'])
    if (已过期) 分 *= 过期折
    if (分 > 0.2) 命中.push({
      分: Math.round(分 * 100) / 100,
      相关: Math.round(相关 * 100) / 100,
      条: m, text: 文, 景物带出,
      // 分项：给「为什么想起这条」用（2026-11-26）
      项: {
        新鲜: Math.round(新鲜 * 100) / 100,
        重要: Math.round(重要 * 100) / 100,
        相关: Math.round(相关 * 100) / 100,
        一致: Math.round(一致 * 100) / 100,
        访问加成: Math.round(访问加成 * 100) / 100,
        ...(已过期 ? { 已过期: true, 过期折 } : {}),
        权: { 新鲜: w新, 重要: w重, 相关: w关, 心境: w心 },
        合计: Math.round(分 * 100) / 100,
      },
    })
  }
  命中.sort((a, b) => b.分 - a.分)
  let 余 = 2
  return 命中.filter(x => !x.景物带出 || 余-- > 0).slice(0, 上限)
}

/** 注入时「已被取代」的每轮最多带 1 条（2026-12-09，编年史：旧的降权留档，但别一次带一堆旧的）。 */
export function 限过期条(候选 = [], 上限 = 1) {
  const 数 = Math.max(0, Number(上限) === 0 ? 0 : (Number(上限) || 1))
  let 计 = 0
  return (Array.isArray(候选) ? 候选 : []).filter((c) => {
    const 代 = Boolean(c && c.条 && c.条['已被取代'])
    if (!代) return true
    计 += 1
    return 计 <= 数
  })
}

// ── 编年史（2026-12-15，阶段二 #09）：旧说法被想起时，把现在那条一起带出来 ──
//   以前只标一句「（旧说法，已经被新的取代）」—— 她看得见旧的那句，却看不到现在记的是什么，
//   要讲「为什么错」还得自己再翻。现在顺着 已被取代.被谁 找下去（甲→乙→丙 时指向丙，现在这一版），
//   原因取旧条自己的 已被取代.原因（阶段二 #08）：
//     误记 = 当时记错了；变更 = 以前是对的，后来变了；例外 = 只是当时一次例外；整理 = 归并整理前的说法；
//     没写（老记录）= 不详，只说「已经被新的取代」。
//   ⚠ 新条不在这一本能看到的库里（别的会话私下纠正的）时，什么都不外泄 —— 只说这边看不到。
const 取代原因话 = {
  误记: '当时记错了',
  变更: '以前是对的，后来变了',
  例外: '只是当时一次例外',
  整理: '归并整理前的说法',
}

/** 给一条「已被取代」的旧记忆找它现在接上的那条新条。不是旧条返回 null。 */
export function 取代信息(m, 库) {
  if (!m || !m['已被取代']) return null
  const 表 = new Map()
  for (const x of (Array.isArray(库) ? 库 : [])) if (x && x.id) 表.set(String(x.id), x)
  const 因 = String(m['已被取代'].原因 || '')
  let 现 = 表.get(String(m['已被取代'].被谁 || '')) || null
  const 见 = new Set([String(m.id || '')])
  let 跳 = 0
  while (现 && 现['已被取代'] && 跳 < 12 && !见.has(String(现.id))) {
    见.add(String(现.id))
    const 下 = 表.get(String(现['已被取代'].被谁 || '')) || null
    if (!下) break
    现 = 下
    跳 += 1
  }
  if (现 === m) 现 = null
  // 完整 = 顺着链走到了一个「没被取代」的现在版本；链断了（更后面那条不在库里）时 现 是最后找到的那条
  const 完整 = Boolean(现 && !现['已被取代'])
  return {
    原因: 因,
    因话: 取代原因话[因] || '',
    新条: 现,
    新文: 现 ? String(现.text || '').replace(/\s+/g, ' ').slice(0, 90) : '',
    在库: Boolean(现),
    完整,
  }
}

/** 旧条接的那半句（不带括号）：原因 + 现在记的是什么；新条看不到时只说看不到。 */
export function 取代说明(m, 库) {
  if (!m || !m['已被取代']) return ''
  const 说 = 取代信息(m, 库)
  const 因 = 说 ? 说.因话 : ''
  const 文 = 说 && 说.新文 ? 说.新文 : ''
  const 可见 = Array.isArray(库) ? 库 : []
  const 键 = 归一事实键(m.事实键)
  const 态 = 键 ? 键现状(可见).get(键) : null
  const 首 = 可见.find(x => x?.id && String(x.id) === String(m['已被取代'].被谁 || ''))
  // 2026-12-15（阶段四 B2 / B4）：顺着可见的取代链走，中间纠正版最多带最近两版（加上被想起的这条和现在这条，一共最多四条）。
  const 链 = []
  {
    let p = 首 || null
    const 见 = new Set([String(m.id || '')])
    while (p && !见.has(String(p.id)) && 链.length < 12) {
      见.add(String(p.id))
      链.push(p)
      if (!p['已被取代']) break
      const 下 = 可见.find(x => x && String(x.id) === String(p['已被取代'].被谁 || '')) || null
      if (!下) break
      p = 下
    }
  }
  const 中 = 链.filter(x => x['已被取代'] && !(说 && x === 说.新条))
  const 显示中 = 中.length > 2 ? 中.slice(-2) : 中
  let 后 = ''
  if (中.length > 显示中.length) 后 += '；更早还改过 ' + (中.length - 显示中.length) + ' 版'
  for (let i = 0; i < 显示中.length; i += 1) {
    const x = 显示中[i]
    后 += (i === 0 && 中.length === 显示中.length ? '；当时改记为：' : '；后来改记为：') + 短句(x)
    const 这因 = 取代原因话[String(x['已被取代'].原因 || '')]
    if (这因) 后 += '；这版' + 这因
  }
  if (文 && !说.完整) 后 += '；后来记的是：' + 文 + '（这版也已被取代，后续未核实）'
  if (!首 && Array.isArray(库) && m['已被取代'].被谁) 后 += '；取代它的那条这边看不到'
  if (态?.冲突) 后 += '；现在有多个版本待核实'
  else if (态?.例外) 后 += '；本会话例外：' + 短句(态.例外) + '；别处仍按：' + 短句(态.现行)
  else if (态?.现行?.本会话例外) 后 += '；原例外对应的默认值待核实'
  else if (文 && 说.完整) 后 += '；现在记的是：' + 文
  else if (态?.现行) 后 += '；同一件事现在记的是：' + 短句(态.现行)
  if (因) return 因 + 后
  return '已经被新的取代' + 后
}

/** 注入里接在旧条后面的括号：'（旧说法：…）'；不是旧条返回空串。 */
export function 取代话(m, 库) {
  const 内 = 取代说明(m, 库)
  return 内 ? '（旧说法：' + 内 + '）' : ''
}

// ── 编年史（2026-12-15，阶段二 #10）：跨层纠正与双当前值 ──
//   同一件事（同一个「事实键」）在**这一本能看到的库里**可能有不止一条还活着的说法：
//   · 例外：新条带 `本会话例外: { 对: 旧条id }`（只在会话里记的、不算改口）—— 本会话优先新条，别处照旧旧条；
//   · 谁也没说替代谁（会话私下纠正了旧全局条，全局后来又写了一条）：不替谁做主，两条并列成「未核实版本」，
//     提示先确认以哪条为准。不凭层数 / 写入先后擅自选一条。
const 事实键归一 = (k) => {
  let s = String(k == null ? '' : k).trim()
  if (!s) return ''
  s = s.replace(/[．。｡]/g, '.').replace(/[：:]/g, '.').replace(/[｜|]/g, '.')
  s = s.replace(/\s+/g, '').toLowerCase()
  s = s.replace(/^[`'"「『\[(（]+/, '').replace(/[`'"」』\])）]+$/, '')
  s = s.replace(/[/／>＞-]{1}(?=[^.]*$)/, '.')
  if (s.length > 24) s = s.slice(0, 24)
  return s
}
export const 归一事实键 = 事实键归一
const 短句 = (m) => String((m && m.text) || '').replace(/\s+/g, ' ').trim().slice(0, 60)
const 是例外条 = (m) => Boolean(m && m.本会话例外 && m.本会话例外.对)

/**
 * 按事实键看「现在这一版」：只看还活着的（没被取代）。
 * @returns {Map<string, { 现行: object|null, 例外: object|null, 冲突: boolean, 全部: object[], 键名: string }>}
 */
export function 键现状(库 = []) {
  const 组 = new Map()
  for (const m of (Array.isArray(库) ? 库 : [])) {
    if (!m || m['已被取代'] || !m.事实键) continue
    const k = 事实键归一(m.事实键)
    if (!k) continue
    if (!组.has(k)) 组.set(k, { 全部: [], 键名: String(m.事实键) })
    组.get(k).全部.push(m)
  }
  const 出 = new Map()
  for (const [k, v] of 组) {
    const 有效例外 = v.全部.filter((x) => 是例外条(x) && v.全部.some((y) => y !== x && String(y.id || '') === String(x.本会话例外.对 || '')))
    const 其余 = v.全部.filter((x) => !有效例外.includes(x))
    let 态 = { 现行: null, 例外: null, 冲突: true, 全部: v.全部, 键名: v.键名 }
    if (有效例外.length === 1 && 其余.length === 1 && String(有效例外[0].本会话例外.对 || '') === String(其余[0].id || '')) {
      态 = { 现行: 其余[0], 例外: 有效例外[0], 冲突: false, 全部: v.全部, 键名: v.键名 }
    } else if (有效例外.length === 0 && 其余.length === 1) {
      态 = { 现行: 其余[0], 例外: null, 冲突: false, 全部: v.全部, 键名: v.键名 }
    }
    出.set(k, 态)
  }
  return 出
}

/** 给一条记忆（或它所在的键）接的「同一件事还有别的说法」提示；没有就空串。 */
export function 键提示(m, 库) {
  if (!m || !Array.isArray(库)) return ''
  if (!m.事实键 && !m['已被取代'] && m.id) {
    // 2026-12-15（阶段四 B2）：老记录没有事实键时，也能通过明确的指向核对例外，只看当前可见库。
    if (是例外条(m)) {
      const 对 = 库.find(x => x && !x['已被取代'] && String(x.id) === String(m.本会话例外.对))
      return 对 ? '（这是本会话的例外；别处仍按：' + 短句(对) + '）' : '（原为例外，默认值待核实）'
    }
    const 例 = 库.filter(x => 是例外条(x) && !x['已被取代'] && String(x.本会话例外.对) === String(m.id))
    if (例.length) return '（本会话另有例外：' + 例.map(短句).join('；') + (例.length > 1 ? '，待核实' : '') + '）'
  }
  const k = 事实键归一(m.事实键)
  if (!k) return ''
  let 态 = null
  try { 态 = 键现状(库).get(k) || null } catch { 态 = null }
  if (!态) return ''
  const 名 = String(m.事实键 || 态.键名 || k)
  const 是我 = (x) => x && String(x.id || '') === String(m.id || '')
  if (m['已被取代']) {
    if (!态.冲突) return ''
    return '（同一件事「' + 名 + '」现在有 ' + 态.全部.length + ' 条没被取代的说法：' + 态.全部.map(短句).join('；') + ' —— 谁都没说替代了谁，先别当成确定，问一句以哪条为准）'
  }
  // 2026-12-15（阶段四 B2）：原本是例外、可它对的那条默认值这边已不在现行里 —— 别把它说成确定。
  if (是例外条(m) && !态.冲突 && !态.例外) return '（原为本会话例外，默认值待核实）'
  if (态.例外 && 是我(态.例外)) return 态.现行 ? '（这是本会话的例外；别处仍按：' + 短句(态.现行) + '）' : ''
  if (态.例外 && 是我(态.现行)) return '（本会话另有例外：' + 短句(态.例外) + '）'
  if (态.冲突) {
    const 别 = 态.全部.filter((x) => !是我(x))
    if (!别.length) return ''
    const 头 = (是例外条(m) && !态.例外)
      ? '（这条原本是本会话的例外，它对着的那条已经不在现行里了；同一件事还有没被取代的说法：'
      : '（同一件事「' + 名 + '」还有没被取代的说法：'
    return 头 + 别.map(短句).join('；') + ' —— 谁都没说替代了谁，先别当成确定，问一句以哪条为准）'
  }
  return ''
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
// 2026-12-08：两条记忆一起被想起 → 链接加强（双向都记）。
//   票数按「关系类型」给（见 lib/链接.js）：联想 1.0 > 反差/修复 0.8 > 主路 0.5 > 同轮 0.3。
//   每条最多 8 条链，满了按「衰减后的当前强度」淘汰最弱的（fan effect，Anderson 1974）。
export function 加链接(会话, 甲id, 乙id, { 源 = '主路', 票 = null, 现在 = Date.now() } = {}) {
  return 加链接们(会话, [{ 甲: 甲id, 乙: 乙id, 源, 票 }], { 现在 }) > 0
}

/** 批量版：一轮里所有「一起被想起」的链接一次读、一次写（一对一次会整库重写好几遍，太贵）。 */
export function 加链接们(会话, 对们 = [], { 现在 = Date.now() } = {}) {
  const { 原始 } = 读记忆(会话)
  if (!原始 || !Array.isArray(原始.memories)) return 0
  const 表 = new Map(原始.memories.filter((m) => m && m.id).map((m) => [String(m.id), m]))
  const 在 = new Set(表.keys())
  let 成 = 0
  for (const p of (Array.isArray(对们) ? 对们 : [])) {
    const a = String((p && p.甲) || '').trim()
    const b = String((p && p.乙) || '').trim()
    if (!a || !b || a === b) continue
    const 源 = String((p && p.源) || '主路')
    const 甲 = 表.get(a)
    const 乙 = 表.get(b)
    if (!甲 || !乙) continue
    // 2026-12-09：加票时顺手把这条自己身上「指着已经不存在的记忆」的链清掉（指向「已被取代」的保留）。
    甲.链 = 加一票(读链(甲), b, 源, p && p.票, 现在).filter((x) => x && 在.has(String(x.id)))
    乙.链 = 加一票(读链(乙), a, 源, p && p.票, 现在).filter((x) => x && 在.has(String(x.id)))
    成 += 1
  }
  if (成) 存库(会话, 原始)
  return 成
}

/** 断开两条记忆之间的链（双向）。2026-12-09：链接会被反复共现加强，给她一个能修的手。
 *  只删链，不动记忆正文、重要度、情绪。返回 { ok, 断了 }。 */
export function 断链(会话, 甲id, 乙id) {
  const a = String(甲id || '').trim()
  const b = String(乙id || '').trim()
  if (!a || !b || a === b) return { ok: false, error: '两条记忆的编号都要给（而且不能是同一条）' }
  const { 原始 } = 读记忆(会话)
  if (!原始 || !Array.isArray(原始.memories)) return { ok: false, error: '读不到记忆库' }
  const 甲 = 原始.memories.find((m) => m && String(m.id) === a)
  const 乙 = 原始.memories.find((m) => m && String(m.id) === b)
  if (!甲 || !乙) return { ok: false, error: '有一条找不到了（可能被删掉或被取代了）' }
  const 前 = 读链(甲).length + 读链(乙).length
  甲.链 = 读链(甲).filter((x) => String((x && x.id) || '') !== b)
  乙.链 = 读链(乙).filter((x) => String((x && x.id) || '') !== a)
  if (!存库(会话, 原始)) return { ok: false, error: '存不进去（库那边可能没权限）' }
  return { ok: true, 断了: 前 - (读链(甲).length + 读链(乙).length) }
}

/** 清僵尸链（2026-12-09，主人定的）：删掉指向「库里已经不存在」的记忆的链。
 *  ⚠ 指向**「已被取代」的保留**——旧事实也是记忆（海变陆地，「这里是一片海」那段也值得被想起），
 *  它是编年史里的旧说法，不是「不存在」。只有真被删掉（进「已删」的 deleted）的才清。 */
export function 清僵尸链(会话) {
  const { 原始 } = 读记忆(会话)
  if (!原始 || !Array.isArray(原始.memories)) return { ok: false, error: '读不到记忆库', 清: 0 }
  const 在 = new Set(原始.memories.filter((m) => m && m.id).map((m) => String(m.id)))
  let 清 = 0
  for (const m of 原始.memories) {
    if (!m || !Array.isArray(m.链)) continue
    const 前 = m.链.length
    m.链 = m.链.filter((x) => x && 在.has(String(x.id)))
    清 += 前 - m.链.length
  }
  if (清 && !存库(会话, 原始)) return { ok: false, error: '存不进去', 清: 0 }
  return { ok: true, 清 }
}

export function 标回顾(会话, id, 回顾 = {}, 基线 = null) {
  if (!id || !回顾) return false
  const { 原始 } = 读记忆(会话)
  if (!原始) return false
  const 条 = (原始.memories || []).find((m) => m.id === id)
  if (!条) return false
  // 2026-12-19（GPT 复核 #7）：保存前再核对正文 / 原话引用 ——
  //   模型等回答期间原文被改过的话，旧解释不能附到新正文上（只改 hits / 重要度这类不算改动）。
  if (基线 && typeof 基线 === 'object') {
    if (基线.正文 !== undefined && String(条.text || '') !== String(基线.正文 || '')) return false
    if (基线.原话 !== undefined && String((条.ref && 条.ref.原话) || '') !== String(基线.原话 || '')) return false
  }
  const 当时 = typeof 回顾.当时 === 'string' ? 回顾.当时 : ''
  if (当时 && String(条.text || '').slice(0, 当时.length) !== 当时) return false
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
      // 保留补记识别所需的场号与来源会话。
      原始.deleted.push({ id: m.id, text: m.text, at: m.at, importance: 重要, deletedAt: 现在, 原因: '长期没被想起且不重要',
        ...(m.场 ? { 场: m.场 } : {}), ...(m.场 && m.ref?.session ? { ref: { session: m.ref.session } } : {}) })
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
// 2026-12-01：从「该自己冒出来」的候选里挑一条 —— 先被话头勾住，其次看心情同不同调。
//   （Berntsen：不自主记忆多由线索触发）
// 2026-12-08：加 须有钩 —— 没有线索时返回 null，不再"随便挑一条"。
//   回忆不是轮播：不该凭"最久没想起"这类规则硬挖，得被什么东西勾住。
// 2026-12-08 晚：线索补两种（都不新增数据，关系账/景物账里现成）：
//   · 人物钩：这一句提到的人（或正在说话的人，主人除外），跟记忆里提到的人对得上；
//   · 景物钩：这一句提到的景物（名字/显示名/别名），跟记忆里提到的那个对得上。
// 2026-12-08 深夜（主人问「忽然想起和联想还有区别吗」之后）：**字面共词从钩子里拿掉**。
//   词归联想（已经想起的 A 顺着一个词牵出 B），人 / 景物 / 心情归忽然想起（凭空被这一句勾住）。
//   同一种线索不在两条路上各做一遍 —— 各做一遍，两条路就常常挑到同一件事。
//   优先级：人物 / 景物（都是具体的东西，并成一个池）> 心情同调（最宽，只在没有具体线索时兜底）。
//   池内不再均匀随机：按 自发权重（幂律年龄折扣）加权，越久远越难被勾出来。
export function 挑自发(候, 此刻P = 0, { 须有钩 = false, 人 = [], 景 = [], 时 = [], 年龄指数 = 0.5, 现在 = Date.now() } = {}) {
  if (!Array.isArray(候) || !候.length) return null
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
  const 人中 = 人.length ? 候.filter((m) => 有词(m, 人)) : []
  const 景中 = 景.length ? 候.filter((m) => 有词(m, 景)) : []
  // 2026-12-19（第十项②）：时间钩 —— 夜里 / 同一个节日勾住的那几条（调用方已算好 id；
  // 同一场「场 / 续」的兄弟条也在里面）。和人物 / 景物一样算具体线索，并成一个池。
  const 时集 = new Set((Array.isArray(时) ? 时 : []).map((x) => String(x)))
  const 时中 = 时集.size ? 候.filter((m) => m && 时集.has(String(m.id))) : []
  // 人物、景物、时间都是「这一句 / 此刻点了名的具体东西」，并成一个池：两个都被提到时不该只顾其一
  const 具体 = [...new Set([...人中, ...景中, ...时中])]
  const 同调们 = 候.filter(同调)
  if (须有钩 && !具体.length && !同调们.length) return null
  const 池 = 具体.length ? 具体 : (同调们.length ? 同调们 : 候)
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
  // 继承来的指纹（2026-12-19）只作展示：标明是另一方当时的心境，不参与情绪功能
  const 底 = a && a.词 && !a.补盖
    ? (a.继承自 ? `（${a.继承自}的心里：${a.词}，只作展示）` : `（当时心里：${a.词}）`)
    : ''
  // 同一件事的前后段（2026-12-05 B）：一件事被切成两场时，想起一条就把相邻那段也带上
  const 兄弟 = Array.isArray(命中.同场) ? 命中.同场 : []
  const 兄弟句 = 兄弟.length
    ? `（${兄弟.map((x) => 同场短句(x) + 取代话(x, 参.库) + 键提示(x, 参.库)).filter(Boolean).join('；')}）`
    : ''
  const 文 = String(m.text || '').replace(/\s+/g, ' ').slice(0, 90)
  const 桥 = 命中.桥文 ? '（' + 命中.桥文 + '）' : ''
  // 2026-12-09：编年史 —— 带旧事实的记忆被想起来时，说清它是旧说法
  // 2026-12-15（阶段二 #09）：不只标旧 —— 把现在那条一起带出来，并说清是记错了还是后来变了
  const 旧 = 取代话(m, 参.库)
  // 2026-12-15（阶段二 #10）：同一件事在能看到的库里还有别的现行说法（例外 / 双当前值）—— 接在后面说清
  const 键 = 键提示(m, 参.库)
  const 记 = 渐忘(m, 参)
  // 2026-12-19：手动查看同卡其他会话的会话层时，标明是另一间会话的（自动路径永远不会带这个标记）
  const 同卡 = (m && m.同卡来源) ? '（来自同卡另一间会话：' + String((m.同卡来源 && m.同卡来源.会话) || '').slice(0, 12) + '…）' : ''
  // 2026-12-19：换卡时继承来的副本带来源（正常参与自动路径，但让人知道这是继承来的）
  const 承 = (m && m.继承自) ? '（继承自' + String(m.继承自.卡名 || m.继承自.卡 || '旧卡') + '当时的记忆）' : ''
  return '想起一件事：' + 记.文 + 记.糊 + 底 + 桥 + 同卡 + 承 + (参.附注?.(m) || '') + 兄弟句 + 旧 + 键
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
  const { 条目 } = 读记忆(会话)
  // 2026-12-12（并发修复）：算向量要 await（每条都要算），等的期间这条可能被改过正文、或整条被删了。
  //   以前是「拿读之前的旧快照整份写回」—— 那会把这期间别人写进去的东西盖掉。
  //   现在只攒「要写什么」，算完重读一遍、按 id 定位、正文对得上才写。
  const 待补 = []
  for (const m of 条目) {
    if (待补.length >= 限) break
    if (!该补向量(m)) continue
    const v = await 向量(m.text)
    if (v) 待补.push({ id: String(m.id), 正文: String(m.text || ''), vec: v.map((x) => Math.round(x * 1000) / 1000) })
  }
  if (!待补.length) return 0
  const 新 = 读记忆(会话)
  if (!新.原始) return 0
  let 补了 = 0
  for (const 项 of 待补) {
    const m = (新.条目 || []).find((x) => String(x.id) === 项.id)
    if (!m) continue                                   // 这期间被删 / 被合了
    if (String(m.text || '') !== 项.正文) continue      // 这期间正文被改过 → 旧向量不算数
    m.vec = 项.vec
    m.vec法 = 向量法
    补了++
  }
  if (补了) 存库(会话, 新.原始)
  return 补了
}

// 字面 + 向量，RRF 融合。问向量为 null 时就是纯字面。
// 2026-12-12（分层配额）：一条记忆在哪一层 —— 全局 / 区域 / 会话。
//   层信息只挂在库对象上（`层标` 是 symbol、enumerable:false），形如 { 区: Set(id), 长: Set(id) }，
//   所以只能从 读记忆().原始[层标] 取。认不出来的一律当会话层 ——
//   宁可少占配额，也不要把来路不明的条目塞进全局位。
export function 层表(会话, 读选项 = null) {
  const 表 = new Map()
  try {
    const { 条目, 原始 } = 读记忆(会话, 读选项)
    let 标 = null
    try { 标 = 原始 ? 原始[层标] : null } catch { 标 = null }
    for (const m of 条目) {
      if (!m || !m.id) continue
      const id = String(m.id)
      表.set(id, 标 && 标.长 && 标.长.has(id) ? '全局' : (标 && 标.区 && 标.区.has(id) ? '区域' : '会话'))
    }
  } catch { /* ignore */ }
  return 表
}

/**
 * 分层配额（2026-12-12，主人定的规则，12-12 深夜改过一版）：
 *   · **保底**：每层先各占 1 条（按 层序：全局 → 区域 → 会话），总数不超过 上限；
 *   · **剩余位子按分数抢**：保底之后空出来的位子，给全场分数最高的那条（不管哪层）——
 *     这样「答案全在全局」时不会被「全局只准 1 条」自己压掉，
 *     而「全局想霸榜」时它保底只有 1 条，多的位子要跟会话按分数抢；
 *   · **不硬凑**：一条过门槛的都没有就返回空，这一轮什么都不想起。
 * 列 = 候选数组（已按分排好序），每条要有 `层`（'全局' | '区域' | '会话'）。
 */
export function 按层配(列 = [], 上限 = 3, 层序 = ['全局', '区域', '会话']) {
  const 池 = new Map(层序.map((L) => [L, []]))
  for (const x of 列 || []) {
    const L = x && 池.has(x.层) ? x.层 : '会话'
    池.get(L).push(x)
  }
  const 出 = []
  let 余 = Math.max(0, Math.floor(Number(上限) || 0))
  // ① 保底：每层 1 条（层序即优先级——名额不够时先顾全局、再区域、最后会话）
  for (const L of 层序) {
    if (余 <= 0) break
    const 拿 = 池.get(L).shift()
    if (拿) { 出.push(拿); 余-- }
  }
  // ② 剩余位子：所有层剩下的候选一起按分从高到低，谁高谁上（不分层）
  if (余 > 0) {
    const 剩 = []
    for (const L of 层序) 剩.push(...池.get(L))
    剩.sort((a, b) => (Number(b && b.分) || 0) - (Number(a && a.分) || 0))
    出.push(...剩.slice(0, 余))
  }
  出.sort((a, b) => (Number(b && b.分) || 0) - (Number(a && a.分) || 0))
  return 出
}

export function 检索融合(会话, 选项 = {}, 问向量 = null) {
  const 读选项 = 选项 && 选项.读选项 ? 选项.读选项 : null
  const 字面 = 检索(会话, 选项)
  if (!问向量 || !Array.isArray(问向量)) return 字面
  const 条目们 = Array.isArray(选项 && 选项.条目) ? 选项.条目 : 读记忆(会话, 读选项).条目
  if (!条目们.length) return 字面
  const 门槛 = Number.isFinite(Number(选项.语义门槛)) ? Number(选项.语义门槛) : 0.55
  const 上限 = Math.max(1, Math.min(20, Number(选项.语义上限) || 10))
  const 语义 = 条目们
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
