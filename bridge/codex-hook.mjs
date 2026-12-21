#!/usr/bin/env node
// Codex 钩子：
//   · SessionStart：把本会话绑定的人设卡四段作为 additionalContext 交给 Codex（只读人设卡文件，不写任何东西）
//   · UserPromptSubmit：只读查一次记忆 + 少量身份摘要，作为 additionalContext；
//       另外（第七项）把这一轮用户原话按「线程 + 轮次」暂存到 外部落账待用.json（给 Stop 的候选生成用；缺轮次号不存）；
//       2026-12-19 GPT 复核 #3：暂存时一并记下提交时的人设卡 id / 绑定版本；配置读坏按关闭处理（不暂存原文）。
//   · Stop（第七项）：只把这一轮（用户原话 + last_assistant_message）发给正在运行的 DSH 写入口（op=stop_candidates）——
//       只生成落账候选（外部落账候选.json），不写记忆库；空正文 / 取消 / stop_hook_active / 缺轮次号 / 子代理都跳过；
//       收尾时再核对提交时的卡与绑定版本（中途换卡就跳过旧轮）；发出去 0.8 秒没回包也直接收尾（不挡 Codex；写入口那边仍会把候选做完）
// 前两个事件的任何错误 / 无结果都输出 {}，绝不打断聊天。只接主线程（子代理钩子会带 agent_id / agent_type，跳过）。
import { homedir } from 'node:os'
import { join } from 'node:path'
import { appendFileSync } from 'node:fs'
import { 查记忆, 查人设卡 } from '../lib/只读桥.js'
import { 身份自动注入 } from '../lib/身份查询.js'
import { 记待用, 取待用, 落账候选开着 } from '../lib/候选待用.js'
import { 取绑定快照 } from '../lib/人设卡.js'
import { 发写请求 } from '../lib/写入口.js'
import { 取换卡提示档 } from '../lib/换卡.js'
import * as 变动账 from '../lib/变动账.js'
import * as 卡数据 from '../lib/卡数据.js'
import * as 每日计划 from '../lib/每日计划.js'

const 卡文件 = () => join(homedir(), '.dsh', 'emotion-memory', '人设卡.json')

let 输出 = {}
try {
  let 原 = ''
  process.stdin.setEncoding('utf8')
  for await (const 块 of process.stdin) 原 += 块
  const ev = JSON.parse(原)
  const 事件 = ev && ev.hook_event_name
  const 子代理 = Boolean(ev.agent_id || ev.agent_type || ev.parent_session_id || ev.agent_transcript_path)
  const 线程号 = typeof ev.session_id === 'string' ? ev.session_id.trim() : ''
  if (事件 === 'Stop') {
    const 轮次 = typeof ev.turn_id === 'string' ? ev.turn_id.trim() : ''
    const 助手 = typeof ev.last_assistant_message === 'string' ? ev.last_assistant_message.trim() : ''
    if (!子代理 && 线程号 && 轮次 && 助手 && ev.stop_hook_active !== true && 落账候选开着()) {
      let 待 = null
      try { 待 = 取待用(线程号, 轮次, { 宿主: 'codex' }) } catch { 待 = null }
      if (待 && !待.重叠 && 待.话) {
        // 2026-12-19（GPT 实现复核 #6）：版本按「本会话版本」比；别的会话换卡不改本会话版本，不作废本轮。
        //   老的暂存没有 本会话版本 字段（当时记的是全局版本）：按卡 id + 本会话版本或全局版本任一匹配兼容。
        let 同卡 = false
        let 送版 = 0
        if (待.卡id !== undefined && (待.本会话版本 !== undefined || 待.绑定版本 !== undefined)) {
          try {
            const 现 = 取绑定快照(卡文件(), 'codex:' + 线程号)
            const 本版 = Number(现 && 现.本会话版本)
            const 有待版 = 待.本会话版本 !== undefined ? Number(待.本会话版本) : null
            const 旧版 = Number(待.绑定版本)
            同卡 = Boolean(现 && 现.ok && String(待.卡id) === String(现.卡id || '') &&
              (有待版 !== null ? Number(本版) === 有待版 : (Number(本版) === 旧版 || Number(现.版本) === 旧版)))
            if (同卡) 送版 = Number.isInteger(本版) ? 本版 : (Number(现.版本) || 0)
          } catch { 同卡 = false }
        }
        if (同卡) {
          try {
            await 发写请求({
              op: 'stop_candidates', harness: 'codex', threadId: 线程号, turnId: 轮次, callId: 'stop',
              workspace: typeof ev.cwd === 'string' ? ev.cwd : '',
              args: { 用户: 待.话, 助手, 卡id: 待.卡id, 绑定版本: 送版 },
            }, { 对象: '身份数据', 超时毫秒: 800 })
          } catch { /* 不挡收尾 */ }
        }
      }
    }
  } else if (事件 === 'SessionStart' || 事件 === 'UserPromptSubmit') {
    if (!子代理 && 线程号) {
      if (事件 === 'SessionStart') {
        const p = 查人设卡(线程号)
        if (p.ok && p.文本) {
          输出 = { hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: p.文本 } }
        }
      } else {
        const 问题 = typeof ev.prompt === 'string' ? ev.prompt : ''
        if (问题.trim()) {
          // 2026-12-19（变动账）：在外部会话里发了真实消息 → 若卡上还挂着报睡且已过半小时，
          //   经写入口轻结算成「在 codex 的这间会话里醒了」（只发卡 / 版本 / 睡眠段 / 请求身份，不发正文）。
          try {
            const 醒来轮次 = typeof ev.turn_id === 'string' ? ev.turn_id.trim() : ''
            const 配r = 变动账.读播报配置()
            // 配置文件存在但读不了 / 坏了：新增的自动播报与外部叫醒这次跳过（聊天照常）
            if (配r.ok) {
              const 配0 = 配r.配置
              const 睡关 = Array.isArray(配0.不记睡眠会话) && 配0.不记睡眠会话.some((x) => String(x || '').replace(/^session-/, '') === 'codex:' + 线程号)
              if (醒来轮次 && !睡关) {
                const 绑0 = 取绑定快照(卡文件(), 'codex:' + 线程号)
                if (绑0.ok && 绑0.卡id) {
                  const 心睡 = 卡数据.读卡心情睡眠(绑0.卡id)
                  const 睡0 = (心睡.ok && 心睡.数据 && 心睡.数据.睡眠) || {}
                  const 报睡0 = Number(睡0.报睡) || 0
                  if (报睡0 && Date.now() - 报睡0 >= 30 * 60000) {
                    const 段0 = String(睡0.报睡段 || '') || 变动账.派生睡眠段ID(绑0.卡id, 报睡0)
                    const 回 = await 发写请求({
                      op: 'wake_check', harness: 'codex', threadId: 线程号, turnId: 醒来轮次, callId: 'wake_check',
                      args: { 段ID: 段0, 绑定版本: Number(绑0.本会话版本) || 0, 卡id: 绑0.卡id },
                    }, { 对象: '睡眠', 超时毫秒: 800 })
                    if (回 && 回.ok === false) { try { appendFileSync(join(homedir(), '.dsh', 'emotion-memory', 'diag.log'), new Date().toISOString() + ' codex-hook 叫醒检查没成：' + String(回.error || '') + '\n') } catch { /* ignore */ } }
                  }
                }
              }
            }
          } catch (e) { try { appendFileSync(join(homedir(), '.dsh', 'emotion-memory', 'diag.log'), new Date().toISOString() + ' codex-hook 叫醒检查失败：' + String((e && e.message) || e) + '\n') } catch { /* ignore */ } }
          // 第七项：给 Stop 的候选生成暂存这一轮用户原话（缺轮次号不存；关着候选 / 配置坏了也不存）
          try {
            const 轮次 = typeof ev.turn_id === 'string' ? ev.turn_id.trim() : ''
            if (轮次 && 落账候选开着()) {
              const 快照 = 取绑定快照(卡文件(), 'codex:' + 线程号)
              if (快照.ok) {
                const 本版 = Number.isInteger(Number(快照.本会话版本)) ? Number(快照.本会话版本) : (Number(快照.版本) || 0)
                记待用(线程号, 轮次, 问题, {
                  宿主: 'codex', 卡id: String(快照.卡id || ''), 绑定版本: 本版, 本会话版本: 本版,
                })
              }
            }
          } catch { /* 暂存不上不影响注入 */ }
          const 工作区 = typeof ev.cwd === 'string' ? ev.cwd : ''
          const r = 查记忆(线程号, 问题, { 工作区 })
          const 身 = 身份自动注入(线程号, 问题)
          const 段们 = []
          // 换卡后的上下文归属提示（三档）：外部宿主截断不了旧对话 —— 第一轮给完整新人设 + 换卡说明，
          //   第二、三轮简短提醒，之后一句身份标记；同一轮重复提交不消耗档位
          const 换轮 = typeof ev.turn_id === 'string' ? ev.turn_id.trim() : ''
          const 换 = 取换卡提示档('codex:' + 线程号, 'codex', { 轮次: 换轮 }).文本
          if (换) 段们.push(换)
          // 顺序（2026-12-19 变动账）：换卡归属提示 → 当前状态（身份摘要）→ 变动播报 → 相关记忆
          if (身.ok && 身.文本) 段们.push(身.文本)
          // 2026-12-20（每日计划）：当前这间会话看到的今日计划（只读；关睡眠不读；到点起床提醒一次）
          try {
            const 配P = 变动账.读播报配置()
            if (配P.ok) {
              const 外部键P = 'codex:' + 线程号
              if (!每日计划.睡关(配P.配置, 外部键P)) {
                const 绑P = 取绑定快照(卡文件(), 外部键P)
                if (绑P.ok && 绑P.卡id) {
                  const 心睡P = 卡数据.读卡心情睡眠(绑P.卡id)
                  const 睡P = (心睡P.ok && 心睡P.数据 && 心睡P.数据.睡眠) || {}
                  const 计划文 = 每日计划.取计划注入(绑P.卡id, {
                    现在: Date.now(), 时区: String(配P.配置.节律时区 || ''), 开: true,
                    在睡: Boolean(Number(睡P.报睡) > 0), 醒于: Number(睡P.醒于) || 0,
                  })
                  if (计划文) 段们.push(计划文)
                }
              }
            }
          } catch { /* 计划注入失败不挡聊天 */ }
          // 2026-12-19（变动账）：同卡别的会话 / 别的 harness 里的变动。先组装好有效输出再推进游标。
          let 播报待定 = null
          let 外部键 = ''
          try {
            const 配r = 变动账.读播报配置()
            if (配r.ok) {
              const 配 = 配r.配置
              外部键 = 'codex:' + 线程号
              const 允许类 = 变动账.可播类(配, 外部键, { 外部: true })
              const 绑 = 取绑定快照(卡文件(), 外部键)
              if (绑.ok && 绑.卡id) {
                const 代次 = 变动账.绑定代次(绑.卡id, 绑.本会话版本)
                const 播 = 变动账.取播报(绑.卡id, 外部键, { 绑定代次: 代次, 允许类, 现在: Date.now(), 当前话: 问题 })
                if (播.ok) {
                  if (播.文本) 段们.push(播.文本)
                  // 无论有没有文本都记下本轮「已提供到 上限」（被类别过滤的也算扫过）
                  播报待定 = { 卡id: 绑.卡id, 代次, 上限: 播.上限, 账本ID: 播.账本ID, 首次: Boolean(播.首次) }
                }
              }
            }
          } catch { 播报待定 = null }
          if (r.ok && r.文本) 段们.push(r.文本)
          if (段们.length) {
            输出 = { hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: 段们.join('\n\n') } }
          }
          // 2026-12-19（GPT 实现复核 #4）：成功扫描过就尽力推进游标（即使没有拼出任何非空输出）。
          //   关闭播报期间扫过的变化也算扫过；异常 / 子代理 / 取消在上面已被跳过，不会走到这里。
          if (播报待定) {
            try {
              变动账.确认播报(播报待定.卡id, 外部键, 播报待定.上限, { 账本ID: 播报待定.账本ID, 绑定代次: 播报待定.代次, 新起点: Boolean(播报待定.首次) })
            } catch { /* ignore */ }
          }
        }
      }
    }
  }
} catch { /* 坏输入 / 读不出来：空对象，不打断 */ }
process.stdout.write(JSON.stringify(输出) + '\n')
