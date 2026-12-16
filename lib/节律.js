// lib/节律.js —— 她的昼夜节律（2026-12-10，P2）
//
// 和 model.js 里 `节律偏移` 那条不是一回事，别混：
//   · `节律偏移` 管的是**正性情绪的日周期**——文献里它固定在下午中段最高（Watson 2000，acrophase 约 15:40），
//     跟几点起床关系不大，所以那条保持不动。
//   · 这里管的是**警觉度**（arousal）：它的高峰跟着**起床时间**走，不是固定钟点。
//     两个钟点的人（早班 / 夜班）在同一个钟点，警觉度差得远——这才是「她自己的钟」。
//
// 锚点（以习惯醒点 W、睡点 B 为参照）：
//   · W + 4 小时：峰（核心体温峰、警觉最好，Wright 等 2002 的 forced-desynchrony 实验）；
//   · W + 7 小时：午后凹陷（post-lunch dip），宽约 2 小时，压一点；
//   · B − 2.5 小时：睡前「第二阵精神」（wake maintenance zone / forbidden zone，Lavie 1986）；
//   · B → W：睡窗里压到很低 —— 身体在这个时段本来就该睡。
//
// 纯函数，不碰磁盘、不读时钟。时区由调用方传 IANA 名（留空跟系统）。

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n))
const 圆 = (n, 位 = 3) => Math.round(n * 10 ** 位) / 10 ** 位

export const 相位默认 = { 睡点: 23, 醒点: 7, 置信: 0 }

export const 节律默认 = {
  睡窗压低: 0.55,      // 睡窗里警觉度压下去多少
  活动减轻: 0.4,       // 半小时内还在说话（硬撑着）= 睡窗惩罚只留四成
  午后凹陷: 0.12,
  第二阵: 0.14,        // 睡前那阵精神（要够高才顶得住余弦的下坡，不然只是让下坡慢一点）
  第二阵宽: 0.85,
  峰后移: 4,           // 峰在醒点之后几小时
  凹陷后移: 7,
  第二阵前移: 2.5,
}

/** 现在几点了（当地钟点，0~24，带小数）。时区留空就跟系统。 */
export function 钟点(时间 = Date.now(), 时区 = '') {
  try {
    if (时区) {
      const f = new Intl.DateTimeFormat('en-US', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: String(时区) })
      const 片 = Object.fromEntries(f.formatToParts(new Date(时间)).map((x) => [x.type, x.value]))
      return (Number(片.hour) % 24) + (Number(片.minute) || 0) / 60
    }
  } catch { /* 时区写错了就跟系统 */ }
  const d = new Date(时间)
  return d.getHours() + d.getMinutes() / 60
}

/** 圆的平均（跨零点也成立）：一堆「几点」→ 它们中间那个点。样本为空给默认值。 */
export function 圆均(们 = [], 默认 = 0) {
  const xs = (Array.isArray(们) ? 们 : []).map((x) => Number(x)).filter((x) => Number.isFinite(x)).slice(-7)
  if (!xs.length) return { 值: Number(默认) || 0, 数: 0 }
  let sx = 0
  let sy = 0
  for (const x of xs) {
    const a = (x / 24) * 2 * Math.PI
    sx += Math.cos(a)
    sy += Math.sin(a)
  }
  if (Math.abs(sx) < 1e-9 && Math.abs(sy) < 1e-9) return { 值: Number(默认) || 0, 数: xs.length } // 完全对冲：没法取中
  let h = (Math.atan2(sy, sx) / (2 * Math.PI)) * 24
  if (h < 0) h += 24
  return { 值: 圆(h, 2), 数: xs.length }
}

/**
 * 从她自己的睡觉记录里估相位。
 * 睡点 / 醒点都用圆的平均（跨零点折回）；样本少于 3 天不硬猜，退回默认并标低置信。
 */
export function 估相位({ 睡点们 = [], 醒点们 = [] } = {}) {
  const 睡 = 圆均(睡点们, 相位默认.睡点)
  const 醒 = 圆均(醒点们, 相位默认.醒点)
  const 数 = Math.min(睡.数, 醒.数)
  const 置信 = 圆(clamp(数 / 7, 0, 1), 2)
  if (数 < 3) return { 睡点: 相位默认.睡点, 醒点: 相位默认.醒点, 置信 }
  // 醒点必须落在睡点之后：两个点挨得太近（比如都记成 23 点）说明数据坏了，退回默认
  const 窗长 = ((醒.值 - 睡.值 + 24) % 24)
  if (窗长 < 3 || 窗长 > 16) return { 睡点: 相位默认.睡点, 醒点: 相位默认.醒点, 置信: 圆(置信 * 0.5, 2) }
  return { 睡点: 睡.值, 醒点: 醒.值, 置信 }
}

/** 两个钟点之间最短的那段距离（−12~12 小时），跨零点也对。 */
export function 弧距(a, b) {
  let d = (Number(a) - Number(b) + 12) % 24
  if (d < 0) d += 24
  return d - 12
}

/** 这个钟点在不在「睡窗」里（从睡点到醒点这一弧）；在的话给 0~1 的权重，两头各留半小时坡度。 */
export function 睡窗权重(时, 睡点 = 相位默认.睡点, 醒点 = 相位默认.醒点) {
  const h = ((Number(时) % 24) + 24) % 24
  const B = ((Number(睡点) % 24) + 24) % 24
  const W = ((Number(醒点) % 24) + 24) % 24
  const 窗长 = (W - B + 24) % 24 || 8
  const 距 = (h - B + 24) % 24
  if (距 > 窗长) return 0
  const 边 = Math.min(距, 窗长 - 距) / 0.5   // 0.5 小时的坡度
  return 圆(clamp(边, 0, 1))
}

/**
 * 此刻的警觉度（0~1）。
 * @param {number} 时 当地钟点（0~24，带小数）——用 钟点() 算
 * @param {{睡点:number, 醒点:number}} 相位 ——用 估相位() 算
 * @param {{在活动?:boolean}} 参 —— 半小时内还在说话：睡窗惩罚打折（硬撑着）
 */
export function 觉醒度(时, 相位 = {}, 参 = {}) {
  const h = ((Number(时) % 24) + 24) % 24
  const W = Number.isFinite(Number(相位.醒点)) ? Number(相位.醒点) : 相位默认.醒点
  const B = Number.isFinite(Number(相位.睡点)) ? Number(相位.睡点) : 相位默认.睡点
  const c = { ...节律默认, ...(参 || {}) }
  let v = 0.5 + 0.35 * Math.cos((2 * Math.PI * 弧距(h, W + Number(c.峰后移))) / 24)
  v -= Number(c.午后凹陷) * Math.exp(-0.5 * (弧距(h, W + Number(c.凹陷后移)) / 1.2) ** 2)
  v += Number(c.第二阵) * Math.exp(-0.5 * (弧距(h, B - Number(c.第二阵前移)) / (Number(c.第二阵宽) || 0.85)) ** 2)
  const 窗 = 睡窗权重(h, B, W)
  if (窗 > 0) v -= Number(c.睡窗压低) * 窗 * (参 && 参.在活动 ? Number(c.活动减轻) : 1)
  return 圆(clamp(v, 0.05, 1))
}

/** 给面板 / 设置页看的一句话。 */
export function 相位句(相位 = 相位默认) {
  const B = Number(相位.睡点)
  const W = Number(相位.醒点)
  // 2026-12-15：分钟四舍五入到 60 要进位（23:59.6 → 00:00，不是 23:00）
  const 钟 = (x) => {
    const 总分 = ((Math.round((((Number(x) || 0) % 24) + 24) % 24 * 60)) % 1440 + 1440) % 1440
    return String(Math.floor(总分 / 60)).padStart(2, '0') + ':' + String(总分 % 60).padStart(2, '0')
  }
  const 猜 = Number(相位.置信) < 0.4 ? '（还在猜）' : ''
  return '平时 ' + 钟(B) + ' 睡、' + 钟(W) + ' 起' + 猜
}
