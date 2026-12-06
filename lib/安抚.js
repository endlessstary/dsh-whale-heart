// lib/安抚.js —— 哄人的词表（2026-12-06，晚：词表「随包默认 + 用户自定」）
//
// 两张表，一行一个，`#` 开头是注释：
//   · 安抚词.txt：通用安抚口吻（不哭不哭 / 放心好啦 / 让我陪你聊聊…）。原句或判定理由里出现就算。
//   · 哄鱼饵.txt：**专门对她有用的东西**（大白饭、尾巴、泡泡…）。光出现不算，
//     还得配上「来 / 给你 / 喂 / 抱 / 陪 / 玩 / 送 / 蹭 / 贴」这类动作，才算「拿她喜欢的东西哄她」。
//
// 读取顺序（两份会**合起来**，不是覆盖）：
//   ① 包里的 lib/安抚词.txt、lib/哄鱼饵.txt —— 默认值，跟着插件走；
//   ② 用户自己的 ~/.dsh/emotion-memory/安抚词.txt、哄鱼饵.txt —— 用户加自己的词，
//      插件升级不会覆盖（不在包里）。
// 这样别的安装者拿到的是通用安慰词；「大白饭、尾巴」这种只属于这条鱼的饵，
// 放在本机数据目录里，不会跟着包发出去。
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { homedir } from 'node:os'

const 包目录 = dirname(fileURLToPath(import.meta.url))
let 用户目录 = join(homedir(), '.dsh', 'emotion-memory')

// 包里的兜底（文件都读不到时也不能让插件不激活）
const 安抚兜底 = ['不哭', '别哭', '不要哭', '没事的', '没事儿', '有我呢', '有我在', '我陪你', '陪你聊', '陪你说话',
  '放松放松', '放松一下', '别紧张', '不用紧张', '别怕', '不怕', '放心好啦', '放心啦', '放心吧', '会有人喜欢',
  '已经很好', '已经很棒', '慢慢来', '不着急', '别着急', '乖啦', '乖呀', '抱抱', '摸摸头', '顺顺毛', '揉揉',
  '别难过', '别伤心', '不难过', '不会那么伤心', '不要伤心']

const 缓存 = {}

function 读文件(f) {
  try {
    return readFileSync(f, 'utf8')
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter((s) => s && !s.startsWith('#'))
  } catch { return [] }
}

function 合(名, 兜底) {
  if (!缓存[名]) {
    const 包 = 读文件(join(包目录, 名))
    const 用 = 读文件(join(用户目录, 名))
    缓存[名] = [...new Set([...(包.length ? 包 : 兜底), ...用])]
  }
  return 缓存[名]
}

export function 安抚词们() { return 合('安抚词.txt', 安抚兜底) }
export function 鱼饵们() { return 合('哄鱼饵.txt', []) }

/** 测试 / 多实例用：换用户词表目录（会清缓存） */
export function 设用户目录(p) {
  用户目录 = String(p || '').trim() || join(homedir(), '.dsh', 'emotion-memory')
  重新载入()
}

/** 诊断用：两张表各多少条、用户目录在哪 */
export function 词表状态() {
  return { 安抚: 安抚词们().length, 鱼饵: 鱼饵们().length, 包目录, 用户目录 }
}

export function 重新载入() { for (const k of Object.keys(缓存)) delete 缓存[k] }
