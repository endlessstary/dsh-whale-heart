// tests/run.mjs —— 仓库内测试入口：node tests/run.mjs [测试-xxx.mjs ...]
// 每个测试在独立进程里跑；cwd 固定为仓库根目录，测试用 import.meta.url 找 lib / client.js。
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dir = path.join(root, 'tests')
const all = fs.readdirSync(dir).filter((n) => /^测试-.*\.mjs$/.test(n)).sort()
const asked = process.argv.slice(2).map((x) => path.basename(x))
const files = asked.length ? all.filter((n) => asked.includes(n)) : all

if (!files.length) {
  console.error(asked.length ? '没找到要跑的测试：' + asked.join('、') : 'tests/ 里没有测试文件')
  process.exit(1)
}

let pass = 0
let fail = 0
for (const f of files) {
  const r = spawnSync(process.execPath, [path.join(dir, f)], {
    cwd: root,
    encoding: 'utf8',
    timeout: 180000,
    windowsHide: true,
  })
  if (r.status === 0) {
    pass += 1
    console.log('PASS ' + f)
    continue
  }
  fail += 1
  console.log('FAIL ' + f + (r.error ? '（' + r.error.message + '）' : ''))
  const out = ((r.stdout || '') + (r.stderr || '')).trim()
  if (out) console.log(out.split('\n').slice(-12).join('\n'))
}

console.log(`\n${pass} 通过 / ${files.length} 个测试` + (fail ? `，${fail} 失败` : ''))
process.exitCode = fail ? 1 : 0
