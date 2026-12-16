// 测试：哄的力度 / 享乐适应（2026-12-06，借 serene 0.1.0 的两个小机制）
//   node 测试-哄与适应.mjs
//   覆盖：是不是「哄」的识别、哄系数、适应系数、以及注入时的实际推动量差异。

import { 注入, 空状态, 是哄, 哄系数, 适应系数, 基线 } from '../lib/model.js'
import { mkdirSync, writeFileSync, unlinkSync, rmdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

let 过 = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) { 过++; console.log('✓ ' + 名 + (详情 ? '  ' + 详情 : '')) } else { console.log('✗ ' + 名 + '  ' + 详情); process.exitCode = 1 } }
const 近 = (a, b, 容 = 0.001) => Math.abs(a - b) <= 容

// ① 识别「哄」
{
  验('「他哄我」算哄', 是哄({ reason: '岁岁哄我别生气，摸摸头' }) === true)
  验('「安慰我」算哄', 是哄({ reason: '他安慰我说没事的' }) === true)
  验('「被哄」也算', 是哄({ reason: '被岁岁哄了一句' }) === true)
  验('「我去安慰他」不算哄', 是哄({ reason: '我去安慰他别难过' }) === false)
  验('「我劝他」不算哄', 是哄({ reason: '我劝他别生气' }) === false)
  验('情绪=温和但没在哄也不算', 是哄({ 情绪: '温和', reason: '岁岁说我温柔' }) === false)
  验('普通被夸不算哄', 是哄({ 情绪: '喜悦', reason: '岁岁夸我今天好看' }) === false)
  验('中性的不算哄', 是哄({ reason: '系统提醒：该喝水了' }) === false)
  // 2026-12-06 晚：不带「哄」字的真实哄法，看原句
  验('「不哭不哭」算哄', 是哄({}, '不哭不哭') === true)
  验('「放心好啦，一定会有人喜欢的」算哄', 是哄({}, '放心好啦，这么可爱的大肥鱼一定会有人喜欢的') === true)
  验('「放松放松，让我陪你聊聊」算哄', 是哄({}, '放松放松，要不让我来陪你聊聊天吧') === true)
  验('普通闲聊不算哄（原句也不像）', 是哄({}, '今天天气不错，出门走走') === false)
  验('反向排除：她是给的那一方（就算原句像哄）', 是哄({ reason: '我去安慰他别难过' }, '别难过了，我陪着你') === false)
  // 2026-12-06 晚：拿她喜欢的东西哄她（哄鱼饵）
  验('「来吃一口大白饭」算哄', 是哄({}, '大肥鱼，来，来吃一口大白饭吧，吃了大白饭就不会那么伤心了') === true)
  验('光提白饭不算哄', 是哄({}, '今天吃了一大碗白米饭') === false)
  验('「来」+ 尾巴 也算', 是哄({}, '来，把尾巴借你抱一下') === true)
}

// ② 哄系数：0.35（心情好）→ 1（比基线低 0.12 以上）
{
  验('心情好时只有三成半', 近(哄系数(基线.P), 0.35), String(哄系数(基线.P)))
  验('比基线低 0.12 就给满', 近(哄系数(基线.P - 0.12), 1))
  验('更低也不会超 1', 近(哄系数(基线.P - 0.5), 1))
  const 半 = 哄系数(基线.P - 0.06)
  验('中间是平滑的', 半 > 0.35 && 半 < 1, 半.toFixed(3))
}

// ③ 适应系数：P 低 = 1，P 高打折，单调下降
{
  验('P 低时不打折', 近(适应系数(0.1), 1))
  验('P 0.9 只剩六成出头', 近(适应系数(0.9, 0.4, 0.4), 0.61, 0.02), String(适应系数(0.9, 0.4, 0.4).toFixed(3)))
  验('单调不升', 适应系数(0.3) >= 适应系数(0.5) && 适应系数(0.5) >= 适应系数(0.8))
}

// ④ 注入：同一个正向评估，心情好时被哄只加一点点；真难受时给满
{
  const 哄事件 = { desirability: 0.5, arousal: 0.1, control: -0.2, unexpected: 0, target: '他人', 情绪: '温和', reason: '他哄我别难过，摸摸头' }
  const 普通 = { desirability: 0.5, arousal: 0.1, control: -0.2, unexpected: 0, target: '他人', 情绪: '喜悦', reason: '被夸了' }
  const 高兴 = { ...空状态(), e: { P: 0.5, A: 0, D: 0 } }
  const 难过 = { ...空状态(), e: { P: -0.2, A: 0.2, D: 0 } }
  const 高哄 = 注入(高兴, 哄事件).e.P
  const 高普 = 注入(高兴, 普通).e.P
  验('心情好时，被哄推动得比普通好事少', 高哄 < 高普, 高哄.toFixed(3) + ' vs ' + 高普.toFixed(3))
  // 难过的状态：哄系数≈1，跟关掉它几乎一样（同一个评估比才公平——换个情绪会换通道权重）
  const 低哄 = 注入(难过, 哄事件).e.P
  const 低关 = 注入(难过, 哄事件, { 哄力度: false }).e.P
  验('真难受时，哄给得和没打折时一样', 近(低哄, 低关, 0.005), 低哄.toFixed(3) + ' vs ' + 低关.toFixed(3))
  const 高关 = 注入(高兴, 哄事件, { 哄力度: false }).e.P
  验('心情好时，关掉折扣反而给得多', 高哄 < 高关, 高哄.toFixed(3) + ' vs ' + 高关.toFixed(3))
}

// ⑤ 注入：享乐适应开着时，高 P 下的正向推动比关掉时小；负向不打折
{
  const 评估 = { desirability: 0.6, arousal: 0.3, control: 0, unexpected: 0, target: '他人', 情绪: '喜悦', reason: '被夸了' }
  const 高 = { ...空状态(), e: { P: 0.7, A: 0, D: 0 } }
  const 开 = 注入(高, 评估).e.P
  const 关 = 注入(高, 评估, { 适应: false }).e.P
  验('适应开着时高 P 加得少', 开 < 关, 开.toFixed(3) + ' vs ' + 关.toFixed(3))
  const 坏 = { desirability: -0.6, arousal: 0.2, control: 0, unexpected: 0, target: '他人', 情绪: '悲伤', reason: '被说了重话' }
  const 坏开 = 注入({ ...空状态(), e: { P: -0.6, A: 0, D: 0 } }, 坏).e.P
  const 坏关 = 注入({ ...空状态(), e: { P: -0.6, A: 0, D: 0 } }, 坏, { 适应: true }).e.P
  验('负向两条路一样（不打折）', 近(坏开, 坏关, 0.002), 坏开.toFixed(3) + ' vs ' + 坏关.toFixed(3))
}

// ⑥ 词表：包里的默认 + 用户自己的那份（~/.dsh/emotion-memory/哄鱼饵.txt）合起来
{
  const { 设用户目录, 重新载入, 鱼饵们 } = await import('../lib/安抚.js')
  // 包里那份应该是空的（只有注释）——私人的饵放用户目录，不跟着包发
  const 包饵 = readFileSync(new URL('../lib/哄鱼饵.txt', import.meta.url), 'utf8').split(/\r?\n/).map((s) => s.trim()).filter((s) => s && !s.startsWith('#'))
  验('包里的哄鱼饵.txt 默认是空的', 包饵.length === 0, 包饵.join(','))
  const 临时 = join(tmpdir(), 'whale-heart-bait-' + Date.now())
  mkdirSync(临时, { recursive: true })
  writeFileSync(join(临时, '哄鱼饵.txt'), '# 注释\n小鱼干\n', 'utf8')
  设用户目录(临时)
  验('用户自己的饵能加上', 鱼饵们().includes('小鱼干'), 鱼饵们().join(','))
  验('用户加的饵也能触发哄', 是哄({}, '来，吃一口小鱼干吧') === true)
  设用户目录('')   // 退回默认（本机数据目录里有大白饭）
  验('退回默认后重新读到本机那份', 鱼饵们().includes('大白饭'), 鱼饵们().slice(0, 4).join(','))
  for (const f of ['哄鱼饵.txt']) { try { unlinkSync(join(临时, f)) } catch { /* ignore */ } }
  try { rmdirSync(临时) } catch { /* ignore */ }
}

console.log('\n全过 ' + 过 + ' 项')
