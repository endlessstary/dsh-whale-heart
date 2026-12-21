import './_isolated.mjs'
// 测试：外部宿主换卡上下文归属提示（2026-12-19）
//   Codex / Claude Code 的 UserPromptSubmit 钩子：有换卡记录就注入【换卡提示】，没有 / 记录坏了不注入也不炸。
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const 根 = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const 家 = process.env.USERPROFILE
const emo = path.join(家, '.dsh', 'emotion-memory')
fs.mkdirSync(emo, { recursive: true })
fs.writeFileSync(path.join(emo, '人设卡.json'), JSON.stringify({
  卡: [{ id: 'A', 名: '甲鱼' }, { id: 'B', 名: '乙鱼' }], 绑定: {}, 绑定版本: 0,
}, null, 2), 'utf8')

const 换卡 = await import(new URL('../lib/换卡.js', import.meta.url).href)
const 记录文件 = 换卡.换卡记录文件()
const codex线程 = '11111111-1111-4111-8111-111111111111'
const claude会话 = '22222222-2222-4222-8222-222222222222'

let 过 = 0, 败 = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) { 过++; console.log('✓ ' + 名) } else { 败++; console.log('✗ ' + 名 + '  ' + 详情) } }

const 跑钩子 = (名, 事件) => {
  const r = spawnSync(process.execPath, [path.join(根, 'bridge', 名)], {
    input: JSON.stringify(事件), encoding: 'utf8', timeout: 20000, windowsHide: true, cwd: 根, env: process.env,
  })
  try { return JSON.parse((r.stdout || '{}').trim().split('\n').pop() || '{}') } catch { return null }
}
const 附文 = (j) => String((j && j.hookSpecificOutput && j.hookSpecificOutput.additionalContext) || '')

try {
  // 没有换卡记录：没有提示，钩子照常回 {} 或别的段
  验('没有换卡记录：换卡提示为空', 换卡.换卡提示('codex:' + codex线程, 'codex') === '' && 换卡.换卡提示('claude:' + claude会话, 'claude') === '')
  const 空码 = 跑钩子('codex-hook.mjs', { hook_event_name: 'UserPromptSubmit', session_id: codex线程, prompt: '你好', cwd: 家 })
  验('没有换卡记录：Codex 钩子不注入换卡提示', 空码 !== null && !附文(空码).includes('【换卡提示】'), JSON.stringify(空码))

  // 记两条换卡记录（甲鱼 → 乙鱼）
  验('记 Codex 换卡记录', 换卡.记换卡记录(记录文件, { 会话: 'codex:' + codex线程, 宿主: 'codex', 从: 'A', 到: 'B', 模式: '封存', 于: '2026-12-19T06:00:00.000Z', 版本: 1 }).ok === true)
  验('记 Claude 换卡记录', 换卡.记换卡记录(记录文件, { 会话: 'claude:' + claude会话, 宿主: 'claude', 从: 'A', 到: 'B', 模式: '封存', 于: '2026-12-19T06:00:00.000Z', 版本: 1 }).ok === true)

  const 码文 = 换卡.换卡提示('codex:' + codex线程, 'codex')
  验('换卡提示：点名旧卡 / 新卡，说明旧上下文不属于当前人设卡', 码文.includes('【换卡提示】') && 码文.includes('甲鱼') && 码文.includes('乙鱼') && 码文.includes('不属于当前人设卡'), 码文)
  验('换卡提示：不要求开新会话', !码文.includes('新开会话') && !码文.includes('新开一个会话'))
  验('没换过卡的线程没有提示', 换卡.换卡提示('codex:没这个线程', 'codex') === '')

  const 码钩 = 跑钩子('codex-hook.mjs', { hook_event_name: 'UserPromptSubmit', session_id: codex线程, prompt: '今天做什么', cwd: 家 })
  验('Codex UserPromptSubmit 注入换卡提示', 附文(码钩).includes('【换卡提示】') && 附文(码钩).includes('甲鱼') && 附文(码钩).includes('乙鱼'), 附文(码钩).slice(0, 200))
  const 克钩 = 跑钩子('claude-hook.mjs', { hook_event_name: 'UserPromptSubmit', session_id: claude会话, prompt: '今天做什么', cwd: 家 })
  验('Claude UserPromptSubmit 注入换卡提示', 附文(克钩).includes('【换卡提示】') && 附文(克钩).includes('甲鱼') && 附文(克钩).includes('乙鱼'), 附文(克钩).slice(0, 200))

  // 无卡 → 卡 / 卡 → 无卡 的提示也不炸
  换卡.记换卡记录(记录文件, { 会话: 'codex:' + codex线程, 宿主: 'codex', 从: 'B', 到: '', 模式: '封存', 版本: 2 })
  const 解绑文 = 换卡.换卡提示('codex:' + codex线程, 'codex')
  验('解绑后的提示：从乙鱼到无卡', 解绑文.includes('从「乙鱼」换到了「无卡」'), 解绑文)

  // 记录文件坏了：提示为空、钩子不炸
  fs.writeFileSync(记录文件, '{ 坏的', 'utf8')
  验('坏换卡记录：提示为空、不抛错', 换卡.换卡提示('codex:' + codex线程, 'codex') === '')
  const 坏钩 = 跑钩子('codex-hook.mjs', { hook_event_name: 'UserPromptSubmit', session_id: codex线程, prompt: '你好', cwd: 家 })
  验('坏换卡记录：Codex 钩子仍不炸（有输出或至少 JSON 可解析）', 坏钩 !== null)
} catch (e) {
  败++
  console.log('✗ 测试抛错：' + ((e && e.stack) || e))
}

console.log(败 ? ('✗ ' + 败 + ' 项没过 / 通过 ' + 过) : ('全过 ' + 过 + ' 项'))
process.exitCode = 败 ? 1 : 0
