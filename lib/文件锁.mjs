// lib/文件锁.mjs —— 同一份本机 JSON 的跨进程「读-改-写」排队锁（2026-12-18）
//   锁文件是 `<文件>.lock`（'wx' 原子创建）；拿不到就短等；太旧（进程崩了留下的）当过期清掉。
//   持锁期间调用方同步做完读-改-写；调用方自己要保证任务不抛未捕获异常（finally 也会放锁）。
import { mkdirSync, openSync, closeSync, writeSync, unlinkSync, statSync } from 'node:fs'
import { dirname } from 'node:path'

export function 带文件锁(文件, 任务, { 超时毫秒 = 5000, 过期毫秒 = 15000, 名字 = '文件' } = {}) {
  const 锁 = 文件 + '.lock'
  mkdirSync(dirname(文件), { recursive: true })
  const 起 = Date.now()
  let fd = -1
  while (fd < 0) {
    try { fd = openSync(锁, 'wx') }
    catch (e) {
      // Windows 上别人正在释放锁 / 删除锁文件时，open('wx') 可能先报 EPERM / EACCES（不是真没权限），按「被占用」继续等
      if (!e || (e.code !== 'EEXIST' && e.code !== 'EPERM' && e.code !== 'EACCES')) throw e
      try {
        const st = statSync(锁)
        if (Date.now() - st.mtimeMs > 过期毫秒) { try { unlinkSync(锁) } catch { /* 别人先清了 */ } }
      } catch { /* 锁刚被释放，马上重试 */ }
      if (fd < 0) {
        if (Date.now() - 起 > 超时毫秒) throw new Error(名字 + '正被别的程序写入，稍后再试')
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 15)
      }
    }
  }
  try {
    try { writeSync(fd, process.pid + ' ' + new Date().toISOString()) } catch { /* 锁已经拿到 */ }
    return 任务()
  } finally {
    try { closeSync(fd) } catch { /* ignore */ }
    try { unlinkSync(锁) } catch { /* ignore */ }
  }
}
