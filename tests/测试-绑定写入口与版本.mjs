// 测试：绑定写入口与版本校验（2026-12-18）
//   ① 面板绑定的乐观锁（预期版本对不上不写、回最新卡库；并发只成一个）；
//   ② 甲→乙→甲 绑定版本 +2，旧候选（旧版本）失效；
//   ③ 写入口收件快照：同一批里先 bind 再 remember，remember 因绑定已变化被拒、不落到新卡；
//      回落回甲后，旧快照也失效；换卡后正常的新请求照常落到新卡；
//   ④ 跨进程文件锁：别处持锁时面板操作会等；过期锁（进程崩掉留下的）会被清掉。
import './_isolated.mjs'
import fs from 'node:fs'
import path from 'node:path'
import net from 'node:net'
import { spawn } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'

const 根 = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const 家 = process.env.USERPROFILE
const emo = path.join(家, '.dsh', 'emotion-memory')
const fish = path.join(家, '.dsh', 'fish-memory')
const 卡路径 = path.join(emo, '人设卡.json')
for (const d of [emo, fish]) fs.mkdirSync(d, { recursive: true })
fs.writeFileSync(卡路径, JSON.stringify({
  卡: [{ id: 'A', 名: '甲' }, { id: 'B', 名: '乙' }],
  绑定: {},
}, null, 2), 'utf8')
fs.writeFileSync(path.join(emo, 'config.json'), JSON.stringify({ 记忆门槛: 0.05, 一次想起几条: 3 }), 'utf8')

const 人设绑定 = await import(new URL('../lib/人设绑定.js', import.meta.url).href)
const 写口 = await import(new URL('../lib/写入口.js', import.meta.url).href)
const plugin = await import(new URL('../lib/index.js', import.meta.url).href)

let pass = 0, fail = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) pass++; else { fail++; console.log('✗ ' + 名 + '  ' + 详情) } }
const 睡 = (ms) => new Promise((r) => setTimeout(r, ms))
const 读卡 = () => JSON.parse(fs.readFileSync(卡路径, 'utf8'))
const 版 = () => 读卡().绑定版本 || 0

// 起 DSH 插件（stub ctx）：挂上写入口和面板路由
const routes = {}
const ctx = {
  get: (k) => (k === 'connection' ? { requestRejection: () => null } : null),
  webServer: { register(x) { routes[x.path] = x.handler; return () => {} } },
  tools: { register() { return () => {} } },
  agents: { list: () => [], get: () => null },
  effect: (cb, title) => { if (!title || !title.includes('挂载注入')) cb() },
  on: () => {}, interval: () => {},
  llm: { async *stream() { throw Error('not allowed') } },
}
plugin.apply(ctx)

const 面板 = async (方法, 体) => {
  let out = ''
  const url = '/dsh-whale-heart/persona'
  const req = 方法 === 'POST'
    ? new Request('http://127.0.0.1:3080' + url, {
        method: 'POST', headers: { 'content-type': 'application/json', origin: 'http://127.0.0.1:3080' },
        body: JSON.stringify(体 || {}),
      })
    : { method: 'GET', url, headers: { origin: 'http://127.0.0.1:3080' } }
  await routes[url](req, { writeHead() {}, end(x) { out = String(x || '') } })
  try { return JSON.parse(out) } catch { return null }
}

try {
  // 等写入口就绪
  let token = ''
  for (let i = 0; i < 60; i++) {
    token = 写口.读token(写口.默认配置目录())
    if (token) break
    await 睡(50)
  }
  验('DSH 写入口已就绪（拿到令牌）', Boolean(token))
  await 睡(150)
  const 端点 = 写口.写入口端点(写口.默认配置目录())

  // 原样发请求：一次写多行，按 id 收齐回包（验证收件快照时序）
  function 原样发(要求们) {
    return new Promise((resolve, reject) => {
      const sock = net.connect(端点)
      let 收 = ''
      const 计 = setTimeout(() => { try { sock.destroy() } catch { /* ignore */ } reject(new Error('写入口回包超时：' + 收)) }, 10000)
      sock.setEncoding('utf8')
      sock.on('connect', () => {
        // 一块写给服务端：同一批到达，收件快照都在 bind 提交之前记下
        sock.write(要求们.map((x) => JSON.stringify({ ...x, token }) + '\n').join(''))
      })
      sock.on('data', (块) => {
        收 += 块
        const 行们 = 收.split('\n').filter((x) => x.trim())
        if (行们.length >= 要求们.length) {
          clearTimeout(计)
          try { sock.end() } catch { /* ignore */ }
          try { resolve(行们.map((x) => JSON.parse(x))) } catch (e) { reject(e) }
        }
      })
      sock.on('error', (e) => { clearTimeout(计); reject(e) })
    })
  }
  const 按id = (回包, id) => (回包 || []).find((x) => x && x.id === id) || null

  // ── ① 面板绑定乐观锁 ──
  {
    const g0 = await 面板('GET')
    const v0 = g0.库.绑定版本 || 0
    const 绑1 = await 面板('POST', { 动作: '绑定', 会话: 's1', 卡: 'A', 预期版本: v0 })
    验('面板绑定（版本匹配）成功、版本 +1', Boolean(绑1 && 绑1.ok && 绑1.库.绑定.s1 === 'A' && 绑1.库.绑定版本 === v0 + 1), JSON.stringify(绑1 && { ok: 绑1.ok, v: 绑1.库 && 绑1.库.绑定版本 }))
    const 前 = fs.readFileSync(卡路径, 'utf8')
    const 旧 = await 面板('POST', { 动作: '绑定', 会话: 's1', 卡: 'B', 预期版本: v0 })
    验('面板绑定（预期版本过期）被拒、不改文件', Boolean(旧 && 旧.ok === false && String(旧.error).includes('人设卡已变化') && fs.readFileSync(卡路径, 'utf8') === 前), JSON.stringify(旧 && { ok: 旧.ok, error: 旧.error }))
    验('被拒时回最新卡库（版本 + 当前绑定）供刷新', Boolean(旧 && 旧.库 && 旧.库.绑定版本 === v0 + 1 && 旧.库.绑定.s1 === 'A'), JSON.stringify(旧 && 旧.库 && { v: 旧.库.绑定版本, s1: 旧.库.绑定.s1 }))
    const 现 = await 面板('POST', { 动作: '绑定', 会话: 's1', 卡: 'B', 预期版本: v0 + 1 })
    验('面板绑定带当前版本成功', Boolean(现 && 现.ok && 现.库.绑定.s1 === 'B' && 现.库.绑定版本 === v0 + 2), JSON.stringify(现 && { ok: 现.ok, v: 现.库 && 现.库.绑定版本 }))

    // 并发两个都带同一个当前版本：只成一个，另一个被拒（不互相覆盖）
    const 并发版 = 版()
    const [x1, x2] = await Promise.all([
      面板('POST', { 动作: '绑定', 会话: 's1', 卡: 'A', 预期版本: 并发版 }),
      面板('POST', { 动作: '绑定', 会话: 's1', 卡: 'B', 预期版本: 并发版 }),
    ])
    const 成 = [x1, x2].filter((x) => x && x.ok).length
    验('同版本并发两个绑定：只成一个', 成 === 1 && 版() === 并发版 + 1, JSON.stringify({ 成, v: 版(), 期望: 并发版 + 1 }))
  }

  // ── ② 甲→乙→甲：版本 +2，旧候选失效 ──
  {
    const T = '33333333-3333-4333-8333-333333333333'
    const rA = 人设绑定.绑定会话(卡路径, T, '甲')
    const vA = rA.版本
    const rB = 人设绑定.绑定会话(卡路径, T, '乙')
    const rA2 = 人设绑定.绑定会话(卡路径, T, '甲')
    验('甲→乙→甲：绑定版本每次 +1', Boolean(rA.ok && rB.ok && rA2.ok && rB.版本 === vA + 1 && rA2.版本 === vA + 2), JSON.stringify({ vA, vB: rB && rB.版本, vA2: rA2 && rA2.版本 }))
    const 前 = fs.readFileSync(卡路径, 'utf8')
    const 旧候 = 人设绑定.绑定会话(卡路径, T, '乙', 'codex', { 预期版本: vA })
    验('甲→乙→甲 后旧版本候选被拒、文件不动', Boolean(旧候 && 旧候.ok === false && String(旧候.error).includes('人设卡已变化') && 旧候.版本 === vA + 2 && fs.readFileSync(卡路径, 'utf8') === 前), JSON.stringify(旧候 && { ok: 旧候.ok, error: 旧候.error, v: 旧候.版本 }))
    验('旧候选被拒后绑定仍是甲', 读卡().绑定['codex:' + T] === 'A')
  }

  // ── ③ 写入口收件快照：旧 remember 不落到新卡 ──
  {
    const T = '44444444-4444-4444-8444-444444444444'
    const r0 = 人设绑定.绑定会话(卡路径, T, '甲')
    验('准备：会话先绑甲', Boolean(r0.ok && 读卡().绑定['codex:' + T] === 'A'))
    const 回包 = await 原样发([
      { id: 'b1', op: 'bind', harness: 'codex', threadId: T, 卡: '乙' },
      { id: 'm1', op: 'remember', harness: 'codex', threadId: T, args: { text: '旧任务不该落到新卡：紫色灯塔的海盐糖', scope: 'global' } },
    ])
    const 绑 = 按id(回包, 'b1')
    const 记 = 按id(回包, 'm1')
    验('同一批里 bind 成功', Boolean(绑 && 绑.ok === true && 绑.result && 绑.result.ok), JSON.stringify(绑))
    验('同一批里随后来的 remember 因绑定变化被拒', Boolean(记 && 记.ok === false && String(记.error).includes('绑定已变化')), JSON.stringify(记))
    验('被拒的 remember 没写进任何记忆库', !fs.existsSync(path.join(fish, '全局.json')) || !fs.readFileSync(path.join(fish, '全局.json'), 'utf8').includes('紫色灯塔的海盐糖'))
    验('会话现在是乙', 读卡().绑定['codex:' + T] === 'B')

    // 换卡后新的 remember 正常落到新卡乙
    const 新回 = await 原样发([
      { id: 'm2', op: 'remember', harness: 'codex', threadId: T, args: { text: '换卡后的新请求：紫色灯塔的薄荷糖', scope: 'global' } },
    ])
    const 新记 = 按id(新回, 'm2')
    验('换卡后新 remember 成功', Boolean(新记 && 新记.ok === true && 新记.result && 新记.result.ok), JSON.stringify(新记))
    const 全局 = JSON.parse(fs.readFileSync(path.join(fish, '全局.json'), 'utf8'))
    const 条 = (全局.memories || []).find((m) => String(m.text || '').includes('紫色灯塔的薄荷糖'))
    验('新 remember 落在乙卡名下', Boolean(条 && 条.人设卡 === 'B'), JSON.stringify(条 && { 人设卡: 条.人设卡 }))
  }

  // ── ④ 甲→乙→甲 后旧快照失效（同批 bind→bind→remember） ──
  {
    const T = '55555555-5555-4555-8555-555555555555'
    人设绑定.绑定会话(卡路径, T, '甲')
    const 回包 = await 原样发([
      { id: 'b2', op: 'bind', harness: 'codex', threadId: T, 卡: '乙' },
      { id: 'b3', op: 'bind', harness: 'codex', threadId: T, 卡: '甲' },
      { id: 'm3', op: 'remember', harness: 'codex', threadId: T, args: { text: '甲→乙→甲的旧候选：不写下来', scope: 'global' } },
    ])
    const b2 = 按id(回包, 'b2')
    const b3 = 按id(回包, 'b3')
    const m3 = 按id(回包, 'm3')
    验('同批两次换卡都成功', Boolean(b2 && b2.ok && b2.result && b2.result.ok && b3 && b3.ok && b3.result && b3.result.ok), JSON.stringify([b2, b3]))
    验('回到甲之后，旧快照的 remember 仍被拒', Boolean(m3 && m3.ok === false && String(m3.error).includes('绑定已变化')), JSON.stringify(m3))
    验('甲→乙→甲 后绑定回到甲且版本 +2', (() => {
      const 库 = 读卡()
      return 库.绑定['codex:' + T] === 'A' && 库.绑定版本 === (b2 && b2.result && b2.result.版本) + 1
    })(), JSON.stringify({ 绑: 读卡().绑定['codex:' + T], v: 版() }))
    验('甲→乙→甲的旧候选没写进记忆库', !fs.existsSync(path.join(fish, '全局.json')) || !fs.readFileSync(path.join(fish, '全局.json'), 'utf8').includes('甲→乙→甲的旧候选'))
  }

  // ── ⑤ 跨进程文件锁：别处持锁要等；过期锁清掉 ──
  {
    const 锁 = 卡路径 + '.lock'
    // 过期锁
    fs.writeFileSync(锁, 'stale', 'utf8')
    const 老 = new Date(Date.now() - 60000)
    fs.utimesSync(锁, 老, 老)
    const v = 版()
    const 过 = await 面板('POST', { 动作: '绑定', 会话: 's-stale', 卡: 'A', 预期版本: v })
    验('过期锁被清掉，操作照常成功', Boolean(过 && 过.ok && 过.库.绑定['s-stale'] === 'A' && !fs.existsSync(锁)), JSON.stringify(过 && { ok: 过.ok, error: 过.error }))

    // 子进程持锁 600ms，父进程此时来改卡：应该等锁放掉再写
    const 子脚本 = path.join(家, '持锁子.mjs')
    const 卡模块 = pathToFileURL(path.join(根, 'lib', '人设卡.js')).href
    fs.writeFileSync(子脚本, [
      `import { 人设卡加锁 } from ${JSON.stringify(卡模块)}`,
      `人设卡加锁(process.argv[2], () => {`,
      `  process.stdout.write('locked\\n')`,
      `  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 600)`,
      `}, { 超时毫秒: 5000 })`,
    ].join('\n'), 'utf8')
    const 子 = spawn(process.execPath, [子脚本, 卡路径], { env: process.env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true })
    let 子出 = ''
    子.stdout.setEncoding('utf8')
    子.stdout.on('data', (d) => { 子出 += d })
    await new Promise((resolve, reject) => {
      const 等 = setInterval(() => { if (子出.includes('locked')) { clearInterval(等); resolve() } }, 10)
      const 计 = setTimeout(() => { clearInterval(等); reject(new Error('子进程没拿到锁：' + 子出)) }, 5000)
      if (子出.includes('locked')) { clearInterval(等); clearTimeout(计); resolve(); return }
      子.on('exit', () => { if (!子出.includes('locked')) { clearInterval(等); clearTimeout(计); reject(new Error('子进程提前退出')) } })
    })
    const v锁 = 版()
    const 起 = Date.now()
    const 慢 = await 面板('POST', { 动作: '绑定', 会话: 's-slow', 卡: 'B', 预期版本: v锁 })
    const 耗 = Date.now() - 起
    await new Promise((resolve) => 子.on('exit', resolve))
    验('跨进程锁：别处持锁时面板操作会等（不并发写）', Boolean(慢 && 慢.ok && 慢.库.绑定['s-slow'] === 'B' && 耗 >= 300), JSON.stringify({ ok: 慢 && 慢.ok, 错: 慢 && 慢.error, 版本: 慢 && 慢.版本, 耗 }))
    验('操作结束后锁文件不残留', !fs.existsSync(锁))
  }
} catch (e) {
  fail++
  console.log('✗ 测试抛错：' + ((e && e.stack) || e))
}

console.log(fail ? ('✗ ' + fail + ' 项没过 / 通过 ' + pass) : ('全过 ' + pass + ' 项'))
process.exitCode = fail ? 1 : 0
