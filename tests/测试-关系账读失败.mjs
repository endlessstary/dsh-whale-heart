// 测试：关系账读失败不能把整本清掉（2026-12-13，外部复核 #1）
//   node 测试-关系账读失败.mjs
//
// 覆盖（都只用临时目录和虚构的人）：
//   ① 读失败（JSON 坏了 / 路径被占成目录）→ 读的人知道「这次读不了」，写的人停手，原文件一个字不动；
//   ② 写不进（只读文件）→ 明确返回失败，原文件不动；
//   ③ 缺文件才第一次建账 —— 建出来是空的，不是把别人的卡清掉；
//   ④ 故障解除后还能正常读、正常写。
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const 假家 = fs.mkdtempSync(path.join(os.tmpdir(), 'whale-relfail-'))
process.env.USERPROFILE = 假家
process.env.HOME = 假家

const { 书文件, 读关系书, 写关系书 } = await import('../lib/关系存储.js')

let 过 = 0
const 验 = (名, 条件, 详情 = '') => { if (条件) { 过++; console.log('✓ ' + 名 + (详情 ? '  ' + 详情 : '')) } else { console.log('✗ ' + 名 + '  ' + 详情); process.exitCode = 1 } }
const 目录 = path.join(假家, '.dsh', 'emotion-memory', '关系')
const 字节 = (p) => fs.readFileSync(p, 'utf8')
const 有 = (p) => fs.existsSync(p)
const 清只读 = (p) => { try { fs.chmodSync(p, 0o666) } catch { /* ignore */ } }

// ① 正常一份账，先写进去
{
  fs.mkdirSync(目录, { recursive: true })
  const 写 = 写关系书('甲', { 关系: { 小甲: { 亲: 0.6, 敌: 0, 信: 0.5, 次: 3 } } }, { 默认: '' })
  验('正常写入返回 ok', 写 && 写.ok === true, JSON.stringify(写 && 写.错))
  验('写进去读得回来', 读关系书('甲', { 默认: '' }).关系.小甲.次 === 3)
}

// ② JSON 坏了：读要报错，写要停手，原文件一个字不动
{
  const p = 书文件('乙', '')
  fs.writeFileSync(p, '{ 这不是 JSON', 'utf8')
  const 前 = 字节(p)
  const 读 = 读关系书('乙', { 默认: '' })
  验('JSON 坏了 → 读带错', Boolean(读.错), 读.错)
  验('JSON 坏了 → 返回空表（但知道不可信）', 读.关系 && Object.keys(读.关系).length === 0)
  const 写 = 写关系书('乙', { 关系: { 新卡: { 亲: 0.9 } } }, { 默认: '' })
  验('JSON 坏了 → 写拒绝', 写.ok === false, 写.错)
  验('JSON 坏了 → 原文件一个字不动', 字节(p) === 前)
}

// ③ 路径被占成目录（模拟「文件被别的进程占着、读不了」）：读带错，写拒绝，目录还在
{
  const p = 书文件('丙', '')
  fs.mkdirSync(p)
  const 读 = 读关系书('丙', { 默认: '' })
  验('路径是目录 → 读带错', Boolean(读.错), 读.错)
  const 写 = 写关系书('丙', { 关系: { 新卡: { 亲: 0.9 } } }, { 默认: '' })
  验('路径是目录 → 写拒绝', 写.ok === false, 写.错)
  验('路径是目录 → 原目录还在', fs.statSync(p).isDirectory())
  fs.rmdirSync(p)
}

// ④ 只读文件：写不进要明说，原文件不动
{
  const p = 书文件('丁', '')
  fs.writeFileSync(p, JSON.stringify({ 版本: 1, 关系: { 小丁: { 亲: 0.4, 次: 2 } }, 未了: [], 景物: {} }, null, 2), 'utf8')
  fs.chmodSync(p, 0o444)   // Windows 上等于「只读」属性
  const 前 = 字节(p)
  const 写 = 写关系书('丁', { 关系: { 小丁: { 亲: 0.1 } } }, { 默认: '' })
  const 变了 = 字节(p) !== 前
  清只读(p)
  if (写.ok === false) {
    验('只读文件 → 写明确失败', true, 写.错)
    验('只读文件 → 原文件不动', !变了)
  } else {
    // 某些文件系统上 read-only 挡不住改名覆盖：这时至少要「写进去的是新值」
    验('只读文件 → 写返回 ok（这台机器挡不住）', 变了, String(写.ok))
  }
  const 回 = 读关系书('丁', { 默认: '' })
  验('只读那次之后账还在、读得回来', Boolean(回.关系 && 回.关系.小丁), JSON.stringify(回.关系))
}

// ⑤ 缺文件才第一次建账：建出来是空的
{
  const p = 书文件('戊', '')
  验('缺文件前确实没有', !有(p))
  const 读 = 读关系书('戊', { 默认: '' })
  验('缺文件 → 建一本空账（不算错）', !读.错 && Object.keys(读.关系 || {}).length === 0)
  验('缺文件 → 文件写出来了', 有(p))
}

// ⑥ 故障解除后：能正常写、正常读
{
  const p = 书文件('己', '')
  fs.writeFileSync(p, '{ 坏', 'utf8')
  验('先确认这次读不了', Boolean(读关系书('己', { 默认: '' }).错))
  fs.writeFileSync(p, JSON.stringify({ 版本: 1, 关系: { 小己: { 亲: 0.5, 次: 1 } }, 未了: [], 景物: {} }, null, 2), 'utf8')
  const 写 = 写关系书('己', { 关系: { 小己: { 亲: 0.7, 次: 2 } } }, { 默认: '' })
  验('修好文件后能正常写', 写.ok === true)
  验('修好文件后读得到新值', 读关系书('己', { 默认: '' }).关系.小己.亲 === 0.7)
}

// ⑦ 首次迁移：只有「文件不存在」才迁移，坏文件不拿旧状态顶替
{
  const 旧关系 = { 老卡: { 亲: 0.9 } }
  const p = 书文件('庚', '庚')   // 默认会话 → 默认.json
  fs.writeFileSync(p, '{ 坏的', 'utf8')
  const 读 = 读关系书('庚', { 默认: '庚', 旧关系 })
  验('坏文件 + 旧状态 → 不拿旧卡顶替', Boolean(读.错) && !读.迁移 && Object.keys(读.关系).length === 0, JSON.stringify(读.关系))
  fs.unlinkSync(p)
  const 再 = 读关系书('庚', { 默认: '庚', 旧关系 })
  验('文件真的不在时才迁移旧卡', 再.迁移 === true && 再.关系.老卡.亲 === 0.9)
}

// ⑧ 第二道网：拿一张空表去盖一本有卡的账 → 拒绝（读失败后手里那张空表最危险）
{
  const p = 书文件('辛', '')
  fs.writeFileSync(p, JSON.stringify({ 版本: 1, 关系: { 甲: { 亲: 0.5 }, 乙: { 亲: 0.6 } }, 未了: [{ 事: '答应的事' }], 景物: {} }, null, 2), 'utf8')
  const 写 = 写关系书('辛', { 关系: {} }, { 默认: '' })
  验('空关系表盖有卡的账 → 拒绝', 写.ok === false, 写.错)
  验('拒绝时原文件不动', JSON.parse(字节(p)).关系.甲.亲 === 0.5)
  const 写景象 = 写关系书('辛', { 景物: {} }, { 默认: '' })   // 旧的景物本来就空：不算覆盖
  验('空的景物盖空的景物 → 允许', 写景象.ok === true)
}

try { fs.rmSync(假家, { recursive: true, force: true }) } catch { /* ignore */ }
console.log('\n全过 ' + 过 + ' 项')
