import './_isolated.mjs'
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import { 景物账, 景物文件, 提交景物 } from '../lib/景物账.js'
import { 查记忆 } from '../lib/只读桥.js'
import { 查关系 } from '../lib/身份查询.js'
import { 查景物 } from '../lib/更多查询.js'
import { 写景物 } from '../lib/景物.js'
import { 景物线索, 关联景物, 同场补充 } from '../lib/景物联动.js'
import { 找挂图, 全部关系名 } from '../lib/关系存储.js'
import { 读记忆 } from '../lib/memory.js'
import { 发写请求 } from '../lib/写入口.js'

const dsh = process.env.DSH_HOME
const emo = path.join(dsh, 'emotion-memory')
const 路 = (...args) => path.join(emo, ...args)
const 写 = (f,j) => { fs.mkdirSync(path.dirname(f), {recursive:true}); fs.writeFileSync(f,JSON.stringify(j)) }
const 读 = f => JSON.parse(fs.readFileSync(f,'utf8'))
const T = 'a0000000-0000-4000-8000-000000000001'
const B = 'a0000000-0000-4000-8000-000000000002'
const 绑定 = { c1:'A', c2:'A', coff:'A', ['codex:'+T]:'A', ['codex:'+B]:'B' }
const 绑 = () => 写(路('人设卡.json'), { 卡: [{ id:'A', 名:'甲' }, { id:'B', 名:'乙' }], 绑定 })
绑()
写(path.join(dsh,'worlds','default','life.json'), {homeSessionId:'c1'})
写(path.join(dsh,'fish-memory-config.json'), { 模式:'session', policy:{ dailyQuota:50, autoExpand:false } })
写(路('config.json'), { 注入:true, 首次引导:false, 不记关系会话:['coff'], 记忆注入:true,
  景物注入:true, 向量检索:false, 自动扩词:false, 自发想起:false, 事实每轮:0, 联想:false })
const 家档 = 路('关系','默认.json')
写(家档,{关系:{小明:{亲:0.6,次:1,看法:'安静',总结:'话少'}},未了:[{事:'画画'}],景物:{
  海边:{类:'场景',别名:['沙滩'],图:'img-aaaaaaa',好恶:0.2,次数:8,更新:'2025-01-01',看法:'怕浪',总结:'好大声'},
  钢盆:{类:'物品',别名:['钢盔'],显示:'饭盆',看法:'开心',总结:'装饭'}}})
写(路('关系','会话-c2.json'),{景物:{海边:{类:'场景',别名:['海岸'],好恶:0.9,次数:3,更新:'2026-01-01'},
  厨房:{类:'场景',别名:['小屋']},卧室:{类:'场景',别名:['小屋']}}})
写(路('关系','会话-coff.json'),{景物:{不读我:{}}})
const 原 = fs.readFileSync(家档,'utf8')
assert.match(查景物(T,{名字:'海岸'}).文本,/海边/)
assert.equal(fs.existsSync(景物文件('A')),false)
assert.equal(fs.existsSync(路('人设卡数据','旧账认领.json')),false)
const 睡 = ms => new Promise(r=>setTimeout(r,ms))
// ── B. DSH 插件层（工具 / 共享 / 变动播报 / 候选） ──
const agentsList = []
function 造agent(id) {
  const evs = []
  const tools = {}
  const turnStops = []
  const 会 = {
    id: 'session-' + id,
    snapshotEvents: () => evs.slice(),
    append(role, text) {
      const e = { seq: evs.length, type: role + '/message', data: { role, content: [{ type: 'text', text }], source: { kind: role } } }
      evs.push(e)
      return e
    },
  }
  const a = {
    session: 会, tools, turnStops, options: { provider: 'offline', model: 'stub' }, sections: {}, 注入: () => '',
    ctx: {
      on: (ev, cb) => { if (ev === 'agent/turn-stopping') turnStops.push(cb); return () => {} },
      systemPrompt: {
        context: (o) => { if (o && o.name === 'emotion-memory-mood') a.注入 = o.text; return () => {} },
        section: (o) => { if (o && o.name) a.sections[o.name] = o; return () => {} },
      },
      tools: { register(t) { tools[t.name] = t; return () => {} } },
    },
  }
  agentsList.push(a)
  return a
}
const c1 = 造agent('c1'), c2 = 造agent('c2'), coff = 造agent('coff')
const routes = {}
const ctx = {
  get: (k) => (k === 'connection' ? { requestRejection: () => null } : null),
  webServer: { register(r) { routes[r.path] = r.handler; return () => {} } },
  tools: { register() { return () => {} } },
  agents: { list: () => agentsList, get: (id) => agentsList.find((a) => a.session.id === id) || null },
  sessions: { get: (id) => { const a = agentsList.find((x) => x.session.id === id); return a ? a.session : null } },
  sessionTitle: { get: () => null },
  effect: cb => cb(),
  on() {}, interval() {},
  llm: { async *stream() { throw Error('offline') } },
}
const 插件 = await import(new URL('../lib/index.js', import.meta.url).href)
插件.apply(ctx)
await 睡(300)
try {
  const 面板 = async (url, body) => {
    const origin = 'http://127.0.0.1:3080'
    const req = new Request(origin+'/dsh-whale-heart/'+url, {
      headers: { origin, 'content-type':'application/json' },
      ...(body ? {method:'POST',body:JSON.stringify(body)} : {}),
    })
    let out
    await routes[new URL(req.url).pathname](req, {writeHead(){},end(s){out=JSON.parse(s)}})
    return out
  }
  const 账 = 景物账('c2',{只读:false})
  assert.equal(账.错,undefined)
  assert.equal(账.表.海边.好恶,0.9)
  assert.equal(账.表.海边.图,'img-aaaaaaa')
  assert.equal(账.表.海边.次数,8)
  assert.equal(账.表.海边.看法,'怕浪')
  assert.deepEqual(账.表.海边.别名.sort(),['沙滩','海岸'].sort())
  assert.ok(!账.表.不读我 && 账.提示.includes('重名'))
  assert.equal(找挂图('img-aaaaaaa').挂.length,1)
  const 词 = 全部关系名()
  assert.ok(['钢盆','饭盆','钢盔','海边','小明'].every((w) => 词.includes(w)), JSON.stringify(词))
  const 撞 = 关联景物('c1','厨房').字段
  assert.equal(景物线索(账,'小屋').关联命中(撞),false)
  assert.equal(景物线索(账,'其他',[{事:'去厨房做晚饭'}]).关联命中(撞),true)
  assert.equal(景物账('coff').关,true)
  const 人 = args => c1.tools.emo_view.execute({名字:'小明', ...args})
  const 景 = args => c2.tools.emo_scene.execute(args)
  assert.match((await 人({看法:'过去安静，现在开朗'})).message,/系统提醒/)
  assert.doesNotMatch((await 人({看法:'过去安静，现在开朗'})).message,/系统提醒/)
  assert.ok((await 人({总结:'开朗'})).ok)
  assert.equal(读(路('人设卡数据','A','关系.json')).关系.小明.看法,'过去安静，现在开朗')
  assert.match((await 景({名字:'海岸',看法:'渐渐喜欢海浪'})).message,/系统提醒/)
  assert.match((await 景({名字:'饭盆',看法:'原来喜欢，现在很喜欢'})).message,/系统提醒/)
  assert.doesNotMatch((await 景({名字:'饭盆',看法:'现在最喜欢',总结:'最珍贵'})).message,/系统提醒/)
  assert.equal(提交景物(账,账.表),false)
  assert.equal(景物账('c1').表.钢盆.总结,'最珍贵')
  let i=0
  const 记 = async args => {
    const r = await 发写请求({op:'remember', harness:'codex', threadId:T, turnId:'t', callId:'r'+(++i),
      args:{scope:'global', ...args}}, {配置目录:dsh, 对象:'记忆', 超时毫秒:8000})
    assert.ok(r.ok && r.result.ok,JSON.stringify(r))
    return r.result.message
  }
  assert.match(await 记({text:'主人说以后不会让我饿肚子',place:'钢盔',scene:'周末'}),/已关联物品/)
  assert.match(await 记({text:'白云像棉花糖',place:'小屋',scene:'周末'}),/多张/)
  assert.match(await 记({text:'晴天在门口发现几粒种子',place:'不存在'}),/没关联/)
  const 条 = 读记忆('codex:'+T).条目.find(x=>x.text.includes('饿肚子'))
  assert.equal(条.景物.编号,账.表.钢盆.编号)
  assert.equal(条.景物.当时名,'饭盆')
  assert.match(查记忆(T,'钢盔').文本,/棉花糖/)
  assert.match(查记忆(T,'钢盔').文本,/最珍贵/)
  assert.doesNotMatch(查记忆(B,'钢盔').文本,/棉花糖|饿肚子/)
  const 手查 = await c1.tools.emo_recall.execute({关键词:'钢盔'})
  assert.match(手查,/饿肚子/)
  assert.match(手查,/同一场景.*棉花糖/)
  c1.session.append('user','钢盔在哪里')
  const 注入 = await c1.注入()
  assert.match(注入,/饿肚子/)
  assert.match(注入,/棉花糖/)
  assert.equal(注入.split('最珍贵').length,2)
  await 记({text:'展示柜放在南门楼梯口',place:'钢盆',fact_key:'展馆.展示柜'})
  const 旧条 = 读记忆('codex:'+T).条目.find(x=>x.text.includes('南门楼梯口'))
  await 记({text:'展示柜放在北门长廊',fact_key:'展馆.展示柜',supersedes:旧条.id,supersede_reason:'误记'})
  const 订正 = await c1.tools.emo_recall.execute({id:旧条.id})
  assert.match(订正,/当时记错了/)
  assert.match(订正,/现在记的是：展示柜放在北门长廊/)
  assert.match(订正,/最珍贵/)
  assert.ok((await 景({名字:'钢盆',改名为:'食盆'})).ok)
  assert.equal(景物账('c1').表.钢盆.编号,条.景物.编号)
  assert.ok((await 景({名字:'大盆',好恶:0.5})).ok)
  assert.ok((await 景({名字:'大盆',并入:'钢盆'})).ok)
  assert.match(查记忆(T,'大盆').文本,/当时叫「饭盆」/)
  const 当前 = 景物账('c1')
  const 新 = 写景物({},'大盆',{看法:'一只新盆'}).表
  assert.ok(提交景物(当前,新))
  assert.equal(景物线索(景物账('c1'),'大盆').关联命中(条),false)
  assert.equal(fs.readFileSync(家档,'utf8'),原)
  assert.ok((await c1.tools.emo_scene.execute({名字:'图书馆',类:'场景',看法:'安静'})).ok)
  assert.match(关联景物('c2','图书馆').回执,/已关联场景/)
  const 无 = 景物账('独立',{只读:false})
  assert.ok(提交景物(无,写景物({},'窗户',{好恶:0.3}).表))
  assert.ok(景物账('独立').表.窗户 && !景物账('c2').表.窗户)
  assert.equal(找挂图('img-aaaaaaa').挂.length,0)
  // 新绑入的旧会话不自动把内容倒进已有账，唯有主人面板可以确认。
  绑定.late='A'; 绑()
  写(路('关系','会话-late.json'),{景物:{花园:{类:'场景'},大盆:{看法:'不该覆盖'}}})
  const 旧 = (await 面板('state?session=late')).旧账确认[0]
  assert.ok(旧?.数 === 1 && 旧.跳过 === 1)
  assert.ok(!景物账('c2').表.花园)
  const 确认 = { 动作:'确认旧账', ...旧 }
  assert.equal((await 面板('persona',{...确认,签:'wrong'})).ok,false)
  assert.equal((await 面板('persona',确认)).ok,true)
  assert.equal((await 面板('persona',确认)).ok,false)
  assert.ok(景物账('c2').表.花园)
  assert.equal(景物账('c2').表.大盆.看法,'一只新盆')
  绑定.c1='B'; 绑()
  assert.deepEqual((await 面板('state?session=c1')).旧账确认,[])
  assert.doesNotMatch(查关系(B,'小明').文本,/开朗|话少/)
  assert.equal(景物账('c1').表.海边,undefined)
  assert.ok((await 人({看法:'B 的朋友'})).ok)
  assert.ok(!读(路('人设卡数据','B','关系.json')).关系.小明.总结)
  assert.ok((await c1.tools.emo_scene.execute({名字:'饭盆',看法:'B 的盆'})).ok)
  const 乙 = 景物线索(景物账('c1'),'饭盆')
  assert.equal(乙.关联命中(条),false)
  assert.equal(乙.附注(条),'（当时的景物「饭盆」）')
  const 主 = {id:'a',scene:'周末',场:'甲'}
  const 补 = 同场补充([主,{id:'b',scene:'周末',text:'旧',已被取代:{}},{id:'c',scene:'周末',text:'新'}, {id:'d',场:'甲',text:'同事件'}, {id:'e',scene:'周末',text:'满'}],[主])
  assert.deepEqual(补(主).map(x=>x.id),['d','c'])
  assert.deepEqual(补(主),[])
  fs.writeFileSync(景物文件('A'),'{')
  assert.equal((await 景({名字:'图书馆',好恶:1})).ok,false)
  assert.equal(查景物(T).ok,false)
  assert.equal(fs.readFileSync(景物文件('A'),'utf8'),'{')
  console.log('景物共享、认领、总结、记忆双向关联与换卡隔离通过')
  process.exit(0)
} catch (e) { console.error(e); process.exit(1) }
