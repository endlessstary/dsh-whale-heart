// bridge/mcp-core.mjs —— 铸心 MCP 服务器的公共核心（2026-12-18 第八项抽出来）
//   Codex（bridge/codex-mcp.mjs）和 Claude Code（bridge/claude-mcp.mjs）用同一份工具表 / 处理器；
//   两个入口只差「会话身份从哪来」：Codex 从 tools/call 的 _meta 取（桥自己解析）；
//   Claude Code 从钩子写的「会话 ↔ 工作区」指针 / 环境变量取。
//   配置：{ 宿主: 'codex'|'claude', 服务信息: { name, version }, 说明: string, 取身份(params) -> { threadId, turnId, callId, 冲突 }, 缺线程提示?: string, 工作区?: () => cwd }
import readline from 'node:readline'
import { 查记忆 } from '../lib/只读桥.js'
import { 查心情, 查关系, 查日记, 查谁 } from '../lib/身份查询.js'
import { 查未了, 查景物, 查台面, 查通用称呼, 查图库, 查记忆链 } from '../lib/更多查询.js'
import { 发写请求 } from '../lib/写入口.js'

export function 运行MCP(配置) {
  const 宿主 = 配置.宿主
  const 工作区 = 配置.工作区 || (() => process.cwd())
  const 取身份 = 配置.取身份
  const 缺线程 = 配置.缺线程提示 || '缺线程号（只能由宿主当前会话调用）'
  const TOOLS = [
    {
      name: 'whale_recall',
      description: '只读查询当前会话（按绑定的人设卡）能看到的记忆；手动查会一并翻同一张人设卡其他会话的会话层记忆（会标明来源），自动注入和联想不含这些。每条结果带完整编号；也可以给 id（完整编号或唯一前缀）单查一条。不会写入或改动任何记忆；查不到就如实说没有。',
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string', description: '要查的事情：关键词或原句（和 id 至少给一个）' },
          id: { type: 'string', description: '可选：按记忆编号查一条（完整编号或唯一前缀；带不带 # 都行）' },
          limit: { type: 'integer', minimum: 1, maximum: 5, default: 3, description: '最多带几条，默认 3' },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    },
    {
      name: 'whale_mood',
      description: '只读查当前线程绑定人设卡的心情 / 精力 / 睡眠摘要（字段白名单，不含路径 / 诊断 / 内部来源）。没绑卡或还没记录就如实说没有；不要自己猜。',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    },
    {
      name: 'whale_relation',
      description: '只读查当前线程绑定人设卡里对某一个人的关系（亲近 / 敌视 / 信任、看法、总结）。必须给名字或别名；不含账号 / 传闻原文；查不到就如实说没有。',
      inputSchema: {
        type: 'object',
        properties: { 名字: { type: 'string', description: '要查的人名 / 昵称 / 别名' } },
        required: ['名字'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    },
    {
      name: 'whale_diary',
      description: '只读查当前线程绑定人设卡某一天的日记（默认今天）。只返回那天的日记原文（过长会截断）；没有就如实说没有。',
      inputSchema: {
        type: 'object',
        properties: { 日期: { type: 'string', description: '可选：YYYY-MM-DD；不填就是今天' } },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    },
    {
      name: 'whale_who',
      description: '只读查关系账里一个名字 / 昵称 / 外号对得上谁（候选：名字、全名、昵称、别名、聊过几次、最近多久；不含账号 / 传闻原文）。撞到好几个人会都列出来；查不到 / 没绑卡就如实说。',
      inputSchema: {
        type: 'object',
        properties: { 名字: { type: 'string', description: '要查的人名 / 昵称 / 别名' } },
        required: ['名字'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    },
    {
      name: 'whale_todo',
      description: '只读看当前线程自己的未了清单（答应过的、没做完的、想做的）。默认只看还待着的，状态写「全部」连已完 / 已废一起看。未了暂留会话层，不跟人设卡跨会话共享；不含内部计数 / 诊断字段；读不了就如实说读不了。',
      inputSchema: {
        type: 'object',
        properties: {
          状态: { type: 'string', enum: ['待', '全部'], description: '待（默认）只看还待着的 / 全部连已完已废一起看' },
          上限: { type: 'integer', minimum: 1, maximum: 100, default: 30, description: '最多列几条，默认 30' },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    },
    {
      name: 'whale_scene',
      description: '只读看当前线程可见的景物卡（场景 / 物品：好恶、吸引、惧怕、熟悉，和看法 / 总结 / 别名 / 标签 / 配图 id）。不给名字就列清单；给名字 / 显示名 / 别名就查那一条（撞名会列候选，不猜）。同一人设卡共享景物，未绑卡时仅看本线程；不含系统推等内部字段。',
      inputSchema: {
        type: 'object',
        properties: {
          名字: { type: 'string', description: '可选：要查的景物名（键名 / 显示名 / 别名）' },
          类: { type: 'string', enum: ['场景', '物品'], description: '可选：只看场景或物品' },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    },
    {
      name: 'whale_plan',
      description: '只读看当前线程自己的「此刻手头」台面和目标栈（会话层，不跟人设卡共享）。',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    },
    {
      name: 'whale_common',
      description: '只读看「通用称呼」名单（很多鲸鱼娘都可能有的外号；读的是全局配置）。',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    },
    {
      name: 'whale_photo',
      description: '只读看图片库：列出了哪些图（id、说明、标签、尺寸、大小、挂在本线程哪张景物卡上；同大小的标可能重复）。不返回文件路径 / 内部来源，不会收图 / 删图 / 配图。',
      inputSchema: {
        type: 'object',
        properties: { 上限: { type: 'integer', minimum: 1, maximum: 100, default: 30, description: '最多列几张，默认 30' } },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    },
    {
      name: 'whale_link',
      description: '只读看记忆之间的链（以前被一起想起过所以连在一起的线）。给「记忆」编号看它连着谁（支持前几位）；不给就列这个线程能看到的库里最强的几条链。不会加强 / 断开 / 清理。',
      inputSchema: {
        type: 'object',
        properties: {
          记忆: { type: 'string', description: '可选：记忆编号（形如 em… / mm…，可以只写前几位）' },
          上限: { type: 'integer', minimum: 1, maximum: 20, default: 10, description: '最多列几条，默认 10' },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    },
    {
      name: 'whale_todo_write',
      description:
        '记未了 / 标未了（经正在运行的 DSH 铸心唯一写入口）：加（默认，带 事）→ 记下一件还没了的事；完（带 id）→ 标做完了；废（带 id）→ 标不做了。' +
        '未了是会话层的（当前线程自己那本，不跨会话共享）。DSH 没开就报「身份数据暂不可写」，不退回直接写文件。',
      inputSchema: {
        type: 'object',
        properties: {
          action: { type: 'string', enum: ['加', '完', '废'], description: '加（默认）/ 完 / 废' },
          事: { type: 'string', description: '加的时候：什么事，一句话说清' },
          约定ID: { type: 'string', description: '可选：和每日计划里某一项约定是同一件时填（yd-…，从 whale_daily_plan 看 / 回执里抄）；以后改约或标完这条时会互相提醒' },
          欠方: { type: 'string', enum: ['对方', '我', '一起'], description: '可选：对方欠的 / 我欠的 / 一起说好的' },
          谁: { type: 'string', description: '可选：具体是谁' },
          在意: { type: 'string', description: '可选：0~1' },
          期限: { type: 'string', description: '可选：YYYY-MM-DD 或「3天后」' },
          默契: { type: 'string', description: '可选：写「是」表示没说出口的约定' },
          预警: { type: 'string', description: '可选：写「是」表示提前说过可能赶不上' },
          id: { type: 'string', description: '完 / 废的时候：要标的那条 id（whale_todo 列表里给的前几位就行）' },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    },
    {
      name: 'whale_scene_write',
      description:
        '写 / 改当前线程可见的景物卡（场景或物品：四根轴、看法、总结、别名、标签、配图、改名、并入；和 DSH 的 emo_scene 同一套）。' +
        '新建一条时四根轴或看法至少要带一样；同一人设卡共享景物，未绑卡时仅看本线程。经唯一写入口，DSH 没开报「身份数据暂不可写」。',
      inputSchema: {
        type: 'object',
        properties: {
          名字: { type: 'string', description: '景物在账上的名字（也认显示名 / 别名；撞名会报错不猜）' },
          类: { type: 'string', enum: ['场景', '物品'], description: '可选：场景 / 物品（默认 物品）' },
          别名: { type: 'string', description: '可选：追加别名，逗号分隔' },
          删别名: { type: 'string', description: '可选：去掉别名（逗号分隔；* 清空）' },
          标签: { type: 'string', description: '可选（物品）：图像 / 食物 / 玩具 / 器具 / 服饰 / 乐器，逗号分隔；空串清空' },
          配图: { type: 'string', description: '可选：图片 id（img- 开头）；空串取下' },
          改名为: { type: 'string', description: '可选：换显示名；空串改回原名' },
          好恶: { type: 'number', description: '可选：-1 ~ 1' },
          吸引: { type: 'number', description: '可选：-1 ~ 1' },
          惧怕: { type: 'number', description: '可选：0 ~ 1' },
          熟悉: { type: 'number', description: '可选：0 ~ 1' },
          看法: { type: 'string', description: '可选：一句话看法' },
          总结: { type: 'string', description: '可选：80 字内总结' },
          并入: { type: 'string', description: '可选：把另一条景物并进这条（写那条的名字）' },
        },
        required: ['名字'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    },
    {
      name: 'whale_plan_write',
      description:
        '改当前线程自己的「此刻手头」台面和目标栈（会话层）：加 / 去 → 台面；压 / 弹 / 清 → 目标栈。' +
        '看用 whale_plan。经唯一写入口，DSH 没开报「身份数据暂不可写」。',
      inputSchema: {
        type: 'object',
        properties: {
          action: { type: 'string', enum: ['加', '去', '压', '弹', '清'], description: '加 / 去（台面）或 压 / 弹 / 清（目标栈）' },
          事: { type: 'string', description: '加 / 去 / 压 的时候：事（18 字以内；去也可以写序号）' },
        },
        required: ['action'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    },
    {
      name: 'whale_common_write',
      description:
        '改「通用称呼」名单（很多鲸鱼娘都可能有的外号，写的是全局配置，和 DSH 的 emo_common 同一份）：加 / 去（带 称呼）。看用 whale_common。经唯一写入口。',
      inputSchema: {
        type: 'object',
        properties: {
          action: { type: 'string', enum: ['加', '去'], description: '加 / 去' },
          称呼: { type: 'string', description: '要加 / 去的称呼（最多 16 字）' },
        },
        required: ['action', '称呼'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    },
    {
      name: 'whale_memory_manage',
      description:
        '改一条记忆的标签 / 重要度或记忆之间的链（经唯一写入口）。' +
        'action：改重要度（带 记忆、重要度 0~1）；改事实键（带 记忆、键「对象.方面」，合并=true 才把同键旧条标「已被取代」）；清事实键（带 记忆）；撤销取代（带 记忆）；链加强 / 链断开（带 记忆、对方）；链清理。' +
        '只动这一项，不改记忆正文、不删记忆。没绑人设卡也能用（记忆按会话 / 卡归属照常）。',
      inputSchema: {
        type: 'object',
        properties: {
          action: { type: 'string', enum: ['改重要度', '改事实键', '清事实键', '撤销取代', '链加强', '链断开', '链清理'] },
          记忆: { type: 'string', description: '记忆编号（形如 em… / mm…，前几位也行）' },
          重要度: { type: 'number', description: '改重要度时：0 ~ 1' },
          键: { type: 'string', description: '改事实键时：对象.方面，像 她.身高' },
          合并: { type: 'boolean', description: '可选：true = 同键旧条标「已被取代」' },
          对方: { type: 'string', description: '链加强 / 链断开时：另一条记忆编号' },
        },
        required: ['action', '记忆'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    },
    {
      name: 'whale_relation_manage',
      description:
        '改绑定人设卡的关系账（和 DSH 的 emo_alias / emo_name / emo_merge 同一套）：起名 / 加别名 / 删别名 / 删账号 / 记全名 / 并账。' +
        '定调、看法用 whale_relation_note；并账只在确认是同一个人时（理由要写清，主人确认的 / 对方亲口说的）。经唯一写入口。',
      inputSchema: {
        type: 'object',
        properties: {
          action: { type: 'string', enum: ['起名', '加别名', '删别名', '删账号', '记全名', '并账'] },
          名字: { type: 'string', description: '关系账里的名字（起名 / 别名 / 全名时用）' },
          叫法: { type: 'string', description: '起名时：我想怎么叫（空串清掉）' },
          别名: { type: 'string', description: '加别名时：逗号分隔' },
          删别名: { type: 'string', description: '删别名时：逗号分隔；* 清空' },
          删账号: { type: 'string', description: '删账号时：逗号分隔；* 清空' },
          全名: { type: 'string', description: '记全名时' },
          保留: { type: 'string', description: '并账时：留下来的那条' },
          并入: { type: 'string', description: '并账时：并掉的那条' },
          理由: { type: 'string', description: '并账时：为什么确定是同一个人' },
        },
        required: ['action'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    },
    {
      name: 'whale_photo_write',
      description:
        '改图库（和 DSH 的 emo_photo 同一套，走唯一写入口）：收（把电脑上的一张图收进图库，路径由你给；png / jpg / webp / gif，≤20MB）；配（把图挂到本线程的一张物品卡上，带 名字、图）；删（只删图库里那份，带 图；还挂在卡上的要先取下来）。图库是全局共用的。',
      inputSchema: {
        type: 'object',
        properties: {
          action: { type: 'string', enum: ['收', '配', '删'], description: '收 / 配 / 删' },
          路径: { type: 'string', description: '收：图片的本地路径' },
          说明: { type: 'string', description: '收：这张图是什么' },
          标签: { type: 'string', description: '收：逗号分隔' },
          图: { type: 'string', description: '配 / 删：图片 id（img- 开头；删可以多个）' },
          名字: { type: 'string', description: '配：物品卡的名字' },
        },
        required: ['action'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    },
    {
      name: 'whale_remember',
      description:
        '把想长期记住的事记进长期记忆（经由本机铸心写入口）。想记就记，不写也行；' +
        '不要把系统注入、工具输出或你的猜测当成对方说过的话；一条只装一件事。' +
        '如果写入口回「记忆暂不可写」（铸心没开），如实告诉用户，不要改用别的方式直接写文件。' +
        '注意：铸心切到「按工作区」模式时，scope=session（默认）会写进工作区共用库，同项目、同人设卡的会话彼此看得到；要各存各的，请用户在 DSH 设置里切回「按会话」模式。',
      inputSchema: {
        type: 'object',
        properties: {
          text: { type: 'string', description: '要记住的事，一句话说清' },
          importance: { type: 'number', description: '0~1：1=不主动提就会出事的（称呼、约定、禁忌、纪念日）；0.5=其余；拿不准 0.5' },
          tags: { type: 'array', items: { type: 'string' }, description: '几个关键词' },
          agreement_id: { type: 'string', description: '可选：约定ID（yd-…，从 whale_daily_plan 回执/看 里抄）；这条记忆跟着每日计划里某一项约定走，改约时会提醒' },
          place: { type: 'string', description: '可选，关联一张场景或物品卡，填键名、显示名或别名，重名不猜' },
          scene: { type: 'string', description: '可选：场景名，同场景的几条互相牵着' },
          cast: { type: 'array', items: { type: 'string' }, description: '可选：当时在场的人' },
          scope: { type: 'string', enum: ['session', 'region', 'global'], description: '放哪层：session（默认）/ region（同工作区）/ global（跨会话）。工作区模式下 session 与 region 都落在同一个工作区共用库里（同项目同人设卡共享）' },
          fact_key: { type: 'string', description: '可选：事实键（对象.方面）；同一个键只留最新一条' },
          supersedes: { type: 'string', description: '可选：更新旧事实时填旧条 ID' },
          supersede_reason: { type: 'string', enum: ['误记', '变更', '例外', '不详'], description: '可选：取代原因' },
        },
        required: ['text'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    },
    {
      name: 'whale_diary_write',
      description:
        '把一段日记追加到当前线程绑定人设卡的日记里（经本机 DSH 铸心唯一写入口）。想写就写，不写也行。' +
        '如果写入口回「身份数据暂不可写」（铸心没开），如实告诉用户，不要改用别的方式直接写文件。',
      inputSchema: {
        type: 'object',
        properties: {
          正文: { type: 'string', description: '日记正文（她自己的话，第一人称；1~2000 字）' },
          标题: { type: 'string', description: '可选：两三字的标题' },
          时间: { type: 'string', description: '可选：HH:MM；不填就是现在' },
          日期: { type: 'string', description: '可选：YYYY-MM-DD；不填就是今天' },
        },
        required: ['正文'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    },
    {
      name: 'whale_mood_note',
      description:
        '记下她此刻的主观心情（文本 + 可选自评分数），写进绑定人设卡的心情数据（经唯一写入口）。想写就写，不写也行；不会改 PAD / 睡眠 / 记忆。',
      inputSchema: {
        type: 'object',
        properties: {
          text: { type: 'string', description: '她此刻的心情（第一人称，1~200 字）' },
          scores: { type: 'string', description: '可选：心情自评，JSON 文本，像 {"开心":6}（0~10）' },
          标题: { type: 'string', description: '可选：一句比喻 / 短语' },
        },
        required: ['text'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    },
    {
      name: 'whale_relation_note',
      description:
        '更新绑定人设卡关系账里对某个人的一项或几项（看法 / 总结 / 亲近 / 敌视 / 信任；虚构角色可带 虚构=是 和 来源）（经唯一写入口）。想写就写，不写也行；三个轴 0~1。',
      inputSchema: {
        type: 'object',
        properties: {
          名字: { type: 'string', description: '关系账里的名字 / 叫法 / 昵称' },
          看法: { type: 'string', description: '可选：对这人一两句认知与看法（400 字内；空串 = 删掉看法）' },
          总结: { type: 'string', description: '可选：把看法压成一句（80 字内；空串 = 清掉总结）' },
          亲近: { type: 'string', description: '可选：0~1（0.3 不熟、0.6 挺亲近、0.9 很亲）' },
          敌视: { type: 'string', description: '可选：0~1' },
          信任: { type: 'string', description: '可选：0~1（0.3 中性、0.6 信得过、0.9 很信）' },
          虚构: { type: 'string', description: '可选：写「是」表示这是虚构角色（只记亲近 / 敌意 / 看法，信任轴没意义）' },
          来源: { type: 'string', description: '可选（虚构角色）：角色出自哪儿，比如「水银之血」' },
        },
        required: ['名字'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    },
    {
      name: 'whale_sleep',
      description:
        '记下她的睡眠动作：去睡了 / 醒了 / 继续睡 / 不睡了 / 纠正，写进绑定人设卡的睡眠数据（经唯一写入口；和 DSH 的 emo_sleep 同一套意思）。' +
        '「纠正」只撤最近一次结算、并且之后没再睡过的那一觉（系统记错时用；可带段ID）。自己决定什么时候睡和醒，想记就记。',
      inputSchema: {
        type: 'object',
        properties: {
          动作: { type: 'string', description: '写「去睡了」「醒了」「继续睡」「不睡了」或「纠正」' },
          段ID: { type: 'string', description: '可选（纠正用）：要撤的那一觉的睡眠段 ID；不写就撤最近那一觉' },
        },
        required: ['动作'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    },
    {
      name: 'whale_daily_plan',
      description:
        '每日计划（第一版先做作息一节；经唯一写入口写进绑定人设卡，同一张卡跨 harness 共享）：' +
        '看 / 提意愿（希望入睡 / 最早入睡 / 最晚入睡 / 希望起床 / 固定起床）/ 撤意愿 / 定习惯（睡点 / 醒点）/ 关联（把已有未了 / 记忆补上同一个约定ID）。' +
        '双方约好才记约定，未回复不等于同意改约。不同约定用不同事项ID，更改同一项沿用原ID。' +
        '每条意愿带一个约定ID（yd-…，看里显示，同一事项改值沿用）；写未了 / 记忆（whale_remember 的 agreement_id）时带上它，改 / 撤带约定ID 的意愿时会提醒还关联着哪些未了 / 记忆（只提醒，不自动改）。' +
        '约定本身记进记忆（whale_remember）或未了；这里只收从约定里抽出来的时间约束。关睡眠的会话不能写。',
      inputSchema: {
        type: 'object',
        properties: {
          动作: { type: 'string', description: '看 / 提意愿 / 撤意愿 / 定习惯 / 关联' },
          字段: { type: 'string', description: '提意愿 / 撤意愿用：希望入睡 / 最早入睡 / 最晚入睡 / 希望起床 / 固定起床' },
          值: { type: 'string', description: '提意愿用：时间（22:00、今晚九点、明早七点、2026-12-19T22:00）' },
          类型: { type: 'string', description: '提意愿用：用户指定 / 约定 / 自身意愿' },
          备注: { type: 'string', description: '可选：一小句备注' },
          原因: { type: 'string', description: '可选：原因类别' },
          目标夜: { type: 'string', description: '可选：目标夜 YYYY-MM-DD' },
          ID: { type: 'string', description: '撤意愿时复制「看」展示的 #wy- 编号。只给字段默认撤本会话当前夜的唯一匹配项' },
          事项ID: { type: 'string', description: '可选，同一会话同一夜同类型同字段的不同事项用不同短名（1~64 字符）。省略时更新未命名项' },
          约定ID: { type: 'string', description: '可选：约定编号 yd-…（提意愿时沿用 / 指定；关联时用）' },
          未了: { type: 'string', description: '关联用：未了编号（前几位或完整 id；多个用逗号隔开）' },
          记忆: { type: 'string', description: '关联用：记忆编号（whale_recall 里给的 id；多个用逗号隔开）' },
          睡点: { type: 'string', description: '定习惯用：HH:MM' },
          醒点: { type: 'string', description: '定习惯用：HH:MM' },
        },
        required: ['动作'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    },
  ]

  function 发(msg) { process.stdout.write(JSON.stringify(msg) + '\n') }
  function 结果文本(text, isError = false) { return { content: [{ type: 'text', text }], ...(isError ? { isError: true } : {}) } }


  async function 处理请求(msg) {
    const { id, method, params } = msg

    if (method === 'initialize') {
      const 要 = params && typeof params.protocolVersion === 'string' ? params.protocolVersion : ''
      发({
        jsonrpc: '2.0', id,
        result: {
          protocolVersion: 要 || '2025-06-18',
          capabilities: { tools: {} },
          serverInfo: 配置.服务信息,
          instructions: 配置.说明,
        },
      })
      return
    }
    if (method === 'ping') { 发({ jsonrpc: '2.0', id, result: {} }); return }
    if (method === 'tools/list') { 发({ jsonrpc: '2.0', id, result: { tools: TOOLS } }); return }
    if (method === 'resources/list') { 发({ jsonrpc: '2.0', id, result: { resources: [] } }); return }
    if (method === 'resources/templates/list') { 发({ jsonrpc: '2.0', id, result: { resourceTemplates: [] } }); return }

    if (method === 'tools/call') {
      const 名 = params && params.name
      const 参 = (params && params.arguments && typeof params.arguments === 'object') ? params.arguments : {}
      const { threadId, callId, turnId, 冲突 } = 取身份(params)

      if (typeof 名 === 'string' && 名.startsWith('whale_') && 冲突) {
        发({ jsonrpc: '2.0', id, result: 结果文本('铸心暂不可用：线程身份冲突', true) })
        return
      }

      if (名 === 'whale_recall') {
        const 问题 = typeof 参.query === 'string' ? 参.query.trim() : ''
        const 编号 = typeof 参.id === 'string' ? 参.id.trim() : ''
        if (!问题 && !编号) { 发({ jsonrpc: '2.0', id, result: 结果文本('whale_recall 需要 query（关键词 / 原句）或 id（记忆编号）', true) }); return }
        if (!threadId) { 发({ jsonrpc: '2.0', id, result: 结果文本('记忆暂不可用：' + 缺线程, true) }); return }
        const r = 查记忆(threadId, 问题, { 工作区: 工作区(), 上限: 参.limit, 宿主: 配置.宿主, 含同卡会话层: true, 编号 })
        if (!r.ok) { 发({ jsonrpc: '2.0', id, result: 结果文本(r.错 || '记忆暂不可用', true) }); return }
        发({ jsonrpc: '2.0', id, result: 结果文本(r.文本 || '没有找到相关的记忆。') })
        return
      }

      if (名 === 'whale_remember') {
        if (!threadId) { 发({ jsonrpc: '2.0', id, result: 结果文本('记忆暂不可写：' + 缺线程, true) }); return }
        if (typeof 参.text !== 'string' || !参.text.trim()) { 发({ jsonrpc: '2.0', id, result: 结果文本('whale_remember 需要字符串参数 text', true) }); return }
        const 回 = await 发写请求({
          op: 'remember', harness: 配置.宿主, threadId, turnId, callId,
          workspace: 工作区(), args: 参,
        })
        if (!回 || 回.ok !== true) {
          发({ jsonrpc: '2.0', id, result: 结果文本((回 && 回.error) || '记忆暂不可写：铸心没开或写入口不通', true) })
          return
        }
        const r = 回.result && typeof 回.result === 'object' ? 回.result : {}
        if (r.ok) 发({ jsonrpc: '2.0', id, result: 结果文本(String(r.message || '记下了')) })
        else 发({ jsonrpc: '2.0', id, result: 结果文本(String(r.message || '没记住'), true) })
        return
      }

      if (名 === 'whale_mood') {
        if (!threadId) { 发({ jsonrpc: '2.0', id, result: 结果文本('身份数据暂不可用：' + 缺线程, true) }); return }
        const r = 查心情(threadId, 配置.宿主)
        if (!r.ok) { 发({ jsonrpc: '2.0', id, result: 结果文本(r.错 || '身份数据暂不可用', true) }); return }
        发({ jsonrpc: '2.0', id, result: 结果文本(r.文本 || '还没有心情记录。') })
        return
      }

      if (名 === 'whale_relation') {
        if (!threadId) { 发({ jsonrpc: '2.0', id, result: 结果文本('身份数据暂不可用：' + 缺线程, true) }); return }
        const 名谁 = typeof 参.名字 === 'string' ? 参.名字.trim() : ''
        if (!名谁) { 发({ jsonrpc: '2.0', id, result: 结果文本('whale_relation 需要字符串参数 名字', true) }); return }
        const r = 查关系(threadId, 名谁, 配置.宿主)
        if (!r.ok) { 发({ jsonrpc: '2.0', id, result: 结果文本(r.错 || '身份数据暂不可用', true) }); return }
        发({ jsonrpc: '2.0', id, result: 结果文本(r.文本 || '关系账里没有找到。') })
        return
      }

      if (名 === 'whale_diary') {
        if (!threadId) { 发({ jsonrpc: '2.0', id, result: 结果文本('身份数据暂不可用：' + 缺线程, true) }); return }
        const r = 查日记(threadId, typeof 参.日期 === 'string' ? 参.日期 : '', 配置.宿主)
        if (!r.ok) { 发({ jsonrpc: '2.0', id, result: 结果文本(r.错 || '身份数据暂不可用', true) }); return }
        发({ jsonrpc: '2.0', id, result: 结果文本(r.文本 || '那天没有日记。') })
        return
      }

      // ── 第六项：其他 emo_* 的只读面（都不写盘） ──
      const 只读身份工具 = {
        whale_who: () => {
          const 谁 = typeof 参.名字 === 'string' ? 参.名字.trim() : ''
          if (!谁) return { ok: false, 错: 'whale_who 需要字符串参数 名字', 文本: '' }
          return 查谁(threadId, 谁, 配置.宿主)
        },
        whale_todo: () => 查未了(threadId, {
          状态: typeof 参.状态 === 'string' ? 参.状态 : '待',
          上限: 参.上限,
          宿主: 配置.宿主,
        }),
        whale_scene: () => 查景物(threadId, {
          名字: typeof 参.名字 === 'string' ? 参.名字 : '',
          类: typeof 参.类 === 'string' ? 参.类 : '',
          宿主: 配置.宿主,
        }),
        whale_plan: () => 查台面(threadId, 配置.宿主),
        whale_common: () => 查通用称呼(threadId, 配置.宿主),
        whale_photo: () => 查图库(threadId, { 上限: 参.上限, 宿主: 配置.宿主 }),
        whale_link: () => 查记忆链(threadId, {
          记忆: typeof 参.记忆 === 'string' ? 参.记忆 : '',
          上限: 参.上限,
          工作区: 工作区(),
          宿主: 配置.宿主,
        }),
      }
      if (typeof 名 === 'string' && Object.prototype.hasOwnProperty.call(只读身份工具, 名)) {
        if (!threadId) { 发({ jsonrpc: '2.0', id, result: 结果文本('身份数据暂不可用：' + 缺线程, true) }); return }
        const r = 只读身份工具[名]()
        if (!r || !r.ok) { 发({ jsonrpc: '2.0', id, result: 结果文本((r && r.错) || '身份数据暂不可用', true) }); return }
        发({ jsonrpc: '2.0', id, result: 结果文本(r.文本 || '没有查到。') })
        return
      }

      const 身份写工具 = {
        whale_diary_write: 'diary_add',
        whale_mood_note: 'mood_note',
        whale_relation_note: 'relation_note',
        whale_sleep: 'sleep_action',
        whale_daily_plan: 'daily_plan',
        // 第六项后半：emo_* 的修改类（都在唯一写入口串行）
        whale_todo_write: 'todo_write',
        whale_scene_write: 'scene_write',
        whale_plan_write: 'plan_write',
        whale_common_write: 'common_write',
        whale_memory_manage: 'memory_manage',
        whale_relation_manage: 'relation_manage',
        whale_photo_write: 'photo_write',
      }
      if (typeof 名 === 'string' && Object.prototype.hasOwnProperty.call(身份写工具, 名)) {
        if (!threadId) { 发({ jsonrpc: '2.0', id, result: 结果文本('身份数据暂不可写：' + 缺线程, true) }); return }
        const 回 = await 发写请求({
          op: 身份写工具[名], harness: 配置.宿主, threadId, turnId, callId, workspace: 工作区(), args: 参,
        }, { 对象: '身份数据' })
        if (!回 || 回.ok !== true) {
          发({ jsonrpc: '2.0', id, result: 结果文本((回 && 回.error) || '身份数据暂不可写：铸心没开或写入口不通', true) })
          return
        }
        const r = 回.result && typeof 回.result === 'object' ? 回.result : {}
        if (r.ok) 发({ jsonrpc: '2.0', id, result: 结果文本(String(r.message || '好了')) })
        else 发({ jsonrpc: '2.0', id, result: 结果文本(String(r.message || r.error || '没写成'), true) })
        return
      }

      发({ jsonrpc: '2.0', id, error: { code: -32602, message: `Unknown tool: ${名}` } })
      return
    }

    发({ jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } })
  }

  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity })
  rl.on('line', (line) => {
    if (!line.trim()) return
    let msg
    try { msg = JSON.parse(line) } catch { 发({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }); return }
    // 通知（没有 id）不需要回，例如 notifications/initialized
    if (!msg || typeof msg !== 'object' || !Object.prototype.hasOwnProperty.call(msg, 'id')) return
    处理请求(msg).catch(() => { 发({ jsonrpc: '2.0', id: msg.id, error: { code: -32603, message: 'internal error' } }) })
  })
  rl.on('close', () => process.exit(0))

}
