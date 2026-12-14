// lib/关系存储.js —— 关系账按会话分本（2026-12-06）
//
// 以前关系账是 state.json 顶层的一份（全局）；养两条鱼就会串。现在：
//   · 每个会话一本书：~/.dsh/emotion-memory/关系/会话-<会话id>.json（{ 关系, 未了, 景物 }）；
//   · **默认会话（家）第一次读时从 state.json 顶层迁过来**（顶层那份留着当备份，不删）；
//   · 其他会话从空开始（不继承别人的信任/亲近）；
//   · 找不到默认会话时，全都落到 关系/默认.json（老行为，功能不断）。
//
// 一本书的样子：
//   { "版本": 1, "关系": { "小明": {...} }, "未了": [ {...} ] }
//
// 2026-12-13（外部复核 #1）：**读失败 ≠ 没有这本账**。
//   以前 读json 把所有错误都吞成 null，读关系书 再把 null 当成「第一次读」，
//   当场建一本空书并写盘 —— 一次 EBUSY（连 emo_who 这种只读查询都会触发）就把整本关系账清空，
//   工具还回「账上没有这个人」。
//   现在：只有真的「文件不存在」（ENOENT）才算首次；其它错误（被占用 / 没权限 / JSON 坏了 /
//   结构不对）一律返回 `错`——读的人拿到空表但知道它不可信，写的人直接停手，原文件一个字不动。
//   写文件也不再「替换失败就直接覆盖原文件」：写不进就报失败，宁可这次不改。
import fs from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'

export const 关系目录 = () => join(homedir(), '.dsh', 'emotion-memory', '关系')

const 纯id = (v) => String(v || '').trim().replace(/^session-/, '')

/** 某个会话的书文件路径。没给会话、或就是默认会话时用 默认.json。 */
export function 书文件(会话 = '', 默认会话 = '') {
  const id = 纯id(会话)
  const 默 = 纯id(默认会话)
  const 名 = (!id || (默 && id === 默)) ? '默认' : '会话-' + id
  return join(关系目录(), 名 + '.json')
}

/** 读一份 JSON。**区分三种结果**：读到了 / 文件不存在 / 读不了（占用、权限、坏 JSON、结构不对）。 */
function 读json(文件) {
  let 文 = ''
  try {
    文 = fs.readFileSync(文件, 'utf8')
  } catch (e) {
    const 码 = String((e && e.code) || '')
    if (码 === 'ENOENT') return { 缺: true }
    return { 错: '读不了（' + (码 || (e && e.message) || '未知错误') + '）' }
  }
  let 书 = null
  try {
    书 = JSON.parse(文.replace(/^\uFEFF/, ''))
  } catch (e) {
    return { 错: 'JSON 坏了（' + String((e && e.message) || e).slice(0, 60) + '）' }
  }
  if (!书 || typeof 书 !== 'object' || Array.isArray(书)) return { 错: '内容不是一本账' }
  // 旧版本可能没有 景物 / 未了；但如果有，类型必须对 —— 类型不对就是坏数据，别猜
  if (书.关系 !== undefined && (!书.关系 || typeof 书.关系 !== 'object' || Array.isArray(书.关系))) return { 错: '「关系」那一栏不是表格' }
  if (书.未了 !== undefined && !Array.isArray(书.未了)) return { 错: '「未了」那一栏不是清单' }
  if (书.景物 !== undefined && (!书.景物 || typeof 书.景物 !== 'object' || Array.isArray(书.景物))) return { 错: '「景物」那一栏不是表格' }
  return { 书 }
}

/** 写整本书：先写临时文件再改名。写不进就报失败，**绝不**退回去直接覆盖原文件。 */
function 写json(文件, 书) {
  const 临时 = 文件 + '.tmp-' + process.pid
  try {
    fs.mkdirSync(关系目录(), { recursive: true })
    fs.writeFileSync(临时, JSON.stringify(书, null, 2), 'utf8')
  } catch (e) {
    try { fs.unlinkSync(临时) } catch { /* ignore */ }
    return { ok: false, 错: '写不进临时文件（' + String((e && e.code) || (e && e.message) || e) + '）' }
  }
  try {
    fs.renameSync(临时, 文件)
    return { ok: true }
  } catch (e) {
    // 目标被占着（Windows 上很常见）：保留原文件，删掉临时文件，报失败让上层说话。
    try { fs.unlinkSync(临时) } catch { /* ignore */ }
    return { ok: false, 错: '替换不了原文件（' + String((e && e.code) || (e && e.message) || e) + '）' }
  }
}

/**
 * 读一个会话的关系账。
 * @param {string} 会话
 * @param {{默认?: string, 旧关系?: object, 旧未了?: Array}} 参 旧的是 state.json 顶层那份（只给默认会话迁移用）
 * @returns {{关系: object, 未了: Array, 景物: object, 迁移: boolean, 错?: string}}
 *   `错` 有值 = 这次读不可信（文件被占 / 坏了），返回的空表不能当基线写回去。
 */
export function 读关系书(会话, 参 = {}) {
  const 文件 = 书文件(会话, 参.默认 || '')
  const 果 = 读json(文件)
  if (果 && 果.错) return { 关系: {}, 未了: [], 景物: {}, 迁移: false, 错: 果.错, 文件 }
  if (果 && 果.书) {
    const 存 = 果.书
    return {
      关系: (存 && typeof 存.关系 === 'object' && 存.关系) || {},
      未了: Array.isArray(存 && 存.未了) ? 存.未了 : [],
      景物: (存 && typeof 存.景物 === 'object' && 存.景物) || {},
      迁移: false,
    }
  }
  // 真的没有这个文件：第一次读 —— 默认会话从旧顶层迁一份；其他会话空着
  const id = 纯id(会话)
  const 默 = 纯id(参.默认)
  const 是默认 = !id || (默 && id === 默)
  const 书 = {
    版本: 1,
    关系: 是默认 && 参.旧关系 && typeof 参.旧关系 === 'object' ? 参.旧关系 : {},
    未了: 是默认 && Array.isArray(参.旧未了) ? 参.旧未了 : [],
    景物: {},
  }
  const 写 = 写json(文件, 书)
  // 首次建账写不进去也不算「读失败」：书本身是空的，返回空表即可，但要带一句说明
  return { 关系: 书.关系, 未了: 书.未了, 景物: 书.景物, 迁移: 是默认, ...(写.ok ? {} : { 错: '建账写不进：' + 写.错 }) }
}

/**
 * 把一部分（关系 / 未了 / 景物）写回这个会话的书；其余字段保留。
 * 写之前**重读**当前文件：读不了就停手（绝不拿空表当基线覆盖）。
 * @returns {{ok: boolean, 书?: object, 错?: string}}
 */
export function 写关系书(会话, 部分 = {}, 参 = {}) {
  const 文件 = 书文件(会话, 参.默认 || '')
  const 果 = 读json(文件)
  if (果 && 果.错) return { ok: false, 错: '关系账这会儿改不了：' + 果.错 + '（原文件没动，过一会儿再试）' }
  const 旧 = (果 && 果.书) || {}
  // 2026-12-13（外部复核 #1 的第二道网）：调用方拿着一张「读失败得到的空表/半张表」来写整段，
  //   而这次读盘却成功了 —— 照它写回去就等于把别的卡删掉。空表盖掉有内容的表，一律拒绝。
  const 有键 = (x) => Boolean(x && typeof x === 'object' && Object.keys(x).length)
  if (部分 && 部分.关系 && typeof 部分.关系 === 'object' && 有键(旧.关系) && !有键(部分.关系)) {
    return { ok: false, 错: '要写回去的关系表是空的，可盘上还有 ' + Object.keys(旧.关系).length + ' 张卡（这次大概没读到，先停手；原文件没动）' }
  }
  if (部分 && 部分.景物 && typeof 部分.景物 === 'object' && 有键(旧.景物) && !有键(部分.景物)) {
    return { ok: false, 错: '要写回去的景物表是空的，可盘上还有 ' + Object.keys(旧.景物).length + ' 条（这次大概没读到，先停手；原文件没动）' }
  }
  const 书 = {
    版本: 1,
    关系: 部分 && 部分.关系 && typeof 部分.关系 === 'object' ? 部分.关系 : (旧.关系 || {}),
    未了: Array.isArray(部分 && 部分.未了) ? 部分.未了.slice(-200) : (Array.isArray(旧.未了) ? 旧.未了 : []),
    景物: 部分 && 部分.景物 && typeof 部分.景物 === 'object' ? 部分.景物 : (旧.景物 && typeof 旧.景物 === 'object' ? 旧.景物 : {}),
  }
  const 写 = 写json(文件, 书)
  if (!写.ok) return { ok: false, 错: '关系账没写进去：' + 写.错 + '（原文件没动）' }
  return { ok: true, 书, ...书 }
}

/** 2026-12-15（GPT 复核 #02）：图库是所有会话共用的 —— 删图前要把每本关系书都只读查一遍。
 *  只回「有几张卡挂着」和内部名字（调用方不要把这些名字显示到别的会话里）。
 *  任何一本读不了就带 `错` 回来，调用方整件事停手。 */
export function 找挂图(图id = '') {
  const id = String(图id || '').trim()
  if (!id) return { 挂: [] }
  const 目 = 关系目录()
  let 文件们 = []
  try { 文件们 = fs.readdirSync(目).filter((f) => /\.json$/.test(f) && !/\.tmp-/.test(f)) } catch (e) {
    if (e && e.code === 'ENOENT') return { 挂: [] }
    return { 挂: [], 错: '关系目录读不了（' + ((e && e.code) || (e && e.message) || e) + '）' }
  }
  const 挂 = []
  for (const f of 文件们) {
    const 果 = 读json(join(目, f))
    if (果 && 果.错) return { 挂: [], 错: f + ' ' + 果.错 }
    if (!果 || !果.书) continue
    for (const [名, 条] of Object.entries((果.书 && 果.书.景物) || {})) {
      if (条 && String(条.图 || '') === id) 挂.push({ 文件: f, 名 })
    }
  }
  return { 挂 }
}

/** 所有书里的名字（给自家词典用：昵称、外号都收进来，不分会话）。 */
export function 全部关系名() {
  const 名 = new Set()
  try {
    for (const f of fs.readdirSync(关系目录())) {
      if (!/\.json$/.test(f) || /\.tmp-/.test(f)) continue
      const 果 = 读json(join(关系目录(), f))
      const 书 = 果 && 果.书
      for (const k of Object.keys((书 && 书.关系) || {})) 名.add(k)
      for (const k of Object.keys((书 && 书.关系) || {})) {
        const 条 = (书.关系 || {})[k]
        if (条 && 条.昵称) 名.add(String(条.昵称))
      }
      // 景物名也收进词典（"大白饭""海岸" 切词时别被切碎）；
      // 2026-12-08：显示名（她改过的叫法）和别名也收，免得「白米饭」被切成「白 / 米饭」
      for (const [k, 条] of Object.entries((书 && 书.景物) || {})) {
        名.add(k)
        if (条 && 条.显示) 名.add(String(条.显示))
        if (条 && Array.isArray(条.别名)) for (const a of 条.别名) if (a) 名.add(String(a))
      }
    }
  } catch { /* 还没建目录 */ }
  return [...名]
}
