import './_isolated.mjs'
// 测试：编年史——旧事实降权但不删除（2026-12-09）
//   node 测试-过期降权.mjs
//   覆盖：① 已被取代的记忆检索分打 0.35 折，但仍能被检索到（不是删掉）；
//         ② 过期降权 = 0 就不再被想起；③ 注入时每轮最多带 1 条旧的；④ 注入那句话会标「旧说法」。
import fs from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { 检索, 读记忆, 限过期条, 成句 } from '../lib/memory.js'
import { 追加记忆 } from '../lib/store.js'

let 过 = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) { 过++; console.log('✓ ' + 名 + (详情 ? '  ' + 详情 : '')) } else { console.log('✗ ' + 名 + '  ' + 详情); process.exitCode = 1 } }
const 基 = { 新鲜: 0.20, 重要: 0.15, 相关: 0.60, 心境: 0.05, 访问加成: 0.08 }
const sid = 'supersede' + Date.now().toString(36)
const 文件 = join(homedir(), '.dsh', 'fish-memory', 'session-' + sid + '.json')
// 2026-12-12：题面必须自带一个「只有这两条才有」的词。
//   原来看：读记忆会把全局层（全局.json）一起并进来，全局那边一直在长（现在四十多条），
//   上限 10 的时候，旧那条被全局的旧事挤出了前十 —— 测试就红了，可代码没坏。
//   加一个随机记号，只有 新/旧 两条有它，就不会被别层抢名额。
const 记号 = 'zq' + Math.random().toString(36).slice(2, 7)
const 话 = '岁岁说' + 记号 + '白米饭要热一点'

try {
  const 新 = 追加记忆(sid, { text: '岁岁说' + 记号 + '白米饭要热一点，也愿意摸尾巴', importance: 0.5 })
  const 旧 = 追加记忆(sid, { text: '岁岁说' + 记号 + '白米饭要热一点，摸尾巴也行', importance: 0.5 })

  // 把「旧」那条标成已被取代（模拟事实更新）
  const j = JSON.parse(fs.readFileSync(文件, 'utf8'))
  j.memories.find((m) => m.id === 旧.id)['已被取代'] = { 被谁: 新.id, 为什么: '同一个「约定.白米饭」只留最新那条', 作废于: new Date().toISOString() }
  fs.writeFileSync(文件, JSON.stringify(j, null, 2), 'utf8')

  // 上限放到 50：全局层也会被并进来（四十多条），上限 10 的时候旧那条会被它们挤掉名额。
  const 跑 = (过期降权) => 检索(sid, { 词: 话, P: 0, A: 0, 上限: 50, 半衰天: 14, 分词: '二元组', 门槛: 1, 权重: { ...基, 过期降权 } })

  // ① 降权但仍在
  const 开 = 跑(0.35)
  const 中旧 = 开.find((x) => x.条.id === 旧.id)
  const 中新 = 开.find((x) => x.条.id === 新.id)
  验('旧的还在结果里（没被删）', Boolean(中旧), 中旧 ? '分 ' + 中旧.分 : '没出现')
  验('旧的分 = 新的 × 0.35（±0.02）', Boolean(中旧 && 中新) && Math.abs(中旧.分 - 中新.分 * 0.35) < 0.02, (中旧 && 中旧.分) + ' vs ' + (中新 && 中新.分))
  验('项里标了已过期', Boolean(中旧 && 中旧.项 && 中旧.项.已过期 === true))
  验('新的排前面', Boolean(中新 && 中旧) && 中新.分 > 中旧.分)

  // ② 0 = 不再被想起
  const 关 = 跑(0)
  验('过期降权 0 时旧的检不出来', !关.some((x) => x.条.id === 旧.id), 关.map((x) => x.条.id).join(','))
  // 1 = 不降权
  const 不降 = 跑(1)
  const 中旧1 = 不降.find((x) => x.条.id === 旧.id)
  验('过期降权 1 时和不标一样', Boolean(中旧1 && 中新) && Math.abs(中旧1.分 - 中新.分) < 0.02, (中旧1 && 中旧1.分) + ' vs ' + (中新 && 中新.分))

  // ③ 注入时每轮最多带 1 条旧的
  const 候选 = [
    { 条: { id: 'n1', text: '正常的' } },
    { 条: { id: 'o1', text: '旧一', 已被取代: { 为什么: 'x' } } },
    { 条: { id: 'n2', text: '正常的二' } },
    { 条: { id: 'o2', text: '旧二', 已被取代: { 为什么: 'y' } } },
  ]
  const 限 = 限过期条(候选)
  验('旧的只留 1 条', 限.filter((c) => c.条.已被取代).length === 1, 限.map((c) => c.条.id).join(','))
  验('正常的都不动', 限.filter((c) => !c.条.已被取代).length === 2)
  验('保留的是最靠前的那条旧的', 限.some((c) => c.条.id === 'o1') && !限.some((c) => c.条.id === 'o2'))
  验('上限可调 0 = 一条旧的都不带', 限过期条(候选, 0).filter((c) => c.条.已被取代).length === 0)

  // ④ 注入那句话标「旧说法」
  const 句旧 = 成句({ 条: { text: '旧说法的那条', 已被取代: { 为什么: 'x' } } })
  const 句新 = 成句({ 条: { text: '新说法的那条' } })
  验('旧的想起时标「旧说法」', 句旧.includes('旧说法') && 句旧.includes('已经被新的取代'), 句旧)
  验('新的不标', !句新.includes('旧说法'), 句新)

  // ⑤ 自动判重（「几乎一样」）仍然埋掉；只有新条带事实键才算明确取代
  {
    const 旧2 = 追加记忆(sid, { text: '插件叫铸心，是个情绪插件', importance: 0.5 })
    const 新2 = 追加记忆(sid, { text: '插件改名叫铸心了，是个情绪插件', importance: 0.5 })
    const 改 = () => {
      const jj = JSON.parse(fs.readFileSync(文件, 'utf8'))
      jj.memories.find((m) => m.id === 旧2.id)['已被取代'] = { 被谁: 新2.id, 为什么: '跟新记的几乎一样' }
      fs.writeFileSync(文件, JSON.stringify(jj, null, 2), 'utf8')
    }
    改()
    const r1 = 检索(sid, { 词: '插件 情绪插件', P: 0, A: 0, 上限: 10, 半衰天: 14, 分词: '二元组', 门槛: 1, 权重: { ...基, 过期降权: 0.35 } })
    验('自动判重的旧条：埋掉（不参与检索）', !r1.some((x) => x.条.id === 旧2.id), r1.map((x) => x.条.id).join(','))
    // 给新条补一个事实键 → 变成「同一件事的值变了」，旧条该以降权出现
    const jj = JSON.parse(fs.readFileSync(文件, 'utf8'))
    jj.memories.find((m) => m.id === 新2.id).事实键 = '约定.插件叫什么'
    fs.writeFileSync(文件, JSON.stringify(jj, null, 2), 'utf8')
    const r2 = 检索(sid, { 词: '插件 情绪插件', P: 0, A: 0, 上限: 50, 半衰天: 14, 分词: '二元组', 门槛: 1, 权重: { ...基, 过期降权: 0.35 } })
    const 中 = r2.find((x) => x.条.id === 旧2.id)
    验('新条带事实键时：旧的降权出现', Boolean(中) && 中.项.已过期 === true, 中 ? '分 ' + 中.分 : '没出现')
  }
} finally {
  for (const f of [文件, 文件 + '.bak', 文件 + '.bak-affect']) { try { if (fs.existsSync(f)) fs.unlinkSync(f) } catch { /* ignore */ } }
}
验('临时会话已清理', !fs.existsSync(文件))

console.log('\n全过 ' + 过 + ' 项')
