// 余震（2026-12-06）
//
// 一件冲击大的事过去以后，心情不会立刻回基线 —— 留下一个带自己半衰期的偏移，慢慢退。
// 它和另外三个机制不是一回事：
//   · 余波：想起一件旧事的那一下，被它的指纹拉一把（一次性，靠「想起」触发）；
//   · 伤口：同一处反复受伤，下一次更疼（敏化，会退）；
//   · 回潮：隔了几天又提起那件难过的事，衰减再拖慢一次；
//   · 余震：这件事本身过去了，但「今天整体还沉一点 / 还亮一点」—— 不靠想起，自己在退。
//
// 数据依据（2026-12-06 用真实判定历史跑出来的，见 情绪-底色-拟合.mjs）：
//   长间隔样本里唤醒 A 的模型解释力最差（R² 0.13），残差在 30 分钟–2 小时之间自相关 0.80、
//   6 小时以上归零 —— 说明有一个「小时级」的尾巴没被建模，而 P/D 没有这么明显。
//
// 做法：不改基线常数，而是把它当成「临时的基线偏移」加在回落的目标上：
//   s.pad = 回落(s.pad, 分钟, 率, { 基线: 基线 + 余震和(s.余震) })
// 这样它会自然把 PAD 拽过去、也跟着回落；每条自己按半衰期退；总偏移有上限，免得一条条堆成山。

export const 余震默认 = { 开: true, 门槛: 0.5, 比例: 0.35, 半衰小时: 4, 上限: 0.2 }

const 夹 = (v, 上限) => Math.max(-上限, Math.min(上限, Number(v) || 0))

/** 当前所有余震加起来是多少（按各自半衰期衰减；结果夹在 ±上限 内）。 */
export function 余震和(录, now = Date.now(), 上限 = 0.2) {
  const 出 = { P: 0, A: 0, D: 0 }
  if (!Array.isArray(录)) return 出
  for (const x of 录) {
    if (!x || !x.at) continue
    const 时 = Math.max(0, Number(now) - Number(x.at)) / 3600000
    const 半 = Math.max(0.5, Number(x.半衰小时) || 4)
    const k = Math.pow(0.5, 时 / 半)
    出.P += (Number(x.P) || 0) * k
    出.A += (Number(x.A) || 0) * k
    出.D += (Number(x.D) || 0) * k
  }
  const 限 = Math.max(0.01, Math.min(1, Number(上限) || 0.2))
  return { P: 夹(出.P, 限), A: 夹(出.A, 限), D: 夹(出.D, 限) }
}

/** 加一条余震（按事件当时推动量的百分比）。只留最近 20 条。 */
export function 加余震(录, { P = 0, A = 0, D = 0, at = Date.now(), 半衰小时 = 4, 来源 = '' } = {}) {
  const 列 = Array.isArray(录) ? 录.filter((x) => x && x.at) : []
  const 条 = {
    at: Number(at) || Date.now(),
    P: Math.round((Number(P) || 0) * 10000) / 10000,
    A: Math.round((Number(A) || 0) * 10000) / 10000,
    D: Math.round((Number(D) || 0) * 10000) / 10000,
    半衰小时: Math.max(0.5, Number(半衰小时) || 4),
    来源: String(来源 || '').slice(0, 20),
  }
  if (!条.P && !条.A && !条.D) return 列
  列.push(条)
  return 列.slice(-20)
}

/** 清掉太老的（默认 48 小时）—— 半衰 4 小时的话，48 小时后只剩万分之二，留着没意义。 */
export function 清余震(录, now = Date.now(), 保留小时 = 48) {
  if (!Array.isArray(录)) return []
  const 保 = Math.max(1, Number(保留小时) || 48)
  return 录.filter((x) => x && x.at && (Number(now) - Number(x.at)) < 保 * 3600000).slice(-20)
}
