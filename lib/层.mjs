// 层.mjs —— 三层记忆（长期 / 区域 / 会话）的纯逻辑：合并与拆分。
// 派生自 Yuuyuko-uu/dsh-fish-memory（原作者 Yuuyuko-uu，Yuuyuko-uu 插件许可 1.2；见 LICENSE-鱼的记忆），已修改。
//
// 2026-12-03（点 4）：记忆分三层 ——
//   · 长期：任何会话都能想起来（稳定事实、偏好、约定），存在 `长期.json`
//   · 区域：绑工作目录（同一个工作区的会话共用），存在 `ws_<工作区>.json`
//   · 会话：这个会话自己的事，还是原来那份 `session-<id>.json`
//
// 合并（loadStore）时：长期 → 区域 → 会话。事实版本保留独立 ID，普通条按正文去重。
// 拆分（saveStore）时：按 id 归回各自的层，谁家的孩子谁抱走。
// 这两件事不碰磁盘、不碰宿主，纯函数，方便回归。

/** 数据对象上挂「这一条属于哪层」的记号：非枚举，不会被 JSON.stringify 写进文件 */
export const 层标 = Symbol.for('dsh-fish-memory.layers')

const 集 = (x) => (x instanceof Set ? x : new Set())

/** 空的一层（形状跟普通库一样，方便复用 合并库） */
export function 空片() {
  return { version: 2, purgeEpoch: '', policy: {}, memories: [], traces: [], deleted: [] }
}

/**
 * 合并三层：长期 + 区域 + 会话。
 * @param {object} 基 会话层（loadStoreOne 的返回值，一定有）
 * @param {object|null} 区 区域层（没有就 null）
 * @param {object|null} 长 长期层（没有就 null）
 * @returns 合并后的 data（带 层标：{ 区:Set, 长:Set }）
 */
export function 片签(片) {
  return JSON.stringify({ m: (片 && 片.memories) || [], d: (片 && 片.deleted) || [] })
}

export function 并层(基 = {}, 区 = null, 长 = null) {
  const 区ids = new Set()
  const 长ids = new Set()
  const 见过 = new Set()
  const 已收id = new Set()
  const 出 = []
  const 收 = (片, ids) => {
    for (const m of (片 && 片.memories) || []) {
      const 文 = String((m && m.text) || '').trim()
      const id = m?.id == null ? '' : String(m.id)
      if (!文 || (id && 已收id.has(id))) continue
      // 同一事实可以改回旧值。保留两个版本，也保留显式取代产生的无键历史。
      const 版本 = id && (m.事实键 || (m.已被取代 && !/几乎一样/.test(m.已被取代.为什么 || '')))
      if (!版本 && 见过.has(文)) continue
      if (id) 已收id.add(id)
      if (!版本) 见过.add(文)
      出.push(m)
      if (ids && m && m.id != null) ids.add(String(m.id))
    }
  }
  收(长, 长ids)
  收(区, 区ids)
  收(基, null)

  // 删除标记取三层的并集：任何一层判了死刑，合并视图里就不再出现
  const 删表 = new Map()
  // 2026-12-12（第五件）：删除标记也要记「它原来在哪层」——以前只把 memories 里的 id 记进 长ids/区ids，
  //   于是被删掉的全局记忆一找回就被当成会话层（再存回去就换了层，全局视野也没了）。
  for (const [片, ids] of [[长, 长ids], [区, 区ids], [基, null]]) {
    for (const d of (片 && 片.deleted) || []) {
      if (!d || d.id == null) continue
      const id = String(d.id)
      if (ids) ids.add(id)
      if (!删表.has(id)) 删表.set(id, d)
    }
  }
  const memories = 出.filter((m) => !删表.has(String(m && m.id)))

  const data = {
    version: 2,
    purgeEpoch: (基 && 基.purgeEpoch) || '',
    policy: (基 && 基.policy) || {},
    memories,
    traces: (基 && 基.traces) || [],
    deleted: [...删表.values()],
  }
  Object.defineProperty(data, 层标, {
    value: { 区: 区ids, 长: 长ids, sig: { 区: 区 ? 片签(区) : '', 长: 长 ? 片签(长) : '' } },
    enumerable: false,
    configurable: true,
    writable: true,
  })
  return data
}

/**
 * 拆三层：把合并视图按 层标 拆回各自的片。
 * 没有层标的（老代码新建的、导入的）一律算会话层。
 * @returns {{基:object, 区:object|null, 长:object|null}}
 */
export function 拆层(data = {}) {
  const 标 = data[层标] || {}
  const 区ids = 集(标.区)
  const 长ids = 集(标.长)
  const 基 = 空片()
  基.purgeEpoch = data.purgeEpoch || ''
  基.policy = data.policy || {}
  基.traces = Array.isArray(data.traces) ? data.traces : []
  const 区 = 空片()
  const 长 = 空片()
  for (const m of data.memories || []) {
    const id = String((m && m.id) ?? '')
    if (长ids.has(id)) 长.memories.push(m)
    else if (区ids.has(id)) 区.memories.push(m)
    else 基.memories.push(m)
  }
  for (const d of data.deleted || []) {
    const id = String((d && d.id) ?? '')
    if (长ids.has(id)) 长.deleted.push(d)
    else if (区ids.has(id)) 区.deleted.push(d)
    else 基.deleted.push(d)
  }
  const 有 = (片) => 片.memories.length > 0 || 片.deleted.length > 0
  return { 基, 区: 有(区) ? 区 : null, 长: 有(长) ? 长 : null }
}
