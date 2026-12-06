// 睡眠对心情的影响（2026-12-06）
//
// 依据（都查过，见 README / CHANGELOG）：
//   · Palmer 等（2023, Psychological Bulletin）五十年实验元分析：各种形式的睡眠缺失都会降低**积极情绪**
//     （SMD −0.27 到 −1.14）、抬高焦虑；积极情绪掉得比消极情绪涨得更明显。
//   · Yoo 等（2007）：一晚不睡，杏仁核对负面刺激反应增强、前额叶调控变弱。
//   · Walker & van der Helm（2009）：REM 一边巩固内容、一边给情绪放电（我们的「情绪脱钩」出处）。
//   · 睡眠「延长」的干预实验并不一致（青少年延长 90 分钟、中老年多躺 2 小时，情绪组间差异都不显著）——
//     所以这里**不按「睡够就开心」做**：睡好只给一点点正向恢复，主要是让夜里脱钩更干净、次日负性尾巴短一点。
//   · 规律性比时长更能预测心理结局（UK Biobank 79,666 人，Psychological Medicine 2025：规律睡眠者
//     抑郁风险低 38%、焦虑低 33%）——所以质量分里给规律性留了 35% 的权重。
//
// 一句话：睡好主要是「止损」和「把坏情绪清干净」，不是「凭空变开心」。

export const 睡眠默认 = { 影响心情: true, 恢复上限: 0.06, 债加重: 1.2, 债消退: 0.5 }

/** 这一觉睡了多久 → 0~1（7~9.5 小时满分；4 小时以下很低；睡太久略降）。 */
export function 时长分(小时) {
  const h = Math.max(0, Number(小时) || 0)
  if (h >= 7 && h <= 9.5) return 1
  if (h > 9.5) return Math.max(0.6, 1 - (h - 9.5) * 0.1)
  if (h >= 6) return 0.35 + (h - 6) * 0.65
  if (h >= 4) return 0.2 + (h - 4) * 0.075
  return Math.max(0.05, (h / 4) * 0.2)
}

/**
 * 睡得规不规律 → 0~1。入睡时刻按当地小时（0~24）算，跨零点折回。
 * 标准差 0.4 小时以内满分，2.5 小时以上 0.1；样本少于 3 天给中性 0.5（不猜）。
 */
export function 规律分(睡点们 = []) {
  const xs = (Array.isArray(睡点们) ? 睡点们 : []).map((x) => Number(x)).filter((x) => Number.isFinite(x)).slice(-7)
  if (xs.length < 3) return 0.5
  // 跨零点折回：把 0~24 的点按「离均值最近的 24 小时圈」展开
  const 一圈 = (v, 中心) => {
    let x = v
    while (x - 中心 > 12) x -= 24
    while (中心 - x > 12) x += 24
    return x
  }
  const 粗均 = xs.reduce((a, b) => a + b, 0) / xs.length
  const ys = xs.map((v) => 一圈(v, 粗均))
  const 均 = ys.reduce((a, b) => a + b, 0) / ys.length
  const 方差 = ys.reduce((a, b) => a + (b - 均) ** 2, 0) / ys.length
  const 标准差 = Math.sqrt(方差)
  return Math.max(0.1, Math.min(1, 1 - (标准差 - 0.4) / 2.1))
}

/**
 * 这一觉的质量：0.65 × 时长 + 0.35 × 规律。
 * @returns {{够:number, 规律:number, 质量:number}}
 */
export function 睡眠质量({ 小时 = 0, 睡点们 = [] } = {}) {
  const 够 = 时长分(小时)
  const 规律 = 规律分(睡点们)
  return { 够: Math.round(够 * 100) / 100, 规律: Math.round(规律 * 100) / 100, 质量: Math.round((0.65 * 够 + 0.35 * 规律) * 100) / 100 }
}

/**
 * 睡眠债：质量低就欠一点，睡好了慢慢还。
 * 债越高，负性情绪散得越慢（对应「没睡够第二天更容易被点着」）。
 */
export function 更新债(旧债, 质量, { 加重 = 1.2, 消退 = 0.5 } = {}) {
  const q = Number(质量) || 0
  const 债 = Math.max(0, Math.min(3, Number(旧债) || 0))
  if (q < 0.55) return Math.min(3, 债 + (0.55 - q) * Math.max(0, Number(加重) || 1.2))
  return Math.max(0, 债 - Math.max(0, Number(消退) || 0.5) * (q - 0.55) / 0.45)
}
