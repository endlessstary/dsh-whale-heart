// 测试：人设卡管理（2026-12-17）——软删留档、恢复与口令冲突、清空卡记忆、彻底删除
import './_isolated.mjs'
import fs from 'node:fs'
import path from 'node:path'

const base = new URL('../lib/', import.meta.url).href
const 后端 = await import(base + '记忆后端.js')
const 层 = await import(base + '层.mjs')
const plugin = await import(base + 'index.js')

let pass = 0
let fail = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) pass++; else { fail++; console.log('✗ ' + 名 + '  ' + 详情) } }

const routes = {}
const ctx = {
  get: (k) => (k === 'connection' ? { requestRejection: () => null } : null),
  webServer: { register(x) { routes[x.path] = x.handler; return () => {} } },
  tools: { register() { return () => {} } },
  agents: { list: () => [], get: () => null },
  effect: (cb, title) => { if (!title || !title.includes('挂载注入')) cb() },
  on: () => {},
  interval: () => {},
  llm: { async *stream() { throw Error('not allowed') } },
}
plugin.apply(ctx)

const call = async (method, body, query = '') => {
  let code = 0
  let out = ''
  const pathUrl = '/dsh-whale-heart/persona' + query
  const req = method === 'POST'
    ? new Request('http://127.0.0.1:3080' + pathUrl, {
        method: 'POST', headers: { 'content-type': 'application/json', origin: 'http://127.0.0.1:3080' },
        body: JSON.stringify(body || {}),
      })
    : { method: 'GET', url: pathUrl, headers: { origin: 'http://127.0.0.1:3080' } }
  await routes['/dsh-whale-heart/persona'](req, { writeHead(c) { code = c }, end(x) { out = String(x || '') } })
  let j = null
  try { j = JSON.parse(out) } catch { /* 留空 */ }
  return { code, j, out }
}
const 找卡 = (j, id) => ((j && j.j && j.j.库 && j.j.库.卡) || []).find((c) => c.id === id) || null

try {
  // 建一张卡并绑到 session-a
  const 新 = await call('POST', { 动作: '新建', 会话: 'a', 名: '小鱼卡' })
  const p1 = 新.j && 新.j.新卡
  验('新建人设卡并绑定', Boolean(p1 && 新.j.库.绑定.a === p1), 新.out.slice(0, 120))

  // 在这张卡名下写一条全局记忆（归属由 saveStore 自动盖）
  const d = 后端.loadStore('session-a')
  d.memories.push({
    id: 'm-test-1', text: '旧卡名下的全局记忆', at: new Date().toISOString(), createdAt: new Date().toISOString(),
    category: 'event', importance: 0.5, tags: [], source: '测试', related: [],
  })
  d[层.层标].长.add('m-test-1')
  后端.saveStore('session-a', d)
  const 条 = 后端.loadStore('全局').memories.find((m) => m.id === 'm-test-1')
  验('记忆自动盖上了这张卡的归属', Boolean(条 && 条.人设卡 === p1), JSON.stringify(条 && { 人设卡: 条.人设卡 }))

  // 软删：卡还在卡库里，绑定摘掉，记忆还在库里
  const 删 = await call('POST', { 动作: '删卡', 卡: p1 })
  const 删后卡 = 找卡(删, p1)
  验('删卡变成软删（卡还在、带删除时间）', Boolean(删后卡 && 删后卡.删除于), 删.out.slice(0, 160))
  验('删卡时摘掉会话绑定', Boolean(删.j && 删.j.ok && 删.j.库.绑定.a === undefined), 删.out.slice(0, 160))
  验('软删后记忆还在全局库里', Boolean(后端.loadStore('全局').memories.find((m) => m.id === 'm-test-1')))

  // 已删卡可新建同名卡（不自动认领）
  const 新2 = await call('POST', { 动作: '新建', 会话: 'a', 名: '小鱼卡' })
  const p2 = 新2.j && 新2.j.新卡
  验('已删卡同名可以新建，拿到新 id', Boolean(p2 && p2 !== p1), 新2.out.slice(0, 160))
  验('新同名卡看不到旧卡记忆', !后端.loadStore('session-a').memories.some((m) => m.id === 'm-test-1'))

  // 会话还被新卡占着时恢复旧卡：同名冲突（先改名）再试
  const 恢复撞 = await call('POST', { 动作: '恢复卡', 卡: p1 })
  验('同名现役卡还在时恢复被拦下', Boolean(恢复撞.j && 恢复撞.j.ok === false), 恢复撞.out.slice(0, 120))
  await call('POST', { 动作: '保存', 卡: p2, 字段: { 名: '小鱼卡2' } })
  // 把会话摘空，再恢复旧卡：默认只恢复卡、不抢回会话（列出候选），勾选后才按换卡流程接回
  await call('POST', { 动作: '绑定', 会话: 'a', 卡: '' })
  const 恢复 = await call('POST', { 动作: '恢复卡', 卡: p1 })
  验('恢复旧卡成功并沿用原 id', Boolean(恢复.j && 恢复.j.ok && 找卡(恢复, p1) && !找卡(恢复, p1).删除于 && 找卡(恢复, p1).名 === '小鱼卡'), 恢复.out.slice(0, 200))
  验('默认只恢复卡，不抢回会话，列出可接回的候选（原绑定）', Boolean(恢复.j && 恢复.j.库.绑定.a !== p1 && Array.isArray(恢复.j.候选) && 恢复.j.候选.includes('a') && Array.isArray(恢复.j.接回) && 恢复.j.接回.length === 0), 恢复.out.slice(0, 260))
  const 接回 = await call('POST', { 动作: '接回会话', 卡: p1, 会话们: ['a'] })
  验('接回勾选的空会话：按换卡流程绑回', Boolean(接回.j && 接回.j.ok && 接回.j.库.绑定.a === p1 && Array.isArray(接回.j.接回) && 接回.j.接回.includes('a')), 接回.out.slice(0, 200))
  验('接回后旧卡记忆重新看得见', 后端.loadStore('session-a').memories.some((m) => m.id === 'm-test-1'))

  // 清空卡记忆：活着 → 已删，不销毁
  const 清 = await call('POST', { 动作: '清空卡记忆', 卡: p1 })
  验('清空卡记忆成功并报条数', Boolean(清.j && 清.j.ok && 清.j.清了 >= 1), 清.out.slice(0, 160))
  验('清空后全局活着里没有、已删里有', !后端.loadStore('全局').memories.some((m) => m.id === 'm-test-1') && 后端.loadStore('全局').deleted.some((m) => m.id === 'm-test-1'))
  const g = await call('GET')
  const c1 = g.j && g.j.计数 && g.j.计数[p1]
  验('GET 带上每张卡的记忆计数', Boolean(c1 && c1.在 === 0 && c1.删 >= 1), JSON.stringify(c1))

  // 没软删的卡不能彻底删
  const 直彻 = await call('POST', { 动作: '彻底删卡', 卡: p1 })
  验('现役卡不能直接彻底删', Boolean(直彻.j && 直彻.j.ok === false), 直彻.out.slice(0, 120))

  // 软删 → 彻底删（卡 + 名下全部记忆）
  await call('POST', { 动作: '删卡', 卡: p1 })
  const 彻 = await call('POST', { 动作: '彻底删卡', 卡: p1 })
  验('彻底删卡成功', Boolean(彻.j && 彻.j.ok && !找卡(彻, p1)), 彻.out.slice(0, 160))
  const 全局原 = JSON.parse(fs.readFileSync(path.join(process.env.USERPROFILE, '.dsh', 'fish-memory', '全局.json'), 'utf8'))
  验('彻底删后记忆（含已删）都清掉', !(全局原.memories || []).some((m) => m.id === 'm-test-1') && !(全局原.deleted || []).some((m) => m.id === 'm-test-1'))
} catch (e) {
  fail++
  console.log('✗ 测试抛错：' + ((e && e.stack) || e))
}

console.log(fail ? ('✗ ' + fail + ' 项没过 / 通过 ' + pass) : ('全过 ' + pass + ' 项'))
process.exitCode = fail ? 1 : 0
