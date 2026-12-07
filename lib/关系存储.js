// lib/关系存储.js —— 关系账按会话分本（2026-12-06）
//
// 以前关系账是 state.json 顶层的一份（全局）；养两条鱼就会串。现在：
//   · 每个会话一本书：~/.dsh/emotion-memory/关系/会话-<会话id>.json（{ 关系, 未了 }）；
//   · **默认会话（家）第一次读时从 state.json 顶层迁过来**（顶层那份留着当备份，不删）；
//   · 其他会话从空开始（不继承别人的信任/亲近）；
//   · 找不到默认会话时，全都落到 关系/默认.json（老行为，功能不断）。
//
// 一本书的样子：
//   { "版本": 1, "关系": { "小明": {...} }, "未了": [ {...} ] }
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

function 读json(文件) {
  try {
    const s = fs.readFileSync(文件, 'utf8').replace(/^\uFEFF/, '')
    const j = JSON.parse(s)
    return j && typeof j === 'object' ? j : null
  } catch { return null }
}

/** 写整本书（先写临时文件再改名）。 */
function 写json(文件, 书) {
  try {
    fs.mkdirSync(关系目录(), { recursive: true })
    const 临时 = 文件 + '.tmp-' + process.pid
    fs.writeFileSync(临时, JSON.stringify(书, null, 2), 'utf8')
    try { fs.renameSync(临时, 文件) } catch {
      fs.writeFileSync(文件, JSON.stringify(书, null, 2), 'utf8')
      try { fs.unlinkSync(临时) } catch { /* ignore */ }
    }
  } catch { /* 写不进去就下次再写；关系能用老的 */ }
}

/**
 * 读一个会话的关系账。
 * @param {string} 会话
 * @param {{默认?: string, 旧关系?: object, 旧未了?: Array}} 参 旧的是 state.json 顶层那份（只给默认会话迁移用）
 * @returns {{关系: object, 未了: Array, 迁移: boolean}}
 */
export function 读关系书(会话, 参 = {}) {
  const 文件 = 书文件(会话, 参.默认 || '')
  const 存 = 读json(文件)
  if (存) {
    return {
      关系: (存 && typeof 存.关系 === 'object' && 存.关系) || {},
      未了: Array.isArray(存 && 存.未了) ? 存.未了 : [],
      景物: (存 && typeof 存.景物 === 'object' && 存.景物) || {},
      迁移: false,
    }
  }
  // 第一次读：默认会话从旧顶层迁一份；其他会话空着
  const id = 纯id(会话)
  const 默 = 纯id(参.默认)
  const 是默认 = !id || (默 && id === 默)
  const 书 = {
    版本: 1,
    关系: 是默认 && 参.旧关系 && typeof 参.旧关系 === 'object' ? 参.旧关系 : {},
    未了: 是默认 && Array.isArray(参.旧未了) ? 参.旧未了 : [],
    景物: {},
  }
  写json(文件, 书)
  return { 关系: 书.关系, 未了: 书.未了, 景物: 书.景物, 迁移: 是默认 }
}

/** 把一部分（关系 / 未了）写回这个会话的书；其余字段保留。 */
export function 写关系书(会话, 部分 = {}, 参 = {}) {
  const 文件 = 书文件(会话, 参.默认 || '')
  const 旧 = 读json(文件) || {}
  const 书 = {
    版本: 1,
    关系: 部分 && 部分.关系 && typeof 部分.关系 === 'object' ? 部分.关系 : (旧.关系 || {}),
    未了: Array.isArray(部分 && 部分.未了) ? 部分.未了.slice(-200) : (Array.isArray(旧.未了) ? 旧.未了 : []),
    景物: 部分 && 部分.景物 && typeof 部分.景物 === 'object' ? 部分.景物 : (旧.景物 && typeof 旧.景物 === 'object' ? 旧.景物 : {}),
  }
  写json(文件, 书)
  return 书
}

/** 所有书里的名字（给自家词典用：昵称、外号都收进来，不分会话）。 */
export function 全部关系名() {
  const 名 = new Set()
  try {
    for (const f of fs.readdirSync(关系目录())) {
      if (!/\.json$/.test(f) || /\.tmp-/.test(f)) continue
      const 书 = 读json(join(关系目录(), f))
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
