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
 * 被打断了几次 → 0~1（2026-12-10）。
 * 参照苹果 Sleep Score 的三项结构：时长 50 + 入睡时刻规律 30 + 中断 20（watchOS 26）。
 * 它那三项我们恰好都有数据：时长、睡点、被叫醒几次。中断这一项现在补进来。
 */
export function 中断分(次) {
  const n = Math.max(0, Math.round(Number(次) || 0))
  if (n <= 0) return 1
  if (n === 1) return 0.7
  if (n === 2) return 0.4
  return 0.15
}

/**
 * 睡眠规律指数 SRI 的味道（2026-12-10，②）。
 *
 * Phillips 等（2017）的 SRI 不算「几点睡」，而是算「相隔 24 小时的两个时刻，是不是处在同一个状态（睡 / 醒）」。
 * 好处是：一次通宵只影响那一天前后的格子，不会像「睡点标准差」那样，一个 9 点的离群把后面七晚全拖低；
 * 而且它天然容得下一天睡好几段的人。
 *
 * 我们手上没有体动数据，但有每一觉的起止（`睡眠记录` 里存着）。做法：把最近 N 天切成 15 分钟的格子，
 * 标出哪些格子是睡着的，再比 24 小时前后的两个格子是否一致。一致率越高越规律。
 *
 * 返回 0~1 的分数；样本不够（少于 3 段、跨度不到 2 天）返回 null，让调用方退回老的「睡点离散度」。
 */
export function 规律分SRI(记录 = [], 现在 = Date.now(), { 窗天 = 14, 格分钟 = 15 } = {}) {
  const 天 = Math.max(3, Math.min(30, Number(窗天) || 14))
  const 格分 = Math.max(5, Math.min(60, Number(格分钟) || 15))
  const 段们 = (Array.isArray(记录) ? 记录 : [])
    .filter((x) => x && Number.isFinite(Number(x.起)) && Number.isFinite(Number(x.止)) && Number(x.止) > Number(x.起))
    .slice(-60)
  if (段们.length < 3) return null
  const 最早 = Math.min(...段们.map((x) => Number(x.起)))
  const 现在ms = Number(现在) || Date.now()
  if ((现在ms - 最早) / 86400000 < 2) return null
  const 起窗 = Math.max(最早, 现在ms - 天 * 86400000)
  const 格 = 格分 * 60000
  const 数 = Math.ceil((现在ms - 起窗) / 格)
  if (数 < 96 * 2) return null
  const 睡 = new Uint8Array(数)
  for (const x of 段们) {
    const a = Math.max(0, Math.floor((Number(x.起) - 起窗) / 格))
    const b = Math.min(数 - 1, Math.floor((Number(x.止) - 起窗) / 格))
    for (let i = a; i <= b; i += 1) 睡[i] = 1
  }
  const 偏 = Math.round(86400000 / 格)
  let 同 = 0
  let 总 = 0
  for (let i = 0; i < 数; i += 1) {
    const j = i + 偏
    if (j >= 数) break
    总 += 1
    if (睡[i] === 睡[j]) 同 += 1
  }
  if (!总) return null
  const sri = 同 / 总
  // SRI 现实里常在 0.55~0.98 之间；映射到 0~1：0.55 以下算很不规律，0.95 以上算很规律
  return Math.round(Math.max(0, Math.min(1, (sri - 0.55) / 0.4)) * 1000) / 1000
}

/**
 * 这一觉的质量：0.5 × 时长 + 0.3 × 规律 + 0.2 × 中断（2026-12-10 按苹果那套三段改的）。
 * 规律这一项：有「睡眠记录」时用 SRI 的口味（容忍单次离群），没记录时退回「睡点离散度」。
 * @returns {{够:number, 规律:number, 中断:number, 中断分:number, 质量:number, 规律源:string}}
 */
export function 睡眠质量({ 小时 = 0, 睡点们 = [], 中断 = 0, 记录 = null, 现在 = Date.now() } = {}) {
  const 够 = 时长分(小时)
  const sri = 记录 && 记录.length ? 规律分SRI(记录, 现在) : null
  const 规律 = sri === null ? 规律分(睡点们) : sri
  const 断 = 中断分(中断)
  const 次 = Math.max(0, Math.round(Number(中断) || 0))
  return {
    够: Math.round(够 * 100) / 100,
    规律: Math.round(规律 * 100) / 100,
    中断: 次,
    中断分: 断,
    规律源: sri === null ? '睡点' : 'SRI',
    质量: Math.round((0.5 * 够 + 0.3 * 规律 + 0.2 * 断) * 100) / 100,
  }
}

/**
 * 睡眠债：质量低就欠一点，睡好了还。
 * 债越高，负性情绪散得越慢（对应「没睡够第二天更容易被点着」）。
 *
 * 2026-12-10（主人定的）：还债改成**按比例**，好觉一晚还八成。
 * 原来是固定减（消退 × 进度），债大了要还三晚，跟「好好睡一觉终于缓过来」差得远；
 * 按比例则是债越重还得越多，一次还清 —— 这也正是他说的那种体验。
 * 这条没查到直接证据，是按体验定的（原话：「我觉得可以睡好一觉换 8 成」）。
 */
export function 更新债(旧债, 质量, { 加重 = 1.2, 消退 = 0.8 } = {}) {
  const q = Number(质量) || 0
  const 债 = Math.max(0, Math.min(3, Number(旧债) || 0))
  if (q < 0.55) return Math.min(3, 债 + (0.55 - q) * Math.max(0, Number(加重) || 1.2))
  const 比例 = Math.min(0.9, Math.max(0, Number(消退) || 0.8) * (q - 0.55) / 0.45)
  return Math.max(0, 债 * (1 - 比例))
}
