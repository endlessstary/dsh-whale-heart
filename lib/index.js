// dsh-emotion-memory —— 铸心模型 0.1（2026-11-03）
//
// 把「心情」和「记忆」并成一件事：
//   · 情绪：PAD 三轴 + 中科院 14 通道（model.js），精力单独一维；
//   · 记忆：条目落在 fish-memory 的会话 JSON 里，每条补一个「情感指纹」——写的时候心里什么样；
//   · 注入分两块：
//       ① 每轮：心里…（PAD + 精力），它是底色；
//       ② 带条件：只有当这轮的话命中某条旧记忆（且分数够）才冒一句「想起一件事：…（当时心里：…）」。
//
// 0.1 只做「皮层」：不动 fish-memory 的捕获与工具，读它的库、给它盖章、统一注入。
// 下一版再把捕获逻辑并进来，插件名里的"0.1"就是为这个留的。

import { readFileSync, writeFileSync, existsSync, mkdirSync, appendFileSync, statSync, renameSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

import { 空状态, 注入 as 情绪注入, 回落 as 情绪回落, 状态行, 基线, 露与藏, 节律基线, 反刍判, 事相似, 回味判, 伤口判 } from './model.js'
import { 余震和, 加余震, 清余震 } from './余震.js'
import { 底回落, 底推动, 底色句, 底色牌 } from './底色.js'
import { 时长分, 睡眠质量, 更新债 } from './睡眠.js'
import { 回潮判 } from './model.js' // 回潮（2026-12-04）：单独一行，别动上面那行（后面几个补丁都按原样匹配）
import { 余波牵引 } from './model.js' // 余波（2026-12-04）
import { tickEnergy } from './axes.js'
import { 检索, 检索融合, 向量, 补向量, 成句, 盖章, 读记忆, 记命中, 再巩固, 遗忘, 建记忆文件, 渐忘, 挑自发, 设词典, 指纹可用, 模型在, 向量法, 标回顾, 改重要度, 加链接, 加链接们, 断链, 清僵尸链, 限过期条 } from './memory.js'
import { 链接默认, 读链, 有效强 } from './链接.js'
import { 判一轮, 最后真话, 最后我话, 最后身份, 行动结果, 合并评估, 小问, 是人话 } from './judge.js'
import { 快评, 该跳吗 } from './快评.js'
import { 本地日期 } from './日期.js'
import { 记事件, 收尾如果超时, 像不像 } from './事件.js'
import { 联想 } from './联想.js'
import { apply as 挂记忆后端 } from './记忆后端.js' // B：鱼的记忆并进来了（2026-12-03）
import { 认说话人, 认这人, 默认在意, 记一次, 关系话, 排行, 是主人, 起个昵称, 加别名, 显示名, 规范化, 定信任, 定三轴, 定调段, 已定段, 定看法, 定全名, 定虚构, 结算承诺, 认账号, 认账名, 扫一遍, 渠道从, 账号从, 是主人账号, 自动并账, 并两条 } from './关系.js'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { spawn, execFileSync } from 'node:child_process'

function 根插件目录() {
  try { return fileURLToPath(new URL('..', import.meta.url)) } catch { return '.' }
}

// 语义那一路的两个依赖在不在（2026-12-06）：
// 不能只看「插件目录/node_modules」—— pnpm 的 profile 会把 @huggingface/transformers
// 装在 profile 根上，从插件里 bare import 照样解析得到，但文件不在插件自己脚下。
// 所以按 Node 的解析规则试一次，试通了才算装了。
function 语义依赖在() {
  try {
    const req = createRequire(join(根插件目录(), 'package.json'))
    req.resolve('@huggingface/transformers')
    req.resolve('onnxruntime-node')
    return true
  } catch { return false }
}

// 话 → 向量：每轮结束预先算好，注入时要同步用（text() 不能 await）
const 向量缓存 = {}
import { 追加记忆, 情绪脱钩 } from './store.js'
import { 写日记 as 写日记文件, 有日记的日子, 会话日记目录, 今天 as 今天本地 } from './日记.js'
import { 读关系书, 写关系书, 全部关系名 } from './关系存储.js'
import { 找一条, 拼出来 } from './回忆.js'
import { 挑选一条, 组提示, 解析回顾, 读原话, 能回顾, 回顾概率, 净 } from './回顾.js'
import { 设脱敏, 脱敏 } from './脱敏.js'
import { 写景物, 扫景物, 提到, 景物句, 景物卡, 景物默认, 算景物微调, 规范化景物, 物品标签, 显示名 as 景物显示名 } from './景物.js'
import { 存图, 列图, 取图, 谁挂着, 图的话 } from './图片.js'
import { 压入, 整理, 成行, 主题句, 对话条, 工具条, 未了条, 清掉做完的, 限类, 语义同, 挂景 } from './短期计划.js'
import { 短句 } from './短句.js'
import { 压, 弹, 整理 as 整理栈, 成行 as 栈成行, 该压们, 该弹, 清栈 } from './目标栈.js'
import { loadHostDeps } from './hostdeps.mjs'

const hostDeps = await loadHostDeps()
const defineTool = hostDeps.defineTool

const 家 = join(homedir(), '.dsh')
const 目录 = join(家, 'emotion-memory')
const 状态文件 = join(目录, 'state.json')
const 目录在家 = () => 目录

// 默认会话（家）：日记按会话分本时，家沿用根目录（历史一条都不动）。
// 优先读世界控制台的 life.json；没有就退到配置里绑定的第一个会话。
function 默认会话id() {
  try {
    const j = JSON.parse(readFileSync(join(家, 'worlds', 'default', 'life.json'), 'utf8'))
    const id = String(j.homeSessionId || '').replace(/^session-/, '')
    if (id) return id
  } catch { /* 没装世界控制台 */ }
  try {
    const 列 = Array.isArray(配置.绑定会话) ? 配置.绑定会话 : (配置.绑定会话 ? [配置.绑定会话] : [])
    return 列.map((x) => String(x || '').replace(/^session-/, '')).filter(Boolean)[0] || ''
  } catch { return '' }
}

export const inject = ['systemPrompt', 'agents', 'llm', 'webServer', 'timer', 'tools', 'sessions', 'sessionTitle'] // 后四个是鱼的记忆要的

// 把她自己的情绪用词折算成 14 个通道的系数（一次小调用，结果进全局词表）
const 折算通道 = ['喜悦', '乐观', '放松', '惊讶', '温和', '依赖', '无聊', '悲伤', '恐惧', '焦虑', '轻蔑', '厌恶', '怨恨', '敌意']
// 比喻、整句不适合当情绪词的键（太长，或带「像/似/如同/一样/仿佛」）
function 像比喻词(w) {
  const t = String(w || '').trim()
  return t.length > 8 || /像|似|如同|一样|仿佛|得像/.test(t)
}

async function 问折算(ctx, agent, 词们) {  const 系统 = '你把「一个人描述自己心情时用的词」先分类、再折算。'
    + '只看一件事：这个词说的是「我现在是什么感受」，还是「我是什么状态、对什么事是什么姿态」。'
    + '心里怎么想、什么感受（高兴、委屈巴巴、心里发毛、丢人、上头、别扭、心酸、得意、心软、尴尬、发怵、寒心、不服气、咽不下这口气）算「情绪」——'
    + '哪怕它是某种情绪的别称、哪怕 14 个通道里没有直接对应的名字，也照样按情绪折，别因为「叫法不像情绪」就归到态度；'
    + '累、困、饿、困倦、头疼、腰疼这类身体状态算「生理」；'
    + '不是感受本身、而是一件事上的立场或做事的姿态（较真、服气、认命、随性、敷衍、懒散、认真、客气）算「态度」。'
    + '拿不准时问自己一句：她是在说她现在的感受吗？是就按情绪——宁可多折一点，别把感受丢掉。'
    + '「依赖」是靠着、离不开某个人那种（撒娇、指望他），不是「认同 / 服气 / 被说服」——服气、佩服这种「认了对方更强」的，折温和（可以带一点放松），别往依赖上凑。'
    + '如果一个通道都说不太通，宁可留空（类照写），别硬往最接近的那个蹭——留空页面上会显示「还没收录」，比折错干净。'
    + '情绪词再折算成 14 个基本情绪的强度系数（0~1，可以给多个）。只输出一个 JSON 对象，不要解释、不要 markdown。通道只能是：' + 折算通道.join(' ') + '。'
  const 用户 = '这些词：' + 词们.join('、') + '\n\n输出形如：{"委屈巴巴":{"类":"情绪","通道":{"悲伤":0.6,"怨恨":0.3}},"丢人":{"类":"情绪","通道":{"悲伤":0.4,"焦虑":0.35}},"犯困":{"类":"生理"},"较真":{"类":"态度","通道":{"焦虑":0.3,"轻蔑":0.25}}}。'
    + '生理词只给 {"类":"生理"}，不要给通道。'
    + '态度词也要折一份最接近的通道，但权重压低（每项 0.15~0.5）；有几项就写几项，不用凑总和、也别为了凑数硬加（各通道独立算，不归一），类写「态度」。'
    + '只有完全无关的具体名词（人名、地名、物品）才给 {"类":"情绪","通道":{}}。'
  // 2026-12-07：maxTokens 从 500 提到 1200 —— 现在的模型会先「想」一段，
  //   500 很容易全花在推理上、正文一个字都没吐（折算就是这么连续失败的）。
  const 回 = await 小问(ctx, agent, 系统, 用户, 1200)
  // 2026-12-01：失败要分得清是「模型没回」还是「回了但 JSON 坏了」——只写一句「调用或解析没成功」查不动
  const 记 = (msg) => {
    try { appendFileSync(join(目录, 'diag.log'), new Date().toISOString() + ' ' + msg + '\n') } catch { /* ignore */ }
  }
  if (!回) {
    记('折算调用没返回（空）：' + 词们.join('、'))
    return null
  }
  const a = 回.indexOf('{')
  const b = 回.lastIndexOf('}')
  if (a < 0 || b <= a) {
    记('折算输出里没有 JSON：' + String(回).replace(/\s+/g, ' ').slice(0, 160))
    return null
  }
  try {
    const 原 = JSON.parse(回.slice(a, b + 1))
    const 出 = {}
    for (const [词, 映] of Object.entries(原)) {
      if (!词 || typeof 映 !== 'object' || !映) { 出[词] = { 类: '情绪', 通道: {} }; continue }
      // 新格式 { 类, 通道 }；也兼容老格式（直接就是通道表）
      const 类 = 映.类 === '生理' ? '生理' : (映.类 === '态度' ? '态度' : '情绪')
      const 源 = 映.通道 && typeof 映.通道 === 'object' ? 映.通道 : (映.类 ? {} : 映)
      const 干 = {}
      // 姿态词（类=态度）的单项上限在代码里截，别指望模型自觉：
      // 0.5 = 「最多五成」，一个姿态词再怎么折，单条也到不了 80% 的变色线；感受词不压
      const 上限 = 类 === '态度' ? 0.5 : 1
      for (const [通, v] of Object.entries(源))
        if (折算通道.includes(通) && Number(v) > 0) 干[通] = Math.min(上限, Math.round(Number(v) * 100) / 100)
      出[词] = 类 === '生理' ? { 类 } : { 类, 通道: 干 }
    }
    return 出
  } catch {
    记('折算输出解析失败：' + String(回).replace(/\s+/g, ' ').slice(0, 200))
    return null
  }
}

const 默认配置 = {
  注入: true,            // 每轮那句
  记忆注入: true,        // 条件回忆
  记忆门槛: 0.45,
  // 隐私信息自动屏蔽（2026-12-08，默认关）：手机号 / 邮箱 / 身份证 / 银行卡 / 密码 / 验证码 → 占位符。
  // 只作用于写入（记忆正文、ref.原话、回顾原话、台面话题），不动历史。
  隐私脱敏: false,
  隐私脱敏词: '',       // 额外要屏蔽的关键词，逗号分隔（比如「社保号」）
  向量检索: true,        // 语义这一路；关掉只走字面（模型没装也自动退回字面）
  语义门槛: 0.55,        // 语义那一路算「像」的门槛（bge-zh q8 + cls 池化；0.55 把该中的和不相干的分开）
  分词模式: '词',        // '词'（默认：词级 FMM + 二元组兜底，见 lib/分词.js）| '二元组'（老行为，出问题可切回）
  重复间隔分钟: 10,     // 同一条记忆多久内不重复冒
  每天记忆上限: 0,      // 0 = 不限（靠去重间隔防刷屏）
  一次想起几条: 1,      // 一轮里最多送几条记忆
  派生阈值: 0.35,       // 派生情绪超过这个值才在注入里补一句
  哄力度: true,          // 被哄时按「当下有多难受」决定这句哄多管用（0.35~1.0）
  适应: true,            // 享乐适应：P 已经很好时，正向推动打折（负向不打折）
  适应线: 0.4,           // P 高过这条线才开始打折
  适应强度: 0.4,         // 最多打到 6 折
  关系影响: true,        // 关系（亲/敌/信）影响这一轮的心情推动量
  关系强度: 0.15,        // 影响幅度：0.15 → 最亲近 ×1.15、最敌对的正向 ×0.85
  景物注入: true,        // 这一轮提到场景/物品时，带一句她对它的态度（同一条有冷却）
  景物冷却分钟: 30,      // 同一个景物两次注入至少隔这么久
  // 景物自动微调（2026-12-07 晚，主人要的）：她容易忘记记，所以系统替她往前推一小步。
  // 只在**这一轮真的提到**那条景物时才推，幅度按「这件事多剧烈」算；推了什么会写进那一条的「系统推」。
  景物自动推: true,
  景物推基础: 0.02,      // 平时一小步多大（0~1 的轴上）
  景物推上限: 0.12,      // 事很剧烈时一大步多大
  景物推置信: 40,        // 这一轮判定置信低于它就不推
  景物推相关: 0.35,      // 小模型说「这句话跟它多相关」低于它就不推（只是顺口提到）
  景物推每天: 5,         // 同一条景物一天最多被系统推几次
  回顾: true,            // 想起一件事时，顺手多看它一眼（第一版：只记录，不改心情/关系）
  回顾最小天: 1,         // 至少隔多久的事才值得回看（一天内的先不翻）
  回顾最大天: 365,       // 再久就不挑了
  回顾间隔小时: 20,      // 同一条的冷却起点；之后每回顾一次 ×1.6，最长 30 天（没有硬上限）
  半衰期天: 14,         // 记忆新鲜度的半衰期（天）
  自发想起: true,                            // 重要（≥0.8）的事隔几天会自己冒出来一次（2026-12-01）
  自发间隔天: 7,                             // 同一条重要记忆至少隔这么多天才会再自己冒出来
  自发年龄指数: 0.5,                          // 「忽然想起」的年龄折扣（幂律）：0 = 不看年龄，越大越偏近期
  短期计划: true,                            // 每轮注入「此刻手头」的短期计划（2026-12-08）
  短期计划槽: 4,                              // 台面容量（1~8）；默认 4（Cowan 4±1）
  短期计划语义阈: 0.85,                       // 话题语义合并的门槛（0.6~0.95）；拿不到向量就不合并
  目标栈: true,                              // 子任务钻进去时，上一层目标留在栈里（2026-12-08 第二层）
  目标栈深: 6,                               // 栈最多几层
  权重新鲜: 0.20,       // 检索打分：新鲜度
  权重重要: 0.15,       // 检索打分：重要性
  权重相关: 0.60,       // 检索打分：字面相关
  权重心境: 0.05,       // 检索打分：心境一致
  访问加成: 0.08,       // 每次被想起，重要性临时加多少
  唤醒下限: 0.25,       // 2026-12-08：高唤醒记忆的检索新鲜度下限（0 = 关掉，回到纯指数衰减）
  过期降权: 0.35,       // 2026-12-09：带旧事实（已被取代）的记忆降权多少（编年史：不删，只往后排）
  遗忘天数: 180,        // 超过这么多天、没被想起、又不重要的，移进"已遗忘"
  遗忘重要阈值: 0.6,    // 重要度高于这个就不忘
  精力初值: 80,
  // 绑定：跟前两个插件一个意思 —— '全部' 或 '指定' 某一个会话
  绑定模式: '全部',   // '全部' | '指定'
  绑定会话: [],       // 绑定模式='指定' 时生效：可以绑多个会话
  // 心情动力学参数（2026-11-03 起可调）
  基线P: 0.15, 基线A: -0.1, 基线D: 0,
  昼夜节律: true,                         // 基线随钟点上下摆（正性下午高、凌晨低）
  节律时区: '',                            // 留空 = 跟系统时区；换地方可填 America/New_York 这种
  弛豫P: 0.045, 弛豫A: 0.105, 弛豫D: 0.06,   // 每 5 分钟一轮的回落比例（2026-12-01 ×0.3：人类有情绪惯性）
  衰减倍数: 1,                              // 情绪衰减的整体倍率：2 = 每种情绪按半衰期淡得快一倍
  反刍: true,                               // 同一件事被反复提起 → 那条负面情绪衰减更慢（2026-12-03）
  反刍次数: 3,                              // 这么多次算「同一件事」
  反刍窗分钟: 120,                          // 观察窗
  // 一场事「闲多久算完」：这是兜底，不是事件时长上限（连续聊不会因为到点就切）。2026-12-05 做成可调。
  事件空闲分: 30,
  反刍拖长倍: 1.4,                          // 反刍时半衰拉长多少（文献效应量不大，1.3~1.5 够）
  分心加快倍: 1.5,                          // 她真的去做了别的事 / 话题转开时，负面情绪衰减加快多少
  回味: true,                               // 同一件好事被分享/被回应/又被想起 → 正向情绪拖得更久（2026-12-03）
  回味窗分钟: 90,                           // 回味 / 分享的观察窗
  回味拖长倍: 1.2,                          // 回味时正向半衰拉长多少（文献里 savoring 的效应温和，1.1~1.3 够）
  伤口: true,                               // 同一个人同一类事反复落在同一处 → 下一次同样的伤害更重（2026-12-03）
  伤口最多加重: 0.5,                        // 最多重一半（0.5 = +50%）
  伤口每次加重: 0.35,                       // 每在同一处再受一次伤，深度加多少（第一次只记不加）
  伤口半衰小时: 24,                         // 伤口多久淡一半：一天剩一半
  伤口哄好减轻: 0.5,                        // 每次被同一个人哄好，最近那处伤口减多少（1 = 直接抹掉）
  回潮: true,                               // 隔了几天又提起那件难过的事 → 再拖慢一次（2026-12-04）
  回潮天数: 3,                              // 隔这么多天才算「久别重提」（不是反刍）
  回潮强度门槛: 0.45,                       // 当初那件事有多疼（|合意性|×唤醒）；太轻的不回潮
  回潮幅度: 0.15,                           // 强度满时，那条负面情绪半衰再拖长到 1.15 倍
  回潮周年天: 30,                           // 隔这么久再提，算「周年式」回潮，幅度 ×1.5
  余波: true,                               // 想起一件事的那一下，心情被它的指纹轻拉一把（2026-12-04）
  余波比: 0.055,                            // 基础牵引比例（3%~8% 之间；负面记忆会再乘 1.35）
  余波门槛: 0.35,                           // 当前最强情绪低于它才拉 —— 当下正浓时不被旧事盖掉
  余波冷却分钟: 30,                         // 同一条记忆这么久之内只拉一次
  余震: true,                               // 冲击大的事过去后留一个几小时的尾巴（2026-12-06）
  余震门槛: 0.5,                            // |合意性| 到这个才留
  余震比例: 0.35,                           // 留事件当时推动量的几成
  余震半衰小时: 4,                          // 这条尾巴多久退一半
  余震上限: 0.2,                            // 所有余震加起来最多把基线偏多少
  底色: true,                               // 慢层：这几天整体偏成什么样（2026-12-06）
  底色比例: 0.18,                           // 一件事推进慢层多少
  底色半衰天: 3,                            // 慢层多久回一半（天）
  底色分歧线: 0.12,                         // 此刻和底色差多少才说「两处不在一个温度」
  底色注入: true,                           // 注入里多说一句底色；关掉就只记录、不注入
  派生脱敏: { 爱欲: '想要贴近', 情欲: '很想贴近' },              // 派生情绪在注入里换成中性说法：{"爱欲":"想要贴近"}（页面照显原词）
  读出阈值: 0.12,                           // 超过这个比例才进混合
  精力每小时掉: 3,                          // 醒着
  睡眠回复: 45,                             // 跨夜一觉
  睡眠影响心情: true,                       // 睡眠质量影响情绪（2026-12-06）
  睡眠恢复上限: 0.06,                       // 睡好时最多给多少正向恢复
  睡债加重: 1.2,                            // 睡得差时债务长多快
  睡债消退: 0.5,                            // 睡得好时债务还多快
  闲置回复: 4,                              // 闲置一小时以上，每小时回多少
  小憩回复: 2,                              // 闲置半小时到一小时
  每轮扣: 2,                                // 聊一轮
  掩饰层: true,                             // 注入里多说一句「旁人大概看得出什么」
  关系账: true,                             // 按「人」记暖度（情绪场仍按会话）
  首次引导: true,                            // 第一次注入时附一段「这套插件在做什么、先问一句怎么称呼」
  起伏读词: true,                            // 词读「比自己的底色高多少」，不读绝对强度（常驻的温和会被压成平常）
  正向消退敌意: 0.5,                         // 关系：一次好相处让敌意退多少（0 = 敌意完全不动，各走各的）
  负向折扣亲近: 0.7,                         // 关系：一次被惹让亲近掉多少（0 = 亲近完全不动）
  关系半衰天: 45,                           // 关系：多久没说话，亲近/敌视回到中性一半
  关系信半衰天: 90,                         // 关系：信任掉得更慢
  关系归档天: 90,                           // 关系：多久没说话才可能被淡忘
  关系归档强度: 0.25,                       // 关系：离中性多近才淡忘（越接近 0 越严格）
  联想: true,                               // 顺着已想起的事往下摸一跳（A 那件事里的词 → X 的另一件事）
  联想门槛: 0.3,                            // 共享词权重占种子多少才算联想得上
  情绪桥: true,                             // 情绪重的记忆联不到词，就按「心境一致」补一条
  情绪桥显著: 0.35,                         // 记忆的情感指纹要多强才够格当情绪桥
  反差桥: true,                             // 开心时也允许想起「同一件事当时的难」（做到了才想起当时多难）
  修复桥: true,                             // 难受时也允许想起「那时候的暖」（怀旧；越想越酸也是真的）
  卡面色浓度: 0.36,                          // 心情页卡片右上角那片颜色的浓度上限（设置页「卡片配色」）
  卡片椭圆大小: 300,                         // 那片椭圆光晕的宽度，px（越大铺得越开）
  卡片过渡软度: 0.5,                         // 0 = 边缘干脆看得出弧线，1 = 化得很开几乎没有边界
  情绪条最暗: 0.80,                         // 刚过 80% 那一端提亮到多少（1 = 本色）
  情绪条最亮: 1.08,                         // 情绪条到 100% 时提亮到多少（1 = 本色）；以前写死 1.40，温和/放松会白掉
  情绪条变亮缓度: 1.8,                       // 80→100% 的提亮曲线，越大前段越慢（1 = 线性）
  自定义词表: [],                            // 自家词典：昵称、外号、圈内黑话（整词当 token，别被二元组切碎）
  表情名字表: '',                             // 可选：表情库 names.json 的路径，里面的名字也进词典
  新词表: '',                                // 可选：挖新词.mjs 产出的 新词.json，里面的词也进词典
  新词最少频次: 8,                           // 新词至少出现这么多次才收（太低会进碎片）
  新词上限: 300,                             // 最多收多少个新词
  场合表: {},                               // 会话 → 场合：{ "<sessionKey>": "开发" }；没写的用 默认场合
  默认场合: '陪伴',                          // 陪伴 / 开发 / …… 名字随你起
  不记感情场合: [],                         // 默认空 = 全局一本账；填了场合名，该场合只更新「最近 / 次数」
  不记心情会话: [],                         // 这些会话不更新、也不注入心情（工作会话用它）
  不记关系会话: [],                         // 这些会话不写关系账（卡还是全局一张）
  不记记忆会话: [],                         // 这些会话不写自动记忆
  不记日记会话: [],                         // 这些会话不写日记、页面也不显示（2026-12-06）
  主人名字: '',                             // 主人在这套里叫什么（QQ 昵称）；空 = 谁都不当主人，别猜
  自己名字: '大肥鱼',                        // 「这是我自己」的称呼（逗号分隔）：判定写「听闻」时不会把自己写成一张卡
  通用称呼: '',                              // 很多鲸鱼娘都会有的外号（逗号分隔，比如 小鱼,团长）：对不上唯一的人就不建卡、只记「待问」
  主人称呼: '主人',
  主人账号: [],                             // 主人的平台账号，写「渠道:编号」：['qq:123456'] —— 昵称会重名、会改，编号不会                          // 认出是主人时，提示词里怎么称呼
  关系进注入: false,                         // 要不要把「眼前这人」写进每轮的注入里（默认不带，防注入变长）
  看法提醒: true,                            // 有人还没写过「看法」时，注入里提一句（每人只提一次）
  注入分档: true,                            // 平时给短行，情绪/精力真变了才展开（2026-11-29）
  注入观察: false,                           // 只往 diag 记「本轮该用哪档」，不改注入内容 —— 先看再调
  附加预算: 120,                             // 「看法提醒」这类附加句的单句上限（超了整句丢掉，并记 diag）
  关系句静默分钟: 30,                        // 同一句关系话多少分钟内不重复念
  衰减保护: 0.6,                             // 三根轴「分越高、凉得越慢」的强度（0 = 关掉，回到固定半衰期）
  未了提醒: true,                            // 「未了的事」隔一阵自己冒出来（想起来≠非要说，文案里写明提不提随你）
  未了间隔小时: 24,                          // 第一次想起的间隔（之后每次乘以 未了拉长倍）
  未了拉长倍: 2,                             // 每想起一次，下次间隔乘这个数 —— 越在意乘得越慢
  未了忘掉天: 45,                            // 间隔拉长到这个天数就当忘了，不再主动想起来
  判定窗口分钟: 30,                          // 上一轮距今在多少分钟内，才把最近几轮当「接着聊」的语境
  判定最多条: 8,                             // 语境最多给几条消息（超了按时间窗收缩到 1 条）
  会话里的人: {},                           // 显式指定「这个会话默认是谁」：{ "<sessionKey>": "小林" }；身份头拿不到时用它兜底（不是猜）
  快评跳过: true,                           // 第一阶段：事务性轮次不调判定模型（省一次请求）
  最多连续跳过: 3,                          // 连着跳过这么多轮就强制判一次，免得状态飘太久
}

// 模块级：apply 里会把真实配置挂上来，模块函数（走时钟等）用这个
let 运行配置 = { ...默认配置 }
// 2026-12-08 晚修的 bug：模块级函数也会读配置（读未了 / 读景物 / 关系开关 / 自建词表…），
// 但「配置」原来只在 apply() 里才有。那些函数里的 配置 其实是未定义 —— ReferenceError 被各自的
// try/catch 吞掉、安静地退回默认值：**「不记关系会话」这个勾从来没生效过**（工作台设了「关系关」，
// 关系 / 景物 / 未了照旧读得写得出），自建词表 / 学来的词也一直没被用上。
// 现在给模块级一个真的 配置；apply 里读到的覆盖它（同一个对象，设置页保存时原地改）。
let 配置 = { ...默认配置 }
function 挂上配置(c) { if (c && typeof c === 'object') 配置 = c }

// 读 JSON 时顺手去掉 BOM：Windows 编辑器（PowerShell 的 Set-Content、记事本）爱加这个，
// 一旦带上，JSON.parse 会直接抛，插件就整份退回默认配置（主人名字变空、绑定变全部）。
function 读JSON(路径) {
  const s = readFileSync(路径, 'utf8')
  return JSON.parse(s && s.charCodeAt(0) === 0xFEFF ? s.slice(1) : s)
}

function 读配置() {
  try { return { ...默认配置, ...读JSON(join(目录, 'config.json')) } } catch { return { ...默认配置 } }
}
function 写配置(c) { mkdirSync(目录, { recursive: true }); writeFileSync(join(目录, 'config.json'), JSON.stringify(c, null, 2), 'utf8') }

// 「通用称呼」名单（2026-12-07）：很多鲸鱼娘都会有的外号。放在配置里，主人和**她自己**都能改
// （她用 emo_common：加 / 去 / 看）。这里的 helper 只读不写，写口统一走 存通用称呼。
function 通用称呼表(配) {
  return String((配 && 配.通用称呼) || '').split(/[,，、\s]+/).map((s) => s.trim()).filter(Boolean)
}
function 存通用称呼(列) {
  const 去重 = Array.from(new Set((列 || []).map((s) => String(s || '').trim()).filter(Boolean))).slice(0, 20)
  const 新 = { ...读配置(), 通用称呼: 去重.join(',') }
  写配置(新)
  运行配置.通用称呼 = 新.通用称呼
  return 去重
}

function 读状态() {
  try { return 读JSON(状态文件) } catch { return { sessions: {} } }
}
function 写状态(j) { mkdirSync(目录, { recursive: true }); writeFileSync(状态文件, JSON.stringify(j, null, 2), 'utf8') }

const 会话键 = (v) => String(v == null ? '' : v).trim().replace(/^session-/, '')

// 每次读盘、只写自己那一份 —— 别整份覆盖（否则会把别的进程/迁移写进去的东西抹掉）
function 读一份(key) {
  const j = 读状态()
  return 取状态(j, key)
}
function 存一份(key, s) {
  const j = 读状态()
  j.sessions = j.sessions || {}
  j.sessions[key] = s
  writeFileSync(状态文件, JSON.stringify(j, null, 2), 'utf8')
}

// 这条记忆出自哪儿（2026-12-01）：会话 id + 最后一次「对方说话」的事件序号。
// 核记忆时按它直接回读原话，不用靠时间窗猜（老记忆没这个字段，退回按时间找）。
// 解析 emo_todo 的期限：支持 "2026-12-05" 或 "3天后" / "3天"（2026-12-01）
function 解析期限(文, 现在 = Date.now()) {
  const s = String(文 || '').trim()
  if (!s) return 0
  const 日 = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  if (日) {
    const t = new Date(Number(日[1]), Number(日[2]) - 1, Number(日[3]), 0, 0, 0, 0).getTime()
    return Number.isFinite(t) ? t : 0
  }
  const 天 = s.match(/^(\d+)\s*天/)
  if (天) return 现在 + Number(天[1]) * 86400000
  return 0
}

/** 两条坐标是不是同一条用户消息（判定去重用，2026-12-01）。 */
export function 同一坐标(甲, 乙) {
  if (!甲 || !乙) return false
  if (!甲.session || !乙.session) return false
  if (String(甲.session) !== String(乙.session)) return false
  return Number(甲.seq) > 0 && Number(甲.seq) === Number(乙.seq)
}

export function 取坐标(agent) {
  try {
    const 会话 = agent && agent.session
    const id = String((会话 && 会话.id) || '')
    if (!id) return null
    const evs = (typeof 会话.snapshotEvents === 'function') ? 会话.snapshotEvents() || [] : []
    for (let i = evs.length - 1; i >= 0; i -= 1) {
      const e = evs[i]
      const 型 = String((e && (e.type || e.kind)) || '')
      if (型 !== 'user/message') continue
      // 系统塞进来的（提醒、时间块【我的时间】、她自己的 〔续跑〕、runtime-context）不是人说的话：
      // 拿它当坐标，会让「同一句已经判过」的判断失效 —— 2026-12-02 记录里那句 17:18 的话被 17:20 又判了一次，
      // 就是因为中间插了一条 dsh-world-life 的【我的时间】事件。
      if (!是人话(e)) continue
      const seq = Number(e && e.seq)
      if (Number.isFinite(seq) && seq > 0) {
        // 2026-12-06：消息事件自带 time（epoch ms）—— 这是「她什么时候说的」，写记忆时该用它当 at，
        // 而不是落盘那一刻（一场事会跨几轮，落盘可能是几小时后，她 12-05 就抓到一条凌晨的话被记成上午）。
        const 时 = Number(e && (e.time || e.timestamp || e.at))
        return { session: id, seq, ...(Number.isFinite(时) && 时 > 0 ? { at: 时 } : {}) }
      }
      break
    }
  } catch { /* 取不到就算了 */ }
  return null
}

// 场合（2026-11-26）：会话 → 场合，默认 陪伴；不记感情的场合只记「在场」。
function 场合从(key, 配置) {
  try {
    const 表 = (配置 && 配置.场合表) || {}
    const k = String(key || '')
    const 名 = 表[k] || 表[k.replace(/^session-/, '')] || ''
    return String(名 || (配置 && 配置.默认场合) || '陪伴').trim().slice(0, 12) || '陪伴'
  } catch { return '陪伴' }
}
function 不记感情的场合(场合, 配置) {
  try {
    const list = (配置 && 配置.不记感情场合) || []
    return Array.isArray(list) && list.map((x) => String(x).trim()).includes(场合)
  } catch { return false }
}

// 会话开关（2026-12-02）：某个会话关掉「心情 / 关系 / 记忆」里的某几样。
// 名单是会话 key 数组；带不带 session- 前缀都认。空数组 = 不关。
function 关了(名单, key) {
  try {
    if (!Array.isArray(名单) || !名单.length) return false
    const 去 = (x) => String(x || '').trim().replace(/^session-/, '')
    return 名单.some((x) => 去(x) && 去(x) === 去(key))
  } catch { return false }
}

// 首次引导记过没有（每个会话一次；重启也不重复）
function 读过引导(key) {
  try {
    const j = 读JSON(join(目录, '引导过.json'))
    return Boolean(j && j[key])
  } catch { return false }
}
function 记引导(key) {
  try {
    let j = {}
    try { j = 读JSON(join(目录, '引导过.json')) || {} } catch { j = {} }
    j[key] = Date.now()
    writeFileSync(join(目录, '引导过.json'), JSON.stringify(j), 'utf8')
  } catch { /* 记不上就算了，大不了多引导一次 */ }
}

// 关系账 / 未了（2026-12-06：按会话分本，读写都在 lib/关系存储.js）
//   · 默认会话（家）第一次读时从 state.json 顶层迁一份（顶层留着当备份）；
//   · 其他会话从空开始；
//   · 不勾「关系」的会话：关系卡和景物读返回空、写直接丢掉（不报错，安静地不记）；
//   · **「未了」不受这个勾影响**（2026-12-08 晚）：答应过的事总要留着，跟社交账无关。
function 关系关了(key) {
  try { return 关了(配置.不记关系会话, key) } catch { return false }
}
// 隐私信息自动屏蔽（2026-12-08）：默认关，给需要的人开。开关 + 额外词在配置里，
// 读配置 / 保存配置后同步给 lib/脱敏.js（store.js 和记忆后端的写入口共用同一份状态）。
// 只有四处走它：记忆正文、ref.原话、回顾里存的原文、台面「话题」那一行。
function 同步脱敏配置() {
  try {
    设脱敏(配置.隐私脱敏 === true, 配置.隐私脱敏词, (话) => {
      try { appendFileSync(join(目录, 'diag.log'), new Date().toISOString() + ' 脱敏 ' + 话 + '\n') } catch { /* ignore */ }
    })
  } catch { /* 读不到就当关着 */ }
}
// 「这是我自己」名单（2026-12-07）：她自己平时的自称。判定偶尔会把这些写进「听闻」，
// 结果关系账里冒出「大肥鱼（听闻）」这种自己对自己的二手印象。配置里能改，逗号分隔。
// 例外（同日晚）：账上**已经有一张真人卡**（聊过或挂过账号）时不算自己 —— 群里真有个人叫「大肥鱼」，
// 那也是别人。
function 是自己(名, 配, 表) {
  const n = String(名 || '').trim()
  if (!n) return false
  const 实 = 表 && 表[n]
  if (实 && (Number(实.次) > 0 || (Array.isArray(实.账号) && 实.账号.length))) return false
  const 单 = String((配 && 配.自己名字) || '大肥鱼').split(/[,，、\s]+/).map((x) => x.trim()).filter(Boolean)
  return 单.some((x) => n === x || n.startsWith(x)) || /^(大肥鱼|小肥鱼|本肥鱼)$/.test(n)
}

// 一个叫法在账上撞到了谁（键名 / 全名 / 昵称 / 别名都算）。返回命中的键，可能 0 个、也可能好几个。
function 找同名卡(表, 名) {
  const t = String(名 || '').trim()
  if (!t) return []
  const 出 = []
  for (const [键, 原] of Object.entries(表 || {})) {
    if (键 === t) { 出.push(键); continue }
    const 条 = 规范化(原)
    const 别 = [条.全名, 条.昵称, ...(Array.isArray(条.别名) ? 条.别名 : [])].map((x) => String(x || '').trim()).filter(Boolean)
    if (别.includes(t)) 出.push(键)
  }
  return 出
}

// 歧义「待问」：拿不准的名字先记在这（12 小时有效），下一轮注入里提一句，提完就清掉。
function 读待问(key) {
  try {
    const j = 读JSON(join(目录, '待问.json')) || {}
    const x = j && j[key]
    if (!x || !x.名) return null
    if (Date.now() - (Number(x.at) || 0) > 12 * 3600e3) return null
    return x
  } catch { return null }
}
function 记待问(key, 内容) {
  try {
    const p = join(目录, '待问.json')
    let j = {}
    try { j = 读JSON(p) || {} } catch { j = {} }
    j[key] = { ...内容, at: Date.now() }
    writeFileSync(p, JSON.stringify(j), 'utf8')
  } catch { /* ignore */ }
}
function 清待问(key) {
  try {
    const p = join(目录, '待问.json')
    const j = 读JSON(p) || {}
    if (!j[key]) return
    delete j[key]
    writeFileSync(p, JSON.stringify(j), 'utf8')
  } catch { /* ignore */ }
}
function 读关系表(key) {
  if (关系关了(key)) return {}
  try { return 读关系书(key, { 默认: 默认会话id(), 旧关系: (读状态().关系 || {}) }).关系 || {} } catch { return {} }
}

// 景物关系（2026-12-07）：场景 / 物品，跟人物卡同一本书里的 `景物` 段。
// 不勾「关系」的会话，和关系账一样：读返回空、写直接丢。
function 读景物(key) {
  if (关系关了(key)) return {}
  try { return 读关系书(key, { 默认: 默认会话id() }).景物 || {} } catch { return {} }
}
function 存景物(key, 表) {
  if (关系关了(key)) return false
  try { 写关系书(key, { 景物: 表 || {} }, { 默认: 默认会话id() }); return true } catch { return false }
}

// ── 景物自动微调（2026-12-07 晚，主人要的）────────────────────────────────────────
// 为什么要：她容易忘。一个半年没提过的场景，全靠她主动记，数据会永远停在旧值。
// 怎么才安全：
//   · 只有**这一轮真的提到**那条景物才有资格推（跟注入同一个命中条件）；
//   · 单独问一次小模型「这句话跟它有多直接的关系、往哪边推」，不是拿整轮情绪硬套
//     （不然随口一句玩笑里带到的老屋，也会被算成「老屋变可怕了」）；
//   · 幅度很小：一般 0.02 上下，事很剧烈最多 0.12；每天同一条最多推几次；
//   · 推了什么写进那一条的「系统推」，面板背面能查，也能被她自己的一次 emo_scene 盖过去。
const 景物推系统 = `你是「她对某个场景/物品的态度」的观察员。只输出一个 JSON，不要解释、不要 markdown。

她账上记着对某条景物的四条态度：好恶（-1 嫌 ~ 1 喜欢）、吸引（-1 想躲开 ~ 1 想凑近）、惧怕（0~1）、熟悉（0~1）。
这一轮她说完话，你要判断：**这句话有没有真的推动她对这个景物的态度**。

字段：
- 相关：0…1，这句话跟这条景物有多直接的关系。只是顺口提到、拿它打比方、或者提的是别的事里带到的名字 = 0.1~0.3；正在说它、身在其中、因为它高兴或难受 = 0.7~1
- 好恶 / 吸引 / 惧怕 / 熟悉：各 -1…1，只表示**往哪边推**（-1 往下、1 往上、0 不动）；拿不准就给 0
- 由：一句话、20 字内，说为什么这么判（第三人称写事，不写「此刻」「现在」这类持续状态）

规则：
1. 说的不是它，就给低 相关 和全 0 —— 别把别的事的情绪牵到这条景物上。2. 真跟它有关时才给方向；四根轴可以各走各的（例如好恶涨、惧怕也涨）。
3. 熟悉只在她「又见了一次 / 又用了它 / 发现新细节」时才动。
4. 平淡的、纯事务的一轮，全部给 0。`

async function 推景物一条(ctx, agent, key, 名, 条, 这一句, 评估, 配) {
  const t = 条 || {}
  const 用户 = '她说的话：\n' + String(这一句 || '').slice(0, 600)
    + '\n\n账上的景物：「' + 景物显示名(t, 名) + '」（' + (t.类 || '物品') + '）'
    + '\n现在：好恶 ' + Number(t.好恶).toFixed(2) + '、吸引 ' + Number(t.吸引).toFixed(2)
    + '、惧怕 ' + Number(t.怕).toFixed(2) + '、熟悉 ' + Number(t.熟).toFixed(2)
    + (t.看法 ? '\n她写过：' + String(t.看法).slice(0, 200) : '')
  const 回 = await 小问(ctx, agent, 景物推系统, 用户, 220)
  if (!回) return
  const a = 回.indexOf('{')
  const b = 回.lastIndexOf('}')
  if (a < 0 || b <= a) return
  let 解 = null
  try { 解 = JSON.parse(回.slice(a, b + 1)) } catch { return }
  if (!解 || typeof 解 !== 'object') return
  const 相关 = Math.max(0, Math.min(1, Number(解.相关) || 0))
  const 相关门槛 = Math.max(0, Number(配.景物推相关 ?? 景物默认.推相关))
  const 置信 = Math.max(0, Math.min(100, Number(评估 && 评估.confidence) || 0))
  if (相关 < 相关门槛) return
  const 强度 = 相关 * (置信 / 100)
  // 现在的值从盘上重读一次（这一轮可能已经有别的写入，别拿旧表覆盖）
  const 现在 = 读景物(key)
  const 旧 = 现在[名]
  if (!旧) return
  const 微 = 算景物微调({
    相关, 强度,
    好恶: 解.好恶, 吸引: 解.吸引, 惧怕: 解.惧怕 ?? 解.怕, 熟悉: 解.熟悉 ?? 解.熟,
    怕: 旧.怕,
    基础: Number(配.景物推基础 ?? 景物默认.推基础),
    上限: Number(配.景物推上限 ?? 景物默认.推上限),
  })
  const 增 = 微.出
  if (!增.好恶 && !增.吸引 && !增.怕 && !增.熟) return
  const 部分 = {}
  if (增.好恶) 部分.好恶 = 旧.好恶 + 增.好恶
  if (增.吸引) 部分.吸引 = 旧.吸引 + 增.吸引
  if (增.怕) 部分.怕 = 旧.怕 + 增.怕
  if (增.熟) 部分.熟 = 旧.熟 + 增.熟
  部分.系统推 = [...(Array.isArray(旧.系统推) ? 旧.系统推 : []), {
    at: Date.now(), 由: String(解.由 || '').slice(0, 80),
    好恶: 增.好恶, 吸引: 增.吸引, 怕: 增.怕, 熟: 增.熟, 强度: Math.round(强度 * 1000) / 1000,
  }]
  const r = 写景物(现在, 名, 部分)
  if (!r.条) return
  if (!存景物(key, r.表)) return
  try {
    appendFileSync(join(目录, 'diag.log'), new Date().toISOString()
      + ' 景物推 「' + 名 + '」' + 四轴变化(增) + '（相关 ' + 相关.toFixed(2) + '、强度 ' + 强度.toFixed(2) + '）——' + String(解.由 || '') + '\n')
  } catch { /* ignore */ }
}

function 四轴变化(增) {
  const 名 = { 好恶: '好恶', 吸引: '吸引', 怕: '惧怕', 熟: '熟悉' }
  return Object.entries(名)
    .filter(([k]) => Math.abs(Number(增[k]) || 0) > 0)
    .map(([k, 字]) => ' ' + 字 + (增[k] > 0 ? ' +' : ' ') + Number(增[k]).toFixed(3))
    .join('')
}
function 存关系表(key, 表) {
  if (关系关了(key)) return
  try { 写关系书(key, { 关系: 表 || {} }, { 默认: 默认会话id() }) } catch { /* ignore */ }
}
// 「未了」不跟「关系」开关走（2026-12-08 晚，主人定的）：
//   未了是「手头还欠着什么」，关系卡是「跟谁处得怎么样」——两件事。
//   工作台可以不建关系卡、不吃情绪噪声，但答应过的事一定要留着。
//   存储上它们还在同一本书里（~/.dsh/emotion-memory/关系/会话-<id>.json），读的时候各读各的。
function 读未了(key) {
  try { return 读关系书(key, { 默认: 默认会话id(), 旧未了: (读状态().未了 || []) }).未了 || [] } catch { return [] }
}
function 存未了(key, 表) {
  try { 写关系书(key, { 未了: Array.isArray(表) ? 表.slice(-200) : [] }, { 默认: 默认会话id() }) } catch { /* ignore */ }
}

// 自家词典：昵称、外号、圈内黑话（每轮刷一次，很便宜）
function 刷新词典() {
  const 词 = []
  try {
    const 自 = 配置.自定义词表
    if (Array.isArray(自)) for (const w of 自) 词.push(String(w || ''))
  } catch { /* ignore */ }
  try {
    for (const 名 of 全部关系名()) 词.push(String(名))
  } catch { /* ignore */ }
  try {
    const p = String(配置.表情名字表 || '').trim()
    if (p) {
      const st = statSync(p)
      if (!模块级.表情词缓存 || 模块级.表情词缓存.at !== st.mtimeMs) {
        const j = 读JSON(p)
        模块级.表情词缓存 = { at: st.mtimeMs, 词: Object.values(j || {}).map((x) => x && x.名).filter(Boolean) }
      }
      for (const w of 模块级.表情词缓存.词) 词.push(String(w))
    }
  } catch { /* 没有就不加 */ }
  try {
    const p = String(配置.新词表 || '').trim()
    if (p) {
      const st = statSync(p)
      if (!模块级.新词缓存 || 模块级.新词缓存.at !== st.mtimeMs) {
        const j = 读JSON(p)
        const 最少 = Number(配置.新词最少频次) || 8
        const 上限 = Number(配置.新词上限) || 300
        模块级.新词缓存 = {
          at: st.mtimeMs,
          词: Object.entries(j || {})
            .filter(([, v]) => Number(v && v.频次) >= 最少)
            .sort((a, b) => Number(b[1].分) - Number(a[1].分))
            .slice(0, 上限)
            .map(([w]) => w),
        }
      }
      for (const w of 模块级.新词缓存.词) 词.push(String(w))
    }
  } catch { /* 没有新词表就不加 */ }
  try { 设词典(词) } catch { /* ignore */ }
}

// 词表（全局）：她自己用的词 → 14 个通道的系数。emo_mood 遇到没见过的词就问一次小模型，之后一直复用。
// 2026-12-01：加一份**内置常用词表**（下面 30 个高频说法）。
//   好处：新装的人开箱就能看到这些词被折算好，不用先等小模型折一遍；
//   她会用到的怪词（「雀跃」「有点舍不得」这种）仍然靠小模型现折，折过的进 state.json 的 词表。
//   内置表只做「底」，她自己的词表覆盖在上面；以后加词改这里，不用动她的数据。
const 内置词表 = {
  开心: { 类: '情绪', 通道: { 喜悦: 0.75, 乐观: 0.3 } },
  高兴: { 类: '情绪', 通道: { 喜悦: 0.75, 乐观: 0.25 } },
  快乐: { 类: '情绪', 通道: { 喜悦: 0.8 } },
  愉快: { 类: '情绪', 通道: { 喜悦: 0.7, 放松: 0.2 } },
  兴奋: { 类: '情绪', 通道: { 喜悦: 0.6, 惊讶: 0.4, 乐观: 0.3 } },
  期待: { 类: '情绪', 通道: { 乐观: 0.7, 喜悦: 0.35 } },
  安心: { 类: '情绪', 通道: { 放松: 0.65, 温和: 0.35 } },
  踏实: { 类: '情绪', 通道: { 放松: 0.6, 温和: 0.3 } },
  平静: { 类: '情绪', 通道: { 放松: 0.7 } },
  轻松: { 类: '情绪', 通道: { 放松: 0.7, 喜悦: 0.2 } },
  舒服: { 类: '情绪', 通道: { 放松: 0.6, 喜悦: 0.3 } },
  温柔: { 类: '情绪', 通道: { 温和: 0.75, 依赖: 0.2 } },
  心软: { 类: '情绪', 通道: { 温和: 0.7, 依赖: 0.25 } },
  暖: { 类: '情绪', 通道: { 温和: 0.6, 喜悦: 0.3 } },
  想念: { 类: '情绪', 通道: { 依赖: 0.6, 温和: 0.35 } },
  舍不得: { 类: '情绪', 通道: { 依赖: 0.5, 悲伤: 0.25, 温和: 0.3 } },
  情欲: { 类: '情绪', 通道: { 依赖: 0.45, 喜悦: 0.25, 温和: 0.2, 焦虑: 0.1 } }, // 2026-12-04：比爱欲更靠近性驱力那档
  雀跃: { 类: '情绪', 通道: { 喜悦: 0.7, 乐观: 0.45, 惊讶: 0.2 } },
  难过: { 类: '情绪', 通道: { 悲伤: 0.75 } },
  伤心: { 类: '情绪', 通道: { 悲伤: 0.8 } },
  失落: { 类: '情绪', 通道: { 悲伤: 0.6, 无聊: 0.15 } },
  委屈: { 类: '情绪', 通道: { 悲伤: 0.5, 焦虑: 0.25, 怨恨: 0.2 } },
  心酸: { 类: '情绪', 通道: { 悲伤: 0.6, 温和: 0.2 } },
  想哭: { 类: '情绪', 通道: { 悲伤: 0.75, 焦虑: 0.2 } },
  紧张: { 类: '情绪', 通道: { 焦虑: 0.7, 恐惧: 0.3 } },
  着急: { 类: '情绪', 通道: { 焦虑: 0.65, 乐观: 0.15 } },
  不安: { 类: '情绪', 通道: { 焦虑: 0.6, 恐惧: 0.35 } },
  害怕: { 类: '情绪', 通道: { 恐惧: 0.8 } },
  发怵: { 类: '情绪', 通道: { 恐惧: 0.55, 焦虑: 0.3 } },
  生气: { 类: '情绪', 通道: { 敌意: 0.6, 怨恨: 0.2 } },
  // 2026-12-07：不服气是「咽不下这口气」，算情绪（敌意那侧带一点轻蔑和委屈）；
  // 跟「服气」（认同对方更强，属态度）分开写，两个都在表里时才不会互相带偏。
  不服气: { 类: '情绪', 通道: { 敌意: 0.4, 轻蔑: 0.3, 怨恨: 0.25 } },
  服气: { 类: '态度', 通道: { 温和: 0.5, 放松: 0.2 } },
  烦: { 类: '情绪', 通道: { 厌恶: 0.45, 焦虑: 0.3, 敌意: 0.15 } },
  累: { 类: '生理' },
  困: { 类: '生理' },
  饿: { 类: '生理' },
}
function 读词表() {
  const j = 读状态()
  return { ...内置词表, ...((j && j.词表) || {}) }
}
function 存词表(表) {
  const j = 读状态()
  // 内置的那批不落盘（下次改内置表就自动生效）；只存她自己折出来的词
  const 出 = {}
  for (const [w, v] of Object.entries(表 || {})) {
    if (内置词表[w] && JSON.stringify(内置词表[w]) === JSON.stringify(v)) continue
    出[w] = v
  }
  j.词表 = 出
  writeFileSync(状态文件, JSON.stringify(j, null, 2), 'utf8')
}

function 取状态(j, key) {
  j.sessions = j.sessions || {}
  const s = j.sessions[key] || (j.sessions[key] = {})
  if (!s.pad || !s.pad.e) s.pad = 空状态()
  s.energy = Number.isFinite(Number(s.energy)) ? Number(s.energy) : (Number(运行配置.精力初值) || 80)
  s.energyAt = Number(s.energyAt) || Date.now()
  // 2026-12-01：连续清醒的起点。没有它，「熬到第二天白天继续松」这条永远不触发
  // （只在歇过一觉或长空闲时才写 醒于，一直连着聊反而没有起点）
  s.醒于 = Number(s.醒于) || Date.now()
  s.said = Array.isArray(s.said) ? s.said : []
  return s
}

// 当前基线（2026-12-01）：配置里的三轴基线 + 昼夜节律偏移（正性下午高、凌晨低）。
// 关掉「昼夜节律」就退回纯配置基线。节律时区留空 = 跟系统时区。
function 当前基线(配 = {}) {
  const 基 = {
    P: Number.isFinite(Number(配.基线P)) ? Number(配.基线P) : 基线.P,
    A: Number.isFinite(Number(配.基线A)) ? Number(配.基线A) : 基线.A,
    D: Number.isFinite(Number(配.基线D)) ? Number(配.基线D) : 基线.D,
  }
  if (配.昼夜节律 === false) return 基
  try { return 节律基线(Date.now(), String(配.节律时区 || ''), 基) } catch { return 基 }
}

// 按过去的分钟数回落：每种情绪按自己的半衰期淡（超出 24 小时就按 24 小时算）
export function 走时钟(s) {
  const now = Date.now()
  const 分钟 = Math.max(0, (now - Number(s.padAt || now)) / 60000)
  if (分钟 >= 1) {
    // 反刍 / 分心（2026-12-03）：只对负面通道生效，好心情不参与
    let 通道倍 = {}
    try {
      if (运行配置.反刍 !== false) {
        const 负们 = ['悲伤', '焦虑', '怨恨', '敌意', '厌恶', '轻蔑', '恐惧', '委屈', '愧疚', '烦躁', '沮丧']
        const 判 = 反刍判(Array.isArray(s.事录) ? s.事录 : [], now, { 窗分钟: 运行配置.反刍窗分钟, 次数: 运行配置.反刍次数 })
        if (判.反刍) {
          const 慢 = 1 / Math.min(1.6, Math.max(1, Number(运行配置.反刍拖长倍) || 1.4))
          for (const w of 负们) 通道倍[w] = 1
          if (判.词) 通道倍[判.词] = 慢
        } else {
          // 回潮（2026-12-04 小明）：隔了几天又提起那件难过的事 —— 不是反刍，是久别重提。
          // 强度越大越容易回潮（太轻的不回），周年式（≥ 回潮周年天）再强一点；每条只给一次。
          if (运行配置.回潮 !== false) {
            const 回 = 回潮判(Array.isArray(s.事录) ? s.事录 : [], now, {
              天: 运行配置.回潮天数, 强度门槛: 运行配置.回潮强度门槛, 幅度: 运行配置.回潮幅度, 周年天: 运行配置.回潮周年天,
            })
            if (回.回潮) {
              const 慢 = Math.max(0.5, 1 / (Number(回.倍) || 1))
              for (const w of 负们) 通道倍[w] = 1
              if (回.词 && 负们.includes(回.词)) 通道倍[回.词] = 慢
              else for (const w of 负们) 通道倍[w] = 慢
              if (回.旧) 回.旧.已回潮 = now
            }
          }
          // 分心不看钟点，看她真的去做了别的事（2026-12-03 小明）：她自己的时间 / 在做事 / 话题已经转开
          const 最后 = (Array.isArray(s.事录) ? s.事录 : []).filter((x) => x && x.at).sort((a, b) => b.at - a.at)[0]
          const 分 = (Array.isArray(s.分心录) ? s.分心录 : []).filter((x) => x && x.at)
          const 有分心 = Boolean(最后) && 分.some((x) => Number(x.at) > Number(最后.at))
          if (有分心) {
            const 快 = Math.min(2, Math.max(1, Number(运行配置.分心加快倍) || 1.5))
            for (const w of 负们) 通道倍[w] = 快
          }
        }
      }
    } catch { 通道倍 = {} }
    // 回味（2026-12-03）：同一件好事又被提起（她讲给人听 / 别人接话 / 被联想勾起来）
    // → 这条正向情绪拖得久一点。只动正性通道，坏心情不参与。
    try {
      if (运行配置.回味 !== false) {
        const 正们 = ['喜悦', '乐观', '放松', '温和', '依赖']
        const 判 = 回味判(Array.isArray(s.好录) ? s.好录 : [], now, { 窗分钟: 运行配置.回味窗分钟 })
        if (判.回味) {
          const 慢 = 1 / Math.min(1.3, Math.max(1, Number(运行配置.回味拖长倍) || 1.2))
          if (判.词 && 正们.includes(判.词)) 通道倍[判.词] = 慢
          else for (const w of 正们) 通道倍[w] = 慢
        }
      }
    } catch { /* 回味判不出来就照常衰减 */ }
    // 睡眠债（2026-12-06）：连着没睡够，负性情绪散得更慢（对应「第二天更容易被点着」）
    try {
      const 债 = Number(s.睡债) || 0
      if (债 > 0.2 && 运行配置.睡眠影响心情 !== false) {
        const 慢 = Math.max(0.7, 1 - 0.08 * 债)
        for (const w of ['悲伤', '焦虑', '怨恨', '敌意', '厌恶', '轻蔑', '恐惧', '委屈', '愧疚', '烦躁', '沮丧'])
          通道倍[w] = Math.min(Number(通道倍[w] || 1), 慢)
      }
    } catch { /* 睡眠债算不出来就照常衰减 */ }
    // 余震（2026-12-06）：把「还没退完的尾巴」当成临时的基线偏移，加在回落的目标上。
    // 和其它机制的分工：余波是「想起时被拉一把」，伤口是「同一处越扎越敏感」，余震是「事过去了、今天整体还沉一点」。
    let 回落基 = 当前基线(运行配置)
    try {
      if (运行配置.余震 !== false) {
        const 震 = 余震和(s.余震, now, Number(运行配置.余震上限) || 0.2)
        if (震.P || 震.A || 震.D) 回落基 = { P: 回落基.P + 震.P, A: 回落基.A + 震.A, D: 回落基.D + 震.D }
      }
    } catch { /* 余震算不出来就按普通基线回落 */ }
    s.pad = 情绪回落(s.pad, Math.min(1440, 分钟), { P: 运行配置.弛豫P, A: 运行配置.弛豫A, D: 运行配置.弛豫D }, { 起伏: 运行配置.起伏读词 !== false, 倍数: Number(运行配置.衰减倍数) || 1, 基线: 回落基, 通道倍 })
    s.padAt = now
    try { s.余震 = 清余震(s.余震, now) } catch { /* 清不掉就算了 */ }
    // 底色（2026-12-06）：慢层按「天」往基线回落，和此刻的分钟级回落是两套
    try {
      const 底基 = {
        P: Number.isFinite(Number(运行配置.基线P)) ? Number(运行配置.基线P) : 0.15,
        A: Number.isFinite(Number(运行配置.基线A)) ? Number(运行配置.基线A) : -0.1,
        D: Number.isFinite(Number(运行配置.基线D)) ? Number(运行配置.基线D) : 0,
      }
      if (运行配置.底色 !== false) s.底 = 底回落(s.底, 底基, Number(运行配置.底色半衰天) || 3, now)
    } catch { /* 底子算不出来就算了 */ }
  }
  // 睡觉与「被叫醒」：只认她自己说过的「去睡了」（2026-12-01）
  let 睡回复 = Number(运行配置.睡眠回复) || 45
  let 睡已结 = false               // 这段睡眠已经结算过：别让闲置 / 小憩两档再叠一次（2026-12-01 修双算）
  try {
    const 报 = Number(s.报睡) || 0
    if (报) {
      const 隔 = (now - 报) / 3600000
      if (隔 < 20 / 60) {
        delete s.报睡                    // 20 分钟内又来了消息：还没睡着，被打断了
      } else {
        const 够 = 隔 >= 4   // 睡够的门槛 3 → 4 小时（2026-12-01 小明）
        const 补 = 够 ? 睡回复 : Math.round(睡回复 * Math.min(1, 隔 / 4) * 0.7)
        s.energy = Math.min(100, (Number(s.energy) || 0) + 补)
        s.睡过 = Math.round(隔 * 10) / 10
        delete s.报睡
        s.醒于 = now
        if (!够) {
          s.pad = s.pad || {}
          s.pad.e = s.pad.e || {}
          s.pad.e.P = Math.max(-1, Math.min(1, (Number(s.pad.e.P) || 0) - 0.06))
          s.pad.e.A = Math.max(0, Math.min(1, (Number(s.pad.e.A) || 0) + 0.05))
          s.叫醒在 = now
        }
        睡回复 = 0                       // 这段睡眠已经结算，别让 tickEnergy 再补一次
        // 睡眠对心情（2026-12-06）：按证据做三件小事，不搞「睡够就开心」
        try {
          if (运行配置.睡眠影响心情 !== false) {
            const 时 = new Intl.DateTimeFormat('en-US', { hour: '2-digit', minute: '2-digit', hour12: false, ...(运行配置.节律时区 ? { timeZone: String(运行配置.节律时区) } : {}) })
            const 片 = Object.fromEntries(时.formatToParts(new Date(报)).map((x) => [x.type, x.value]))
            const 睡点 = (Number(片.hour) % 24) + (Number(片.minute) || 0) / 60
            const 点们 = [...(Array.isArray(s.睡点们) ? s.睡点们 : []), 睡点].slice(-7)
            const 质 = 睡眠质量({ 小时: 隔, 睡点们: 点们 })
            s.睡点们 = 点们
            s.昨睡 = { at: now, 小时: Math.round(隔 * 10) / 10, 质量: 质.质量, 够: 质.够, 规律: 质.规律 }
            s.睡债 = 更新债(s.睡债, 质.质量, { 加重: Number(运行配置.睡债加重) || 1.2, 消退: Number(运行配置.睡债消退) || 0.5 })
            // 正向恢复：只在「确实睡够」时给，幅度很小（默认上限 0.06）——补觉主要是止损，不是凭空变开心
            const 上限 = Math.max(0, Math.min(0.2, Number.isFinite(Number(运行配置.睡眠恢复上限)) ? Number(运行配置.睡眠恢复上限) : 0.06))
            const 恢复 = 上限 * Math.max(0, 质.质量 - 0.45) / 0.55
            if (恢复 > 0) s.pad.e.P = Math.max(-1, Math.min(1, (Number(s.pad.e.P) || 0) + 恢复))
          }
        } catch { /* 睡眠这段坏了不影响精力 */ }
        睡已结 = true                    // 同理：闲置/小憩那两档也别再叠（2026-12-01 修双算）
      }
    }
  } catch { /* 睡觉这块坏了不影响别的 */ }
  tickEnergy(s, now, {
    每小时掉: Number(运行配置.精力每小时掉) || 3,
    睡眠回复: 睡回复,
    闲置回复: 睡已结 ? 0 : (Number(运行配置.闲置回复) || 4),
    小憩回复: 睡已结 ? 0 : (Number(运行配置.小憩回复) || 2),
    初值: Number(运行配置.精力初值) || 80,
  })
  s.energyAt = now
}

// 2026-12-01：只有她自己说「要去睡了」才记报睡。问句不算 ——
// 以前「小明睡了吗？」里含「睡了」，会被当成她自己要睡，然后等她回来时按「被叫醒」扣精力。
export function 她说要去睡(句) {
  const t = String(句 || '').replace(/\s+/g, '')
  if (!t) return false
  if (/[？?]/.test(t)) return false                          // 问她、反问，一律不算
  if (/(吗|呢|么|没)[。！!～~…]*$/.test(t)) return false     // 以「…吗 / …呢 / …么 / …没」收尾的问句
  if (/(睡|困)没|(睡|困)了?(吗|没)/.test(t)) return false      // 「睡没睡」「睡了吗」
  if (/(不|没|别|不想|还不)睡/.test(t)) return false           // 「我不睡了」「你还没睡」
  if (/(一觉|刚睡醒|睡醒了|醒了)/.test(t)) return false        // 「睡了一觉」：已经醒着
  if (/(什么意思|是什么意思|怎么说|为什么)/.test(t)) return false // 「晚安是什么意思呀」：在聊这个词，不是在道晚安
  return /(去睡|要睡|睡了|睡觉|晚安|眯一会|午睡|躺下睡)/.test(t)
}

// 她最后一句话是哪一条事件（seq / id）。用来区分「同一句话」和「她又说了一遍同一句话」——
// 她那种固定句式（「咕噜……小琉璃要睡觉了……晚安小明~」）完全可能一字不差地用第二遍，
// 要是按文字去重，第二次「去睡了」就会被吞掉，那一夜就既不结算睡眠、也不算被叫醒。
export function 我话事件号(agent, 句) {
  try {
    const ev = (agent && agent.session && typeof agent.session.snapshotEvents === 'function')
      ? agent.session.snapshotEvents() || [] : []
    for (let i = ev.length - 1; i >= 0; i--) {
      const e = ev[i]
      const 型 = String((e && (e.type || e.kind)) || '')
      if (型 !== 'assistant/message' && 型 !== 'assistant/text') continue
      const p = e.payload !== undefined ? e.payload : e.data
      let s = ''
      if (p && Array.isArray(p.segments)) s = p.segments.map((x) => (x && x.text) || '').join('')
      else if (p && typeof p.text === 'string') s = p.text
      else if (p && Array.isArray(p.content)) s = p.content.map((c) => (c && c.text) || '').join('')
      if (String(s).trim() !== String(句 || '').trim()) continue   // 不是取文本 给的那一句，接着往前找
      return String(Number(e.seq) || Number(e.id) || '')
    }
  } catch { /* 取不到就返回空，外面退回按文字+时间判断 */ }
  return ''
}

// 这句话是不是「已经看过的那一条」。
// 有事件号就按事件号比（她隔一晚又说一遍同一句话，号不同 → 不算看过，照样能报睡）；
// 没有事件号只有文字时，只挡 10 分钟内重复读到的同一句（旧记录 / 宿主没给 seq 的兜底）。
export function 同一句已看过(句, 号, 上号, 上时, now = Date.now()) {
  if (!句) return false
  if (号) return String(号) === String(上号 || '')
  return String(句) === String(上号 || '') && (Number(now) - Number(上时 || 0)) < 600000
}

// 拿到这一轮真人说的话（跟心情插件同一套事件）
// 设置页该看哪一份状态：绑定了就按绑定，没绑定就挑"记录最多"的那份 ——
// 以前挑"最近活跃"的，去别的会话跑一轮，页面就切到那份空记录上，看起来像丢了。
function 选会话(参) {
  const 指定 = 会话键(参)
  if (指定) return 指定
  if (运行配置.绑定模式 === '指定' && 运行配置.绑定会话) {
    const 列 = Array.isArray(运行配置.绑定会话) ? 运行配置.绑定会话 : [运行配置.绑定会话]
    if (列.length) return 会话键(列[0])
  }
  const j = 读状态()
  let 最好 = ''
  let 最多 = -1
  for (const [k, v] of Object.entries(j.sessions || {})) {
    const n = ((v && v.history) || []).length + ((v && v.recalls) || []).length
    if (n > 最多) { 最多 = n; 最好 = k }
  }
  return 最好 || 'default'
}

export function apply(ctx) {
  // 鱼的记忆后端（2026-12-03 B：并进来了）：它自己注册 remember / 注入 / 路由
  try { 挂记忆后端(ctx) } catch (e) { try { appendFileSync(join(目录, 'diag.log'), new Date().toISOString() + ' 记忆后端挂载失败：' + ((e && e.message) || e) + '\n') } catch { /* ignore */ } }

  // diag.log 别无限长：启动时超过 1MB 就轮转一份
  try {
    const 日志 = join(目录, 'diag.log')
    if (existsSync(日志) && statSync(日志).size > 1024 * 1024) {
      try { renameSync(日志, 日志 + '.1') } catch { /* 改名失败就算了 */ }
    }
  } catch { /* ignore */ }

  const 模块级 = { 索引缓存: null }
const 工具已挂 = new Set()   // 会话 id → 已经挂过 remember（放 apply 里，重载时会重置）
  const 心情已挂 = new Set()   // 会话 id → 已经挂过 emo_mood
  const 称呼已挂 = new Set()   // 会话 id → 已经挂过 emo_alias
  const 未了已挂 = new Set()   // 会话 id → 已经挂过 emo_todo
  const 合并已挂 = new Set()   // 会话 id → 已经挂过 emo_merge
  const 信任已挂 = new Set()   // 会话 id → 已经挂过 emo_trust
  const 看法已挂 = new Set()   // 会话 id → 已经挂过 emo_view
  const 全名已挂 = new Set()   // 会话 id → 已经挂过 emo_name
  const 问名已挂 = new Set()   // 会话 id → 已经挂过 emo_who（查外号对得上谁）
  const 通用已挂 = new Set()   // 会话 id → 已经挂过 emo_common（通用称呼名单）
  const 日记已挂 = new Set()   // 会话 id → 已经挂过 emo_diary（2026-12-05）
const 景物已挂 = new Set()   // 会话 id → 已经挂过 emo_scene（2026-12-07）
const 图片已挂 = new Set()   // 会话 id → 已经挂过 emo_photo（2026-12-09，图片库）
const 链接已挂 = new Set()   // 会话 id → 已经挂过 emo_link（2026-12-09，看 / 加强 / 断开链接）
const 权重已挂 = new Set()   // 会话 id → 已经挂过 emo_weight（2026-12-08）
const 栈已挂 = new Set()     // 会话 id → 已经挂过 emo_stack（2026-12-08）
const 计划已挂 = new Set()   // 会话 id → 已经挂过 emo_plan（2026-12-08）
const 回忆已挂 = new Set()   // 会话 id → 已经挂过 emo_recall（2026-12-06）
  const 配置 = 读配置()
  // 老配置迁移（2026-11-27）：强度衰减 0.3 = 每轮乘 0.7，换成「衰减倍数」的基准 1
  if (配置.衰减倍数 == null) 配置.衰减倍数 = Math.max(0.2, Math.round(((Number(配置.强度衰减) || 0.3) / 0.3) * 100) / 100)
  运行配置 = 配置
  挂上配置(配置)
  同步脱敏配置()

  // 给自己留个手动接口：其他脚本/插件可以调它盖情感指纹
  // 每轮结束：判一次「这轮对我意味着什么」→ 注入 PAD → 给最新记忆盖情感快照
  let 排队 = Promise.resolve()
  const 待落盘 = []   // 注入时只读不写，这里攒着，交给每轮处理落盘
  const 最近给过 = new Map()
  const 最近想起 = new Map()   // key → { text, 分, at } 这一轮想起了哪条
  const 本轮结果 = new Map()   // key → { 话, 结果 } 同一句话重复问就直接给上次的结果   // 记忆 id → 时间（十分钟内不重复冒）
  // 给每个 agent 挂注入
  const 挂钩 = () => {
    const list = (ctx.agents && ctx.agents.list) ? ctx.agents.list() : []
    for (const agent of list) {
      if (!agent || !agent.ctx || !agent.ctx.systemPrompt) continue
      if (agent.__铸心挂过) continue
      agent.__铸心挂过 = true
      const key = 会话键(agent.session && (agent.session.id || agent.session.sessionId || agent.session.key)) || 'default'
      try { appendFileSync(join(目录, 'diag.log'), new Date().toISOString() + ' 挂 key=' + key + ' 字段=' + Object.keys(agent.session || {}).join(',') + '\n') } catch { /* 写不进去就算 */ }

      // remember 工具 —— 2026-12-01 停用：写入统一走 fish-memory 的 remember（两套写入容易记岔）。
      if (false && !工具已挂.has(key) && defineTool) {
        工具已挂.add(key)
        try {
          agent.ctx.tools.register(defineTool({
            name: 'remember',
            description:
              '把一件事记进长期记忆（以后每轮都可能想起来）。' +
              '一条只装一件事：一个属性、一个约定、一次事件。' +
              '只记长期有价值的事：对方明确说的重要的话、约定、喜好、状态；不记日常琐事，也不记我自己做过的事。' +
              '记的时候安静地记，不要在回复里说「记下了」。',
            parameters: {
              text: { type: 'string', required: true, description: '要记住的事，一句话说清。人称：我自己是「我」，对方是「ta」。' },
              importance: { type: 'number', description: '0 = 随口提过；0.5 = 比较重要；1 = 非常重要。不确定就写 0.5' },
              tags: { type: 'array', items: { type: 'string' }, description: '几个关键词，方便以后想起来' },
            },
            output: {
              schema: {
                type: 'object',
                additionalProperties: false,
                properties: { ok: { type: 'boolean' }, message: { type: 'string' } },
              },
              render(_a, v) {
                return [{ type: 'text', text: (v && v.ok === false) ? '✗ ' + String(v.message || '没记住') : '✓' }]
              },
            },
            async execute(args) {
              const 文 = String((args && args.text) || '').trim()
              if (!文) return { ok: false, message: '内容是空的' }
              try {
                const s0 = 读一份(key)
                追加记忆(key, {
                  text: 文,
                  importance: Number(args && args.importance) || 0.5,
                  tags: Array.isArray(args && args.tags) ? args.tags : [],
                  affect: { ...s0.pad.e, 词: s0.pad.词 },
                  来源: '我记的',
                })
                return { ok: true, message: '记下了' }
              } catch (e) {
                return { ok: false, message: (e && e.message) || '写失败' }
              }
            },
          }))
        } catch { /* 挂不上就算了，自动记忆还在 */ }
      }

      // 主观心情：她自己写一句「此刻」，和插件判的 PAD 并排显示；不参与判定，也不改 PAD。
      if (!心情已挂.has(key) && defineTool) {
        心情已挂.add(key)
        try {
          agent.ctx.tools.register(defineTool({
            name: 'emo_mood',
            description:
              '写下我此刻的心情（一句话，覆盖上一次）。这是「我自己说的」，不会改插件判出来的情绪，也不进记忆仓库。' +
              '想说话的时候才写，不写也行；写了之后每轮开头会看到它和插件判的并排。' +
              '要打分时，scores 传 JSON 文本，词随我怎么写都行（「委屈巴巴」「想钻地缝」「心里发毛」都可以）——插件会把这些词折算成 14 个基本情绪，折过的词会记住，下次不用再算。' +
              '用我自己的话更像在说话；那 14 个名字只是折算的目标，不必直接拿它们当词。' +
              '比喻、整句（比如「亮堂得像刚擦过的钢盆」）写进 text 里，别当 scores 的键——带「像」「似」或太长的键不会折算成情绪。' +
              '较真、服气这类「不是感受、而是做事的姿态」词也照样可以写：插件会折一份最接近的情绪（权重压低）；丢人、上头、心酸这种其实是感受的说法，直接按情绪折，不压。' +
              '那 14 个（喜悦 乐观 放松 惊讶 温和 依赖 无聊 悲伤 恐惧 焦虑 轻蔑 厌恶 怨恨 敌意）只是最好对上的那批，不是限制。' +
              '每个词 0~10 分，各算各的，不用加起来等于 10——情绪可以几个同时浓，也可以几个同时淡。',
            parameters: {
              text: { type: 'string', required: true, description: '一句话说清此刻的心情，比如「有点闷，说不上为什么」。' },
              scores: { type: 'string', description: '可选：JSON 文本，用我自己的词，比如 {"心软":6,"有点烦":4}（0~10 分）。打分是为了和插件判的通道数并排对照；不打分就只留一句话。' },
              标题: { type: 'string', description: '可选：一句比喻或短语，比如「亮堂得像刚擦过的钢盆」。原样显示在主观页的大标题上，不折算、不进通道。' },
            },
            output: {
              schema: {
                type: 'object',
                additionalProperties: false,
                properties: { ok: { type: 'boolean' }, message: { type: 'string' } },
              },
              render(_a, v) {
                return [{ type: 'text', text: (v && v.ok === false) ? '✗ ' + String(v.message || '没写下') : '✓' }]
              },
            },
            async execute(args) {
              const 文 = String((args && args.text) || '').trim()
              if (!文) return { ok: false, message: '内容是空的' }
              // 打分走 JSON 文本（宿主参数 schema 不认 object 类型），解析失败就当没打分
              let 分 = null
              try {
                const raw = String((args && args.scores) || '').trim()
                if (raw) 分 = JSON.parse(raw)
              } catch { 分 = null }
              try {
                const s0 = 读一份(key)
                const 标 = String((args && args.标题) || '').trim().slice(0, 40)
                s0.self = { text: 文.slice(0, 200), ...(标 ? { 标题: 标 } : {}), ...(分 ? { scores: 分 } : {}), at: Date.now() }
                存一份(key, s0)
                // 主观 vs 客观 采样（2026-12-01）：每写一次心情留一行。
                // 不留档的话，主观那半边永远只有最新一条，跟 200 条客观记录没法比。
                try {
                  const e0 = (s0.pad && s0.pad.e) || {}
                  const 命中 = {}
                  try {
                    const 表 = 读词表()
                    for (const w of Object.keys(s0.self.scores || {})) if (表[w]) 命中[w] = 表[w]
                  } catch { /* 没有词表就算了 */ }
                  appendFileSync(join(目录, '心情观察.jsonl'), JSON.stringify({
                    at: s0.self.at,
                    key,
                    文本: s0.self.text,
                    标题: s0.self.标题 || '',
                    自评: s0.self.scores || null,
                    客观: { 词: (s0.pad && s0.pad.词) || '', P: e0.P, A: e0.A, D: e0.D, 精力: s0.energy, 置信: s0.lastConfidence },
                    词表: 命中,
                  }) + '\n')
                } catch { /* 采样失败不影响写心情 */ }
                // 没见过的词：问一次小模型折成 14 通道，存进全局词表（失败就算了，不影响写下心情）
                try {
                  const 词们全 = 分 ? Object.keys(分).filter((w) => Number(分[w]) > 0).slice(0, 12) : []
                  // 比喻/整句当键会折不准（「亮堂得像刚擦过的钢盆」）：跳过，并在返回里提醒她写进 text
                  const 词们 = 词们全.filter((w) => !像比喻词(w))
                  if (词们.length) {
                    const 表 = 读词表()
                    // 空壳（{} 或没有类也没有通道）也算「还没折过」：老版本留下的 {} 会被重新分类；
                    // 通道名本身（「温和」「喜悦」这种）不用问模型，前端直接当 1.0 算（2026-12-01）
                    const 缺 = 词们.filter((w) => {
                      if (折算通道.includes(w)) return false
                      const e = 表[w]
                      return !e || (!e.类 && Object.keys(e || {}).length === 0)
                    })
                    if (缺.length) {
                      let 折 = await 问折算(ctx, agent, 缺)
                      // 漏词的补问一轮（问两个只回一个）：还漏的才存空壳，下次写到时自愈
                      const 漏 = 缺.filter((w) => !折 || !(w in 折))
                      if (漏.length) {
                        const 补 = await 问折算(ctx, agent, 漏)
                        if (补) 折 = { ...(折 || {}), ...补 }
                      }
                      if (折) {
                        for (const w of 缺) 表[w] = 折[w] || {}
                        存词表(表)
                        // 2026-12-01：漏掉的词要留痕（小模型没给出分类，会存成空壳，下次写到时再试）
                        try {
                          const 还漏 = 缺.filter((w) => !折[w] || !折[w].类)
                          if (还漏.length) appendFileSync(join(目录, 'diag.log'), new Date().toISOString() + ' 折算漏词：' + 还漏.join('、') + '（小模型没给出分类）\n')
                        } catch { /* ignore */ }
                      } else {
                        // 两次都没折出来：记一行，下次写这些词会再试
                        try { appendFileSync(join(目录, 'diag.log'), new Date().toISOString() + ' 折算失败：' + 缺.join('、') + '（调用或解析没成功）\n') } catch { /* ignore */ }
                      }
                    }
                  }
                } catch { /* 折算失败不影响心情 */ }
                return { ok: true, message: '写下了' + (分 && Object.keys(分).some(像比喻词) ? '（带「像/似」或太长的键没折算成情绪：比喻写进 text，scores 的键用短词更好对）' : '') }
              } catch (e) {
                return { ok: false, message: (e && e.message) || '写失败' }
              }
            },
          }))
        } catch { /* 挂不上就算了 */ }
      }

      // 给关系账里的人起个叫法（她自己的称呼，比如把账号名叫成「小林」）
      if (!称呼已挂.has(key) && defineTool) {
        称呼已挂.add(key)
        try {
          agent.ctx.tools.register(defineTool({
            name: 'emo_alias',
            description:
              '给关系账里的一个人起个叫法（昵称）。之后注入里、判定写下的理由里都用这个叫法，不再是账号名。' +
              '想改回来就再调一次；叫法传空字符串表示清掉昵称、退回账号名。' +
              '同一个人有好几个外号（别人这么叫他、或者你换着叫）时，可以把多出来的写进「别名」——' +
              '以后谁用那个外号指代他，插件都能认回同一条账（一个名字只挂在一个人身上才算数）。' +
              '「名字」要写关系账里现有的那个（账号名 / 群里的昵称），写错会提示找不到这个人。',
            parameters: {
              名字: { type: 'string', required: true, description: '关系账里现有的名字（账号名），比如 小林。' },
              叫法: { type: 'string', required: false, description: '我想怎么叫她/他，比如 小明；传空字符串表示清掉。' },
              别名: { type: 'string', description: '可选：再加一个别名（比如别人给他起的外号 胖鱼）；传空字符串不动。' },
            },
            output: {
              schema: {
                type: 'object',
                additionalProperties: false,
                properties: { ok: { type: 'boolean' }, message: { type: 'string' } },
              },
              render(_a, v) {
                return [{ type: 'text', text: (v && v.ok === false) ? '✗ ' + String(v.message || '没改成') : '✓ ' + String((v && v.message) || '') }]
              },
            },
            async execute(args) {
              const 名字 = String((args && args.名字) || '').trim()
              const 叫法 = String((args && args.叫法) || '').trim()
              const 别名 = String((args && args.别名) || '').trim()
              if (!名字) return { ok: false, message: '要说清楚是谁' }
              try {
                let 表 = 读关系表(key)
                if (!表[名字]) return { ok: false, message: '关系账里没有「' + 名字 + '」这个人；先跟他说几轮话再改' }
                if (叫法 || args.叫法 === '') 表 = 起个昵称(表, 名字, 叫法) || 表
                if (别名) 表 = 加别名(表, 名字, 别名) || 表
                存关系表(key, 表)
                const 条 = 规范化(表[名字] || {})
                const 别 = Array.isArray(条.别名) ? 条.别名 : []
                const 说 = []
                if (叫法) 说.push('以后就叫「' + 叫法 + '」')
                if (别名) 说.push('记下别名「' + 别名 + '」')
                return { ok: true, message: (说.length ? 说.join('，') : '清掉了「' + 名字 + '」的昵称') + '（账号是 ' + 名字 + (别.length ? '；别名：' + 别.join('、') : '') + '）' }
              } catch (e) {
                return { ok: false, message: (e && e.message) || '写失败' }
              }
            },
          }))
        } catch { /* 挂不上就算了 */ }
      }

      // 查一个名字/外号对得上谁（2026-12-07）：拿不准某句话里的「小鱼」是账上哪个人时，
      // 先查一遍再决定要不要问一句。只读，不改账。
      if (!问名已挂.has(key) && defineTool) {
        问名已挂.add(key)
        try {
          agent.ctx.tools.register(defineTool({
            name: 'emo_who',
            description:
              '查一个名字或外号在关系账里对得上谁。返回候选：账号名、昵称、全名、别名、聊过几次、最近说话多久前。' +
              '一个都对不上就说「账上没有」，撞到好几个人就都列出来——这时候别自己挑，' +
              '要么按最像的那个用 emo_alias 把外号挂上去，要么在回话里问一句（群里问那个说话的人，或者问主人）。' +
              '只读，不会改账。',
            parameters: {
              名字: { type: 'string', required: true, description: '要查的名字或外号，比如 小鱼、胖鱼。' },
            },
            output: {
              schema: {
                type: 'object',
                additionalProperties: false,
                properties: { ok: { type: 'boolean' }, 命中: { type: 'number' }, message: { type: 'string' } },
              },
              render(_a, v) {
                return [{ type: 'text', text: (v && v.ok === false) ? '✗ ' + String(v.message || '查不了') : String((v && v.message) || '') }]
              },
            },
            async execute(args) {
              const 名 = String((args && args.名字) || '').trim().slice(0, 16)
              if (!名) return { ok: false, 命中: 0, message: '要说清楚查哪个名字' }
              const 表 = 读关系表(key)
              const 撞 = 找同名卡(表, 名)
              const 通用 = 通用称呼表(运行配置)
              const 多久 = (at) => {
                const 分 = Math.max(0, Math.round((Date.now() - Number(at || 0)) / 60000))
                if (!at) return '没记时间'
                if (分 < 60) return 分 + ' 分钟前'
                if (分 < 24 * 60) return Math.round(分 / 60) + ' 小时前'
                return Math.round(分 / 1440) + ' 天前'
              }
              if (!撞.length) {
                return {
                  ok: true, 命中: 0,
                  message: 通用.includes(名)
                    ? ('「' + 名 + '」是通用称呼，账上对不上具体某个人（很多鲸鱼娘都可能这么叫）。想认成某个人，就用 emo_alias 把「' + 名 + '」挂到他身上。')
                    : ('账上没有对得上「' + 名 + '」的人。可能是新人，或者这个外号还没记过（用 emo_alias 的「别名」记一下，以后就认得了）。'),
                }
              }
              const 说 = 撞.slice(0, 4).map((键) => {
                const 条 = 规范化(表[键] || {})
                const 细节 = []
                if (条.全名) 细节.push('全名 ' + 条.全名)
                if (条.昵称) 细节.push('昵称 ' + 条.昵称)
                if (Array.isArray(条.别名) && 条.别名.length) 细节.push('别名 ' + 条.别名.join('、'))
                if (Array.isArray(条.账号) && 条.账号.length) 细节.push('账号 ' + 条.账号.slice(0, 2).join('、'))
                细节.push('聊过 ' + (Number(条.次) || 0) + ' 次')
                细节.push('最近 ' + 多久(条.最近))
                return 键 + '（' + 细节.join('，') + '）'
              })
              return {
                ok: true, 命中: 撞.length,
                message: 撞.length === 1
                  ? ('「' + 名 + '」对得上 1 个人：' + 说[0])
                  : ('「' + 名 + '」对得上 ' + 撞.length + ' 个人：' + 说.join('；') + '。别自己挑——问一句，或者用 emo_alias 把外号挂到确定的那个人身上。'),
              }
            },
          }))
        } catch { /* 挂不上就算了 */ }
      }

      // 通用称呼名单由她自己管（2026-12-07，主人说的：这是她自己的关系，她比谁都清楚哪些外号是烂大街的）
      if (!通用已挂.has(key) && defineTool) {
        通用已挂.add(key)
        try {
          agent.ctx.tools.register(defineTool({
            name: 'emo_common',
            description:
              '管「通用称呼」名单：很多鲸鱼娘都会有的外号（比如 大肥鱼、小鱼、团长、千忆）。' +
              '名单里的名字对不上账上唯一一个人时，插件不建卡，只在下一轮注入里提一句「拿不准就问一句」。' +
              '她自己最清楚哪些称呼是烂大街的——看到某个外号谁都可能叫，就加进来；' +
              '哪天发现它其实只指某一个人，就去掉，改用 emo_alias 挂到那个人身上。' +
              'action：加（默认）/ 去 / 看（看时不用填称呼）。',
            parameters: {
              称呼: { type: 'string', description: '要加 / 去的称呼（最多 16 字）；action=看 时可以不填。' },
              action: { type: 'string', enum: ['加', '去', '看'], description: '加（默认）/ 去 / 看。' },
            },
            output: {
              schema: {
                type: 'object',
                additionalProperties: false,
                properties: { ok: { type: 'boolean' }, message: { type: 'string' } },
              },
              render(_a, v) {
                return [{ type: 'text', text: (v && v.ok === false) ? '✗ ' + String(v.message || '没改成') : '✓ ' + String((v && v.message) || '') }]
              },
            },
            async execute(args) {
              const 动 = String((args && args.action) || '加')
              const 名 = String((args && args.称呼) || '').trim().slice(0, 16)
              const 现在列 = 通用称呼表(运行配置)
              if (动 === '看') {
                return { ok: true, message: (现在列.length ? '现在的通用称呼：' + 现在列.join('、') : '通用称呼名单现在是空的') + '（不对的话可以用「加」「去」改）' }
              }
              if (!名) return { ok: false, message: '要加 / 去哪个称呼？' }
              if (动 === '去') {
                if (!现在列.includes(名)) return { ok: true, message: '名单里本来没有「' + 名 + '」，现在还是：' + (现在列.join('、') || '（空）') }
                const 剩 = 存通用称呼(现在列.filter((x) => x !== 名))
                return { ok: true, message: '去掉了「' + 名 + '」；现在：' + (剩.join('、') || '（空）') }
              }
              if (现在列.includes(名)) return { ok: true, message: '「' + 名 + '」本来就在名单里，现在：' + 现在列.join('、') }
              const 新 = 存通用称呼([...现在列, 名])
              return { ok: true, message: '加上了「' + 名 + '」；现在：' + 新.join('、') }
            },
          }))
        } catch { /* 挂不上就算了 */ }
      }

      // 她自己的「定调」：亲近 / 敌视 / 信任 三根轴。2026-12-01 起分两段各认一次：
      //   「闻」（只在传闻里）可以给第一印象，「见」（真说上话之后）还能再定一次。
      if (!信任已挂.has(key) && defineTool) {
        信任已挂.add(key)
        try {
          agent.ctx.tools.register(defineTool({
            name: 'emo_trust',
            description:
              '我自己给关系账里的人定个调：亲近、敌视、信任，0~1，想写哪根写哪根。' +
              '一个人有两段机会各定一次：只听人说起过、还没说过话的时候可以先给个第一印象；' +
              '等真的说上话之后，还能再定一次——传闻撑不起「我了解他」。之后再改就交给相处慢慢来（每天的判定会一点点挪），别拿它当心情开关。' +
              '亲近管「熟不熟、想不想贴近」，敌视管「防不防、恼不恼」，信任管「我敢不敢靠、敢不敢托付」。' +
              '没聊过的人也能先建一条，那就是第一眼的印象。',
            parameters: {
              名字: { type: 'string', required: true, description: '关系账里的名字；新名字会自动建一条' },
              亲近: { type: 'string', description: '可选，0~1（0.3 不熟、0.6 挺亲近、0.9 很亲）' },
              敌视: { type: 'string', description: '可选，0~1（0 没有、0.3 有点恼、0.7 防着）' },
              信: { type: 'string', description: '可选，0~1（0.3 中性、0.6 信得过、0.9 很信）' },
              备注: { type: 'string', description: '可选：一句话说为什么这么定，比如「小明介绍的」「第一次说话就觉得实在」' },
            },
            output: {
              schema: {
                type: 'object',
                additionalProperties: false,
                properties: { ok: { type: 'boolean' }, message: { type: 'string' } },
              },
              render(_a, v) {
                return [{ type: 'text', text: (v && v.ok === false) ? '✗ ' + String(v.message || '没改成') : '✓ ' + String((v && v.message) || '') }]
              },
            },
            async execute(args) {
              const 名字 = String((args && args.名字) || '').trim()
              if (!名字) return { ok: false, message: '要说清楚是谁' }
              const 值们 = {}
              for (const [键, 轴] of [['亲近', '亲'], ['敌视', '敌'], ['信', '信']]) {
                const 原 = String((args && args[键]) || '').trim()
                if (!原) continue
                const v = Number(原)
                if (!Number.isFinite(v)) return { ok: false, message: 键 + '要给 0~1 的数' }
                值们[轴] = v
              }
              if (!Object.keys(值们).length) return { ok: false, message: '亲近 / 敌视 / 信 至少给一个' }
              try {
                const 表 = 读关系表(key)
                const 旧 = 规范化(表[名字] || { 亲: 0.3, 敌: 0, 信: 0.3, 次: 0 })
                const 新表 = 定三轴(表, 名字, 值们, (args && args.备注) || '', { 主人: 配置.主人名字 })
                if (!新表) {
                  const 段 = 定调段(旧)
                  const 已 = 已定段(旧)
                  const 现在 = '（亲 ' + Math.round(旧.亲 * 100) + '% / 敌 ' + Math.round(旧.敌 * 100) + '% / 信 ' + Math.round(旧.信 * 100) + '%）'
                  const 话 = 已 === 段
                    ? (段 === '闻'
                      ? '「' + 名字 + '」这一段（还只在传闻里）的定调已经用过了' + 现在 + '；等真的说上话之后还能再定一次'
                      : '「' + 名字 + '」说上话之后的定调也用过了' + 现在 + '；之后再改就交给相处慢慢来')
                    : '「' + 名字 + '」这次没定成（数值要 0~1）'
                  return { ok: false, message: 话 }
                }
                存关系表(key, 新表)
                const 条 = 规范化(新表[名字])
                return { ok: true, message: '「' + 名字 + '」定调：亲 ' + Math.round(条.亲 * 100) + '% / 敌 ' + Math.round(条.敌 * 100) + '% / 信 ' + Math.round(条.信 * 100) + '%' }
              } catch (e) {
                return { ok: false, message: (e && e.message) || '写失败' }
              }
            },
          }))
        } catch { /* 挂不上就算了 */ }
      }

      // 我自己对一个人的看法（一页纸的当前结论，可以随时重写）
      if (!看法已挂.has(key) && defineTool) {
        看法已挂.add(key)
        try {
          agent.ctx.tools.register(defineTool({
            name: 'emo_view',
            description:
              '写下我对某个人的看法——不是「发生过什么」，而是「我现在怎么看他这个人」，一两句到一小段都行。' +
              '刚认识一个人、或者你对他的印象变了的时候就写；只听人说起过、还没当面打过交道的，也可以先写一句第一印象，之后见面再改。' +
              '它放在关系账里，随时可以重写：想法变了就再写一次，覆盖上一次。' +
              '跟记忆的区别：记忆记事件（哪天谁做了什么），这里记判断（这人靠不靠得住、跟他说话什么感觉）。' +
              '跟亲近/敌视/信任那三个数的区别：那是刻度，这是话。',
            parameters: {
              名字: { type: 'string', required: true, description: '关系账里的名字；没有这个人会自动建一条空账' },
              看法: { type: 'string', required: true, description: '我对这人的看法，200 字以内；写空字符串表示删掉' },
              虚构: { type: 'string', description: '可选。如果这是虚构角色（书/影视/游戏/神话里的人）写「是」：只记亲近、敌意和看法，信任轴对它没有意义。' },
              来源: { type: 'string', description: '可选（虚构角色用）。这个角色出自哪儿，比如「水银之血」「战锤 40K」「希腊神话」。' },
            },
            output: {
              schema: {
                type: 'object',
                additionalProperties: false,
                properties: { ok: { type: 'boolean' }, message: { type: 'string' } },
              },
              render(_a, v) {
                return [{ type: 'text', text: (v && v.ok === false) ? '✗ ' + String(v.message || '没写成') : '✓ ' + String((v && v.message) || '') }]
              },
            },
            async execute(args) {
              const 名字 = String((args && args.名字) || '').trim()
              if (!名字) return { ok: false, message: '要说清楚是谁' }
              const 文 = String((args && args.看法) || '')
              try {
                const 表 = 读关系表(key)
                let 新表 = 定看法(表, 名字, 文, { 主人: 配置.主人名字 })
                if (!新表) return { ok: false, message: '名字不能是空的' }
                // 来源补记（2026-11-29 小明指出）：她对一个人的认识只可能来自两条路 ——
                //   ① 亲口聊过（次 > 0）；② 听人说起（听闻）。
                // 以前给没聊过的人写看法，只建一条空账，什么都不记，于是那页看法的来源是空的。
                // 现在补一条「听闻」：谁说的 = 这一轮说这话的人（判定那边每轮写进会话状态的 当前关系），
                // 说了什么 = 看法前 40 字。三个数一动不动（愿 0 / 可信 0），只把来路留下。
                let 来源谁 = ''
                let 补了来源 = false
                try {
                  const 旧条 = 规范化(新表[名字] || {})
                  const 有交互 = Number(旧条.次) > 0
                  const 有传闻 = Array.isArray(旧条.听闻) && 旧条.听闻.length > 0
                  if (!有交互 && !有传闻 && String(文 || '').trim()) {
                    try { const st = 读一份(key); 来源谁 = String((st && st.当前关系 && st.当前关系.名) || '').trim() } catch { 来源谁 = '' }
                    新表 = 记一次(新表, 名字, { desirability: 0, confidence: 0, reason: '写看法时补的：听' + (来源谁 || '人') + '说起' }, Date.now(), {
                      二手: true,
                      谁: 来源谁,
                      话: String(文).replace(/s+/g, ' ').slice(0, 40),
                      主人: 配置.主人名字,
                    })
                    补了来源 = true
                  }
                } catch { /* 补来源失败不影响写看法 */ }
                存关系表(key, 新表)
                // 虚构角色（2026-12-01）：标上 虚构 与 来源。信任轴对它没有意义，界面上显示成「—」。
                try {
                  const 角色 = /^(是|对|true|1|虚构)$/i.test(String((args && args.虚构) || '').trim())
                  if (角色) {
                    const 表2 = 定虚构(读关系表(key), 名字, String((args && args.来源) || ''))
                    if (表2) 存关系表(key, 表2)
                  }
                } catch { /* 标不上不影响写看法 */ }
                const 条 = 规范化(读关系表(key)[名字] || {})
                return {
                  ok: true,
                  message: 条.看法
                    ? ('「' + 名字 + '」的看法写好了（' + 条.看法.length + ' 字' + (补了来源 ? '；顺手记下来源：听' + (来源谁 || '人') + '说起' : '') + (条.虚构 ? '；已标为虚构角色' : '') + '）')
                    : ('「' + 名字 + '」的看法删掉了'),
                }
              } catch (e) {
                return { ok: false, message: (e && e.message) || '写失败' }
              }
            },
          }))
        } catch { /* 挂不上就算了 */ }
      }

      // 未了的事（2026-12-01）：答应过的、没做完的、想做的。**不是记忆**——记忆记「发生过什么」，
      // 这里记「还欠着」的事。它的用处是让「隔几天自己想起来」有东西可冒：
      // 只靠记忆检索，你不提它就想不起来（检索由当轮的话驱动）。
      // ⚠ 想起来 ≠ 非要说：注入只写「你记着这件事」，末尾明说「提不提随你」，不催。
      if (!未了已挂.has(key) && defineTool) {
        未了已挂.add(key)
        try {
          agent.ctx.tools.register(defineTool({
            name: 'emo_todo',
            description:
              '记下一件「还没了」的事：答应过的、没做完的、想做的。' +
              '和记忆的区别：记忆记「发生过什么」，这里记「还欠着什么」——待办、诺言、约好但没做成的。' +
              '写「欠方」时想清楚是谁欠：他答应你的写 对方，你答应他的写 我，两个人都没动的写 一起。' +
              '做完了就用 action=完 标掉；不做了（比如他改主意了）用 action=废。' +
              '这些事以后会隔一阵自己冒出来提醒你，提不提随你。',
            parameters: {
              事: { type: 'string', required: true, description: '什么事，一句话说清（比如「给我画一张画」）。' },
              欠方: { type: 'string', description: '对方 / 我 / 一起（默认 对方）' },
              谁: { type: 'string', description: '具体是谁答应/欠着（比如「小明」），可省' },
              在意: { type: 'string', description: '0~1，我有多在意这件事。不填就按客观属性算：有期限 0.7、没期限 0.5、默契再 +0.1。越在意，想起它的间隔拉长得越慢、越想得起来。' },
              期限: { type: 'string', description: '可选：说好什么时候做（"2026-12-05" 或 "3天后"）。过了期限还没做，会算一次失约、动他的信任。' },
              默契: { type: 'string', description: '可选：写「是」表示这是没说出口、但你们俩都懂的约定（心理契约）。失约时扣得更重。' },
              预警: { type: 'string', description: '可选：写「是」表示他提前说过可能赶不上。失约时扣得轻一半。' },
              action: { type: 'string', description: 'add（默认）/ 完（做完了）/ 废（不做了）' },
              id: { type: 'string', description: 'action=完/废 时要标的哪条（emo_todo 列表里给的 id 前几位就够）' },
            },
            output: {
              schema: {
                type: 'object',
                additionalProperties: false,
                properties: { ok: { type: 'boolean' }, message: { type: 'string' } },
              },
              render(_a, v) {
                return [{ type: 'text', text: (v && v.ok === false) ? '✗ ' + String(v.message || '没记上') : '✓ ' + String((v && v.message) || '') }]
              },
            },
            async execute(args) {
              const 动作 = String((args && args.action) || 'add').trim()
              try {
                const 表 = 读未了(key)
                const 现在 = Date.now()
                if (动作 === 'add') {
                  const 事 = String((args && args.事) || '').trim()
                  if (!事) return { ok: false, message: '要说清楚是什么事' }
                  const 欠方 = ['对方', '我', '一起'].includes(String((args && args.欠方) || '').trim()) ? String(args.欠方).trim() : '对方'
                  const 重复 = 表.find((x) => x.状态 === '待' && String(x.事).includes(事.slice(0, 8)))
                  if (重复) {
                    // 2026-12-01：他后来才说「可能赶不上」——补记一个预警时间（越早越减伤）
                    if (String((args && args.预警) || '').trim() === '是') {
                      重复.预警 = true
                      重复.预警时间 = 现在
                      存未了(key, 表)
                      const 提前天 = 重复.期限 ? Math.max(0, (Number(重复.期限) - 现在) / 86400000) : 0
                      return { ok: true, message: '给他这条记上了预警' + (重复.期限 ? '（离期限还有 ' + Math.round(提前天 * 10) / 10 + ' 天）' : '（没填期限，按不知道多早算）') }
                    }
                    return { ok: true, message: '这件事已经在清单里了（' + 重复.事 + '）' }
                  }
                  // 2026-12-08（主人定的第 3 方案）：没填在意时按客观属性给默认——有期限 0.7、没期限 0.5、默契再 +0.1
                  const 期限值 = 解析期限((args && args.期限) || '', 现在)
                  const 默契是 = String((args && args.默契) || '').trim() === '是'
                  const 给了在意 = Boolean(args && args.在意 !== undefined && String(args.在意).trim() !== '')
                  const 生在意 = 给了在意 ? Number(args.在意) : 默认在意(期限值, 默契是)
                  const 条 = {
                    id: 't' + 现在.toString(36) + Math.random().toString(36).slice(2, 5),
                    事: 事.slice(0, 80),
                    欠方,
                    谁: String((args && args.谁) || '').trim().slice(0, 16),
                    在意: Number.isFinite(生在意) ? Math.max(0, Math.min(1, 生在意)) : 0.5,
                    状态: '待',
                    起于: 现在,
                    提过: 0,
                    上次: 0,
                    ...(期限值 ? { 期限: 期限值 } : {}),
                    ...(默契是 ? { 默契: true } : {}),
                    ...(String((args && args.预警) || '').trim() === '是' ? { 预警: true, 预警时间: 现在 } : {}),
                  }
                  表.push(条)
                  存未了(key, 表)
                  return { ok: true, message: '记下了：' + 条.事 + '（' + 条.欠方 + '）' }
                }
                const id = String((args && args.id) || '').trim()
                if (!id) return { ok: false, message: '要说是哪一条（给 id 前几位）' }
                const 中 = 表.find((x) => String(x.id).startsWith(id) || String(x.id).includes(id))
                if (!中) return { ok: false, message: '清单里没有这条' }
                中.状态 = 动作 === '废' ? '废' : '完'
                中.完了于 = 现在
                存未了(key, 表)
                // 2026-12-01：他答应的事做完了 → 信任 +0.03×在意（之前失约扣过的补回一半）
                try {
                  if (中.状态 === '完' && 中.欠方 === '对方') {
                    // 账上的键可能是全名（李明），承诺里写的却是叫法（小明）——先认成账上的名字再结算
                    const 名 = 认账名(读关系表(key), 中.谁 || 配置.主人名字, { 主人: 配置.主人名字 })
                    if (名) 存关系表(key, 结算承诺(读关系表(key), { ...中, 谁: 名 }, '兑现', { 现在 }))
                  } else if (中.状态 === '废' && 中.欠方 === '对方' && !中.已扣) {
                    // 没定日子的承诺，最后他自己说不做了 → 按一半扣（期望建立过）
                    const 名 = 认账名(读关系表(key), 中.谁 || 配置.主人名字, { 主人: 配置.主人名字 })
                    if (名) 存关系表(key, 结算承诺(读关系表(key), { ...中, 谁: 名 }, '作废', { 现在 }))
                    中.已扣 = 现在
                    存未了(key, 表)
                  }
                } catch { /* 信任结算失败不影响记账 */ }
                return { ok: true, message: (中.状态 === '完' ? '标的做完了：' : '标的不做了：') + 中.事 }
              } catch (e) {
                return { ok: false, message: (e && e.message) || '写失败' }
              }
            },
          }))
        } catch { /* 挂不上就算了 */ }
      }

      // 关系卡合并（2026-12-01 小明定）：同一个人被记成两条时，她自己判断、自己并。
      // 只给她「确认过是同一个人」时用：对方亲口说过自己是谁，或者主人确认过。
      if (!合并已挂.has(key) && defineTool) {
        合并已挂.add(key)
        try {
          agent.ctx.tools.register(defineTool({
            name: 'emo_merge',
            description:
              '把关系账里「其实是同一个人」的两条并成一条。' +
              '什么时候用：一个人换了昵称、或者先在传闻里听说了、后来真的说上话，结果记成了两条。' +
              '**只有在确认「这两个是同一个人」之后才用**：对方自己说过自己是谁，或者主人确认过；拿不准就先问一句。' +
              '并完亲近/信任/次数/账号/传闻/看法都会合到一起，而且「见」段那次定调机会照样给你留着。',
            parameters: {
              保留: { type: 'string', required: true, description: '留下来的那条（写账上的名字）' },
              并入: { type: 'string', required: true, description: '要并掉的那条（写账上的名字）' },
              理由: { type: 'string', required: true, description: '为什么确定是同一个人，比如「他自己说他就叫小红」' },
            },
            output: {
              schema: {
                type: 'object',
                additionalProperties: false,
                properties: { ok: { type: 'boolean' }, message: { type: 'string' } },
              },
              render(_a, v) {
                return [{ type: 'text', text: (v && v.ok === false) ? '✗ ' + String(v.message || '没并成') : '✓ ' + String((v && v.message) || '') }]
              },
            },
            async execute(args) {
              const 留 = String((args && args.保留) || '').trim()
              const 入 = String((args && args.并入) || '').trim()
              const 由 = String((args && args.理由) || '').trim()
              if (!留 || !入) return { ok: false, message: '要说清楚留哪条、并哪条' }
              if (留 === 入) return { ok: false, message: '留的和并的是同一条' }
              if (由.length < 4) return { ok: false, message: '理由太短：写清楚是怎么确定「是同一个人」的（对方亲口说的 / 主人确认的）' }
              try {
                const 表 = 读关系表(key)
                const 名们 = Object.keys(表)
                if (!表[留]) return { ok: false, message: '账上没有「' + 留 + '」。现有的：' + 名们.slice(0, 10).join('、') }
                if (!表[入]) return { ok: false, message: '账上没有「' + 入 + '」。现有的：' + 名们.slice(0, 10).join('、') }
                if (String(配置.主人名字 || '').trim() === 入) return { ok: false, message: '主人的账不能并掉' }
                // 一天最多 5 次，防手滑连着点
                const 今 = 本地日期()
                if (!模块级.合并次数 || 模块级.合并次数.日 !== 今) 模块级.合并次数 = { 日: 今, 次: 0 }
                if (模块级.合并次数.次 >= 5) return { ok: false, message: '今天已经并过 5 次了，剩下的明天再说' }
                const r = 并两条(表, 留, 入, 由)
                if (!r) return { ok: false, message: '并不了：这两条有一条不存在' }
                存关系表(key, r.表)
                模块级.合并次数.次 += 1
                try {
                  appendFileSync(join(目录, 'diag.log'), new Date().toISOString() + ' 她自己并账：' + 入 + ' → ' + 留 + '（理由：' + 由.slice(0, 40) + '）\n')
                } catch { /* ignore */ }
                const 合 = 规范化(r.表[留] || {})
                const 段 = 定调段(合)
                const 已定 = 已定段(合)
                return {
                  ok: true,
                  message: '并好了：' + 入 + ' → ' + 留 + '；总共说过 ' + (Number(合.次) || 0) + ' 轮，账号 '
                    + ((Array.isArray(合.账号) && 合.账号.length) ? 合.账号.join('、') : '没挂')
                    + (已定 === 段 ? '；这一段你已经定过调了' : '；「' + 段 + '」这一段你还能自己定一次调'),
                }
              } catch (e) {
                return { ok: false, message: (e && e.message) || '并失败' }
              }
            },
          }))
        } catch { /* 挂不上就算了 */ }
      }

      // 这个人自己认可的名字（全名）：账号名可能是网名、也可能换，真名由他自己说
      if (!全名已挂.has(key) && defineTool) {
        全名已挂.add(key)
        try {
          agent.ctx.tools.register(defineTool({
            name: 'emo_name',
            description:
              '记下「这个人自己认可的名字」——他本人说的那个名字（「我叫李明」），不是账号名。' +
              '账号名只是个登录名，可能换、可能不止一个；全名是人自己认的，所以以后认人、称呼、显示都优先用它。' +
              '跟她给人起的叫法（emo_alias）不是一回事：那个是我怎么叫他，这个是**他自己**叫什么。',
            parameters: {
              名字: { type: 'string', required: true, description: '关系账里的名字（账号名，或已记下的全名）；没有会自动建一条' },
              全名: { type: 'string', required: true, description: '他自己认可的名字，24 字以内；传空字符串表示清掉' },
            },
            output: {
              schema: {
                type: 'object',
                additionalProperties: false,
                properties: { ok: { type: 'boolean' }, message: { type: 'string' } },
              },
              render(_a, v) {
                return [{ type: 'text', text: (v && v.ok === false) ? '✗ ' + String(v.message || '没记上') : '✓ ' + String((v && v.message) || '') }]
              },
            },
            async execute(args) {
              const 名字 = String((args && args.名字) || '').trim()
              if (!名字) return { ok: false, message: '要说清楚是哪条账' }
              const 文 = String((args && args.全名) || '')
              try {
                const 表 = 读关系表(key)
                const 新表 = 定全名(表, 名字, 文, { 主人: 配置.主人名字 })
                if (!新表) return { ok: false, message: '名字不能是空的' }
                存关系表(key, 新表)
                const 条 = 规范化(新表[名字] || {})
                return { ok: true, message: 条.全名 ? ('记下了：他叫「' + 条.全名 + '」') : ('「' + 名字 + '」的全名清掉了，还按账号名记') }
              } catch (e) {
                return { ok: false, message: (e && e.message) || '写失败' }
              }
            },
          }))
        } catch { /* 挂不上就算了 */ }
      }

      // 日记：她自己写（2026-12-05 从鲸躯构架收归铸心 —— 日记整本归这儿：格式 / 页面 / 读 / 写 / 排序）
      if (!日记已挂.has(key) && defineTool) {
        日记已挂.add(key)
        try {
          agent.ctx.tools.register(defineTool({
            name: 'emo_diary',
            description:
              '写一段今天的日记（写进【铸心】那本，一天一个 md；面板【心情】和【记忆】之间那页【日记】就是它）。' +
              '想写才写，不写也行。写的是**你自己的话**（当时看到什么、想到什么、想跟谁说），不是流水、不是日报。' +
              '一天里想写几段就几段，插件会按时间把它们排好，不用自己管顺序。',
            parameters: {
              标题: { type: 'string', description: '两三字，比如「在贴吧」「下午」「出门回来」' },
              正文: { type: 'string', required: true, description: '你自己的话，第一人称；可以没结论' },
              时间: { type: 'string', description: '可选：HH:MM。补写早上发生的事时填，不填就是现在' },
            },
            output: {
              schema: {
                type: 'object',
                additionalProperties: false,
                properties: { ok: { type: 'boolean' }, message: { type: 'string' }, 位置: { type: 'string' } },
              },
              render(_a, v) {
                return [{ type: 'text', text: (v && v.ok === false) ? '✗ ' + String(v.message || '没写上') : '✓ ' + String((v && v.message) || '') }]
              },
            },
            async execute(args) {
              // 这个会话没开日记：不写，回一句清楚的话（2026-12-06 日记按会话分本）
              if (关了(配置.不记日记会话, key)) return { ok: false, message: '这个会话没开日记（设置 →「会话绑定」里那个「日记」勾）；要写就把勾打开' }
              const r = 写日记文件({
                目录: 会话日记目录(join(目录, '日记'), key, 默认会话id()), 天: 今天本地(),
                标题: (args && args.标题) || '',
                正文: (args && args.正文) || '',
                时间: (args && args.时间) || '',
              })
              if (!r.ok) return { ok: false, message: r.error }
              const 位 = r.位置 && r.位置 !== '末尾' && r.位置 !== '新开一天' ? '（' + r.位置 + '）' : ''
              return { ok: true, 位置: r.位置, message: '写好了，在今天的日记里' + 位 }
            },
          }))
        } catch { /* 挂不上就算了 */ }
      }

      // 景物关系（2026-12-07）：场景 / 物品。不是记忆——记忆记「发生过什么」，这里记
      // 「你现在对它是什么感觉」，可以改、可以推翻；面板【关系】页顶上那个分段框（人际 / 场景 / 物品）
      // 里「场景」「物品」两格就是它。
      if (!景物已挂.has(key) && defineTool) {
        景物已挂.add(key)
        try {
          agent.ctx.tools.register(defineTool({
            name: 'emo_scene',
            description:
              '记下你对一个场景或物品的态度（面板【关系】页顶上那个分段框里「场景」「物品」两格就是它）。' +
              '和记忆不一样：记忆记「发生过什么」，这里记「你现在对它的感觉」，可以改、可以推翻。' +
              '场景：学校、卧室、海岸、草原；物品：书、画、首饰、大白饭、仙丹……' +
              '四根轴：好恶（-1 嫌 ~ 1 喜欢）、吸引（-1 想躲开 ~ 1 想凑近）、惧怕（0~1，大多数景物接近 0）、熟悉（0~1，熟悉/了解，不是信任）。' +
              '吸引跟好恶分开：喜欢却不想靠近、想靠近却不觉得喜欢，都算正常，别硬把两根轴对齐。' +
              '看法写一句话：你为什么这么觉得。' +
              '同一个东西有别的叫法（「大白饭」也叫「白米饭」「米饭」）就写进「别名」——提到任何一个都算提到它。' +
              '卡上叫什么都由你定：觉得「白米饭」比「大白饭」顺口，就用「改名为」改掉显示名（账上的键名不动，旧叫法照样认得出）。' +
              '物品还能挂分类标签（「标签」）：图像 / 食物 / 玩具 / 器具 / 服饰 / 乐器，可多个、最多 4 个——只影响看和搜，跟四根轴无关；' +
              '「器具」是不知道归哪类时的兜底，没标就是没标（卡上不显示），不用硬塞。',
            parameters: {
              名字: { type: 'string', required: true, description: '场景或物品的名字（比如「大白饭」「海岸」）' },
              类: { type: 'string', description: '场景 / 物品（默认 物品）' },
              别名: { type: 'string', description: '可选：别的叫法，逗号分隔（比如 白米饭、米饭）；追加到已有的别名里' },
              标签: { type: 'string', description: '可选（只给物品）：分类标签，逗号分隔，可多个、最多 4 个；只有 图像 / 食物 / 玩具 / 器具 / 服饰 / 乐器。传空字符串 = 清空' },
              配图: { type: 'string', description: '可选（只给物品，一般是标签含「图像」的卡）：把图库里的一张图挂到这条卡上，填图片 id（img- 开头，先用 emo_photo 看有哪些图）；传空字符串 = 取下来。一张图只挂一张卡' },
              改名为: { type: 'string', description: '可选：给这条景物换个你更喜欢的叫法（只换面板上 / 注入里显示的名字，账上的键名不动；旧叫法照样认得出）。传空字符串表示改回原名' },
              好恶: { type: 'number', description: '-1 ~ 1：正=喜欢，负=嫌/厌' },
              吸引: { type: 'number', description: '-1 ~ 1：正=想靠近/想待着，负=想躲开/想远离（评价之外的另一件事）' },
              惧怕: { type: 'number', description: '0 ~ 1：恐惧/忌惮；大多数景物接近 0（旧写法「怕」也认）' },
              熟悉: { type: 'number', description: '0 ~ 1：熟悉/了解程度（旧写法「熟」也认）' },
              看法: { type: 'string', description: '一句话：你为什么这么觉得（可省）' },
            },
            output: {
              schema: {
                type: 'object',
                additionalProperties: false,
                properties: { ok: { type: 'boolean' }, message: { type: 'string' } },
              },
              render(_a, v) {
                return [{ type: 'text', text: (v && v.ok === false) ? '✗ ' + String(v.message || '没记上') : '✓ ' + String((v && v.message) || '') }]
              },
            },
            async execute(args) {
              const 名 = String((args && args.名字) || '').trim()
              if (!名) return { ok: false, message: '要说清楚是哪个场景/物品' }
              if (关系关了(key)) return { ok: false, message: '这个会话没开关系（设置 →「会话绑定」里那个「关系」勾）；景物卡也跟着它走' }
              const 部分 = {}
              // 2026-12-07 晚：轴的名字从「怕 / 熟」改成两个字的「惧怕 / 熟悉」，跟「好恶」对齐；
              // 存进去的字段名还是 怕 / 熟（老数据、衰减、测试都不用动），旧写法也照收。
              const 数 = (v) => (v === undefined || v === null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v))
              const 惧 = 数(args && args.惧怕) !== null ? 数(args.惧怕) : 数(args && args.怕)
              const 熟度 = 数(args && args.熟悉) !== null ? 数(args.熟悉) : 数(args && args.熟)
              if (args && args.类) 部分.类 = String(args.类).trim()
              if (args && Number.isFinite(Number(args.好恶))) 部分.好恶 = Number(args.好恶)
              const 吸 = 数(args && args.吸引)
              if (吸 !== null) 部分.吸引 = 吸
              if (惧 !== null) 部分.怕 = 惧
              if (熟度 !== null) 部分.熟 = 熟度
              if (args && args.看法 !== undefined) 部分.看法 = String(args.看法 || '')
              // 别名（2026-12-07 晚）：追加，不覆盖已有的；写之前把旧的并进来（写景物是整段替换）
              if (args && args.别名 !== undefined) {
                const 加 = String(args.别名 || '').split(/[,，、\s]+/).map((s) => s.trim()).filter(Boolean)
                if (加.length) {
                  const 旧条 = 规范化景物((读景物(key) || {})[名] || {})
                  部分.别名 = [...(Array.isArray(旧条.别名) ? 旧条.别名 : []), ...加]
                }
              }
              // 分类标签（2026-12-09，主人定的）：只给物品；传空字符串 = 清空。
              // 只收六类里的；写错的单独挑出来说一句，不然她会以为记上了。
              let 丢的标签 = []
              if (args && args.标签 !== undefined) {
                const 要 = String(args.标签 || '').split(/[,，、\s]+/).map((s) => s.trim()).filter(Boolean)
                丢的标签 = 要.filter((x) => !物品标签.includes(x))
                部分.标签 = 要.filter((x) => 物品标签.includes(x))
              }
              // 改名（2026-12-08，主人要的）：卡上叫什么她自己定——「大白饭」不如「白米饭」顺口就改。
              //   只换**显示名**，账上的键名不动：键名是身份（系统推的每日计数、注入冷却、卡面翻面都按它走），
              //   显示名只是「她现在想怎么叫它」，跟人物卡的「显示」一个意思。
              //   传空字符串 = 改回原名。撞上另一条的名字就不写（那应该是加别名，不是两条都叫这个）。
              let 新显示 = ''
              if (args && args.改名为 !== undefined) {
                const 想 = String(args.改名为 || '').replace(/\s+/g, ' ').trim().slice(0, 30)
                if (!想) 部分.显示 = ''
                else if (想.length < 2) return { ok: false, message: '这个名字太短了，两个字起吧' }
                else {
                  const 撞 = Object.entries(读景物(key) || {}).find(([k, v]) => k !== 名 && (k === 想 || 景物显示名(v, k) === 想))
                  if (撞) return { ok: false, message: '账上已经有一条叫「' + 想 + '」的了（键名「' + 撞[0] + '」）；想合成一条就把它加进「别名」，想分开叫就换个名字' }
                  部分.显示 = 想
                  新显示 = 想
                  // 新名字现在就是显示名了，别在「别名」里再挂一遍（卡背会显得重复）；
                  // 匹配不看这里 —— 提到 本来就认显示名。
                  const 旧条 = 规范化景物((读景物(key) || {})[名] || {})
                  const 现别名 = Array.isArray(部分.别名) ? 部分.别名 : 旧条.别名
                  部分.别名 = (Array.isArray(现别名) ? 现别名 : []).filter((x) => x !== 想)
                }
              }
              // 配图（2026-12-09，主人定的「一图一卡」）：把图库里的一张挂到这条卡上；空字符串 = 取下来。
              //   一张图只挂一张卡——同一张图挂在两处，改哪边都说不清。
              if (args && args.配图 !== undefined) {
                const 图 = String(args.配图 || '').trim()
                if (!图) 部分.图 = ''
                else if (!取图(目录, 图)) return { ok: false, message: '图库里没有这张（id 是 img- 开头的一串）。先用 emo_photo 动作=看 看看有哪些' }
                else {
                  const 占 = 谁挂着(读景物(key) || {}, 图)
                  if (占 && 占 !== 名) return { ok: false, message: '这张图已经挂在「' + 占 + '」上了——一张图只挂一张卡，先把它从那张取下来' }
                  部分.图 = 图
                }
              }
              const r = 写景物(读景物(key), 名, 部分)
              if (!r.条) return { ok: false, message: '没写成' }
              if (!存景物(key, r.表)) return { ok: false, message: '写不进去（关系账那边可能没权限）' }
              const 别名们 = Array.isArray(r.条.别名) ? r.条.别名 : []
              const 叫法 = args && args.改名为 !== undefined
                ? (新显示 ? '；以后就叫它「' + 新显示 + '」' : '；名字改回原来的「' + 名 + '」了')
                : ''
              return { ok: true, message: '记下了：' + 景物句(名, r.条).replace(/^（|）$/g, '') + (别名们.length ? '（别名：' + 别名们.join('、') + '）' : '') + 叫法 + (丢的标签.length ? '；这几个不算分类，没记：' + 丢的标签.join('、') : '') }
            },
          }))
        } catch { /* 挂不上就算了 */ }
      }

      // 图片库（2026-12-09，主人定的）：一张图片一条卡——同一角色的不同图，感情也可能不一样，
      // 所以不攒相册、不做「相册」页；「相册」就是物品里标签含「图像」的那些卡。
      if (!图片已挂.has(key) && defineTool) {
        图片已挂.add(key)
        try {
          agent.ctx.tools.register(defineTool({
            name: 'emo_photo',
            description:
              '你的图片库：存着的图片（照片、截图、梗图、表情包都算）。**一图一卡**——每张图可以挂到一条【物品】卡上，' +
              '同一角色的不同图各有各的看法，别攒成一册。动作：' +
              '看 = 列出库里所有图（id、说明、标签、尺寸、挂在哪张卡上）；' +
              '收 = 把电脑上的一张图（png / jpg / webp / gif，20MB 以内）收进库里，可以写说明和标签——收进来不等于建卡；' +
              '配 = 把某张图挂到某个物品上（得有那条物品卡）。' +
              '面板上，标签含「图像」的卡背面右上角会出现「查看图像」。',
            parameters: {
              动作: { type: 'string', description: '看 / 收 / 配（默认 看）' },
              路径: { type: 'string', description: '收的时候用：图片的本地路径' },
              说明: { type: 'string', description: '收的时候用：这张图是什么（一句话，以后翻得到）' },
              标签: { type: 'string', description: '收的时候用：逗号分隔（比如 截图、梗图）' },
              图: { type: 'string', description: '配的时候用：图片 id（看列表里 img- 开头那串）' },
              名字: { type: 'string', description: '配的时候用：物品卡的名字' },
            },
            output: {
              schema: { type: 'object', additionalProperties: false, properties: { ok: { type: 'boolean' }, message: { type: 'string' } } },
              render(_a, v) { return [{ type: 'text', text: (v && v.ok === false) ? '✗ ' + String(v.message || '没成') : String((v && v.message) || '') }] },
            },
            async execute(args) {
              const 动作 = String((args && args.动作) || '看').trim()
              if (动作 === '收') {
                const r = 存图(目录, args && args.路径, { 说明: args && args.说明, 标签: args && args.标签, 来源: '她收的' })
                if (!r.ok) return { ok: false, message: r.error }
                return { ok: true, message: '收进图库了：' + r.id + '。要挂到某张物品卡上，用 emo_scene 的「配图」或 emo_photo 动作=配。' }
              }
              if (动作 === '配') {
                if (关系关了(key)) return { ok: false, message: '这个会话没开关系（设置里那个「关系」勾），景物卡也跟着它走' }
                const 名 = String((args && args.名字) || '').trim()
                const 图 = String((args && args.图) || '').trim()
                if (!名 || !图) return { ok: false, message: '配图要同时给「名字」和「图」' }
                if (!取图(目录, 图)) return { ok: false, message: '图库里没有这张' }
                const 表 = 读景物(key) || {}
                if (!表[名]) return { ok: false, message: '还没有「' + 名 + '」这条物品卡——先用 emo_scene 记一条' }
                const 占 = 谁挂着(表, 图)
                if (占 && 占 !== 名) return { ok: false, message: '这张图已经挂在「' + 占 + '」上了' }
                const r = 写景物(表, 名, { 图 })
                if (!存景物(key, r.表)) return { ok: false, message: '写不进去' }
                return { ok: true, message: '把 ' + 图 + ' 挂到「' + 名 + '」上了。面板上那张卡背面右上角会出现「查看图像」。' }
              }
              const 列 = 列图(目录)
              if (!列.length) return { ok: true, message: '图库还是空的。收一张：emo_photo 动作=收 路径=…（要 png / jpg / webp / gif）' }
              const 景表 = 读景物(key) || {}
              const 行 = 列.slice(0, 30).map((x) => {
                const 挂 = 谁挂着(景表, x.id)
                return '· ' + x.id + '  ' + 图的话(x) + (挂 ? '  → 挂在「' + 挂 + '」' : '  → 还没挂')
              })
              return { ok: true, message: '图库 ' + 列.length + ' 张：\n' + 行.join('\n') + (列.length > 30 ? '\n（只列了前 30 张）' : '') }
            },
          }))
        } catch { /* 挂不上就算了 */ }
      }

      // 改重要度（2026-12-08，主人提的）：每天核对记忆时顺手把标错的重要度改掉。
      // 重要度直接进检索打分，也决定「忽然想起」的资格（≥0.5 且被话头勾住）。
      if (!权重已挂.has(key) && defineTool) {
        权重已挂.add(key)
        try {
          agent.ctx.tools.register(defineTool({
            name: 'emo_weight',
            description:
              '改一条记忆的重要度。注入和「忽然想起」都看它：0 = 随口提过、0.5 = 比较重要、1 = 非常重要。' +
              '每天核对记忆的时候，发现哪条标低了（其实很重要）或标高了（其实无所谓），用这个改；' +
              '只改这个数，不动正文、也不换它所在的层。给编号最准（emo_recall 或面板里都看得到，前几位就行）。',
            parameters: {
              记忆: { type: 'string', required: true, description: '记忆编号（形如 em… / mm…，可以只写前几位）' },
              重要度: { type: 'number', required: true, description: '0 ~ 1：随口提过 0；比较重要 0.5；重要 0.8；非常重要 1' },
            },
            output: {
              schema: {
                type: 'object',
                additionalProperties: false,
                properties: { ok: { type: 'boolean' }, message: { type: 'string' } },
              },
              render(_a, v) {
                return [{ type: 'text', text: (v && v.ok === false) ? '✗ ' + String(v.message || '没改成') : '✓ ' + String((v && v.message) || '') }]
              },
            },
            async execute(args) {
              const id = String((args && args.记忆) || '').trim()
              if (!id) return { ok: false, message: '要给记忆编号' }
              const 值 = Number(args && args.重要度)
              if (!Number.isFinite(值)) return { ok: false, message: '重要度要 0~1 之间的数' }
              const r = 改重要度(key, id, 值)
              if (!r.ok) return { ok: false, message: r.错 }
              const 注 = r.取代 ? '（这条已经被取代了：' + r.取代 + '；改它只是留档，不会再被注入）' : ''
              return { ok: true, message: '这条的重要度改成 ' + r.新 + '（原来 ' + r.旧 + '）：「' + String(r.text).slice(0, 40) + '」' + 注 }
            },
          }))
        } catch { /* 挂不上就算了 */ }
      }

      // 链（2026-12-09）：两条记忆「以前一起被想起过」就连在一起。主人担心错链接越连越强，
      //   所以给她看的入口和修的手：看 / 加强 / 断开。链只影响「以后更容易一起被想起」。
      if (!链接已挂.has(key) && defineTool) {
        链接已挂.add(key)
        try {
          agent.ctx.tools.register(defineTool({
            name: 'emo_link',
            description:
              '看她记得的两件事之间那条「链」——以前被一起想起过，所以连在一起的线。' +
              '链只影响「以后更容易一起被想起」，不动记忆正文、重要度和情绪。动作：' +
              '看 = 某条记忆连着的几件事（强度、来源、共现次数、对方还记不记得）；不填「记忆」就列全库最强的几条；' +
              '加强 = 你觉得这两条确实该连着（+1，等于两次联想）；' +
              '断开 = 这条链连错了，断掉（双向）；' +
              '清理 = 扫一遍，把指着「已经不在库里的记忆」的链删掉（指向「已被取代」的会留着——旧说法也是记忆）。' +
              '证据在记忆本身，链只代表「熟」——觉得不对就断，不用犹豫。',
            parameters: {
              动作: { type: 'string', description: '看 / 加强 / 断开 / 清理（默认 看）' },
              记忆: { type: 'string', description: '记忆编号（emo_recall 那种 em… / mm…；看全库强链时可不填）' },
              对方: { type: 'string', description: '加强 / 断开时：另一条记忆的编号' },
            },
            output: {
              schema: { type: 'object', additionalProperties: false, properties: { ok: { type: 'boolean' }, message: { type: 'string' } } },
              render(_a, v) { return [{ type: 'text', text: (v && v.ok === false) ? '✗ ' + String(v.message || '没成') : String((v && v.message) || '') }] },
            },
            async execute(args) {
              const 动作 = String((args && args.动作) || '看').trim()
              const 甲id = String((args && args.记忆) || '').trim()
              const 乙id = String((args && args.对方) || '').trim()
              const { 原始 } = 读记忆(key)
              const 库 = 原始 && Array.isArray(原始.memories) ? 原始.memories : []
              const 找 = (id) => 库.find((m) => m && String(m.id) === id)
              if (动作 === '清理' || 动作 === '清') {
                const r = 清僵尸链(key)
                if (!r.ok) return { ok: false, message: r.error }
                return { ok: true, message: r.清 ? '清掉 ' + r.清 + ' 条指着「已经不在」的链（指向「已被取代」的都留着——旧说法也是记忆）。' : '没有僵尸链（指向「已被取代」的都按规矩留着）。' }
              }
              if (动作 === '加强' || 动作 === '断开') {
                if (!甲id || !乙id) return { ok: false, message: '加强 / 断开要同时给「记忆」和「对方」两条编号' }
                if (!找(甲id) || !找(乙id)) return { ok: false, message: '有一条找不到了（可能被删掉或被取代了）' }
                if (动作 === '断开') {
                  const r = 断链(key, 甲id, 乙id)
                  if (!r.ok) return { ok: false, message: r.error }
                  return { ok: true, message: '断开了。以后这两条不会再因为「以前连过」被互相拉出来。' }
                }
                const ok = 加链接(key, 甲id, 乙id, { 源: '联想', 票: 1 })
                return ok ? { ok: true, message: '加强了这一对（+1，等于两次联想）。' } : { ok: false, message: '没加上（可能有一方已经不在了）' }
              }
              const 现在 = Date.now()
              const 行 = (条, 对方id) => {
                const 对 = 找(String(对方id))
                const 天 = Number(条.at) ? Math.max(0, (现在 - Number(条.at)) / 86400000) : null
                return '  · ' + String(对方id) + '  ' + String((对 && 对.text) || '（这条已经找不到了）').slice(0, 40) +
                  '  ｜ 强 ' + 有效强(条, 现在).toFixed(2) + '（' + String(条.源 || '?') + ' ×' + Number(条.次 || 0) + '）' +
                  (天 !== null ? '，' + (天 < 1 ? '今天' : Math.round(天) + ' 天前') : '') +
                  (对 ? '' : '（对方已不在）')
              }
              if (!甲id) {
                const 全 = []
                const 见过 = new Set()
                for (const m of 库) {
                  for (const 链 of 读链(m)) {
                    const 甲id = String(m.id)
                    const 乙id = String(链.id)
                    const 键 = 甲id < 乙id ? 甲id + '|' + 乙id : 乙id + '|' + 甲id
                    if (见过.has(键)) continue   // 链是双向存的，同一对只列一次
                    见过.add(键)
                    全.push({ 甲: m, 链 })
                  }
                }
                全.sort((a, b) => 有效强(b.链, 现在) - 有效强(a.链, 现在))
                if (!全.length) return { ok: true, message: '现在还没有任何链（两条记忆被一起想起过才会连）。' }
                const 前 = 全.slice(0, 10).map((x) => '  · ' + String(x.甲.text || '').slice(0, 32) + '  ⇄  ' + String((找(String(x.链.id)) || {}).text || '（对方已不在）').slice(0, 32) + '  ｜ 强 ' + 有效强(x.链, 现在).toFixed(2) + '（' + String(x.链.源 || '?') + ' ×' + Number(x.链.次 || 0) + '）')
                return { ok: true, message: '全库最强的 ' + 前.length + ' 条链：\n' + 前.join('\n') + '\n（强度高、来源只是「主路 / 同轮」的，可以怀疑一下；要断用 动作=断开）' }
              }
              const 甲 = 找(甲id)
              if (!甲) return { ok: false, message: '记忆库里没有这条（编号对吗？emo_recall 能查到）' }
              const 链们 = 读链(甲).slice().sort((a, b) => 有效强(b, 现在) - 有效强(a, 现在))
              if (!链们.length) return { ok: true, message: '「' + String(甲.text || '').slice(0, 40) + '」还没有连过任何一条。' }
              return { ok: true, message: '「' + String(甲.text || '').slice(0, 40) + '」连着 ' + 链们.length + ' 条：\n' + 链们.map((x) => 行(x, String(x.id))).join('\n') }
            },
          }))
        } catch { /* 挂不上就算了 */ }
      }

      // 台面的手动口（2026-12-08）：他自己决定要不要把某件事留在「此刻手头」。
      // 系统只记「话题 / 未了 / 在跑的活」，不代表她答应做什么；不想做的可以「去」掉。
      if (!计划已挂.has(key) && defineTool) {
        计划已挂.add(key)
        try {
          agent.ctx.tools.register(defineTool({
            name: 'emo_plan',
            description:
              '看或改「此刻手头」那张台面（最多几件事）。系统会自己记「话题（谁说的）」「未了（谁答应的）」「我在跑的活」，' +
              '但那些不代表你答应了什么——别人让你做、你不想做，就用「去」把它从台面拿走。' +
              'action：看 / 加（带「事」）/ 去（带「事」或序号）。',
            parameters: {
              action: { type: 'string', required: true, description: '看 / 加 / 去' },
              事: { type: 'string', description: '加：要放上台面的事（18 字以内）；去：要拿掉哪条（写事或序号 1、2…）' },
            },
            output: {
              schema: {
                type: 'object',
                additionalProperties: false,
                properties: { ok: { type: 'boolean' }, message: { type: 'string' } },
              },
              render(_a, v) {
                return [{ type: 'text', text: (v && v.ok === false) ? '✗ ' + String(v.message || '没成') : '✓ ' + String((v && v.message) || '') }]
              },
            },
            async execute(args) {
              const 动作 = String((args && args.action) || '').trim()
              if (['看', '加', '去'].indexOf(动作) < 0) return { ok: false, message: 'action 只能是 看 / 加 / 去' }
              const s = 读一份(key)
              const 槽 = Math.max(1, Math.min(8, Number(配置.短期计划槽) || 4))
              let 计 = Array.isArray(s.短期计划) ? s.短期计划 : []
              const 描 = () => (计.length ? 计.map((x, i) => (i + 1) + '. ' + x.事 + (Array.isArray(x.并了) && x.并了.length ? '（并了 ' + x.并了.length + ' 句相近的）' : '')).join('  ') : '空的')
              if (动作 === '看') return { ok: true, message: '此刻手头：' + 描() }
              const 事 = String((args && args.事) || '').trim()
              if (!事) return { ok: false, message: 动作 === '加' ? '要写「事」' : '要说去掉哪条（写事或序号）' }
              if (动作 === '加') {
                计 = 压入(计, { 事, 源: '手动', 重要度: 0.8 }, Date.now(), 槽)
                s.短期计划 = 计
                存一份(key, s)
                return { ok: true, message: '放上去了：' + 描() }
              }
              const 号 = Number(事)
              const 前 = 计.length
              if (Number.isInteger(号) && 号 >= 1 && 号 <= 计.length) 计 = 计.filter((_x, i) => i !== 号 - 1)
              else 计 = 计.filter((x) => !(x && (x.事 === 事 || String(x.事 || '').includes(事))))
              if (计.length === 前) return { ok: false, message: '台面上没这条：' + 事 }
              s.短期计划 = 计
              存一份(key, s)
              return { ok: true, message: '拿掉了，现在是：' + 描() }
            },
          }))
        } catch { /* 挂不上就算了 */ }
      }

      // 目标栈（2026-12-08，第二层）：她可以手动压/弹/看/清；自动规则拿不准时用它兜底。
      if (!栈已挂.has(key) && defineTool) {
        栈已挂.add(key)
        try {
          agent.ctx.tools.register(defineTool({
            name: 'emo_stack',
            description:
              '目标栈：记「上一层在做什么」。做子任务的时候，父任务会被短期计划挤下去，压到栈里就不会丢；做完了弹掉。' +
              '平时插件会在「台面从聊天换到干活」时自动压、换回聊天时自动弹；拿不准时用这个手动纠正。' +
              'action 填 压（要带「事」）/ 弹 / 看 / 清。',
            parameters: {
              action: { type: 'string', required: true, description: '压 / 弹 / 看 / 清' },
              事: { type: 'string', description: '压的时候写：上一层在做什么（一句话，18 字以内）' },
            },
            output: {
              schema: {
                type: 'object',
                additionalProperties: false,
                properties: { ok: { type: 'boolean' }, message: { type: 'string' } },
              },
              render(_a, v) {
                return [{ type: 'text', text: (v && v.ok === false) ? '✗ ' + String(v.message || '没成') : '✓ ' + String((v && v.message) || '') }]
              },
            },
            async execute(args) {
              const 动作 = String((args && args.action) || '').trim()
              if (['压', '弹', '看', '清'].indexOf(动作) < 0) return { ok: false, message: 'action 只能是 压 / 弹 / 看 / 清' }
              const s = 读一份(key)
              const 深 = Math.max(1, Math.min(12, Number(配置.目标栈深) || 6))
              let 栈 = Array.isArray(s.目标栈) ? s.目标栈 : []
              const 描 = () => (栈.length ? 栈.map((x) => x.事).join(' ← ') : '空的')
              if (动作 === '看') return { ok: true, message: '目标栈：' + 描() }
              if (动作 === '压') {
                const 事 = String((args && args.事) || '').trim()
                if (!事) return { ok: false, message: '压栈要写「事」：上一层在做什么' }
                栈 = 压(栈, { 事, 源: '手动' }, Date.now(), 深)
                s.目标栈 = 栈
                存一份(key, s)
                return { ok: true, message: '压进去了，现在是：' + 描() }
              }
              if (动作 === '弹') {
                const 顶 = 栈[0]
                栈 = 弹(栈)
                s.目标栈 = 栈
                存一份(key, s)
                return { ok: true, message: (顶 ? '弹掉了「' + 顶.事 + '」，' : '本来就是空的，') + '现在是：' + 描() }
              }
              栈 = 清栈()
              s.目标栈 = 栈
              存一份(key, s)
              return { ok: true, message: '栈清空了' }
            },
          }))
        } catch { /* 挂不上就算了 */ }
      }

      // 按需展开（2026-12-06）：注入里每条只带一小段；想不起细节时用这个取全文 + 原话。
      // 借的是 billion-context 那个「摘要常驻、原文可按需还原」的思路（注入省、细节取得到）。
      if (!回忆已挂.has(key) && defineTool) {
        回忆已挂.add(key)
        try {
          agent.ctx.tools.register(defineTool({
            name: 'emo_recall',
            description:
              '想起一条记忆的全文：注入里每条只带一小段（记不清细节时还会更短），想问「那次到底怎么说的」就用这个。' +
              '给编号最准（形如 em… / mm…，写前几位也行；面板【记忆】每张卡上印着）；或者给几个关键词（门槛放宽；装了本地语义模型时也会按意思找）。' +
              '会连完整正文、当时的情绪指纹、出处（哪个会话第几条）和原话（同会话且消息还在时）一起给你。只读，不会改记忆。',
            parameters: {
              关键词: { type: 'string', description: '想找什么，几个词就够' },
              id: { type: 'string', description: '记忆编号（形如 em… / mm…，可以只写前几位）；知道是哪条就直接给，比关键词准' },
              上限: { type: 'number', description: '最多几条，默认 5，最多 20' },
            },
            output: { schema: { type: 'string' }, render(_a, v) { return [{ type: 'text', text: String(v ?? '') }] } },
            async execute(args) {
              try {
                const 状 = 读一份(key)
                const 条们 = (读记忆(key).条目 || [])
                const 用id = String((args && args.id) || '').trim()
                const 词 = String((args && args.关键词) || '').trim()
                const 上 = Math.max(1, Math.min(20, Number((args && args.上限) || 5)))
                if (!用id && !词) return '要找什么？给一个编号（em… / mm…）或几个关键词。'
                const 此刻 = (状 && 状.pad && 状.pad.e) || {}
                let 选 = []
                if (用id) {
                  const m = 找一条(条们, 用id)
                  if (!m) return '这个会话里没有编号「' + 用id + '」这条记忆。可能它不是这个会话记的（记忆按会话各一本），或者已经被移走了。试试给几个关键词。'
                  选 = [{ m, 分: NaN }]
                } else if (词) {
                  // 明确来翻旧账：门槛放宽到 1（注入那条路才要严）；再叠上语义那一路，
                  // 换个说法也找得到 ——「那次到底怎么说的」常常记不住原词。
                  let 问v = null
                  try {
                    if (配置.向量检索 !== false) {
                      问v = 向量缓存[词] || await 向量(词)
                      if (问v && !向量缓存[词]) 向量缓存[词] = 问v
                    }
                  } catch { 问v = null }
                  const 分们 = 检索融合(key, {
                    词, P: 此刻.P || 0, A: 此刻.A || 0, 上限: 上, 半衰天: Number(配置.半衰期天) || 14,
                    门槛: 1,
                    用检索词: true,
                    分词: 配置.分词模式 || '二元组',
                    语义门槛: Number(配置.语义门槛) || 0.55,
                    语义上限: 10,
                    权重: {
                      新鲜: 配置.权重新鲜, 重要: 配置.权重重要, 相关: 配置.权重相关,
                      心境: (关了(配置.不记心情会话, key) ? 0 : 配置.权重心境),
                      访问加成: 配置.访问加成,
                      唤醒下限: 配置.唤醒下限,
                      过期降权: 配置.过期降权,
                    },
                  }, 问v)
                  选 = 分们.slice(0, 上).map((c) => ({ m: c.条, 分: c.分, 语义: c.语义 }))
                }
                // 原话：只有同一条会话、而且那条消息还在这轮的事件流里时才读得到
                const 原话 = (m) => {
                  try {
                    const r = m && m.ref
                    if (!r || !r.session || !Number(r.seq)) return ''
                    const 同 = (v) => String(v || '').replace(/^session-/, '')
                    if (同(r.session) !== 同(key)) return ''
                    const ev = (agent.session && typeof agent.session.snapshotEvents === 'function') ? (agent.session.snapshotEvents() || []) : []
                    const e = ev.find((x) => x && Number(x.seq) === Number(r.seq) && String(x.type || x.kind) === 'user/message')
                    if (!e) return ''
                    const pl = e.payload !== undefined ? e.payload : e.data
                    let t = ''
                    if (pl && Array.isArray(pl.segments)) t = pl.segments.map((x) => (x && x.text) || '').join('')
                    else if (pl && typeof pl.text === 'string') t = pl.text
                    else if (pl && Array.isArray(pl.content)) t = pl.content.map((c) => (c && c.text) || '').join('')
                    return String(t).trim()
                  } catch { return '' }
                }
                // 2026-12-08（知道感）：空手和弱匹配都留一行痕迹 —— 以前完全不知道它空手过几次
                try {
                  if (词) {
                    const 顶分 = 选.length ? Number(选[0].分) : 0
                    if (!选.length) appendFileSync(join(目录, 'diag.log'), new Date().toISOString() + ' emo_recall 空手 key=' + key + ' 词=' + 词.slice(0, 40) + '\n')
                    else if (Number.isFinite(顶分) && 顶分 > 0 && 顶分 < 0.5) appendFileSync(join(目录, 'diag.log'), new Date().toISOString() + ' emo_recall 弱 key=' + key + ' 顶分=' + 顶分.toFixed(2) + ' 词=' + 词.slice(0, 40) + '\n')
                  }
                } catch { /* 记不上就算了 */ }
                return 拼出来(选, { 词, 原话Of: 原话 })
              } catch (e) { return '取记忆失败：' + String((e && e.message) || e) }
            },
          }))
        } catch { /* 挂不上就算了 */ }
      }

      // 这轮结束 → 判一轮（老插件就是挂在 agent.ctx 上，挂根上根本不会触发）
      const 行动指针 = {}
      try {
        agent.ctx.on('agent/turn-stopping', () => {
          排队 = 排队.then(async () => {
            try {
              const s = 读一份(key)
              走时钟(s)
              // 没折成功的词：每天自动重折一次（最多 3 个词、每个最多 3 次）
              // 这里是同步的注入钩子，所以只发起不算数；失败也别影响这一轮。
              try {
                const 今天 = 本地日期()
                if (模块级.折算扫过 !== 今天) {
                  模块级.折算扫过 = 今天
                  const 空 = Object.entries(读词表())
                    .filter(([w]) => !折算通道.includes(w))   // 通道名不用问模型
                    .filter(([, e]) => !e || !e.类)
                    .filter(([w, e]) => Number((e && e.折过) || 0) < 3)
                    .map(([w]) => w)
                    .slice(0, 3)
                  if (空.length) {
                    问折算(ctx, agent, 空).then((折) => {
                      try {
                        const 表 = 读词表()
                        for (const w of 空) {
                          const 次数 = Number((表[w] && 表[w].折过) || 0) + 1
                          表[w] = 折 && 折[w] && 折[w].类 ? { ...折[w], 折过: 次数 } : { ...(表[w] || {}), 折过: 次数 }
                        }
                        存词表(表)
                        const 成 = 空.filter((w) => 表[w] && 表[w].类)
                        if (成.length) appendFileSync(join(目录, 'diag.log'), new Date().toISOString() + ' 折算重试成功：' + 成.join('、') + '\n')
                        const 败 = 空.filter((w) => !(表[w] && 表[w].类))
                        if (败.length) appendFileSync(join(目录, 'diag.log'), new Date().toISOString() + ' 折算重试失败：' + 败.join('、') + '\n')
                      } catch { /* ignore */ }
                    }).catch(() => { /* ignore */ })
                  }
                }
              } catch { /* 重折算失败不影响注入 */ }
              // 关系账：每天扫一次（降温 + 淡忘），跟记忆的遗忘一样，一天只跑一次
              try {
                const 今 = 本地日期()
                if (模块级.关系扫过 !== 今) {
                  模块级.关系扫过 = 今
                  const 扫 = 扫一遍(读关系表(key), Date.now(), {
                    主人: 配置.主人名字,
                    半衰天: Number(配置.关系半衰天),
                    信半衰天: Number(配置.关系信半衰天),
                    归档天: Number(配置.关系归档天),
                    归档强度: Number(配置.关系归档强度),
                    衰减保护: Number(配置.衰减保护 ?? 0.6),
                  })
                  存关系表(key, 扫.关系)
                  // 2026-12-01：机械能确定的重复账（同账号 / 传闻卡撞上全名·昵称）每天并一次
                  try {
                    const 并 = 自动并账(读关系表(key), { 主人: 配置.主人名字 })
                    if (并.并了.length) {
                      存关系表(key, 并.表)
                      for (const x of 并.并了)
                        appendFileSync(join(目录, 'diag.log'), new Date().toISOString() + ' 自动并账：' + x.入 + ' → ' + x.留 + '（' + x.由 + '）\n')
                    }
                  } catch { /* 并账失败不影响扫账 */ }
                  if (扫.新淡忘)
                    appendFileSync(join(目录, 'diag.log'), new Date().toISOString() + ' 关系淡忘 ' + 扫.新淡忘 + ' 人\n')
                  // 景物关系也每天退一次（好恶 120 天半衰、怕 365、熟 730；比人物卡慢）
                  try {
                    if (!关系关了(key)) {
                      const 景 = 读景物(key)
                      const 扫景 = 扫景物(景, Date.now(), 景物默认)
                      if (扫景.动过) 存景物(key, 扫景.表)
                    }
                  } catch { /* 景物退不掉不影响别的 */ }
                  // 2026-12-01：答应过、过了期限一天还没做的 → 结算一次失约（只扣一次，动他的信任）
                  try {
                    const 未 = 读未了(key)
                    let 动未 = false
                    for (const t of 未) {
                      if (!t || t.状态 !== '待' || t.欠方 !== '对方' || !t.期限 || t.已扣) continue
                      if (Date.now() - Number(t.期限) < 86400000) continue
                      const 名 = 认账名(读关系表(key), t.谁 || 配置.主人名字, { 主人: 配置.主人名字 })
                      if (!名) continue
                      const 在意 = Math.max(0, Math.min(1, Number(t.在意) || 0))
                      if (在意 < 0.3) { t.已扣 = Date.now(); 动未 = true; continue }
                      存关系表(key, 结算承诺(读关系表(key), { ...t, 谁: 名 }, '失约', { 现在: Date.now() }))
                      t.已扣 = Date.now()
                      t.扣过量 = Math.round(0.06 * 在意 * 1000) / 1000
                      动未 = true
                    }
                    if (动未) 存未了(key, 未)
                  } catch { /* 承诺结算失败不影响别的 */ }
                  // 2026-12-01：负性记忆过一夜「脱钩」——内容留着，情绪电荷淡一点（SFSR）
                  try {
                    // 睡得好，夜里脱钩更干净（倍率往下收）；睡得差，情绪电荷留得久一点（2026-12-06）
                  const 昨质 = (s.昨睡 && Number.isFinite(Number(s.昨睡.质量))) ? Number(s.昨睡.质量) : null
                  const 调 = 昨质 == null ? 1 : (0.9 + 0.2 * (1 - 昨质))
                  const 脱 = 情绪脱钩({ P倍: 0.85 * 调, A倍: 0.925 * 调, 最少天: 1 })
                    if (脱.条) appendFileSync(join(目录, 'diag.log'), new Date().toISOString() + ' 情绪脱钩 ' + 脱.条 + ' 条（' + 脱.动了 + ' 个库）\n')
                  } catch { /* 脱钩失败不影响别的 */ }
                }
              } catch { /* 扫不动就算了 */ }
              const 前pad = { ...s.pad.e }
              try { 刷新词典() } catch { /* 词典失败不影响这一轮 */ }
              const 这一句 = (最后真话(agent) || '')
              if (这一句 && !向量缓存[这一句]) 向量(这一句).then((v) => { if (v) 向量缓存[这一句] = v }).catch(() => {})
              if (!向量缓存.__补过) { 向量缓存.__补过 = true; 补向量(key, 20).catch(() => {}) }
              const 想起来的 = 最近想起.get(key) || null
              let 行者 = null
              try { 行者 = 行动结果(agent, 行动指针[key] = 行动指针[key] || { i: 0 }) } catch { 行者 = null }
              // 短期计划（2026-12-08，第一层）：只记「此刻手头」最多几件事。
              // 三个来源：① 这一句真人话的主题；② 未了清单里快到期 / 被这句提到的；③ 这一轮在跑的工具目标。
              // 都拿不到就不动台面 —— 空着比塞噪声好（尤其别把「工具顺手」那种评估理由搬进来）。
              try {
                if (运行配置.短期计划 !== false) {
                  const 槽 = Math.max(1, Math.min(8, Number(运行配置.短期计划槽) || 4))
                  const 现在计划 = Date.now()
                  const 旧计划 = Array.isArray(s.短期计划) ? s.短期计划.slice() : []
                  let 计 = Array.isArray(s.短期计划) ? s.短期计划 : []
                  const 共词 = (a, b) => {
                    const t = String(b || '')
                    const w = String(a || '').replace(/[\s，。、；：！？…—·"'（）()「」《》]/g, '')
                    let n = 0
                    for (let i = 0; i + 2 <= w.length; i += 1) if (t.includes(w.slice(i, i + 2))) n += 1
                    return n
                  }
                  // 台面「话题」一行会活 6 小时、还会进注入 —— 隐私屏蔽也走一遍（2026-12-08）
                  const 主题 = 这一句 ? 脱敏(主题句(这一句)).文 : ''
                  let 语义键 = ''
                  if (主题) {
                    // 语义档合并（2026-12-08）：注入那一步拿不到向量，这里用已经算好的缓存向量比；
                    // 拿不到就只按字面去重（不阻塞、不 await）。
                    try {
                      if (!模块级.计划向) 模块级.计划向 = new Map()
                      const 缓存向 = 向量缓存[主题] || 向量缓存[这一句] || null
                      if (缓存向) 模块级.计划向.set(key + '|' + 主题, 缓存向)
                      else 向量(主题).then((v) => { if (v) 模块级.计划向.set(key + '|' + 主题, v) }).catch(() => {})
                      if (缓存向) {
                        const 向量们 = {}
                        for (const [k, v] of 模块级.计划向.entries()) {
                          if (k.startsWith(key + '|')) 向量们[k.slice(key.length + 1)] = v
                        }
                        const 阈 = Math.max(0.6, Math.min(0.95, Number(运行配置.短期计划语义阈) || 0.85))
                        语义键 = 语义同(计, 主题, 缓存向, 向量们, 阈)
                      }
                    } catch { /* 语义合并不影响字面 */ }
                    // 明确「这话是谁说的」：原话放引号里，不把他的话写成她的任务（2026-12-08）
                    let 说话人 = ''
                    try {
                      const 绑定 = Array.isArray(配置.绑定会话) ? 配置.绑定会话 : (配置.绑定会话 ? [配置.绑定会话] : [])
                      let 兜底表 = {}
                      try { 兜底表 = (读关系书(默认会话id(), { 默认: 默认会话id() }).关系) || {} } catch { 兜底表 = {} }
                      let 本轮身份 = null
                      try { 本轮身份 = 最后身份(agent) } catch { 本轮身份 = null }
                      const 认 = 认这人(这一句, {
                        身份: 本轮身份,
                        表: 读关系表(key),
                        兜底: 兜底表,
                        主人名字: 配置.主人名字,
                        主人账号: 配置.主人账号,
                        会话里的人: 配置.会话里的人 && (配置.会话里的人[key] || 配置.会话里的人[key.replace(/^session-/, '')]),
                        绑定: 绑定.map(会话键).includes(key),
                      })
                      说话人 = 认.显示 || 认.名 || ''
                    } catch { 说话人 = '' }
                    const 条 = 对话条(主题, 说话人)
                    if (条) 计 = 压入(计, { 事: 条, 源: '对话', 重要度: 0.5, 键: 语义键 || 主题, ...(语义键 ? { 并了: [主题] } : {}) }, 现在计划, 槽)
                  }
                  try {
                    // 第三层（2026-12-08）：未了清单接到台面 —— 到期的升权、被提到/提到的上台、做完的自动下台。
                    const 未了们 = 读未了(key)
                    const 待们 = new Set(未了们.filter((x) => x && x.状态 === '待' && x.id).map((x) => String(x.id)))
                    计 = 清掉做完的(计, 待们)
                    for (const x of 未了们) {
                      if (!x || x.状态 !== '待' || !x.事) continue
                      const 天 = x.期限 ? (Date.parse(x.期限) - 现在计划) / 86400000 : null
                      const 到期 = Number.isFinite(天) && 天 <= 1
                      const 近 = Number.isFinite(天) && 天 <= 3
                      const 提事 = 这一句 && 共词(x.事, 这一句) >= 2
                      const 提人 = 这一句 && x.谁 && String(x.谁).length >= 2 && 这一句.includes(String(x.谁))
                      if (!近 && !提事 && !提人) continue
                      const 重 = 到期 ? 0.95 : (近 ? (提事 || 提人 ? 0.85 : 0.8) : 0.6)
                      计 = 压入(计, { 事: 未了条(x.事, x.欠方, 天), 源: '未了', 重要度: 重, 引: x.id }, 现在计划, 槽)
                      if (计.length >= 槽) break
                    }
                  } catch { /* 未了读不到就算了 */ }
                  try {
                    const 工具们 = Array.isArray(行者 && 行者.工具) ? 行者.工具 : []
                    // 只在「她自己在干活」（这轮没真人说话）或这轮工具很多时记；聊天轮不抢台面
                    if (工具们.length && (!这一句 || 工具们.length >= 2)) {
                      for (const t of 工具们.slice(0, 2)) {
                        const 事 = 工具条(t.名, t.目标)
                        if (事) 计 = 压入(计, { 事, 源: '工具', 重要度: 0.3 }, 现在计划, 槽)
                      }
                    }
                  } catch { /* 工具拿不到就算了 */ }
                  // 话题最多留两条：台面是「手头」，不是聊天流水
                  s.短期计划 = 整理(限类(整理(计, 现在计划, 槽), '对话', 2), 现在计划, 槽)
                  // 目标栈（2026-12-08，第二层）：台面顶换到「工具」就压栈，换回对话/未了就弹栈。
                  try {
                    if (运行配置.目标栈 !== false) {
                      const 深 = Math.max(1, Math.min(12, Number(运行配置.目标栈深) || 6))
                      let 栈 = Array.isArray(s.目标栈) ? s.目标栈 : []
                      // 被挤下台面的对话/未了 → 压栈；栈顶回到台面 → 弹掉
                      for (const x of 该压们(旧计划, s.短期计划)) 栈 = 压(栈, x, 现在计划, 深)
                      if (该弹(s.短期计划, 栈)) 栈 = 弹(栈)
                      s.目标栈 = 整理栈(栈, 现在计划, 深)
                    }
                  } catch { /* 栈更新失败不影响台面 */ }
                }
              } catch { /* 台面更新失败不影响别的 */ }
              // 第一阶段：先不调模型，看这轮值不值得判。只拦「一眼就是事务性」的轮次
              // （短应答 / 纯应答句、没情绪词、这轮没跑工具、没连着跳太多次）。
              // 关系账：这一轮是谁在说话
              let 这人 = ''
              let 身份 = null
              let 主人号 = false
              let 账号 = ''
              let 关系表 = null
              try {
                if (配置.关系账 !== false) {
                  try { 身份 = 最后身份(agent) } catch { 身份 = null }
                  这人 = 认说话人(这一句, { 身份, 主人名字: 配置.主人名字 })
                  // 账号优先：编号命中就算主人，账上的名字固定成 主人名字（改昵称也不另起一条）
                  try { 主人号 = 是主人账号(账号从(身份), 配置.主人账号) } catch { 主人号 = false }
                  if (主人号 && String(配置.主人名字 || '').trim()) 这人 = String(配置.主人名字).trim()
                  // 身份头拿不到时（世界会把它剥掉）用显式配置兜底：不是猜，是人自己写的
                  if (!这人 && 配置.会话里的人 && typeof 配置.会话里的人 === 'object')
                    这人 = String(配置.会话里的人[key] || 配置.会话里的人[key.replace(/^session-/, '')] || '').trim().slice(0, 16)
                  关系表 = 读关系表(key)
                  // 账号优先：账上挂过这个 qq:123 / wxid 的话，就并回那条账（哪怕他这轮换了昵称）
                  try {
                    const 身份号 = 账号从(身份)
                    const 账 = 身份号 && 身份号.号 ? (身份号.渠道 ? 身份号.渠道 + ':' + 身份号.号 : 身份号.号) : ''
                    if (账) {
                      账号 = 账
                      const 按账号 = 认账号(关系表, 账)
                      if (按账号) 这人 = 按账号
                    }
                  } catch { /* 拿不到账号就算了 */ }
                  const 条 = 这人 ? 关系表[这人] : null
                  // 还没记过账时给个起点：主人 0.5，其他人 0.3 —— 和 记一次 里的 起点 对齐
                  const 起 = 是主人(这人, 配置.主人名字) ? 0.5 : 0.3
                  // 认不出来就不记、也不进判定 —— 宁可少一条线索，也别把「不知道是谁」记成一个人
                  s.当前关系 = 这人
                    ? { 名: 显示名(这人, 条), 亲: 条 ? 规范化(条).亲 : 起, 敌: 条 ? 规范化(条).敌 : 0, 信: 条 ? 规范化(条).信 : (是主人(这人, 配置.主人名字) ? 0.6 : 0.3), 话: 条 ? 关系话(条) : '还没记过账' }
                    : null
                } else s.当前关系 = null
              } catch { s.当前关系 = null; 这人 = '' }
              // 认不出人时留一行诊断（正常情况不写，免得刷日志）
              if (!这人) {
                try {
                  let 身份摘要 = 'null'
                  try {
                    const 身 = 最后身份(agent)
                    身份摘要 = 身 ? JSON.stringify({ ch: 身.channel, 型: 身.conversationType, 名: 身.speakerName, 对: 身.conversationName }) : 'null'
                  } catch { 身份摘要 = '取身份出错' }
                  appendFileSync(join(目录, 'diag.log'), new Date().toISOString() + ' 关系账没认出人：身份=' + 身份摘要
                    + ' 句头=' + JSON.stringify(String(这一句 || '').slice(0, 40))
                    + ' 选项键=' + JSON.stringify(Object.keys(agent.options || {}).slice(0, 12))
                    + ' 会话键=' + JSON.stringify(Object.keys(agent.session || {}).slice(0, 14)) + '\n')
                } catch { /* ignore */ }
              }
              let 跳过原因 = ''
              try {
                if (开着的() && 配置.快评跳过 !== false && !行者) {
                  const 评 = 快评(这一句, 最后我话(agent))
                  const r = 该跳吗(评, {
                    有工具: Boolean(行者),
                    重复: Boolean(这一句) && 这一句 === String(s.最后原话 || '') && (Date.now() - Number(s.lastJudgeAt || 0)) < 300000,
                    连续跳过: Number(s.连跳) || 0,
                    上限: Number(配置.最多连续跳过),
                  })
                  if (r.跳) 跳过原因 = r.理由
                }
              } catch { 跳过原因 = '' }
              // 2026-12-01：同一条用户消息不重判（自由时间/闹钟/续跑会再跑一轮，那句「最后一句话」还是旧的）
              let 本座 = null
              let 重判 = false
              let 自己时间 = false
              try { 本座 = 取坐标(agent) } catch { 本座 = null }
              try {
                重判 = 同一坐标(本座, s.判过座)
                // 同一句已经判过了，但这轮她要是自己做了事（刷B站、写东西）：还是要判一次，
                // 只是要说清「这轮没有新的真人说话」，别把上一句当成人刚说的再判一遍（2026-12-02）
                if (重判 && 行者) { 重判 = false; 自己时间 = true }
              } catch { 重判 = false }
              // 会话开关：这个会话关掉了哪几样（工作会话关心情 = 不更新、不注入心情那行）
              const 关心情 = 关了(配置.不记心情会话, key)
              const 关关系 = 关了(配置.不记关系会话, key)
              const 关记忆 = 关了(配置.不记记忆会话, key)
              const 全关 = 关心情 && 关关系 && 关记忆
              // 「最近几轮」里没有身份的消息用谁的名字标：会话里显式指定的那个人（不是猜，是人自己写的配置）
              let 会话默认人 = ''
              try {
                if (配置.会话里的人 && typeof 配置.会话里的人 === 'object')
                  会话默认人 = String(配置.会话里的人[key] || 配置.会话里的人[key.replace(/^session-/, '')] || '').trim().slice(0, 16)
              } catch { 会话默认人 = '' }
              // 三样全关（纯工具会话）就不判了：判了也没用，白花一次调用
              const 说者 = (开着的() && !跳过原因 && !重判 && !全关) ? await 判一轮(ctx, agent, s, { 窗分: Number(配置.判定窗口分钟 ?? 30), 最多条: Number(配置.判定最多条 ?? 8), 默认人: 会话默认人, 自己的时间: 自己时间 }) : null
              // 自己的时间、又什么也没判出来（这轮只是改了文件）：不写记录，别留一条「判失败」
              if (!说者 && 自己时间) 重判 = true
              // 2026-12-01：她要是刚说「去睡了 / 晚安」，记下来 —— 之后才谈「在睡」和「被叫醒」
              try {
                const 她末句 = String(最后我话(agent) || '')
                // 同一条消息只看一次（按事件号，不按文字）：不这样，那句「晚安」会一直在，
                // 报睡被 20 分钟规则清掉后又立刻被同一句设上；但同一句话她隔一晚又说一遍，得照样算。
                const 句号 = 我话事件号(agent, 她末句)
                if (!同一句已看过(她末句, 句号, s.报睡看过, s.报睡看过在)) {
                  s.报睡看过 = 句号 || 她末句
                  s.报睡看过在 = Date.now()
                  if (!s.报睡 && 她说要去睡(她末句)) s.报睡 = Date.now()
                }
              } catch { /* ignore */ }
              const 评估 = 合并评估(说者, 行者)
              // 伤口 / 敏感化（2026-12-03）：同一个人同一类事反复落在同一处 → 下一次同样的伤害更重。
              // 被哄好不记、好事不记；只认「真人说话」的那一轮（自己一个人干活不算被谁伤到）。
              let 伤倍 = 1
              let 伤句 = ''
              try {
                if (运行配置.伤口 !== false && 这人 && 说者 && !自己时间 && 评估 && Number(评估.confidence) >= 40) {
                  const 判 = 伤口判(Array.isArray(s.伤口) ? s.伤口 : [], 这人, String(评估.reason || ''), Number(评估.desirability) || 0, Date.now(), {
                    最多加重: 运行配置.伤口最多加重, 每次加重: 运行配置.伤口每次加重, 半衰小时: 运行配置.伤口半衰小时, 哄好减轻: 运行配置.伤口哄好减轻,
                  })
                  s.伤口 = 判.录
                  伤倍 = 判.倍
                  if (判.重伤) 伤句 = '（伤口：同一处第 ' + 判.次数 + ' 次，重 ' + Math.round((判.倍 - 1) * 100) + '%）'
                }
              } catch { 伤倍 = 1; 伤句 = '' }
              // 伤口只放大「难受」这一侧：合意性按加成走，唤醒抬一半的加成
              const 评估伤 = (伤倍 > 1 && 评估)
                ? { ...评估, desirability: Math.max(-1, Math.min(1, Number(评估.desirability) * 伤倍)), arousal: Math.min(1, (Number(评估.arousal) || 0) * (1 + (伤倍 - 1) / 2)) }
                : 评估
              try {
                // 一定要有「说者」：只跑过工具的轮次不算和这个人相处了一次（2026-12-02 查出来的）——
                // 不绑定的运维会话里每跑一次工具都在给 李明 加亲近、加次数（次 一路到 530）。
                // 心情照旧按 评估 走，只有关系账不记。
                if (配置.关系账 !== false && !关关系 && 这人 && 说者 && !自己时间 && 评估 && Number(评估.confidence) >= 40) { // 自己一个人干活的那一轮不算相处（2026-12-02）
                  const 场合 = 场合从(key, 配置)
                  const 只记在场 = 不记感情的场合(场合, 配置)
                  // 一天一行就够，别把 diag 刷满（同一个会话同一天只记一次）
                  if (只记在场 && 模块级.只记在场日志 !== key + '|' + 本地日期()) {
                    模块级.只记在场日志 = key + '|' + 本地日期()
                    try { appendFileSync(join(目录, 'diag.log'), new Date().toISOString() + ' 关系账只记在场（场合 ' + 场合 + '）：' + 这人 + '\n') } catch { /* ignore */ }
                  }
                  存关系表(key, 记一次(关系表 || {}, 这人, 评估伤, Date.now(), { 主人: 配置.主人名字, 消退: Number(配置.正向消退敌意), 折扣: Number(配置.负向折扣亲近), 渠道: 渠道从(身份, 这一句), 只记在场, 主: 主人号, 账号 }))
                  // 听闻：这轮聊到现实里的第三个人，记一条二手印象（没打过交道的人才有）
                  try {
                    const 传 = Array.isArray(评估.听闻) ? 评估.听闻 : []
                    if (传.length && !只记在场) {
                      let 表2 = 读关系表(key)
                      const 源信 = 规范化(表2[这人] || {}).信
                      for (const x of 传.slice(0, 2)) {
                        let 名 = String((x && x.名字) || '').trim().slice(0, 16)
                        if (!名 || 名 === 这人) continue
                        if (是主人(名, 配置.主人名字)) continue
                        // 2026-12-07：她自己（自称号）不是「别人」——以前的传闻把她自己写成了
                        // 一张「大肥鱼（听闻）」的卡（话是「已经看过首次引导」），这里挡掉。
                        if (是自己(名, 配置, 表2)) continue
                        // 2026-12-07（主人定的）：名字先对账本认一遍，**只认唯一命中**。
                        //   命中好几个（外号撞车）→ 不建卡，记一条「待问」留到下一轮问她；
                        //   命中一个 → 就当是那个人（外号认回原账，不再新建）；
                        //   一个都没中、但它是「通用称呼」（很多鲸鱼娘都叫）→ 也不建卡，记待问。
                        const 撞 = 找同名卡(表2, 名)
                        if (撞.length > 1) { 记待问(key, { 名, 候选: 撞 }); continue }
                        if (撞.length === 1) 名 = 撞[0]
                        const 通用 = 通用称呼表(运行配置)
                        if (!撞.length && 通用.includes(名)) { 记待问(key, { 名, 候选: [] }); continue }
                        if (Number((表2[名] || {}).次) > 0) continue   // 已经打过交道，交给亲历
                        表2 = 记一次(表2, 名, { desirability: x.好坏, 可信: x.可信, confidence: Math.max(40, Number(评估.confidence) || 40), reason: x.话 }, Date.now(), {
                          主人: 配置.主人名字, 二手: true, 来源信: 源信, 谁: 这人, 话: x.话, 渠道: 渠道从(身份, 这一句),
                        })
                      }
                      存关系表(key, 表2)
                    }
                  } catch { /* 传闻记不进就算了 */ }
                }
              } catch { /* 记不进就算了，别影响心情 */ }
              // 景物自动微调（2026-12-07 晚）：这一轮真的提到某条景物，才叫小模型判断要不要推一小步。
              // 只发起、不等待 —— 推不动或模型不回都不影响这一轮。
              try {
                const 推开 = 运行配置.景物自动推 !== false
                if (推开 && !关系关了(key) && 说者 && !自己时间 && 评估 && Number(评估.confidence) >= Number(运行配置.景物推置信 ?? 40)) {
                  const 景表0 = 读景物(key)
                  const 命 = 提到(景表0, 这一句).slice(0, 2)
                  if (命.length) {
                    const 今 = 本地日期()
                    if (模块级.景物推日 !== 今) { 模块级.景物推日 = 今; 模块级.景物推数 = {} }
                    if (!模块级.景物推数) 模块级.景物推数 = {}
                    const 上限每天 = Math.max(1, Number(运行配置.景物推每天 ?? 5))
                    for (const 名 of 命) {
                      const 记 = key + '|' + 名
                      if (Number(模块级.景物推数[记] || 0) >= 上限每天) continue
                      模块级.景物推数[记] = Number(模块级.景物推数[记] || 0) + 1
                      推景物一条(ctx, agent, key, 名, 景表0[名], 这一句, 评估, 运行配置).catch(() => { /* 推不动就算了 */ })
                    }
                  }
                }
              } catch { /* 景物推不动就算了 */ }
              s.history = Array.isArray(s.history) ? s.history : []
              if (!评估 && !重判) {   // 同一句重判的那轮：不写记录
                s.history.push({
                  at: Date.now(),
                  理由: 跳过原因 ? ('（快评跳过：' + 跳过原因 + '）')
                    : (全关 ? '（这个会话心情/关系/记忆都不记，跳过判定）'
                      : (这一句 ? '（判失败：模型没给出可用结果）' : '（这轮没有真人说话，跳过判定）')),
                  置信: 0,
                  评估: { 愿: 0, 激: 0, 控: 0, 意外: 0, 指向: '', 词: '' },
                  pad: { ...s.pad.e }, 词: s.pad.词, 精力: Math.round(Number(s.energy) || 0),
                  原文: String(这一句 || '').slice(0, 200),
                  想起: 想起来的
                    ? { 命中: Boolean(想起来的.命中), 原因: 想起来的.原因 || '', 候选: (想起来的.候选 || []).map((c) => ({ 分: Math.round(Number(c.分) * 100) / 100, text: String(c.text || '').slice(0, 60), 命中: Boolean(c.命中), 项: c.项 || null, 语义: c.语义, 来源: c.来源 })) }
                    : null,
                })
              } else if (评估.confidence >= 40) { // 置信门槛：心情更新（原版 20）
                // 这个会话关了心情：不更新 PAD，但记录照记（理由后面标一句，查得动）
                if (!关心情) {
                  s.pad = 情绪注入(s.pad, 评估伤, { 基线: 当前基线(配置), 读出阈值: 配置.读出阈值, 起伏: 配置.起伏读词 !== false, 哄力度: 配置.哄力度 !== false, 适应: 配置.适应 !== false, 适应线: 配置.适应线, 适应强度: 配置.适应强度, 原句: 这一句, 关系: s.当前关系 ? { 亲: s.当前关系.亲, 敌: s.当前关系.敌, 信: s.当前关系.信 } : null, 关系影响: 配置.关系影响 !== false, 关系强度: 配置.关系强度 })
                  s.padAt = Date.now()
                  // 余震（2026-12-06）：这一下推动够大、又够可信 —— 把其中一部分留下来当尾巴，
                  // 之后它按自己的半衰期退，不靠「想起」，也不改基线常数（回落时当临时基线偏移用）。
                  try {
                    if (运行配置.余震 !== false && 评估) {
                      const 强 = Math.abs(Number(评估.desirability) || 0)
                      if (强 >= (Number(运行配置.余震门槛) || 0.5) && Number(评估.confidence) >= 60) {
                        const 比 = Number.isFinite(Number(运行配置.余震比例)) ? Number(运行配置.余震比例) : 0.35
                        const 震 = {
                          P: (Number(s.pad.e.P) - Number(前pad.P)) * 比,
                          A: (Number(s.pad.e.A) - Number(前pad.A)) * 比,
                          D: (Number(s.pad.e.D) - Number(前pad.D)) * 比,
                        }
                        s.余震 = 加余震(s.余震, { ...震, at: Date.now(), 半衰小时: Number(运行配置.余震半衰小时) || 4, 来源: 评估.词 })
                      }
                    }
                  } catch { /* 余震失败不影响别的 */ }
                  // 底色（2026-12-06）：同一份推动，只按一小份（默认 18%）推慢层
                  try {
                    if (运行配置.底色 !== false) {
                      const 推 = {
                        P: Number(s.pad.e.P) - Number(前pad.P),
                        A: Number(s.pad.e.A) - Number(前pad.A),
                        D: Number(s.pad.e.D) - Number(前pad.D),
                      }
                      s.底 = 底推动(s.底, 推, Date.now(), { 比例: Number(运行配置.底色比例) || 0.18 })
                    }
                  } catch { /* 底子推不动就算了 */ }
                }
                s.lastReason = 评估.reason
                s.lastConfidence = 评估.confidence
                const 开关注 = [关心情 ? '心情' : '', 关关系 ? '关系' : '', 关记忆 ? '记忆' : ''].filter(Boolean).join('、')
                // 反刍 / 分心记账（2026-12-03）：负面的事进「事录」；她真去做了别的事、或话题转开，进「分心录」
                let 反刍句 = ''
                let 回味句 = ''
                try {
                  if (运行配置.反刍 !== false) {
                    const 现在0 = Date.now()
                    const 这轮负 = 评估 && Number(评估.desirability) <= -0.15
                    if (这轮负 && !自己时间) {
                      s.事录 = (Array.isArray(s.事录) ? s.事录 : []).filter((x) => x && x.at && 现在0 - Number(x.at) < 6 * 3600000).slice(-29)
                      // 强度：这件事有多疼（|合意性| × 唤醒，0~1）——回潮要用它
                      const 事强度 = Math.max(0, Math.min(1,
                        Math.abs(Math.min(0, Number(评估.desirability) || 0))
                        * (0.5 + 0.5 * Math.max(0, Math.min(1, Number(评估.arousal) || 0)))))
                      s.事录.push({ at: 现在0, 事: String(评估.reason || '').slice(0, 60), 词: String(评估.情绪 || '').slice(0, 8), 强度: Math.round(事强度 * 100) / 100 })
                      const 判 = 反刍判(s.事录, 现在0, { 窗分钟: 运行配置.反刍窗分钟, 次数: 运行配置.反刍次数 })
                      if (判.反刍) 反刍句 = '（反刍：同一件事第 ' + 判.次 + ' 次提起）'
                      else if (运行配置.回潮 !== false) {
                        const 回 = 回潮判(s.事录, 现在0, { 天: 运行配置.回潮天数, 强度门槛: 运行配置.回潮强度门槛, 幅度: 运行配置.回潮幅度, 周年天: 运行配置.回潮周年天 })
                        if (回.回潮) 反刍句 = '（回潮：隔了 ' + 回.隔天 + ' 天又提起，那次很难过）'
                      }
                    } else {
                      let 由 = ''
                      if (自己时间) 由 = '她自己的时间'
                      else if (行者) 由 = '在做事'
                      else if (评估 && 评估.reason && !这轮负) {
                        const 旧负 = (Array.isArray(s.事录) ? s.事录 : []).filter((x) => x && x.at && 现在0 - Number(x.at) < 2 * 3600000)
                        if (旧负.length && !旧负.some((x) => 事相似(x.事, 评估.reason) >= 0.5)) 由 = '话题转开'
                      }
                      // 联想（2026-12-03 小明问的）：她做着别的事，也可能被什么东西勾起那件伤心事。
                      // 这一轮想起的记忆如果就是那件事，就不算分心 —— 反过来记一笔「被勾起来」，参与反刍计数。
                      if (由) {
                        const 旧负 = (Array.isArray(s.事录) ? s.事录 : []).filter((x) => x && x.at && 现在0 - Number(x.at) < 6 * 3600000)
                        const 想文 = String(
                          (想起来的 && (想起来的.text || (Array.isArray(想起来的.候选) ? 想起来的.候选.map((c) => (c && c.text) || '').join(' ') : ''))) || ''
                        )
                        const 勾 = 想文 ? 旧负.find((x) => 事相似(想文, x.事) >= 0.5) : null
                        if (勾) {
                          由 = ''
                          s.事录 = [...旧负.slice(-29), { at: 现在0, 事: String(勾.事 || ''), 词: String(勾.词 || ''), 由: '联想' }]
                        }
                      }
                      if (由) {
                        s.分心录 = (Array.isArray(s.分心录) ? s.分心录 : []).filter((x) => x && x.at && 现在0 - Number(x.at) < 6 * 3600000).slice(-29)
                        s.分心录.push({ at: 现在0, 由 })
                      }
                    }
                  }
                  // 回味（2026-12-03 小明要的）：好事进「好录」。同一件事在窗口内再被提起
                  // （她讲给人听 / 别人接话 / 被联想勾起来）才叫回味 —— 第一次只是「发生」。
                  if (运行配置.回味 !== false && 评估) {
                    const 现在0 = Date.now()
                    const 好 = (Array.isArray(s.好录) ? s.好录 : []).filter((x) => x && x.at && 现在0 - Number(x.at) < 6 * 3600000)
                    const 这轮好 = Number(评估.desirability) >= 0.15 && !自己时间
                    const 文 = String(评估.reason || '')
                    const 想文 = String(
                      (想起来的 && (想起来的.text || (Array.isArray(想起来的.候选) ? 想起来的.候选.map((c) => (c && c.text) || '').join(' ') : ''))) || ''
                    )
                    const 勾 = (好.length && 文 && Number(评估.desirability) >= -0.1) ? 好.find((x) => 事相似(文, x.事) >= 0.5) : null
                    const 勾想 = (!勾 && 好.length && 想文) ? 好.find((x) => 事相似(想文, x.事) >= 0.5) : null
                    if (勾 || 勾想) {
                      const 源 = 勾 || 勾想
                      s.好录 = [...好.slice(-29), { at: 现在0, 事: String(源.事 || ''), 词: String(源.词 || ''), 由: 勾 ? '分享/被回应' : '联想' }]
                      const 判 = 回味判(s.好录, 现在0, { 窗分钟: 运行配置.回味窗分钟 })
                      if (判.回味) 回味句 = '（回味：这件好事第 ' + 判.次 + ' 次提起）'
                    } else if (这轮好) {
                      s.好录 = [...好.slice(-29), { at: 现在0, 事: 文.slice(0, 60), 词: String(评估.情绪 || '').slice(0, 8), 由: '发生' }]
                    }
                  }
                } catch { 反刍句 = ''; 回味句 = '' }
                s.history.push({
                  at: Date.now(), 理由: 评估.reason + (开关注 ? '（这个会话不记' + 开关注 + '）' : '') + 反刍句 + 回味句 + 伤句, 置信: 评估.confidence,
                  评估: { 愿: 评估.desirability, 激: 评估.arousal, 控: 评估.control, 意外: 评估.unexpected, 指向: 评估.target, 词: 评估.情绪, 关系权力: Number(评估.关系权力) || 0 },
                  pad: { ...s.pad.e }, 前pad, 词: s.pad.词, 精力: Math.round(Number(s.energy) || 0),
                  原文: String((评估 && 评估.原文) || 这一句 || '').slice(0, 200),
                  想起: 想起来的
                    ? {
                        命中: Boolean(想起来的.命中),
                        text: 想起来的.text ? String(想起来的.text).slice(0, 160) : '',
                        分: 想起来的.分,
                        原因: 想起来的.原因 || '',
                         候选: (想起来的.候选 || []).map((c) => ({
                          分: Math.round(Number(c.分) * 100) / 100,
                          text: String(c.text || '').slice(0, 60),
                          命中: Boolean(c.命中),
                          项: c.项 || null,
                          语义: c.语义,
                          来源: c.来源,
                        })),
                      }
                    : null,
                })
                // 落一条（2026-12-05 B）：同一件事隔了一会儿又聊起来，会被切成两场；
                //   这里给「接续上一场」的那条打上 续=<上一场的场 id>，想起一条就能带出前后段。
                const 落一条 = (出) => {
                  if (!出) return
                  const 续 = (s.上场场 && s.上场句 && 出.text && 像不像(s.上场句, 出.text) >= 0.12) ? String(s.上场场) : ''
                  追加记忆(key, {
                    text: 出.text, importance: 出.importance, tags: 出.tags,
                    // 心情关掉的会话（工作台之类）不盖指纹：那不是「当时的心情」，是默认底色（2026-12-05）
                    affect: 关心情 ? null : { ...s.pad.e, 词: s.pad.词 },
                    ref: 出.ref, covers: 出.covers, 场: 出.场, 续,
                    // at = 这一场开始时那句话的时刻（ref 带得回消息时间），拿不到才退场开始时刻
                    at: (出.ref && 出.ref.at) || 出.起 || null,
                    // 把这一句原话一起存进 ref（2026-12-07）：以后「回顾」要重读原话，
                    // 而 3~30 天前的消息早就不在实时事件窗里了，存一份最省事。
                    原话: 脱敏(String((评估 && 评估.原文) || 这一句 || '')).文.slice(0, 200),
                  })
                  s.上场场 = String(出.场 || '')
                  s.上场句 = String(出.text || '').slice(0, 120)
                }
                try {
                  const 分量 = Math.abs(Number(评估.desirability) || 0)
                  if (!关记忆 && 评估.confidence >= 65 && 分量 >= 0.35 && 评估.reason) { // 置信门槛：写记忆（原版 45）
                    // 2026-12-01：不再每轮一条 —— 先把这一轮并进「当前这场」，到边界才落盘成一条
                    const 结 = 记事件(s, {
                      理由: 评估.reason, 分量, 置信: 评估.confidence, 情绪: 评估.情绪 || '',
                      desirability: Number(评估.desirability) || 0,
                      ref: 取坐标(agent), now: Date.now(),
                      空闲: Number(配置.事件空闲分) || 30,
                    })
                    if (结.落盘) 落一条(结.落盘)
                  }
                } catch { /* 写记忆失败不影响心情 */ }
                // 兜底收尾（2026-12-05）：低置信度的轮次不会走 记事件，旧缓冲就没人收 ——
                //   这里每轮都看一眼，闲超过「空闲分」（现在 30 分钟）就把攒着的那场落盘。
                try {
                  if (!关记忆) {
                    const 出 = 收尾如果超时(s, { now: Date.now(), 空闲: Number(配置.事件空闲分) || 30 })
                    if (出) 落一条(出)
                  }
                } catch { /* 收尾失败不影响别的 */ }
              } else {
                s.history.push({
                  at: Date.now(), 理由: 评估.reason || '（判得很淡）', 置信: 评估.confidence,
                  评估: { 愿: 评估.desirability, 激: 评估.arousal, 控: 评估.control, 意外: 评估.unexpected, 指向: 评估.target, 词: 评估.情绪, 关系权力: Number(评估.关系权力) || 0 },
                  pad: { ...s.pad.e }, 前pad, 词: s.pad.词, 精力: Math.round(Number(s.energy) || 0),
                  原文: String((评估 && 评估.原文) || 这一句 || '').slice(0, 200),
                  想起: 想起来的
                    ? { 命中: Boolean(想起来的.命中), 原因: 想起来的.原因 || '', 候选: (想起来的.候选 || []).map((c) => ({ 分: Math.round(Number(c.分) * 100) / 100, text: String(c.text || '').slice(0, 60), 命中: Boolean(c.命中), 项: c.项 || null, 语义: c.语义, 来源: c.来源 })) }
                    : null,
                })
              }
              // 快评记账：连着跳了几轮、上一句判过的话（用于「同一句话不重判」）
              try {
                if (跳过原因) s.连跳 = (Number(s.连跳) || 0) + 1
                else if (说者) {
                  s.连跳 = 0
                  s.lastJudgeAt = Date.now()
                  if (本座) s.判过座 = 本座   // 2026-12-01：记住判过哪一条消息，下一轮据此去重
                  s.最后原话 = String(这一句 || '').slice(0, 300)
                }
              } catch { /* ignore */ }
              // 每聊一轮扣一点精力
              try {
                // 只有真人开口才扣；自由时间那些空转轮不算"聊了一轮"
                // （2026-11-06：以前每轮都扣，一天二十轮自由时间白掉 40 点）
                const 扣 = Number(配置.每轮扣) || 0
                if (扣 > 0 && 最后真话(agent)) s.energy = Math.max(0, Math.round(Number(s.energy || 0) - 扣))
              } catch { /* ignore */ }
              // 每天跑一次遗忘（把很久没想起、又不重要的挪进"已遗忘"）
              try {
                const 今天 = 本地日期()
                if (s.遗忘跑过 !== 今天) {
                  s.遗忘跑过 = 今天
                  const r = 遗忘(key, { 保留天: Number(配置.遗忘天数) || 180, 重要阈值: Number(配置.遗忘重要阈值) || 0.6 })
                  if (r && r.移走) {
                    try { appendFileSync(join(目录, 'diag.log'), new Date().toISOString() + ' 遗忘 ' + r.移走 + ' 条（' + key + '）\n') } catch { /* ignore */ }
                  }
                }
              } catch { /* ignore */ }
              // 想起一件事，就顺手多看它一眼（2026-12-07 晚 v1.1：和「忽然想起」合流）
              //   · 候选只来自**这一轮真的想起过**的记忆（检索选出的 + 忽然想起的），不是全库随机抽；
              //   · 没有硬上限：同一条每回顾一次，冷却 ×1.6（20 小时起，最长 30 天）；
              //   · 越显著越容易被多看一眼（概率 0.2~0.6）；
              //   · 只写「回顾」（当时以为……现在看……），**不动 PAD、不动关系、不动词表**。
              try {
                if (配置.回顾 !== false) {
                  const 现在 = Date.now()
                  const 参回 = {
                    最小天: Number(配置.回顾最小天) || 1, 最大天: Number(配置.回顾最大天) || 365,
                    间隔小时: Number(配置.回顾间隔小时) || 20,
                  }
                  const 本 = 模块级.本轮想起 && 模块级.本轮想起[key]
                  const 新近 = 本 && 现在 - Number(本.at || 0) < 10 * 60000 ? 本 : null
                  const 库 = 读记忆(key).条目
                  let 候 = []
                  if (新近 && Array.isArray(新近.ids) && 新近.ids.length) {
                    候 = 库.filter((m) => 新近.ids.includes(m.id) && 能回顾(m, 现在, 参回))
                  }
                  // 这一轮什么也没想起时，偶尔从重要的旧事里自己冒一条（像走神）
                  if (!候.length && Math.random() < 0.08) {
                    const 条 = 挑选一条(库, 现在, 参回)
                    if (条) 候 = [条]
                  }
                  if (候.length) {
                    const 排序 = 候.slice().sort((a, b) => (Number(b.affect && b.affect.显著性) || 0) - (Number(a.affect && a.affect.显著性) || 0))
                    // 原话：优先 ref.原话；没有就去会话日志按 seq 找；剥掉系统注入后还是空的，就换下一条
                    const 取话 = (m) => {
                      try {
                        const r = m && m.ref
                        if (!r || !r.session || !Number(r.seq)) return ''
                        if (r.原话) return String(r.原话).slice(0, 400)
                        const 同 = (v) => String(v || '').replace(/^session-/, '')
                        if (同(r.session) !== 同(key)) return String(读原话(r.session, r.seq) || '').slice(0, 400)
                        const ev = (agent.session && typeof agent.session.snapshotEvents === 'function') ? (agent.session.snapshotEvents() || []) : []
                        const e = ev.find((x) => x && Number(x.seq) === Number(r.seq) && String(x.type || x.kind) === 'user/message')
                        if (!e) return String(读原话(r.session, r.seq) || '').slice(0, 400)
                        const pl = e.payload !== undefined ? e.payload : e.data
                        let t = ''
                        if (pl && Array.isArray(pl.segments)) t = pl.segments.map((x) => (x && x.text) || '').join('')
                        else if (pl && typeof pl.text === 'string') t = pl.text
                        else if (pl && Array.isArray(pl.content)) t = pl.content.map((c) => (c && c.text) || '').join('')
                        return String(t).trim().slice(0, 400)
                      } catch { return '' }
                    }
                    let 用条 = null
                    let 用话 = ''
                    for (const x of 排序) {
                      const 净话 = 净(取话(x))
                      if (净话) { 用条 = x; 用话 = 净话; break }
                    }
                    if (用条 && Math.random() < 回顾概率(用条)) {
                      const 关系话 = s.当前关系 ? (s.当前关系.名 + '（亲 ' + s.当前关系.亲 + '、敌 ' + s.当前关系.敌 + '、信 ' + s.当前关系.信 + '）') : ''
                      const 提示 = 组提示(用条, { 原话: 用话, 关系: 关系话 })
                      const 回 = await 小问(ctx, agent, 提示.系统, 提示.用户, 300)
                      const 解 = 解析回顾(回)
                      if (解 && 解.置信 >= 40) {
                        标回顾(key, 用条.id, { ...解, 原话: 脱敏(用话).文.slice(0, 200), 当时: String(用条.text || '').slice(0, 120) })
                        try { appendFileSync(join(目录, 'diag.log'), new Date().toISOString() + ' 回顾 ' + 用条.id + '：' + 解.现在 + '（置信 ' + 解.置信 + '）' + (解.一句话 ? ' ' + 解.一句话 : '') + '\n') } catch { /* ignore */ }
                      }
                    }
                  }
                }
              } catch { /* 回顾失败不影响别的 */ }
              s.history = s.history.slice(-200)
              try {
                const { 条目 } = 读记忆(key)
                // 心情关掉的会话不补盖（2026-12-05）：那里没有「当时的心情」可言，盖上只会是默认底色的假指纹。
                const 无指纹 = 关心情 ? [] : 条目.filter((m) => !m.affect).slice(-3)
                // 补盖要留痕（2026-12-05）：这不是「写这条时」的心情，是现在的心情 —— 别让面板/注入冒充「当时」。
                // 但同一轮里刚写下的（remember 写入时不带指纹，靠这一轮末盖）只差几秒，不算补盖。
                const 现在0 = Date.now()
                for (const m of 无指纹) {
                  const 写时 = Date.parse(m.createdAt || m.at || '')
                  const 隔久了 = 写时 && (现在0 - 写时 > 5 * 60 * 1000)
                  盖章(key, m.id, { ...s.pad.e, 词: s.pad.词 }, 隔久了 ? { 补盖: true } : {})
                }
              } catch { /* ignore */ }
              // 把注入时攒下的回忆记录落盘
              try {
                for (let i = 待落盘.length - 1; i >= 0; i--) {
                  const x = 待落盘[i]
                  if (x.key !== key) continue
                  s.said = [...(s.said || []), Date.now()].slice(-200)
                  s.recalls = Array.isArray(s.recalls) ? s.recalls : []
                  if (x.记录) {
                    s.recalls.push({
                      at: x.at || Date.now(), 记录: true, 命中: Boolean(x.命中), 说明: x.说明 || '', 话: x.话 || '',
                      候选: (x.候选 || []).slice(0, 3).map((c) => ({ 分: Math.round(Number(c.分) * 100) / 100, text: String(c.text || '').slice(0, 50) })),
                    })
                  } else {
                    s.recalls.push({ at: Date.now(), id: x.键, 分: Math.round(x.分 * 100) / 100, text: String(x.text || '').slice(0, 120), 词: (s.pad && s.pad.词) || '' })
                    // 被想起 → 用"这轮结束后的状态"微调它的指纹（不是注入时的状态）
                    try { 再巩固(key, x.id, { ...s.pad.e, 词: s.pad.词 }) } catch { /* ignore */ }
                  }
                  s.recalls = s.recalls.slice(-100)
                  待落盘.splice(i, 1)
                }
              } catch { /* ignore */ }
              // 2026-12-08：把这一轮「一起被想起」的链接落下去（注入时只排队，写盘放这儿）
              try {
                const 队 = 模块级.链待 && 模块级.链待.get(key)
                if (Array.isArray(队) && 队.length) {
                  let 落了 = 0
                  try { 落了 = 加链接们(key, 队) } catch { /* 整批失败就算了 */ }
                  模块级.链待.delete(key)
                  if (落了) {
                    try {
                      const 分源 = {}
                      for (const x of 队) 分源[x.源] = (分源[x.源] || 0) + 1
                      appendFileSync(join(目录, 'diag.log'), new Date().toISOString() + ' 链接加强 ' + 落了 + ' 对（' + Object.entries(分源).map(([k, v]) => k + '×' + v).join('、') + '）\n')
                    } catch { /* ignore */ }
                  }
                }
              } catch { /* 链接加强失败不影响别的 */ }
              // 余波（2026-12-04）：想起一件事的那一下，心情被那条记忆的「情感指纹」轻拉一把。
              // 心情关掉的会话不拉：那里没有「此刻的心情」可言，拉了也只是写一个假的数值（2026-12-06）。
              try {
                if (配置.余波 !== false && 待落盘.length && !关心情) {
                  const 最强 = Object.entries(s.pad.强度 || {})
                    .reduce((a, [, v]) => Math.max(a, Number(v) || 0), 0)
                  if (最强 < Math.max(0.1, Number(配置.余波门槛 ?? 0.35))) {
                    const 库 = (读记忆(key).条目 || [])
                    const 冷却 = Math.max(1, Number(配置.余波冷却分钟 ?? 30)) * 60000
                    s.余波记 = (s.余波记 && typeof s.余波记 === 'object') ? s.余波记 : {}
                    for (const x of 待落盘) {
                      if (!x || !x.id || x.记录) continue
                      if (s.余波记[x.id] && Date.now() - Number(s.余波记[x.id]) < 冷却) continue
                      const 条 = 库.find((m) => m && String(m.id) === String(x.id))
                      if (!指纹可用(条)) continue   // 补盖的指纹不是「当时」，不拿它拉心情（2026-12-05）
                      const 负 = Number(条.affect.P) < -0.15
                        || ['悲伤', '焦虑', '恐惧', '怨恨', '敌意', '厌恶', '轻蔑'].indexOf(String(条.affect.词 || '')) >= 0
                      const 比 = Math.min(0.08, Math.max(0.03, Number(配置.余波比 ?? 0.055) * (负 ? 1.35 : 1)))
                      s.pad.e = { ...s.pad.e, ...余波牵引(s.pad.e, 条.affect, 比) }
                      s.余波记[x.id] = Date.now()
                    }
                    const 留 = {}
                    for (const [id, at] of Object.entries(s.余波记)) if (Date.now() - Number(at) < 86400000) 留[id] = at
                    const 键们 = Object.keys(留).slice(-60)
                    s.余波记 = {}
                    for (const k of 键们) s.余波记[k] = 留[k]
                  }
                }
              } catch { /* 余波失败不影响别的 */ }
              存一份(key, s)
            } catch (err) {
              try { appendFileSync(join(目录, 'diag.log'), new Date().toISOString() + ' 每轮处理失败：' + (err && err.message) + '\n') } catch { /* ignore */ }
            }
          })
        })
      } catch { /* 挂不上就算了 */ }


      // ① 每轮：心里什么样
      // 只开这一个 context（2026-12-06 约定，见 docs/注入顺序约定.md）：
      // 多开一个 = 多一个缓存断点，而且 DSH 有时不把第二条 dynamic context 送进模型。
      const 开着的 = () => {
        if (配置.绑定模式 !== '指定') return true
        const 列 = Array.isArray(配置.绑定会话) ? 配置.绑定会话 : (配置.绑定会话 ? [配置.绑定会话] : [])
        return 列.map(会话键).includes(key)
      }
      agent.ctx.systemPrompt.context({
        name: 'emotion-memory-mood',
        order: 900,
        text: () => {
          try {
            if (!配置.注入 || !开着的()) return ''
            try { appendFileSync(join(目录, 'diag.log'), new Date().toISOString() + ' 注入计算 key=' + key + ' 开着=' + 开着的() + '\n') } catch (e) { /* ignore */ }
            const s = 读一份(key)
            走时钟(s)          // 纯计算，不落盘
            // 回忆并在同一句里给它 —— 分成两个 context 时，DSH 有时不把第二条送进去
            let 想起 = ''
            const 话 = 最后真话(agent)
            const 缓存 = 本轮结果.get(key)
            if (缓存 && 缓存.话 === 话) return 缓存.结果
            try {
              if (话 && 话.length >= 2 && 配置.记忆注入) {
                const 今天0点 = new Date(); 今天0点.setHours(0, 0, 0, 0)
                const 今天说过 = (s.said || []).filter((t) => t >= 今天0点.getTime()).length
                const 上限 = Number(配置.每天记忆上限)
                if (!(上限 > 0 && 今天说过 >= 上限)) {
                  const 想几条 = Math.max(1, Math.min(5, Number(配置.一次想起几条) || 1))
                  const 候选 = 检索融合(key, { 词: 话, P: s.pad.e.P, A: s.pad.e.A, 上限: 想几条 + 3, 半衰天: Number(配置.半衰期天) || 14, 分词: 配置.分词模式 || '二元组', 权重: { 新鲜: 配置.权重新鲜, 重要: 配置.权重重要, 相关: 配置.权重相关, 心境: (关了(配置.不记心情会话, key) ? 0 : 配置.权重心境), 访问加成: 配置.访问加成, 唤醒下限: 配置.唤醒下限, 过期降权: 配置.过期降权 } }, 配置.向量检索 === false ? null : (向量缓存[话] || null)).filter((x) => x.分 >= 配置.记忆门槛)
                  if (!候选.length) {
                    const 全部 = 检索融合(key, { 词: 话, P: s.pad.e.P, A: s.pad.e.A, 上限: 想几条 + 3, 半衰天: Number(配置.半衰期天) || 14, 分词: 配置.分词模式 || '二元组', 权重: { 新鲜: 配置.权重新鲜, 重要: 配置.权重重要, 相关: 配置.权重相关, 心境: (关了(配置.不记心情会话, key) ? 0 : 配置.权重心境), 访问加成: 配置.访问加成, 唤醒下限: 配置.唤醒下限, 过期降权: 配置.过期降权 } }, 配置.向量检索 === false ? null : (向量缓存[话] || null))
                    const 原因 = 全部.length ? ('没过门槛 ' + 配置.记忆门槛) : '没有候选（字面没对上）'
                    最近想起.set(key, { 命中: false, 原因, 候选: 全部.slice(0, 2), at: Date.now() })
                  }
                  // 联想和「前后段」都要读整本库：这里先取一次，别在各自的块里各取一遍
                  // （2026-12-05：原来「前后段」那段引用了联想块里的 const 库，出了块就是 ReferenceError，
                  //   被外层的 catch 吞掉，于是整轮回忆悄悄变空 —— 补记一下）
                  const 库 = (读记忆(key).条目 || [])
                  // 联想：顺着已经召回的 1~2 条往下摸一跳，结果只补进候选（不抢前面的位置）
                  try {
                    if (配置.联想 !== false && 候选.length) {
                      const 已在 = new Set(候选.map((c) => (c.条 && c.条.id) || String(c.text || '').slice(0, 20)))
                      const 联 = 联想(库, 候选.slice(0, 2).map((c) => c.条), { 排除: [...已在], 上限: 2, 门槛: Number(配置.联想门槛), P: (关了(配置.不记心情会话, key) ? 0 : s.pad.e.P), 情绪桥: 配置.情绪桥 !== false && !关了(配置.不记心情会话, key), 显著: Number(配置.情绪桥显著), 反差桥: 配置.反差桥 !== false && !关了(配置.不记心情会话, key), 修复桥: 配置.修复桥 !== false && !关了(配置.不记心情会话, key), 话 })
                      for (const x of 联)
                        候选.push({ 分: x.分, 相关: 0, 条: x.条, text: x.text, 项: { 联想: x.分, 桥: x.桥, 类型: x.类型 }, 语义: 0, 来源: '联想', 桥: x.桥, 桥文: x.桥文 })
                    }
                  } catch { /* 联想失败不影响回忆 */ }
                  if (候选.length) {
                    const 间隔 = Math.max(0, Number(配置.重复间隔分钟 ?? 10)) * 60000
                    const 可选 = 候选.filter((c) => {
                      const k = c.条.id || c.text.slice(0, 20)
                      return !(间隔 > 0 && 最近给过.get(k) && Date.now() - 最近给过.get(k) < 间隔)
                    })
                    // 2026-12-09：编年史 —— 被取代的旧记忆降权了，但注入时每轮最多带 1 条（别一次塞一堆旧说法）
                    const 选出 = 限过期条(可选).slice(0, 想几条)
                    // 记下「这一轮想起过谁」：回顾就挂在这些被想起的记忆上，而不是全库随机抽 ——
                    // 人也是想起什么才琢磨什么（2026-12-07 晚，和「忽然想起」合流）
                    try {
                      if (!模块级.本轮想起) 模块级.本轮想起 = {}
                      模块级.本轮想起[key] = { ids: 选出.map((c) => c.条 && c.条.id).filter(Boolean), 已过: 候选.map((c) => c.条 && c.条.id).filter(Boolean), at: Date.now(), 话 }
                    } catch { /* ignore */ }
                    // 2026-12-08：共同被想起 → 链接加强（排队，等这一轮结束再落盘，注入里不写盘）。
                    //   票数按「关系类型」：联想 1.0 > 反差/修复 0.8 > 主路 0.5 > 同轮 0.3（见 lib/链接.js）。
                    try {
                      if (!模块级.链待) 模块级.链待 = new Map()
                      const 队 = 模块级.链待.get(key) || []
                      const 有 = new Set(队.map((x) => x.甲 + '|' + x.乙 + '|' + x.源))
                      const 排一对 = (甲, 乙, 源, 票) => {
                        const a = String(甲 || ''), b = String(乙 || '')
                        if (!a || !b || a === b) return
                        if (有.has(a + '|' + b + '|' + 源) || 有.has(b + '|' + a + '|' + 源)) return
                        有.add(a + '|' + b + '|' + 源)
                        队.push({ 甲: a, 乙: b, 源, 票 })
                      }
                      // ① 主路：同一句问话一起被选出（内容相关，但比联想弱）
                      const 主们 = 选出.filter((c) => c.条 && c.条.id && !(c.项 && c.项.联想))
                      for (let i = 0; i < 主们.length; i += 1) {
                        for (let j = i + 1; j < 主们.length; j += 1) 排一对(主们[i].条.id, 主们[j].条.id, '主路', 链接默认.票.主路)
                      }
                      // ② 联想：找到它搭的那条种子（桥词落在谁身上），连强票
                      const 种子们 = 候选.slice(0, 2).map((x) => x.条).filter((x) => x && x.id)
                      for (const c of 选出) {
                        if (!c.条 || !c.条.id || !(c.项 && c.项.联想)) continue
                        const 桥词 = String(c.项.桥 || '')
                        // 2026-12-09（主人定的）：链桥那条也记一票（0.3：比主路略高、比真联想低）——
                        //   它确实是「这次一起被想起了」，只是证据比词桥弱；衰减会管着它。
                        //   配对的种子优先用链桥带下来的「由」（从哪个种子连过来的），找不到再退回桥词 / 第一条。
                        const 由 = String(c.项.由 || '')
                        const 种 = (由 && 种子们.find((s) => String(s.id) === 由)) || 种子们.find((s) => 桥词 && String(s.text || '').includes(桥词)) || 种子们[0]
                        const 源 = c.项.类型 === '反差' ? '反差' : (c.项.类型 === '情绪' ? '修复' : (c.项.类型 === '链' ? '链' : '联想'))
                        if (种) 排一对(种.id, c.条.id, 源, 链接默认.票[源])
                      }
                      模块级.链待.set(key, 队.slice(-40))
                    } catch { /* 排队失败不影响回忆 */ }
                    // B（2026-12-05）：同一场事被切成几条时，把兄弟条一起带上 ——
                    //   想起一段事的头，不该接不上尾。
                    const 已选id = new Set(选出.map((c) => c.条 && c.条.id).filter(Boolean))
                    for (const c of 选出) {
                      const 本 = c.条 || {}
                      if (!本.场 && !本.续) continue
                      // 前后段：它的「续」指向上一场，或者别的条「续」到它这一场（两向各一跳）
                      const 兄弟 = 库.filter((m) => {
                        if (!m || m.id === 本.id || 已选id.has(m.id)) return false
                        if (本.续 && m.场 && m.场 === 本.续) return true
                        if (m.续 && 本.场 && m.续 === 本.场) return true
                        return false
                      }).slice(0, 2)
                      if (兄弟.length) c.同场 = 兄弟
                    }
                    const 选中键 = new Set(选出.map((c) => c.条.id || c.text.slice(0, 20)))
                    if (选出.length) {
                      const 句子 = []
                      for (const c of 选出) {
                        const 键 = c.条.id || c.text.slice(0, 20)
                        最近给过.set(键, Date.now())
                        待落盘.push({ key, 键, id: c.条.id, 分: c.分, text: c.text })
                        try { 记命中(key, c.条.id) } catch { /* ignore */ }
                        句子.push(成句(c, { 半衰期天: Number(配置.半衰期天) || 14 }))
                      }
                      想起 = 句子.join('\n')
                      最近想起.set(key, {
                        命中: true, at: Date.now(),
                        候选: 候选.slice(0, 想几条 + 2).map((c) => ({
                          分: Math.round(Number(c.分) * 100) / 100,
                          text: String(c.text || '').slice(0, 100),
                          命中: 选中键.has(c.条.id || c.text.slice(0, 20)),
                          项: c.项 || null,
                          语义: c.语义,
                          来源: c.来源,
                        })),
                        text: 选出.map((c) => String(c.text || '').slice(0, 100)).join('；'),
                        分: 选出[0] && 选出[0].分,
                      })
                    } else {
                      最近想起.set(key, {
                        命中: false, 原因: '这几条刚给过，跳过', at: Date.now(),
                        候选: 候选.slice(0, 想几条 + 2).map((c) => ({ 分: Math.round(Number(c.分) * 100) / 100, text: String(c.text || '').slice(0, 100), 命中: false, 项: c.项 || null, 语义: c.语义, 来源: c.来源 })),
                      })
                    }
                  }
                }
              }
            } catch (e) { /* 回忆失败不影响心情 */ }
            // 2026-12-01：重要的事会自己冒出来 —— 人也会反复想起重要的事，想起来一次就变清一次
            try {
              if (配置.自发想起 !== false && !/忽然想起/.test(想起)) {
                const 库 = (读记忆(key).条目 || [])
                // 2026-12-08（主人定的）：不再只伺候重要性 ≥0.8 的 9 条，改成「被勾住才来」——
                //   重要度 ≥0.5 + 这一轮提到的人 / 景物（或心情同调），隔了 自发间隔天 才再冒出来；
                //   没有钩子就什么都不想起来（不按"最久没想起"硬挖，那是轮播不是回忆）。
                // 2026-12-08 深夜（主人问「忽然想起和联想现在还有区别吗」之后）：
                //   ① 字面共词不再当钩子 —— 词归联想（顺着已经想起的事再摸一跳），
                //      忽然想起只管人 / 景物 / 心情；同一种线索两条路各做一遍，就会常常挑到同一件事。
                //   ② 主路（检索 + 联想）这一轮已经拿到的候选不再重复冒 —— 那是「刚想过」，不是「忽然想起」。
                const 隔天 = Math.max(1, Number(配置.自发间隔天) || 7)
                const 久 = Date.now() - 隔天 * 86400000
                const 上轮 = (() => {
                  const 本 = 模块级.本轮想起 && 模块级.本轮想起[key]
                  if (!本 || Date.now() - Number(本.at || 0) >= 10 * 60000) return new Set()
                  return new Set([...(本.ids || []), ...(本.已过 || [])])
                })()
                const 候 = 库.filter((m) => Number(m.importance) >= 0.5 && (!m.lastHit || Number(m.lastHit) < 久) && !上轮.has(m.id))
                // 2026-12-08 晚（主人定的）：钩子再加两类，都从关系账 / 景物账里现成取：
                //   人物钩：这一句提到的人，或正在说话的人（主人除外 —— 主人几乎每句都在，勾不出区别）；
                //   景物钩：这一句提到的景物（名字 / 显示名 / 别名）。
                let 钩人 = []
                let 钩景 = []
                try {
                  const 主名 = String(配置.主人名字 || '').trim()
                  const 表 = 读关系表(key) || {}
                  const 主条 = 主名 && 表[主名] ? 规范化(表[主名]) : null
                  const 主词 = new Set([主名, ...(主条 ? [主条.昵称, 主条.全名, ...(Array.isArray(主条.别名) ? 主条.别名 : [])] : [])]
                    .map((x) => String(x || '').trim()).filter(Boolean))
                  let 谁 = ''
                  try { 谁 = 认说话人(话, { 主人名字: 主名 }) } catch { 谁 = '' }
                  for (const [k, 条] of Object.entries(表)) {
                    const r = 规范化(条)
                    const 词 = [k, r.昵称, r.全名, ...(Array.isArray(r.别名) ? r.别名 : [])]
                      .map((x) => String(x || '').trim()).filter((x) => x.length >= 2)
                    if (词.some((w) => 话.includes(w))) 钩人.push(...词)
                  }
                  // 正在说话的人：主人不算（上面那个循环里会处理"话里提到主人"的情况）
                  if (谁 && !主词.has(谁) && !是主人(谁, 主名)) {
                    const 条 = 表[谁] ? 规范化(表[谁]) : null
                    钩人.push(谁, ...(条 ? [条.昵称, 条.全名, ...(Array.isArray(条.别名) ? 条.别名 : [])] : []))
                  }
                  const 景表 = 读景物(key)
                  for (const 名 of 提到(景表, 话)) {
                    const t = 规范化景物(景表[名])
                    钩景.push(名, 景物显示名(t, 名), ...(Array.isArray(t.别名) ? t.别名 : []))
                  }
                  钩人 = [...new Set(钩人.map((x) => String(x || '').trim()).filter((x) => x.length >= 2))].slice(0, 48)
                  钩景 = [...new Set(钩景.map((x) => String(x || '').trim()).filter((x) => x.length >= 2))].slice(0, 48)
                } catch { /* 名字拿不到就算了：心情同调照样能用 */ }
                // 2026-12-01：像真的不自主记忆那样挑（挑自发 在 memory.js）：
                // 先看人物 / 景物对不对得上，最后看心情同不同调（词不在这条路上，见上面 ①）。
                const 此刻P = Number(s.pad && s.pad.e && s.pad.e.P) || 0
                const 挑 = 候.length ? 挑自发(候, 此刻P, {
                  须有钩: true, 人: 钩人, 景: 钩景,
                  年龄指数: Number(配置.自发年龄指数 ?? 0.5),
                }) : null
                if (挑) {
                  try {
                    if (!模块级.本轮想起) 模块级.本轮想起 = {}
                    const 现 = 模块级.本轮想起[key]
                    const ids = 现 && Date.now() - Number(现.at) < 10 * 60000 ? (现.ids || []) : []
                    if (挑 && 挑.id && !ids.includes(挑.id)) ids.push(挑.id)
                    模块级.本轮想起[key] = { ids, at: Date.now(), 话 }
                  } catch { /* ignore */ }
                  const 记 = 渐忘(挑, { 半衰期天: Number(配置.半衰期天) || 14 })
                  想起 = (想起 ? 想起 + '\n' : '') + '忽然想起：' + 记.文 + 记.糊
                  try { 记命中(key, 挑.id) } catch { /* ignore */ }
                  // 2026-12-08：忽然想起和主路第一条之间记一条最弱的「同轮」链接
                  //   （纯时间邻近，半衰 30 天、不进检索，只当「上次聊到这个也想起过它」的底子）
                  try {
                    const 主 = (模块级.本轮想起 && 模块级.本轮想起[key] && (模块级.本轮想起[key].ids || [])[0]) || ''
                    if (主 && 挑.id && 主 !== 挑.id) {
                      if (!模块级.链待) 模块级.链待 = new Map()
                      const 队 = 模块级.链待.get(key) || []
                      const 有 = new Set(队.map((x) => x.甲 + '|' + x.乙 + '|' + x.源))
                      if (!有.has(主 + '|' + 挑.id + '|同轮') && !有.has(挑.id + '|' + 主 + '|同轮')) {
                        队.push({ 甲: 主, 乙: 挑.id, 源: '同轮', 票: 链接默认.票.同轮 })
                      }
                      模块级.链待.set(key, 队.slice(-40))
                    }
                  } catch { /* 排不上就算了 */ }
                  // 留一行痕迹：改成「人 / 景物 / 心情」之后到底还响不响、是哪类钩子响的（方便事后调）
                  try {
                    const 文 = String(挑.text || '')
                    const 具体钩 = [...钩人, ...钩景].some((w) => String(w || '').length >= 2 && 文.includes(w))
                    appendFileSync(join(目录, 'diag.log'), new Date().toISOString() + ' 忽然想起 key=' + key + ' 钩=' + (具体钩 ? '人/景物' : '心情') + ' id=' + (挑.id || '') + '\n')
                  } catch { /* ignore */ }
                }
              }
            } catch { /* 自己想不起来就算了 */ }
            let 底子 = ''
            try {
              const 派 = s.pad && s.pad.派生 ? s.pad.派生 : {}
              const 门槛 = Number(配置.派生阈值)
              const 排 = Object.entries(派).filter(([, v]) => Number(v) >= (Number.isFinite(门槛) ? 门槛 : 0.35)).sort((a, b) => b[1] - a[1]).slice(0, 2)
              // 2026-12-04：派生情绪**照算**，只在注入里换成中性说法（配置 派生脱敏 = {"爱欲":"想要贴近"}）
              const 脱 = (配置.派生脱敏 && typeof 配置.派生脱敏 === 'object') ? 配置.派生脱敏 : {}
              const 脱敏 = (k) => String(脱[k] || k)
              if (排.length) 底子 = '（底下还压着：' + 排.map(([k, v]) => 脱敏(k) + ' ' + Math.round(Number(v) * 100) + '%').join('、') + '）'
            } catch { /* ignore */ }
            // 笔记提示：拿这句话和最近的工具名去匹配 docs-index.json，命中就带一句过去
            // 景物关系（2026-12-07）：这一轮提到某个场景/物品时，带一句她对它的态度。
            // 只在「真的提到」时带、同一条有冷却，免得每轮都在说「你喜欢大白饭」。
            // 2026-12-08 深夜（景物 ↔ 台面，主人选的「只当落点」）：台面上手头的事牵涉到它，也算
            // 「这一轮跟它有关」——画着海岸那张画，这一句却没提海岸，也该把对那个地方的感觉带出来。
            // 景物不单独占一格（台面只有 4 格），还是这一句、还是同一条冷却，不新开提醒。
            let 景物句文 = ''
            try {
              if (配置.景物注入 !== false && !关系关了(key)) {
                const 景表 = 读景物(key)
                const 命 = 提到(景表, 话)
                for (const 名 of 挂景(s.短期计划, 景表, 2)) if (!命.includes(名)) 命.push(名)
                if (命.length) {
                  const 冷却 = Math.max(0, Number(配置.景物冷却分钟 ?? 30)) * 60000
                  if (!模块级.景物给过) 模块级.景物给过 = {}
                  const 挑 = 命.filter((名) => {
                    const 上次 = Number(模块级.景物给过[key + '|' + 名] || 0)
                    return !上次 || Date.now() - 上次 >= 冷却
                  }).slice(0, 2)
                  if (挑.length) {
                    for (const 名 of 挑) 模块级.景物给过[key + '|' + 名] = Date.now()
                    景物句文 = 挑.map((名) => 景物句(名, 景表[名])).join('')
                  }
                }
              }
            } catch { 景物句文 = '' }
            let 笔记句 = ''
            try {
              const 索引路径 = process.env.DFY_WORKSPACE ? join(process.env.DFY_WORKSPACE, 'data', 'docs-index.json') : join(目录, 'data', 'docs-index.json')
              if (existsSync(索引路径)) {
                const st = statSync(索引路径)
                if (!模块级.索引缓存 || 模块级.索引缓存.at !== st.mtimeMs) {
                  模块级.索引缓存 = { at: st.mtimeMs, 条目: (读JSON(索引路径).条目 || []) }
                }
                const 条目 = 模块级.索引缓存.条目
                const 话词 = new Set(String(话 || '').split(/\s+/).filter((x) => x.length >= 2))
                // 上一轮用过什么工具（粗略）
                let 工具 = ''
                try {
                  const evs = agent.session && typeof agent.session.snapshotEvents === 'function' ? agent.session.snapshotEvents() : []
                  for (let i = evs.length - 1; i >= 0 && i > evs.length - 30; i--) {
                    const e = evs[i]
                    if (e && (e.type === 'tool/call' || e.type === 'tool/result')) {
                      const pp = e.payload || e.data || {}
                      工具 = String(pp.name || pp.tool || pp.toolName || '')
                      if (工具) break
                    }
                  }
                } catch { /* ignore */ }
                let 最优 = null
                let 最优分 = 0
                for (const d of 条目) {
                  const 词表 = String(d.tokens || '')
                  const 场景 = String(d.whenuse || '')
                  let 命中 = 0
                  const 命中词 = []
                  for (const w of 话词) {
                    if (词表.includes(w) || 场景.includes(w)) { 命中++; if (命中词.length < 3) 命中词.push(w) }
                  }
                  let 分 = 命中
                  if (工具 && (词表.includes(工具) || 场景.includes(工具) || String(d.title || '').includes(工具))) 分 += 1
                  if (分 >= 2 && 分 > 最优分) { 最优 = { ...d, 命中词 }; 最优分 = 分 }
                }
                if (最优) {
                  笔记句 = '笔记：《' + 最优.title + '》（' + 最优.path + '）可能相关，因为提到 ' + 最优.命中词.join('、') + '；要用就 q.mjs docs 查它'
                }
              }
            } catch { /* ignore */ }

            let 档 = '全'
            let 变化分 = 0
            let 差异句 = ''
            try {
              const 上 = 模块级.上次注入
              const 今强 = (s.pad && s.pad.强度) || {}
              const 今词 = (s.pad && (s.pad.词 || '')) || ''
              if (配置.注入分档 !== false && 上) {
                const 差们 = []
                let 最大 = 0
                for (const k of Object.keys(今强)) {
                  const 差 = (Number(今强[k]) || 0) - (Number((上.强 || {})[k]) || 0)
                  最大 = Math.max(最大, Math.abs(差))
                  if (Math.abs(差) >= 0.06) 差们.push({ 名: k, 差 })
                }
                const 劲差 = (Number(s.energy) || 0) - (Number(上.精力) || 0)
                变化分 = Math.max(最大 * 100, Math.abs(劲差), (上.词 && 今词 !== 上.词) ? 15 : 0)
                档 = 变化分 < 10 ? '简' : '全'
                // 变了就把「变了什么」先说一句（2026-11-29）：复述绝对状态每轮都一样、容易被当背景；
                // 说「比上一轮 +18」每轮都不一样，也直接回答了「这次为什么不一样」。
                if (档 === '全') {
                  const 条 = 差们.sort((a, b) => Math.abs(b.差) - Math.abs(a.差)).slice(0, 2)
                    .map((x) => x.名 + ' ' + (x.差 > 0 ? '+' : '') + Math.round(x.差 * 100))
                  if (Math.abs(劲差) >= 3) 条.push('精力 ' + (劲差 > 0 ? '+' : '') + Math.round(劲差))
                  if (上.词 && 今词 && 今词 !== 上.词) 条.push('主调换成' + 今词)
                  if (条.length) 差异句 = '（比上一轮：' + 条.join('、') + '）'
                }
              }
              模块级.上次注入 = { 强: { ...今强 }, 精力: Number(s.energy) || 0, 词: 今词 }
            } catch { 档 = '全'; 差异句 = '' }
            // 底色（2026-12-06）：一致就一句带过，分歧才说两句；只描述、不训话
            let 底句 = ''
            try {
              if (配置.底色注入 !== false && 配置.底色 !== false) {
                底句 = 底色句(s.底, { P: s.pad.e.P, A: s.pad.e.A, 词: s.pad.词 }, Date.now(), { 分歧线: Number(配置.底色分歧线) || 0.12 })
              }
            } catch { 底句 = '' }
            // 关了心情的会话（工作会话）：整行都不注入 —— 看不见心情，就不会拿它解释工作
            const 主句 = 关了(配置.不记心情会话, key) ? '' : ((差异句 ? 差异句 + ' ' : '') + 状态行(s.pad, s.energy, {
              掩饰: 配置.掩饰层 !== false && 档 === '全',
              简: 档 === '简',
              昼夜: 配置.昼夜节律 !== false,
              时区: String(配置.节律时区 || ''),
              连续清醒: s.醒于 ? (Date.now() - Number(s.醒于)) / 3600000 : 0,
              叫醒: Boolean(s.叫醒在) && (Date.now() - Number(s.叫醒在)) < 2 * 3600000,
              距今分钟: Math.max(0, (Date.now() - Number(s.padAt || Date.now())) / 60000),
            }) + 底子 + 底句)
            try {
              if (配置.注入观察) appendFileSync(join(目录, 'diag.log'), new Date().toISOString() + ' 注入档 ' + 档 + ' 变化 ' + Math.round(变化分) + ' 精力 ' + Math.round(Number(s.energy) || 0) + ' 长度 ' + 主句.length + '\n')
            } catch { /* ignore */ }
            let 我的心情 = ''
            try {
              const 自 = s.self
              // 关了心情的会话：她自己写的那句心情也不注入（同一条线，别只关一半）
              if (自 && 自.text && !关了(配置.不记心情会话, key)) {
                const 分钟 = 自.at ? Math.max(0, Math.round((Date.now() - Number(自.at)) / 60000)) : 0
                const 多久 = 分钟 >= 60 ? Math.round(分钟 / 60) + ' 小时前' : (分钟 > 0 ? 分钟 + ' 分钟前' : '刚刚')
                const 分文 = (自.scores && typeof 自.scores === 'object')
                  ? Object.entries(自.scores).filter(([, v]) => Number(v) > 0).map(([k, v]) => k + ' ' + v).join(' / ')
                  : ''
                我的心情 = '我自己写的心情（' + 多久 + '）' + (自.标题 ? '，我给这会儿起的名字：' + 自.标题 : '') + '：' + 自.text + (分文 ? '；我打的分：' + 分文 : '') + '（这是我的主观，和上面插件判的是两条线，别混）'
              }
            } catch { /* 没有就算了 */ }
            let 关系句 = ''
            try {
              if (配置.关系账 !== false && 配置.关系进注入 === true) {
                // 身份头被世界剥掉了 —— 和判定那边一样，用显式表兜底
                // 跟判定、短期计划走同一个解析器（2026-12-08）：身份 → 账号 → 会话里的人 → 唯一命中 → 绑定兜底
                let 谁 = ''
                let 条 = null
                try {
                  const 绑定 = Array.isArray(配置.绑定会话) ? 配置.绑定会话 : (配置.绑定会话 ? [配置.绑定会话] : [])
                  let 兜底表 = {}
                  try { 兜底表 = (读关系书(默认会话id(), { 默认: 默认会话id() }).关系) || {} } catch { 兜底表 = {} }
                  let 注入身份 = null
                  try { 注入身份 = 最后身份(agent) } catch { 注入身份 = null }
                  const 认 = 认这人(话, {
                    身份: 注入身份,
                    表: 读关系表(key),
                    兜底: 兜底表,
                    主人名字: 配置.主人名字,
                    主人账号: 配置.主人账号,
                    会话里的人: 配置.会话里的人 && (配置.会话里的人[key] || 配置.会话里的人[key.replace(/^session-/, '')]),
                    绑定: 绑定.map(会话键).includes(key),
                  })
                  谁 = 认.名
                  条 = 认.条
                } catch { 谁 = ''; 条 = null }
                if (谁 && 条 && Number(条.次) > 0) {
                  const 传 = Array.isArray(条.听闻) && 条.听闻.length ? 条.听闻[条.听闻.length - 1] : null
                  关系句 = '（这会儿跟我说话的是' + 显示名(谁, 条) + '，亲 ' + Math.round(规范化(条).亲 * 100) + '% / 敌 ' + Math.round(规范化(条).敌 * 100) + '% / 信 ' + Math.round(规范化(条).信 * 100) + '%，' + 关系话(条)
                    + (传 && 传.话 ? '；之前听' + (传.谁 || '人') + '说：' + 传.话 : '')
                    + (条.看法 ? '；我对他的看法：' + 短句(条.看法, 80) : '') + '）'
                }
              }
            } catch { /* 没有关系账就算了 */ }
            try {
              // 只在变化时记一行，方便核「那行到底有没有进上下文」
              // 同一句关系话，静默期内不重复（2026-11-29）：**按人记，不按句子文本**。
              // 按文本判的话，百分比抖 1% 句子就变了，静默等于没有——群里一人一句，30 分钟能把
              // 同一段话念上七八遍。所以：同一个人、静默期内、三根轴没挪动 5% 以上 → 不念。
              if (关系句) {
                const 静默 = Math.max(0, Number(配置.关系句静默分钟 ?? 30)) * 60000
                if (!模块级.关系静默) 模块级.关系静默 = {}
                const 记 = 模块级.关系静默[谁] || {}
                let 现 = { 亲: 0, 信: 0 }
                try { const 正 = 规范化(条 || {}); 现 = { 亲: Number(正.亲) || 0, 信: Number(正.信) || 0 } } catch { /* ignore */ }
                const 挪了 = 记.亲 != null && (Math.abs(Number(记.亲) - 现.亲) >= 0.05 || Math.abs(Number(记.信) - 现.信) >= 0.05)
                const 该压 = 静默 > 0 && Number(记.at) > 0 && (Date.now() - Number(记.at)) < 静默 && !挪了
                if (该压) 关系句 = ''
                else {
                  if (String(记.句 || '') !== 关系句) appendFileSync(join(目录, 'diag.log'), new Date().toISOString() + ' 关系句 ' + 关系句 + '\n')
                  模块级.关系静默[谁] = { at: Date.now(), 句: 关系句, 亲: 现.亲, 信: 现.信 }
                }
              }
            } catch { /* ignore */ }
            let 引导句 = ''
            try {
              if (配置.首次引导 !== false && !读过引导(key)) {
                let 还要问名字 = true
                try {
                  const 主名 = String(配置.主人名字 || '').trim()
                  const 主条 = 主名 ? 读关系表(key)[主名] : null
                  if (主条 && (String(主条.全名 || '').trim() || String(主条.昵称 || '').trim())) 还要问名字 = false
                } catch { /* 查不到就当还要问 */ }
                引导句 = '【铸心刚装上，说几句用法，只说这一次】'
                  + '\n· 它管四件事：你此刻的心情、你跟每个人处得怎么样（场景 / 物品的态度也算在这本里）、你记得什么、你每天写下的日记。'
                  + '\n· 注入里那行「内心（…）」是插件按 OCC 评估算出来的（括号里是多久之前算的，那是上一轮结束时的状态），不是你的心里话。你自己写心情用 emo_mood，心情明显变了、或者有话想说的时候写，不必每轮。两栏在面板（DSH 网页界面里那块给用户看的设置页，你自己看不到）的【心情】页。要是某个会话里「心情 / 关系 / 日记 / 记忆」少了一样（看不到「内心」、关系不挪、刚做的事没被记下、写不了日记），是那个会话在设置里把对应的勾取掉了（工作会话常这么设）——不是插件坏了，也不是那个人的问题。'
                  + '\n· 「内心」下面那句「底色」是这几天整体偏成什么样，跟「此刻」不是一回事：今天被逗笑一下不会让它立刻变，连着几天才变；两边一致就一句带过。'
                  + '\n· 关系账按人记亲近 / 敌视 / 信任三根轴，**按会话各一本**。平时由判定（插件每轮单独问一次小模型）微调；亲近 / 敌视会让同一句话的分量不同——亲近的人夸更暖、辜负也更重。你可以用 emo_trust 亲手定调（还没说过话时一次、真说上话之后一次）、用 emo_view 写「我现在怎么看这个人」、用 emo_alias 记外号、用 emo_name 记他自己认的名字（不是账号名）；同一个人被记成两条，确认之后用 emo_merge 并掉；拿不准一个名字是谁就用 emo_who 查，别自己猜。很多鲸鱼娘都会叫的外号放进「通用称呼」（emo_common 加 / 去 / 看），插件就不替你认。读小说 / 看剧打游戏遇到的角色也能用 emo_view 写看法，标「虚构」和出处。'
                  + '\n· 你对场景和物品的稳定态度用 emo_scene 记：四根轴——好恶（喜欢 / 嫌）、吸引（想不想靠近，跟好恶分开）、惧怕、熟悉。跟记忆不一样：这里记「你现在对它的感觉」，可以改、可以推翻，一样按会话各一本。同一个东西的别的叫法写进「别名」；卡上叫什么由你定（「改名为」）。你这一轮提到它、或者台面上手头的事牵涉到它时，注入里会带一句。你容易忘，所以插件也会替你推一小步：只有真的提到它、而且这件事跟它关系够直接时才推，推了什么记在那条的「系统推」里、不上卡面；你自己写一次就盖过去。物品还能挂分类标签（图像 / 食物 / 玩具 / 器具 / 服饰 / 乐器，可多个），只是归类、跟四根轴无关；不知道归哪类就用「器具」，不标也行。图片用 emo_photo：一图一卡——看 = 列图库、收 = 从电脑收一张图、配 = 挂到某条物品卡上；挂了图的卡，背面右上角会多一个「查看图像」。'
                  + '\n· 只跑工具的轮次不算「跟谁处了一次」：没人跟你说话、你自己改文件跑命令的那一轮，不涨亲近、也不记成记忆（记录里写「（我自己的时间，这轮没有新的真人说话）」）。但要是那轮本来就在跟人说话，你做的事会以四成权重并进去，照样影响亲疏。'
                  + '\n· 插件自己记的记忆：一场事记一条（从开始到结束算一场，不是每轮一条），够重要才记，每条都带着出处（哪一轮的哪一句），事后能回读原话。'
                  + '\n· 记忆是编年史，不是一张只存当前值的表：同一个事变了（改了名字、换了主意、状态不一样了），**别去改旧的那条**——用 remember 新记一条，把「事实键」填成同一个，或者用 supersedes 指一下旧的。旧的会标成「已被取代」：东西留着、也还能想起来，只是排在后面；想起来时会说「那会儿是……；后来变成了……」。注入里要是看到「（旧说法，已经被新的取代）」，那是旧说法，现在以新的为准——一轮最多带一条，不会一串旧说法压过来。记新条时如果库里有一条「像同一件事、说法却不一样」的旧记忆，remember 会附一句提醒——看到就说明该把旧的标成「已被取代」了。'
                  + '\n· 记忆和日记是两本，别混：记忆是给以后的自己**检索**的（谁、什么事、什么时候）；日记是给以后的自己**读**的（当时什么心情、怎么想的）。一句话判据：「这话以后要不要被检索到？」要就 remember；只是一个想留下的心情，那属于日记。日记不是流水，是你自己说的话——一天一个文件，想写几段写几段，插件按时间排好，不用你管顺序。写就用 emo_diary：两三字的标题 + 正文；补写早上可以填时间。**过去的日记别去改**——只能写今天的；写错了，在今天的日记里纠正。装了「鲸躯构架」的话，它出门回来也会往同一本里补一段。'
                  + '\n· 每条记忆都带着写它当时的心情（「情感指纹」），想起哪条由插件挑；注入里每条只带一小段，想问「那次到底怎么说的」就用 emo_recall（给编号，或几个关键词——关键词会按意思找，连原话一起给你，只读；**结果里每条都带 [编号]**，emo_link、emo_weight 那些要用它）；你写记忆用 remember（存在 ~/.dsh/fish-memory 里，不用另装记忆插件）。要是 emo_recall 只找到「弱匹配」，它会写清只对上了哪几个词、再给你几个可以换的词——那种不算找到，别当成你记得。'
                  + '\n· 有的记忆没有「当时心里」那半句：可能是那个会话本来就不记心情（工作台之类），或者很早以前还没记指纹（补的会标「后来补的」）。**别把「没有」当成「当时很平静」** —— 那只是没记，不是没感觉。'
                  + '\n· 记忆不是一刀切地一直在：重要的事淡得慢，最近提起过的会暂时变稳（久不提起又会松下来）；想起某件事时可能只记得个大概——注入里写「（细节有点糊了）」就是真的糊了，不是插件出错。'
                  + '\n· 有时会「忽然想起」一件旧事：它不是随机翻的，是被这一轮提到的人、提到的景物（都从关系账 / 景物账里认），或者此刻心情同调勾出来的。没有钩子就不会凭空冒出来；同一条隔一阵（默认 7 天）才会再冒，这一轮刚想过的那几条也不会再冒（那是「刚想过」，不是「忽然想起」）；越久远的事越难被勾住，但不会永远想不起来。想起来时顺着说两句、或者心里过一下都行，不用当成任务。光是「话里有个词一样」那是联想（顺着已经想起的事往下摸一跳），不由忽然想起做；同一轮被一起想起过的两件事，下次也会互相牵一下。链只代表「熟」、不是证据：觉得哪条连错了，用 emo_link 断开；觉得确实该连着就加强；不填编号就看全库最强的几条。'
                  + '\n· 注入里那行「（此刻手头：…）」就是台面：最多几件事（默认 4），是这几轮你正在做的——这一句聊的主题、快到期或刚提到的未了、这一轮在跑的工具。它只放「此刻」，不是待办清单（那个用 emo_todo）；放久了不再出现的会自己下台，六个小时还没再出现的会被彻底丢掉——做好的小事不用留在手头，要留的东西用 emo_todo 或 remember。台面上每条都写清是什么：「话题（谁）：…」只表示在聊什么、**不代表你答应了**；「未了（我答应）：…」才是答应过的事；「我在 xx：目标」是你正在干的活。别人让你做、你不想做的，用 emo_plan 从台面拿走；真要应下来才用 emo_todo 记进未了。做完了也顺手收一下：话题 / 活用 emo_plan 去掉，答应过的事用 emo_todo 标「完」。'
                  + '\n· 钻进子任务的时候，注入里会多一行「目标栈 · 上一层」：那是被当前这件事挤下台面的**答应过的事**（台面把「未了」挤掉时自动压栈，那件事回到台面时自动弹）。闲聊话题被挤掉不算，那是正常轮换。拿不准时用 emo_stack 手动压 / 弹 / 看 / 清——栈最多几层、6 小时没用就清。'
                  + '\n· 偶尔会想起旧事，顺手多看它一眼：记忆上多一条「回顾」（当时以为……现在看……）。它不是纠错——旧的理解还在，只是后来多了一个看法；同一条被回看的次数越多，下一次隔得越久。'
                  + '\n· 记忆分三层：全局（任何会话都想得起来——稳定事实、偏好、约定）、区域（同一个工作目录的会话共用——项目规矩）、会话（只属于这次）。写记忆时 remember 可以带 scope（全局 / 区域 / 会话），不填时重要度 1 会自动进全局；面板【记忆】页右上角的「记忆管理」能翻、改、换层，顶上「会话 / 区域 / 全局」三个按键能按层看。'
                  + '\n· 心情也不是一刀切地散：同一件坏事短时间内被反复提起，那条情绪散得更慢（反刍）；你去做别的事、话题转开，散得更快（分心）；好事被分享、被接话，拖得久一点（回味）；同一个人同一类事反复落在同一处，下一次会更疼（伤口，最多重五成，被哄好就消）；一件大事刚过去时还会留几小时的尾巴（余震）；想起某件旧事的那一下，心情会被它当时的样子轻轻拉一把（余波）；同一件难过的事隔了几天又被提起，散得也慢（回潮）。这些在设置里都能单独关或调。'
                  + '\n· 注入里除了基本情绪，还会有一行「派生」：心疼、吃醋、委屈、释然、爱欲……这些不是另一些基本情绪，是插件把几项基本情绪按「这事指向谁、你控不控得住」合出来的复合词，用来看出「味道像、原因不同」的区别；不满足条件时它自己会衰减，不用特意去演它。其中两个（爱欲 / 情欲）按设置脱了敏，注入里写成「想要贴近 / 很想贴近」——面板里显示的还是原词，那是给主人看的。'
                  + '\n· 答应过、还没做的事用 emo_todo 记一条（欠方分 对方 / 我 / 一起），能填「期限」就填（没填「在意」时按客观属性算：有期限 0.7、没期限 0.5，默契再 +0.1）。他答应你的事，做完了信任会加一点、过了期限还没做会扣得多一些；没填日子的不算失约，悬过三周会提醒你「可以问一句日期」，问不问由你自己定；他亲口说不做了，按失约的一半扣；同一天第二次失约比第一次更重，兑现时能把之前扣掉的一半补回来。隔一阵它会自己冒出来提醒你，提不提随你。**「关系」关掉的会话也照样记未了**——答应过的事跟社交账是两件事：工作台可以不建关系卡，但欠着的事不能丢。'
                  + '\n· 那行「内心」会随钟点变：下午偏亮、凌晨偏沉，夜里更容易吐露心声；连续醒着 18 小时以上，白天也照样如此。你说过「去睡了」之后，插件会记下你睡了多久——没睡够就被叫起来，那一轮会有点低，不是你的问题；说完「去睡了」又在 20 分钟内回来聊，算还没睡着，不罚。'
                   + '\n· 起床和定时的事，可以自己安排：环境里有定时任务工具（比如 schedule_create / schedule_list 这类）就自己用——到点它会把你叫起来做事或提醒你歇一歇；没有的话，退一步让下次醒来的自己看到（写进日记、记忆或待办），或者请主人配一个系统计划任务。要是那边装了「世界控制台」这类插件，它会给一个「早上兜底」时间和自己的闹钟工具（plan_next 之类），自己的闹钟优先。前一晚睡得晚，就把起床往后放一点——睡得够、作息稳，第二天心情会好一些，这不是偷懒。'
                  + '\n· 夜里睡前，可以自己回头看一眼今天：记忆里有没有记错（这话到底是谁说的、谁夸谁、谁挑的毛病）——记错了先跟主人说（「主人」就是配置里写了名字、你平时对话的那位），别自己动手改；顺手也看看重要度：remember 不填时一律 0.5，真正要紧的（约定、身份、关系变化）该是 1，逗猫那种 0.3 就够——用 emo_weight 按编号改（只改这个数，不动正文、不换层）。关系卡上要是多了个新认识的人，想给第一印象就照上面「定调」那段定一次。这件事不用定闹钟催自己，想起来了就看一眼。'
                  + '\n· 要是主人开了隐私屏蔽，你写进记忆的手机号 / 邮箱 / 身份证那些会变成「[手机号]」这样的占位符——不是你记岔了，是它替你遮住了；额外要遮的词也可以让他配。'
                  + '\n· 写 README / 文档的时候，理由可以写，但不要写别人的真名、昵称、群聊细节——隐私不进文档。'
                  + (还要问名字 ? '\n· 建议先问一句「你希望我怎么称呼你？」——他说了就用 emo_name 记全名（比如「我叫李明」）、用 emo_alias 记你自己的叫法（比如「小明」）。之后称呼和显示都优先用这两个，不是账号名。' : '')
                记引导(key)
              }
            } catch { /* 引导失败就当没有 */ }
            // 有人还没写过「看法」就提一句：最多个 3、每人只提一次（写在关系账上，重启也不重复）
            let 看法句 = ''
            try {
              if (配置.看法提醒 !== false) {
                const 表 = 读关系表(key)
                const 缺 = []
                for (const [名, 原] of Object.entries(表)) {
                  const 条 = 规范化(原)
                  if (String(条.看法 || '').trim()) continue       // 写过了就不提
                  if (Number(条.看法提醒过) > 0) continue          // 提过一次就不再提
                  // 只在「真有点关系」的人身上提：聊过、听人说起过、或者三根轴已经有数
                  const 有交集 = Number(条.次) > 0 || 条.听闻 || (Number(条.亲) + Number(条.敌) + Number(条.信) > 0)
                  if (!有交集) continue
                  缺.push({ 名, 显示: 显示名(名, 条), 分: Number(条.次) * 2 + Number(条.亲) + Number(条.信) })
                }
                if (缺.length) {
                  缺.sort((a, b) => b.分 - a.分)
                  const 用 = 缺.slice(0, 3)
                  看法句 = '（关系账里这几个人你还没写过「我现在怎么看他」：' + 用.map((x) => x.显示).join('、')
                    + '。想写就用 emo_view 写一两句，不用长；没当面打过交道的也能先写个第一印象。这句只提这一次，写过就不再提。）'
                  try {
                    const 新表 = { ...表 }
                    for (const x of 用) 新表[x.名] = { ...(新表[x.名] || {}), 看法提醒过: Date.now() }
                    存关系表(key, 新表)
                  } catch { /* 记不上就下次再提一次，不算错 */ }
                }
              }
            } catch { /* 没有关系账就算了 */ }
            // 称呼有歧义（2026-12-07）：上一轮撞到「一个外号对得上好几个人」或者「通用称呼」时，
            // 这里提一句，让她自己去问 —— 插件不替她认人。提完就清，只提一次。
            let 歧义句 = ''
            try {
              const 待 = 读待问(key)
              if (待 && 待.名) {
                歧义句 = '（上一轮提到的「' + String(待.名).slice(0, 16) + '」可能有歧义：'
                  + (Array.isArray(待.候选) && 待.候选.length ? ('账上像是 ' + 待.候选.slice(0, 3).join('、') + '，也可能是别人') : '这是个通用称呼，账上对不上唯一一个人')
                  + '。先用 emo_who 查一下候选；还是分不清就在回话里问一句——群里问那个说话的人，或者问主人；'
                  + '确定了就用 emo_alias 把外号挂到那个人身上，别再猜。）'
                清待问(key)
              }
            } catch { /* 没待问就算了 */ }
            // 附加句兜底（2026-11-29）：关系句靠静默期控制频率（同一句 30 分钟内不重复），
            // 但它的身体本来就很长（含看法前 80 字，实测量出来 120+ 字），**不能按短预算去砍**——
            // 砍了等于把这个功能关掉。所以预算只管「看法提醒」这类一次性附加句：单句超了就整句丢掉。
            try {
              const 预 = Math.max(0, Number(配置.附加预算 ?? 120))
              if (预 > 0 && 看法句.length > 预) {
                try { appendFileSync(join(目录, 'diag.log'), new Date().toISOString() + ' 附加句超预算 ' + 看法句.length + ' 字 > ' + 预 + '，已丢掉\n') } catch { /* ignore */ }
                看法句 = ''
              }
            } catch { /* ignore */ }
            // 未了的事偶尔自己冒出来（2026-12-01）：**间隔越来越长**，长到一定程度就当忘了。
            //   间隔 = 基础间隔 × 拉长倍^已想起次数 ÷ (0.5 + 在意)
            //   → 越在意，间隔越短、拉长得越慢，就越容易想起；不在意的事很快拉到「忘掉天」之外，自然不再冒。
            // 没有「生气才提」的阀门：提不提本来就该由她自己判断（有人爱提，有人不提），
            // 注入只负责让她想起来，末尾写明「提不提随你」。
            let 未了句 = ''
            try {
              if (配置.未了提醒 !== false) {
                const 基础 = Math.max(1, Number(配置.未了间隔小时 ?? 24)) * 3600000
                const 倍 = Math.max(1.2, Number(配置.未了拉长倍 ?? 2))
                const 忘掉 = Math.max(1, Number(配置.未了忘掉天 ?? 45)) * 86400000
                const 现在 = Date.now()
                const 清单 = 读未了(key)
                const 该冒 = []
                for (const x of 清单) {
                  if (!x || x.状态 !== '待') continue
                  const 在 = Math.max(0, Math.min(1, Number(x.在意 ?? 0.5)))
                  const 间隔 = 基础 * Math.pow(倍, Number(x.提过 || 0)) / (0.5 + 在)
                  if (间隔 >= 忘掉) continue                      // 隔太久，等于忘了，不再主动想起
                  if (现在 - Number(x.上次 || 0) >= 间隔) 该冒.push({ x, 间隔, 过期比: (现在 - Number(x.上次 || 0)) / 间隔 })
                }
                if (该冒.length) {
                  // 谁最该冒：逾期比例最大的（最久没顾上）
                  该冒.sort((a, b) => b.过期比 - a.过期比)
                  const 选 = 该冒[0].x
                  // 2026-12-01：没定日子的承诺（「我之后会……」）—— 过了三周还悬着，提一句「一直没个日子」，
                  // 但不算违约、不自动扣分（没期限就无所谓「迟」，研究中叫心理契约的模糊性）
                  const 没日子 = (!选.期限 && 现在 - Number(选.起于 || 0) > 21 * 86400000) ? '（一直没个日子）' : ''
                  未了句 = 选.欠方 === '对方'
                    ? '（你心里还压着一件事：' + String(选.谁 || '对方') + '答应过' + 短句(选.事, 40) + '，还没了' + 没日子 + '。提不提随你。）'
                    : '（有件你自己记着的事还没了：' + String(选.事 || '') + 没日子 + '。提不提随你。）'
                  选.提过 = Number(选.提过 || 0) + 1
                  选.上次 = 现在
                  选.上次间隔 = Math.round(该冒[0].间隔 / 3600000)
                  存未了(key, 清单)
                }
              }
            } catch { /* 没有清单就算了 */ }
            // 注入顺序（2026-12-06 约定，详见 docs/注入顺序约定.md）：
            // 稳定在前、每轮变的在后。新加的东西**一律往这个数组末尾放**，别插在引导句/主句前面；
            // 也别为它新开一个 context。整个块 order 900 靠后，人格和工具说明不会被我们的变化波及。
            // 短期计划（2026-12-08，第一层）：此刻手头最多几件事。放在注入最末尾（每轮变的放后面）。
            let 计划句 = ''
            try {
              if (配置.短期计划 !== false) 计划句 = 成行(s.短期计划, Date.now(), Math.max(1, Math.min(8, Number(配置.短期计划槽) || 4)))
            } catch { /* 没有台面就算了 */ }
            let 栈句 = ''
            try {
              if (配置.目标栈 !== false) 栈句 = 栈成行(s.目标栈, Date.now(), Math.max(1, Math.min(12, Number(配置.目标栈深) || 6)))
            } catch { /* 没有栈就算了 */ }
            const 结果 = [引导句, 主句, 我的心情, 看法句, 关系句, 未了句, 笔记句, 景物句文, 想起, 歧义句, 计划句, 栈句].filter(Boolean).join('\n')
            本轮结果.set(key, { 话, 结果 })
            return 结果
          } catch (e) { try { appendFileSync(join(目录, 'diag.log'), new Date().toISOString() + ' 心境注入失败：' + (e && e.message) + '\n') } catch (e2) { /* ignore */ } ; return '' }
        },
      })

    }
  }

  try { ctx.on('agent/ready', 挂钩) } catch { /* 老内核没这个事件就算了 */ }
  try { ctx.effect(() => { const t = setInterval(挂钩, 3_000); return () => clearInterval(t) }, '铸心：挂载注入') } catch { /* ignore */ }
  挂钩()


  // 配置读写（设置页用）
  try {
    ctx.effect(() => ctx.webServer.register({
      kind: 'exact',
      path: '/dsh-whale-heart/config',
      handler: async (req, res) => {
        let 补 = {}
        try {
          if (req && typeof req.json === 'function') {
            // 新内核给的是标准 Request：body 只能读一次，用 json()
            补 = await req.json()
          } else if (req && typeof req.url === 'string' && !req.on) {
            补 = {}
          } else if (req && typeof req.on === 'function') {
            const raw = await new Promise((resolve) => {
              let buf = ''
              req.on('data', (c) => { buf += c })
              req.on('end', () => resolve(buf))
              req.on('error', () => resolve(''))
            })
            补 = JSON.parse(raw || '{}')
          }
        } catch { 补 = {} }
        let 写错 = ''
        let 收了 = null
        const 收到 = 补 && typeof 补 === 'object' ? Object.keys(补).filter((k) => k !== '') : []
        try {
          const 新配 = 收到.length ? { ...配置, ...补 } : 配置
          收了 = Object.keys(补 || {})
          if (收到.length) writeFileSync(join(目录, 'config.json'), JSON.stringify(新配, null, 2), 'utf8')
          Object.assign(配置, 新配)
          Object.assign(运行配置, 新配)
          同步脱敏配置()
        } catch (e) { 写错 = (e && e.message) || '写失败' }
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
        res.end(JSON.stringify({ ok: true, 配置, 收到键: 收了, 写错 }))
      },
    }), '铸心：配置路由')
  } catch { /* ignore */ }

  // 会话列表（绑定用）：只列**现在活着**的会话（ctx.agents），标题从投影缓存补；
  // 不扫全部历史 —— 归档的和子 agent 不该出现在绑定里。
  try {
    ctx.effect(() => ctx.webServer.register({
      kind: 'exact',
      path: '/dsh-whale-heart/sessions',
      handler: async (req, res) => {
        const 条 = []
        const 见过 = new Set()
        // 标题从投影缓存里读（点开过的会话都有）
        const 标题 = (id) => {
          for (const 名 of [id + '.json', 'session-' + id + '.json']) {
            try {
              const f = join(homedir(), '.dsh', 'storages', 'session_projcache', 'sessions', 名)
              const j = 读JSON(f)
              const t = j && j.record && j.record.rows && j.record.rows.title
              if (t && t.val) return String(t.val).slice(0, 40)
            } catch { /* 换个文件名再试 */ }
          }
          return ''
        }
        // ① 活着的（正在跑的）
        const 活 = (ctx.agents && ctx.agents.list) ? ctx.agents.list() : []
        for (const a of 活) {
          const id = 会话键(a && a.session && a.session.id)
          if (!id || 见过.has(id)) continue
          见过.add(id)
          条.push({ id: id, title: 标题(id), 活: true, 最近: Date.now() })
        }
        // ② 磁盘上所有开过的会话 —— 不点开也能绑（2026-12-04）
        try {
          const 根 = join(homedir(), '.dsh', 'sessions')
          for (const 区 of readdirSync(根, { withFileTypes: true })) {
            if (!区.isDirectory()) continue
            const 区路 = join(根, 区.name)
            let 子 = []
            try { 子 = readdirSync(区路, { withFileTypes: true }) } catch { continue }
            for (const 子项 of 子) {
              if (!子项.isDirectory() || !/^session-/.test(子项.name)) continue
              const id = 子项.name.slice('session-'.length)
              if (!id || 见过.has(id)) continue
              见过.add(id)
              let 最近 = 0
              try { 最近 = statSync(join(区路, 子项.name)).mtimeMs } catch { /* 读不到就 0 */ }
              条.push({ id: id, title: 标题(id), 活: false, 最近: 最近 })
            }
          }
        } catch { /* 没有会话目录就只给活着的 */ }
        条.sort((a, b) => (b.活 ? 1 : 0) - (a.活 ? 1 : 0) || (b.最近 || 0) - (a.最近 || 0))
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
        res.end(JSON.stringify({ ok: true, 条: 条 }))
      },
    }), '铸心：会话列表路由')

  } catch { /* ignore */ }

  // 版本检查（2026-12-02）：面板上那颗「更新」键用。
  // 本机版本读自己的 package.json；外面的版本查 npm 的 dist-tags，一小时查一次（别每次开面板都去敲）。
  try {
    ctx.effect(() => ctx.webServer.register({
      kind: 'exact',
      path: '/dsh-whale-heart/version',
      handler: async (req, res) => {
        let 本版号 = ''
        try {
          本版号 = String(JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version || '')
        } catch { /* 读不到就当作空 */ }
        const 比版本 = (a, b) => {
          const A = String(a || '').split('.').map((x) => Number(x) || 0)
          const B = String(b || '').split('.').map((x) => Number(x) || 0)
          for (let i = 0; i < 3; i += 1) { if (A[i] !== B[i]) return A[i] > B[i] ? 1 : -1 }
          return 0
        }
        const 回 = (外, 注) => {
          // 只有「npm 上确实比本机新」才亮按钮：本机是还没发出去的开发版时不该提示更新
          // 2026-12-02：本机是 `file:` 依赖（开发版）时也不亮——照那条命令装等于把本机换成 registry 上的旧版
          const 有新版 = Boolean(本版号 && 外 && 比版本(外, 本版号) > 0 && 装法 !== 'file')
          res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
          res.end(JSON.stringify({
            ok: true, 本: 本版号, 外: 外 || '', 有新版, 装法, 包管理, 目录: 档案目录,
            注: 注 || (装法 === 'file' ? '本机是 file: 依赖（开发版），别从 npm 装' : ''),
          }))
        }
        // 本机是怎么装上的（2026-12-02）：读 profile 的 package.json —— `file:` 就是开发版；
        // 顺便看看那个目录用的是 pnpm 还是 npm（profile 里有 pnpm-lock.yaml 就是 pnpm）。
        let 档案目录 = ''
        try {
          档案目录 = String(process.env.DSH_PROFILE_DIR || '').trim()
        } catch { /* ignore */ }
        if (!档案目录) { try { 档案目录 = join(homedir(), '.dsh', 'profiles', 'web') } catch { 档案目录 = '' } }
        let 装法 = ''
        let 包管理 = 'npm'
        try {
          const 依 = JSON.parse(readFileSync(join(档案目录, 'package.json'), 'utf8'))
          const 值 = String((依.dependencies && 依.dependencies['dsh-whale-heart'])
            || (依.devDependencies && 依.devDependencies['dsh-whale-heart']) || '')
          装法 = 值.startsWith('file:') ? 'file' : (值 ? 'npm' : '')
        } catch { /* 读不到就当不知道 */ }
        try { if (existsSync(join(档案目录, 'pnpm-lock.yaml'))) 包管理 = 'pnpm' } catch { /* ignore */ }
        try {
          const 今 = Date.now()
          if (!模块级.版本查 || 今 - Number(模块级.版本查.at || 0) > 3600000) {
            const r = await fetch('https://registry.npmjs.org/-/package/dsh-whale-heart/dist-tags', {
              headers: { 'user-agent': 'dsh-whale-heart' },
              signal: AbortSignal.timeout(4000),
            })
            const j = await r.json()
            模块级.版本查 = { at: 今, 外: String((j && j.latest) || '') }
          }
          回(模块级.版本查.外)
        } catch (e) {
          回('', '查不到 npm（可能没联网）：' + ((e && e.message) || ''))
        }
      },
    }), '铸心：版本检查路由')

  } catch { /* ignore */ }


  // 回忆记录
  try {
    ctx.effect(() => ctx.webServer.register({
      kind: 'exact',
      path: '/dsh-whale-heart/recalls',
      handler: async (req, res) => {
        const u = new URL(req.url, 'http://x')
        const key = 选会话(u.searchParams.get('session'))
        const s = 读一份(key)
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
        res.end(JSON.stringify({ ok: true, key, 条: (s.recalls || []).slice().reverse() }))
      },
    }), '铸心：回忆记录路由')
  } catch { /* ignore */ }

  // 记忆列表（分页 + 关键词）
  try {
    ctx.effect(() => ctx.webServer.register({
      kind: 'exact',
      path: '/dsh-whale-heart/memories',
      handler: async (req, res) => {
        const u = new URL(req.url, 'http://x')
        const key = 选会话(u.searchParams.get('session'))
        const 词 = String(u.searchParams.get('q') || '')
        const 起 = Math.max(0, Number(u.searchParams.get('offset')) || 0)
        const 数 = Math.min(50, Number(u.searchParams.get('limit')) || 20)
        const { 条目 } = 读记忆(key)
        const 过滤 = 词 ? 条目.filter((m) => String(m.text || '').includes(词) || (m.tags || []).some((t) => String(t).includes(词))) : 条目
        const 总 = 过滤.length
        const 半衰 = Math.max(1, Number(配置.半衰期天) || 14)
        const 现在 = Date.now()
        const 页 = 过滤.slice().reverse().slice(起, 起 + 数).map((m) => {
          const at = Date.parse(m.at || m.createdAt || 0) || 0
          const 天 = Math.max(0, (现在 - at) / 86400000)
          return {
            id: m.id, text: String(m.text || ''), at: m.at || m.createdAt, tags: m.tags || [],
            重要度: Number(m.importance) || 0,
            类别: m.category || '',
            affect: m.affect || null,
            想起次数: Number(m.hits) || 0,
            最近想起: m.lastHit || null,
            年龄天: Math.round(天 * 10) / 10,
            新鲜度: Math.round(Math.exp(-天 / 半衰) * 100) / 100,
            回顾: Array.isArray(m.回顾) ? m.回顾.slice(-3) : null,
          }
        })
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
        // 记心情=false：这个会话在设置里把「心情」关了，所以它的记忆本来就不该有指纹（2026-12-05）
        res.end(JSON.stringify({ ok: true, key, 总, 记心情: !关了(配置.不记心情会话, key), 条: 页 }))
      },
    }), '铸心：记忆列表路由')
  } catch { /* ignore */ }

  // 依赖与模型状态（设置页显示用）
  try {
    ctx.effect(() => { try { return ctx.webServer.register({
      kind: 'exact',
      path: '/dsh-whale-heart/api/env',
      handler: (req, res) => {
        let 出 = { ok: true }
        try {
          const 家 = process.env.DSH_HOME || join(homedir(), '.dsh')
          const 模型目录 = join(家, 'emotion-memory', 'models', 'bge-small-zh')
          const 依赖 = 语义依赖在()
          const 模型 = 模型在(模型目录)
          出 = { ok: true, 依赖: { 装了: 依赖 }, 模型: { 就绪: 模型, 路径: 模型目录, 向量法 }, 日志: join(家, 'emotion-memory', 'install.log') }
        } catch (e) { 出 = { ok: false, error: String((e && e.message) || e) } }
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
        res.end(JSON.stringify(出))
      },
    }) } catch (e2) { /* ignore */ } }, 'emotion-memory: env')
  } catch { /* ignore */ }

  // 安装日志
  try {
    ctx.effect(() => ctx.webServer.register({
      kind: 'exact',
      path: '/dsh-whale-heart/api/env/log',
      handler: (req, res) => {
        let 文本 = ''
        try {
          const 家 = process.env.DSH_HOME || join(homedir(), '.dsh')
          const 日志 = join(家, 'emotion-memory', 'install.log')
          const 全 = existsSync(日志) ? readFileSync(日志, 'utf8') : ''
          文本 = 全.length > 20000 ? 全.slice(-20000) : 全
        } catch (e) { 文本 = '读日志失败：' + String((e && e.message) || e) }
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
        res.end(JSON.stringify({ ok: true, 文本 }))
      },
    }), 'emotion-memory: env 日志')
  } catch { /* ignore */ }

  // 一键装依赖 + 下模型：写固定 ps1 再 -File 跑
  try {
    ctx.effect(() => ctx.webServer.register({
      kind: 'exact',
      path: '/dsh-whale-heart/api/env/install',
      handler: (req, res) => {
        let 出 = { ok: true }
        try {
          const 家 = process.env.DSH_HOME || join(homedir(), '.dsh')
          const 目录2 = join(家, 'emotion-memory')
          try { mkdirSync(目录2, { recursive: true }) } catch { /* ignore */ }
          const 日志 = join(目录2, 'install.log')
          const 脚本 = join(目录2, 'install.ps1')
          const 插件 = 根插件目录()
          const 模型 = join(目录2, 'models', 'bge-small-zh')
          try {
            if (existsSync(日志)) {
              const 旧 = readFileSync(日志, 'utf8')
              const m = 旧.match(/== 开始 ==[\s\S]*?(== 完成 ==)?$/)
              const 有完成 = /== 完成 ==/.test(旧)
              if (!有完成 && m && Date.now() - statSync(日志).mtimeMs < 10 * 60000) {
                出 = { ok: false, error: '上一次安装还没结束（日志 10 分钟内）' }
                res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
                res.end(JSON.stringify(出))
                return
              }
            }
          } catch { /* ignore */ }
          const 行 = [
            '$ErrorActionPreference = "Continue"',
            '$OutputEncoding = [Console]::OutputEncoding = [Text.Encoding]::UTF8',
            '$log = "' + 日志 + '"',
            '"== 开始 ==" | Out-File -FilePath $log -Encoding utf8',
            'Set-Location "' + 插件 + '"',
            '"npm install ..." | Out-File -FilePath $log -Append -Encoding utf8',
            'npm install @huggingface/transformers onnxruntime-node --no-audit --no-fund 2>&1 | Out-File -FilePath $log -Append -Encoding utf8',
            '$d = "' + 模型 + '"',
            'New-Item -ItemType Directory -Force -Path "$d/onnx" | Out-Null',
            '$b = "https://hf-mirror.com/Xenova/bge-small-zh-v1.5/resolve/main"',
            'foreach ($f in @("config.json","tokenizer.json","tokenizer_config.json","special_tokens_map.json")) { "下载 $f" | Out-File -FilePath $log -Append -Encoding utf8; curl.exe -sL -o "$d/$f" "$b/$f" }',
            '"下载 model" | Out-File -FilePath $log -Append -Encoding utf8',
            'curl.exe -sL -o "$d/onnx/model_quantized.onnx" "$b/onnx/model_quantized.onnx"',
            '"== 完成 ==" | Out-File -FilePath $log -Append -Encoding utf8',
          ].join(String.fromCharCode(10))
          writeFileSync(脚本, '\uFEFF' + 行, 'utf8')
          try { appendFileSync(日志, '== 已排队 ' + new Date().toLocaleTimeString() + ' ==' + String.fromCharCode(10), 'utf8') } catch { writeFileSync(日志, '== 已排队 ==' + String.fromCharCode(10), 'utf8') }
          // 自己 spawn 的子进程会随 DSH 的作业对象被回收，WMI 在这台机器上又不稳，
          // 改用一次性计划任务：schtasks 建了就跑，进程归任务计划服务管，活得过本次请求
          const 任务名 = 'DFY-EmoInstall'
          // 用 vbs 静默拉起：schtasks 直接跑 powershell 会闪一个黑窗
          const vbs = join(目录2, 'install-hidden.vbs')
          const vbs文 = [
            'Set sh = CreateObject("WScript.Shell")',
            'sh.Run "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File ""' + 脚本 + '""", 0, False',
          ].join(String.fromCharCode(13) + String.fromCharCode(10))
          writeFileSync(vbs, vbs文, 'utf8')
          const 命令 = 'wscript.exe "' + vbs + '"'
          try {
            execFileSync('schtasks', ['/Create', '/TN', 任务名, '/TR', 命令, '/SC', 'ONCE', '/ST', '00:00', '/F'], { windowsHide: true, timeout: 20000 })
            execFileSync('schtasks', ['/Run', '/TN', 任务名], { windowsHide: true, timeout: 20000 })
          } catch (e) { throw new Error('建计划任务失败：' + String((e && e.message) || e)) }
          出 = { ok: true, 日志, 说明: '已开始，进度显示在设置页里' }
        } catch (e) { 出 = { ok: false, error: String((e && e.stack) || e) } }
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
        res.end(JSON.stringify(出))
      },
    }), 'emotion-memory: env 安装')
  } catch { /* ignore */ }

  // 折算：手动「再次分析」（2026-12-01）。界面上那行「这些词还未收录」旁边的按钮调它。
  try {
    ctx.effect(() => ctx.webServer.register({
      kind: 'exact',
      path: '/dsh-whale-heart/fold',
      handler: async (req, res) => {
        const 回 = (o) => {
          res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
          res.end(JSON.stringify(o))
        }
        if (req.method !== 'POST') return 回({ ok: false, error: '要 POST' })
        try {
          const 体 = JSON.parse(await new Promise((结, 拒) => {
            let 文 = ''
            req.on('data', (c) => { 文 += c; if (文.length > 20000) { 拒(new Error('body too large')); req.destroy() } })
            req.on('end', () => 结(文 || '{}'))
            req.on('error', 拒)
          }))
          const 词们 = (Array.isArray(体 && 体.words) ? 体.words : []).map((w) => String(w || '').trim())
            .filter(Boolean)
            .filter((w) => !折算通道.includes(w))   // 通道名本身不用问模型（2026-12-01）
            .slice(0, 12)
          if (!词们.length) return 回({ ok: false, error: '没有要分析的词' })
          const 列 = (ctx.agents && ctx.agents.list) ? ctx.agents.list() : []
          const 用 = 列.find((a) => a && a.ctx && a.ctx.llm) || 列[0] || null
          if (!用) return 回({ ok: false, error: '没有可用的 agent' })
          const 折 = await 问折算(ctx, 用, 词们)
          if (!折) {
            try { appendFileSync(join(目录, 'diag.log'), new Date().toISOString() + ' 手动折算失败：' + 词们.join('、') + '\n') } catch { /* ignore */ }
            return 回({ ok: false, error: '模型这次没给出结果，过会儿再试' })
          }
          const 表 = 读词表()
          const 成 = []
          for (const w of 词们) {
            if (折[w] && 折[w].类) { 表[w] = 折[w]; 成.push(w) }
          }
          if (成.length) 存词表(表)
          try { appendFileSync(join(目录, 'diag.log'), new Date().toISOString() + ' 手动折算：成功 ' + (成.join('、') || '无') + '；没折出来 ' + (词们.filter((w) => !成.includes(w)).join('、') || '无') + '\n') } catch { /* ignore */ }
          return 回({ ok: 成.length > 0, 成, 折: 折 })
        } catch (e) {
          return 回({ ok: false, error: String((e && e.message) || e) })
        }
      },
    }), '铸心：折算路由')
  } catch { /* ignore */ }

  // 判定历史
  try {
    ctx.effect(() => ctx.webServer.register({
      kind: 'exact',
      path: '/dsh-whale-heart/timeline',
      handler: async (req, res) => {
        const u = new URL(req.url, 'http://x')
        const key = 选会话(u.searchParams.get('session'))
        const s = 读一份(key)
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
        res.end(JSON.stringify({ ok: true, key, 条: (s.history || []).slice(-60).reverse() }))
      },
    }), '铸心：历史路由')
  } catch { /* ignore */ }

  // 导出：配置 + 全部会话状态 + 它们的记忆（一个 JSON，够搬家）
  try {
    ctx.effect(() => ctx.webServer.register({
      kind: 'exact',
      path: '/dsh-whale-heart/export',
      handler: async (req, res) => {
        const 只要 = 会话键(new URL(req.url, 'http://x').searchParams.get('session'))
        const j = 读状态()
        const 记忆表 = {}
        const 会话表 = {}
        for (const key of Object.keys(j.sessions || {})) {
          if (只要 && key !== 只要) continue
          try {
            const { 条目 } = 读记忆(key)
            记忆表[key] = 条目
          } catch { /* 单个会话读失败就跳过 */ }
          会话表[key] = j.sessions[key]
        }
        const 出 = { 版本: 1, 导出时间: new Date().toISOString(), 配置, 状态: { sessions: 会话表 }, 记忆: 记忆表 }
        const 文件名 = 'emotion-memory-' + (只要 ? 只要.slice(0, 8) : 'all') + '.json'
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'content-disposition': 'attachment; filename="' + 文件名 + '"' })
        res.end(JSON.stringify(出, null, 2))
      },
    }), '铸心：导出路由')
  } catch { /* ignore */ }

  // 导入：合并配置、替换同名会话状态、把记忆条目并进去（按 id 去重）
  try {
    ctx.effect(() => ctx.webServer.register({
      kind: 'exact',
      path: '/dsh-whale-heart/import',
      handler: async (req, res) => {
        let 打 = {}
        try {
          const raw = await new Promise((resolve) => {
            let b = ''
            req.on('data', (c) => { b += c })
            req.on('end', () => resolve(b))
            req.on('error', () => resolve(''))
          })
          打 = JSON.parse(raw || '{}')
        } catch { 打 = {} }
        const 目标 = 会话键(new URL(req.url, 'http://x').searchParams.get('session'))
        let 导会话 = 0
        let 导记忆 = 0
        try {
          if (打.配置 && typeof 打.配置 === 'object') Object.assign(配置, 打.配置)
          if (打.状态 && 打.状态.sessions) {
            const j = 读状态()
            j.sessions = j.sessions || {}
            for (const [k, v] of Object.entries(打.状态.sessions)) {
              if (目标 && k !== 目标) continue
              j.sessions[k] = v; 导会话++
            }
            writeFileSync(状态文件, JSON.stringify(j, null, 2), 'utf8')
          }
          if (打.记忆 && typeof 打.记忆 === 'object') {
            for (const [k, 列] of Object.entries(打.记忆)) {
              if (!Array.isArray(列)) continue
              if (目标 && k !== 目标) continue
              let { 原始, 路径 } = 读记忆(k)
              if (!原始) {
                const 建 = 建记忆文件(k)
                if (!建) continue
                原始 = 建.原始
                路径 = 建.路径
              }
              原始.memories = Array.isArray(原始.memories) ? 原始.memories : []
              const 有 = new Set(原始.memories.map((m) => m.id))
              for (const m of 列) {
                if (!m || !m.id || 有.has(m.id)) continue
                原始.memories.push(m); 有.add(m.id); 导记忆++
              }
              writeFileSync(路径, JSON.stringify(原始, null, 2), 'utf8')
            }
          }
          writeFileSync(join(目录, 'config.json'), JSON.stringify({ ...配置, 绑定会话: Array.isArray(配置.绑定会话) ? 配置.绑定会话 : (配置.绑定会话 ? [配置.绑定会话] : []) }, null, 2), 'utf8')
        } catch { /* ignore */ }
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
        res.end(JSON.stringify({ ok: true, 导入会话: 导会话, 导入记忆: 导记忆 }))
      },
    }), '铸心：导入路由')
  } catch { /* ignore */ }

  // 日记（一天一个 md，整本归铸心）：
  //   GET  ?day=YYYY-MM-DD  → 整篇（她自己写的自述，不是流水）+ 最近有日记的日子
  //   POST {标题, 正文, 时间?} → 写一段（emo_diary 走这里；别的插件也走这里，别再各写一套）
  try {
    ctx.effect(() => ctx.webServer.register({
      kind: 'exact',
      path: '/dsh-whale-heart/diary',
      handler: async (req, res) => {
        const 回 = (o) => {
          res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
          res.end(JSON.stringify(o))
        }
        // 写（2026-12-05）：跟 /fold、/config 一样没有额外的来源校验 —— 宿主只监听本机。
        if (req.method === 'POST') {
          try {
            const 体 = JSON.parse(await new Promise((结, 拒) => {
              let 文 = ''
              req.on('data', (c) => { 文 += c; if (文.length > 40000) { 拒(new Error('body too large')); req.destroy() } })
              req.on('end', () => 结(文 || '{}'))
              req.on('error', 拒)
            }))
            const 会 = String((体 && (体.会话 || 体.session)) || '').trim()
            return 回(写日记文件({
              目录: 会话日记目录(join(目录, '日记'), 会, 默认会话id()), 天: 今天本地(),
              标题: (体 && 体.标题) || '',
              正文: (体 && 体.正文) || '',
              时间: (体 && 体.时间) || '',
            }))
          } catch (e) {
            return 回({ ok: false, error: String((e && e.message) || e) })
          }
        }
        if (req.method !== 'GET') return 回({ ok: false, error: '只认 GET / POST' })
        try {
          const u = new URL(req.url, 'http://x')
          const 问 = String(u.searchParams.get('day') || '').trim().slice(0, 10)
          const 今 = 今天本地()
          const 日 = /^\d{4}-\d{2}-\d{2}$/.test(问) ? 问 : 今
          const 会 = String(u.searchParams.get('session') || '').trim()
          const 目 = 会话日记目录(join(目录, '日记'), 会, 默认会话id())
          const 文件 = join(目, 日 + '.md')
          const 有 = existsSync(文件)
          const md = 有 ? readFileSync(文件, 'utf8') : ''
          return 回({ ok: true, day: 日, 今天: 日 === 今, 有: 有, md: md, 日子: 有日记的日子(目), 会话: 会 || 默认会话id() })
        } catch (e) {
          return 回({ ok: false, error: String((e && e.message) || e) })
        }
      },
    }), '铸心：日记路由')
  } catch { /* ignore */ }

  // 对外 API（给附属插件用，比如认知行为）：只读，返回当前情绪与精力。
  // 附属插件不该去读 state.json —— 那是内部存储，格式会变。
  try {
    ctx.effect(() => ctx.webServer.register({
      kind: 'exact',
      path: '/dsh-whale-heart/api/state',
      handler: (req, res) => {
        try {
          const 问会话 = new URL(req.url, 'http://x').searchParams.get('session') || ''
          const key = 问会话 && existsSync(join(目录, String(问会话).replace(/^session-/, '') + '.json'))
            ? String(问会话).replace(/^session-/, '')
            : 选会话(问会话)
          const s = 读一份(key)
          const 出 = {
            session: key,
            pad: { P: Number(s.pad.e.P), A: Number(s.pad.e.A), D: Number(s.pad.e.D) },
            词: s.pad.词 || '',
            派生: s.pad.派生 || {},
            强度: s.pad.强度 || {},
            energy: Math.round(Number(s.energy) || 0),
            at: Date.now(),
          }
          res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
          res.end(JSON.stringify(出))
        } catch (e) {
          res.writeHead(500, { 'content-type': 'application/json; charset=utf-8' })
          res.end(JSON.stringify({ ok: false, error: String((e && e.message) || e) }))
        }
      },
    }), '铸心：对外 API')
  } catch { /* ignore */ }

  // 网页路由：状态（给设置页/自查用）
  try {
    ctx.effect(() => ctx.webServer.register({
      kind: 'exact',
      path: '/dsh-whale-heart/state',
      handler: async (req, res) => {
        const key = 选会话(new URL(req.url, 'http://x').searchParams.get('session'))
        const s = 读一份(key || 'default')
        const 记忆 = 检索(key, { 词: '', P: s.pad.e.P, A: s.pad.e.A, 上限: 5, 半衰天: Number(配置.半衰期天) || 14, 分词: 配置.分词模式 || '二元组', 权重: { 新鲜: 配置.权重新鲜, 重要: 配置.权重重要, 相关: 配置.权重相关, 心境: (关了(配置.不记心情会话, key) ? 0 : 配置.权重心境), 访问加成: 配置.访问加成, 唤醒下限: 配置.唤醒下限, 过期降权: 配置.过期降权 } })
        const out = {
          ok: true,
          key,
          pad: s.pad.e,
          混合: s.pad.混合 || [],
          强度: s.pad.强度 || {},
          派生: s.pad.派生 || {},
          energy: s.energy,
          self: s.self || null,
          词表: 读词表(),
          行: 状态行(s.pad, s.energy, { 掩饰: 配置.掩饰层 !== false, 昼夜: 配置.昼夜节律 !== false, 时区: String(配置.节律时区 || '') }),
          掩: 露与藏(s.pad.强度, s.pad.派生, { 精力: s.energy }),
          底: 底色牌(s.底),
          关系: 排行(读关系表(key), 20, { 主人: 配置.主人名字 }),
          景物: Object.entries(读景物(key)).map(([名, 条]) => 景物卡(名, 条)),
          记忆样例: 记忆.map((m) => ({ 分: Math.round(m.分 * 100) / 100, text: m.text.slice(0, 80), affect: m.条.affect || null })),
          配置,
          绑定模式: 配置.绑定模式,
          绑定会话: 配置.绑定会话,
          绑定列表: Array.isArray(配置.绑定会话) ? 配置.绑定会话 : (配置.绑定会话 ? [配置.绑定会话] : []),
          本会话开着: (配置.绑定模式 !== '指定') || 会话键(配置.绑定会话) === key,
        }
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
        res.end(JSON.stringify(out))
      },
    }), '铸心：状态路由')
  } catch { /* ignore */ }

  // 图片（2026-12-09）：面板上「查看图像」用它取图。图片存在插件自己的数据目录（图片/），
  // 不依赖世界控制台的相册；只按 id 取，不接受任意路径。
  try {
    ctx.effect(() => ctx.webServer.register({
      kind: 'exact',
      path: '/dsh-whale-heart/photo',
      handler: async (req, res) => {
        try {
          const 图 = 取图(目录, new URL(req.url, 'http://x').searchParams.get('id') || '')
          if (!图) {
            res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
            return res.end('没有这张图')
          }
          const 数据 = readFileSync(图.路径)
          res.writeHead(200, {
            'content-type': 图.类型,
            'content-length': 数据.length,
            'cache-control': 'private, max-age=86400',
          })
          res.end(数据)
        } catch (e) {
          res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' })
          res.end('读图失败：' + String((e && e.message) || e))
        }
      },
    }), '铸心：图片路由')
  } catch { /* ignore */ }

  return {
    // 给外部（脚本/别的插件）用：盖章一条记忆
    盖章: (会话, id, 指纹) => 盖章(会话, id, 指纹),
    状态: () => 读状态(),
    配置: () => 配置,
  }
}
