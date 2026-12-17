// 测试：记忆按人设卡隔离（2026-12-17）
//   绑了不同人设卡的会话，全局 / 区域层互相看不到；没绑卡的会话只看无归属的共享层 + 自己的会话层；
//   会话层是自己的；联想 / 检索也只在能看见的记忆里走；人设卡归属写入时自动盖上。
import './_isolated.mjs'
import fs from 'node:fs'
import path from 'node:path'

const 家 = process.env.USERPROFILE
const 人设卡路径 = path.join(家, '.dsh', 'emotion-memory', '人设卡.json')
fs.mkdirSync(path.dirname(人设卡路径), { recursive: true })
fs.writeFileSync(人设卡路径, JSON.stringify({
  卡: [
    { id: 'card-A', 名: '小鱼A' },
    { id: 'card-B', 名: '小鱼B' },
  ],
  绑定: { a: 'card-A', b: 'card-B' },
}, null, 2))

const base = new URL('../lib/', import.meta.url).href
const 后端 = await import(base + '记忆后端.js')
const 记忆 = await import(base + 'memory.js')
const plugin = await import(base + 'index.js')

let pass = 0
let fail = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) pass++; else { fail++; console.log('✗ ' + 名 + '  ' + 详情) } }

const registered = {}
const routes = {}
const ctx = {
  get: (k) => (k === 'connection' ? { requestRejection: () => null } : null),
  webServer: { register(x) { routes[x.path] = x.handler; return () => {} } },
  tools: { register(x) { registered[x.name] = x; return () => {} } },
  agents: { list: () => [], get: () => null },
  effect: (cb, title) => { if (!title || !title.includes('挂载注入')) cb() },
  on: () => {},
  interval: () => {},
  llm: { async *stream() { throw Error('not allowed') } },
}
plugin.apply(ctx)

const remember = async (id, text, args = {}) => {
  const r = await registered.remember.execute({ text, ...args }, { agent: { session: { id: 'session-' + id, snapshotEvents: () => [] } } })
  if (!r || !r.ok) throw Error('remember 失败：' + JSON.stringify(r))
  await new Promise((r) => setTimeout(r, 5))
}

try {
  await remember('a', '蓝色海湾深处藏着宝藏', { scope: 'global', importance: 0.8 })
  await remember('b', '红色峡谷深处藏着宝藏', { scope: 'global', importance: 0.8 })
  await remember('c', '绿色平原深处藏着宝藏', { scope: 'global', importance: 0.8 })
  await remember('a', '紫色山谷里的私房话', { scope: 'session', importance: 0.5 })

  const 文 = (id) => (后端.loadStore('session-' + id).memories || []).map((m) => String(m.text || '')).join(' | ')
  const a文 = 文('a'), b文 = 文('b'), c文 = 文('c')
  验('A 能看到自己的全局 + 自己的会话记忆', a文.includes('蓝色海湾') && a文.includes('紫色山谷'), a文)
  验('A 看不到 B 的全局记忆', !a文.includes('红色峡谷'), a文)
  验('A 看不到无卡会话的全局记忆', !a文.includes('绿色平原'), a文)
  验('B 能看到自己的全局记忆', b文.includes('红色峡谷'), b文)
  验('B 看不到 A 的全局 / 会话记忆', !b文.includes('蓝色海湾') && !b文.includes('紫色山谷'), b文)
  验('B 看不到无卡会话的全局记忆', !b文.includes('绿色平原'), b文)
  验('无卡会话只看无归属的全局 + 自己的会话层', c文.includes('绿色平原') && !c文.includes('蓝色海湾') && !c文.includes('红色峡谷'), c文)

  const 全局全 = 后端.loadStore('全局').memories.map((m) => String(m.text || '')).join(' | ')
  验('合成库名（全局）是管理全量视图，不按卡筛', 全局全.includes('蓝色海湾') && 全局全.includes('红色峡谷') && 全局全.includes('绿色平原'), 全局全)

  const 条A = 后端.loadStore('session-a').memories.find((m) => String(m.text || '').includes('蓝色海湾'))
  验('写入时自动盖上了人设卡归属', Boolean(条A && 条A.人设卡 === 'card-A'), JSON.stringify(条A && { 人设卡: 条A.人设卡 }))

  const 找 = (id, 词) => 记忆.检索('session-' + id, { 词, 上限: 5, 半衰天: 14 }).map((x) => String(x.text || '')).join(' | ')
  const a找 = 找('a', '宝藏')
  const b找 = 找('b', '宝藏')
  const c找 = 找('c', '宝藏')
  验('检索 A 只想起自己的', a找.includes('蓝色海湾') && !a找.includes('红色峡谷') && !a找.includes('绿色平原'), a找)
  验('检索 B 只想起自己的', b找.includes('红色峡谷') && !b找.includes('蓝色海湾') && !b找.includes('绿色平原'), b找)
  验('检索无卡会话只想起无归属的', c找.includes('绿色平原') && !c找.includes('蓝色海湾') && !c找.includes('红色峡谷'), c找)

  // 联想：条目池也是按当前会话筛过的，不会摸到别的人设卡上
  const { 联想 } = await import(base + '联想.js')
  const 条A们 = 后端.loadStore('session-a').memories
  const 种子A = 条A们.find((m) => String(m.text || '').includes('蓝色海湾'))
  const 联 = 联想(条A们, [种子A], { 上限: 5, 门槛: 0.05, P: 0, 反差桥: false, 修复桥: false, 情绪桥: false })
  const 联文 = 联.map((x) => String(x.text || '')).join(' | ')
  验('联想只在同人设卡的条目里走', !联文.includes('红色峡谷') && !联文.includes('绿色平原'), 联文)

  // 工作区合并：不同卡的同文记忆不能因为去重被并成一条
  const 合 = 后端.合并工作区记忆([
    { 会话: 'a', 记忆: [{ id: 'w1', text: '同一句同文记忆', 人设卡: 'card-A' }] },
    { 会话: 'b', 记忆: [{ id: 'w2', text: '同一句同文记忆', 人设卡: 'card-B' }] },
  ])
  验('工作区合并按人设卡分开去重', 合.记忆.length === 2, String(合.记忆.length))
} catch (e) {
  fail++
  console.log('✗ 测试抛错：' + ((e && e.stack) || e))
}

console.log(fail ? ('✗ ' + fail + ' 项没过 / 通过 ' + pass) : ('全过 ' + pass + ' 项'))
process.exitCode = fail ? 1 : 0
