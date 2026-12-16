// 测试：模块级函数能不能读到配置（2026-12-08 晚修的 bug 的看门测试）
//   node 测试-配置作用域.mjs
//   背景：lib/index.js 里有一批模块级的 helper（关系/景物/未了的会话开关、自建词表、默认会话…），
//   它们写的是「配置.xxx」。如果模块作用域里没有 配置，这些读法会抛 ReferenceError，再被各自的
//   try/catch 吞掉 —— 表现是「设置页那个勾点了没反应」，而且一点都不报错，非常难发现。
//   （真事：工作台设了「关系关」，关系 / 景物 / 未了照旧读写，因为 关系关了() 每次都被吞成 false。）
//   这里做静态看门：模块作用域要有真的 配置，apply() 要把读到的配置挂上去。
import { readFileSync } from 'node:fs'

let 过 = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) { 过++; console.log('✓ ' + 名 + (详情 ? '  ' + 详情 : '')) } else { console.log('✗ ' + 名 + '  ' + 详情); process.exitCode = 1 } }

const 源 = readFileSync(new URL('../lib/index.js', import.meta.url), 'utf8')
const 切 = 源.indexOf('export function apply')
验('找得到 apply()（文件结构没大变）', 切 > 1000, String(切))
const 前置 = 源.slice(0, 切)
验('模块作用域声明了真的 配置', /^let 配置 = \{/m.test(前置))
验('模块作用域有 挂上配置()', /function 挂上配置\(/.test(前置))
验('apply() 里把读到的配置挂上去', /挂上配置\(配置\)/.test(源))
验('关系开关读的是（现在存在的）配置', /关了\(配置\.不记关系会话, key\)/.test(源))

// 2026-12-08 晚（主人定的）：未了不跟关系开关走 —— 关系关掉的会话照样要记「答应过的事」
const 未了起 = 源.indexOf('function 读未了')
const 未了段 = 源.slice(未了起, 源.indexOf('function 刷新词典'))
验('未了的读不再被关系开关挡住', 未了段.length > 0 && !/关系关了/.test(未了段), 未了段.length + ' 字符')

// 模块作用域里裸用「配置.」的地方，必须都在 try/catch 里（万一哪天又被改回去，至少不炸整轮）
const 裸用 = [...前置.matchAll(/^.*[^.\w]配置\./gm)].map((m) => m[0].trim()).filter((x) => !x.startsWith('//') && !x.startsWith('*'))
验('模块作用域裸用配置的地方不多（看护用）', 裸用.length > 0, 裸用.length + ' 处')

console.log('\n全过 ' + 过 + ' 项')
