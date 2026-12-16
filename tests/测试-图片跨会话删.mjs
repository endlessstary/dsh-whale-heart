// 测试：emo_photo 删图前要把所有会话的关系书都只读查一遍（2026-12-15，GPT 复核 #02）
import fs from 'node:fs'
import os from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { syncBuiltinESMExports } from 'node:module'

const originalAppData = process.env.APPDATA || ''
const home = fs.mkdtempSync(join(os.tmpdir(), 'whale-img-del-'))
const root = join(home, '.dsh'), dir = join(root, 'emotion-memory')
Object.assign(process.env, { APPDATA: home, LOCALAPPDATA: home, DSH_HOME: root, DSH_PROFILE_DIR: home, DSH_HOST_MODULES: home })
os.homedir = () => home
syncBuiltinESMExports()
globalThis.fetch = () => { throw Error('offline') }
fs.mkdirSync(join(dir, '关系'), { recursive: true })
fs.writeFileSync(join(dir, 'config.json'), JSON.stringify({
  关系账: true, 关系进注入: true, 首层节点: true, 首次引导: false, 短期计划: false,
  记忆注入: false, 向量检索: false, 快评跳过: false, 自动扩词: false, 绑定模式: '全部',
}))
const base = new URL('../lib/', import.meta.url).href
const sessionPath = process.env.WHALE_SESSION_MODULE || join(process.env.APPDATA_ORIGINAL || originalAppData, 'npm', 'node_modules', '@deepseek-ai', 'dsh', 'node_modules', '@deepseek-ai', 'dsh-session', 'lib', 'index.js')
const { Session } = await import(pathToFileURL(sessionPath))
const plugin = await import(base + 'index.js')
const rel = await import(base + '关系存储.js')
const 图库 = await import(base + '图片.js')

const agents = [], routes = {}, registered = {}
const ctx = {
  get: (k) => (k === 'connection' ? { requestRejection: () => null } : null),
  webServer: { register: (x) => { routes[x.path] = x.handler } },
  tools: { register() { return () => {} } },
  agents: { list: () => agents, get: (id) => agents.find((a) => a.session.id === id) },
  effect: (cb, title) => { if (!title || !title.includes('挂载注入')) cb() },
  on: () => {}, interval: () => {},
  llm: { async *stream() { yield { type: 'text-delta', text: '{}' } } },
}
function create(id) {
  const session = Session.create('session-' + id)
  const a = {
    session,
    options: { provider: 'offline', model: 'stub' },
    ctx: { on: () => {}, systemPrompt: { context: () => {}, section() {} }, tools: { register(x) { registered[id + x.name] = x; return () => {} } } },
  }
  agents.push(a)
  return a
}
create('a')
plugin.apply(ctx)

let pass = 0, fail = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) { pass++; console.log('✓ ' + 名) } else { fail++; console.log('✗ ' + 名 + '  ' + 详情) } }
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')
const 源 = join(home, 'a.png')
fs.writeFileSync(源, PNG)
const 收 = 图库.存图(dir, 源, { 说明: '测试图' })
验('先收一张图', 收.ok === true, JSON.stringify(收))
const id = 收.id
const 图还在 = () => fs.existsSync(join(dir, '图片', id + '.png')) && Boolean(图库.取图(dir, id))

// 别的会话 b 挂着这张图（a 自己没挂）
rel.写关系书('b', { 景物: { 别处的卡: { 类: '物品', 图: id, 标签: ['图像'], 好恶: 0.5 } } })
rel.写关系书('a', { 景物: {} })
const 删 = (图) => registered.aemo_photo.execute({ 动作: '删', 图 })
const r1 = await 删(id)
验('别的会话挂着 → 拦住（不再删掉）', r1.ok === false && /还挂在卡上/.test(r1.message || ''), r1.message)
验('别处卡名没泄出来', !String(r1.message || '').includes('别处的卡'), r1.message)
验('图还在', 图还在())

// b 的关系书读不了（坏 JSON）→ 整件事停手
const 坏 = join(dir, '关系', '会话-b.json')
fs.writeFileSync(坏, '{坏掉的')
const r2 = await 删(id)
验('有一本关系书读不了 → 报读不了、没动', r2.ok === false && /读不了/.test(r2.message || '') && 图还在(), r2.message)
fs.writeFileSync(坏, JSON.stringify({ 版本: 1, 关系: {}, 未了: [], 景物: {} }))

// 当前会话自己挂着 → 照样拦
rel.写关系书('a', { 景物: { 自己的卡: { 类: '物品', 图: id, 标签: ['图像'] } } })
const r3 = await 删(id)
验('当前会话挂着 → 拦住', r3.ok === false && /还挂在卡上/.test(r3.message || '') && 图还在(), r3.message)

// 都取下来 → 删得掉（当前会话用 emo_scene 的配图="" 取，别拿空表盖书）
const 取 = await registered.aemo_scene.execute({ 名字: '自己的卡', 配图: '' })
验('当前会话把图取下来了', 取.ok === true, 取.message)
const r4 = await 删(id)
验('没卡挂着 → 删成功', r4.ok === true && !图还在(), r4.message)

console.log(`结果: ${pass} 通过, ${fail} 失败`)
process.exit(fail ? 1 : 0)
