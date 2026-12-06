// 底色（2026-12-06）
//
// 「此刻」是这一轮的心情，「底色」是这几天整体偏成什么样。两者不是一回事：
// 今天被逗笑一下，不会让底色变成「明昼」；连着三天都亮，才算底色到了「曦光」。
//
// 和别的东西的分工：
//   · 此刻（s.pad）：PAD 的即时值，按分钟/小时回落；
//   · 底色（s.底）：慢层，事件只按一小部分（默认 18%）推进去，按「天」回落；
//   · 余震：一件事之后的几小时尾巴；它进的是「此刻」的回落目标，不进底色（否则会重复算）；
//   · 14 通道的 EMA（s.pad.底）：只用来算「起伏读词」，不是这一层。
//
// 注入的写法（12-06 岁岁定的口径）：只描述、不训话；两边一致就一句话带过，分歧才说两句，
// 而且不加「别把……当成……」这种命令式的解释（结尾的「以你自己为准」已经授权了）。
//
// 依据：affective home base（Kuppens, Oravecz & Tuerlinckx 2010）说人有一个情绪基线吸引子；
// AIM（Loossens et al. 2020）说明这个基线本身会因状态而偏移；慢层半衰期先用 3 天，等探针数据回来再定。

export const 底色默认 = { 开: true, 比例: 0.18, 半衰天: 3, 分歧线: 0.12, 注入: true }

const 夹 = (v, a, b) => Math.max(a, Math.min(b, Number(v) || 0))
const 天 = (ms) => Math.max(0, Number(ms) || 0) / 3600000

/** P 轴 → 底色的说法（2026-12-06 晚改：用天色/天气，明→暗一条线；阈值不变：±0.2 / ±0.5）。
 *  键（亮着/偏亮/平/有点沉/闷着）是内部档位标识，不进文案、不跟着改，免得历史「第几天」被重置。 */
export function P档(P) {
  const v = Number(P) || 0
  if (v >= 0.5) return { 键: '亮着', 词: '明昼' }
  if (v >= 0.2) return { 键: '偏亮', 词: '曦光' }
  if (v > -0.2) return { 键: '平', 词: '微风' }
  if (v > -0.5) return { 键: '有点沉', 词: '暮云' }
  return { 键: '闷着', 词: '漆夜' }
}

/** A 轴 → 底色的说法（阈值 ±0.5，中间统一叫「尾抱怀」；也是一条线：拍水 → 抱怀 → 瘫地）。 */
export function A档(A) {
  const v = Number(A) || 0
  if (v >= 0.5) return { 键: '有劲', 词: '尾拍水' }
  if (v <= -0.5) return { 键: '乏', 词: '尾瘫地' }
  return { 键: '静', 词: '尾抱怀' }
}

/** D 轴 → 沿用她本来就熟的那三个词（阈值 ±0.5）。 */
export function D档(D) {
  const v = Number(D) || 0
  if (v >= 0.5) return { 键: '掌局', 词: '掌局鱼' }
  if (v <= -0.5) return { 键: '趴趴', 词: '趴趴鱼' }
  return { 键: '平礼', 词: '平礼鱼' }
}

/** 空底色：第一次用时按基线起（不是 0）。 */
export function 空底(基 = { P: 0.15, A: -0.1, D: 0 }) {
  return { P: Number(基.P) || 0, A: Number(基.A) || 0, D: Number(基.D) || 0, 档: P档(基.P).键, 起: Date.now() }
}

/**
 * 走时间：底色朝基线慢慢回落（半衰期按「天」）。
 * @returns 新的底色（不改入参）
 */
export function 底回落(旧, 基, 半衰天 = 3, now = Date.now()) {
  const 底 = 旧 && typeof 旧.P === 'number' ? 旧 : 空底(基)
  const 上次 = Number(底.at || 底.起 || now)
  const dt = Math.max(0, now - 上次) / 86400000
  const k = Math.pow(0.5, dt / Math.max(0.5, Number(半衰天) || 3))
  const 新 = {
    P: (Number(基.P) || 0) + (底.P - (Number(基.P) || 0)) * k,
    A: (Number(基.A) || 0) + (底.A - (Number(基.A) || 0)) * k,
    D: (Number(基.D) || 0) + (底.D - (Number(基.D) || 0)) * k,
  }
  // 档变了就把「第几天」重置：从跨进这一档的那天算
  const 档 = P档(新.P).键
  const 换档 = 档 !== 底.档
  return {
    P: Math.round(新.P * 1000) / 1000,
    A: Math.round(新.A * 1000) / 1000,
    D: Math.round(新.D * 1000) / 1000,
    档,
    起: 换档 ? now : (Number(底.起) || now),
    at: now,
  }
}

/** 一件事推进底色：只按比例（默认 18%）进，慢层不该被一句话推走。 */
export function 底推动(旧, 推动 = {}, now = Date.now(), { 比例 = 0.18 } = {}) {
  const 底 = 旧 && typeof 旧.P === 'number' ? 旧 : 空底()
  const 比 = Math.max(0, Math.min(1, Number(比例) || 0.18))
  const P = 夹(底.P + (Number(推动.P) || 0) * 比, -0.8, 0.8)
  const A = 夹(底.A + (Number(推动.A) || 0) * 比, -0.8, 0.8)
  const D = 夹(底.D + (Number(推动.D) || 0) * 比, -0.8, 0.8)
  const 档 = P档(P).键
  return {
    P: Math.round(P * 1000) / 1000,
    A: Math.round(A * 1000) / 1000,
    D: Math.round(D * 1000) / 1000,
    档,
    起: 档 !== 底.档 ? now : (Number(底.起) || now),
    at: now,
  }
}

/**
 * 注入用的一句话。只描述，不训话。
 *   一致：底色和此刻一个温度 → 一句带过。
 *   分歧：先说底色（带第几天），再说此刻，最后用陈述句收尾（不是「别把……当成……」）。
 * @param {object} 底  s.底
 * @param {{P:number, A:number, 词:string}} 此刻  当前这一轮的心情
 */
export function 底色句(底, 此刻 = {}, now = Date.now(), { 分歧线 = 0.12 } = {}) {
  if (!底 || typeof 底.P !== 'number') return ''
  const p = P档(底.P), a = A档(底.A)
  const 几天 = Math.floor((now - (Number(底.起) || now)) / 86400000)
  const 天话 = 几天 >= 2 ? '（第 ' + 几天 + ' 天）' : ''
  const 差P = Math.abs((Number(此刻.P) || 0) - Number(底.P))
  const 差A = Math.abs((Number(此刻.A) || 0) - Number(底.A))
  if (差P < Math.max(0.05, Number(分歧线) || 0.12) && 差A < 0.18) {
    return '底色与此刻一致：' + p.词 + '。'
  }
  const 此刻话 = String(此刻.词 || '').trim().slice(0, 12)
  return '底色：' + p.词 + '、' + a.词 + 天话
    + (此刻话 ? '；此刻：' + 此刻话 : '')
    + '（两处不在一个温度上）。'
}

/** 面板用：底色的牌面。 */
export function 底色牌(底, now = Date.now()) {
  if (!底 || typeof 底.P !== 'number') return null
  return {
    P: Math.round(底.P * 1000) / 1000,
    A: Math.round(底.A * 1000) / 1000,
    D: Math.round(底.D * 1000) / 1000,
    P话: P档(底.P).词,
    A话: A档(底.A).词,
    D话: D档(底.D).词,
    天数: Math.floor((now - (Number(底.起) || now)) / 86400000),
  }
}
