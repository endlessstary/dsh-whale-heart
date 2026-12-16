// 测试：某个工具的 tools.register 抛错时，不能静默消失——diag.log 要留一行，其他工具照常挂。
import './_isolated.mjs'
import fs from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'

const plugin = await import(new URL('../lib/index.js', import.meta.url).href)
const agents = []
const registered = []
const ctx = {
  get: (k) => (k === 'connection' ? { requestRejection: () => null } : null),
  webServer: { register() { return () => {} } },
  tools: { register() { return () => {} } },
  agents: { list: () => agents, get: (id) => agents.find((a) => a.session.id === id) },
  effect: (cb, title) => { if (!title || !title.includes('挂载注入')) cb() },
  on: () => {},
  interval: () => {},
  llm: { async *stream() { throw Error('not allowed') } },
}
const agent = {
  session: { id: 'session-htest' },
  options: { provider: 'offline', model: 'stub' },
  ctx: {
    on: () => {},
    systemPrompt: { context: () => {}, section() {} },
    tools: {
      register(x) {
        if (x && x.name === 'emo_mood') throw new Error('boom-register')
        registered.push(x && x.name)
        return () => {}
      },
    },
  },
}
agents.push(agent)
plugin.apply(ctx)

let 过 = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) { 过++; console.log('✓ ' + 名 + (详情 ? '  ' + 详情 : '')) } else { console.log('✗ ' + 名 + '  ' + 详情); process.exitCode = 1 } }
const log = join(homedir(), '.dsh', 'emotion-memory', 'diag.log')
const 文 = fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : ''
验('失败的工具名 / key / 错误写进了 diag.log', 文.includes('挂不上 emo_mood') && 文.includes('key=htest') && 文.includes('boom-register'), 文.split('\n').filter((x) => x.includes('挂不上')).slice(-1).join(''))
验('后面的工具没有被连累，照常挂上', registered.includes('emo_sleep'))

console.log('\n全过 ' + 过 + ' 项')
