// 测试：/dsh-whale-heart/* 管理接口的准入（host 拒绝 / 跨站 / 非本机 Origin 都 403，本机放行）。
import './_isolated.mjs'
import { fileURLToPath } from 'node:url'

const plugin = await import(new URL('../lib/index.js', import.meta.url).href)
const routes = {}
const ctx = {
  get: (k) => (k === 'connection' ? { requestRejection: (req) => req.__reject || null } : null),
  webServer: { register(x) { routes[x.path] = x.handler; return () => {} } },
  tools: { register() { return () => {} } },
  agents: { list: () => [], get: () => null },
  effect: (cb, title) => { if (!title || !title.includes('挂载注入')) cb() },
  on: () => {},
  interval: () => {},
  llm: { async *stream() { throw Error('not allowed') } },
}
plugin.apply(ctx)

let 过 = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) { 过++; console.log('✓ ' + 名 + (详情 ? '  ' + 详情 : '')) } else { console.log('✗ ' + 名 + '  ' + 详情); process.exitCode = 1 } }
const call = async (path, headers = {}, reject = null) => {
  let code = 0
  let body = ''
  await routes[path]({ headers, url: path, method: 'GET', __reject: reject }, {
    writeHead(c) { code = c },
    end(x) { body = String(x || '') },
  })
  return { code, body }
}

const p = '/dsh-whale-heart/version'
验('路由已挂上', typeof routes[p] === 'function')
const 跨站 = await call(p, { 'sec-fetch-site': 'cross-site' })
验('跨站请求被拦（403）', 跨站.code === 403 && 跨站.body.includes('management_forbidden'), 跨站.code + ' ' + 跨站.body.slice(0, 80))
const 坏源 = await call(p, { origin: 'https://evil.example' })
验('非本机 Origin 被拦（403）', 坏源.code === 403, 坏源.code + ' ' + 坏源.body.slice(0, 80))
const 宿主拒 = await call(p, {}, 403)
验('宿主 requestRejection 拒绝时被拦（403）', 宿主拒.code === 403, 宿主拒.code + ' ' + 宿主拒.body.slice(0, 80))
const 本机 = await call(p, { origin: 'http://127.0.0.1:3080' })
验('本机同源请求放行', 本机.code === 200, 本机.code + ' ' + 本机.body.slice(0, 80))

console.log('\n全过 ' + 过 + ' 项')
