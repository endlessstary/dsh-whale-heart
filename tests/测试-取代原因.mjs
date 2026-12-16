// 测试：「已被取代」的可选取代原因（2026-12-15，阶段二 #08）
import fs from 'node:fs'
import os from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { syncBuiltinESMExports } from 'node:module'

const home = fs.mkdtempSync(join(os.tmpdir(), 'whale-reason-'))
const root = join(home, '.dsh')
Object.assign(process.env, { APPDATA: home, LOCALAPPDATA: home, DSH_HOME: root, DSH_PROFILE_DIR: home, DSH_HOST_MODULES: home })
os.homedir = () => home
syncBuiltinESMExports()
fs.mkdirSync(join(root, 'fish-memory'), { recursive: true })
const b = await import(new URL('../lib/记忆后端.js', import.meta.url).href)
const { 标作废, 规范取代原因 } = b.__测试

let pass = 0, fail = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) pass++; else { fail++; console.log('✗ ' + 名 + '  ' + 详情) } }

// ① 规范成四类
验('误记', 规范取代原因('当初记错了') === '误记' && 规范取代原因('误记') === '误记')
验('变更', 规范取代原因('后来变了') === '变更' && 规范取代原因('变更') === '变更')
验('例外', 规范取代原因('只是本次会话例外') === '例外')
验('整理', 规范取代原因('归并') === '整理')
验('认不出 / 没给 → 空（当不详）', 规范取代原因('随便什么') === '' && 规范取代原因('') === '' && 规范取代原因(undefined) === '')

// ② 标作废写进原因；没给就不写（老记录 / 自动判重按历史看）
const m1 = {}
验('标上原因', 标作废(m1, 'b', '新记的这条说它取代了它', '误记') && m1.已被取代.原因 === '误记', JSON.stringify(m1.已被取代))
const m2 = {}
标作废(m2, 'b', '跟新记的几乎一样', '')
验('没给原因 / 不详 → 不写该字段', m2.已被取代 && !('原因' in m2.已被取代), JSON.stringify(m2.已被取代))
const m3 = {}
标作废(m3, 'b', '同一个「x」只留最新那条', '整理')
验('自动收敛写「整理」', m3.已被取代.原因 === '整理')

// ③ remember 的 schema 里有 supersede_reason（工具定义能被看到）
const src = fs.readFileSync(new URL('../lib/记忆后端.js', import.meta.url), 'utf8')
验('remember 有 supersede_reason 参数', /supersede_reason:\s*\{/.test(src))
验('工具说明写了误记/变更', /误记.*变更|变更.*误记/.test(src))
验('标旧条 把原因传给 标作废', /标作废\(m, 新id, \(x && x\.为什么\) \|\| '', \(x && x\.原因\) \|\| 取代原因\)/.test(src))

try { fs.rmSync(home, { recursive: true, force: true }) } catch { /* ignore */ }
console.log(`结果: ${pass} 通过, ${fail} 失败`)
process.exit(fail ? 1 : 0)
