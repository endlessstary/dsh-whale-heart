// 测试：emo_recall 的拼装（2026-12-06）
//   node 测试-回忆.mjs
//   覆盖：按 id 找（精确/前缀/找不到）、指纹话（正常/补盖/没有）、出处话（有原话/没原话/没坐标）、整段拼装。

import { 找一条, 指纹话, 出处话, 拼出来, 清原话, 对上词, 建议词, 同天候选 } from '../lib/回忆.js'

let 过 = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) { 过++; console.log('✓ ' + 名 + (详情 ? '  ' + 详情 : '')) } else { console.log('✗ ' + 名 + '  ' + 详情); process.exitCode = 1 } }

const 条 = [
  { id: 'em0e0b1c04-4', text: '主人答应晚上给我买白米饭', at: '2026-12-05T12:00:00.000Z', importance: 0.6, affect: { 词: '温和', P: 0.3, A: 0, D: 0 }, ref: { session: 'session-abc', seq: 2451 } },
  { id: 'em7ece66cb-c', text: '另一个会话里的事', at: '2026-12-04T12:00:00.000Z', importance: 0.4, affect: { 词: '平常', 补盖: 1 }, ref: { session: 'session-xyz', seq: 3 } },
  { id: 'emold', text: '没有指纹、没有坐标的一条', at: '2026-11-01T12:00:00.000Z', importance: 0.5, affect: null, ref: null },
  { id: 'mmx8l6zc8342', text: '后端生成的编号（mm 开头）', at: '2026-12-05T12:00:00.000Z', importance: 0.5, affect: { 词: '平常' }, ref: null },
]

// ① 找
{
  验('精确 id 找得到', 找一条(条, 'em0e0b1c04-4').id === 'em0e0b1c04-4')
  验('前缀找得到', 找一条(条, 'em7ece').id === 'em7ece66cb-c')
  // 记忆后端生成的 id 是 mm 开头，不是 em —— 两种都得认
  验('mm 开头的编号也认', 找一条(条, 'mmx8l6z').id === 'mmx8l6zc8342')
  验('找不到返回 null', 找一条(条, 'em不存在') === null)
  验('空 id 返回 null', 找一条(条, '') === null)
}

// ② 指纹话
{
  验('正常指纹', 指纹话(条[0]).includes('当时心里：温和'))
  验('补盖的不冒充当时', 指纹话(条[1]).includes('后来补的'))
  验('没有指纹就说没有', 指纹话(条[2]).includes('没有指纹'))
}

// ③ 出处话
{
  验('有原话就用原话', 出处话(条[0], '今晚给你买白米饭呀').includes('原话：「今晚给你买白米饭呀」'))
  验('没原话说清在哪', 出处话(条[1]).includes('原话在别的会话'))
  验('没坐标就说没坐标', 出处话(条[2]).includes('没有出处坐标'))
  // 原话里混着 DSH 自己的注入（时间说明 / system-reminder / 上下文间隔），不能当成她说的那句端上来
  const 脏 = 'Time sampled while preparing turn 996, step 12: 2026-12-03T20:46:44+08:00[Asia/Shanghai]\nBrowser time zone for this request: Asia/Shanghai. Interpret otherwise-unqualified dates and times in this zone\nOKOK，那么现在可以帮我做一下这个A吗\n<system-reminder> 这一轮的背景：一堆不是人说的话 </system-reminder>\nElapsed since the preceding step context: 10m 3s.'
  验('时间说明剥掉了', !清原话(脏).includes('Time sampled'))
  验('system-reminder 剥掉了', !清原话(脏).includes('不是人说的话'))
  验('上下文间隔也剥掉了', !清原话(脏).includes('Elapsed since'))
  验('人话留着', 清原话(脏) === 'OKOK，那么现在可以帮我做一下这个A吗', 清原话(脏))
  验('出处里用的是干净原话', 出处话(条[0], 脏).includes('原话：「OKOK，那么现在可以帮我做一下这个A吗」'))
  // 剥完只剩系统注入时，不能谎称「原话在别的会话里」
  验('只剩注入时说清楚', 出处话(条[0], '<system-reminder>全是系统的话</system-reminder>').includes('原话只剩系统注入'))
}

// ④ 整段
{
  const 空 = 拼出来([], {})
  验('空结果一句话', 空.includes('没有找到完全对得上的'))
  验('空结果给出路', 空.includes('更具体的词') || 空.includes('说法不一样'))
  const 段 = 拼出来([{ m: 条[0], 分: 0.512 }, { m: 条[2] }], { 词: '白米饭', 原话Of: (m) => (m.id === 'em0e0b1c04-4' ? '今晚给你买白米饭呀' : '') })
  验('有抬头和条数', 段.startsWith('记起 2 条（关键词「白米饭」）'), 段.split('\n')[0])
  验('带正文全文', 段.includes('正文：主人答应晚上给我买白米饭'))
  验('带检索分', 段.includes('检索分 0.51'))
  // 语义那一路没有「检索分」，要分开标，不能混成一个数
  const 语义段 = 拼出来([{ m: 条[0], 分: 0, 语义: 0.72 }], { 词: '买饭' })
  验('语义分单独标', 语义段.includes('语义 0.72') && !语义段.includes('检索分'), 语义段.split('\n')[0])
  验('带原话', 段.includes('原话：「今晚给你买白米饭呀」'))
  验('第二条没有原话也照常列出', 段.split('\n').filter((l) => l.startsWith('2. ')).length === 1)
}

// ④-B 那件事的其余几轮（2026-12-12 A）
{
  const 带场 = { ...条[0], covers: [{ session: 'session-abc', seq: 2451 }, { session: 'session-abc', seq: 2452 }, { session: 'session-abc', seq: 2453 }] }
  const 段 = 拼出来([{ m: 带场 }], { 原话Of: () => '', 同场Of: () => [{ seq: 2452, 文: '那我明天去买' }, { seq: 2453, 文: '顺便再买两碗' }] })
  验('摊开那件事的其余几句', 段.includes('那件事当时一共说了这几句') && 段.includes('那我明天去买') && 段.includes('顺便再买两碗'), 段.split('\n').slice(-4).join(' ｜ '))
  const 缺 = 拼出来([{ m: 带场 }], { 同场Of: () => [{ seq: 2452, 文: '只有一句读得到' }] })
  验('读不到的几轮要标出来', 缺.includes('还有 1 句只留了坐标'), 缺.split('\n').slice(-2).join(' ｜ '))
  const 全读不到 = 拼出来([{ m: 带场 }], { 同场Of: () => [] })
  验('全读不到就说明只留了坐标', 全读不到.includes('其余原文已经不在事件流里'), 全读不到.split('\n').slice(-2).join(' ｜ '))
  const 单轮 = 拼出来([{ m: { ...条[0], covers: [{ session: 'session-abc', seq: 2451 }] } }], { 同场Of: () => [] })
  验('只有它自己一轮时不啰嗦', !单轮.includes('那件事当时') && !单轮.includes('只留了坐标'))
}

// ⑤ 知道感（2026-12-08）：空手不装找到、弱匹配要标出来、强匹配别啰嗦
{
  const 空 = 拼出来([], { 词: '加急 申请' })
  验('空手说「没有完全对得上」，不再说「没有找到相关的记忆」', 空.includes('没有找到完全对得上的') && !空.includes('没有找到相关的记忆'), 空.slice(0, 30))
  验('空手给出路（换具体词或编号）', 空.includes('更具体的词') && 空.includes('编号'))
  const 弱 = 拼出来([{ m: 条[0], 分: 0.42 }], { 词: '白米饭 尾巴' })
  验('弱匹配要标出来', 弱.includes('弱匹配'))
  验('弱匹配说清靠什么对上的', 弱.includes('只对上了') && 弱.includes('白米饭'), 弱.split('\n').filter((l) => l.includes('弱匹配'))[0])
  验('弱匹配给换词建议', 弱.includes('换这几个词试试'))
  const 强 = 拼出来([{ m: 条[0], 分: 0.68 }], { 词: '白米饭' })
  验('强匹配不标弱、也不提换词', !强.includes('弱匹配') && !强.includes('换这几个词试试'))
  const 按编号 = 拼出来([{ m: 条[0], 分: NaN }], {})
  验('按编号取的（分是 NaN）不标弱', !按编号.includes('弱匹配'))
  验('对上词：整词命中、且去掉互相包含的短词', JSON.stringify(对上词('白米饭 尾巴', '主人答应晚上给我买白米饭和摸大尾巴')) === '["白米饭","尾巴"]', JSON.stringify(对上词('白米饭 尾巴', '主人答应晚上给我买白米饭和摸大尾巴')))
  验('对上词：整词没有就退双字组', 对上词('今晚吃饭', '吃饭团').length > 0, JSON.stringify(对上词('今晚吃饭', '吃饭团')))
  const 建 = 建议词('白米饭', '主人答应晚上给我买白米饭和摸大尾巴')
  验('换词建议不含查询里已给的词、不含数字串', !建.includes('白米饭') && !建.some((w) => /\d/.test(w)), JSON.stringify(建))
  验('换词建议有近重复去重', (() => { const x = 建议词('开场', '发出 发出去 发出去了'); return x.filter((w) => w.includes('发出')).length <= 1 })(), JSON.stringify(建议词('开场', '发出 发出去 发出去了')))
}

// ④-C 同一天里可能有关的几条（2026-12-12 按需聚类）
{
  const 段 = 拼出来([{ m: 条[0] }], { 同天Of: () => [{ 像: 0.89, text: '同一个约定换了个名字，重新记了一条' }] })
  验('列出同一天的相关候选', 段.includes('同一天里可能有关的几条') && 段.includes('同一个约定换了个名字') && 段.includes('像度 0.89'), 段.split('\n').slice(-2).join(' ｜ '))
  const 无 = 拼出来([{ m: 条[0] }], { 同天Of: () => [] })
  验('没有候选就不出这行', !无.includes('同一天里可能有关'))
}

// ④-D 同天候选（2026-12-13：没有日期的别凑成同一天）
{
  const 库 = [
    { id: 'a', text: '约定：日记归情绪记忆所有', at: '2026-12-03T02:00:00.000Z' },   // 东八区 12-03 10:00
    { id: 'b', text: '约定：日记归【铸心】所有', at: '2026-12-03T08:00:00.000Z' },   // 东八区 12-03 16:00
    { id: 'c', text: '两条都没有日期的一条', at: null, createdAt: null },
    { id: 'd', text: '两条都没有日期的另一条', at: undefined, createdAt: undefined },
    { id: 'e', text: '另一天的一条', at: '2026-12-05T02:00:00.000Z' },
  ]
  const 像度Of = (x, y) => (x.id === 'a' && y.id === 'b' ? 0.89 : 0.2)
  const 出 = 同天候选(库, 库[0], 像度Of, { 线: 0.6 })
  验('同一天的候选只挑跨过线的那条', 出.length === 1 && 出[0].text.includes('铸心'), JSON.stringify(出))
  验('没有日期的不会被凑成同一天', !出.some((x) => /都没有日期/.test(x.text)))
  const 空 = 同天候选(库, 库[2], 像度Of, { 线: 0.6 })
  验('本身没有日期 → 直接不配对', 空.length === 0, JSON.stringify(空))
  const 多 = 同天候选(库, 库[0], () => 0.9, { 线: 0.6, 上限: 1 })
  验('上限生效', 多.length === 1)
}

console.log('\n全过 ' + 过 + ' 项')

