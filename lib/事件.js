// 事件.js —— 事件分割（2026-12-01，第 2 版：按语义切，不按时间/轮次）
//
// 为什么有它：判定每轮跑一次、够格的轮次就写一条记忆，所以一场戏会碎成好几条。
// 记忆该记「一件事」，不是「一轮」。
//
// 第 1 版用「隔 10 分钟」「攒够 4 轮」当边界 —— 那是猜「话题变了」的粗暴代理：
// 一场正常的谈话本来就超过十分钟、超过四轮，会被硬切开（2026-12-01 小明的意见）。
// 第 2 版只认语义信号：
//   · 情绪翻面：这一场偏好的，这轮突然难受（或反过来）
//   · 主情绪换了：主导情绪从喜到怒这种（极性变了才算）
//   · 重要度跃升：这轮明显比这一场平均重
//   · 话题变了：这轮和这一场的主句几乎没有共同词
//   · 情绪平息：这一场的峰值回落一半以上、这轮明显低了 → 事说完了，落盘
// 只留两条「防悬着」的兜底（不是切分信号）：空闲 30 分钟、攒到 12 条。
//
// 落盘一条：正文用这一场里分量最重的那句判定语（不改写），重要度取最高，
// 情绪标签取并集，ref 用第一轮的坐标，其余轮全进 covers。

const 空闲分 = 30        // 兜底：这场多久没人说话就落盘
const 最多条 = 12        // 兜底：一场最多攒几条
const 跃升线 = 0.25      // 比本场平均重要度高多少算「跃升」
const 跃升底 = 0.6       // 跃升后的重要度至少这么高
const 翻面线 = 0.25      // 这场平均合意至少这么深，才谈得上翻面
const 开关线 = 0.45      // 这一轮合意至少这么深，才谈得上翻面
const 话题线 = 0.12      // 与这一场主句的二元组相似度低于它 = 换话题
const 平息线 = 0.4       // 这一轮强度跌到峰值的这个比例以下 = 平息

// 情绪极性：正 / 负 / 中性（只用来判断「翻面」和「主情绪换了」）
const 正性 = new Set(['喜悦', '乐观', '放松', '温和', '依赖'])
const 负性 = new Set(['悲伤', '恐惧', '焦虑', '轻蔑', '厌恶', '怨恨', '敌意'])
export const 极性 = (词) => (正性.has(String(词)) ? 1 : 负性.has(String(词)) ? -1 : 0)

// 字二元组相似度（够粗糙，但用来判「换没换话题」够用）
function 二元组们(t) {
  const s = String(t || '').replace(/[\s，。、！？,.!?；;：:""''（）()【】\[\]]/g, '')
  const 出 = new Set()
  for (let i = 0; i + 1 < s.length; i += 1) 出.add(s.slice(i, i + 2))
  return 出
}
export function 像不像(a, b) {
  const A = 二元组们(a)
  const B = 二元组们(b)
  if (!A.size || !B.size) return 0
  let 交 = 0
  for (const x of A) if (B.has(x)) 交 += 1
  return 交 / (A.size + B.size - 交)
}

/**
 * 2026-12-12（B）：这一场要不要接上一场（打 `续`）。
 *
 * 原来是「像不像 ≥ 0.12」一道门槛 —— 可正常两句话的二元组重合只有 0.01~0.1，
 * 实测家库 12 对相邻落盘全在 0.098 以下，等于这道门永远关着（307 条里 续 = 0）。
 * 现在两条件：**上一场结束到这一场开始 ≤10 分钟**，且 **像不像 ≥0.02**。
 * 隔得久的不接 —— 隔半小时以上往往已经是另一件事，硬连起来会让「想起一条」把不相干的带出来。
 */
export function 该续(上场末, 本场起, 上场句, 本文, { 分 = 10, 像 = 0.02 } = {}) {
  if (!上场末 || !本场起 || !上场句 || !本文) return false
  const 隔 = Math.max(0, (Number(本场起) - Number(上场末)) / 60000)
  if (!(隔 <= Number(分))) return false
  return 像不像(上场句, 本文) >= Number(像)
}

export function 空缓冲(now = Date.now()) {
  // 2026-12-05（B）：给每一场一个「场 id」。一场被切成几条落盘时，它们带同一个场 id，
  //   以后想起其中一条，能把同场的兄弟条一起带上 —— 想起一段事的头，不该接不上尾。
  return { 起: now, 末: now, 轮: 0, 条们: [], 合意和: 0, 峰值: 0, 主句: '', 主情绪: '', 场: 'ev' + Number(now).toString(36) + Math.random().toString(36).slice(2, 6) }
}

/**
 * 这一轮该不该切（切 = 先把旧的落盘，再拿这轮开新的一场）。
 * 参数：分量（|desirability|）、置信、情绪（14 通道之一）、理由（正文）、now
 */
export function 该切(缓, { 分量 = 0, 置信 = 0, 情绪 = '', 理由 = '', now = Date.now(), desirability = null, 空闲 = 空闲分 } = {}) {
  if (!缓 || !Array.isArray(缓.条们) || !缓.条们.length) return ''
  const 这 = Number(desirability ?? 分量) || 0
  const 强 = Math.abs(这)
  const 极 = 极性(情绪)
  const 前均 = Number(缓.合意和 || 0) / Math.max(1, Number(缓.轮) || 1)

  // 1) 情绪翻面：这场平均是正的、这轮明显是负的（或反过来）
  if (Math.abs(前均) >= 翻面线 && Math.abs(这) >= 开关线 && 前均 * 这 < 0) return '情绪翻面'

  // 2) 主情绪换了：极性从正到负（或反过来），而且这轮不浅
  const 前极 = 极性(缓.主情绪)
  if (前极 && 极 && 前极 !== 极 && 强 >= 开关线) return '主情绪换了'

  // 3) 重要度跃升：这轮明显比这一场平均重
  const 本重 = 强 * (Number(置信) || 0) / 100
  const 均重 = Number(缓.条们.reduce((a, x) => a + (Number(x.重要) || 0), 0)) / Math.max(1, Number(缓.轮) || 1)
  if (本重 >= 跃升底 && 本重 >= 均重 + 跃升线) return '重要度跃升'

  // 4) 话题变了：和这一场的主句几乎不共词
  if (缓.主句 && String(理由 || '').length >= 12 && 像不像(缓.主句, 理由) < 话题线) return '话题变了'

  // 5) 情绪平息：峰值高过、这轮跌到峰值的四成以下 → 事说完了
  if (Number(缓.峰值) >= 0.6 && 强 <= Number(缓.峰值) * 平息线) return '情绪平息'

  // 兜底（不是切分信号，只防悬着）
  if (Number(now) - Number(缓.末 || 0) >= 空闲 * 60000) return '空闲 ' + 空闲 + ' 分钟'
  if (Number(缓.轮) >= 最多条) return '攒到 ' + 最多条 + ' 条'
  return ''
}

/** 把缓冲压成一条要落盘的东西（不改写正文）。 */
export function 落盘(缓) {
  if (!缓 || !Array.isArray(缓.条们) || !缓.条们.length) return null
  const 条们 = 缓.条们.slice()
  // 正文：分量最重的那句（并列取更晚的，后来那句更像结论）
  let 主 = 条们[0]
  for (const x of 条们) {
    if (Number(x.分量 || 0) > Number(主.分量 || 0) + 1e-9) 主 = x
    else if (Math.abs(Number(x.分量 || 0) - Number(主.分量 || 0)) < 1e-9 && Number(x.now || 0) >= Number(主.now || 0)) 主 = x
  }
  const 标签 = []
  for (const x of 条们) if (x.情绪 && !标签.includes(x.情绪)) 标签.push(x.情绪)
  const 重要 = Math.max(...条们.map((x) => Number(x.重要 || 0)))
  const 坐标们 = 条们.map((x) => x.ref).filter((r) => r && r.session && Number(r.seq))
  // 2026-12-13（外部复核）：**ref 和 原话 必须是同一轮** ——
  //   以前 ref 取第一轮、原话却是在落一条那一刻拿「这一轮」的（切话题时已经不是同一轮了），
  //   于是旧记忆存着新一轮的话，回读时就张冠李戴。现在两样都跟着「主」那句走。
  const 主ref = (主 && 主.ref && 主.ref.session && Number(主.ref.seq)) ? 主.ref : (坐标们[0] || null)
  return {
    text: String(主.理由 || '').slice(0, 300),
    importance: Math.max(0, Math.min(1, 重要 || 0.4)),
    tags: 标签.slice(0, 6),
    ref: 主ref,
    // 跟 ref 同一轮的那句原话（调用方记得再脱敏）
    原话: String((主 && 主.原话) || '').slice(0, 200),
    covers: 坐标们,
    场: 缓.场 || '',   // 同一场事的几条共用一个场 id（2026-12-05 B）
    // 2026-12-19（第十项①）：把主句那一轮的判定置信带到记忆上 ——
    //   回顾放宽要靠它认「当时拿不准的判断」（老条没这个字段）。
    置信: Number(主 && 主.置信) || 0,
    轮数: 条们.length,
    起: Number(缓.起) || 0,
    末: Number(缓.末) || 0,
  }
}

/**
 * 只看「闲太久了该收尾」，不往缓冲里加东西（2026-12-05）。
 *
 * 为什么要有：`记事件` 只在「够置信、够分量」的轮次才被调用（那是写记忆的门槛），
 * 于是低置信度的轮次根本没机会切缓冲 —— 实测 11:20 攒下的一条事件，到 15:27 还没落盘。
 * 这个函数给调用方在**每一轮**都能兜一下：超过「空闲分」分钟没动静就收尾。
 * @returns 落盘的那条（没到点或没有缓冲则 null）
 */
export function 收尾如果超时(s, { now = Date.now(), 空闲 = 空闲分 } = {}) {
  const 缓 = s && s.事件缓冲
  if (!缓 || !Array.isArray(缓.条们) || !缓.条们.length) return null
  if (Number(now) - Number(缓.末 || 0) < Number(空闲) * 60000) return null
  const 出 = 落盘(缓)
  s.事件缓冲 = 空缓冲(now)
  return 出
}

/**
 * 记一轮。返回 { 落盘: <要写的那条>|null, 切: <为什么切> }。
 * 调用方负责把可能落盘的那条写进记忆；缓冲本身在 s.事件缓冲 里，随会话状态落盘。
 */
export function 记事件(s, { 理由 = '', 分量 = 0, 置信 = 0, 情绪 = '', ref = null, 重要 = 0, now = Date.now(), desirability = null, 空闲 = 空闲分, 原话 = '' } = {}) {
  if (!理由) return { 落盘: null, 切: '' }
  if (!s || typeof s !== 'object') return { 落盘: null, 切: '' }
  const 缓 = (s.事件缓冲 && Array.isArray(s.事件缓冲.条们)) ? s.事件缓冲 : 空缓冲(now)
  const 切 = 该切(缓, { 分量, 置信, 情绪, 理由, now, desirability, 空闲 })
  let 出 = null
  let 这次 = 缓
  if (切) {
    出 = 落盘(缓)
    这次 = 空缓冲(now)
  }
  const 重 = Number(重要) || Math.min(1, Math.abs(Number(分量) || 0) * (Number(置信) || 0) / 100)
  // 2026-12-13（外部复核）：**合意和要带正负号** —— 以前累加的是绝对值，
  //   于是「连着两轮都是负面」会被算成前均 > 0、这一轮 < 0 → 误判成「情绪翻面」。
  const 号 = (desirability === null || desirability === undefined) ? (Number(分量) || 0) : (Number(desirability) || 0)
  这次.条们.push({
    理由: String(理由).slice(0, 300),
    分量: Number(分量) || 0,
    重要: 重,
    置信: Number(置信) || 0,
    情绪: String(情绪 || ''),
    ref: ref || null,
    原话: String(原话 || '').slice(0, 200),
    now: Number(now) || Date.now(),
  })
  这次.轮 = 这次.条们.length
  这次.末 = Number(now) || Date.now()
  这次.合意和 = Number(这次.合意和 || 0) + 号
  这次.峰值 = Math.max(Number(这次.峰值) || 0, Math.abs(Number(分量) || 0))
  // 主句取最长那句（够代表这场在说什么）；主情绪取最近一个非空的
  if (!这次.主句 || String(理由).length > String(这次.主句).length) 这次.主句 = String(理由).slice(0, 120)
  if (情绪) 这次.主情绪 = String(情绪)
  s.事件缓冲 = 这次
  if (!出 && 这次.轮 >= 最多条) {
    出 = 落盘(这次)
    s.事件缓冲 = 空缓冲(now)
    return { 落盘: 出, 切: '攒到 ' + 最多条 + ' 条' }
  }
  return { 落盘: 出, 切 }
}
