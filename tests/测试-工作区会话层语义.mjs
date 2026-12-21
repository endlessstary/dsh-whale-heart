// 测试：工作区模式下 scope=session 的语义（2026-12-18 第二项）
//   决定：保留 DSH「按工作区」的共享语义——会话层 / 区域层都落在同项目共用库里，
//   同项目同人设卡的会话彼此看得到、不同人设卡始终隔离；要单会话私有，在主库切回「按会话」模式。
//   另核对 remember 的工具说明写明了这一点。
import './_isolated.mjs'
import fs from 'node:fs'
import path from 'node:path'

const 家 = process.env.USERPROFILE
const dsh = process.env.DSH_HOME
const emo = path.join(dsh, 'emotion-memory')
const fish = path.join(dsh, 'fish-memory')
const ws名 = '--D-work-shared--'
for (const d of [
  emo, fish,
  path.join(dsh, 'sessions', ws名, 'session-a'),
  path.join(dsh, 'sessions', ws名, 'session-b'),
  path.join(dsh, 'sessions', ws名, 'session-c'),
]) fs.mkdirSync(d, { recursive: true })

fs.writeFileSync(path.join(emo, '人设卡.json'), JSON.stringify({
  卡: [{ id: 'A', 名: '甲' }, { id: 'B', 名: '乙' }],
  绑定: { a: 'A', b: 'A', c: 'B' },
}, null, 2), 'utf8')
fs.writeFileSync(path.join(dsh, 'fish-memory-config.json'), JSON.stringify({ 模式: 'workspace' }), 'utf8')
fs.writeFileSync(path.join(emo, 'config.json'), JSON.stringify({ 记忆门槛: 0.05, 一次想起几条: 3 }), 'utf8')

const 后端 = await import(new URL('../lib/记忆后端.js', import.meta.url).href)
const plugin = await import(new URL('../lib/index.js', import.meta.url).href)

let pass = 0, fail = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) pass++; else { fail++; console.log('✗ ' + 名 + '  ' + 详情) } }

const tools = {}
const ctx = {
  get: (k) => (k === 'connection' ? { requestRejection: () => null } : null),
  webServer: { register() { return () => {} } },
  tools: { register(x) { tools[x.name] = x; return () => {} } },
  agents: { list: () => [], get: () => null },
  effect: (cb, title) => { if (!title || !title.includes('挂载注入')) cb() },
  on: () => {}, interval: () => {},
  llm: { async *stream() { throw Error('not allowed') } },
}
plugin.apply(ctx)

const 记得 = tools.remember
const 跑记 = (sid, args) => 记得.execute(args, { agent: { session: { id: 'session-' + sid, snapshotEvents: () => [] } } })
const 库文本 = (sid) => {
  try { return (后端.loadStore('session-' + sid, true).memories || []).map((m) => String(m.text || '')).join(' | ') }
  catch (e) { return 'ERR:' + ((e && e.message) || e) }
}
const 文里有 = (sid, s) => 库文本(sid).includes(s)

try {
  验('读模式认到 workspace', 后端.__测试.读模式() === 'workspace')
  const 路径A = 后端.库路径('session-a'), 路径B = 后端.库路径('session-b')
  验('工作区模式：同工作区两个会话指向同一个共用库', 路径A === 路径B && path.basename(路径A).includes('ws_' + ws名), JSON.stringify({ 路径A, 路径B }))

  const 说明 = String((记得 && 记得.description) || '')
  const 参数说明 = JSON.stringify((记得 && 记得.parameters) || {})
  验('remember 工具说明写明：工作区模式下会话层与同项目同人设卡共享', (说明 + 参数说明).includes('工作区模式') && (说明 + 参数说明).includes('按会话'), (说明 + 参数说明).slice(0, 220))

  // ① 工作区模式：默认 scope（会话层）写进共用库
  const r1 = await 跑记('a', { text: '工作区模式下的默认会话层：橘色雨伞', importance: 0.5 })
  验('工作区模式：默认 scope 记得成功', Boolean(r1 && r1.ok), JSON.stringify(r1))
  const 共用 = JSON.parse(fs.readFileSync(路径A, 'utf8'))
  const 条1 = (共用.memories || []).find((m) => String(m.text || '').includes('橘色雨伞'))
  验('默认 scope 的条目落在工作区共用库里，挂在甲卡名下', Boolean(条1 && 条1.人设卡 === 'A'), JSON.stringify(条1 && { 人设卡: 条1.人设卡 }))
  验('同工作区同人设卡的另一会话看得到', 文里有('b', '橘色雨伞'), 库文本('b'))
  验('同工作区不同人设卡的会话看不到', !文里有('c', '橘色雨伞'), 库文本('c'))

  // ② 工作区模式里显式 scope=region 也落在同一个共用库（同项目同卡共用）
  const r2 = await 跑记('a', { text: '工作区模式下的区域层：紫色风铃', importance: 0.5, scope: 'region' })
  验('工作区模式：scope=region 也记得成功、落在同一个共用库', Boolean(r2 && r2.ok) && JSON.parse(fs.readFileSync(路径A, 'utf8')).memories.some((m) => String(m.text || '').includes('紫色风铃')), JSON.stringify(r2))
  验('region 那条同工作区同卡也看得到', 文里有('b', '紫色风铃'), 库文本('b'))

  // ③ 切回按会话：默认 scope 恢复成只属于这间会话
  fs.writeFileSync(path.join(dsh, 'fish-memory-config.json'), JSON.stringify({ 模式: 'session' }), 'utf8')
  验('切回按会话模式', 后端.__测试.读模式() === 'session')
  const r3 = await 跑记('a', { text: '会话模式下的默认会话层：蓝色钥匙扣', importance: 0.5 })
  验('按会话模式：默认 scope 记得成功', Boolean(r3 && r3.ok), JSON.stringify(r3))
  验('按会话模式：本会话看得到，同卡另一会话看不到', 文里有('a', '蓝色钥匙扣') && !文里有('b', '蓝色钥匙扣'), JSON.stringify({ a: 库文本('a'), b: 库文本('b') }))
} catch (e) {
  fail++
  console.log('✗ 测试抛错：' + ((e && e.stack) || e))
}

console.log(fail ? ('✗ ' + fail + ' 项没过 / 通过 ' + pass) : ('全过 ' + pass + ' 项'))
process.exitCode = fail ? 1 : 0
