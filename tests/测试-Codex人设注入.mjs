// 测试：Codex SessionStart 人设注入（2026-12-18）
//   SessionStart 钩子把本会话绑定的人设卡四段拼成 additionalContext；没绑卡 / 坏卡 / 软删卡旧绑定 / 子代理 / 缺线程号都回 {}（不兜底别的卡）。
import './_isolated.mjs'
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const 根 = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const hook = path.join(根, 'bridge', 'codex-hook.mjs')
const 家 = process.env.USERPROFILE
const emo = path.join(家, '.dsh', 'emotion-memory')
fs.mkdirSync(emo, { recursive: true })
const 卡路径 = path.join(emo, '人设卡.json')

const idA = '00000000-0000-4000-8000-0000000000a1'
const idB = '00000000-0000-4000-8000-0000000000b1'
const idC = '00000000-0000-4000-8000-0000000000c1'
const 写卡 = (j) => fs.writeFileSync(卡路径, JSON.stringify(j, null, 2), 'utf8')
const 卡A = { id: 'A', 名: '甲鱼', 她是谁: '我是甲鱼，住在蓝色海湾', 她是什么样的鱼: '爱吐泡泡', 她会如何说话: '说话带咕噜', 补充: '只负责甲卡的事' }
const 卡B = { id: 'B', 名: '乙鱼', 她是谁: '我是乙鱼，住在红色峡谷', 她是什么样的鱼: '爱晒太阳', 她会如何说话: '说话带喵', 补充: '只负责乙卡的事' }
const 好库 = { 卡: [卡A, 卡B], 绑定: { ['codex:' + idA]: 'A', ['codex:' + idB]: 'B' } }
写卡(好库)

const 跑 = (输入) => {
  const r = spawnSync(process.execPath, [hook], { input: typeof 输入 === 'string' ? 输入 : JSON.stringify(输入), encoding: 'utf8', env: process.env, timeout: 15000, windowsHide: true })
  let j = null
  try { j = JSON.parse(r.stdout) } catch { /* 留空 */ }
  return { status: r.status, out: r.stdout, err: r.stderr, j }
}
const 事件 = (线程号, 额外 = {}) => ({ hook_event_name: 'SessionStart', session_id: 线程号, cwd: 家, model: 'test', permission_mode: 'default', source: 'startup', ...额外 })

let pass = 0, fail = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) pass++; else { fail++; console.log('✗ ' + 名 + '  ' + 详情) } }

try {
  // 甲鱼
  const a = 跑(事件(idA))
  const a文 = a.j && a.j.hookSpecificOutput && a.j.hookSpecificOutput.additionalContext
  验('SessionStart 返回 hookSpecificOutput 且 eventName 正确', a.status === 0 && Boolean(a.j && a.j.hookSpecificOutput && a.j.hookSpecificOutput.hookEventName === 'SessionStart'), a.out)
  验('甲卡的提示词段齐了（标题 + 四段）', Boolean(a文) && a文.includes('【人设卡：甲鱼】') && a文.includes('我是甲鱼，住在蓝色海湾') && a文.includes('爱吐泡泡') && a文.includes('说话带咕噜') && a文.includes('只负责甲卡的事'), a文 || a.out)
  验('甲卡的注入里没有乙卡内容', Boolean(a文) && !a文.includes('乙鱼') && !a文.includes('红色峡谷'), a文 || '')

  // 乙鱼
  const b = 跑(事件(idB))
  const b文 = b.j && b.j.hookSpecificOutput && b.j.hookSpecificOutput.additionalContext
  验('乙卡拿到自己那份，看不到甲卡', Boolean(b文) && b文.includes('【人设卡：乙鱼】') && b文.includes('红色峡谷') && !b文.includes('甲鱼') && !b文.includes('蓝色海湾'), b文 || b.out)

  // 没绑卡 / 子代理 / 缺线程号 / 坏输入
  验('没绑卡的会话 SessionStart 回 {}', JSON.stringify(跑(事件(idC)).j) === '{}', 跑(事件(idC)).out)
  验('子代理 SessionStart 回 {}', JSON.stringify(跑(事件(idA, { agent_id: 'sub' })).j) === '{}')
  验('子代理带 agent_type 也回 {}', JSON.stringify(跑(事件(idA, { agent_type: 'worker' })).j) === '{}')
  验('缺线程号 SessionStart 回 {}', JSON.stringify(跑({ hook_event_name: 'SessionStart', cwd: 家 }).j) === '{}')
  const 坏输入 = 跑('{ 不是 JSON')
  验('坏输入不崩、回 {}', 坏输入.status === 0 && JSON.stringify(坏输入.j) === '{}', 坏输入.out)

  // 坏卡 / 软删卡旧绑定：不注入任何卡（不兜底别的卡）
  fs.writeFileSync(卡路径, '{', 'utf8')
  验('人设卡坏了：SessionStart 回 {}', JSON.stringify(跑(事件(idA)).j) === '{}')
  写卡({ 卡: [{ ...卡A, 删除于: '2026-12-18T00:00:00.000Z', 原绑定: ['codex:' + idA] }], 绑定: {} })
  验('绑的卡被软删（原绑定还在）：SessionStart 回 {}', JSON.stringify(跑(事件(idA)).j) === '{}')
  写卡({ 卡: [], 绑定: { ['codex:' + idA]: '不存在的卡' } })
  验('绑定悬空：SessionStart 回 {}', JSON.stringify(跑(事件(idA)).j) === '{}')

  // 空卡（卡在但四段全空）不出注入；恢复好库后能照常
  写卡({ 卡: [{ id: 'A', 名: '空卡' }], 绑定: { ['codex:' + idA]: 'A' } })
  验('空卡：SessionStart 回 {}', JSON.stringify(跑(事件(idA)).j) === '{}')
  写卡(好库)
  验('恢复正常库后 SessionStart 又能拿到甲卡', 跑(事件(idA)).out.includes('【人设卡：甲鱼】'))
} catch (e) {
  fail++
  console.log('✗ 测试抛错：' + ((e && e.stack) || e))
}

console.log(fail ? ('✗ ' + fail + ' 项没过 / 通过 ' + pass) : ('全过 ' + pass + ' 项'))
process.exitCode = fail ? 1 : 0
