// 测试用：起一个最小的铸心（stub ctx），只把唯一写入口命名管道挂起来；就绪后往 stdout 打 ready。
// 不给 run.mjs 当测试跑（文件名不是 测试-*.mjs）。
const plugin = await import(new URL('../lib/index.js', import.meta.url).href)
const 写口 = await import(new URL('../lib/写入口.js', import.meta.url).href)
const routes = {}
const ctx = {
  get: (k) => (k === 'connection' ? { requestRejection: () => null } : null),
  webServer: { register(x) { routes[x.path] = x.handler; return () => {} } },
  tools: { register() { return () => {} } },
  agents: { list: () => [], get: () => null },
  effect: (cb, title) => { if (!title || !title.includes('挂载注入')) cb() },
  on: () => {}, interval: () => {},
  llm: { async *stream() { throw Error('not allowed') } },
}
plugin.apply(ctx)
const 睡 = (ms) => new Promise((r) => setTimeout(r, ms))
for (let i = 0; i < 60; i++) {
  if (写口.读token(写口.默认配置目录())) break
  await 睡(50)
}
await 睡(250)
process.stdout.write('ready\n')
setInterval(() => {}, 3600000)
