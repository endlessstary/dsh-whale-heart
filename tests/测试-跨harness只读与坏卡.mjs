// 测试：跨 harness 只读入口 + 人设卡坏/删 fail-closed（2026-12-18 复核）
//   ① 逻辑键 `codex:<id>` ↔ 后端会话号 `session-codex:<id>` 统一（文件编码成 session-codex~003A<id>.json）
//   ② loadStore只读 在内存里合旧全局库：不写全局、不备份、不给旧文件改名
//   ③ 人设卡文件坏了 / 绑的卡已删 / 绑的卡悬空：严格读抛错、普通读只给会话层，不退回无卡共享层
//   ④ 真正没绑卡的会话仍照旧能看无卡共享层
import './_isolated.mjs'
import fs from 'node:fs'
import path from 'node:path'

const 家 = process.env.USERPROFILE
const 卡路径 = path.join(家, '.dsh', 'emotion-memory', '人设卡.json')
const 目录 = path.join(家, '.dsh', 'fish-memory')
fs.mkdirSync(path.dirname(卡路径), { recursive: true })
fs.mkdirSync(目录, { recursive: true })

const 后端 = await import(new URL('../lib/记忆后端.js', import.meta.url).href)

let pass = 0
let fail = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) pass++; else { fail++; console.log('✗ ' + 名 + '  ' + 详情) } }

const 条 = (id, text, 人设卡) => ({
  id, text, at: '2026-12-18T00:00:00.000Z', createdAt: '2026-12-18T00:00:00.000Z', importance: 0.5,
  ...(人设卡 ? { 人设卡 } : {}),
})
const 库 = (memories) => ({ version: 2, policy: {}, traces: [], deleted: [], memories })
const 写 = (p, j) => fs.writeFileSync(p, typeof j === 'string' ? j : JSON.stringify(j, null, 2), 'utf8')
const 写卡 = (j) => 写(卡路径, j)
const 清 = () => { for (const f of fs.readdirSync(目录)) fs.rmSync(path.join(目录, f), { recursive: true, force: true }) }

const id = '00000000-0000-4000-8000-000000000007'
const 逻辑键 = 'codex:' + id
const 会话号 = 'session-codex:' + id
const 全局 = path.join(目录, '全局.json')
const 长期 = path.join(目录, '长期.json')

try {
  // ① 会话键：绑定表用 codex:<id>，后端传 session-codex:<id>
  {
    清()
    写卡({ 卡: [{ id: 'A', 名: '甲' }, { id: 'B', 名: '乙' }], 绑定: { [逻辑键]: 'A' } })
    写(全局, 库([条('a1', '甲组', 'A'), 条('b1', '乙组', 'B'), 条('u1', '无归属')]))
    const 名 = path.basename(后端.库路径(会话号))
    验('session-codex:<id> 的文件名编码成 session-codex~003A<id>.json', 名 === 'session-codex~003A' + id + '.json', 名)
    const 得 = 后端.loadStore(会话号).memories.map((m) => m.id)
    验('绑定表 codex:<id> 用 session-codex:<id> 读得到甲卡', 得.includes('a1') && !得.includes('b1') && !得.includes('u1'), 得.join(','))
  }

  // ② 只读入口：旧全局库只在内存里合并，文件清单 / 字节 / 改名都不动
  {
    清()
    写卡({ 卡: [{ id: 'A', 名: '甲' }, { id: 'B', 名: '乙' }], 绑定: { [逻辑键]: 'A' } })
    写(全局, 库([条('g1', '新全局甲', 'A'), 条('g2', '新全局乙', 'B')]))
    写(长期, 库([条('o1', '旧全局甲', 'A'), 条('o2', '旧全局乙', 'B')]))
    const 清单前 = fs.readdirSync(目录).sort().join(',')
    const 全前 = fs.readFileSync(全局, 'utf8')
    const 长前 = fs.readFileSync(长期, 'utf8')
    const 只 = 后端.loadStore只读(会话号)
    const 只id = 只.memories.map((m) => m.id)
    验('只读入口在内存里看到旧全局合并后的甲卡条目', 只id.includes('g1') && 只id.includes('o1') && !只id.includes('o2') && !只id.includes('g2'), 只id.join(','))
    验('只读入口不改文件清单（没多备份、没改名）', fs.readdirSync(目录).sort().join(',') === 清单前, fs.readdirSync(目录).sort().join(','))
    验('全局.json 一个字节没动', fs.readFileSync(全局, 'utf8') === 全前)
    验('长期.json 还在且没被改', fs.existsSync(长期) && fs.readFileSync(长期, 'utf8') === 长前)
  }

  // ③ 人设卡坏 / 软删 / 悬空：不退回无卡共享层
  {
    清()
    写卡({ 卡: [{ id: 'A', 名: '甲' }], 绑定: { [逻辑键]: 'A' } })
    写(全局, 库([条('a1', '甲组', 'A'), 条('u1', '无归属')]))
    写(后端.库路径(会话号), 库([条('own', '没有归属的旧条'), 条('sealed', '已封存的乙卡原件', 'B')]))
    const 普通拒读 = () => {
      try { 后端.loadStore(会话号); return false } catch (e) { return e?.code === 'WHALE_SHARED_READ_FAILED' }
    }

    写(卡路径, '{')
    let 崩 = false
    try { 后端.loadStore(会话号, true) } catch { 崩 = true }
    验('人设卡文件坏了：严格读抛错', 崩)
    验('人设卡文件坏了：普通读拒读（不退回含封存原件的整本会话库）', 普通拒读())
    let 写崩 = false
    try { 后端.saveStore(会话号, 库([条('new', '新的一条')])) } catch { 写崩 = true }
    验('人设卡文件坏了：saveStore 拒绝落盘（不写成无归属）', 写崩)

    写卡({ 卡: [{ id: 'A', 名: '甲' }], 绑定: [] })
    let 崩形 = false
    try { 后端.loadStore只读(会话号, true) } catch { 崩形 = true }
    验('绑定表结构坏（数组）：严格读抛错', 崩形)
    验('绑定表结构坏（数组）：普通读拒读', 普通拒读())

    写卡({ 卡: [{ id: 'A', 名: '甲', 删除于: '2026-12-18T00:00:00.000Z', 原绑定: [逻辑键] }], 绑定: {} })
    let 崩2 = false
    try { 后端.loadStore(会话号, true) } catch { 崩2 = true }
    验('软删卡的旧绑定：严格读抛错', 崩2)
    验('软删卡的旧绑定：普通读拒读（不退回无卡组）', 普通拒读())

    写卡({ 卡: [], 绑定: { [逻辑键]: 'gone' } })
    let 崩3 = false
    try { 后端.loadStore只读(会话号, true) } catch { 崩3 = true }
    验('绑定指向不存在的卡：严格只读也抛错', 崩3)
  }

  // ④ 真正没绑卡的会话照旧
  {
    写卡({ 卡: [{ id: 'A', 名: '甲' }], 绑定: {} })
    const 无卡 = 后端.loadStore('session-plain').memories.map((m) => m.id)
    验('真正没绑卡的会话仍看得到无归属共享层', 无卡.includes('u1') && !无卡.includes('a1'), 无卡.join(','))
  }
} catch (e) {
  fail++
  console.log('✗ 测试抛错：' + ((e && e.stack) || e))
}

console.log(fail ? ('✗ ' + fail + ' 项没过 / 通过 ' + pass) : ('全过 ' + pass + ' 项'))
process.exitCode = fail ? 1 : 0
