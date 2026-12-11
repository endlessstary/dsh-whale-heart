// lib/睡意.js —— 睡眠压力 P 与睡眠惯性 I（2026-12-10）
//
// 为什么要单独一层：现在插件里只有一个「精力」。但人身上至少有三样东西：
//   · 精力：还能撑多久（慢，睡一觉回一大截）；
//   · 睡眠压力 P：醒了多久、欠了多少觉（只靠睡觉降）；
//   · 睡眠惯性 I：刚醒那口气，十几到五十分钟退干净。
// 三样混成一个数，就会出现「精力 90 所以精神很好」这种假话 —— 熬了两天、躺了一下午的人，
// 精力确实高，脑子却沉。
//
// 依据（都查过）：
//   · Tassi & Muzet（2000, Sleep Med Rev）睡眠惯性综述：唤醒后的过渡态，常模 15–30 分钟、最长可到 2 小时；
//     从慢波睡眠（SWS）被叫醒最重，REM 居中、浅睡最轻；睡不够会加重（因为补觉时 SWS 变多）。
//   · Hilditch & McHill（2019, Nature and Science of Sleep）：惯性在昼夜低谷里会被放大。
//   · Borbély 双过程模型：睡眠压力（Process S）随清醒时长单调上升，醒着越久越高。
//   · Carskadon & Dement（1979, Percept Mot Skills 48:495）：通宵之后，入睡潜伏期在凌晨掉到约 1 分钟
//     —— 这就是「脑子还算清醒，但一躺就着」：压力在高位，只是被情境撑着。
//   · 短暂小睡（10–30 分钟）能降睡意但带不来长久收益（Leong 等 2023 比较 10/30/60 分钟）。
//
// 我们不知道她睡到哪个阶段，所以只用代理量：醒着多久、欠了多少觉、醒的时刻、有没有被叫醒。
// 这三个函数全是纯的，不碰磁盘、不读时钟，方便单测。

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n))
const 圆 = (n, 位 = 3) => Math.round(n * 10 ** 位) / 10 ** 位

export const 睡意默认 = {
  压力时间常数: 8,        // 醒着时睡眠压力涨到 63% 需要的小时数
  睡债权重: 0.45,         // 欠觉在压力里占多少
  惯性基础: 0.45,
  惯性低谷加: 0.2,        // 醒在昼夜低谷
  惯性压力加: 0.15,       // 睡不够就醒，更沉
  惯性叫醒加: 0.15,
  惯性短睡加: 0.15,       // 睡不到两小时就被叫起来（补觉时深睡反跳）
  惯性动机减: 0.25,       // 有急事顶着，一激灵就醒
  惯性时长底: 15,         // 分钟
  惯性时长系数: 40,       // I=1 时再拖 40 分钟 → 15~55
  静默短门槛: 25,         // 压力高时，静默这么多分钟就算睡过去了
  静默常门槛: 60,         // 平常的门槛
  压力高门槛: 0.7,
}

/**
 * 睡眠压力 P（0~1）：醒着越久越高；欠的觉另外加一份。
 * 不落盘 —— 它是 (醒着多久, 睡债) 的函数，睡醒那一刻自然会掉下去。
 */
export function 睡眠压力({ 醒着小时 = 0, 睡债 = 0 } = {}, 参 = {}) {
  const τ = Math.max(1, Number(参.压力时间常数) || 睡意默认.压力时间常数)
  const h = Math.max(0, Number(醒着小时) || 0)
  const 债 = clamp(Number(睡债) || 0, 0, 3)
  const S = 1 - Math.exp(-h / τ)
  const 权 = Number.isFinite(Number(参.睡债权重)) ? Number(参.睡债权重) : 睡意默认.睡债权重
  const 债项 = 权 * Math.min(1, 债 / 2)
  return 圆(clamp(0.75 * S + 债项, 0, 1))
}

/** 睡了一觉以后压力退了多少（留一点底，睡醒也不会是 0）。 */
export function 睡后压力(旧压力, 睡小时, 参 = {}) {
  const p = clamp(Number(旧压力) || 0, 0, 1)
  const h = Math.max(0, Number(睡小时) || 0)
  const 寿 = Math.max(0.5, Number(参.睡后回落半衰) || 2.5)
  return 圆(Math.max(0.05, p * Math.exp(-h / 寿)))
}

/** 醒来那一刻的惯性初值（0~1）。 */
export function 惯性初值({ 压力 = 0, 节律 = 0.6, 被叫醒 = false, 短睡 = false, 有急事 = false } = {}, 参 = {}) {
  const c = { ...睡意默认, ...(参 || {}) }
  let I = Number(c.惯性基础)
  if (Number(节律) < 0.35) I += Number(c.惯性低谷加)
  I += Number(c.惯性压力加) * clamp(Number(压力) || 0, 0, 1)
  if (被叫醒) I += Number(c.惯性叫醒加)
  if (短睡) I += Number(c.惯性短睡加)
  if (有急事) I -= Number(c.惯性动机减)
  return 圆(clamp(I, 0.1, 0.9))
}

/** 这口气要拖多久（分钟）。 */
export function 惯性时长(I0, 参 = {}) {
  const c = { ...睡意默认, ...(参 || {}) }
  return Math.round(Number(c.惯性时长底) + Number(c.惯性时长系数) * clamp(Number(I0) || 0, 0, 1))
}

/** 此刻还剩多少惯性（0~1）。过了时长就归零。 */
export function 此刻惯性(惯性, now = Date.now(), 参 = {}) {
  if (!惯性 || !惯性.起) return 0
  const 时 = Math.max(1, Number(惯性.时长) || 惯性时长(惯性.I0, 参))
  const 过 = Math.max(0, (Number(now) - Number(惯性.起)) / 60000)
  if (过 >= 时) return 0
  return 圆(clamp(Number(惯性.I0) || 0, 0, 1) * Math.max(0, 1 - 过 / 时))
}

/**
 * 此刻清不清醒（0~1）：节律（几点）× 睡眠压力 × 惯性。
 * 节律还没接上时传 0.6 顶上，不影响 P 和 I 单独跑。
 */
export function 清醒度({ 节律 = 0.6, 压力 = 0, 惯性 = 0 } = {}) {
  const r = clamp(Number(节律) || 0, 0, 1)
  const P = clamp(Number(压力) || 0, 0, 1)
  const I = clamp(Number(惯性) || 0, 0, 1)
  return 圆(clamp(r * (1 - 0.6 * P) * (1 - 0.8 * I), 0.02, 1))
}

/**
 * 注入里补的那半句：只在真有话说时给，平常一个字不加。
 * 只描述状态，不训话。
 */
export function 睡意句({ 压力 = 0, 惯性 = 0 } = {}) {
  const P = Number(压力) || 0
  const I = Number(惯性) || 0
  const 半 = []
  if (I >= 0.25) 半.push('刚醒，脑子还沉')
  else if (I >= 0.12) 半.push('才醒没多久')
  if (P >= 0.85) 半.push('困得厉害，一静下来就想睡')
  else if (P >= 0.7) 半.push('很困')
  if (!半.length) return ''
  return '（' + 半.join('；') + '）'
}

/** 静默多久算睡过去了（分钟）：压力高时门槛低 —— 一静下来就能着。 */
export function 静默门槛(压力, 参 = {}) {
  const c = { ...睡意默认, ...(参 || {}) }
  return Number(压力) >= Number(c.压力高门槛) ? Number(c.静默短门槛) : Number(c.静默常门槛)
}
