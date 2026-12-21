// lib/写入口.js —— 铸心唯一写入口的本机 IPC（2026-12-18）
//   DSH 里的铸心插件启动一个本机命名管道（Windows）接收有限写入（目前只有 remember）；
//   Codex 的 bridge 只发请求，不直接改记忆 JSON。DSH 没开 → 明确回「暂不可写」，绝不退回直接写文件。
//   管道名 / 令牌文件按同一个 DSH_HOME（或 ~/.dsh）算，服务端与客户端各算各的，必须一致。
import net from 'node:net'
import { createHash, randomBytes } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

/** 跟 记忆后端.js 的 CFG_DIR 同一套算法（DSH_HOME 优先，否则 ~/.dsh）。 */
export function 默认配置目录() {
  return process.env.DSH_HOME || join(homedir(), '.dsh')
}

export function 写入口端点(配置目录 = 默认配置目录()) {
  const 归一 = String(配置目录 || '').replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
  const 号 = createHash('sha1').update(归一).digest('hex').slice(0, 12)
  if (process.platform === 'win32') return '\\\\.\\pipe\\dsh-whale-heart-' + 号
  return join(配置目录, 'emotion-memory', 'writer.sock')
}

export function 写入口token文件(配置目录 = 默认配置目录()) {
  return join(配置目录, 'emotion-memory', '.writer-token')
}

/** 服务端启动时确保 token 存在（同一用户的本机文件）。 */
export function 确保token(配置目录 = 默认配置目录()) {
  const 文件 = 写入口token文件(配置目录)
  try {
    const 旧 = readFileSync(文件, 'utf8').trim()
    if (旧) return 旧
  } catch { /* 没有就新建 */ }
  const 新 = randomBytes(16).toString('hex')
  mkdirSync(dirname(文件), { recursive: true })
  writeFileSync(文件, 新, { encoding: 'utf8', mode: 0o600 })
  return 新
}

export function 读token(配置目录 = 默认配置目录()) {
  try { return readFileSync(写入口token文件(配置目录), 'utf8').trim() } catch { return '' }
}

/**
 * 向正在运行的铸心写入口发一次请求（一次一问一答，超时就放弃）。
 * 对象：报错时的主语（'记忆' / '人设卡'），只影响提示文字。
 * @returns {Promise<{ok:true, result:any, id?:string} | {ok:false, error:string}>}
 */
export function 发写请求(请求, { 配置目录 = 默认配置目录(), 超时毫秒 = 20000, 对象 = '记忆' } = {}) {
  const 前缀 = 对象 + '暂不可写：'
  return new Promise((resolve) => {
    const token = 读token(配置目录)
    if (!token) { resolve({ ok: false, error: 前缀 + '铸心没开（找不到写入服务）' }); return }
    let 结束 = false
    let 计时 = null
    let sock = null
    let 已发出 = false
    const 了 = (v) => {
      if (结束) return
      结束 = true
      if (计时) clearTimeout(计时)
      try { if (sock) sock.destroy() } catch { /* ignore */ }
      resolve(v)
    }
    const 发后断了 = () => ({
      ok: false,
      ...(已发出
        ? { 未确认: true, error: '结果未确认：写入请求已发出，但没等到回包（可能已经生效，请再查一下）' }
        : { error: 前缀 + '铸心没开或写入口不通' }),
    })
    计时 = setTimeout(() => 了(已发出
      ? { ok: false, 未确认: true, error: '结果未确认：写入请求已发出，但没等到回包（可能已经生效，请再查一下）' }
      : { ok: false, error: 前缀 + '写入口超时' }), 超时毫秒)
    try {
      sock = net.connect(写入口端点(配置目录))
    } catch { 了({ ok: false, error: 前缀 + '写入口起不来' }); return }
    let 收 = ''
    sock.setEncoding('utf8')
    sock.on('connect', () => {
      try { sock.write(JSON.stringify({ id: 'w1', ...请求, token }) + '\n'); 已发出 = true }
      catch { 了({ ok: false, error: 前缀 + '请求发不出去' }) }
    })
    sock.on('data', (块) => {
      收 += 块
      if (收.length > 256 * 1024) { 了({ ok: false, ...(已发出 ? { 未确认: true } : {}), error: '回包太大' }); return }
      const i = 收.indexOf('\n')
      if (i < 0) return
      try { 了(JSON.parse(收.slice(0, i))) } catch { 了({ ok: false, 未确认: true, error: '结果未确认：回包坏了' }) }
    })
    sock.on('error', () => 了(发后断了()))
    sock.on('close', () => 了(发后断了()))
  })
}
