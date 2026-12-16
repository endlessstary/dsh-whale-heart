// 测试：工作区库文件名不许把不同的字折成同一个（2026-12-13，外部复核 #11）
//   node 测试-工作区文件名.mjs
//   覆盖：点 / 下划线 / 空格三个「以前会撞车」的写法；老名字（原样拼、折过）还能认出来；
//         新名字里的 ~XXXX 不会再被折一次。
import { __测试 } from '../lib/记忆后端.js'
const { 文件名安全 } = __测试

let 过 = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) { 过++; console.log('✓ ' + 名 + (详情 ? '  ' + 详情 : '')) } else { console.log('✗ ' + 名 + '  ' + 详情); process.exitCode = 1 } }

const 全 = (...名们) => 名们.map(文件名安全)

// ① 以前会撞的三个写法，现在各不相同
{
  const [点, 下划, 空格] = 全('ws_--D-demo.v1--', 'ws_--D-demo_v1--', 'ws_--D-demo v1--')
  验('点 和 下划线 不再同文件', 点 !== 下划, 点 + '  /  ' + 下划)
  验('点 和 空格 不再同文件', 点 !== 空格, 点 + '  /  ' + 空格)
  验('下划线 和 空格 不再同文件', 下划 !== 空格, 下划 + '  /  ' + 空格)
}

// ② 转义的样子（给迁移脚本对名字用）
{
  const t = 文件名安全('ws_--C-Users-lenovo-.dsh-worlds-default-room--')
  验('点转成 ~002E', t === 'ws_--C-Users-lenovo-~002Edsh-worlds-default-room--', t)
}

// ③ 安全字符原样保留（老名字不用动）
{
  验('字母数字下划线连字符波浪线原样', 文件名安全('ws_--D-Adventure-with-Whale--') === 'ws_--D-Adventure-with-Whale--', 文件名安全('ws_--D-Adventure-with-Whale--'))
  验('DSH 自己的 ~7ECF 不再被转一次', 文件名安全('ws_--C-Users-lenovo-Desktop-~7ECF~6D4E') === 'ws_--C-Users-lenovo-Desktop-~7ECF~6D4E', 文件名安全('ws_--C-Users-lenovo-Desktop-~7ECF~6D4E'))
}

// ④ 是一对一的：一千个不同名字转完还得全都不同
{
  const 集 = new Map()
  let 撞 = 0
  for (let i = 0; i < 1000; i++) {
    const 名 = 'ws_--D-' + i.toString(36) + (i % 3 === 0 ? '.' : i % 3 === 1 ? '_' : ' ') + i + '--'
    const t = 文件名安全(名)
    if (集.has(t)) 撞++
    集.set(t, 名)
  }
  验('1000 个名字转完没有撞的', 撞 === 0, '撞了 ' + 撞 + ' 个')
}

console.log('\n全过 ' + 过 + ' 项')
