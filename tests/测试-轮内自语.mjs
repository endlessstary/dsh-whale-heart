// 测试：轮内自语不算「她说的话」（2026-12-13 第二轮外部复核）
//   node 测试-轮内自语.mjs
//   判据：这条助手消息后面、下一条用户消息之前还有工具调用 → 是自语。
import { 取最近, 最后我话 } from '../lib/judge.js'

const 说 = (t) => ({ type: 'assistant/message', payload: { segments: [{ type: 'text', text: t }] } })
const 人 = (t) => ({ type: 'user/message', payload: { text: t } })
const 工具 = (t) => ({ type: t, payload: { name: 'read' } })
const 造 = (evs) => ({ session: { snapshotEvents: () => evs } })

let 过 = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) { 过++; console.log('✓ ' + 名 + (详情 ? '  ' + 详情 : '')) } else { console.log('✗ ' + 名 + '  ' + 详情); process.exitCode = 1 } }

// ① 一轮里有自语 + 正式回复
{
  const agent = 造([
    人('帮我看下插件'),
    说('我先看看代码'),
    工具('tool/call'),
    工具('tool/result'),
    说('看完了，问题在写入那层'),
    人('那怎么改'),
    说('改成两步走'),
  ])
  const 最近 = 取最近(agent, 6)
  const 文本 = 最近.map((x) => x.t)
  验('取最近不带「我先看看代码」', !文本.includes('我先看看代码'), JSON.stringify(文本))
  验('正式回复都在', 文本.includes('看完了，问题在写入那层') && 文本.includes('改成两步走'), JSON.stringify(文本))
  验('人说的话都在', 文本.includes('帮我看下插件') && 文本.includes('那怎么改'))
  验('最后我话拿到的是正式回复', 最后我话(agent) === '改成两步走', 最后我话(agent))
}

// ② 一轮以「自语 + 工具」收尾：收尾的自语不算最后一句，要退回上一轮那句正式的
{
  const agent = 造([
    人('先聊点别的'),
    说('上一轮的正式回复'),
    人('帮我查一下'),
    说('好，我查一下'),
    工具('tool/call'),
  ])
  验('收尾的自语不算最后一句', 最后我话(agent) === '上一轮的正式回复', 最后我话(agent))
  const 文本 = 取最近(agent, 8).map((x) => x.t)
  验('取最近也剔掉收尾的自语', !文本.includes('好，我查一下'), JSON.stringify(文本))
}

// ③ 没有工具的轮次：助手的话照常算（不能误伤）
{
  const agent = 造([人('今天好累'), 说('那早点睡'), 人('嗯')])
  const 文本 = 取最近(agent, 8).map((x) => x.t)
  验('没工具时助手的话保留', 文本.includes('那早点睡'), JSON.stringify(文本))
  验('最后我话也拿得到', 最后我话(agent) === '那早点睡', 最后我话(agent))
}

console.log('\n' + 过 + ' 项通过')
