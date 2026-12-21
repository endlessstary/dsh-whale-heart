import './_isolated.mjs'
// 测试：换卡后的 DSH 上下文截断（2026-12-19）
//   · 换卡记录「待截断」→ 下一轮第一步（step===1）把 head system prompt 之外的可见节点整段换成起点标记；
//   · 轮中（step>1）不动；做完记「已完成」；失败记「失败」并在本轮注入兜底归属提示，下一轮重试。
import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'

const 家 = process.env.USERPROFILE
const dsh = path.join(家, '.dsh')
const emo = path.join(dsh, 'emotion-memory')
const fish = path.join(dsh, 'fish-memory')
for (const d of [emo, fish]) fs.mkdirSync(d, { recursive: true })
const 卡路径 = path.join(emo, '人设卡.json')
fs.writeFileSync(卡路径, JSON.stringify({ 卡: [{ id: 'A', 名: '甲鱼' }, { id: 'B', 名: '乙鱼' }], 绑定: { s1: 'A' }, 绑定版本: 0 }, null, 2), 'utf8')
const 换卡 = await import(new URL('../lib/换卡.js', import.meta.url).href)
const 绑定 = await import(new URL('../lib/人设绑定.js', import.meta.url).href)

const 前一步 = []
const ctx = {
  get: (k) => (k === 'connection' ? { requestRejection: () => null } : null),
  webServer: { register() { return () => {} } },
  tools: { register() { return () => {} } },
  agents: { list: () => [], get: () => null },
  effect: (cb, title) => { if (!title || !title.includes('挂载注入')) { try { cb() } catch { /* ignore */ } } },
  on: (ev, fn) => { if (ev === 'agent/pre-step') 前一步.push(fn); return () => {} },
  interval: () => {}, llm: { async *stream() { throw Error('not allowed') } },
}
const plugin = await import(new URL('../lib/index.js', import.meta.url).href)
plugin.apply(ctx)

let 过 = 0, 败 = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) { 过++; console.log('✓ ' + 名) } else { 败++; console.log('✗ ' + 名 + '  ' + 详情) } }

// 假会话：只实现截断用到的 append / eventAt / surface.nodes，并自己按 surfaceOp 维护可见面
function 造会话(sid) {
  const events = new Map()
  const nodes = [0, 1, 2, 3, 4]
  for (const s of nodes) events.set(s, { seq: s, type: s === 0 ? 'system/message' : s % 2 ? 'user/message' : 'assistant/message' })
  let 下一个 = 5
  const surface = { nodes, contentGeneration: 1 }
  const 追加 = []
  let 要炸 = false
  const session = {
    id: 'session-' + sid,
    surface,
    eventAt: (s) => events.get(s),
    append(type, data, opts) {
      if (要炸) throw new Error('故意让截断失败')
      const seq = 下一个++
      events.set(seq, { seq, type, data, surfaceOp: opts && opts.surfaceOp })
      const op = opts && opts.surfaceOp
      if (op && typeof op === 'object' && op.op === 'replace') {
        const i = surface.nodes.indexOf(op.startSeq)
        const j = surface.nodes.indexOf(op.endSeq)
        if (i < 0 || j < 0 || i > j) throw new Error('坏 replace')
        surface.nodes.splice(i, j - i + 1, seq)
        surface.contentGeneration += 1
      } else if (['system/message', 'user/message', 'assistant/message', 'tool/result'].includes(type)) {
        surface.nodes.push(seq)
      }
      追加.push({ seq, type, data, opts })
      return { seq }
    },
    追加,
    炸() { 要炸 = true },
    好了() { 要炸 = false },
  }
  return { session, events }
}

const 新消息 = () => ({ id: 'u-new', role: 'user', content: [{ type: 'text', text: '这一轮的新话' }], source: { kind: 'user' } })
const 跑 = async (session, step, turn = 2) => {
  let 收到 = null
  const payload = { agent: { session }, messages: [新消息()], turn, step, signal: new AbortController().signal }
  for (const h of 前一步) {
    收到 = await h(payload, async () => ({ kind: 'enter', messages: [新消息()] }))
  }
  return 收到
}
const 文 = (j) => ((j && j.messages) || []).flatMap((m) => (m.content || []).map((c) => c.text || '')).join('|')

try {
  验('挂上了 agent/pre-step（换卡截断）', 前一步.length >= 1, String(前一步.length))
  const r = 绑定.绑定卡(卡路径, { 会话: 's1', 卡: 'B', 模式: '封存' })
  验('换卡成功，记录截断待生效', Boolean(r.ok && 换卡.最新换卡记录(换卡.换卡记录文件(), 's1', 'dsh').记录.截断.状态 === '待'))

  const { session } = 造会话('s1')
  // 轮中（step=2）不动
  const d2 = await 跑(session, 2)
  验('step>1 不截断（等下一轮）', session.surface.nodes.join(',') === '0,1,2,3,4' && session.追加.length === 0 && 换卡.最新换卡记录(换卡.换卡记录文件(), 's1', 'dsh').记录.截断.状态 === '待', session.surface.nodes.join(','))
  验('step>1 照常返回本步消息', Boolean(d2 && d2.kind === 'enter' && d2.messages.length === 1 && 文(d2).includes('这一轮的新话')))

  // 下一轮第一步：截断
  const d1 = await 跑(session, 1, 3)
  const 追 = session.追加[0]
  验('step===1 做截断：一条 user/message + surfaceOp replace', Boolean(追 && 追.type === 'user/message' && 追.opts && 追.opts.surfaceOp && 追.opts.surfaceOp.op === 'replace'), JSON.stringify(追 && 追.opts))
  验('保留 head system prompt（从 node 1 开始遮、遮到最后一个）', Boolean(追 && 追.opts.surfaceOp.startSeq === 1 && 追.opts.surfaceOp.endSeq === 4 && 追.opts.sourceEventSeqs.join(',') === '1,2,3,4'), JSON.stringify(追 && 追.opts))
  验('可见面变成 [head, 起点标记]', session.surface.nodes.length === 2 && session.surface.nodes[0] === 0 && session.surface.nodes[1] === 追.seq, session.surface.nodes.join(','))
  验('起点标记写明旧卡 / 新卡 / 不属于当前人设卡 / 已从模型可见上下文移除', 文({ messages: [追.data] }).includes('【换卡起点】') && 文({ messages: [追.data] }).includes('甲鱼') && 文({ messages: [追.data] }).includes('乙鱼') && 文({ messages: [追.data] }).includes('不属于当前人设卡') && 文({ messages: [追.data] }).includes('从模型可见的上下文里移除'), 文({ messages: [追.data] }))
  验('本轮的新消息照常交给模型（排在起点标记之后）', Boolean(d1 && d1.kind === 'enter' && d1.messages.length === 1 && 文(d1).includes('这一轮的新话') && !文(d1).includes('【换卡提示】')))
  const 记成 = 换卡.最新换卡记录(换卡.换卡记录文件(), 's1', 'dsh').记录
  验('截断记录改成已完成、带标记 seq', Boolean(记成.截断.状态 === '已完成' && 记成.截断.标记seq === 追.seq && 记成.截断.于), JSON.stringify(记成.截断))

  // 再做一次 step1：没有待截断，不再动
  const 前长 = session.追加.length
  await 跑(session, 1, 4)
  验('没有待截断时不再截断', session.追加.length === 前长)

  // 失败路径：再换一次卡（B→A），让 append 抛错
  const r2 = 绑定.绑定卡(卡路径, { 会话: 's1', 卡: 'A', 模式: '封存' })
  验('再次换卡记录截断待生效', Boolean(r2.ok && 换卡.最新换卡记录(换卡.换卡记录文件(), 's1', 'dsh').记录.截断.状态 === '待'))
  const 前节点 = session.surface.nodes.join(',')
  session.炸()
  const dFail = await 跑(session, 1, 5)
  验('截断失败：暂停本轮（reject），不把旧上下文放给模型', Boolean(dFail && dFail.kind === 'reject'), JSON.stringify(dFail && { kind: dFail.kind }))
  验('截断失败：可见面没被弄坏', session.surface.nodes.join(',') === 前节点, session.surface.nodes.join(','))
  const 记败 = 换卡.最新换卡记录(换卡.换卡记录文件(), 's1', 'dsh').记录
  验('截断失败：记录状态失败 + 错因', Boolean(记败.截断.状态 === '失败' && String(记败.截断.错 || '').includes('故意让截断失败')), JSON.stringify(记败.截断))
  验('截断失败：写进了 diag.log', fs.readFileSync(path.join(emo, 'diag.log'), 'utf8').includes('换卡截断失败'))
  const 边败 = 换卡.读换卡边界('s1', 'dsh')
  验('截断失败：每会话边界仍标待截断（下一轮重试）', Boolean(边败.ok && 边败.边界 && 边败.边界.待截断 === true))

  // 下一轮重试（失败也按待截断重试）
  session.好了()
  const dRetry = await 跑(session, 1, 6)
  验('失败后下一轮自动重试：截断做成、记录已完成、本轮正常放行', Boolean(换卡.最新换卡记录(换卡.换卡记录文件(), 's1', 'dsh').记录.截断.状态 === '已完成' && session.surface.nodes.length === 2 && dRetry && dRetry.kind === 'enter' && dRetry.messages.length === 1 && !文(dRetry).includes('【换卡提示】')), JSON.stringify({ 节点: session.surface.nodes, kind: dRetry && dRetry.kind }))
} catch (e) {
  败++
  console.log('✗ 测试抛错：' + ((e && e.stack) || e))
}

console.log(败 ? ('✗ ' + 败 + ' 项没过 / 通过 ' + 过) : ('全过 ' + 过 + ' 项'))
process.exitCode = 败 ? 1 : 0
