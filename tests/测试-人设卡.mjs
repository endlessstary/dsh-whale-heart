// 测试：人设卡（2026-12-17）——卡库整理 / 会话绑定 / 四段拼文本 / 管理接口 / prompt 段
import './_isolated.mjs'
import fs from 'node:fs'
import path from 'node:path'

const base = new URL('../lib/', import.meta.url).href
const 人设 = await import(base + '人设卡.js')
const plugin = await import(base + 'index.js')

let pass = 0
let fail = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) pass++; else { fail++; console.log('✗ ' + 名 + '  ' + 详情) } }

// ── 纯函数 ──
{
  const 空 = 人设.空人设库()
  验('空库拼不出文本', 人设.人设文本(空, 'a') === '')
  const 库 = 人设.规范化人设库({
    卡: [
      { id: 'c1', 名: ' 小鱼 ', 她是谁: ' 我是小鱼 ', 她是什么样的鱼: '爱吐泡泡', 她会如何说话: '软软的', 补充: '   ' },
      { id: 'c1', 名: '重号' },
      { id: 'c2', 名: '' },
    ],
    绑定: { 'session-a': 'c1', b: 'c2', c: '没有这张卡' },
  })
  验('丢弃重复 id', 库.卡.length === 2, String(库.卡.length))
  验('空名字有兜底', 库.卡[1].名 === '没起名的人设卡', 库.卡[1].名)
  验('绑定去掉 session- 前缀', 库.绑定.a === 'c1' && 库.绑定.b === 'c2', JSON.stringify(库.绑定))
  验('绑定丢坏卡', 库.绑定.c === undefined)
  const 文 = 人设.人设文本(库, 'session-a')
  验('四段拼出、空段不出现', 文.includes('【人设卡：小鱼】') && 文.includes('她是谁：\n我是小鱼') && 文.includes('她会如何说话：\n软软的') && !文.includes('补充：'), 文)
  验('没绑卡的会话是空', 人设.人设文本(库, 'c') === '')
  const id1 = 人设.新卡id(库.卡)
  验('新卡 id 不撞', id1 !== 'c1' && id1 !== 'c2')
  const 名 = 人设.唯一卡名([{ 名: '新的人设卡' }], '')
  验('默认卡名不撞', 名 === '新的人设卡 2', 名)
  const 卡名撞 = 人设.校验卡名([{ id: 'c1', 名: '小鱼' }], '小鱼', 'c2')
  验('卡名撞了拦下', 卡名撞.ok === false)
}

// ── 接口 + 提示词段 ──
const routes = {}
const 段们 = {}
const 造agent = (id) => ({
  session: { id: 'session-' + id },
  ctx: {
    on() {},
    tools: { register() { return () => {} } },
    systemPrompt: {
      context() { return () => {} },
      section(s) { (段们[id] = 段们[id] || []).push(s); return () => {} },
    },
  },
})
const agents = [造agent('a'), 造agent('b')]
const ctx = {
  get: (k) => (k === 'connection' ? { requestRejection: () => null } : null),
  webServer: { register(x) { routes[x.path] = x.handler; return () => {} } },
  tools: { register() { return () => {} } },
  agents: { list: () => agents, get: (id) => agents.find((x) => x.session.id === id) || null },
  effect: (cb, title) => { if (!title || !title.includes('挂载注入')) cb() },
  on: () => {},
  interval: () => {},
  llm: { async *stream() { throw Error('not allowed') } },
}
plugin.apply(ctx)

const 段A = (段们.a || []).find((s) => s.name === 'dsh-whale-heart:persona-card')
const 段B = (段们.b || []).find((s) => s.name === 'dsh-whale-heart:persona-card')
验('agent 作用域注册了人设卡段', Boolean(段A && 段B))
验('段名、顺序、不插值', Boolean(段A && 段A.order === 1 && 段A.interpolate === false))
验('没绑卡时段是空的', Boolean(段A) && 段A.text() === '')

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

const 初始 = await call('GET', null, '?session=a')
验('GET 读卡库', Boolean(初始.j && 初始.j.ok === true && Array.isArray(初始.j.库.卡)))
const 新建 = await call('POST', { 动作: '新建', 会话: 'a' })
const 新id = 新建.j && 新建.j.新卡
验('新建并自动绑定本会话', Boolean(新建.j && 新建.j.ok === true && 新id && 新建.j.库.绑定.a === 新id), 新建.out.slice(0, 120))
验('新建后 A 段能拿到卡文本（空卡先不出）', 段A.text() === '')
await call('POST', { 动作: '保存', 卡: 新id, 字段: { 名: '小鱼', 她是谁: '我是小鱼', 她会如何说话: '咕噜咕噜' } })
const 文A = 段A.text()
验('保存后 A 段带出卡文', 文A.includes('【人设卡：小鱼】') && 文A.includes('我是小鱼') && 文A.includes('咕噜咕噜'), 文A)
验('B 还没绑卡，段仍空', 段B.text() === '')
const 绑 = await call('POST', { 动作: '绑定', 会话: 'b', 卡: 新id })
验('同卡绑到 B', Boolean(绑.j && 绑.j.ok === true && 绑.j.库.绑定.b === 新id && 段B.text().includes('我是小鱼')))
await call('POST', { 动作: '绑定', 会话: 'b', 卡: '' })
验('B 解绑后段空', 段B.text() === '')
const 空名 = await call('POST', { 动作: '保存', 卡: 新id, 字段: { 名: ' ' } })
验('空卡名被拦下', Boolean(空名.j && 空名.j.ok === false), 空名.out.slice(0, 100))
const 删 = await call('POST', { 动作: '删卡', 卡: 新id })
const 删后卡 = 删.j && 删.j.库.卡.find((x) => x.id === 新id)
验('删卡后绑定清掉、卡片进已删档案、段空', Boolean(删.j && 删.j.ok === true && 删后卡 && 删后卡.删除于 && Object.keys(删.j.库.绑定).length === 0 && 段A.text() === ''), 删.out.slice(0, 160))
const 文件 = path.join(process.env.USERPROFILE, '.dsh', 'emotion-memory', '人设卡.json')
验('人设卡文件写出来了', fs.existsSync(文件))
const 坏 = await call('POST', { 动作: '瞎写' })
验('不认识的动作报错', Boolean(坏.j && 坏.j.ok === false))

console.log(fail ? ('✗ ' + fail + ' 项没过 / 通过 ' + pass) : ('全过 ' + pass + ' 项'))
process.exitCode = fail ? 1 : 0
