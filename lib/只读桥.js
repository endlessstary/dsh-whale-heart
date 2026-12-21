// lib/只读桥.js —— Codex 等外部 harness 的只读查询（2026-12-18）
//
// 给两个入口共用同一份结果：
//   · bridge/codex-hook.mjs：UserPromptSubmit 时把「想起来的」塞进 additionalContext
//   · bridge/codex-mcp.mjs ：MCP 工具 whale_recall 显式查询
// 只读：只走 记忆后端.loadStore只读（内存里合旧库，不迁移、不备份、不改名），并且逐次显式传工作区；
// 会话键约定：绑定表 codex:<threadId>，后端会话号 session-codex:<threadId>。
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { loadStore只读, 同卡会话层 } from './记忆后端.js'
import { 检索融合, 层表, 限过期条, 按层配, 成句 } from './memory.js'
import { 景物账 } from './景物账.js'
import { 景物线索, 同场补充 } from './景物联动.js'
import { 历史记忆框 } from './回忆.js'
import { 解析会话卡, 拼人设文本 } from './人设卡.js'
import { 外部会话键 } from './外部会话.js'

const 家 = join(homedir(), '.dsh')
const 配置路径 = join(家, 'emotion-memory', 'config.json')

/** codex 线程号 → { 逻辑, 后端 }。绑定表用 逻辑（codex:<id>），后端口径用 后端（session-codex:<id>）。 */
export function codex会话键(线程号) {
  return 外部会话键('codex', 线程号)
}

function 读桥配置() {
  try {
    const j = JSON.parse(readFileSync(配置路径, 'utf8').replace(/^\uFEFF/, ''))
    return j && typeof j === 'object' ? j : {}
  } catch { return {} }
}

/**
 * SessionStart 用：只读拿这个 Codex 会话绑定的人设卡四段（与 DSH 的 dsh-whale-heart:persona-card 同一份文本）。
 * 没绑卡 → 文本为空（不注入）；绑定表坏了 / 绑的卡已删 / 悬空 → ok:false（钩子回 {}，不兜底别的卡）。
 */
export function 查人设卡(线程号, 宿主 = 'codex') {
  const 会话 = 外部会话键(宿主, 线程号)
  if (!会话) return { ok: false, 错: '缺线程号', 文本: '' }
  try {
    const r = 解析会话卡(join(家, 'emotion-memory', '人设卡.json'), 会话.逻辑)
    if (!r.ok) return { ok: false, 错: '人设卡暂不可用', 文本: '' }
    if (!r.卡) return { ok: true, 文本: '' }
    return { ok: true, 文本: 拼人设文本(r.卡) }
  } catch { return { ok: false, 错: '人设卡暂不可用', 文本: '' } }
}

/**
 * 只读查一次记忆：给 codex 线程号 + 提问，返回 { ok, 文本?, 条们?, 错? }。
 * 文本已经套好【历史记忆】框（与 DSH 动态注入同一句）；钩子与 MCP 共用它。
 * 会话身份只信调用方从宿主拿到的 threadId；这里不接受「会话号」参数。
 */
export function 查记忆(线程号, 词, { 工作区 = '', 上限 = 0, 门槛, 宿主 = 'codex', 含同卡会话层 = false, 编号 = '' } = {}) {
  const 会话 = 外部会话键(宿主, 线程号)
  if (!会话) return { ok: false, 错: '缺线程号', 文本: '', 条们: [] }
  const 问题 = String(词 == null ? '' : 词).trim()
  const 要号 = String(编号 == null ? '' : 编号).trim().replace(/^#/, '')
  if (!问题 && !要号) return { ok: true, 文本: '', 条们: [] }
  const 读选项 = { 只读: true, 核实: true, ...(工作区 ? { 工作区: String(工作区) } : {}) }
  try {
    // 先严格读一遍：人设卡坏了 / 绑的卡已删 / 层文件读不了，都会在这里抛错 -> 返回不可用，不兜底无卡
    const 原始 = loadStore只读(会话.后端, true, 读选项)
    const 本库 = Array.isArray(原始.memories) ? 原始.memories : []
    // 2026-12-19：手动查询（whale_recall）可选把同一张卡的会话层记忆也翻出来；
    //   自动注入（钩子）不传这个开关，照旧只读本会话可见库 + 同卡共享层。
    let 查库 = 本库
    if (含同卡会话层) {
      try {
        const 已有 = new Set(本库.map((m) => String((m && m.id) || '')))
        const 跨 = 同卡会话层(会话.后端).filter((m) => m && m.id && !已有.has(String(m.id)))
        if (跨.length) 查库 = [...本库, ...跨]
      } catch { /* 同卡会话层拿不到不影响本会话结果 */ }
    }
    const c = 读桥配置()
    const 层们 = 层表(会话.后端, 读选项)
    const 景 = 景物线索(含同卡会话层 || c.景物注入 !== false ? 景物账(会话.逻辑) : null, 问题)
    // 2026-12-20（二次复核）：手动工具支持按完整编号 / 唯一前缀查一条（只在已授权可见的库里查）；
    //   关键词位置填的如果正好是完整编号（或编号样式且唯一前缀），也当按编号查。
    let 号 = 要号
    if (!号 && 问题) {
      if (查库.some((m) => m && String(m.id) === 问题)) 号 = 问题
      else if (/^#?[A-Za-z0-9_-]{6,64}$/.test(问题)) {
        const 指 = 问题.replace(/^#/, '')
        if (查库.some((m) => m && String(m.id || '').startsWith(指))) 号 = 指
      }
    }
    if (号) {
      const 精 = 查库.find((m) => m && String(m.id) === 号)
      const 候 = 精 ? [精] : 查库.filter((m) => m && String(m.id || '').startsWith(号))
      if (!候.length) return { ok: true, 文本: '没有找到编号「' + 号 + '」的记忆（可能不在当前可见的范围，或编号记错）。', 条们: [] }
      if (候.length > 1) {
        return { ok: true, 文本: '编号「' + 号 + '」对得上不止一条记忆：' + 候.slice(0, 5).map((m) => '[' + String(m.id) + '] ' + String(m.text || '').replace(/\s+/g, ' ').slice(0, 24)).join('；') + '。写完整编号再查。', 条们: [] }
      }
      const m = 候[0]
      const 条层 = 层们.get(String(m.id)) || '会话'
      const 行 = '· [' + String(m.id) + ']（' + 条层 + (m.同卡来源 ? '，来自同卡另一间会话' : '') + '）' + 成句({ 条: m, 分: 0, text: String(m.text || '') }, { 附注: 景.附注, 半衰期天: Number(c.半衰期天) || 14, 库: 查库 })
      return {
        ok: true,
        文本: 历史记忆框 + '\n' + 行,
        条们: [{ id: String(m.id), 分: 0, 层: 条层, ...(m.同卡来源 ? { 同卡会话: String(m.同卡来源.会话 || '') } : {}) }],
      }
    }
    const 想几条 = Math.max(1, Math.min(5, Number(上限) || Number(c.一次想起几条) || 3))
    const 池上限 = Math.max(30, (想几条 + 3) * 8)
    const 门 = Number.isFinite(Number(门槛)) ? Number(门槛) : (Number.isFinite(Number(c.记忆门槛)) ? Number(c.记忆门槛) : 0.45)
    const 权重 = {
      新鲜: c.权重新鲜, 重要: c.权重重要, 相关: c.权重相关,
      心境: c.权重心境 ?? 0,
      过期降权: c.过期降权 ?? 0.35,
      唤醒下限: c.唤醒下限,
    }
    const 搜索 = {
      关联命中: 景.关联命中,
      词: 问题, P: 0, A: 0, 上限: 池上限, 半衰天: Number(c.半衰期天) || 14,
      分词: c.分词模式 || '二元组', 权重, 读选项,
      条目: 查库,
    }
    const 融合 = 检索融合(会话.后端, 搜索, null)
    const 带层 = 融合.map((x) => ({ ...x, 层: 层们.get(String(x.条 && x.条.id)) || '会话' }))
    const 候选 = 按层配(限过期条(带层.filter((x) => Number(x.分) >= 门), 1), 想几条)
    if (!候选.length) return { ok: true, 文本: '', 条们: [] }
    const 补 = 同场补充(查库, 候选.map(x => x.条))
    for (const x of 候选) x.同场 = 补(x.条)
    // 2026-12-20（二次复核）：每条都带上完整编号（之后才能按编号查 / 关联）
    const 行们 = 候选.map((x) => '· [' + String((x.条 && x.条.id) || '') + '] ' + 成句(x, { 附注: 景.附注, 半衰期天: Number(c.半衰期天) || 14, 库: 查库 })).filter(Boolean)
    if (!行们.length) return { ok: true, 文本: '', 条们: [] }
    return {
      ok: true,
      文本: 历史记忆框 + '\n' + 行们.join('\n'),
      条们: 候选.map((x) => ({ id: String((x.条 && x.条.id) || ''), 分: Number(x.分) || 0, 层: x.层, ...(x.条 && x.条.同卡来源 ? { 同卡会话: String(x.条.同卡来源.会话 || '') } : {}) })),
    }
  } catch (e) {
    // 只把「不可用」给外面；别带路径 / 堆栈 / 诊断原文
    return { ok: false, 错: '记忆暂不可用', 文本: '', 条们: [] }
  }
}
