#!/usr/bin/env node
// Claude Code MCP 服务器（stdio）—— 工具和处理器和 Codex 共用 bridge/mcp-core.mjs。
// 会话身份（2026-12-19 GPT 复核 #1）：
//   · 进程级会话号要稳定：环境变量 CLAUDE_CODE_SESSION_ID / CLAUDE_SESSION_ID 给了就用它（并钉住）；
//   · 没有环境变量时，按**启动 cwd**取精确同目录的指针（不猜父子目录）；拿到一个就钉住；
//   · 之后指针若换了会话（例如同目录开了另一间），身份来源冲突 → 拒绝读写，不偷偷换人；
//   · 环境变量和指针一开始就对不上，也按冲突处理（停止读写）。都拿不到就说「找不到这个会话」，不猜。
// 工具调用号用 _meta["claudecode/toolUseId"]；轮次没有真值，给个固定标记 'claude'（同一调用号重投仍能去重）。
import { 运行MCP } from './mcp-core.mjs'
import { 取Claude会话 } from '../lib/外部会话.js'

const 环会话 = (() => {
  const v = String(process.env.CLAUDE_CODE_SESSION_ID || process.env.CLAUDE_SESSION_ID || '').trim()
  return /^[A-Za-z0-9._:-]{1,128}$/.test(v) ? v : ''
})()
let 钉住 = ''
let 钉来源 = ''
let 身份错 = ''

function 取身份(params) {
  const meta = (params && params._meta && typeof params._meta === 'object') ? params._meta : {}
  const 调用 = meta['claudecode/toolUseId']
  const callId = typeof 调用 === 'string' ? 调用.trim() : ''
  if (!钉住 && !身份错) {
    let 指会话 = ''
    try {
      const 指 = 取Claude会话(process.cwd())
      if (指 && 指.会话号) 指会话 = String(指.会话号)
    } catch { /* 指针读不了就只认环会话 */ }
    if (环会话 && 指会话 && 环会话 !== 指会话) {
      身份错 = '会话身份冲突（环境变量 ' + 环会话.slice(0, 12) + '… 与指针 ' + 指会话.slice(0, 12) + '… 不一样）'
    } else if (环会话) {
      钉住 = 环会话
      钉来源 = 'env'
    } else if (指会话) {
      钉住 = 指会话
      钉来源 = '指针'
    }
  }
  // 指针钉住的进程：指针之后换了别的会话（同一目录开了另一间）→ 停止读写，不跟着换
  if (!身份错 && 钉住 && 钉来源 === '指针') {
    try {
      const 现 = 取Claude会话(process.cwd())
      if (现 && 现.会话号 && String(现.会话号) !== 钉住) {
        身份错 = '会话身份冲突（同目录的会话指针从 ' + 钉住.slice(0, 12) + '… 换成了 ' + String(现.会话号).slice(0, 12) + '…）'
      }
    } catch { /* 读不到就保持原身份 */ }
  }
  if (身份错) return { threadId: '', callId, turnId: '', 冲突: true }
  const threadId = 钉住
  return { threadId, callId, turnId: threadId && callId ? 'claude' : '', 冲突: false }
}

运行MCP({
  宿主: 'claude',
  服务信息: { name: 'whale-heart-claude', version: '0.1.0' },
  说明: '铸心桥（Claude Code）：whale_recall / whale_mood / whale_relation / whale_diary / whale_who / whale_todo / whale_scene / whale_plan / whale_common / whale_photo / whale_link（只读查记忆、心情、关系、日记、名字对得上谁、未了、景物、此刻手头、通用称呼、图库、记忆链）；whale_remember / whale_diary_write / whale_mood_note / whale_relation_note / whale_sleep / whale_todo_write / whale_scene_write / whale_plan_write / whale_common_write / whale_memory_manage / whale_relation_manage / whale_photo_write（经唯一写入口写；自己想写就写，和 DSH 的 emo_* 一样）。',
  取身份,
  缺线程提示: '找不到这个 Claude Code 会话（先在 Claude Code 里说句话，让钩子把会话指过来；或检查 hooks 有没有装好）',
})
