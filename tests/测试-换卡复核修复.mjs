import './_isolated.mjs'
// 测试：GPT 换卡专项复核修复（2026-12-19）
//   覆盖：旧卡未落盘事件按旧卡归属收尾 / 无卡老条继承去重 / 已归属空卡不跨查 /
//         删卡走封存与截断边界 / 恢复卡默认不抢会话、勾选后按换卡流程接回 / 外部三档换卡提示 / 判定边界。
import fs from 'node:fs'
import path from 'node:path'

const 家 = process.env.USERPROFILE
const dsh = path.join(家, '.dsh')
const emo = path.join(dsh, 'emotion-memory')
const fish = path.join(dsh, 'fish-memory')
for (const d of [emo, fish]) fs.mkdirSync(d, { recursive: true })
const 卡路径 = path.join(emo, '人设卡.json')
const 写j = (p, j) => fs.writeFileSync(p, JSON.stringify(j, null, 2), 'utf8')
const 读j = (p) => JSON.parse(fs.readFileSync(p, 'utf8'))
const 写卡 = (绑定) => 写j(卡路径, {
  卡: [
    { id: 'A', 名: '甲鱼', 她是谁: '甲是海星', 她是什么样的鱼: '爱吐泡泡', 她会如何说话: '咕噜', 补充: '' },
    { id: 'B', 名: '乙鱼', 她是谁: '乙是海胆', 她是什么样的鱼: '爱滚沙子', 她会如何说话: '嗯嗯', 补充: '' },
  ],
  绑定, 绑定版本: 0,
})
写卡({ s1: 'A', s2: 'A', s3: 'A', s4: 'A', s5: 'A', s6: 'A', s9: 'A' })
写j(path.join(dsh, 'fish-memory-config.json'), { 模式: 'session' })
写j(path.join(emo, 'config.json'), { 记忆门槛: 0.05 })

const 换卡 = await import(new URL('../lib/换卡.js', import.meta.url).href)
const 绑定 = await import(new URL('../lib/人设绑定.js', import.meta.url).href)
const 后端 = await import(new URL('../lib/记忆后端.js', import.meta.url).href)
const 判官 = await import(new URL('../lib/judge.js', import.meta.url).href)
const 人设 = await import(new URL('../lib/人设卡.js', import.meta.url).href)

// 起插件（stub）：注册换卡前收尾钩子与 pre-step
const agentList = []
const ctx = {
  get: (k) => (k === 'connection' ? { requestRejection: () => null } : null),
  webServer: { register() { return () => {} } }, tools: { register() { return () => {} } },
  agents: { list: () => agentList, get: () => null },
  effect: (cb, title) => { if (title && title.includes('换卡上下文截断')) { try { cb() } catch { /* ignore */ } } },
  on: () => () => {}, interval: () => {}, llm: { async *stream() { throw Error('offline') } },
}
const 插件 = await import(new URL('../lib/index.js', import.meta.url).href)
插件.apply(ctx)

let 过 = 0, 败 = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) { 过++; console.log('✓ ' + 名) } else { 败++; console.log('✗ ' + 名 + '  ' + 详情) } }
const 场 = (k) => path.join(fish, 'session-' + k + '.json')
const 库 = (memories, deleted = []) => ({ version: 2, policy: {}, traces: [], deleted, memories })
const 条 = (id, text, 人设卡, opts = {}) => ({ id, text, at: new Date().toISOString(), importance: 0.8, ...(人设卡 !== undefined ? { 人设卡 } : {}), ...opts })
const 事件 = await import(new URL('../lib/事件.js', import.meta.url).href)

try {
  // ① 换卡前收尾：无归属卡 ID 的待补记 / 事件缓冲按旧卡 A 落盘，乙看不见
  const 状态文件 = path.join(emo, 'state.json')
  const since = Date.now() - 3600000
  const state = {
    待补记: [{ text: '甲没能写入的海底城堡', importance: 0.8, 场: 'pA', ref: { session: 'session-s1', seq: 1, at: since }, 起: since, 末: since }],
  }
  事件.记事件(state, { 理由: '甲遇到了水晶鱼群', 分量: 0.91, 置信: 95, now: since, ref: { session: 'session-s1', seq: 2 } })
  写j(状态文件, { sessions: { s1: state } })
  const 换1 = 绑定.绑定卡(卡路径, { 会话: 's1', 卡: 'B', 模式: '封存' })
  验('换卡前收尾成功：旧卡待补记 / 事件缓冲按旧卡归属写入', Boolean(换1.ok && 换1.封存条数 === 2), JSON.stringify({ ok: 换1.ok, e: 换1.error, 封: 换1.封存条数 }))
  const 盘1 = 读j(场('s1'))
  const 甲条 = 盘1.memories.filter((m) => m.人设卡 === 'A').map((m) => m.text)
  验('两条都在甲名下（不是乙）', 甲条.some((t) => t.includes('海底城堡')) && 甲条.some((t) => t.includes('水晶鱼群')) && !盘1.memories.some((m) => m.人设卡 === 'B'), JSON.stringify(甲条))
  const 乙看 = 后端.loadStore('session-s1').memories
  验('乙的可见库里看不到这两条', !乙看.some((m) => m.text.includes('海底城堡') || m.text.includes('水晶鱼群')), 乙看.map((m) => m.text).join('|'))
  const 状后 = 读j(状态文件).sessions.s1
  验('旧卡待补记清空、事件缓冲换新、上一场清掉', Array.isArray(状后.待补记) && 状后.待补记.length === 0 && (!状后.事件缓冲 || !(状后.事件缓冲.条们 || []).length) && !状后.上场场)

  // ② 无卡老条继承：目标已有条要按「封存盖章后的列表」算，避免自己判自己重复
  写j(场('s2'), 库([条('legacy1', '无卡老条一：海底隧道', undefined), 条('legacy2', '无卡老条二：珊瑚钟楼', undefined, { 链: [{ id: 'legacy1', 强: 1, 源: '联想', 次: 1, at: 1 }] })]))
  const 换2 = 绑定.绑定卡(卡路径, { 会话: 's2', 卡: 'B', 模式: '继承' })
  const 盘2 = 读j(场('s2'))
  const 副s2 = 盘2.memories.filter((m) => m.人设卡 === 'B')
  验('无卡老条两条都继承到乙（不被自己判重复）', Boolean(换2.ok && 换2.继承条数 === 2 && 副s2.length === 2 && (换2.继承跳过 || []).length === 0), JSON.stringify({ 继承: 换2.继承条数, 跳过: 换2.继承跳过 }))
  const 副链接 = 副s2.every((m) => (m.链 || []).every((t) => 副s2.some((x) => x.id === t.id)))
  验('继承后链只指向乙能看的副本', 副链接 && 副s2.some((m) => (m.链 || []).length === 1), JSON.stringify(副s2.map((m) => m.链)))

  // ③ 已归属的无卡老条不跟着同卡会话跨查
  写j(场('s4'), 库([条('sealedNone', '已归无卡的老条：鹅卵石', '', { 已归属: true })]))
  写j(场('s3'), 库([条('s3own', '甲会话自己的事', 'A')]))
  const 跨 = 后端.同卡会话层('session-s3')
  验('明确归成无卡的条不会被同卡别的会话跨查到', !跨.some((m) => m.id === 'sealedNone'), 跨.map((m) => m.id).join(','))

  // ④ 删卡：原绑定会话走封存 + 记录待截断；恢复卡默认不抢回会话，勾选后按换卡流程接回
  写j(场('s4'), 库([]))
  const 删 = 绑定.删卡(卡路径, { 卡: 'B' })
  验('删卡成功并摘掉原绑定', Boolean(删.ok && !读j(卡路径).绑定.s2), JSON.stringify({ ok: 删.ok, e: 删.error }))
  const 删记 = 换卡.最新换卡记录(换卡.换卡记录文件(), 's2', 'dsh')
  验('删卡给原绑定会话留下待截断的换卡记录（B→无卡）', Boolean(删记.ok && 删记.记录 && 删记.记录.到 === '' && 删记.记录.截断.状态 === '待'), JSON.stringify(删记.记录))
  const 删边 = 换卡.读换卡边界('s2', 'dsh')
  验('删卡写了每会话待截断边界（卡id 空）', Boolean(删边.ok && 删边.边界 && 删边.边界.待截断 === true && 删边.边界.卡id === ''))
  const 恢复 = 绑定.恢复卡(卡路径, { 卡: 'B' }, { 预期版本: 读j(卡路径).绑定版本 })
  验('默认只恢复卡，不抢回会话；候选里列出原绑定会话', Boolean(恢复.ok && !读j(卡路径).绑定.s2 && Array.isArray(恢复.候选) && 恢复.候选.includes('s2') && (恢复.接回 || []).length === 0), JSON.stringify({ ok: 恢复.ok, e: 恢复.error, 候选: 恢复.候选 }))
  const 接回 = 绑定.接回会话(卡路径, { 卡: 'B', 会话们: ['s2'] })
  验('勾选接回：按换卡流程绑回 B、产生新换卡记录与待截断边界', Boolean(接回.ok && 读j(卡路径).绑定.s2 === 'B' && 换卡.最新换卡记录(换卡.换卡记录文件(), 's2', 'dsh').记录.到 === 'B' && 换卡.读换卡边界('s2', 'dsh').边界?.待截断 === true), JSON.stringify({ ok: 接回.ok, 接回: 接回.接回, e: 接回.error }))

  // ⑤ 外部三档提示：第一轮完整人设 + 换卡说明，二三轮短提醒，之后一句标记；同轮重复不消耗档位
  const 记外 = 换卡.记换卡记录(换卡.换卡记录文件(), { 会话: 'codex:thr-1', 宿主: 'codex', 从: 'A', 到: 'B', 模式: '继承', 继承条数: 1, 版本: 9 })
  验('记一条外部换卡记录', 记外.ok)
  const d1 = 换卡.取换卡提示档('codex:thr-1', 'codex', { 轮次: 't1' })
  const d1b = 换卡.取换卡提示档('codex:thr-1', 'codex', { 轮次: 't1' })
  const d2 = 换卡.取换卡提示档('codex:thr-1', 'codex', { 轮次: 't2' })
  const d3 = 换卡.取换卡提示档('codex:thr-1', 'codex', { 轮次: 't3' })
  const d4 = 换卡.取换卡提示档('codex:thr-1', 'codex', { 轮次: 't4' })
  验('第一轮：完整新人设 + 换卡说明 + 继承方式', d1.档 === 1 && d1.文本.includes('【换卡提示】') && d1.文本.includes('【人设卡：乙鱼】') && d1.文本.includes('甲是海星') === false && d1.文本.includes('乙是海胆') && d1.文本.includes('继承') && d1.文本.includes('乙是海胆'), d1.文本.slice(0, 220))
  验('同一轮重复提交不消耗档位', d1b.档 === 1 && d1b.文本 === d1.文本)
  验('第二、三轮：简短身份和归属提醒（不再贴完整人设）', d2.档 === 2 && d3.档 === 3 && d2.文本.includes('当前人设是「乙鱼」') && !d2.文本.includes('【人设卡：乙鱼】') && !d3.文本.includes('乙是海胆'))
  验('之后：一句身份标记', d4.档 === 4 && d4.文本.includes('当前人设：「乙鱼」') && d4.文本.length < d2.文本.length + 20, d4.文本)

  // ⑥ 判定边界：换卡起点之前的事件不交给判定；起点只认本插件来源的起点消息
  const 事件们 = [
    { seq: 0, type: 'system/message', data: { message: { role: 'system', content: [{ type: 'text', text: '头' }] } } },
    { seq: 1, type: 'user/message', data: { role: 'user', content: [{ type: 'text', text: '甲的旧暗号为朱红贝壳' }], source: { kind: 'user' } } },
    { seq: 2, type: 'assistant/message', data: { message: { role: 'assistant', content: [{ type: 'text', text: '记住了朱红贝壳' }] } } },
    { seq: 3, type: 'user/message', data: { role: 'user', content: [{ type: 'text', text: '【换卡起点】本会话从甲换到了乙。' }], source: { kind: 'plugin', plugin: 'dsh-whale-heart' } } },
    { seq: 4, type: 'user/message', data: { role: 'user', content: [{ type: 'text', text: '乙要吃苹果吗' }], source: { kind: 'user' } } },
    { seq: 5, type: 'assistant/message', data: { message: { role: 'assistant', content: [{ type: 'text', text: '我吃苹果' }] } } },
  ]
  let 发给判定 = ''
  const 假会话 = { id: 'session-j1', surface: { nodes: [0, 3, 4, 5] }, snapshotEvents: () => 事件们 }
  const 假agent = { session: 假会话, options: { provider: 'stub', model: 'stub' } }
  const 假ctx = { llm: { async *stream(req) { 发给判定 = req.messages[0].content[0].text; yield { type: 'text-delta', text: '{}' } } } }
  await 判官.判一轮(假ctx, 假agent, null, { 事件快照: 事件们 })
  验('判定模型拿不到换卡起点之前的旧话', 发给判定.includes('苹果') && !发给判定.includes('朱红贝壳'), 发给判定.slice(0, 200))
  验('换卡起点不会被当成对方说的话', !发给判定.includes('【换卡起点】'), 发给判定.slice(0, 200))

  // ⑦ 按会话版本：别的会话换卡不把先换会话的边界判成对不上
  const s6前版本 = 读j(卡路径).会话版本?.s6
  const 换5 = 绑定.绑定卡(卡路径, { 会话: 's5', 卡: 'B' })
  const 卡后1 = 读j(卡路径)
  验('换卡给这个会话记本会话版本，没变的会话保留原版本', Boolean(换5.ok && 卡后1.会话版本?.s5 === 换5.版本 && 卡后1.会话版本?.s6 === s6前版本), JSON.stringify({ 版本: 卡后1.会话版本, s6前版本 }))
  const 换6 = 绑定.绑定卡(卡路径, { 会话: 's6', 卡: 'B' })
  const 卡后2 = 读j(卡路径)
  const 快照5 = 人设.取绑定快照(卡路径, 'session-s5')
  验('另一间会话换卡后全局版本涨了，s5 本会话版本与边界仍对得上', Boolean(换6.ok && 卡后2.绑定版本 > 卡后1.绑定版本 && 卡后2.会话版本.s5 === 换5.版本 && 快照5.ok && 快照5.本会话版本 === 换5.版本 && 换卡.读换卡边界('s5', 'dsh').边界?.版本 === 换5.版本), JSON.stringify({ 全局: 卡后2.绑定版本, s5: 卡后2.会话版本.s5, 快照: 快照5 }))

  // ⑧ 忙时不换卡：回复 / 工具运行中（真实宿主看 status === 'running'）
  agentList.push({ session: { id: 'session-s9' }, status: 'running' })
  const 忙绑 = 绑定.绑定卡(卡路径, { 会话: 's9', 卡: 'B' })
  验('回复 / 工具运行中：拒绝换卡并报忙，绑定不动', Boolean(忙绑.ok === false && 忙绑.busy === true && String(忙绑.error).includes('稍后再换卡') && 读j(卡路径).绑定.s9 === 'A'), JSON.stringify({ ok: 忙绑.ok, busy: 忙绑.busy, e: 忙绑.error }))
  agentList.length = 0
  const 闲绑 = 绑定.绑定卡(卡路径, { 会话: 's9', 卡: 'B' })
  验('空闲后能正常换卡', Boolean(闲绑.ok && 读j(卡路径).绑定.s9 === 'B'))

  // ⑨ 缺字段的边界不算数（不能当成「不用截断」放行）
  const 写空边 = 换卡.写换卡边界('s5', {})
  const 读空边 = 换卡.读换卡边界('s5', 'dsh')
  验('缺字段的边界读出来是坏的', Boolean(写空边.ok && 读空边.ok === false && String(读空边.错).includes('缺必要字段')), JSON.stringify(读空边))
} catch (e) {
  败++
  console.log('✗ 测试抛错：' + ((e && e.stack) || e))
}

console.log(败 ? ('✗ ' + 败 + ' 项没过 / 通过 ' + 过) : ('全过 ' + 过 + ' 项'))
process.exitCode = 败 ? 1 : 0
