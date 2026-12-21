import './_isolated.mjs'
// 测试：访问加成的衰减、自发想起的钩子、改重要度（2026-12-08）
//   node 测试-权重.mjs
//   覆盖：① 同样被想起过，最近想起的加分高、很久没想起的加分低（ACT-R 的 t^-d 那一半）；
//         ② 自发想起没有钩子就什么都不想起来；③ emo_weight 改重要度（前缀编号、category 跟着变）。
import { readFileSync, writeFileSync, existsSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { 追加记忆 } from '../lib/store.js'
import { 检索, 挑自发, 改重要度, 读记忆, 自发权重 } from '../lib/memory.js'

let 过 = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) { 过++; console.log('✓ ' + 名 + (详情 ? '  ' + 详情 : '')) } else { console.log('✗ ' + 名 + '  ' + 详情); process.exitCode = 1 } }
const 天 = 86400000
const sid = 'session-weight-' + Date.now()
const 文件 = join(homedir(), '.dsh', 'fish-memory', sid + '.json')
const 甲话 = '主人答应今晚给我买白米饭，还说想摸大尾巴'
const 乙话 = '主人说今晚的白米饭要热一点，摸尾巴也行'
const 权重 = { 新鲜: 0.2, 重要: 0.8, 相关: 0.2, 心境: 0.05, 访问加成: 0.08 }
const 话 = '主人今晚买白米饭摸尾巴'

const 甲 = 追加记忆(sid, { text: 甲话, importance: 0.3 })
const 乙 = 追加记忆(sid, { text: 乙话, importance: 0.3 })

try {
  // 手写 hits / lastHit：甲是今天刚想起过 5 次，乙是 60 天前想起过 5 次
  const j = JSON.parse(readFileSync(文件, 'utf8'))
  for (const m of j.memories) {
    if (m.id === 甲.id) { m.hits = 5; m.lastHit = Date.now() - 1 * 天 }
    if (m.id === 乙.id) { m.hits = 5; m.lastHit = Date.now() - 60 * 天 }
  }
  writeFileSync(文件, JSON.stringify(j, null, 2), 'utf8')

  const 结果 = 检索(sid, { 词: 话, P: 0.2, A: 0, 上限: 60, 半衰天: 14, 门槛: 1, 分词: '二元组', 权重 })
  const 找 = (id) => 结果.find((x) => x.条.id === id)
  const A = 找(甲.id)
  const B = 找(乙.id)
  验('两条都进候选', Boolean(A && B))
  if (A && B) {
    验('最近想起的访问加成更高', A.项.访问加成 > B.项.访问加成, A.项.访问加成 + ' vs ' + B.项.访问加成)
    // 60 天 / 14 天半衰 = 4.28 个半衰 → 0.5^4.28 ≈ 0.051
    验('60 天没想起，加成败到一成以下', B.项.访问加成 < A.项.访问加成 * 0.1, B.项.访问加成 + ' vs ' + A.项.访问加成)
    验('总分也跟着下来', A.分 > B.分, A.分 + ' vs ' + B.分)
  }
  // 没有 lastHit 也不炸（老数据）：按记得那天算，照样能算分
  const 旧 = 追加记忆(sid, { text: '老条目：没有 lastHit', importance: 0.3 })
  const 旧结果 = 检索(sid, { 词: '老条目 没有 lastHit', P: 0.2, A: 0, 上限: 60, 半衰天: 14, 门槛: 1, 分词: '二元组', 权重 })
  验('没有 lastHit 的老条目照样能检索', 旧结果.some((x) => x.条.id === 旧.id))

  // ② 挑自发：有钩子才挑，没钩子返回 null
  const 候 = [{ id: 'a', text: '主人答应今晚买白米饭和摸大尾巴' }, { id: 'b', text: '看了一下午锻刀大赛的视频' }]
  // 2026-12-08 深夜：字面共词不再当钩子（词归联想），只有词一样时什么也不挑
  const 没钩 = 挑自发(候, 0, { 须有钩: true })
  验('只有共同词、没人物/景物/心情：什么都不想起来', 没钩 === null)
  const 同调 = 挑自发([{ id: 'c', text: '完全不相干的一句', affect: { P: 0.5 } }], 0.4, { 须有钩: true })
  验('心情同调也算钩子', Boolean(同调) && 同调.id === 'c')
  const 老规矩 = 挑自发(候, 0)
  验('不要钩子时行为不变（兼容）', Boolean(老规矩))
  // 人物钩 / 景物钩（2026-12-08 晚）
  const 候2 = [{ id: 'p', text: '奶油说她家的白化王蛇快到了' }, { id: 'q', text: '看了一下午锻刀大赛' }]
  const 人钩 = 挑自发(候2, 0, { 须有钩: true, 人: ['奶油'] })
  验('人物钩：提到的人对得上就挑它', Boolean(人钩) && 人钩.id === 'p', 人钩 && 人钩.id)
  验('人物钩：对不上就什么都不想起来', 挑自发([{ id: 'q', text: '看了一下午锻刀大赛' }], 0, { 须有钩: true, 人: ['奶油'] }) === null)
  const 景钩 = 挑自发([{ id: 's1', text: '在海岸捡到一只小螃蟹' }, { id: 's2', text: '今天修了音箱' }], 0, { 须有钩: true, 景: ['海岸', '海边'] })
  验('景物钩：提到的地方对得上就挑它', Boolean(景钩) && 景钩.id === 's1', 景钩 && 景钩.id)
  // 人和景物并成一个池（2026-12-08 深夜）：两个都提到时，两边的记忆都可能被挑中
  let 景中数 = 0
  for (let i = 0; i < 200; i += 1) {
    const 挑 = 挑自发([{ id: 'x', text: '海岸那边下雨了' }, { id: 'y', text: '奶油家的蛇' }], 0, { 须有钩: true, 人: ['奶油'], 景: ['海岸'], 年龄指数: 0 })
    if (挑 && 挑.id === 'x') 景中数 += 1
  }
  验('人物/景物并成一个池：景那条也能被挑中', 景中数 > 20 && 景中数 < 180, '景中 ' + 景中数 + '/200')
  // 年龄折扣（2026-12-08 晚）：越久远越难，但不停死
  const 现在 = Date.now()
  const 新条 = { at: new Date(现在 - 1 * 天).toISOString() }
  const 旧条 = { at: new Date(现在 - 365 * 天).toISOString() }
  const 新权 = 自发权重(新条, 0.5, 现在)
  const 旧权 = 自发权重(旧条, 0.5, 现在)
  验('越久远权重越低', 新权 > 旧权 * 10, 新权.toFixed(3) + ' vs ' + 旧权.toFixed(3))
  验('幂律留长尾（旧事不是零）', 旧权 > 0, 旧权)
  验('指数 0 = 不看年龄', 自发权重(旧条, 0, 现在) === 1 && 自发权重(新条, 0, 现在) === 1)
  验('指数 1 是 1/(天龄+1)', Math.abs(自发权重(旧条, 1, 现在) - 1 / 366) < 0.001, 自发权重(旧条, 1, 现在))
  验('没有时间就当新的', 自发权重({ text: 'x' }, 0.5, 现在) === 1)
  // 加权抽样：指数很大时，旧事几乎不会被勾中
  const 抽样条 = [{ id: '旧', text: '海岸那边的旧事', at: 旧条.at }, { id: '新', text: '海岸那边的新事', at: 新条.at }]
  let 旧中 = 0
  for (let i = 0; i < 300; i += 1) {
    const 挑 = 挑自发(抽样条, 0, { 须有钩: true, 景: ['海岸'], 年龄指数: 8 })
    if (挑 && 挑.id === '旧') 旧中 += 1
  }
  验('加权抽样偏近期（旧事几乎不中）', 旧中 <= 2, '旧事中 ' + 旧中 + '/300')

  // ③ 改重要度
  const 前 = (读记忆(sid).条目 || []).find((m) => m.id === 甲.id)
  验('初始重要度 0.3', 前 && 前.importance === 0.3)
  const r1 = 改重要度(sid, 甲.id, 0.9)
  验('改得动', r1.ok === true && r1.新 === 0.9, JSON.stringify(r1))
  const 后 = (读记忆(sid).条目 || []).find((m) => m.id === 甲.id)
  验('存下来的是 0.9、category 还是 event', 后.importance === 0.9 && 后.category === 'event')
  const r2 = 改重要度(sid, 甲.id.slice(0, 6), 1)
  验('前缀编号也认', r2.ok === true && r2.新 === 1)
  验('重要度 1 就变 stable_profile', (读记忆(sid).条目 || []).find((m) => m.id === 甲.id).category === 'stable_profile')
  验('越界会夹住', 改重要度(sid, 乙.id, 3).新 === 1)
  验('找不到就报错', 改重要度(sid, 'em不存在', 0.5).ok === false)
  验('正文没被改', (读记忆(sid).条目 || []).find((m) => m.id === 甲.id).text === 甲话)
  // 被取代的旧记忆：改重要度只是留档，要把「已被取代」带出来（2026-12-08）
  const j2 = JSON.parse(readFileSync(文件, 'utf8'))
  const 别 = j2.memories.find((m) => m.id === 乙.id)
  别['已被取代'] = { 被谁: 'mmx0000', 为什么: '跟新记的几乎一样', 作废于: new Date().toISOString() }
  writeFileSync(文件, JSON.stringify(j2, null, 2), 'utf8')
  const r3 = 改重要度(sid, 乙.id, 0.9)
  验('被取代的改完会提醒', r3.ok === true && r3.取代.length > 0, JSON.stringify(r3))
} finally {
  for (const f of [文件, 文件 + '.bak', 文件 + '.bak-affect']) { try { if (existsSync(f)) unlinkSync(f) } catch { /* ignore */ } }
}

console.log('\n全过 ' + 过 + ' 项')

