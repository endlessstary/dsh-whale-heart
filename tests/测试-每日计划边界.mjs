// 隔离的临时目录与模拟判定。运行 node tests/测试-每日计划边界.mjs（Node 24）。
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { syncBuiltinESMExports } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'

const 根 = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
process.env.TZ = 'Asia/Shanghai'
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
  卡: [{ id: 'A', 名: '甲' },{ id:'F', 名:'新卡' }],
  绑定: { 'b0000000-0000-4000-8000-000000000001':'A', s1: 'A', s2: 'A', s3: 'A', ['codex:' + T1]: 'A', ['codex:' + T2]: 'A', ['claude:' + TC]: 'A' },
  绑定版本: 0, 会话版本: {},
}, null, 2), 'utf8')
const 基配 = {
  注入: true, 自动变动播报: true, 外部注入心情: true, 外部注入人物: true, 主人名字: '测试主人', 主人账号:['qq:10001'],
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
const long=造agent('b0000000-0000-4000-8000-000000000001')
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
实例.配置()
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

 const 每=await import(pathToFileURL(path.join(根,'lib','每日计划.js')).href)
 const 口=await import(pathToFileURL(path.join(根,'lib','写入口.js')).href)
 const at=s=>Date.parse(s+'+08:00'), tz='Asia/Shanghai', night='2026-12-20', next='2026-12-21'
 let now=at(night+'T18:00')
 const real=Date.now
 Date.now=()=>now
 const check=(label,ok,detail)=>验(label,!!ok,JSON.stringify(detail))
 const read=(id,n=night)=>每.读每日计划(id).数据.计划[n]?.意愿||[]
 const submit=(id,字段,值,opt={},room='s1')=>每.执行计划动作(id,{动作:'提意愿',字段,值,...opt},{会话:room,主人:true,现在:now,时区:tz})
 const dp=(s,args)=>s.tools.emo_daily_plan.execute(args)
 const setup=(动作,字段,值,extra={})=>({动作,字段,值,...extra})
 const cli=async (turnId,callId,字段,值)=>口.发写请求({op:'daily_plan',harness:'codex',threadId:T1,turnId,callId,args:setup('提意愿',字段,值)},{配置目录:dsh,对象:'身份数据',超时毫秒:8000})
 const ext1=await cli('turn1','a1','希望入睡','22:00')
 const ext2=await cli('turn2','b2','希望起床','07:30')
 check('Codex 同一线程两轮分别写睡和起',ext1.ok&&ext2.ok,[ext1.ok,ext2.ok,ext2.error,read('A').map(i=>[i.字段,i.操作号])])
 const add=await dp(s1,setup('提意愿','最早入睡','21:30',{类型:'约定'}))
 const list=await dp(s2,{动作:'看'})
 const line=list.message.split('\n').find(x=>x.includes('[最早入睡]'))||''
 const short=line.split('#').at(-1)
 const undo=short&&await dp(s2,{动作:'撤意愿',ID:short})
 check('从另一房间用看工具显示的编号撤回该项',add.ok&&undo?.ok&&!read('A').some(x=>x.字段==='最早入睡'),{line,undo})
 const group=async (room,id,turn,field)=>{
   start(room,turn)
   const u=room.session.append('user','今晚十点睡吧')
   u.data.source.identity={channel:'qq',conversationType:'group',speakerName:'测试主人',speakerId:'qq:'+id}
   await dp(room,setup('提意愿',field,'22:00',{类型:'用户指定'}))
   return read('A').filter(i=>i.字段===field).at(-1)?.类型
 }
 const other=await group(s1,20002,51,'最晚入睡'),owner=await group(s2,10001,52,'最晚入睡')
 check('同昵称不同账号的群友不能成为用户指定',other&&other!=='用户指定',other)
 check('对照 已配置账号仍为用户指定',owner==='用户指定',owner)
 start(s2,53)
 s2.session.append('user','明天记得起床').data.source={kind:'qq',channel:'qq',conversationType:'group'}
 await dp(s2,setup('提意愿','希望起床','08:00',{类型:'用户指定'}))
 check('平台身份缺失时不沿用上一轮的主人权限',read('A').some(x=>x.来源.会话==='s2'&&x.值==='08:00'&&x.类型!=='用户指定'))
 submit('B','希望入睡','21:00',{操作号:'old',原消息:'s1#10'})
 now+=1000
 submit('B','希望入睡','23:00',{操作号:'new',原消息:'s1#11'})
 now+=1000
 const back=submit('B','希望入睡','21:00',{操作号:'old',原消息:'s1#10'})
 check('计划层 同字段替换后旧请求重放不覆盖新计划',read('B')[0]?.值==='23:00',{accepted:back.ok,now:read('B')[0]?.值})
 submit('C','最早入睡','21:00',{类型:'约定',目标夜:night})
 submit('C','最早入睡','22:30',{类型:'约定',目标夜:next})
 const remove=每.执行计划动作('C',{动作:'撤意愿',字段:'最早入睡'},{会话:'s1',现在:now,时区:tz})
 check('按字段撤回未指日期时不误撤明晚',read('C',next).length===1,{ok:remove.ok,今晚:read('C').length,明晚:read('C',next).length})
 // 同一间的两件独立约定，先协商再修改。用原编号重试或收到旧消息都不应复活已撤的项。
 const 约=(名,值,号,序)=>submit('J','最早入睡',值,{类型:'约定',事项ID:名,操作号:号,原消息:'s1#'+序,备注:'不自动带出'})
 const 撤=参数=>每.执行计划动作('J',{动作:'撤意愿',...参数},{会话:'s1',现在:now,时区:tz})
 const 甲=约('甲','22:30','one',10),乙=约('乙','21:30','two',11)
 const 最早=()=>Date.parse(每.读每日计划('J').数据.计划[night].计划.入睡.最早)
 check('两个约定并存，较晚的最早入睡生效',甲.ok&&乙.ok&&read('J').length===2&&最早()===at(night+'T22:30'))
 const 文=每.取计划注入('J',{现在:now,时区:tz})
 check('自动提示不含备注，主动看仍可见',文.includes('22:30')&&!文.includes('不自动带出')&&每.执行计划动作('J',{动作:'看'},{现在:now,时区:tz}).消息.includes('不自动带出'))
 check('仅字段有歧义时拒绝撤回',!撤({字段:'最早入睡'}).ok&&read('J').length===2)
 const 甲改=约('甲','22:00','edit',13)
 check('同一事项单独改约',甲改.ok&&read('J').length===2&&最早()===at(night+'T22:00'))
 check('旧八位短号可撤，按剩余项重算',撤({ID:'#'+甲改.项.id.slice(3,11),原消息:'s1#16'}).ok&&最早()===at(night+'T21:30'))
 check('撤回后原请求重放无效',!约('甲','22:00','edit',13).ok&&read('J').length===1)
 check('撤回后迟到的新操作号也不会复活旧消息',!约('甲','23:00','late',15).ok&&read('J').length===1)
 check('撤回后可以重新约',约('甲','23:00','again',17).ok&&read('J').length===2)
 check('不同会话的消息序号独立',submit('J','最早入睡','21:00',{类型:'约定',事项ID:'甲',原消息:'s2#1'},'s2').ok&&read('J').length===3)
 check('无效日期拒写',!submit('J','希望入睡','20:00',{目标夜:'2026-02-30'}).ok)
 check('日期时间不允许自动滚到下月',!submit('J','希望入睡','2027-02-30T22:00').ok)
 const 冲突=每.读每日计划('J').数据
 冲突.计划[night].意愿.forEach((x,i)=>{x.id='wy-aabbccdd0'+i})
 fs.writeFileSync(每.每日计划文件('J'),JSON.stringify(冲突))
 check('短号重复不删除任何一条',!撤({ID:'aabbccdd'}).ok&&read('J').length===3)
 check('完整编号只撤一条',撤({ID:'#wy-aabbccdd00'}).ok&&read('J').length===2)
 check('绑定已失效时不写',!每.执行计划动作('J',{动作:'定习惯',睡点:'20:00'},{核绑定:()=>false}).ok&&!每.读每日计划('J').数据.作息习惯.睡点)
 const alarm=submit('D','固定起床','07:00')
 const startAt=at(next+'T01:00'), endAt=at(next+'T13:00')
 const peek=()=>每.取固定起床('D',startAt,endAt,tz)?.时刻
 const before=peek()
 check('对照 首次活动跨午仍有固定起床',alarm.ok&&before===at(next+'T07:00'),before)
 now=endAt
 submit('D','希望入睡','23:00')
 check('中午先写新计划后仍能结算上一夜的固定起床',before&&peek()===before,{before,after:peek()||null})
 for(const [day,hour,want,n] of [[night+'T18:00','08:00','08:00',night],[next+'T01:00','02:00','02:00',night],[night+'T18:00','22:00','22:00',night]]){
   const t=每.解析时刻文本(hour,{字段:'希望入睡',现在:at(day),时区:tz})
   check('24小时制 '+day+' 写 '+hour,t.值===want&&t.目标夜===n,t)
 }
 for(const sentence of ['我在想「我去睡了，晚安」这句话怎么翻译。','我喜欢睡觉。','我现在去睡了，明早七点叫我。']){
   const x=插件.析报睡(sentence,'',tz)
   check('分句 '+sentence,sentence.includes('叫我')?x.入睡&&x.起床计划?.时==='07:00':!x.入睡,{入睡:x.入睡,起床:x.起床计划?.时})
 }

 now=at(night+'T19:00')
 const roomID='b0000000-0000-4000-8000-000000000001'
 start(long,1)
 const first=await dp(long,setup('提意愿','希望入睡','23:00'))
 start(long,2)
 const second=await dp(long,setup('提意愿','希望起床','06:00'))
 check('DSH 长会话编号也能连写两个字段',first.ok&&second.ok,{first:first.ok,second:second.message,ops:read('A').filter(x=>x.来源.会话===roomID).map(x=>x.操作号)})
 const tag='蓝鲸测试'
 const bind=await import(pathToFileURL(path.join(根,'lib','人设绑定.js')).href)
 start(s1,65)
 s1.session.append('user','今晚你想几点睡？')
 const looked=await dp(s1,{动作:'看'})
 const resp=s1.session.append('assistant','我今晚十一点半睡觉。')
 for(const cb of s1.turnStops)cb({turn:65})
 const getState=key=>JSON.parse(fs.readFileSync(path.join(emo,'state.json'),'utf8')).sessions[key]
 await waitFor(()=>{try{return getState('s1')?.报睡看过==='s1\u001f'+resp.seq}catch{return false}})
 const cand=getState('s1')?.计划候选||[]
 check('只看计划后仍能生成新候选',looked.ok&&cand.some(x=>x.值==='23:30'),{looked:looked.ok,候选:cand.length})
 const ctrl=invoke(s1,66,'明天还有安排吗','我今晚十一点半睡觉。')
 await waitFor(()=>{try{return getState('s1')?.报睡看过==='s1\u001f'+ctrl}catch{return false}})
 const laterCand=getState('s1')?.计划候选||[]
 check('对照 未调用看时相同回复生成候选',laterCand.some(x=>x.值==='23:30'),laterCand.map(x=>x.值))
 const turn=invoke(s2,69,'你今晚想几点睡',tag+'结束后我今晚九点睡觉。')
 const session=()=>JSON.parse(fs.readFileSync(path.join(emo,'state.json'),'utf8')).sessions.s2
 await waitFor(()=>{try{return session()?.报睡看过==='s2\u001f'+turn}catch{return false}})
 const saved=session()?.计划候选?.some(x=>x.文.includes(tag))
 const beforeSwitch=bind.绑定卡(卡文件,{会话:'s2',卡:'F',模式:'封存'})
 s2.session.snapshotEvents=()=>[]
 const newPrompt=s2.注入()
 check('封存换卡且清空对话后不向新卡提示旧卡的计划候选',saved&&beforeSwitch.ok&&!newPrompt.includes(tag),{saved,changed:beforeSwitch.ok,why:beforeSwitch.error,提示:newPrompt.split('\n').find(x=>x.includes(tag))})
 const again=bind.绑定卡(卡文件,{会话:'s2',卡:'A',模式:'封存'})
 check('A 换到 F 再换回 A 也不提示上一代候选',again.ok&&!s2.注入().includes(tag))
 const detached=bind.绑定卡(卡文件,{会话:'s2',卡:'',模式:'封存'})
 const reattached=bind.绑定卡(卡文件,{会话:'s2',卡:'A',模式:'封存'})
 check('解绑再绑定不显示旧候选',detached.ok&&reattached.ok&&!s2.注入().includes(tag))
 start(s1,70)
 s1.session.append('user','今晚和明早都怎么安排？')
 s1.session.append('user','<system-reminder>测试</system-reminder>').data.source={kind:'runtime-context'}
 const wrote=await dp(s1,setup('提意愿','最晚入睡','23:00',{类型:'用户指定'}))
 const mixed=s1.session.append('assistant','我今晚十点睡觉，明早六点半叫我。')
 for(const cb of s1.turnStops)cb({turn:70})
 await waitFor(()=>{try{return getState('s1')?.报睡看过==='s1\u001f'+mixed.seq}catch{return false}})
 const 候=getState('s1').计划候选
 check('写入睡点不挡起床候选',wrote.ok&&候.some(x=>x.值==='06:30')&&!候.some(x=>x.值==='22:00'))
 check('本地用户仍可指定',read('A').some(x=>x.来源.会话==='s1'&&x.类型==='用户指定'&&x.值==='23:00'))
 start(long,3)
 const call=(值,callId)=>long.tools.emo_daily_plan.execute(setup('提意愿','希望起床',值),{callId})
 const op1=await call('06:30','call-1'), op2=await call('07:10','call-2'), op3=await call('06:30','call-3')
 const op4=await call('07:10','call-2')
 check('同轮独立调用能改回原值，重试不倒退',op1.ok&&op2.ok&&op3.ok&&!op4.ok&&read('A').some(x=>x.来源.会话===roomID&&x.值==='06:30'))
 const prevTime=now
 now=at('2026-12-21T01:00')
 const prep=submit('G','固定起床','07:00')
 const prompt=每.取计划注入('G',{现在:now,时区:tz})
 check('凌晨一点不把同日早上七点叫作明早',prep.ok&&!!prompt&&!prompt.includes('明早'),prompt)
 now=prevTime
 const damaged=每.每日计划文件('H')
 fs.mkdirSync(path.dirname(damaged),{recursive:true})
 const orig=JSON.stringify({版本:2,最近夜晚:[],计划:{[night]:{意愿:'格式损坏',计划:null}}})
 fs.writeFileSync(damaged,orig)
 const bad=submit('H','希望入睡','21:30')
 check('内部意愿结构异常时保留原文件',!bad.ok&&fs.readFileSync(damaged,'utf8')===orig,{ok:bad.ok,unchanged:fs.readFileSync(damaged,'utf8')===orig})


 fs.writeFileSync(damaged,JSON.stringify({版本:2,计划:{},扩展:'保留'}))
 check('兼容缺可选字段的旧文件且保留未知字段',submit('H','希望入睡','21:30').ok&&每.读每日计划('H').数据.扩展==='保留')
 const 未来版=JSON.stringify({版本:3,计划:{}})
 fs.writeFileSync(damaged,未来版)
 check('未知版本不覆盖',!submit('H','希望入睡','21:30').ok&&fs.readFileSync(damaged,'utf8')===未来版)
 // 同一睡眠段先后产生入睡、醒来和纠正。其他房间一次读完，不能听到已作废的结论。
 const watch='roomZ'
 变动账.建起点('A',watch,'A#0')
 now=at('2026-12-21T18:00')
 await tool(s3,'去睡了')
 now+=H
 await tool(s3,'醒了')
 const 旧能=卡睡().energy
 const 拒写=卡数据.写卡心情睡眠('A',{energy:0},{},()=>false)
 check('锁内拒绝不改变能量',!拒写.ok&&卡睡().energy===旧能)
 const corrected=await tool(s3,'纠正')
 const incoming=变动账.取播报('A',watch,{绑定代次:'A#0',现在:now,允许类:['睡眠'],过期毫秒:1e13})
 check('对照 最近一觉正常纠正',corrected.ok&&!(卡睡().睡眠记录||[]).length,corrected.message)
 check('未读的入睡、醒和纠正合并后体现已作废',corrected.ok&&incoming.文本.includes('纠正'),{实际:incoming.文本,动作:条目().slice(-3).map(x=>x.动作)})
 // 让已报睡的卡在跨午醒来前先接到一条新计划
 const setAlarm=await dp(s3,setup('提意愿','固定起床','07:00',{类型:'约定'}))
 now=at('2026-12-22T01:00')
 await tool(s3,'去睡了')
 now=at('2026-12-22T13:00')
 const fresh=await dp(s1,setup('提意愿','希望入睡','22:00'))
 const later=await tool(s3,'醒了')
 const last=卡睡().睡眠记录?.at(-1)
 check('工具联测 跨午先写新计划再醒来仍只计六小时',setAlarm.ok&&fresh.ok&&later.ok&&last?.止===at('2026-12-22T07:00'),[setAlarm.ok,fresh.ok,later.message,last])

 Date.now=real

 // 明确报睡后又出现一次静默睡眠，纠正操作不得连带删除后者。
 const t0=at('2026-12-23T00:00')
 now=t0
 Date.now=()=>now
 putSleep({energy:25,energyAt:now,睡眠记录:[],报睡:undefined,上一觉:undefined})
 const sleep1=await tool(s3,'去睡了')
 now+=H
 const wake1=await tool(s3,'醒了')
 const one=卡睡().睡眠记录?.length
 const 旧快照=卡睡().上一觉
 now+=6*H
 const seq=invoke(s3,90,'早上好呀','早呀，今天一起看海吧')
 await waitFor(()=>{try{return JSON.parse(fs.readFileSync(path.join(emo,'state.json'),'utf8')).sessions.s3?.报睡看过==='s3\u001f'+seq}catch{return false}})
 const two=卡睡().睡眠记录?.length
 const corr=await tool(s3,'纠正')
 check('纠正只影响最近一觉，不能把随后静默睡眠一起删除',one===1&&two===2&&!corr.ok&&卡睡().睡眠记录?.length===2,{sleep1:sleep1.ok,wake1:wake1.ok,one,two,corr,after:卡睡().睡眠记录?.length})
 putSleep({上一觉:旧快照})
 const 旧纠正=await tool(s3,'纠正')
 check('旧版遗留的过期快照也不覆盖后来的睡眠',!!旧快照&&!旧纠正.ok&&卡睡().睡眠记录?.length===2)
 now=at('2026-12-24T00:00')
 putSleep({energy:30,energyAt:now,pad:{e:{P:-0.98,A:0.99,D:0}}})
 await tool(s3,'去睡了')
 now+=H
 await tool(s3,'醒了')
 const 醒后=卡数据.读卡心情睡眠('A').数据
 putSleep({energy:醒后.睡眠.energy+5,pad:{e:{P:-0.9,A:0.9,D:0}}})
 const 后纠正=await tool(s3,'纠正')
 const 纠后=卡数据.读卡心情睡眠('A').数据
 check('纠正仅撤销实际扣分，保留另加的精力和心情',后纠正.ok&&纠后.睡眠.energy===32&&Math.abs(纠后.心情.pad.e.P+0.88)<1e-8&&Math.abs(纠后.心情.pad.e.A-0.89)<1e-8,[后纠正,纠后.睡眠.energy,纠后.心情.pad.e])
 // 让判定停在模型返回前，换卡后再放行。再跑一个新轮，确保前一轮已收尾。
 const gate=Promise.withResolvers()
 let entered=false
 ctx.llm.stream=async function*(){entered=true;await gate.promise;yield* normal()}
 invoke(s1,101,'今天想几点休息呀','海星标识我今晚十点睡觉。')
 await waitFor(()=>entered)
 const switchLate=bind.绑定卡(卡文件,{会话:'s1',卡:'F',模式:'封存'})
 ctx.llm.stream=normal
 gate.resolve()
 const marker=invoke(s1,102,'聊点别的吧','今天一起看海。')
 await waitFor(()=>{try{return getState('s1')?.报睡看过==='s1\u001f'+marker}catch{return false}})
 check('判定中封存换卡，旧轮不写入新候选',switchLate.ok&&!(getState('s1')?.计划候选||[]).some(x=>x.文.includes('海星标识')))
 Date.now=real
}catch(e){console.error(e);process.exit(2)}
console.log({pass,fail})
process.exit(fail?1:0)
