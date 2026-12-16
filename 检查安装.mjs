// 检查安装：装完这个插件之后跑一遍，看它是不是真的挂上了。
//
// 之所以要有这个：`dsh plugin add` 有时候包装进了 node_modules，却没登记进 profile 的
// `dsh.profile.bundles`（或者反过来），表现就是「装完了但设置页没出现铸心」。
// 这个脚本把该对的东西一次性对完，缺哪步就告诉你怎么补。
//
// 用法（在任意目录跑都行）：
//   node 检查安装.mjs                 # 默认查 web profile
//   node 检查安装.mjs --profile web
//   node 检查安装.mjs --port 3080     # 顺便问一下运行中的插件（可选）
//   node 检查安装.mjs --port 0        # 不问服务器，只查文件
//
// 只读：不改任何文件。
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'

const 包名 = 'dsh-whale-heart'
const 参 = process.argv.slice(2)
const 取 = (名, 默认 = '') => {
  const i = 参.indexOf('--' + 名)
  return i >= 0 && 参[i + 1] != null ? String(参[i + 1]) : 默认
}
const 档案 = 取('profile', 'web')
const 端口 = 取('port', '3080')

const 家 = path.join(os.homedir(), '.dsh')
const 档案目录 = path.join(家, 'profiles', 档案)
const 包目录 = path.join(档案目录, 'node_modules', 包名)

let 失败 = 0
let 警告 = 0
const 对 = (名, 详情 = '') => console.log('✓ ' + 名 + (详情 ? '  ' + 详情 : ''))
const 错 = (名, 详情 = '') => { 失败++; console.log('✗ ' + 名 + (详情 ? '\n    ' + 详情 : '')) }
const 警 = (名, 详情 = '') => { 警告++; console.log('! ' + 名 + (详情 ? '\n    ' + 详情 : '')) }

// 读 JSON 先剥 BOM：PowerShell / 记事本写出来的文件常常带这个，JSON.parse 会直接抛
const 读JSON = (f) => {
  const s = fs.readFileSync(f, 'utf8')
  return JSON.parse(s && s.charCodeAt(0) === 0xFEFF ? s.slice(1) : s)
}

console.log('\n=== 检查 ' + 包名 + ' 在 ' + 档案 + ' 档案里的安装 ===\n')
console.log('档案目录：' + 档案目录 + '\n')

// ① profile 目录与 package.json
if (!fs.existsSync(档案目录)) {
  错('找不到这个 profile 目录', '确认 --profile 写对了没有；已有的档案：' + (fs.existsSync(path.join(家, 'profiles')) ? fs.readdirSync(path.join(家, 'profiles')).join('、') : '（一个都没有）'))
} else {
  对('profile 目录在')
  const 清单 = path.join(档案目录, 'package.json')
  if (!fs.existsSync(清单)) 错('profile 里没有 package.json')
  else {
    let j = null
    try { j = 读JSON(清单) } catch (e) { 错('profile 的 package.json 解析失败', String(e.message) + '\n    （文件可能被写坏了，或者带 BOM —— 我们踩过）') }
    if (j) {
      对('profile 的 package.json 能解析')
      const 依赖 = (j.dependencies || {})[包名]
      if (!依赖) 错('profile 的 dependencies 里没有 ' + 包名, '补法：dsh plugin --profile ' + 档案 + ' add ' + 包名)
      else 对('dependencies 里有它', 依赖)

      const 层 = (((j.dsh || {}).profile || {}).bundles) || j.dsh && j.dsh.bundles || []
      if (!Array.isArray(层) || !层.includes(包名))
        错('dsh.profile.bundles 里没登记它', '这就是「装了但设置页没有」的常见原因。\n    补法：把 "' + 包名 + '" 加进 profile 的 package.json → dsh.profile.bundles 数组，然后重启 dsh')
      else 对('bundle 层里登记了')

      // 版本对不对得上（只对「写的是版本号」的依赖比较；file: / git / url 那种没有版本号可比）
      const 装 = path.join(包目录, 'package.json')
      if (fs.existsSync(装)) {
        const v = 读JSON(装).version
        对('node_modules 里有它', 'v' + v)
        const m = String(依赖).match(/\d+\.\d+\.\d+/)
        if (m && m[0] !== v)
          警('依赖写的是 ' + m[0] + '，但装好的是 v' + v, '如果刚升级过，重新装一次；或者这是 profile 里另装了一份')
        // 关键文件
        for (const f of ['lib/index.js', 'lib/日记.js', 'client.js', 'cordis.patch.yml']) {
          if (!fs.existsSync(path.join(包目录, f))) 错('包里少了 ' + f, '这个包不完整，重新装一次')
        }
        对('包内文件齐（lib/index.js、lib/日记.js、client.js、cordis.patch.yml）')
      } else 错('node_modules 里没有这个包', '补法：在 profile 目录跑 pnpm install；或者 dsh plugin --profile ' + 档案 + ' add ' + 包名 + ' 重新装')
    }
  }
}

// ② 数据目录（有没有开始用）
const 数据 = path.join(家, 'emotion-memory')
if (fs.existsSync(path.join(数据, 'state.json'))) 对('数据目录在', 数据)
else 警('还没有数据目录', '正常：第一次跑起来之后才会有 ' + 数据)

// ③ 问一下运行中的插件（能答话才说明真的加载了）
if (端口 && 端口 !== '0') {
  const 地址 = 'http://127.0.0.1:' + 端口 + '/dsh-whale-heart/state'
  try {
    const r = await fetch(地址, { signal: AbortSignal.timeout(5000) })
    if (r.status === 401 || r.status === 403) {
      // 管理接口有准入：CLI 探测不带宿主凭证，401/403 恰恰说明路由挂上了并且拦住了外来请求
      对('运行中的插件路由已挂上' + (r.status === 401 ? '（401：准入要宿主凭证，属正常）' : '（403：准入拒了这次探测）'))
    } else if (!r.ok) 错('插件接口返回 ' + r.status, '地址：' + 地址 + '\n    可能是 dsh 没起，或者插件没加载')
    else {
      const j = await r.json()
      if (j && j.ok === true) 对('运行中的插件在答话', '会话 ' + String(j.key || '—').slice(0, 8) + '，关系 ' + ((j.关系 || []).length) + ' 条')
      else 错('插件接口答了，但内容不对', JSON.stringify(j).slice(0, 120))
    }
  } catch {
    警('没连上 ' + 端口 + '（可能 dsh 没在跑）', '重启 dsh 后再跑一次：node 检查安装.mjs')
  }
}

console.log('\n' + (失败 ? '有 ' + 失败 + ' 项没通过' + (警告 ? '、' + 警告 + ' 项提醒' : '') + '，按上面的补法处理就行。' : '全部通过 ✓' + (警告 ? '（' + 警告 + ' 项只是提醒）' : '') + '\n装好了，重启 DSH，设置页左列会出现「铸心」。'))
process.exit(失败 ? 1 : 0)
