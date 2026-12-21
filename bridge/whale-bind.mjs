#!/usr/bin/env node
// 铸心 · 本机 CLI：给人设卡绑定 / 换卡 / 解绑 Codex 会话（2026-12-18）
//   绑定 / 换卡 / 解绑走 DSH 铸心的唯一写入口；DSH 没开就明确报「暂不可写」，不直接改文件。
//   list 只读，直接看 人设卡.json。
// 用法：
//   node bridge/whale-bind.mjs list [--json]
//   node bridge/whale-bind.mjs bind <线程号> <卡名或卡 id> [--root <项目根>] [--json] [--expect <绑定版本>]
//   node bridge/whale-bind.mjs unbind <线程号> [--json] [--expect <绑定版本>]
// 线程号可写裸 uuid，也可写 codex:<uuid> / claude:<uuid>；Claude Code 用 --claude 或 claude:<uuid>（session_id）。
// --root 显式确认项目根：由唯一写入口保存规范化根路径与区域库文件归属；子目录启动也认这个根。
import { resolve as 解析路径 } from 'node:path'
import { 默认人设卡文件, 列出绑定, 会话逻辑键 } from '../lib/人设绑定.js'
import { 读项目根表 } from '../lib/项目根.js'
import { 发写请求 } from '../lib/写入口.js'

const 原始 = process.argv.slice(2)
const json = 原始.includes('--json')
function 说(s) { if (!json) console.log(s) }
function 错(s) { if (!json) console.error('✗ ' + s) }
function 输出(j) { if (json) console.log(JSON.stringify(j, null, 2)) }
function 退码(code) { process.exitCode = code }

let 预期版本
let 原根 = ''
let 指定宿主 = ''
let 换卡模式 = ''
let 参数错 = ''
const args = []
for (let i = 0; i < 原始.length; i++) {
  const a = 原始[i]
  if (a === '--json') continue
  if (a === '--claude') { 指定宿主 = 'claude'; continue }
  if (a === '--codex') { 指定宿主 = 'codex'; continue }
  if (a === '--expect') {
    const v = Number(原始[++i])
    if (!Number.isInteger(v) || v < 0) { 参数错 = '--expect 后面要跟一个非负整数（绑定版本）'; break }
    预期版本 = v
    continue
  }
  if (a === '--root') {
    const v = 原始[++i]
    if (v === undefined || !String(v).trim() || String(v).startsWith('--')) { 参数错 = '--root 后面要跟项目根路径'; break }
    原根 = String(v).trim()
    continue
  }
  if (a === '--mode') {
    const v = String(原始[++i] || '').trim().toLowerCase()
    if (v === '封存' || v === 'seal') 换卡模式 = '封存'
    else if (v === '继承' || v === 'inherit') 换卡模式 = '继承'
    else { 参数错 = '--mode 只认 seal（封存，默认）或 inherit（继承）'; break }
    continue
  }
  args.push(a)
}
if (参数错) {
  if (json) 输出({ ok: false, error: 参数错 })
  else 错(参数错)
  process.exit(2)
}
// 相对路径按「跑 CLI 时的当前目录」算，再发给写入口（写入口只收绝对路径）
const 项目根 = 原根 ? 解析路径(原根) : ''

const cmd = args[0] || ''
const 文件 = 默认人设卡文件()

const 帮助 = [
  '用法：',
  '  node bridge/whale-bind.mjs list [--json]',
  '  node bridge/whale-bind.mjs bind <线程号> <卡名或卡 id> [--mode seal|inherit] [--claude] [--root <项目根>] [--json] [--expect <绑定版本>]',
  '  node bridge/whale-bind.mjs unbind <线程号> [--claude] [--json] [--expect <绑定版本>]',
  '',
  '线程号可以写裸 uuid，也可以写 codex:<uuid> / claude:<uuid>（Codex 的 threadId / Claude Code 的 session_id）；',
  'Claude Code 的裸 uuid 要加 --claude（或写 claude:<uuid>）。',
  '换卡就把 bind 再执行一次；--mode 缺省 seal（封存旧卡的会话记忆，推荐），inherit 只继承本会话会话层存活记忆的独立副本；解绑按封存处理。',
  '绑定 / 换卡 / 解绑需要 DSH 开着（走铸心的唯一写入口）；--expect 传你看到的绑定版本，版本对不上就不改。',
  '--root 显式确认项目根（传给 bind 才算确认；相对路径按当前目录算）：写入口保存规范化根路径与区域库文件归属，',
  '之后在这个根的子目录里启动也用同一个区域库；不填就不确认项目根。',
].join('\n')

async function 发(请求) {
  const 回 = await 发写请求({ ...请求, ...(预期版本 !== undefined ? { 预期版本 } : {}) }, { 对象: '人设卡' })
  if (!回 || 回.ok !== true) {
    const 坏 = { ok: false, error: (回 && 回.error) || '人设卡暂不可写：写入口不通' }
    if (回 && 回.版本 !== undefined) 坏.版本 = 回.版本
    return 坏
  }
  const r = 回.result && typeof 回.result === 'object' ? 回.result : null
  return r || { ok: false, error: '写入口回了个看不懂的结果' }
}

if (!cmd || cmd === '--help' || cmd === '-h' || cmd === 'help') {
  if (json) 输出({ ok: true, usage: 帮助 })
  else console.log(帮助)
  if (!cmd) 退码(2)
} else if (cmd === 'list') {
  const r = 列出绑定(文件)
  if (r.ok) {
    const 根表r = 读项目根表()
    const 表 = 根表r.ok ? 根表r.表 : { 根: {}, 线程: {} }
    for (const b of r.绑定) {
      const 线 = 表.线程[b.键]
      const 根条 = 线 && 表.根[线.根]
      if (根条) b.项目根 = { 根: 根条.根, 键: 根条.键, 文件: 根条.文件 || '' }
    }
    if (json) 输出({ ...r, ...(根表r.ok ? {} : { 项目根表错: 根表r.错 }) })
  } else if (json) 输出(r)
  if (!r.ok) { if (!json) 错(r.error); 退码(1) }
  else if (!json) {
    说(`人设卡绑定（共 ${r.绑定.length} 条，绑定版本 ${r.版本 || 0}）：`)
    if (!r.绑定.length) 说('  （还没有任何会话绑定人设卡）')
    for (const b of r.绑定) {
      说(`  ${b.键}  → ${b.卡名}（${b.卡id}）${b.宿主 === 'dsh' ? '［DSH］' : b.宿主 === 'codex' ? '［Codex］' : b.宿主 === 'claude' ? '［Claude Code］' : ''}`)
      if (b.项目根) 说(`      项目根：${b.项目根.根}（区域库 ${b.项目根.文件}）`)
    }
    if (!根表r.ok) 说('（项目根表读不了：' + 根表r.错 + '；区域相关读写会停用）')
  }
} else if (cmd === 'bind' || cmd === 'switch') {
  const 线程号 = args[1]
  const 卡引 = args[2]
  if (!线程号 || !卡引) {
    if (json) 输出({ ok: false, error: '用法：bind <线程号> <卡名或卡 id> [--root <项目根>]' })
    else console.error('✗ 用法：bind <线程号> <卡名或卡 id> [--root <项目根>]\n' + 帮助)
    退码(2)
  } else {
    const 宿主 = 指定宿主 || (/^claude:/i.test(String(线程号)) ? 'claude' : 'codex')
    let 键格式错 = ''
    try { 会话逻辑键(线程号, 宿主) } catch (e) { 键格式错 = (e && e.message) || String(e) }
    const r = 键格式错
      ? { ok: false, error: 键格式错 }
      : await 发({ op: 'bind', harness: 宿主, threadId: 线程号, 卡: 卡引, ...(换卡模式 ? { 模式: 换卡模式 } : {}), ...(项目根 ? { 项目根 } : {}) })
    if (json) 输出(r)
    if (!r.ok) {
      if (!json) {
        错(r.error)
        if (Array.isArray(r.卡们) && r.卡们.length) 说('现役人设卡：' + r.卡们.map((x) => `${x.名}（${x.id}）`).join('、'))
        else if (Array.isArray(r.卡们)) 说('现在还没有现役人设卡，先在 DSH 的【铸心】页建一张。')
      }
      退码(1)
    } else if (!json) {
      if (r.未变) 说(`已经是这张卡了：${r.键} → ${r.卡.名}（${r.卡.id}）`)
      else {
        说(`✓ 已绑定：${r.键} → ${r.卡.名}（${r.卡.id}）`)
        if (r.旧卡) 说(`（原来绑的是 ${r.旧卡.名}（${r.旧卡.id}），已换成这张）`)
        if (r.模式 === '继承') 说(`换卡方式：继承 —— 继承 ${r.继承条数 || 0} 条、去重跳过 ${(r.继承跳过 || []).length} 条；旧卡会话层已封存`)
        else 说(`换卡方式：封存 —— 封存了 ${r.封存条数 || 0} 条本会话的旧卡记忆`)
      }
      if (r.项目根) {
        说(`项目根：${r.项目根.根}（区域库 ${r.项目根.文件}）` + (r.项目根.从 ? `（从 ${r.项目根.从} 归到这个项目根）` : ''))
      } else if (!项目根) {
        说('没有确认项目根：要用区域记忆，可加 --root <项目根> 再 bind 一次（例如 --root .）。')
      }
      说('共享范围：同一张人设卡下的会话共享全局 / 区域层记忆，会话层各自独立；没绑卡的会话属于「无卡」组。')
    }
  }
} else if (cmd === 'unbind') {
  const 线程号 = args[1]
  if (!线程号) {
    if (json) 输出({ ok: false, error: '用法：unbind <线程号>' })
    else console.error('✗ 用法：unbind <线程号>\n' + 帮助)
    退码(2)
  } else {
    const 宿主 = 指定宿主 || (/^claude:/i.test(String(线程号)) ? 'claude' : 'codex')
    let 键格式错 = ''
    try { 会话逻辑键(线程号, 宿主) } catch (e) { 键格式错 = (e && e.message) || String(e) }
    const r = 键格式错 ? { ok: false, error: 键格式错 } : await 发({ op: 'unbind', harness: 宿主, threadId: 线程号 })
    if (json) 输出(r)
    if (!r.ok) { if (!json) 错(r.error); 退码(1) }
    else if (!json) {
      if (r.未变) 说(`本来就没绑卡：${r.键}`)
      else {
        说(`✓ 已解绑：${r.键}` + (r.旧卡 ? `（原来是 ${r.旧卡.名}（${r.旧卡.id}））` : ''))
        说(`解绑按封存处理：旧卡的 ${r.封存条数 || 0} 条本会话记忆已封存；这个会话现在是「无卡」组，不注入人设。`)
      }
    }
  }
} else {
  if (json) 输出({ ok: false, error: '不认识的动作：' + cmd })
  else console.error('✗ 不认识的动作：' + cmd + '\n' + 帮助)
  退码(2)
}
