// lib/分词.js —— 词级分词（2026-12-06）
// ============================================================================
// 为什么要有它：检索原来只切二元组（「情绪插件」→ 情绪/绪插/插件/件…），
// 好处是不用词典、新词也切得动；坏处是「发出去」这种词会被切碎（「发出」+ 一个被丢掉的「去」），
// 于是问「发出去」和正文「发出去了」对不上，或者对上了却丢了半截意思。
//
// 做法：**最大正向匹配（FMM）** + 二元组兜底。
//   · 词表用同目录的 词典.txt（jieba 的 dict.txt.small，101,049 词，MIT，见 词典-来源.txt），载入约 30ms；
//   · 再加 领域词.txt（我们自己造的、jieba 词表里没有的词：铸心、鲸躯构架、发出去…）；
//   · 再加运行时传进来的自定义词（关系名 / 昵称 / 表情名，memory.js 的 设词典 会顺手同步过来）；
//   · 词表里切不出来的字不硬切，交给二元组兜底 —— 所以词级模式是二元组的**超集**，召回不会因此变少。
//
// 注意：它只负责产出「词」这一种 token；二元组那份仍然由 memory.js 的 切词 生成，
// 两边并起来才是词级模式的完整 token 集。
// ============================================================================
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const 本目录 = dirname(fileURLToPath(import.meta.url))

let 词表 = null
let 最长词 = 2
let 载入说明 = ''

/** 运行时加进来的自定义词（关系名 / 昵称 / 表情名） */
const 额外词 = new Set()

function 读词文件(名) {
  try {
    return readFileSync(join(本目录, 名), 'utf8')
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter((s) => s && !s.startsWith('#'))
  } catch (e) {
    载入说明 += '（' + 名 + ' 读不到：' + String((e && e.message) || e).slice(0, 60) + '）'
    return []
  }
}

function 载入() {
  if (词表) return 词表
  词表 = new Set()
  const 来源 = [读词文件('词典.txt'), 读词文件('领域词.txt')]
  for (const 列 of 来源) {
    for (const w of 列) {
      if (w.length < 2 || w.length > 8) continue
      if (!/^[\u4e00-\u9fa5]+$/.test(w)) continue   // 词表只收纯中文；英文/混写交给 memory.js 那套
      词表.add(w)
    }
  }
  // 最长匹配长度：词表里最长的那个（封顶 8，免得长词把切词拖慢）
  最长词 = 2
  for (const w of 词表) if (w.length > 最长词) 最长词 = w.length
  最长词 = Math.min(8, 最长词)
  return 词表
}

/** 加自定义词（覆盖不覆盖都行；重复没关系） */
export function 设额外词(词们 = []) {
  额外词.clear()
  for (const w of 词们 || []) {
    const t = String(w || '').trim()
    if (t.length >= 2 && /^[\u4e00-\u9fa5]+$/.test(t)) 额外词.add(t)
  }
  // 自定义词可能比词表里最长的还长
  for (const w of 额外词) if (w.length > 最长词) 最长词 = Math.min(8, w.length)
  // 2026-12-13（外部复核）：**词表变了就把缓存清掉** —— 不然刚加的外号（比如「翎饼」）
  //   切出来还是老样子，要等缓存自己满 4000 条或者重启才认得了。
  缓存.clear()
}

/** 诊断用：词表大小 / 最长词 / 载入说明 */
export function 词表状态() {
  载入()
  return { 词数: 词表.size, 最长词, 额外词: 额外词.size, 说明: 载入说明 }
}

const 有词 = (w) => (词表.has(w) || 额外词.has(w))

/** 对一段纯中文做最大正向匹配；切不出的字直接跳过（二元组兜底会管它们） */
function 切一段(段) {
  const out = []
  let i = 0
  while (i < 段.length) {
    let 配 = ''
    const 上限 = Math.min(最长词, 段.length - i)
    for (let n = 上限; n >= 2; n--) {
      const w = 段.slice(i, i + n)
      if (有词(w)) { 配 = w; break }
    }
    if (配) { out.push(配); i += 配.length } else i += 1
  }
  return out
}

// 同一个字符串会被反复切（每轮检索都过一遍整库）—— 缓存一手，超了整表清掉
const 缓存 = new Map()
const 缓存上限 = 4000

/**
 * 切出「词」级 token（只含纯中文、长度 ≥2）。
 * @param {string} 文本
 * @returns {string[]}
 */
export function 词们(文本) {
  const t = String(文本 || '')
  if (!t) return []
  const 命中缓存 = 缓存.get(t)
  if (命中缓存) return 命中缓存
  载入()
  const out = []
  for (const 段 of t.replace(/[^\u4e00-\u9fa5]+/g, ' ').split(/\s+/)) {
    if (段.length < 2) continue
    for (const w of 切一段(段)) out.push(w)
  }
  const 结果 = [...new Set(out)]
  if (缓存.size >= 缓存上限) 缓存.clear()
  缓存.set(t, 结果)
  return 结果
}

/** 测试用：清缓存 */
export function 清分词缓存() { 缓存.clear() }
