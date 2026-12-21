// 测试：操作号持久化（跨重启去重）（2026-12-18 第三项）
//   ① 回执落盘 ~/.dsh/emotion-memory/写入口操作.json（操作键 + 参数摘要 + 回执 + 状态）；
//   ② 重启写入口后重投同一笔调用：回原结果、记忆文件一个字节不动（不强化、不重做）；
//   ③ 同调用号换内容仍拒绝；不同调用号的真实再次讲述照常强化；缺调用号不猜着去重；
//   ④ 回执账有界（500 条，丢最旧）；坏账拒绝执行且不写记忆。
import './_isolated.mjs'
import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const 根 = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const 家 = process.env.USERPROFILE
const dsh = process.env.DSH_HOME
const emo = path.join(dsh, 'emotion-memory')
const fish = path.join(dsh, 'fish-memory')
for (const d of [emo, fish]) fs.mkdirSync(d, { recursive: true })
const T = 'b0000000-0000-4000-8000-000000000001'
fs.writeFileSync(path.join(emo, '人设卡.json'), JSON.stringify({
  卡: [{ id: 'A', 名: '甲' }],
  绑定: { ['codex:' + T]: 'A' },
}, null, 2), 'utf8')
fs.writeFileSync(path.join(dsh, 'fish-memory-config.json'), JSON.stringify({ policy: { dailyQuota: 50, autoExpand: false } }), 'utf8')
fs.writeFileSync(path.join(emo, 'config.json'), JSON.stringify({ 记忆门槛: 0.05, 一次想起几条: 3 }), 'utf8')

const 写口 = await import(new URL('../lib/写入口.js', import.meta.url).href)
const 操作账 = await import(new URL('../lib/操作账.js', import.meta.url).href)

const 睡 = (ms) => new Promise((r) => setTimeout(r, ms))
async function 起服务() {
  const 子脚本 = path.join(根, 'tests', '_写入口小服务.mjs')
  const child = spawn(process.execPath, [子脚本], { env: process.env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true })
  let out = '', err = ''
  child.stdout.setEncoding('utf8'); child.stderr.setEncoding('utf8')
  child.stdout.on('data', (d) => { out += d })
  child.stderr.on('data', (d) => { err += d })
  await new Promise((resolve, reject) => {
    const 起 = Date.now()
    const 计 = setInterval(() => {
      if (out.includes('ready')) { clearInterval(计); resolve(); return }
      if (Date.now() - 起 > 8000) { clearInterval(计); reject(new Error('服务没起来：' + out + err)) }
    }, 20)
    child.on('exit', (code) => {
      if (!out.includes('ready')) { clearInterval(计); reject(new Error('服务提前退出 ' + code + '：' + out + err)) }
    })
  })
  return { child, 出: () => out + err }
}
async function 停服务(s) {
  try { s.child.kill() } catch { /* ignore */ }
  await new Promise((resolve) => {
    if (s.child.exitCode !== null) return resolve()
    const 计 = setTimeout(() => { try { s.child.kill('SIGKILL') } catch { /* ignore */ } resolve() }, 3000)
    s.child.once('exit', () => { clearTimeout(计); resolve() })
  })
  await 睡(150)
}
const 发记 = (callId, turnId, args, threadId = T) => 写口.发写请求({
  op: 'remember', harness: 'codex', threadId, turnId, callId, args,
})
const 键 = (turnId, callId) => JSON.stringify(['codex', T, turnId, callId])
const 全局 = () => fs.readFileSync(path.join(fish, '全局.json'), 'utf8')
const 全库 = () => JSON.parse(全局())

let pass = 0, fail = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) pass++; else { fail++; console.log('✗ ' + 名 + '  ' + 详情) } }

let 服务 = null
try {
  const 文本 = '跨重启去重测试：蓝色海豚的石灯笼'
  const 参数 = { text: 文本, importance: 0.8, scope: 'global' }

  // ── ① 第一次执行：回执落盘 ──
  服务 = await 起服务()
  const 回1 = await 发记('c1', 't1', 参数)
  验('第一次 remember 成功', Boolean(回1 && 回1.ok === true && 回1.result && 回1.result.ok === true && String(回1.result.message).includes('记下了')), JSON.stringify(回1).slice(0, 200))
  const 账1 = 操作账.读操作账()
  const 记1 = 账1.ok ? 账1.账.记录[键('t1', 'c1')] : null
  验('回执账落盘且带操作键 / 摘要 / 回执', Boolean(账1.ok && 记1 && 记1.摘要 && 记1.摘要.length === 40 && 记1.状态 === '完成' && 记1.回 && 记1.回.result && 记1.回.result.message === 回1.result.message), JSON.stringify(记1 && { 状态: 记1.状态, 摘要: 记1.摘要, 回: 记1.回 }))
  验('回执账文件在 ~/.dsh/emotion-memory 下', fs.existsSync(操作账.操作账文件()) && path.dirname(操作账.操作账文件()) === emo)
  const 字节1 = 全局()
  const 条1 = (全库().memories || []).find((m) => String(m.text || '') === 文本)
  验('记忆落在全局层、挂甲卡、无强化计数', Boolean(条1 && 条1.人设卡 === 'A' && !条1.reinforceCount), JSON.stringify(条1 && { 人设卡: 条1.人设卡, r: 条1.reinforceCount }))

  // ── ② 重启后再重投：回原结果，不重做 ──
  await 停服务(服务); 服务 = null
  服务 = await 起服务()
  const 账字节前 = fs.readFileSync(操作账.操作账文件(), 'utf8')
  const 字节前 = 全局()
  const 回1重 = await 发记('c1', 't1', 参数)
  验('重启后重投同一笔：回原结果（逐字一致）', JSON.stringify(回1重) === JSON.stringify(回1), JSON.stringify(回1重).slice(0, 200))
  验('重启后重投同一笔：记忆文件一个字节没动（不强化 / 不重写）', 全局() === 字节前)
  验('重投完成的操作：回执账也不动', fs.readFileSync(操作账.操作账文件(), 'utf8') === 账字节前)
  const 条1后 = (全库().memories || []).find((m) => String(m.text || '') === 文本)
  验('重投后没有变牢（reinforceCount 仍为空）', Boolean(条1后 && !条1后.reinforceCount && !条1后.reinforcedAt), JSON.stringify(条1后 && { r: 条1后.reinforceCount, at: 条1后.reinforcedAt }))

  // ── ③ 同号不同内容拒绝；新号同文照常；缺调用号不猜 ──
  const 回串 = await 发记('c1', 't1', { ...参数, text: '同一个调用号却换了内容：红色珊瑚的钥匙' })
  验('重启后同调用号不同内容仍拒绝', Boolean(回串 && 回串.ok === false && String(回串.error).includes('不同内容')), JSON.stringify(回串))
  验('串号请求没写进记忆', 全局() === 字节前)

  const 回2 = await 发记('c2', 't1', 参数)
  验('不同调用号的真实再次讲述照常执行（强化，不是重投）', Boolean(回2 && 回2.ok === true && 回2.result && /更牢/.test(String(回2.result.message || ''))), JSON.stringify(回2).slice(0, 200))
  const 条2 = (全库().memories || []).find((m) => String(m.text || '') === 文本)
  验('强化次数 +1、记忆没多出一条', Boolean(条2 && Number(条2.reinforceCount) === 1 && (全库().memories || []).filter((m) => String(m.text || '') === 文本).length === 1), JSON.stringify(条2 && { r: 条2.reinforceCount }))
  const 账2 = 操作账.读操作账()
  验('新调用号另记一条回执', Boolean(账2.ok && 账2.账.记录[键('t1', 'c2')] && Object.keys(账2.账.记录).length === 2))

  const 回3 = await 发记('', 't1', { text: '缺调用号不算同一笔：清晨的铜铃', importance: 0.5, scope: 'global' })
  验('缺调用号照常执行、不猜着去重', Boolean(回3 && 回3.ok === true && 回3.result && 回3.result.ok === true), JSON.stringify(回3).slice(0, 200))
  验('缺调用号不记回执（回执账仍是 2 条）', Object.keys(操作账.读操作账().账.记录).length === 2)

  // ── ④ 回执账有界 + 坏了就拒绝执行 ──
  const 测账文件 = path.join(emo, '测试操作账.json')
  const 填 = 操作账.改操作账(测账文件, (账) => {
    for (let i = 0; i < 520; i++) 账.记录['k' + i] = { 状态: '完成', 摘要: 'd' + i, 回: { ok: true, result: { ok: true, message: 'm' + i } }, 序号: i + 1 }
    账.序号 = 520
    return { 写: true }
  })
  const 读填 = 操作账.读操作账(测账文件)
  const 键们 = 读填.ok ? Object.keys(读填.账.记录) : []
  验('回执账有界：520 条只留最近 500 条，丢最旧的', Boolean(填.ok && 读填.ok && 键们.length === 500 && !读填.账.记录.k0 && !读填.账.记录.k19 && 读填.账.记录.k20 && 读填.账.记录.k519), JSON.stringify({ ok: 填.ok, 数: 键们.length }))
  fs.writeFileSync(path.join(emo, '坏操作账.json'), '{', 'utf8')
  验('坏回执账读不出来时明确报错（不当空账）', 操作账.读操作账(path.join(emo, '坏操作账.json')).ok === false)

  const 字节坏前 = 全局()
  fs.writeFileSync(操作账.操作账文件(), '{', 'utf8')
  const 回坏 = await 发记('c9', 't9', { text: '操作账坏了不该写进去：碎裂的罗盘', importance: 0.5, scope: 'global' })
  验('回执账坏了：写入口拒绝执行并说明原因', Boolean(回坏 && 回坏.ok === false && /写入口操作账/.test(String(回坏.error || ''))), JSON.stringify(回坏))
  验('回执账坏了：记忆库没被写入', 全局() === 字节坏前)
} catch (e) {
  fail++
  console.log('✗ 测试抛错：' + ((e && e.stack) || e))
}
try { if (服务) await 停服务(服务) } catch { /* ignore */ }

console.log(fail ? ('✗ ' + fail + ' 项没过 / 通过 ' + pass) : ('全过 ' + pass + ' 项'))
process.exitCode = fail ? 1 : 0
