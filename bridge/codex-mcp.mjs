#!/usr/bin/env node
// Codex MCP 服务器（stdio）—— 工具表和处理器都在 bridge/mcp-core.mjs（Codex / Claude Code 共用同一个核心）。
//   · whale_recall / whale_mood / whale_relation / whale_diary / whale_who / whale_todo / whale_scene / whale_plan / whale_common / whale_photo / whale_link：只读
//   · whale_remember / whale_diary_write / whale_mood_note / whale_relation_note / whale_sleep / whale_todo_write / whale_scene_write / whale_plan_write / whale_common_write / whale_memory_manage / whale_relation_manage / whale_photo_write：经唯一写入口写（自己想写就写）
// 会话身份只从 Codex 传来的 tools/call params._meta 取；参数里不接受会话号。
// 工作区用 Codex 启动本进程时的 cwd（实测 = 线程工作区）；由 记忆后端.核实工作区 核对登记归属。
import { 运行MCP } from './mcp-core.mjs'

function 取身份(params) {
  const meta = (params && params._meta && typeof params._meta === 'object') ? params._meta : {}
  const callId = typeof meta.callId === 'string' ? meta.callId : ''
  const turnMeta = meta['x-codex-turn-metadata']
  const turnId = turnMeta && typeof turnMeta === 'object' && typeof turnMeta.turn_id === 'string' ? turnMeta.turn_id : ''
  // 2026-12-18（GPT 复核）：外层 threadId / 内层 thread_id / session_id 必须一致；
  //   少了哪个扩展字段不要求必有，但有的话互相冲突就拒绝（不按外层猜着用）。
  const 候选 = []
  const 收 = (v) => { if (typeof v === 'string' && v.trim()) 候选.push(v.trim()) }
  收(meta.threadId)
  if (turnMeta && typeof turnMeta === 'object') {
    收(turnMeta.thread_id)
    收(turnMeta.session_id)
  }
  const 不同 = [...new Set(候选)]
  return { threadId: 不同.length ? 不同[0] : '', callId, turnId, 冲突: 不同.length > 1 }
}

运行MCP({
  宿主: 'codex',
  服务信息: { name: 'whale-heart-codex', version: '0.6.0' },
  说明: '铸心桥：whale_recall / whale_mood / whale_relation / whale_diary / whale_who / whale_todo / whale_scene / whale_plan / whale_common / whale_photo / whale_link（只读查记忆、心情、关系、日记、名字对得上谁、未了、景物、此刻手头、通用称呼、图库、记忆链）；whale_remember / whale_diary_write / whale_mood_note / whale_relation_note / whale_sleep / whale_todo_write / whale_scene_write / whale_plan_write / whale_common_write / whale_memory_manage / whale_relation_manage / whale_photo_write（经唯一写入口写；自己想写就写，和 DSH 的 emo_* 一样）。',
  取身份,
})
