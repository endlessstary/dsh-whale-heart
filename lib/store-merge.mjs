// 派生自 Yuuyuko-uu/dsh-fish-memory（原作者 Yuuyuko-uu，Yuuyuko-uu 插件许可 1.2；见 LICENSE-鱼的记忆），已修改。
// 纯合并逻辑：不访问磁盘、宿主或模型，便于复现后台旧快照与删除交错。
export function 合并库(盘, 写, 选项 = {}) {
  const 更新时间 = (m) => Math.max(
    Date.parse(m.editedAt || 0) || 0,
    Date.parse(m.relatedAt || 0) || 0,
    Date.parse(m.reinforcedAt || 0) || 0,
    Date.parse(m.deletedAt || 0) || 0,
    Date.parse(m.createdAt || 0) || 0,
  )
  const 写记 = new Map((写.memories || []).map((m) => [String(m.id), m]))
  const 合记 = new Map((盘.memories || []).map((m) => [String(m.id), m]))
  for (const [id, m] of 写记) {
    const 旧 = 合记.get(id)
    合记.set(id, !旧 || 更新时间(m) >= 更新时间(旧) ? m : 旧)
  }
  const 删们 = new Map((盘.deleted || []).map((m) => [String(m.id), m]))
  for (const m of 写.deleted || []) 删们.set(String(m.id), m)
  // 内存里仍有一条，不等于用户要求找回。只有同步找回入口显式列出的 id 能撤销删除。
  const 找回 = Array.isArray(选项?.restoreIds) ? 选项.restoreIds : []
  for (const value of 找回) {
    const id = String(value)
    // 2026-12-12（第五件）：显式找回的 id **无条件**清标记 —— 以前只在「写进来的这一片里也有它」时才清，
    //   可找回的那条往往属于另一层（比如全局），写全局片时它不在这一片里，标记就永远清不掉。
    删们.delete(id)
  }
  const memories = [...合记.values()].filter((m) => !删们.has(String(m.id)))
  const 记录表 = new Map()
  const 键 = (t) => String(t && t.at) + '|' + String((t && t.query) || '').slice(0, 80)
  for (const t of 写.traces || []) 记录表.set(键(t), t)
  for (const t of 盘.traces || []) if (!记录表.has(键(t))) 记录表.set(键(t), t)
  const traces = [...记录表.values()].sort((a, b) => (a.at || 0) - (b.at || 0)).slice(-100)
  return { version: 2, policy: 写.policy || 盘.policy, memories, traces, deleted: [...删们.values()] }
}
