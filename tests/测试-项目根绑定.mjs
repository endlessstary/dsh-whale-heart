// 测试：项目根绑定 + 区域库归属（2026-12-18 第二项）
//   ① bind --root：写入口保存规范化项目根 + 区域库文件归属（项目根.json）；子目录 / 大小写 / 斜杠 / 符号链接认同一个根与库；
//   ② --root 指到已确认根的子目录：归到上级根，不另开库；
//   ③ 旧区域库归属不明（文件在、项目根表没记录）→ 暂停区域读写，旧文件保留；bind --root 显式确认后才认领，内容不动；
//   ④ DSH 登记工作区的子目录启动：认登记的项目根与目录键（不换库）；
//   ⑤ 换卡后新外部项目第一次写区域：写入口先记下归属，子目录启动接着用；
//   ⑥ 旧目录改名：旧绑定/旧库不自动认到新路径上；新路径不读旧库；
//   ⑦ --root 不存在：拒绝且不改绑定/项目根表。
import './_isolated.mjs'
import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const 根 = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const cli = path.join(根, 'bridge', 'whale-bind.mjs')
const 家 = process.env.USERPROFILE
const dsh = process.env.DSH_HOME
const emo = path.join(dsh, 'emotion-memory')
const fish = path.join(dsh, 'fish-memory')
for (const d of [emo, fish]) fs.mkdirSync(d, { recursive: true })

// 目录夹具
const ext = path.join(家, 'extproj')
const extSub = path.join(ext, 'src')
const extDeep = path.join(ext, 'src', 'a')
const ext2 = path.join(家, 'extproj2')
const ext2Sub = path.join(ext2, 'sub')
const reg = path.join(家, 'regproj')
const regSub = path.join(reg, 'lib')
const oldproj = path.join(家, '旧项目归属')
const renameold = path.join(家, 'renameold')
const renamenew = path.join(家, 'renamenew')
for (const d of [ext, extSub, extDeep, ext2, ext2Sub, reg, regSub, oldproj, renameold]) fs.mkdirSync(d, { recursive: true })

const 卡路径 = path.join(emo, '人设卡.json')
fs.writeFileSync(卡路径, JSON.stringify({
  卡: [{ id: 'A', 名: '甲' }, { id: 'B', 名: '乙' }],
  绑定: {},
}, null, 2), 'utf8')
fs.writeFileSync(path.join(emo, 'config.json'), JSON.stringify({ 记忆门槛: 0.05, 一次想起几条: 3 }), 'utf8')
fs.mkdirSync(path.join(dsh, 'storages'), { recursive: true })
fs.writeFileSync(path.join(dsh, 'storages', 'workspace.json'), JSON.stringify({
  tables: { workspaces: { wreg: { path: reg, title: 'reg', sessionIds: [] } } },
}), 'utf8')

// DSH 登记工作区 reg 的区域库（人设卡甲的记忆）
const now = new Date().toISOString()
const 条 = (id, text, 人设卡) => ({ id, text, at: now, createdAt: now, importance: 0.9, ...(人设卡 ? { 人设卡 } : {}) })
const 库 = (memories) => ({ version: 2, policy: {}, traces: [], deleted: [], memories })
const 写JSON = (p, j) => fs.writeFileSync(p, JSON.stringify(j, null, 2), 'utf8')
const 读JSON = (p) => JSON.parse(fs.readFileSync(p, 'utf8'))
const 显 = (p) => path.resolve(p).replace(/\\/g, '/').replace(/\/+$/, '')
const 归 = (p) => 显(p).toLowerCase()

const plugin = await import(new URL('../lib/index.js', import.meta.url).href)
const 写口 = await import(new URL('../lib/写入口.js', import.meta.url).href)
const 后端 = await import(new URL('../lib/记忆后端.js', import.meta.url).href)
const 项目根 = await import(new URL('../lib/项目根.js', import.meta.url).href)

const 注册区 = 后端.工作区目录名(reg)
写JSON(path.join(fish, 'ws_' + 注册区 + '.json'), 库([条('reg1', '登记项目的区域记忆：青苔石阶上的白米饭', 'A')]))

// 起 DSH 插件（stub ctx）：写入口 + 面板路由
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
function 跑(参数, env补 = {}, 原始 = false) {
  return new Promise((resolve) => {
    const argv2 = 原始 ? 参数 : [...参数, '--json']
    const child = spawn(process.execPath, [cli, ...argv2], { env: { ...process.env, ...env补 }, cwd: 根, windowsHide: true })
    let out = '', err = ''
    child.stdout.setEncoding('utf8'); child.stderr.setEncoding('utf8')
    child.stdout.on('data', (d) => { out += d })
    child.stderr.on('data', (d) => { err += d })
    child.on('error', (e) => resolve({ status: -1, stdout: out, stderr: String(e) }))
    child.on('close', (code) => resolve({ status: code, stdout: out, stderr: err }))
  })
}
const 拆 = (r) => { try { return JSON.parse(r.stdout) } catch { return null } }
const 记 = async (threadId, 工作区, text, scope = 'region', importance = 0.5) => {
  const 回 = await 写口.发写请求({
    op: 'remember', harness: 'codex', threadId, workspace: 工作区,
    args: { text, importance, scope },
  })
  return 回 && 回.ok === true && 回.result && 回.result.ok === true ? 回.result : { ok: false, error: (回 && (回.error || (回.result && 回.result.message))) || '写入失败' }
}
const 可见 = (threadId, text, 工作区) => {
  const 库 = 后端.loadStore('session-codex:' + threadId, true, 工作区 ? { 工作区 } : {})
  return (库.memories || []).some((m) => String(m && m.text || '').includes(text))
}
const 核 = (p, threadId = '') => 后端.核实工作区(p, threadId ? { 会话: 'session-codex:' + threadId } : {})

const T1 = 'a0000000-0000-4000-8000-000000000001'
const T2 = 'a0000000-0000-4000-8000-000000000002'
const T3 = 'a0000000-0000-4000-8000-000000000003'
const T4 = 'a0000000-0000-4000-8000-000000000004'
const T5 = 'a0000000-0000-4000-8000-000000000005'
const T6 = 'a0000000-0000-4000-8000-000000000006'
const T8 = 'a0000000-0000-4000-8000-000000000008'

let pass = 0, fail = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) pass++; else { fail++; console.log('✗ ' + 名 + '  ' + 详情) } }

try {
  // 等写入口就绪
  let 就绪 = false
  for (let i = 0; i < 60; i++) {
    if (写口.读token(写口.默认配置目录())) { 就绪 = true; break }
    await 睡(50)
  }
  验('DSH 写入口已就绪', 就绪)
  await 睡(150)

  // ── ① bind --root：保存规范化项目根 + 区域库归属 ──
  let r = await 跑(['bind', T1, '甲', '--root', ext])
  let j = 拆(r)
  const 根键 = 归(ext)
  const 表1 = 项目根.读项目根表()
  const 根条 = 表1.ok ? 表1.表.根[根键] : null
  const 外键 = 根条 && 根条.键
  const 外文 = 根条 && 根条.文件
  验('bind --root 成功并回项目根', Boolean(r.status === 0 && j && j.ok && j.项目根 && String(j.项目根.根).toLowerCase() === 显(ext).toLowerCase()), r.stdout.slice(0, 240))
  验('项目根归属表记下规范化根 / 键 / 区域库文件', Boolean(表1.ok && 根条 && /^x[0-9a-f]{16}$/.test(String(外键)) && 外文 === 'ws_' + 外键 + '.json'), JSON.stringify(根条))
  验('线程绑定的项目根记下了（codex:T1）', Boolean(表1.ok && 表1.表.线程['codex:' + T1] && 表1.表.线程['codex:' + T1].根 === 根键), JSON.stringify(表1.ok && 表1.表.线程))
  验('人设卡绑定同时写进去了', Boolean(读JSON(卡路径).绑定['codex:' + T1] === 'A'))
  验('只确认归属、不提前建空区域库', !fs.existsSync(path.join(fish, 外文)))

  // 子目录 / 大小写 / 斜杠 / 尾部斜杠启动：都认同一个根与区域键
  const 下1 = 核(extSub, T1), 下2 = 核(extDeep, T1)
  验('线程绑定的根：子目录启动不换库', Boolean(下1.ok && 下2.ok && 下1.键 === 外键 && 下2.键 === 外键 && 下1.归属 === '已确认'), JSON.stringify([下1, 下2]))
  const 无线程下 = 核(extSub)
  验('没带线程号时：已确认根的上级匹配也认同一个库', Boolean(无线程下.ok && 无线程下.键 === 外键), JSON.stringify(无线程下))
  const 斜杠 = ext.split(path.sep).join('/')
  const 小写盘 = /^[A-Za-z]:/.test(ext) ? ext[0].toLowerCase() + ext.slice(1) : ext
  const 变体们 = [斜杠, 斜杠 + '/', 小写盘, 小写盘.replace(/\\/g, '/')]
  const 变体果 = 变体们.map((p) => 核(p, T1))
  验('大小写盘符 / 斜杠 / 尾部斜杠：区域键一样', 变体果.every((x) => x.ok && x.键 === 外键), JSON.stringify(变体果))

  // 符号链接（junction）：指到项目根 / 根的根 → 同一个真实根与库
  const 链 = path.join(家, 'ext-link')
  let 链成 = false
  try { fs.symlinkSync(ext, 链, 'junction'); 链成 = true } catch { 链成 = false }
  验('建 junction 成功（符号链接用例）', 链成)
  if (链成) {
    const 链核 = 核(链, T1), 链子核 = 核(path.join(链, 'src'), T1), 链无线程 = 核(链)
    验('符号链接指到项目根 / 子目录：认同一个根与区域键', Boolean(链核.ok && 链子核.ok && 链无线程.ok && 链核.键 === 外键 && 链子核.键 === 外键 && 链无线程.键 === 外键), JSON.stringify([链核, 链子核, 链无线程]))
  }

  // --root 指到子目录：归到已确认的上级根，不另开库
  r = await 跑(['bind', T2, '乙', '--root', extSub])
  j = 拆(r)
  const 表2 = 项目根.读项目根表()
  验('--root 子目录：归到上级项目根并标出来', Boolean(r.status === 0 && j && j.ok && j.项目根 && String(j.项目根.根).toLowerCase() === 显(ext).toLowerCase() && j.项目根.键 === 外键 && j.项目根.从), r.stdout.slice(0, 260))
  验('--root 子目录：线程映射到上级根、不新增第二份归属', Boolean(表2.ok && 表2.表.线程['codex:' + T2] && 表2.表.线程['codex:' + T2].根 === 根键 && !表2.表.根[归(extSub)]), JSON.stringify(表2.ok && Object.keys(表2.表.根)))
  验('T2 人设卡绑到乙', Boolean(读JSON(卡路径).绑定['codex:' + T2] === 'B'))

  // 列表显示项目根
  r = await 跑(['list'])
  j = 拆(r)
  const 列T1 = j && j.ok ? j.绑定.find((b) => b.键 === 'codex:' + T1) : null
  验('list 显示线程的项目根与区域库文件', Boolean(列T1 && 列T1.项目根 && String(列T1.项目根.根).toLowerCase() === 显(ext).toLowerCase() && 列T1.项目根.文件 === 外文), JSON.stringify(列T1))

  // 文本输出：同卡重绑 + --root 会显示项目根
  const 文本 = await 跑(['bind', T1, '甲', '--root', ext], {}, true)
  验('文本输出带项目根 / 区域库 / 同卡未变', Boolean(文本.status === 0 && 文本.stdout.includes('已经是这张卡了') && 文本.stdout.includes('项目根：') && 文本.stdout.includes('区域库') && 文本.stdout.includes(外文)), 文本.stdout.slice(0, 260))

  // ── ④ DSH 登记工作区的子目录启动：认登记根与目录键 ──
  r = await 跑(['bind', T4, '甲'])
  j = 拆(r)
  验('准备：T4 绑甲（不带项目根）', Boolean(r.status === 0 && j && j.ok && 读JSON(卡路径).绑定['codex:' + T4] === 'A'), r.stdout.slice(0, 160))
  const 登记核 = 核(regSub, T4), 登记根核 = 核(reg, T4)
  验('登记工作区的子目录：归到登记根、用 DSH 目录键', Boolean(登记核.ok && 登记根核.ok && 登记核.键 === 注册区 && 登记根核.键 === 注册区 && 登记核.归属 === 'dsh'), JSON.stringify([登记核, 登记根核]))
  验('登记工作区的子目录启动读得到同区域记忆（同卡）', 可见(T4, '登记项目的区域记忆', regSub))

  // ── ③ 旧区域库归属不明 → 暂停；显式 bind --root 确认后才认领（文件内容不动） ──
  const 旧初 = 核(oldproj)
  const 旧键 = 旧初.ok ? 旧初.键 : ''
  const 旧文 = 'ws_' + 旧键 + '.json'
  const 旧区路径 = path.join(fish, 旧文)
  if (旧初.ok) 写JSON(旧区路径, 库([条('old1', '旧区域库的青色风筝：归属待确认', 'A')]))
  const 旧前 = fs.existsSync(旧区路径) ? fs.readFileSync(旧区路径, 'utf8') : ''
  const 旧停 = 核(oldproj), 旧停读 = 核(oldproj, T4)
  验('旧区域库文件没归属记录：停用该区域', Boolean(旧初.ok && 旧初.归属 === '新' && 旧停.ok === false && /归属还没确认/.test(String(旧停.错)) && 旧停读.ok === false), JSON.stringify({ 旧初, 旧停, 旧停读 }))
  验('归属不明时读不到旧区域记忆（旧文件还在）', Boolean(旧前 && !可见(T4, '旧区域库的青色风筝', oldproj) && fs.readFileSync(旧区路径, 'utf8') === 旧前))
  r = await 跑(['bind', T5, '甲', '--root', oldproj])
  j = 拆(r)
  验('bind --root 显式确认后认领归属（同键）', Boolean(r.status === 0 && j && j.ok && j.项目根 && j.项目根.键 === 旧键 && j.项目根.文件 === 旧文), r.stdout.slice(0, 240))
  验('认领不改旧区域库内容', fs.readFileSync(旧区路径, 'utf8') === 旧前)
  const 旧认 = 核(oldproj, T5)
  验('确认后区域恢复可用、读到旧记忆（同卡）', Boolean(旧认.ok && 旧认.归属 === '已确认' && 可见(T5, '旧区域库的青色风筝', oldproj)), JSON.stringify(旧认))

  // ── ⑤ 换卡后新外部项目第一次写区域：写入口记下归属 ──
  r = await 跑(['bind', T3, '甲'])
  j = 拆(r)
  验('准备：T3 绑甲（不带项目根）', Boolean(r.status === 0 && j && j.ok), r.stdout.slice(0, 160))
  const 新写 = await 记(T3, ext2, '外部新项目区域记忆：月光下的蓝莓派', 'region')
  const 表3 = 项目根.读项目根表()
  const 新键 = 表3.ok ? (表3.表.根[归(ext2)] && 表3.表.根[归(ext2)].键) : ''
  const 新文 = 表3.ok ? (表3.表.根[归(ext2)] && 表3.表.根[归(ext2)].文件) : ''
  验('新外部项目第一次写区域成功', Boolean(新写.ok), JSON.stringify(新写))
  验('写入口记下新外部项目的根 / 键 / 区域库文件', Boolean(表3.ok && 新键 && /^x[0-9a-f]{16}$/.test(新键) && 新文 === 'ws_' + 新键 + '.json' && fs.existsSync(path.join(fish, 新文))), JSON.stringify(表3.ok && 表3.表.根[归(ext2)]))
  验('自动记归属不替线程绑根（线程项目根还是空的）', Boolean(表3.ok && !表3.表.线程['codex:' + T3]))
  验('新项目区域记忆落在甲卡名下', (() => {
    const 库 = 读JSON(path.join(fish, 新文))
    return (库.memories || []).some((m) => String(m.text || '').includes('月光下的蓝莓派') && m.人设卡 === 'A')
  })())
  const 新子 = 核(ext2Sub, T3)
  验('新外部项目子目录启动：归到已记的项目根、同一个库', Boolean(新子.ok && 新子.键 === 新键), JSON.stringify(新子))
  验('新外部项目子目录启动读得到区域记忆', 可见(T3, '月光下的蓝莓派', ext2Sub))

  // ── ⑥ 旧目录改名：旧库/旧绑定不自动认到新路径上 ──
  r = await 跑(['bind', T6, '甲', '--root', renameold])
  j = 拆(r)
  const 改前键 = j && j.ok && j.项目根 ? j.项目根.键 : ''
  const 改前写 = await 记(T6, renameold, '改名前的区域记忆：旧门牌号', 'region')
  const 改前区文 = 'ws_' + 改前键 + '.json'
  const 改前区路径 = path.join(fish, 改前区文)
  const 改前字节 = fs.existsSync(改前区路径) ? fs.readFileSync(改前区路径, 'utf8') : ''
  验('准备：改名前的区域记忆写进去了', Boolean(r.status === 0 && 改前写.ok && 改前字节.includes('旧门牌号')), JSON.stringify({ r: r.stdout.slice(0, 120), 写: 改前写 }))
  fs.renameSync(renameold, renamenew)
  const 改后线程核 = 核(renamenew, T6)
  验('目录改名后：线程绑定的旧根不再套到新路径上（区域停用）', Boolean(改后线程核.ok === false && /不在绑定的项目根里/.test(String(改后线程核.错))), JSON.stringify(改后线程核))
  fs.mkdirSync(path.join(renamenew, 'sub'), { recursive: true })
  const 改后无线程 = 核(renamenew), 改后子 = 核(path.join(renamenew, 'sub'), T4)
  验('目录改名后：新路径不认旧区域键（自己算新键，不含旧内容）', Boolean(改后无线程.ok && 改后子.ok && 改后无线程.键 !== 改前键 && 改后子.键 !== 改前键), JSON.stringify({ 改后无线程, 改后子 }))
  验('目录改名后：旧区域库还在、一个字节没动，新路径读不到旧记忆', Boolean(fs.existsSync(改前区路径) && fs.readFileSync(改前区路径, 'utf8') === 改前字节 && !可见(T4, '旧门牌号', renamenew)))

  // ── ⑦ --root 不存在：拒绝且不改绑定 / 项目根表 ──
  const 卡前 = fs.readFileSync(卡路径, 'utf8')
  const 表前 = fs.existsSync(项目根.项目根表文件()) ? fs.readFileSync(项目根.项目根表文件(), 'utf8') : ''
  r = await 跑(['bind', T8, '甲', '--root', path.join(家, '不存在的项目根')])
  j = 拆(r)
  验('--root 不存在：拒绝且不改人设卡绑定 / 项目根表', Boolean(r.status === 1 && j && j.ok === false && String(j.error).includes('项目根不存在或不是目录') && fs.readFileSync(卡路径, 'utf8') === 卡前 && (fs.existsSync(项目根.项目根表文件()) ? fs.readFileSync(项目根.项目根表文件(), 'utf8') : '') === 表前), r.stdout.slice(0, 240))
  r = await 跑(['bind', T8, '不存在的卡', '--root', ext])
  j = 拆(r)
  验('不存在的卡 + --root：拒绝且不记项目根', Boolean(r.status === 1 && j && j.ok === false && String(j.error).includes('没有这张现役人设卡') && !(项目根.读项目根表().表.线程['codex:' + T8]) && 读JSON(卡路径).绑定['codex:' + T8] === undefined), r.stdout.slice(0, 220))
  r = await 跑(['bind', T8, '甲', '--root'])
  j = 拆(r)
  验('--root 缺参数报用法错', r.status === 2 && j && j.ok === false, r.stdout.slice(0, 160))
} catch (e) {
  fail++
  console.log('✗ 测试抛错：' + ((e && e.stack) || e))
}

console.log(fail ? ('✗ ' + fail + ' 项没过 / 通过 ' + pass) : ('全过 ' + pass + ' 项'))
process.exitCode = fail ? 1 : 0
