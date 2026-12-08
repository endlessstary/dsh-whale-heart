// lib/目标栈.js —— 第二层：子任务钻进去以后，上层目标别丢（2026-12-08）
//
// 第一层（短期计划）只放「此刻手头」最多几件事，它是有上限的：子任务一多，父任务就被挤下去。
// 目标栈解决这个：**台面放当前，栈放「上一层」**。人是这么做的（SOAR 的子目标栈、ACT-M 的目标缓冲），
// 否则一钻进细节就忘了自己本来在干什么。
//
// 自动规则只做一种最稳的切换（不做万能推断）：
//   · 台面顶从「非工具」换成「工具」→ 把换掉的那条压栈（她钻进子任务干活了）
//   · 台面顶从「工具」换回「非工具」→ 弹掉栈顶的工具项（干完回来说话）
// 其余情况不猜；她可以用 emo_stack 手动压/弹。
//
// 栈有上限（默认 6 层）和寿命（默认 6 小时），不设无限 —— 越积越多只会变成第二本流水账。

export const 默认深 = 6
export const 默认活小时 = 6

const 清 = (s) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 24)

/** 压一条到栈顶：同一件事已经在栈里，就把它挪到顶，不重复。 */
export function 压(栈, 条, 现在 = Date.now(), 深 = 默认深) {
  const 事 = 清(条 && 条.事)
  if (!事) return 整理(栈, 现在, 深)
  const 剩 = (Array.isArray(栈) ? 栈 : []).filter((x) => x && 清(x.事) !== 事)
  return 整理([{ 事, 源: String((条 && 条.源) || '').slice(0, 6), at: 现在 }, ...剩], 现在, 深)
}

/** 弹掉栈顶（返回新栈；调用方自己知道弹了什么时可先看）。 */
export function 弹(栈) {
  const a = Array.isArray(栈) ? 栈.slice() : []
  a.shift()
  return a
}

/** 清空。 */
export function 清栈() {
  return []
}

/** 按寿命和层数整理（新的在前）。 */
export function 整理(栈, 现在 = Date.now(), 深 = 默认深) {
  const 层 = Math.max(1, Math.min(12, Number(深) || 默认深))
  return (Array.isArray(栈) ? 栈 : [])
    .filter((x) => x && 清(x.事))
    .map((x) => ({ 事: 清(x.事), 源: String(x.源 || '').slice(0, 6), at: Number(x.at) || 现在 }))
    .filter((x) => 现在 - x.at < 默认活小时 * 3600000)
    .slice(0, 层)
}

/** 注入用的一行；空栈返回空串。最多显示两层，别把栈整个倒出来。 */
export function 成行(栈, 现在 = Date.now(), 深 = 默认深) {
  const 用 = 整理(栈, 现在, 深)
  if (!用.length) return ''
  const 头 = 用[0]
  const 再 = 用[1]
  return '（目标栈 · 上一层：' + 头.事 + (再 ? '；再上一层：' + 再.事 : '') + '）'
}

/** 自动规则一：台面挤掉的那条（对话 / 未了、且够重要）→ 压栈。
 *  这才是第二层要解决的：父任务被当前的事挤下台面时，别忘。 */
export function 该压们(旧计划, 新计划) {
  const 新 = new Set((Array.isArray(新计划) ? 新计划 : []).map((x) => 清(x && x.事)))
  return (Array.isArray(旧计划) ? 旧计划 : []).filter((x) => {
    const 事 = 清(x && x.事)
    if (!事 || 新.has(事)) return false
    const 源 = String((x && x.源) || '')
    return 源 === '未了' && Number(x && x.重要度) >= 0.5
  })
}

/** 自动规则二：栈顶那件事又回到台面了 → 她回到上一层了，弹掉。 */
export function 该弹(新计划, 栈) {
  const 新 = new Set((Array.isArray(新计划) ? 新计划 : []).map((x) => 清(x && x.事)))
  const 顶 = Array.isArray(栈) ? 栈[0] : null
  return Boolean(顶 && 新.has(清(顶.事)))
}
