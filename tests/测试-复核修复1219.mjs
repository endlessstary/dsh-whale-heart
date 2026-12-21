import './_isolated.mjs'
// 测试：2026-12-19 GPT 复核后的回归（可单测的部分）
//   node 测试-复核修复1219.mjs
//   覆盖：候选待用新键 / 重叠 / 卡信息、配置读坏按关、操作账单条损坏保留并拒绝重放、
//         标回顾保存前核对正文 / 原话、原话日志缓存随文件变化失效。
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'

const 家 = process.env.USERPROFILE
const dsh = path.join(家, '.dsh')
const emo = path.join(dsh, 'emotion-memory')
const fish = path.join(dsh, 'fish-memory')
for (const d of [emo, fish]) fs.mkdirSync(d, { recursive: true })

const 待用 = await import(new URL('../lib/候选待用.js', import.meta.url).href)
const 操作账 = await import(new URL('../lib/操作账.js', import.meta.url).href)
const 记忆后端 = await import(new URL('../lib/记忆后端.js', import.meta.url).href)
const 记忆 = await import(new URL('../lib/memory.js', import.meta.url).href)
const 回顾 = await import(new URL('../lib/回顾.js', import.meta.url).href)

let 过 = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) { 过++; console.log('✓ ' + 名) } else { console.log('✗ ' + 名 + '  ' + 详情); process.exitCode = 1 } }

// ① 配置读坏按关（首次没有配置才默认开）
{
  const f = path.join(家, 'cfg-test.json')
  try { fs.unlinkSync(f) } catch { /* ignore */ }
  验('配置不存在（首次）→ 默认开', 待用.落账候选开着(f) === true)
  fs.writeFileSync(f, JSON.stringify({ 外部落账候选: true }), 'utf8')
  验('配置 true → 开', 待用.落账候选开着(f) === true)
  fs.writeFileSync(f, JSON.stringify({ 外部落账候选: false }), 'utf8')
  验('配置 false → 关', 待用.落账候选开着(f) === false)
  fs.writeFileSync(f, JSON.stringify({ 外部落账候选: 'false' }), 'utf8')
  验('开关类型不合法 → 按关', 待用.落账候选开着(f) === false)
  fs.writeFileSync(f, '{ 坏掉的 json', 'utf8')
  验('配置 JSON 坏了 → 按关', 待用.落账候选开着(f) === false)
  fs.writeFileSync(f, '[]', 'utf8')
  验('配置顶层不是对象 → 按关', 待用.落账候选开着(f) === false)
  fs.unlinkSync(f)
}

// ② 候选待用：宿主分开、轮次分开、卡信息、Claude 重叠
{
  const 文件 = path.join(家, '待用-test.json')
  try { fs.unlinkSync(文件) } catch { /* ignore */ }
  const T = 'same-id-123'
  待用.记待用(T, 't1', 'codex 第一句', { 宿主: 'codex', 卡id: 'A', 绑定版本: 3, 文件 })
  待用.记待用(T, 't2', 'codex 第二句', { 宿主: 'codex', 卡id: 'A', 绑定版本: 3, 文件 })
  const c1 = 待用.取待用(T, 't1', { 宿主: 'codex', 文件 })
  const c2 = 待用.取待用(T, 't2', { 宿主: 'codex', 文件 })
  验('Codex：不同轮次各存各的，不互相覆盖', c1?.话 === 'codex 第一句' && c2?.话 === 'codex 第二句')
  验('候选待用记下提交时的卡 id / 绑定版本', c1?.卡id === 'A' && c1?.绑定版本 === 3)
  验('同 id 不同宿主不串（claude 那边没有）', 待用.取待用(T, '', { 宿主: 'claude', 文件 }) === null)
  待用.记待用(T, '', 'claude 第一句', { 宿主: 'claude', 卡id: 'B', 绑定版本: 1, 文件 })
  验('Claude 单句正常暂存', 待用.取待用(T, '', { 宿主: 'claude', 文件 })?.话 === 'claude 第一句')
  待用.记待用(T, '', 'claude 第二句', { 宿主: 'claude', 卡id: 'B', 绑定版本: 1, 文件 })
  const 重 = 待用.取待用(T, '', { 宿主: 'claude', 文件 })
  验('Claude 前一条没收尾又来一条 → 标重叠', 重 && 重.重叠 === true && 重.话 === 'claude 第二句')
  待用.清待用(T, '', { 宿主: 'claude', 文件 })
  验('清掉 Claude 暂存后不再重叠', 待用.取待用(T, '', { 宿主: 'claude', 文件 }) === null)
  待用.记待用(T, '', 'claude 新一轮', { 宿主: 'claude', 卡id: 'B', 绑定版本: 1, 文件 })
  const 新 = 待用.取待用(T, '', { 宿主: 'claude', 文件 })
  验('清掉之后再记 → 不再带重叠标记', 新 && 新.重叠 === false && 新.话 === 'claude 新一轮')
  fs.unlinkSync(文件)
}

// ③ 操作账：单条损坏保留、不许重放、下一笔写入也不抹掉
{
  const 文件 = path.join(家, '账-test.json')
  try { fs.unlinkSync(文件) } catch { /* ignore */ }
  const k1 = JSON.stringify(['codex', 'T', 'turn1', 'call1'])
  const k2 = JSON.stringify(['codex', 'T', 'turn1', 'call2'])
  操作账.记操作(文件, k1, { 宿主: 'codex', 线程: 'T', 轮次: 'turn1', 调用: 'call1', 摘要: 'abc', 状态: '完成', 回: { ok: true } })
  操作账.记操作(文件, k2, { 宿主: 'codex', 线程: 'T', 轮次: 'turn1', 调用: 'call2', 摘要: 'def', 状态: '完成', 回: { ok: true } })
  const 原 = JSON.parse(fs.readFileSync(文件, 'utf8'))
  原.记录[k1].摘要 = null
  fs.writeFileSync(文件, JSON.stringify(原, null, 2), 'utf8')
  const 读 = 操作账.读操作账(文件)
  验('读操作账：单条坏了不报错、标成损坏留着', 读.ok && 读.账.记录[k1]?.损坏 === true && 读.账.记录[k1]?.原始?.摘要 === null)
  验('读操作账：别的正常条还在', 读.ok && 读.账.记录[k2]?.摘要 === 'def')
  const k3 = JSON.stringify(['codex', 'T', 'turn2', 'call3'])
  操作账.记操作(文件, k3, { 宿主: 'codex', 线程: 'T', 轮次: 'turn2', 调用: 'call3', 摘要: 'ghi', 状态: '完成', 回: { ok: true } })
  const 写后 = 操作账.读操作账(文件)
  验('下一笔写入不会把损坏条抹掉', 写后.ok && 写后.账.记录[k1]?.损坏 === true && 写后.账.记录[k3]?.摘要 === 'ghi')
  // 顶层结构坏：拒绝读写、不覆盖原文件
  const 坏 = path.join(家, '账-坏.json')
  fs.writeFileSync(坏, '{ 坏', 'utf8')
  验('顶层坏账：读返回 ok:false', 操作账.读操作账(坏).ok === false)
  const r = 操作账.记操作(坏, k1, { 摘要: 'abc', 状态: '完成' })
  验('顶层坏账：不写入、原文件不覆盖', r.ok === false && fs.readFileSync(坏, 'utf8') === '{ 坏')
  fs.unlinkSync(文件); fs.unlinkSync(坏)
}

// ④ 标回顾：保存前再核对正文 / 原话（只改 hits 不算变）
{
  const k = 'session-recheck-' + Date.now()
  const 库 = 记忆后端.blank()
  库.memories = [{
    id: 'R1', text: '我喜欢下雨天', at: new Date(Date.now() - 5 * 86400000).toISOString(),
    ref: { session: k, seq: 1, 原话: '我喜欢下雨天呀' }, importance: 0.6,
  }]
  记忆后端.saveStore(k, 库)
  const 文件 = 记忆后端.库路径(k)
  try {
    const 条 = 记忆.读记忆(k).条目[0]
    const 基线 = { 正文: String(条.text), 原话: String(条.ref.原话) }
    验('原文没变 → 标回顾成功', 记忆.标回顾(k, 'R1', { 当时: '我喜欢下雨天', 现在: '觉得雨天很安心', 置信: 80 }, 基线) === true)
    // 只改 hits：允许
    const j = JSON.parse(fs.readFileSync(文件, 'utf8'))
    j.memories[0].hits = 5
    fs.writeFileSync(文件, JSON.stringify(j, null, 2), 'utf8')
    验('只改 hits → 仍然允许', 记忆.标回顾(k, 'R1', { 当时: '我喜欢下雨天', 现在: '同向', 置信: 70 }, 基线) === true)
    // 正文被改：旧解释不能贴上去
    const j2 = JSON.parse(fs.readFileSync(文件, 'utf8'))
    j2.memories[0].text = '我怕打雷，喜欢晴天'
    fs.writeFileSync(文件, JSON.stringify(j2, null, 2), 'utf8')
    验('正文变了（传基线）→ 拒绝', 记忆.标回顾(k, 'R1', { 当时: '我喜欢下雨天', 现在: '觉得雨天很安心', 置信: 80 }, 基线) === false)
    验('正文变了（只给当时）→ 也拒绝', 记忆.标回顾(k, 'R1', { 当时: '我喜欢下雨天', 现在: '觉得雨天很安心', 置信: 80 }) === false)
    const 终 = 记忆.读记忆(k).条目[0]
    验('拒绝后没有多出旧解释（还是 2 条）', 终.回顾.length === 2)
    // 原话引用变了（正文没变）也拒绝
    const j3 = JSON.parse(fs.readFileSync(文件, 'utf8'))
    j3.memories[0].text = '我喜欢下雨天'
    j3.memories[0].ref.原话 = '改过的原话'
    fs.writeFileSync(文件, JSON.stringify(j3, null, 2), 'utf8')
    验('原话引用变了 → 拒绝', 记忆.标回顾(k, 'R1', { 当时: '我喜欢下雨天', 现在: 'x', 置信: 80 }, 基线) === false)
  } finally {
    for (const x of [文件, 文件 + '.bak', 文件 + '.bak-affect']) { try { if (fs.existsSync(x)) fs.unlinkSync(x) } catch { /* ignore */ } }
  }
}

// ⑤ 原话日志：未命中缓存随文件大小 / 修改时间失效
{
  const sid = 'cachetest-1219'
  const 目录 = path.join(dsh, 'sessions', 'fixture', 'session-' + sid)
  fs.mkdirSync(目录, { recursive: true })
  const 日志 = path.join(目录, 'session.v4.jsonl.zstd')
  const 帧 = (seq, text) => zlib.zstdCompressSync(Buffer.from(JSON.stringify({ type: 'user/message', seq, data: { content: [{ text }] } }) + '\n'))
  fs.writeFileSync(日志, 帧(1, '虚构的月光'))
  验('原话日志：能读出第 1 条', 回顾.读原话(sid, 1) === '虚构的月光')
  验('原话日志：还没写的第 2 条返回空', 回顾.读原话(sid, 2) === '')
  fs.appendFileSync(日志, 帧(2, '虚构的晨曦'))
  fs.appendFileSync(日志, 帧(3, '虚构的午后'))
  验('原话日志：日志增长后新帧读得到', 回顾.读原话(sid, 3) === '虚构的午后')
  验('原话日志：之前「查无此条」的第 2 条缓存失效、现在读得到', 回顾.读原话(sid, 2) === '虚构的晨曦')
}

console.log('\n全过 ' + 过 + ' 项')
