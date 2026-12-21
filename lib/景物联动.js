// 明确关联只按「所属人设 + 永久编号」回查。旧名只供展示，不用于重新匹配。
import { 认景物名, 显示名, 提到, 好恶话, 吸引话 } from './景物.js'
import { 景物账 } from './景物账.js'
import { 挂景 } from './短期计划.js'
const 短 = (v,n) => String(v || '').replace(/\s+/g, ' ').replace(/(?:[A-Za-z]:[\\/]|\\\\)[^\s，。；;、"'）)]+/g, '[路径]').trim().slice(0,n)

export function 关联景物(key, place) {
  if (typeof place !== 'string' || !place.trim()) return { 字段: {}, 回执: '' }
  const 账 = 景物账(key, { 只读: false })
  const 认 = 认景物名(账.表, place)
  const 名 = 认.键名
  const t = 账.表[名]
  if (!名 || !t?.编号) {
    const 因 = 账.错 || (账.关 ? '关系账关着' : 认.多个.length ? '这个名字对得上多张卡' : '没有找到这张景物卡')
    return { 字段: {}, 回执: 因 + '，这条记忆没关联景物。' }
  }
  const 当时名 = 显示名(t, 名)
  const 景物 = { 人设卡: 账.卡id, 编号: t.编号, 当时名, 类: t.类, ...(!账.卡id ? { 会话: 账.key } : {}) }
  return { 字段: { 景物 }, 回执: '已关联' + t.类 + '「' + 短(当时名,30) + '」。' }
}

export function 景物线索(账, 话, 台面 = []) {
  const 表 = 账?.表 || {}
  const 索引 = new Map()
  for (const [名,t] of Object.entries(表)) {
    for (const id of [t.编号, ...(t.并自 || [])]) if (id) 索引.set(id, 名)
  }
  // 自然联想保留原有提到规则。编号联想只采用能唯一认出的名字。
  const 唯一 = 文 => 提到(表, 文).filter(k => [k,表[k].显示,...(Array.isArray(表[k].别名) ? 表[k].别名 : [])]
    .some(n => n && String(文).includes(n) && 认景物名(表,n).键名 === k))
  const 提及 = new Set(唯一(话))
  const 台面名 = new Set(挂景(台面, 表, 2))
  if (台面名.size) for (const 项 of 台面) {
    for (const k of 唯一(项?.事)) if (台面名.has(k)) 提及.add(k)
  }
  const 明确 = 认景物名(表, 话)
  if (明确.键名) 提及.add(明确.键名)
  const 已说 = new Set()
  function 找(m) {
    const p = m?.景物
    if (!p?.编号 || p.人设卡 !== 账?.卡id || (!p.人设卡 && p.会话 !== 账?.key)) return ''
    return 索引.get(p.编号) || ''
  }
  return {
    已说,
    关联命中(m) { return !m?.已被取代 && !m?.deletedAt && 提及.has(找(m)) },
    附注(m) {
      if (!m?.景物 || 账?.关 || !账) return ''
      const 名 = 找(m)
      const 旧名 = 短(m.景物.当时名 || (typeof m.景物 === 'string' ? m.景物 : ''),30)
      if (!名) return 旧名 ? '（当时的景物「' + 旧名 + '」）' : ''
      const t = 表[名]
      const 现名 = 短(显示名(t, 名),30)
      const 头 = '（' + t.类 + '「' + 现名 + '」' + (旧名 && 旧名 !== 现名 ? '，当时叫「' + 旧名 + '」' : '')
      if (已说.has(名)) return 头 + '）'
      已说.add(名)
      const 印象 = 短(t.总结 || t.看法, 80)
      return 头 + '，现在' + 好恶话(t.好恶) + '、' + 吸引话(t.吸引) + (印象 ? '——' + 印象 : '') + '）'
    },
  }
}

// 每轮共用两个补充名额，事件优先。自由文本只做严格同名匹配，不推定属于同一事件。
export function 同场补充(库, 已选 = [], 可用 = () => true) {
  const 已有 = new Set(已选.map(m => m?.id))
  let 余 = 2
  return m => {
    if (!余 || !m) return []
    已有.add(m.id)
    const scene = typeof m.scene === 'string' ? m.scene.trim() : ''
    if (!m.场 && !m.续 && !scene) return []
    const 事件 = [], 场景 = []
    for (const x of 库) {
      if (!x?.id || !x.text || 已有.has(x.id) || x.已被取代 || x.deletedAt || !可用(x)) continue
      if ((m.场 && (x.场 === m.场 || x.续 === m.场)) || (m.续 && x.场 === m.续)) 事件.push(x)
      else if (scene && typeof x.scene === 'string' && x.scene.trim() === scene) 场景.push(x)
    }
    const 出 = []
    for (const x of [...事件, ...场景]) {
      if (已有.has(x.id)) continue
      已有.add(x.id)
      出.push({ ...x, 同场景名: 场景.includes(x) ? 短(scene,40) : '' })
      if (--余 === 0) break
    }
    return 出
  }
}
export function 同场短句(x) {
  return (x.同场景名 ? '同一场景「' + x.同场景名 + '」里的另一件事：' : '这件事前后还记着：') +
    (x.同卡来源 ? '（同卡另一会话）' : '') + 短(x.text, 60)
}
