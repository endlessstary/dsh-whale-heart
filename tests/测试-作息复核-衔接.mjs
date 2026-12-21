// 测试：作息复核的睡眠衔接场景（2026-12-20，来自 GPT 的作息衔接复测脚本；隔离临时目录与模拟判定）
//   分句识别（计划/回顾/否定不报睡）、另一间重复晚安沿用原段、一直没睡着赶在结算前作废。
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { syncBuiltinESMExports } from 'node:module'
import { pathToFileURL } from 'node:url'
import { fileURLToPath } from 'node:url'

const 根 = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const 家 = fs.mkdtempSync(path.join(os.tmpdir(), 'whale-change-'))
const dsh = path.join(家, '.dsh')
const emo = path.join(dsh, 'emotion-memory')
const fish = path.join(dsh, 'fish-memory')
Object.assign(process.env, {
  APPDATA: 家, LOCALAPPDATA: 家, DSH_HOME: dsh, DSH_PROFILE_DIR: 家, DSH_HOST_MODULES: 家,
  USERPROFILE: 家, HOME: 家,
})
os.homedir = () => 家
process.chdir(家)
syncBuiltinESMExports()
globalThis.fetch = () => { throw Error('offline') }
for (const d of [emo, fish, path.join(emo, '关系'), path.join(dsh, 'worlds', 'default')]) fs.mkdirSync(d, { recursive: true })

const T1 = 'a0000000-0000-4000-8000-000000000001'
const T2 = 'a0000000-0000-4000-8000-000000000002'
const TC = 'a0000000-0000-4000-8000-000000000003'
const 卡文件 = path.join(emo, '人设卡.json')
fs.writeFileSync(卡文件, JSON.stringify({
  卡: [{ id: 'A', 名: '甲' }],
  绑定: { s1: 'A', s2: 'A', s3: 'A', ['codex:' + T1]: 'A', ['codex:' + T2]: 'A', ['claude:' + TC]: 'A' },
  绑定版本: 0, 会话版本: {},
}, null, 2), 'utf8')
const 基配 = {
  注入: true, 自动变动播报: true, 外部注入心情: true, 外部注入人物: true, 主人名字: '',
  首次引导: false, 关系账: true, 关系进注入: false, 短期计划: false, 目标栈: false, 景物注入: false,
  记忆注入: false, 向量检索: false, 自动扩词: false, 绑定模式: '全部', 底色注入: false,
  节律时区: 'Asia/Shanghai', 睡眠回复: 45, 不记睡眠会话: [],
}
fs.writeFileSync(path.join(emo, 'config.json'), JSON.stringify(基配), 'utf8')
fs.writeFileSync(path.join(dsh, 'fish-memory-config.json'), JSON.stringify({ 模式: 'session', policy: { dailyQuota: 50, autoExpand: false } }), 'utf8')

const 变动账 = await import(pathToFileURL(path.join(根,'lib','变动账.js')).href)
const 卡数据 = await import(pathToFileURL(path.join(根,'lib','卡数据.js')).href)
const 插件 = await import(pathToFileURL(path.join(根,'lib','index.js')).href)

let pass = 0, fail = 0
const 验 = (名, 条件, 详情 = '') => { console.log(条件?'PASS':'REVIEW',名,详情); if (条件) pass++; else { fail++ } }
const 睡 = (ms) => new Promise((r) => setTimeout(r, ms))
const H = 3600000

// ── 假 agent（只够注入 / 工具 / 轮尾） ──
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
const s1 = 造agent('s1'), s2 = 造agent('s2'), s3 = 造agent('s3')
const ctx = {
  get: (k) => (k === 'connection' ? { requestRejection: () => null } : null),
  webServer: { register() { return () => {} } },
  tools: { register() { return () => {} } },
  agents: { list: () => agentsList, get: (id) => agentsList.find((a) => a.session.id === id) || null },
  sessions: { get: (id) => { const a = agentsList.find((x) => x.session.id === id); return a ? a.session : null } },
  sessionTitle: { get: () => null },
  effect: (cb, title) => { if (!title || title.includes('挂载注入')) cb() },
  on() {}, interval() {},
  llm: { async *stream() { throw Error('offline') } },
}
const 实例 = 插件.apply(ctx)
const 配置 = 实例.配置()
const 账读 = () => { const r = 变动账.读变动账('A'); return r.ok && !r.缺 ? r.账 : { 条目: [], 账本ID: '' } }
const 条目 = () => 账读().条目
const 卡睡 = () => 卡数据.读卡心情睡眠('A').数据.睡眠 || {}

// 假会话的游标起点：绑卡时已经记下（测试里直接补）
变动账.建起点('A', 's2', 'A#0')
变动账.建起点('A', 's3', 'A#0')
变动账.建起点('A', 'codex:' + T2, 'A#0')
变动账.建起点('A', 'claude:' + TC, 'A#0')


try {
  await 睡(300)


 const start=(s,n)=>{const e=s.session.append('turn',''); e.type='turn/start';e.data={turn:n}}
 const putSleep=changes=>{const r=卡数据.写卡心情睡眠('A',changes,{宿主:'dsh',会话:'s1'});if(!r.ok)throw Error(r.错)}
 const waitFor=async pred=>{for(let j=0;j<100;j++){if(pred())return;await 睡(40)}throw Error('等待轮尾超时')}
 const normal=async function*(){yield {type:'text-delta',text:JSON.stringify({desirability:.3,confidence:90,reason:'看看海边的风景',agency:'other',certainty:.95})}}
 ctx.llm.stream=normal
 const invoke=(v,n,user,reply)=>{
  start(v,n)
  v.session.append('user',user)
  const out=v.session.append('assistant',reply)
  for(const cb of v.turnStops)cb({turn:n})
  return out.seq
 }
 const tool=(s,动作)=>s.tools.emo_sleep.execute({动作})
 const base=Date.parse("2026-12-19T18:00:00+08:00")
 const original=Date.now
 let n=0
 const run=async(s,room,txt)=>{
    const seq=invoke(s,++n,'这次是第'+n+'次聊作息',txt)
    await waitFor(()=>{try{return JSON.parse(fs.readFileSync(path.join(emo,'state.json'),'utf8')).sessions[room]?.报睡看过===room+'\u001f'+seq}catch{return false}})
 }
 const reset=()=>putSleep({报睡:undefined,报睡段:undefined,报睡工具:undefined,续睡:undefined,energy:40,energyAt:base,睡眠记录:[],昨睡:undefined,昨晚:undefined})
 const desc=(idx)=>JSON.stringify({报睡段:卡睡().报睡段||null,睡眠分钟:卡睡().睡眠记录?.map(x=>(x.止-x.起)/60000),事件:条目().slice(idx).filter(m=>m.类==='睡眠').map(m=>[m.动作,m.细节.触发])})
 try{
  Date.now=()=>base
  for (const [txt,sleep] of [['我今晚九点睡觉。',false],['我打算十点再去睡。',false],['明天要早点睡觉。',false],['昨晚我十点就睡了。',false],['我还不想去睡觉。',false],['今天有点困。',false],['我现在去睡了，晚安。',true]]){
    reset()
    const idx=条目().length
    await run(s1,'s1',txt)
    验('18点的回复 '+txt,!!卡睡().报睡===sleep,desc(idx))
  }
  for (const minutes of [5,45]){
    Date.now=()=>base
    reset()
    await run(s1,'s1','我去睡了，晚安。')
    const first=卡睡().报睡段
    const idx=条目().length
    Date.now=()=>base+minutes*60000
    await run(s3,'s3','我去睡了，晚安。')
    验('同卡另一间 '+minutes+' 分钟后重复晚安，按方案保留原段（需区分实际唤醒）',!!first&&卡睡().报睡段===first&&卡睡().报睡===base,first+' '+desc(idx))
  }
  for(const minutes of [5,45]){
    Date.now=()=>base
    reset()
    await run(s1,'s1','我去睡了，晚安。')
    const idx=条目().length
    Date.now=()=>base+minutes*60000
    await run(s1,'s1','我一直没睡着，先不睡了。')
    验('自然语言明确没睡着 '+minutes+' 分钟后作废并发布取消',!卡睡().报睡&&!卡睡().睡眠记录?.length&&条目().slice(idx).some(m=>m.动作==='不睡'),desc(idx))
  }
  Date.now=()=>base
  reset()
  await tool(s1,'去睡了')
  const id=卡睡().报睡段,idx=条目().length
  Date.now=()=>base+5*60000
  await tool(s3,'去睡了')
  验('对照 两次直接调用工具保留原段',!!id&&卡睡().报睡段===id&&卡睡().报睡===base,desc(idx))
 }finally{Date.now=original}
}catch(e){console.error(e);process.exit(2)}
console.log({pass,fail})
process.exit(fail?1:0)
