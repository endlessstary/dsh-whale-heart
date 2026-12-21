# Claude Code 桥（铸心）

2026-12-18（跨 harness 第八项）。和 Codex 用**同一套桥**：同一份工具表（`bridge/mcp-core.mjs`）、同一套只读查询（`lib/只读桥.js`、`lib/身份查询.js`、`lib/更多查询.js`）、同一个唯一写入口、同一套人设卡 / 记忆 / 身份数据。
工具的参数、读写范围、字段白名单、失败提示，都见 `docs/codex-只读桥.md`，这里只写 Claude Code 这边怎么装、和 Codex 不一样的地方。

## 要装的三样

### 1. MCP：`.mcp.json`

项目根的 `.mcp.json`（或用户级 `~/.claude.json` 的 mcpServers / `claude mcp add --scope user`）：

```json
{
  "mcpServers": {
    "whale-heart": {
      "command": "node",
      "args": ["<仓库目录>/bridge/claude-mcp.mjs"]
    }
  }
}
```

### 2. 钩子：`~/.claude/settings.json`（或项目 `.claude/settings.json`）

```json
{
  "hooks": {
    "SessionStart": [
      { "hooks": [ { "type": "command", "command": "node \"<仓库目录>/bridge/claude-hook.mjs\"" } ] }
    ],
    "UserPromptSubmit": [
      { "hooks": [ { "type": "command", "command": "node \"<仓库目录>/bridge/claude-hook.mjs\"" } ] }
    ],
    "Stop": [
      { "hooks": [ { "type": "command", "command": "node \"<仓库目录>/bridge/claude-hook.mjs\"" } ] }
    ]
  }
}
```

`<仓库目录>` 写实际路径（例如 `D:/plugins/dsh-whale-heart`）。改完钩子设置后重开 Claude Code 会话。

### 3. `CLAUDE.md`（项目根或 `~/.claude/CLAUDE.md`）

```markdown
## 铸心

我的记忆、心情、关系、日记、未了、景物、此刻手头都在「铸心」（DSH 的 dsh-whale-heart 插件）里。

- 查：`whale_recall`（记忆）、`whale_mood` / `whale_relation` / `whale_diary` / `whale_who`、
  `whale_todo` / `whale_scene` / `whale_plan` / `whale_common` / `whale_photo` / `whale_link`
- 写：`whale_remember`、`whale_diary_write`、`whale_mood_note`、`whale_relation_note`、`whale_sleep`、
  `whale_todo_write`、`whale_scene_write`、`whale_plan_write`、`whale_common_write`、
  `whale_memory_manage`、`whale_relation_manage`、`whale_photo_write`

想写就写，不写也行（和 DSH 里的 emo_* 一样）；写不了时工具会明确说暂不可写，别直接改文件。

@AGENTS.md
```

（`@AGENTS.md` 是 Claude Code 的导入写法，把项目里的人设文件带进来；也可以不用导入、直接把内容放进 `CLAUDE.md`。）

## 会话身份与绑定

- 绑定表里的逻辑键是 `claude:<session_id>`（Claude Code 钩子 stdin 里的 `session_id`）；记忆后端会话号是 `session-claude:<session_id>`（库文件名 `session-claude~003A<id>.json`）。
- 没绑卡 = 「无卡」组；人设卡坏了 / 绑的卡已删 / 悬空 → 不可用，不退回无卡组。
- 绑定 / 换卡 / 解绑（走 DSH 写入口，和 Codex 一样）：

```powershell
node bridge/whale-bind.mjs bind <session_id> <卡名或卡id> --claude
node bridge/whale-bind.mjs bind claude:<session_id> <卡名或卡id>   # 也可以带 claude: 前缀
node bridge/whale-bind.mjs bind <session_id> <卡名或卡id> --claude --mode inherit   # 继承本会话会话层存活记忆（缺省封存）
node bridge/whale-bind.mjs unbind <session_id> --claude
node bridge/whale-bind.mjs list
```

- 换卡规则（和 DSH / Codex 一样）：缺省封存旧卡的会话层，`--mode inherit` 继承独立副本；解绑按封存；
  换卡记录落 `~/.dsh/emotion-memory/换卡记录.json`，每会话的待截断边界在 `~/.dsh/emotion-memory/换卡边界/`；
  UserPromptSubmit 注入三档上下文归属提示（换卡后第一轮完整新人设 + 换卡说明，第二、三轮简短提醒，之后一句身份标记）。
  恢复卡后勾选接回 Claude 会话时按 `claude:<session_id>` 宿主记绑定、换卡记录与提示，不会被当成 DSH 会话。

- **会话号从哪来**（2026-12-19 GPT 复核后的规则）：
  - `claude-mcp.mjs` 进程启动时先看环境变量 `CLAUDE_CODE_SESSION_ID` / `CLAUDE_SESSION_ID`，有就**钉住**；
    没有才按启动 `cwd` 取**完全同目录**的指针（`SessionStart` / `UserPromptSubmit` 写进 `~/.dsh/emotion-memory/外部会话指针.json`），拿到就钉住；
    不再往上 / 往下猜父子目录。
  - 环境变量和指针一开始就对不上，或指针钉住的进程后来同目录换了别的会话 → 按「会话身份冲突」拒绝工具读写，不偷偷换人。
    都没有就明确说「找不到这个 Claude Code 会话」，不猜一个。
  - 限制：同一个工作区同时开多个 Claude Code 会话、又没有环境变量区分时，指针只能指向最近说话的那个 —— 这时以环境变量为准，或一个工作区只开一个会话 / 分开目录。
- 工具调用号用 `_meta["claudecode/toolUseId"]`（同一调用重投不重复写；同号换内容拒绝）。Claude Code 没有 turn id，外部来源里轮次固定记 `turn:claude`。

## 钩子做什么

- `SessionStart`：把绑定的人设卡四段作为 `additionalContext` 交给 Claude Code。
- `UserPromptSubmit`：注入【身份摘要】（当前心情 / 这一轮提到的相关人物；和 Codex 共用 `config.json` 的 `外部注入心情` / `外部注入人物` 开关）→【别处的变化】（同卡别的会话 / 别的 harness 的变动播报，2026-12-19）→【历史记忆】（只读查记忆），顺序是 换卡提示 → 身份摘要 → 变动播报 → 历史记忆；顺手暂存这一轮用户原话（给 Stop 用；记下提交时的人设卡 id / 绑定版本）。配置读不了 / JSON 坏了按候选关闭处理，不暂存原文。
- `UserPromptSubmit` 还做「醒来检查」（2026-12-19）：主线程真实非空输入、本会话开着睡眠、卡上挂着至少半小时的报睡时，经写入口发 `wake_check`（只带卡 id / 本会话绑定版本 / 睡眠段 ID / 宿主线程和请求身份，不带正文；0.8 秒超时不挡聊天），由写入口在卡锁里核对睡眠段后结算，来源记 `claude:<会话号>`。播报 / 醒来检查的开关和边界同 Codex（见 `codex-只读桥.md`「变动播报与外部醒来检查」）：关闭播报时也推进游标（不补发）、旧绑定代次的迟到确认被拒、配置文件坏时跳过新增自动动作、Stop 候选按本会话版本核对（老暂存兼容）。
- `Stop`：只把「用户原话 + `last_assistant_message`」发给写入口（`op: stop_candidates`），**只生成落账候选**（`外部落账候选.json`），不写记忆库；空正文 / `stop_hook_active` / 子代理 / 缺用户原话都跳过；收尾前核对提交时的卡与绑定版本（中途换卡就跳过旧轮）；没有可靠轮次，两条用户原话叠着没收尾（重叠）就跳过、不勉强配对（用掉即清）。0.8 秒没回包也收尾，不挡 Claude Code。
- `SessionStart` / `UserPromptSubmit` 写会话指针；`Stop` **不再改指针**（迟到的收尾不该切走别的进程认的会话）。任何错误 / 无结果都输出 `{}`，不打断聊天。子代理事件（带 `agent_id` / `agent_type`）跳过。

## 注意

- 需要较新的 Claude Code：Stop 的 `last_assistant_message`、MCP 调用的 `_meta["claudecode/toolUseId"]`。旧版本缺了也能用，只是 Stop 不生成候选、调用号去重不起作用。
- DSH（铸心）开着：查询直接读文件；写入经唯一写入口，DSH 没开就明确报「…暂不可写」，不退回直接写文件。
- 聊天记录、会话层记忆、未了 / 此刻手头 / 目标栈都跟着 Claude Code 会话；同卡共享的是人设卡、全局 / 区域层记忆、心情 / 精力 / 睡眠、人际、场景、物品、日记。记忆的 `place` 可以填写场景或物品名，`scene` 记录场合。
  同一张人设卡其他会话的会话层：手动 `whale_recall` / `emo_recall` 能看到（标「来自同卡另一间会话」），自动注入 / 联想 / 忽然想起不含这些。
