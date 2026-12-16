// axes.js —— 精力（2026-11-03 整理）
// 派生自 xsy822/dsh-emotion-memory（原作者 xiaoshiyan，MIT；见 LICENSE-dsh-emotion-memory），已修改。
//
// 这里原先还放着 valence/arousal 那一套（0–100 的旧心情模型），
// 后来心情换成 model.js 的 PAD 三轴（−1…1），那批函数就没人用了，整理时删掉，
// 只留下真正被用到的精力。
//
// 规则：醒着按小时掉，跨过凌晨睡一觉回血；每聊一轮另扣（扣的动作在 index.js）。

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n))

/**
 * 一轮对话对精力的影响（2026-12-10，主人提的）。
 *
 * 原来每聊一轮固定扣 2 点 —— 说一句话掉两点，一百点只够五十句，不合常理。
 * 真正的消耗不在「说了几个字」，而在「这一轮是怎么过的」：
 *   · 被接住、说开了 → 其实会回一点（社会缓冲；有人在就不那么累）；
 *   · 被推着、争执、绷着 → 掉得多；
 *   · 高唤醒（吵起来、被戳）额外再掉一点。
 * 中性的一轮几乎不掉（−0.5）。一轮最多 +2，最多 −5。
 */
export function 每轮精力变({ 合意性 = 0, 唤醒 = 0 } = {}) {
  const p = clamp(Number(合意性) || 0, -1, 1)
  const a = clamp(Number(唤醒) || 0, 0, 1)
  let 变 = -0.5
  if (p >= 0.2) 变 = Math.min(2, p * 2)
  else if (p <= -0.2) 变 = Math.max(-4, p * 4)
  if (a >= 0.6) 变 -= 1
  return Math.round(变 * 10) / 10
}

/** 「看东西」的工具：这些是消遣，不是干活（2026-12-10）。 */
const 看类 = new Set([
  'bili_look', 'bili_look_zoom', 'bili_feed', 'bili_find', 'bili_comments', 'bili_recent', 'bili_surf',
  'dshnovel_read', 'dshnovel_search', 'dshnovel_toc',
])

/**
 * 自由时间的一轮，精力怎么变（2026-12-10，主人提的）。
 *
 * 她自己做事也会累，但强度不一样；看到喜欢的东西，人是会松一点的。
 * 只按「这一轮新跑的那个工具」给小额变化，绝不按轮固定扣：
 *   · 看东西：心情好的时候 +1.5，平常 +0.5，看得不开心 −0.5（难受的消遣也是耗）；
 *   · 干活（写文件、跑命令、查东西）：−1，真费神的交给「醒着每小时 −3」；
 *   · 没有工具：0（时间已经算过了）。
 * 正的那一头由调用方每天封顶（默认 +10），免得「刷一晚上视频回满血」。
 */
export function 自由精力变({ 工具 = '', 心情P = 0 } = {}) {
  const 名 = String(工具 || '').trim().replace(/^我在\s*/, '').split('：')[0].trim()
  if (!名) return 0
  if (看类.has(名)) {
    const p = clamp(Number(心情P) || 0, -1, 1)
    if (p >= 0.2) return 1.5
    if (p <= -0.2) return -0.5
    return 0.5
  }
  return -1
}

export function tickEnergy(s, now, { 每小时掉 = 3, 睡眠回复 = 45, 闲置回复 = 4, 小憩回复 = 2, 初值 = 80, 短睡门槛分钟 = 60 } = {}) {
  const 上次 = Number(s.energyAt || now)
  const 小时 = Math.max(0, (now - 上次) / 3600000)
  if (!小时) return s
  const 原值 = Number(s.energy)
  let 值 = clamp(Math.round(Number.isFinite(原值) ? 原值 : 初值), 0, 100)   // 0 是合法值，别被当成「没有值」重置成 80
  let 跨夜 = false
  for (let t = new Date(上次); t < new Date(now); t = new Date(t.getTime() + 3600000)) {
    const h = t.getHours()
    if (h >= 0 && h < 6) { 跨夜 = true; break }
  }
  const 长别 = 小时 >= 3   // 一次静默 3 小时以上：多半是睡过去了或者人不在，「连续清醒」从这会儿重算
  const 分钟 = 小时 * 60
  if (跨夜 && 小时 >= 4) {   // 睡够的门槛 3 → 4 小时（2026-12-01）
    值 = Math.min(100, 值 + 睡眠回复)
    // 2026-12-01：跨夜睡过一觉 —— 记下醒来时间与睡了多久（算「连续清醒」用）
    s.醒于 = now
    s.睡过 = Math.min(12, Math.round(小时 * 10) / 10)
    s.刚睡过 = now          // 给调用方认「这一下是跨夜长睡」（2026-12-10：补睡点 / 睡债 / 惯性用）
  } else if (小时 >= 1) {
    值 = Math.min(100, 值 + 小时 * 闲置回复)   // 一小时以上没动静＝在歇着，回得快些
    // 2026-12-01：歇一小时不再算「刚醒」—— 那只让「连续清醒」永远攒不到 18 小时，
    // 通宵连聊这种最该触发的情况反而不触发。只有长别（≥3 小时）才重算起点。
    if (长别) s.醒于 = now
  } else if (分钟 >= 短睡门槛分钟) {
    // 睡意（2026-12-10）：安静下来就睡着了 —— 压力高时这个门槛会降到 25 分钟。
    // 短睡回一点精力，并且「连续清醒」从这会儿重算（人确实睡过了）。
    值 = Math.min(100, 值 + 小时 * 小憩回复)
    s.醒于 = now
  } else if (小时 >= 0.5) {
    值 = Math.min(100, 值 + 小时 * 小憩回复)  // 半小时到一小时：缓一缓
  } else {
    值 = Math.max(0, 值 - 小时 * 每小时掉)
  }
  s.energy = Math.round(值)
  s.energyAt = now
  return s
}
