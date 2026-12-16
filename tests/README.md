# 测试

仓库内的测试都在这里，直接在仓库根目录运行：

```powershell
npm test                       # 跑 tests/测试-*.mjs 全部
node tests/run.mjs 测试-回忆.mjs  # 只跑某一个
```

- 每个测试在独立进程里跑，cwd 固定为仓库根目录；测试用 `import.meta.url` 找 `lib/` 和 `client.js`，不依赖本机绝对路径。
- 测试都先在系统临时目录里建自己的假 `DSH_HOME` / `APPDATA`，不会读写真实记忆。
- 少数测试会加载 `@deepseek-ai/dsh-session`（模拟真实会话）；默认从 `%APPDATA%\npm\node_modules\@deepseek-ai\dsh\...` 找。装在别处时设环境变量 `WHALE_SESSION_MODULE` 指向它的 `lib/index.js`。
- `npm test` 不包含 `测试-B站归身.mjs`、`测试-看过提示.mjs`、`测试-眼输出校验.mjs`——它们测的是 `dsh-whale-body` / `dsh-bili-eyes`，留在 `D:\dsh-migrate`。
