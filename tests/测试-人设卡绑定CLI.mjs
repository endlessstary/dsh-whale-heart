// 测试：人设卡绑定 / 换卡 / 解绑 CLI（2026-12-18）
//   绑定 / 换卡 / 解绑走 DSH 的唯一写入口（DSH 没开 → 暂不可写，不写文件）；list 只读。
//   覆盖：list / bind / 换卡 / 同卡重绑 / unbind / 不存在卡 / 坏文件不覆盖 / 预期版本 / 不碰 DSH 原绑定；
//   还验证绑定后 Codex 只读桥按新卡读记忆（换卡换记忆、解绑回无卡组）。
import './_isolated.mjs'
import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const 根 = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const cli = path.join(根, 'bridge', 'whale-bind.mjs')
const 家 = process.env.USERPROFILE
const 卡路径 = path.join(家, '.dsh', 'emotion-memory', '人设卡.json')
const fish = path.join(家, '.dsh', 'fish-memory')
fs.mkdirSync(path.dirname(卡路径), { recursive: true })
fs.mkdirSync(fish, { recursive: true })

const dsh会话 = '11111111-1111-4111-8111-111111111111'
const 线程 = '22222222-2222-4222-8222-222222222222'
const 写卡 = (j) => fs.writeFileSync(卡路径, JSON.stringify(j, null, 2), 'utf8')
const 原卡 = {
  卡: [{ id: 'A', 名: '甲' }, { id: 'B', 名: '乙' }],
  绑定: { [dsh会话]: 'A' },
}
写卡(原卡)
fs.writeFileSync(path.join(家, '.dsh', 'emotion-memory', 'config.json'), JSON.stringify({ 记忆门槛: 0.05, 一次想起几条: 3 }), 'utf8')
const now = new Date().toISOString()
const m = (id, text, 人设卡) => ({ id, text, at: now, createdAt: now, importance: 0.9, ...(人设卡 ? { 人设卡 } : {}) })
fs.writeFileSync(path.join(fish, '全局.json'), JSON.stringify({
  version: 2, policy: {}, traces: [], deleted: [],
  memories: [m('a1', '甲卡私语：蓝色海湾的苹果酒', 'A'), m('b1', '乙卡私语：红色峡谷的蛋糕', 'B'), m('u1', '无卡私语：绿色平原的南瓜汤')],
}), 'utf8')

// 起 DSH 插件（stub ctx）：挂上写入口命名管道
const plugin = await import(new URL('../lib/index.js', import.meta.url).href)
const 写口 = await import(new URL('../lib/写入口.js', import.meta.url).href)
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

const 睡 = (ms) => new Promise((r) => setTimeout(r, ms))
const { 查记忆 } = await import(new URL('../lib/只读桥.js', import.meta.url).href)
const 读卡 = () => JSON.parse(fs.readFileSync(卡路径, 'utf8'))

function 跑(参数, env补 = {}, 原始 = false) {
  return new Promise((resolve) => {
    const argv2 = 原始 ? 参数 : [...参数, '--json']
    const child = spawn(process.execPath, [cli, ...argv2], {
      env: { ...process.env, ...env补 }, cwd: 根, windowsHide: true,
    })
    let out = '', err = ''
    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stdout.on('data', (d) => { out += d })
    child.stderr.on('data', (d) => { err += d })
    child.on('error', (e) => resolve({ status: -1, stdout: out, stderr: String(e) }))
    child.on('close', (code) => resolve({ status: code, stdout: out, stderr: err }))
  })
}
const 拆 = (r) => { try { return JSON.parse(r.stdout) } catch { return null } }

let pass = 0, fail = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) pass++; else { fail++; console.log('✗ ' + 名 + '  ' + 详情) } }

try {
  // 等写入口就绪（令牌文件出现后再留一点 listen 时间）
  let 就绪 = false
  for (let i = 0; i < 60; i++) {
    if (fs.existsSync(写口.写入口token文件(写口.默认配置目录()))) { 就绪 = true; break }
    await 睡(50)
  }
  验('DSH 起了写入口（token 文件出现）', 就绪)
  await 睡(150)

  // list 能看到 DSH 原绑定和绑定版本
  let r = await 跑(['list'])
  let j = 拆(r)
  验('list 成功且看到 DSH 原绑定', r.status === 0 && j && j.ok && j.绑定.some((b) => b.键 === dsh会话 && b.卡名 === '甲' && b.宿主 === 'dsh'), r.stdout.slice(0, 200))
  验('list 带上绑定版本', Boolean(j && Number.isInteger(j.版本) && j.版本 === 0), String(j && j.版本))

  // 绑到甲卡（走写入口）
  r = await 跑(['bind', 线程, '甲'])
  j = 拆(r)
  验('bind 裸线程号 + 卡名', r.status === 0 && j && j.ok && j.未变 === false && j.键 === 'codex:' + 线程 && j.卡.名 === '甲', r.stdout.slice(0, 200))
  验('文件里写进了 codex:<id> → A', 读卡().绑定['codex:' + 线程] === 'A')
  验('DSH 原绑定没被碰', 读卡().绑定[dsh会话] === 'A')
  验('bind 后绑定版本 +1', Boolean(j && j.版本 === 1), String(j && j.版本))
  const 甲 = 查记忆(线程, '私语', { 工作区: path.join(家, 'proj') })
  验('绑甲后只读桥看到甲卡私语，不串乙 / 无卡', 甲.ok && 甲.文本.includes('蓝色海湾') && !甲.文本.includes('红色峡谷') && !甲.文本.includes('绿色平原'), 甲.文本)

  // 换卡到乙（带 codex: 前缀也认）
  r = await 跑(['bind', 'codex:' + 线程, '乙'])
  j = 拆(r)
  验('换卡：旧卡甲 → 新卡乙', r.status === 0 && j && j.ok && j.未变 === false && j.旧卡 && j.旧卡.名 === '甲' && j.卡.名 === '乙', r.stdout.slice(0, 200))
  验('换卡后文件里是 B、版本 +1', 读卡().绑定['codex:' + 线程] === 'B' && 读卡().绑定版本 === 2, JSON.stringify({ 绑: 读卡().绑定['codex:' + 线程], 版本: 读卡().绑定版本 }))
  const 乙 = 查记忆(线程, '私语', { 工作区: path.join(家, 'proj') })
  验('换卡后只读桥看到乙卡私语，看不到甲', 乙.ok && 乙.文本.includes('红色峡谷') && !乙.文本.includes('蓝色海湾'), 乙.文本)

  // 同卡重绑 = 未变，字节不变
  const 前 = fs.readFileSync(卡路径, 'utf8')
  r = await 跑(['bind', 线程, '乙'])
  j = 拆(r)
  验('同卡重绑标记未变且文件没动', r.status === 0 && j && j.ok && j.未变 === true && fs.readFileSync(卡路径, 'utf8') === 前, r.stdout.slice(0, 160))

  // --expect：版本匹配才改；版本过期被拒且文件不动
  r = await 跑(['bind', 线程, '甲', '--expect', '2'])
  j = 拆(r)
  验('--expect 匹配时换卡成功', r.status === 0 && j && j.ok && j.卡.名 === '甲' && j.版本 === 3, r.stdout.slice(0, 200))
  const 前2 = fs.readFileSync(卡路径, 'utf8')
  r = await 跑(['bind', 线程, '乙', '--expect', '2'])
  j = 拆(r)
  验('--expect 过期被拒且不写文件', r.status === 1 && j && j.ok === false && String(j.error).includes('人设卡已变化') && j.版本 === 3 && fs.readFileSync(卡路径, 'utf8') === 前2, r.stdout.slice(0, 200))

  // 解绑 → 变成无卡组
  r = await 跑(['unbind', 'codex:' + 线程])
  j = 拆(r)
  验('unbind 成功并记下旧卡甲', r.status === 0 && j && j.ok && j.未变 === false && j.旧卡 && j.旧卡.名 === '甲' && j.版本 === 4, r.stdout.slice(0, 160))
  验('解绑后文件里没有这个键', 读卡().绑定['codex:' + 线程] === undefined)
  const 无卡 = 查记忆(线程, '私语', { 工作区: path.join(家, 'proj') })
  验('解绑后只读桥走无卡组（无卡共享层），看不到甲 / 乙', 无卡.ok && 无卡.文本.includes('绿色平原') && !无卡.文本.includes('蓝色海湾') && !无卡.文本.includes('红色峡谷'), 无卡.文本)
  r = await 跑(['unbind', 线程])
  j = 拆(r)
  验('重复解绑标记未变', r.status === 0 && j && j.ok && j.未变 === true && j.版本 === 4, r.stdout.slice(0, 160))

  // 不存在的卡 / 缺参数
  const 前3 = fs.readFileSync(卡路径, 'utf8')
  r = await 跑(['bind', 线程, '不存在的卡'])
  j = 拆(r)
  验('不存在的卡被拒且不写文件', r.status === 1 && j && j.ok === false && String(j.error).includes('没有这张现役人设卡') && fs.readFileSync(卡路径, 'utf8') === 前3, r.stdout.slice(0, 200))
  r = await 跑(['bind', 线程])
  j = 拆(r)
  验('缺参数报用法错', r.status === 2 && j && j.ok === false, r.stdout.slice(0, 160))

  // 坏文件不覆盖（写入口读不了 → 报错，文件原样）
  fs.writeFileSync(卡路径, '{', 'utf8')
  r = await 跑(['bind', 线程, '甲'])
  j = 拆(r)
  验('人设卡坏了：bind 报错且不覆盖文件', r.status === 1 && j && j.ok === false && String(j.error).includes('读人设卡失败') && fs.readFileSync(卡路径, 'utf8') === '{', r.stdout.slice(0, 160))
  r = await 跑(['list'])
  验('人设卡坏了：list 报错', r.status === 1 && 拆(r) && 拆(r).ok === false)
  写卡(原卡)

  // DSH 没开：明确暂不可写，不偷偷写文件
  const 别的 = path.join(家, '别的dsh')
  fs.mkdirSync(别的, { recursive: true })
  const 前4 = fs.readFileSync(卡路径, 'utf8')
  r = await 跑(['bind', 线程, '甲'], { DSH_HOME: 别的 })
  j = 拆(r)
  验('DSH 没开：bind 报暂不可写且不写文件', r.status === 1 && j && j.ok === false && String(j.error).includes('暂不可写') && fs.readFileSync(卡路径, 'utf8') === 前4, r.stdout.slice(0, 200))
  r = await 跑(['unbind', 线程], { DSH_HOME: 别的 })
  j = 拆(r)
  验('DSH 没开：unbind 报暂不可写且不写文件', r.status === 1 && j && j.ok === false && String(j.error).includes('暂不可写') && fs.readFileSync(卡路径, 'utf8') === 前4, r.stdout.slice(0, 200))

  // 文本输出带共享范围 / 换卡方式；不再提醒开新会话
  const 文本 = await 跑(['bind', 线程, '甲'], {}, true)
  验('普通输出带绑定成功、共享范围、换卡方式，不提醒新开会话', 文本.status === 0 && 文本.stdout.includes('✓ 已绑定') && 文本.stdout.includes('共享范围') && 文本.stdout.includes('换卡方式') && !文本.stdout.includes('新开会话'), 文本.stdout.slice(0, 220))
} catch (e) {
  fail++
  console.log('✗ 测试抛错：' + ((e && e.stack) || e))
}

console.log(fail ? ('✗ ' + fail + ' 项没过 / 通过 ' + pass) : ('全过 ' + pass + ' 项'))
process.exitCode = fail ? 1 : 0
