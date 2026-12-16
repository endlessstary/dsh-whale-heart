// tests/_isolated.mjs —— 把 os.homedir() / APPDATA / DSH_HOME 指到临时目录。
// 这个文件必须放在测试 import 列表的第一行；后面的 lib 模块在加载时才会读到假 home。
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { syncBuiltinESMExports } from 'node:module'

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'whale-test-'))
const root = path.join(home, '.dsh')
const 原家 = os.homedir()
Object.assign(process.env, {
  APPDATA: home,
  LOCALAPPDATA: home,
  DSH_HOME: root,
  DSH_PROFILE_DIR: home,
  DSH_HOST_MODULES: home,
  USERPROFILE: home,
  HOME: home,
})
os.homedir = () => home
syncBuiltinESMExports()

// 语义测试要读本机已装的 bge-small-zh 模型：只有模型目录时用 junction 挂进来（只读，不复制）。
try {
  const 原模型 = path.join(原家, '.dsh', 'emotion-memory', 'models')
  if (fs.existsSync(原模型)) {
    fs.mkdirSync(path.join(home, '.dsh', 'emotion-memory'), { recursive: true })
    fs.symlinkSync(原模型, path.join(home, '.dsh', 'emotion-memory', 'models'), 'junction')
  }
} catch { /* 挂不上就由测试自己跳过模型项 */ }

export const 临时家 = home
export const 原家目录 = 原家
