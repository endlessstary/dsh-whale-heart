// 测试：工作区合并时，带事实键 / 被取代的版本条不能按正文去重（2026-12-15，GPT 复核 #04）
import fs from 'node:fs'
import os from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { syncBuiltinESMExports } from 'node:module'

const home = fs.mkdtempSync(join(os.tmpdir(), 'whale-ws-merge-'))
const root = join(home, '.dsh')
Object.assign(process.env, { APPDATA: home, LOCALAPPDATA: home, DSH_HOME: root, DSH_PROFILE_DIR: home, DSH_HOST_MODULES: home })
os.homedir = () => home
syncBuiltinESMExports()
fs.mkdirSync(join(root, 'fish-memory'), { recursive: true })
const { 合并工作区记忆 } = await import(new URL('../lib/记忆后端.js', import.meta.url).href)

let pass = 0, fail = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) { pass++ } else { fail++; console.log('✗ ' + 名 + '  ' + 详情) } }
const 记 = (id, text, extra = {}) => ({ id, text, createdAt: '2026-12-14T00:00:00.000Z', ...extra })
const 版本 = (id, text, key, next) => ({ ...记(id, text), 事实键: key, ...(next ? { 已被取代: { 被谁: next, 为什么: '事实键' } } : {}) })

// ① 甲₁ → 乙 → 甲₂：三条都在，活的只有 c
{
  const r = 合并工作区记忆([{ 会话: 's1', 记忆: [版本('a', '一倍', '样本.倍率', 'b'), 版本('b', '两倍', '样本.倍率', 'c'), 版本('c', '一倍', '样本.倍率')] }])
  验('ABA 三条都留着', r.记忆.length === 3, JSON.stringify(r.记忆.map((m) => m.id)))
  验('ABA 活的只有 c', JSON.stringify(r.记忆.filter((m) => !m['已被取代']).map((m) => m.id)) === JSON.stringify(['c']))
  验('ABA 没按正文去重掉版本', r.去重 === 0, String(r.去重))
}
// ② 不同事实键、同正文：两条都留
{
  const r = 合并工作区记忆([{ 会话: 's1', 记忆: [版本('a', '一倍', '样本.倍率'), 版本('b', '一倍', '另一个.倍率')] }])
  验('不同键同文都留着', r.记忆.length === 2, JSON.stringify(r.记忆.map((m) => m.id)))
}
// ③ 普通条（无键、无取代）同文仍去重
{
  const r = 合并工作区记忆([{ 会话: 's1', 记忆: [记('a', '一样的话')] }, { 会话: 's2', 记忆: [记('b', '一样的话')] }])
  验('普通条同文仍去重成一条', r.记忆.length === 1 && r.去重 === 1, JSON.stringify(r.记忆.map((m) => m.id)))
}
// ④ 同 ID 出现在两条不一样的记忆上 → 停手（抛错）
{
  let 抛了 = false
  try { 合并工作区记忆([{ 会话: 's1', 记忆: [版本('a', '一倍', '样本.倍率', 'b')] }, { 会话: 's2', 记忆: [版本('a', '两倍', '样本.倍率')] }]) } catch { 抛了 = true }
  验('同 ID 不同内容 → 抛错停手', 抛了)
}
// ⑤ 同 ID 同内容 → 当重复跳过，不抛
{
  const r = 合并工作区记忆([{ 会话: 's1', 记忆: [版本('a', '一倍', '样本.倍率')] }, { 会话: 's2', 记忆: [版本('a', '一倍', '样本.倍率')] }])
  验('同 ID 同内容 → 跳过', r.记忆.length === 1, JSON.stringify(r.记忆.map((m) => m.id)))
}
try { fs.rmSync(home, { recursive: true, force: true }) } catch { /* ignore */ }
console.log(`结果: ${pass} 通过, ${fail} 失败`)
process.exit(fail ? 1 : 0)
