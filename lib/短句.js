// lib/短句.js —— 截断显示文字时，别把括号/标点切在半截（2026-12-08）
//
// 用在「注入里要显示的短句」上：超过上限时截断、补省略号；
// 如果截在半截括号上（「（commit…」），就从最后一个「（」那里截掉；
// 尾巴上的「（、，；：」这类也不留。

export const 收尾 = (s) => String(s || '').replace(/[（(、，,；;：:·\s]+$/g, '').trim()

/** 括号没配平就从最后一个「（」截掉。 */
export const 平括号 = (s) => {
  let 文 = String(s || '')
  for (let i = 0; i < 20; i += 1) {
    const 开 = (文.match(/（/g) || []).length
    const 闭 = (文.match(/）/g) || []).length
    if (开 <= 闭) return 文
    const k = 文.lastIndexOf('（')
    if (k < 0) return 文
    文 = 文.slice(0, k)
  }
  return 文
}

/** 显示用短句：超长就截断 + 「…」，不掉半截括号。 */
export function 短句(s, n = 24) {
  const 全 = String(s || '').replace(/\s+/g, ' ').trim()
  const 数 = Math.max(4, Number(n) || 24)
  if (全.length <= 数) return 收尾(全)
  return 收尾(平括号(全.slice(0, 数 - 1))) + '…'
}
