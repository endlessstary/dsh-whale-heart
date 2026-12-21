// 铸心 设置页 —— 铸心模型 0.1
// 混合来源：含 dsh-fish-memory（Yuuyuko-uu 插件许可 1.2）、dsh-emotion-memory（MIT，原作者 xiaoshiyan）及本 fork 新写的部分；许可见 NOTICE。
// 三个页签：心情（含记录）/ 记忆 / 设置（会话绑定 + 导出导入 → 一行分段按键切换：心情 / 睡眠 / 关系 / 记忆 四节设置）
// 顶部统一一个「看哪份」：默认看第一个活跃会话，可以下拉切换查看。
window.__ModuleLoader__.load({
  id: 'dsh-whale-heart',
  factory: (require) => {
    const React = require('react')
    const h = React.createElement
    const API = '/dsh-whale-heart'

    const CSS = `
/* 2026-12-17：设置页面板自己是个滚动框，内容高矮不一会让右边滚动条忽有忽无，
   内容宽度跟着变，通栏按钮就会左右跳。这里给整个面板固定一个最小高度（比面板内容区高），
   让滚动条一直在，切换页签时宽度不再变。 */
[data-em-wrap]{display:flex;flex-direction:column;gap:4px;font-size:13px;width:100%;box-sizing:border-box;min-width:0;min-height:760px;}
[data-em-topbar]{display:flex;align-items:center;gap:10px;margin-bottom:10px;flex-wrap:wrap;}
[data-em-tabs]{display:flex;gap:4px;border-bottom:1px solid #35333C;}
[data-em-tab]{padding:5px 12px;border-radius:8px;border:1px solid rgba(127,127,127,.25);background:transparent;cursor:pointer;font-size:12px;color:inherit;}
[data-em-tab][data-on]{background:rgba(90,140,255,.15);border-color:rgba(90,140,255,.5);}
/* 顶部七个页签（2026-12-17）：去掉圆角边框排成一条线上的文字，底下一条直线；
   选中的那块从下往上由深蓝渐变到透明 */
[data-em-tabs] [data-em-tab]{padding:5px 10px 7px;border:0;border-radius:0;background:transparent;}
[data-em-tabs] [data-em-tab][data-on]{background:linear-gradient(to top,#D8EFFF,rgba(216,239,255,.35) 72%,rgba(216,239,255,0));border-color:transparent;}
/* 首页键：通栏「铸心」（2026-12-17，人设卡页的入口） */
[data-em-home]{display:block;width:100%;box-sizing:border-box;margin-bottom:6px;padding:9px 12px;border-radius:10px;border:1px solid rgba(127,127,127,.25);background:transparent;color:inherit;cursor:pointer;font-size:16px;font-weight:600;letter-spacing:4px;text-align:center;}
[data-em-home]:hover{border-color:#EDCE73;}
[data-em-home][data-on]{background-image:linear-gradient(to right,#F7D8D1 0%,#F8DECE 7%,#F8E6C9 14%,#ECEED6 21%,#D1E9E3 29%,#C1E3E9 36%,#B5DCF1 43%,#F7D8D1 50%,#F8DECE 57%,#F8E6C9 64%,#ECEED6 71%,#D1E9E3 79%,#C1E3E9 86%,#B5DCF1 93%,#F7D8D1 100%);background-size:200% 100%;background-repeat:no-repeat;animation:em-home-flow 10s linear infinite;border-color:rgba(90,140,255,.5);}
@keyframes em-home-flow{from{background-position:100% 50%;}to{background-position:0% 50%;}}
@media (prefers-reduced-motion: reduce){[data-em-home][data-on]{animation:none;}}
/* 人设卡页：四个可展开的输入框 */
[data-em-persona]{display:flex;flex-direction:column;gap:10px;}
/* 人设卡管理里每张卡的底：像关系卡正面一样用白底 */
[data-em-persona] [data-em-card]{background:#FFFFFF;}
/* 管理页吸顶返回栏（人设卡管理 / 记忆管理）：往下滚时返回键吸在顶上，半透明毛玻璃 */
[data-em-backbar]{position:sticky;top:0;z-index:20;display:flex;align-items:center;gap:10px;margin:2px 0 8px;padding:4px 0;background:rgba(255,255,255,.72);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border-radius:10px;}
[data-em-btn][data-em-backbtn]{background:rgba(255,255,255,.55);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);border-color:rgba(127,127,127,.28);}
[data-em-persona-box]{display:flex;flex-direction:column;gap:8px;padding:10px 12px;border-radius:10px;background:linear-gradient(to top right,#C6C6C6 0%,#5A5D69 50%,#141416 100%);border:1px solid #110D0C;}
[data-em-persona-box] [data-em-h]{color:#FFFEF9;}
/* 人设卡框里「展开 / 收起」：浅色在左下、深色在右上，中间渐变；背景 #FFFEF9 */
[data-em-persona-box] [data-em-btn]{position:relative;background:#FFFFFF;border:0;color:#505050;}
[data-em-persona-box] [data-em-btn]::before{content:'';position:absolute;inset:0;border-radius:inherit;padding:2px;pointer-events:none;
  background:linear-gradient(to top right,#DDE2EA,#2A2D33);
  -webkit-mask:linear-gradient(#fff 0 0) content-box,linear-gradient(#fff 0 0);-webkit-mask-composite:xor;
  mask:linear-gradient(#fff 0 0) content-box,linear-gradient(#fff 0 0);mask-composite:exclude;}
[data-em-persona-box] textarea{width:100%;box-sizing:border-box;font-family:inherit;font-size:13px;line-height:1.7;color:inherit;background:#FFFFFF;border:1px solid rgba(127,127,127,.3);border-radius:8px;padding:8px 10px;resize:vertical;overflow-y:auto;}
[data-em-persona-box] textarea:focus{outline:none;border-color:transparent;
  background-image:linear-gradient(#FFFFFF,#FFFFFF),linear-gradient(to top right,#ffe7a8,#f8c86e);
  background-origin:padding-box,border-box;background-clip:padding-box,border-box;background-size:100% 100%,100% 100%;background-repeat:no-repeat;}
[data-em-seg]{display:flex;width:100%;border:1px solid rgba(127,127,127,.25);border-radius:8px;overflow:hidden;margin-bottom:10px;}
[data-em-seg] > button{flex:1;padding:8px 12px;border:0;background:transparent;cursor:pointer;font-size:12px;color:inherit;}
[data-em-seg] > button + button{border-left:1px solid rgba(127,127,127,.25);}
[data-em-seg] > button[data-on]{background:rgba(90,140,255,.15);}
[data-em-hero]{display:flex;flex-direction:column;gap:6px;padding:14px 16px;border-radius:12px;background:rgba(127,127,127,.08);border:1px solid transparent;}
[data-em-big]{font-size:22px;font-weight:600;}
[data-em-sub]{font-size:12px;opacity:.72;line-height:1.7;}
[data-em-sec]{display:flex;flex-direction:column;gap:8px;margin-top:20px;}
[data-em-h]{font-size:13px;font-weight:600;opacity:.85;}
[data-em-h2]{font-size:12px;font-weight:600;opacity:.7;margin-top:12px;}
/* 「再次分析」按钮（2026-12-01 小明要的样子）：半透明底（用灰度，跟着主题走，深色主题下也看得见）
   + 黑色边框；禁用时半透明。 */
[data-em-refold]{padding:2px 10px;border-radius:8px;border:1px solid #000;
  background:rgba(127,127,127,.16);color:inherit;font-size:11px;line-height:1.6;cursor:pointer;}
[data-em-refold]:hover{background:rgba(127,127,127,.26);}
[data-em-refold][disabled]{opacity:.5;cursor:default;}
[data-em-note]{font-size:12px;opacity:.7;line-height:1.7;}
[data-em-row]{display:flex;justify-content:space-between;align-items:center;gap:10px;font-size:12px;padding:4px 0;}
[data-em-card]{display:flex;flex-direction:column;gap:5px;padding:10px 12px;border-radius:10px;background:rgba(127,127,127,.06);margin-bottom:8px;}
[data-em-sess]{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 12px;border-radius:10px;border:1px solid rgba(127,127,127,.22);margin-bottom:7px;cursor:pointer;}
[data-em-sess][data-on]{border-color:rgba(90,140,255,.55);background:rgba(90,140,255,.10);}
/* 2026-12-04：会话滚动框 —— 最后一行不留外边距，这样底部留白 = 顶部留白（上下一样宽） */
[data-em-scroll] > *:last-child{margin-bottom:0;}
[data-em-scroll]{scrollbar-gutter:stable;}
[data-em-bar]{height:6px;border-radius:3px;background:rgba(127,127,127,.18);overflow:visible;}
/* 心情页那 14 条：描一圈细黑边，浅色的情绪（温和、放松那种）才不会和背景糊在一起 */
[data-em-bar=""]{border:1px solid rgba(0,0,0,.42);}
[data-em-fill]{height:100%;background:rgba(90,140,255,.72);border-radius:3px;}
/* 到了 80% 以上的情绪条会「呼吸」：光晕缓缓收缩、透明度起伏，颜色也跟着微微明暗 */
[data-em-fill][data-lit]{animation:em-breathe 3.6s ease-in-out infinite;}
@keyframes em-breathe{
  0%,100%{opacity:1;filter:brightness(var(--b0,1)) saturate(var(--s0,1));box-shadow:0 0 7px var(--g1,transparent),0 0 16px var(--g2,transparent);}
  50%{opacity:.9;filter:brightness(var(--b1,1.1)) saturate(var(--s1,1));box-shadow:0 0 3px var(--g1,transparent),0 0 8px var(--g2,transparent);}
}
@media (prefers-reduced-motion: reduce){[data-em-fill][data-lit]{animation:none;}}
/* 关系三条轴：各自的"水色"，沿着条子慢慢流（2026-11-26） */
[data-em-fill][data-axis]{background-size:200% 100%;background-position:0% 50%;animation:em-flow 7s linear infinite;}
/* 亲近：0~70% 用「樱云粉 → 云水青 → 浅蓝 → 薄暮蓝」，71~100% 用「暖曦 → 橘粉 → 藕粉 → 雾蓝 → 碧霄」；
   两档上面都飘一层白云（跟着水一起流）。 */
[data-em-fill][data-axis="亲"]{
  background-image:linear-gradient(90deg,#EEB6C6 0%,#F2C6D3 14%,#9FDCE1 42%,#B6D4EE 70%,#B6BEE6 100%);
  /* 颜色层也跟着慢慢流：图比条子宽一倍，来回缓慢平移（反向交替，不会跳帧） */
  background-size:200% 100%;background-repeat:no-repeat;background-position:100% 50%;
  animation:em-drift 22s ease-in-out infinite alternate;position:relative;}
[data-em-fill][data-axis="亲"][data-hot]{
  background-image:linear-gradient(90deg,#F4BC8C 0%,#F7BE79 13%,#FBA187 26%,#FAA9B8 38%,#F9B3CD 50%,#E1DEEE 60%,#CFE3F6 72%,#A6D2EE 85%,#A6D2EE 100%);}
@keyframes em-drift{from{background-position:100% 50%;}to{background-position:0% 50%;}}
[data-em-wisp]{position:absolute;inset:0;pointer-events:none;overflow:hidden;border-radius:inherit;
  background-image:
    radial-gradient(36px 130% at 30px 60%, rgba(255,255,255,.60) 0%, rgba(255,255,255,0) 70%),
    radial-gradient(26px 110% at 120px 40%, rgba(255,255,255,.50) 0%, rgba(255,255,255,0) 72%),
    radial-gradient(44px 150% at 210px 65%, rgba(255,255,255,.44) 0%, rgba(255,255,255,0) 70%);
  background-size:260px 100%,260px 100%,260px 100%;background-repeat:repeat-x;
  animation:em-wisp 11s linear infinite;}
/* 水流方向：（从左往右）白云从 -260px 走回 0，敌/信 的渐变从 200% 走回 0 */
@keyframes em-wisp{from{background-position:-260px 0,-260px 0,-260px 0;}to{background-position:0 0,0 0,0 0;}}
/* 敌视：把轴平均分成六格，左浅右深（小明给的六色），格与格之间留一点过渡；
   它没有「水流」——用暗色内影 + 极慢的内部涌动做「粘稠」感。 */
[data-em-fill][data-axis="敌"]{
  background-image:linear-gradient(90deg,
    #B21F29 0%,#B21F29 13.2%,
    #930510 20.2%,#930510 29.8%,
    #72090F 36.8%,#72090F 46.5%,
    #53080E 53.5%,#53080E 63.2%,
    #3D0B0D 70.2%,#3D0B0D 79.8%,
    #020101 86.8%,#020101 100%);
  background-size:calc(10000% / var(--w, 100)) 100%;background-repeat:no-repeat;background-position:0 0;animation:none;position:relative;
  /* 下垂感：上缘薄高光、下缘更重更宽的暗影，再加一点底部的投影 */
  border-radius:5px 5px 7px 7px;
  box-shadow:inset 0 1px 1px rgba(255,255,255,.20), inset 0 -3px 5px rgba(0,0,0,.46), 0 2px 3px rgba(0,0,0,.10);}
/* 内部涌动：只做很轻的明暗起伏（以前那层把左边压暗了，浅色区现在不加暗层） */
[data-em-goo]{position:absolute;inset:0;border-radius:inherit;pointer-events:none;opacity:.9;
  background-image:
    linear-gradient(90deg, rgba(255,255,255,.10) 0%, rgba(255,255,255,0) 28%, rgba(0,0,0,.08) 62%, rgba(0,0,0,.16) 100%),
    radial-gradient(42% 160% at 30% 50%, rgba(255,255,255,.12) 0%, rgba(255,255,255,0) 70%);
  background-size:100% 100%,180% 100%;background-repeat:no-repeat,repeat-x;
  animation:em-goo 48s ease-in-out infinite alternate;}
@keyframes em-goo{from{background-position:0 0,0 0;}to{background-position:0 0,-150px 0;}}
/* 信任：0~100% 全用浅金系五格，左浅右深、格间过渡（不再贴图片纹理） */
[data-em-fill][data-axis="信"]{
  background-image:linear-gradient(90deg,
    #F7E7C6 0%,#F7E7C6 17%,
    #F3D9A4 23%,#F3D9A4 37%,
    #EBCB86 43%,#EBCB86 57%,
    #E5B967 63%,#E5B967 77%,
    #D9A84A 83%,#D9A84A 100%);
  background-size:calc(10000% / var(--w, 100)) 100%;background-repeat:no-repeat;background-position:0 0;animation:none;position:relative;}
@keyframes em-flow{0%{background-position:200% 50%;}100%{background-position:0% 50%;}}
/* 信任轴的「流动」：一道柔和的金光从左往右扫过（不动色带，所以格子位置不会乱） */
[data-em-sheen]{position:absolute;inset:0;border-radius:inherit;pointer-events:none;mix-blend-mode:screen;
  background-image:linear-gradient(100deg, rgba(255,255,255,0) 0%, rgba(255,252,236,.55) 45%, rgba(255,255,255,0) 62%);
  background-size:200px 100%;background-repeat:no-repeat;
  animation:em-sheen 6.5s linear infinite;}
@keyframes em-sheen{from{background-position:-220px 0;}to{background-position:calc(100% + 220px) 0;}}
@media (prefers-reduced-motion: reduce){[data-em-fill][data-axis]{animation:none;}[data-em-wisp]{animation:none;}[data-em-sheen]{animation:none;}[data-em-flip-back] polygon{animation:none;}}
[data-em-bar="rel"]{height:10px;border-radius:5px;margin-bottom:0;overflow:visible;}
/* 景物卡的轴（2026-12-07 晚）：好恶 / 吸引 / 熟悉 先用**蓝**；
   **惧怕**单独一条渐变（2026-12-07 晚按主人给的那张图取色）：近乎白的淡蓝 → 月白青 → 中蓝 → 夜蓝黛青 → 黑。
   它的色带铺满「0~100% 这一整段」，所以条子只填到 40% 也能看到前 40% 的颜色
   （跟「敌视」那条一个做法：background-size 用 --w 折算）。 */
[data-em-bar="景"],[data-em-bar="景双"]{height:10px;border-radius:5px;overflow:visible;position:relative;}
[data-em-bar="景双"]::before{content:'';position:absolute;left:50%;top:-3px;bottom:-3px;width:1px;background:rgba(127,127,127,.42);z-index:2;}
[data-em-fill][data-axis="景"]{background-image:linear-gradient(90deg,#A9D7F2 0%,#7FB6F2 55%,#5A8CFF 100%);
  border-radius:5px;background-size:100% 100%;animation:none;}
[data-em-fill][data-axis="景"][data-neg]{background-image:linear-gradient(90deg,#8FA8D8 0%,#B6BEE6 100%);}
/* 好恶（2026-12-07 晚，按主人给的色）：蓝 → 淡青蓝 → 粉 → 茶花 → 芙蓉。
   鹤顶红 #BC3823 12-07 晚主人说去掉，剩下五个色重新摊匀。
   色带铺满**填出来的那一截**（background-size 100%），所以 10% 和 70% 看到的是同一串颜色的压缩版，
   不会「到了某个分数才显出某个颜色」。
   正数那半的「从左往右流」（12-07 晚主人看过两版，选了这一版）：色带钉在原位，
   上面一层白光从左往右扫 + 白云慢慢飘 —— 五色始终按顺序完整地铺在条子上。
   （另有一版是「真·亲近轴同款」：色带整体平移、颜色会走位；主人觉得这版更好看。）
   负极（嫌）用同一族的冷色，不流动。 */
[data-em-fill][data-axis="好"]{
  background-image:linear-gradient(90deg,
    #A8E8EA 0%,#D5FCF9 14%,#FADEDD 30%,
    #E68AA5 46%,#FBB957 66%,#FA7340 100%);
  /* 支持 oklab 的浏览器换成感知均匀插值，颜色之间过渡更顺（不支持就退回上面那条） */
  background-image:linear-gradient(90deg in oklab,
    #A8E8EA 0%,#D5FCF9 14%,#FADEDD 30%,
    #E68AA5 46%,#FBB957 66%,#FA7340 100%);
  background-size:100% 100%;background-repeat:no-repeat;animation:none;
  border-radius:5px;position:relative;overflow:hidden;}
/* 低分（条子很短）时六个色站挤在十几像素里，会看着「分段」。
   这一档换成「混起来」的三色渐变：只保留三个大色块，过渡拉长，读起来是一段柔和的光。 */
[data-em-fill][data-axis="好"][data-soft]{
  background-image:linear-gradient(90deg,#B9E9EC 0%,#F8CDD0 45%,#FBB957 100%);
  background-image:linear-gradient(90deg in oklab,#B9E9EC 0%,#F8CDD0 45%,#FBB957 100%);}
/* 熟悉（2026-12-07 晚，按主人给的色）：0% 到 100% 从左往右「浅 → 深」——
   青汀 #FCF3E2 → 灰褐 #715450。动效跟【人际】的信任轴一样：一道白光从左往右扫过。 */
[data-em-fill][data-axis="熟"]{
  background-image:linear-gradient(90deg,#FCF3E2 0%,#715450 100%);
  background-image:linear-gradient(90deg in oklab,#FCF3E2 0%,#715450 100%);
  background-size:100% 100%;background-repeat:no-repeat;animation:none;
  border-radius:5px;position:relative;overflow:hidden;}
/* 好恶的负半段（嫌）：2026-12-07 晚主人给的五种绿，从左到右「深 → 浅」——
   最左是 -100%（ZIA OLIVE #042509，最深），最右是 0%（JADED LIME #BCD5AC，最浅）。
   动效跟正半段一样（白光扫过 + 白云），只是扫的方向反过来（右 → 左）。 */
[data-em-fill][data-axis="好"][data-neg]{
  background-image:linear-gradient(90deg,
    #042509 0%,#094217 25%,#165F39 50%,#518F5C 75%,#BCD5AC 100%);
  background-image:linear-gradient(90deg in oklab,
    #042509 0%,#094217 25%,#165F39 50%,#518F5C 75%,#BCD5AC 100%);}
/* 负半段的低分混合版（条子很短时用） */
[data-em-fill][data-axis="好"][data-neg][data-soft]{
  background-image:linear-gradient(90deg,#0B3018 0%,#2F7448 55%,#BCD5AC 100%);
  background-image:linear-gradient(90deg in oklab,#0B3018 0%,#2F7448 55%,#BCD5AC 100%);}
/* 扫光反过来扫：右 → 左 */
[data-em-fill][data-axis="好"][data-neg] [data-em-sheen]{animation-direction:reverse;}
/* 吸引（2026-12-07 晚，按主人给的色；2026-12-09 改成「金 → 白 → 粉」从左往右）——
   丝雀金 #FFDE75 → 小麦金 #F8DF70 → 过渡 #FCEAAD → 月苍白 #F9F6E5 → 羊绒那族 #F3F0E4 →
   白转粉过渡 #EFC4C8 → 春日粉 #E596BC → 玫瑰粉 #E17F93
   （琥珀那几版主人试过后决定不用；冰激凌粉 #FFB6C1 夹在两个更深的颜色之间不好看，当晚也去掉了。）
   2026-12-07 晚再调：金色那段收窄、粉色整体左移；后来又按主人要求把「白 → 金」这一段抹平 ——
   去掉阳光色 #FADE85（它和丝雀金几乎只差色相），在月苍白和丝雀金之间加一个过渡色 #FCEAAD。
   2026-12-09（主人要的）：把金和白掉个个——金在左、白在中间、粉仍在右，锚点重算成 9 段、51 个取样点。
   特效跟好恶正半段一样：色带钉住、白光从左往右扫 + 白云；低分同样切「混合版」。
   负的那一半（想躲开）还用原来那族冷蓝，主人说以后再说。 */
[data-em-fill][data-axis="吸"]{
  /* 锚点之间按 smoothstep 加密（脚本算的，别手调；改颜色时连锚点一起重算） */
  background-image:linear-gradient(90deg,
    #FFDE75 0%,#FFDE76 1.5%,#FFDF79 3%,#FEE07E 4.5%,#FEE184 6%,
    #FDE28B 7.5%,#FCE391 9%,#FCE497 10.5%,#FBE59C 12%,#FBE69F 13.5%,
    #FBE6A0 15%,#FBE6A1 16.5%,#FBE7A5 18%,#FAE8AA 19.5%,#FAEAAF 21%,
    #F9EBB6 22.5%,#F8ECBD 24%,#F8EEC2 25.5%,#F7EFC7 27%,#F7F0CB 28.5%,
    #F7F0CC 30%,#F7F0CD 31.5%,#F7F1D0 33%,#F8F2D4 34.5%,#F8F3D9 36%,
    #F8F4DD 37.5%,#F9F5E1 39%,#F9F6E4 40.5%,#F9F6E5 42%,#F9F6E5 43.5%,
    #F9F5E5 45%,#F8F5E5 46.5%,#F8F4E5 48%,#F7F4E6 49.5%,#F7F3E6 51%,
    #F6F2E6 52.5%,#F6F2E6 54%,#F6F2E6 55.5%,#F6F1E5 57%,#F5EEE4 58.5%,
    #F4EAE3 60%,#F4E7E2 61.5%,#F3E3E0 63%,#F2DFDF 64.5%,#F1DCDE 66%,
    #F1DBDD 67.5%,#F1DADD 69%,#F0D6DA 70.5%,#EFD0D7 72%,#EEC9D2 73.5%,
    #EDC0CE 75%,#EBB7C9 76.5%,#EAB0C4 78%,#E9AAC1 79.5%,#E8A6BE 81%,
    #E8A5BE 82.5%,#E8A4BD 84%,#E7A1BA 85.5%,#E79EB6 87%,#E69AB1 88.5%,
    #E595AC 90%,#E490A7 91.5%,#E38CA1 93%,#E3879D 94.5%,#E28498 96%,
    #E18195 97.5%,#E17F93 99%,#E17F93 100%);
  background-size:100% 100%;background-repeat:no-repeat;animation:none;
  border-radius:5px;position:relative;overflow:hidden;}
[data-em-fill][data-axis="吸"][data-soft]{
  background-image:linear-gradient(90deg,#FFD98A 0%,#F3F0E4 55%,#E17F93 100%);
  background-image:linear-gradient(90deg in oklab,#FFD98A 0%,#F3F0E4 55%,#E17F93 100%);}
/* 吸引轴的负半段（想躲开）：2026-12-07 晚主人给的那张紫图取色 ——
   从最左 -100%（近黑紫 #0A0813）往右到 0%（月苍白 #F9F6E5），「深 → 浅」。
   图里其实有五六档（近黑 #0A0813 / 深靛 #1A1227 / 中紫 #2F234B / 亮紫 #583E7B / 淡紫 #C68CC6
   / 右上那团粉光 #E29FCA），这里收成四档 + 月苍白，够用。
   动效跟负半段一家：白光从右往左扫 + 白云。 */
[data-em-fill][data-axis="吸"][data-neg]{
  background-image:linear-gradient(90deg,
    #0A0813 0%,#100C1C 6%,#1D162F 13%,#291F42 19%,#2F234B 25%,
    #352753 31%,#443163 38%,#523A74 44%,#583E7B 50%,
    #694A87 56%,#8F65A1 63%,#B580BA 69%,#C68CC6 75%,
    #CE9DCB 81%,#E0C1D6 88%,#F1E5E0 94%,#F9F6E5 100%);}
[data-em-fill][data-axis="吸"][data-neg][data-soft]{
  background-image:linear-gradient(90deg,#161028 0%,#4B356B 50%,#F9F6E5 100%);}
[data-em-fill][data-axis="吸"][data-neg] [data-em-sheen]{animation-direction:reverse;}
[data-em-fill][data-axis="惧"]{
  background-image:linear-gradient(90deg,
    #F6FBFE 0%,#D8E2EC 18%,
    #83AACB 40%,#406287 60%,
    #15223A 80%,#101216 100%);
  background-size:calc(10000% / var(--w, 100)) 100%;background-repeat:no-repeat;background-position:0 0;
  animation:none;border-radius:5px;
  /* 浅的那一截（近乎白）在浅色底上几乎看不见，给一条很淡的内描边，保证 5% 也看得出来 */
  box-shadow:inset 0 0 0 1px rgba(21,34,58,.16);}
/* 景物卡的名字框（2026-12-07 晚）：底色和边框也是**临时蓝**，等他定；名字只用名字，没有昵称。 */
[data-name-box="景"]{background-color:rgba(90,140,255,.12);border-color:rgba(90,140,255,.45);}
[data-name="景"]{background-image:none;color:inherit;}
/* ── 景物卡跟着「最强的那根轴」上色（2026-12-08，主人定的）──────────────────────
   名字和边框 = 绝对值最大那根轴的颜色；名字框底色按所属半段定：
     · 好恶正 / 吸引正 → 深色（跟【人际】亲近轴那个 #26231E 一样）
     · 好恶负 / 吸引负 / 惧怕 → 米白（跟【人际】敌视轴那个 #FFFEF8 一样）
     · 熟悉 → 暂时中性灰，等主人定
   边框和名字都在慢慢「呼吸 / 流动」，卡背面的内外线跟着同一套（见下面 jl-* 那几条）。 */
[data-name-box="好正"]{background-color:#26231E;}
[data-name-box="好负"]{background-color:#FFFEF8;}
[data-name-box="吸正"]{background-color:#26231E;}
[data-name-box="吸负"]{background-color:#FFFEF8;}
[data-name-box="惧"]{background-color:#FFFEF8;}
[data-name-box="熟"]{background-color:#FDFBEE;}
[data-name-box="好正"],[data-name-box="好负"],[data-name-box="吸正"],
[data-name-box="吸负"],[data-name-box="惧"],[data-name-box="熟"]{animation-duration:9s;animation-timing-function:ease-in-out;animation-iteration-count:infinite;animation-direction:alternate;}
[data-name-box="好正"]{animation-name:jb-hao-zheng;}
[data-name-box="好负"]{animation-name:jb-hao-fu;}
[data-name-box="吸正"]{animation-name:jb-xi-zheng;}
[data-name-box="吸负"]{animation-name:jb-xi-fu;}
[data-name-box="惧"]{animation-name:jb-ju;}
[data-name-box="熟"]{animation-name:jb-shu;}
@keyframes jb-hao-zheng{from{border-color:#B9E9EC}to{border-color:#FBB957}}
@keyframes jb-hao-fu{from{border-color:#BCD5AC}to{border-color:#165F39}}
@keyframes jb-xi-zheng{from{border-color:#FFDE75}to{border-color:#E17F93}}
@keyframes jb-xi-fu{from{border-color:#C68CC6}to{border-color:#583E7B}}
@keyframes jb-ju{from{border-color:#83AACB}to{border-color:#101216}}
@keyframes jb-shu{from{border-color:#FCF3E2}to{border-color:#715450}}
[data-name="好正"]{background-image:linear-gradient(90deg,#B9E9EC,#F8CDD0,#FBB957);animation:em-drift 16s ease-in-out infinite alternate;color:transparent;}
[data-name="好负"]{background-image:linear-gradient(90deg,#BCD5AC,#518F5C,#165F39,#042509);animation:em-drift 16s ease-in-out infinite alternate;color:transparent;}
[data-name="吸正"]{background-image:linear-gradient(90deg,#FFDE75,#F9F6E5,#E17F93);animation:em-drift 16s ease-in-out infinite alternate;color:transparent;}
[data-name="吸负"]{background-image:linear-gradient(90deg,#C68CC6,#865D9F,#583E7B,#0A0813);animation:em-drift 16s ease-in-out infinite alternate;color:transparent;}
[data-name="惧"]{background-image:linear-gradient(90deg,#BFD8E8,#83AACB,#15223A,#101216);animation:em-drift 18s ease-in-out infinite alternate;color:transparent;}
[data-name="熟"]{background-image:linear-gradient(90deg,#E6DAC8,#A08A85,#715450,#3B2A26);animation:em-drift 16s ease-in-out infinite alternate;color:transparent;}
/* 卡背面内外线：跟名字框同色同节奏（外线 = 边框，内线由 svg 里的渐变给） */
[data-em-flip-back] polygon[data-em-line="好正"]{animation:jl-hao-zheng 9s ease-in-out infinite alternate;}
[data-em-flip-back] polygon[data-em-line="好负"]{animation:jl-hao-fu 9s ease-in-out infinite alternate;}
[data-em-flip-back] polygon[data-em-line="吸正"]{animation:jl-xi-zheng 9s ease-in-out infinite alternate;}
[data-em-flip-back] polygon[data-em-line="吸负"]{animation:jl-xi-fu 9s ease-in-out infinite alternate;}
[data-em-flip-back] polygon[data-em-line="惧"]{animation:jl-ju 9s ease-in-out infinite alternate;}
[data-em-flip-back] polygon[data-em-line="熟"]{animation:jl-shu 9s ease-in-out infinite alternate;}
@keyframes jl-hao-zheng{from{stroke:#B9E9EC}to{stroke:#FBB957}}
@keyframes jl-hao-fu{from{stroke:#BCD5AC}to{stroke:#165F39}}
@keyframes jl-xi-zheng{from{stroke:#FFDE75}to{stroke:#E17F93}}
@keyframes jl-xi-fu{from{stroke:#C68CC6}to{stroke:#583E7B}}
@keyframes jl-ju{from{stroke:#83AACB}to{stroke:#101216}}
@keyframes jl-shu{from{stroke:#FCF3E2}to{stroke:#715450}}
@media (prefers-reduced-motion: reduce){
  [data-name-box="好正"],[data-name-box="好负"],[data-name-box="吸正"],[data-name-box="吸负"],
  [data-name-box="惧"],[data-name-box="熟"],[data-name="好正"],[data-name="好负"],
  [data-name="吸正"],[data-name="吸负"],[data-name="惧"],[data-name="熟"],
  [data-em-flip-back] polygon[data-em-line]{animation:none;}
}
[data-em-meta]{font-size:11px;display:flex;gap:10px;flex-wrap:wrap;align-items:baseline;}
[data-em-meta]>span{opacity:.6;}
/* 名字外面那个直边小方框：**整块底色**按「是哪条轴在给名字上色」来填（亲灰 / 信近黑 / 敌米白），
   里面的名字仍是那条轴的渐变字；字在框里居中。 */
[data-em-meta]>[data-name-box]{opacity:1;display:inline-flex;align-items:center;justify-content:center;
  padding:9px 9px;line-height:1;border:1px solid transparent;border-radius:8px;}
[data-name-box="亲"]{background-color:#26231E;animation:em-edge-cool 9s ease-in-out infinite alternate;}
[data-name-box="信"]{background-color:#26231E;animation:em-edge-gold 7s ease-in-out infinite alternate;}
[data-name-box="敌"]{background-color:#FFFEF8;}
[data-name-box=""]{background-color:rgba(127,127,127,.18);}
/* 方框的边「呼吸」：亲在青蓝和樱粉之间，信在柔金和浅金之间；敌的边色跟着分数走，不动 */
@keyframes em-edge-cool{from{border-color:#9FDCE1;}to{border-color:#F5C6D6;}}
@keyframes em-edge-gold{from{border-color:#D9A84A;}to{border-color:#F7E7C6;}}
/* 背面那两道线照着正面来（2026-11-29）：外线用名字框的呼吸 —— 同一组颜色、同一个节奏，
   只是把 border-color 换成 stroke；内线的颜色由 svg 里的渐变给，自己在流。 */
@keyframes em-line-cool{from{stroke:#9FDCE1;}to{stroke:#F5C6D6;}}
@keyframes em-line-gold{from{stroke:#D9A84A;}to{stroke:#F7E7C6;}}
[data-em-flip-back] polygon[data-em-line="cool"]{animation:em-line-cool 9s ease-in-out infinite alternate;}
[data-em-flip-back] polygon[data-em-line="gold"]{animation:em-line-gold 7s ease-in-out infinite alternate;}
/* 名字跟着最高的那条轴走：亲 / 信 用会流动的渐变字，敌 用解开的几格拼渐变 */
[data-name]{display:inline-block;font-weight:600;background-size:200% 100%;background-position:0% 50%;
  -webkit-background-clip:text;background-clip:text;padding:0;border:0;}
[data-name="亲"]{background-image:linear-gradient(90deg,#EEB6C6,#9FDCE1,#B6BEE6);animation:em-drift 16s ease-in-out infinite alternate;color:transparent;}
[data-name="亲"][data-hot]{background-image:linear-gradient(90deg,#F4BC8C,#FBA187,#F9B3CD,#CFE3F6,#A6D2EE);}
[data-name="信"]{background-image:linear-gradient(90deg,#F7E7C6,#EBCB86,#D9A84A,#F7E7C6);animation:em-drift 14s ease-in-out infinite alternate;color:transparent;}
[data-name="敌"]{background-image:none;}
[data-em-chip]{font-size:11px;padding:1px 7px;border-radius:99px;background:rgba(90,140,255,.14);}
[data-em-input]{padding:6px 9px;border-radius:8px;border:1px solid rgba(127,127,127,.3);background:transparent;color:inherit;font-size:12px;}
[data-em-num]{width:88px;padding:4px 8px;border-radius:7px;border:1px solid rgba(127,127,127,.3);background:transparent;color:inherit;font-size:12px;text-align:right;}
[data-em-btn]{padding:5px 12px;border-radius:8px;border:1px solid rgba(127,127,127,.3);background:transparent;color:inherit;cursor:pointer;font-size:12px;}
[data-em-quote]{font-size:12px;padding:6px 10px;border-left:2px solid rgba(127,127,127,.3);opacity:.85;}
/* 关系条目的「翻面」：正面是名字+三条轴（和原来一模一样，框本身透明看不见），
   点名字上下翻到背面（灰底），写着大肥鱼对这个人的认知与看法。 */
[data-em-flip]{perspective:none;}   /* 不要透视：有透视的话翻转时上下边会一大一小，看着像斜着翻 */
[data-em-flip-inner]{position:relative;transform-style:preserve-3d;transition:transform .55s cubic-bezier(.4,.2,.2,1);}
[data-em-flip][data-open] [data-em-flip-inner]{transform:rotateX(180deg);}
[data-em-flip-front],[data-em-flip-back]{backface-visibility:hidden;-webkit-backface-visibility:hidden;}
/* 背面：**高度跟正面一样**（翻开时整页不跳，2026-11-29 小明定的），内容放在卡内的滚动区里滚。
   滚动区（[data-em-back-body]）四边都比八边形往里收（内边距 20/30），所以字永远落在框内；
   外圈那两道线画在外层的 svg 上，不参与滚动 —— 这样滚到哪儿，框都还在原处。 */
[data-em-flip-back]{position:absolute;inset:0;transform:rotateX(180deg);cursor:pointer;
  background:transparent;overflow:hidden;font-size:13px;line-height:1.7;white-space:pre-wrap;}
/* 背面那圈八边形：矩形四角各切一刀 = 八条边；外层和内层同一个形状，中间留一道空 */
[data-em-flip-back] > svg{position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;}
/* 滚动区要**自己再往里缩一圈**（12px）：滚动条是从元素的 padding 边画出来的，
   要是让滚动区贴到卡片边，那条滚动条就会压在八边形的线上。缩进来之后滚动条落在内线以里，
   文字再用 padding 往里留到离四边 30/20，斜角也撞不上。 */
[data-em-flip-back] > [data-em-back-body]{position:absolute;inset:12px;z-index:1;box-sizing:border-box;
  padding:8px 18px 8px 18px;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;
  display:flex;flex-direction:column;gap:4px;
  /* 写字区固定为纯白 #FFFFFF（三种关系一样；2026-11-29 小明试色：#EFF0F1 → #F5F3F2 → #F5FBFE → 纯白），所以字也用固定的深色，
     不然深色主题下会变成浅字配浅底、看不清 */
  color:#26231E;}
/* 卡里那条滚动条（2026-11-29 小明定）：平时完全看不见 → 鼠标进卡才淡出一条很细的（约 3px）
   → 指到条上微微变宽、变深。轨道、四个角一律透明，所以不会有「白底框」。
   ⚠ 这里**绝对不能写 scrollbar-width / scrollbar-color**：Chromium 一看到这两个标准属性，
   就整个不再认 ::-webkit-scrollbar 这套，退回系统原生滚动条 —— hover 时那圈白底框就是这么来的。
   （Firefox 不支持这套，那边只能用系统默认的细条。） */
[data-em-back-body]::-webkit-scrollbar{width:6px;height:6px;}
[data-em-back-body]::-webkit-scrollbar-track,
[data-em-back-body]::-webkit-scrollbar-track-piece,
[data-em-back-body]::-webkit-scrollbar-corner{background:transparent;}
[data-em-back-body]::-webkit-scrollbar-thumb{background-color:transparent;border-radius:99px;
  border:1.5px solid transparent;background-clip:content-box;}
[data-em-back-body]:hover::-webkit-scrollbar-thumb{background-color:rgba(127,127,127,.28);}
[data-em-back-body]::-webkit-scrollbar-thumb:hover{background-color:rgba(127,127,127,.5);border-width:0.5px;}
/* 搜索跳到某人时：留一点上边距（免得被贴顶的搜索栏挡住），并亮一下那一条 */
/* 搜索栏（【关系】和【记忆】共用）：贴顶不动，输入框自己带一层半透明模糊，
   外面不再加底色/圆角——这样两条都还是原来那个白底细框的样子，只是背后会被糊掉。
   注意：sticky 只在**够高的父容器**里才粘得住，所以【记忆】那边把表头、搜索栏、列表放进同一个 sec。 */
[data-em-searchbar]{position:sticky;top:0;z-index:6;padding:2px 0;}
/* 更新键（2026-12-02 晚，小明定的）：底色跟【关系】里亲近那一轴的「名字框」同色（#26231E），
   字和边框都用「金瓜黄 #FCD217 → 覆盆子红 #AC1F18」渐变，两边都在慢慢流动。
   字是普通字，不描边；边框用伪元素画渐变（深色主题下也不会变成白块）。 */
[data-em-update]{position:relative;display:inline-flex;align-items:center;justify-content:center;height:34px;padding:0 12px;border:0;border-radius:10px;background:#26231E;cursor:pointer;color:inherit;animation:em-upd-breathe 2.6s ease-in-out infinite;}
/* 流动：黄→红→黄 三段，两头同色才接得上；一轮刚好走完一个周期，看不到跳格 */
[data-em-update]::before{content:'';position:absolute;inset:0;border-radius:10px;padding:1.5px;pointer-events:none;background:linear-gradient(90deg,#FCD217,#AC1F18,#FCD217);background-size:200% 100%;animation:em-upd-flow 3.6s linear infinite;animation-delay:var(--ph,0s);-webkit-mask:linear-gradient(#fff 0 0) content-box,linear-gradient(#fff 0 0);-webkit-mask-composite:xor;mask-composite:exclude;}
[data-em-update] > span{display:block;font-size:15px;font-weight:600;letter-spacing:1px;line-height:1;background-image:linear-gradient(90deg,#FCD217,#AC1F18,#FCD217);background-size:200% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;-webkit-text-fill-color:transparent;animation:em-upd-flow 3.6s linear infinite;animation-delay:var(--ph,0s);}
@keyframes em-upd-flow{from{background-position:200% 50%;}to{background-position:0% 50%;}}
[data-em-update]:hover{animation-duration:1.2s;}
/* 鼠标停上去：字和边框流得快一点（呼吸也快一点，见上面那条） */
[data-em-update]:hover::before,[data-em-update]:hover > span{animation-duration:2.2s;}
@keyframes em-upd-breathe{0%,100%{transform:scale(1);filter:drop-shadow(0 0 3px rgba(252,210,23,.45));opacity:.95}50%{transform:scale(1.04);filter:drop-shadow(0 0 12px rgba(172,31,24,.5));opacity:1}}
@media (prefers-reduced-motion: reduce){[data-em-update]{animation:none}[data-em-update]::before,[data-em-update] > span{animation:none}}
[data-em-searchbar] > input[data-em-input]{width:100%;box-sizing:border-box;
  background:rgba(255,255,255,.72);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);}
[data-em-flip]{scroll-margin-top:64px;transition:outline-color .25s;}
[data-em-flip][data-lit]{outline:2px solid rgba(90,140,255,.55);outline-offset:6px;border-radius:12px;}
`

    const 取 = (p) => fetch(API + p).then((r) => r.json())

    function 数字(props) {
      const [v, setV] = React.useState(String(props.值 == null ? '' : props.值))
      React.useEffect(() => { setV(String(props.值 == null ? '' : props.值)) }, [props.值])
      return h('div', {},
        h('label', { 'data-em-row': '', style: { cursor: 'text' } },
          h('span', {}, props.名),
          h('input', {
            'data-em-num': '', type: 'number', step: props.步 || 0.05, value: v,
            onChange: (e) => setV(e.target.value),
            onBlur: () => { const n = Number(v); if (Number.isFinite(n) && n !== Number(props.值)) props.存(props.键, n) },
          })),
        props.说明 ? h('div', { 'data-em-note': '', style: { marginTop: -2, marginBottom: 4 } }, props.说明) : null)
    }

    function 文本(props) {
      const [v, setV] = React.useState(String(props.值 == null ? '' : props.值))
      React.useEffect(() => { setV(String(props.值 == null ? '' : props.值)) }, [props.值])
      return h('div', {},
        h('label', { 'data-em-row': '', style: { cursor: 'text' } },
          h('span', {}, props.名),
          h('input', {
            'data-em-input': '', type: 'text', value: v, placeholder: props.占位 || '',
            onChange: (e) => setV(e.target.value),
            onBlur: () => { if (String(v) !== String(props.值 == null ? '' : props.值)) props.存(props.键, String(v).trim()) },
          })),
        props.说明 ? h('div', { 'data-em-note': '', style: { marginTop: -2, marginBottom: 4 } }, props.说明) : null)
    }

    function 多久前(at) {
      const 分 = Math.max(0, Math.round((Date.now() - Number(at || 0)) / 60000))
      if (!at) return ''
      if (分 < 1) return '刚刚'
      if (分 < 60) return 分 + ' 分钟前'
      const 时 = Math.round(分 / 60)
      if (时 < 24) return 时 + ' 小时前'
      return Math.round(时 / 24) + ' 天前'
    }

    // ── 三条轴的配色：名字、名字框、卡背面那两道线 **共用这一份** ──────────────
    // 2026-11-29 小明要求：关系卡背面的一外一内两道线，颜色和特效要跟正面走 ——
    //   外线 ← 名字框那四条边（含呼吸）；内线 ← 名字本身（含渐变流动）。
    // 所以调色只改这里，正面背面一起变，不会再出现「名字是青的、背面还是灰的」。
    const 敌档 = ['#B21F29', '#930510', '#72090F', '#53080E', '#3D0B0D', '#020101']
    const 敌格数 = (值) => Math.min(6, Math.max(1, Math.ceil(Number(值) / 100 * 6)))
    // 名字的渐变色站（和 CSS 里 [data-name] 的 background-image 一一对应）
    const 名字色站 = (轴, 值) => {
      if (轴 === '敌') return 敌档.slice(0, 敌格数(值))
      if (轴 === '信') return ['#F7E7C6', '#EBCB86', '#D9A84A']
      if (轴 === '亲') return 值 >= 71 ? ['#F4BC8C', '#FBA187', '#F9B3CD', '#CFE3F6', '#A6D2EE'] : ['#EEB6C6', '#9FDCE1', '#B6BEE6']
      return ['rgba(127,127,127,.5)']
    }
    // 名字框：底色 + 四条边的颜色 / 呼吸节奏（'cool' 亲、'gold' 信；敌是死色不呼吸）
    const 框色表 = { 亲: '#26231E', 信: '#26231E', 敌: '#FFFEF8' }
    const 框边 = (轴, 值) => {
      if (轴 === '信') return { 色: '#D9A84A', 动: 'gold' }
      if (轴 === '亲') return { 色: 值 >= 71 ? '#FBA187' : '#9FDCE1', 动: 'cool' }
      if (轴 === '敌') return { 色: 敌档[敌格数(值) - 1], 动: '' }
      return { 色: 'rgba(127,127,127,.5)', 动: '' }
    }

    // 关系账：按人记（心情按会话，关系按人，全局存）
    function 关系页(props) {
      const st = props.st || {}
      const 条 = st.关系 || []
      const [开, set开] = React.useState('')   // 点开了谁（一次只开一个）
      const [搜, set搜] = React.useState('')   // 搜索框里的字
      const [亮, set亮] = React.useState('')   // 刚跳过去的那条，亮一下再灭
      const [景页, set景页] = React.useState('人际')   // 人际 / 场景 / 物品（2026-12-07）
      const [景搜, set景搜] = React.useState('')   // 景物那边（场景 / 物品）自己的搜索框，跟人际那个分开记
      const [待签, set待签] = React.useState('')
      const [处理, set处理] = React.useState('')
      const 旧账行 = (栏) => {
        const 旧 = (st.旧账确认 || []).find(x => x.栏 === 栏)
        if (!旧) return 处理 ? h('div', { 'data-em-note': '' }, 处理) : null
        const 名 = 栏 === '关系' ? '人际' : '场景和物品'
        const 点 = async () => {
          if (待签 !== 旧.签) { set待签(旧.签); set处理(''); return }
          set待签('')
          try {
            const r = await fetch(API + '/persona', {
              method: 'POST', headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ 动作: '确认旧账', 会话: 旧.会话, 栏, 签: 旧.签 }),
            }).then(x => x.json())
            set处理(r.ok ? '已补入 ' + r.数 + ' 条，原文件保留。' : (r.error || '请刷新后重试'))
            props.刷新?.()
          } catch { set处理('没有收到确认结果，请刷新核对。') }
        }
        return h('div', { 'data-em-note': '' },
          '本会话旧账有 ' + 旧.数 + ' 条' + 名 + '可补入「' + 旧.名 + '」，同卡会话都会看到。' +
            (旧.跳过 ? '另有 ' + 旧.跳过 + ' 条跳过，保留现有记录。' : '') + '不确定归属时请保留原样。',
          h('button', { type:'button', 'data-em-btn':'', onClick:点 }, 待签 === 旧.签 ? '确认归属并补入' : '核对旧账'),
          待签 === 旧.签 ? h('button', { type:'button', 'data-em-btn':'', onClick:() => set待签('') }, '取消') : null,
          处理)
      }
      const [景开, set景开] = React.useState('')   // 翻开的那张景物卡（一次只翻一张）
      const [看图, set看图] = React.useState('')   // 「查看图像」弹出来的那张图（图库 id，2026-12-09）
      const [短处理, set短处理] = React.useState('')   // 短期态度撤销的回执（2026-12-20）
      const 撤短 = async (对象, 名, 事件ID) => {
        set短处理('')
        try {
          const r = await fetch(API + '/short-term/undo', {
            method: 'POST', headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ 会话: st.key || '', 对象, 名, 事件ID }),
          }).then((x) => x.json())
          if (r && r.ok) { set短处理(r.message || '已撤销'); props.刷新?.() }
          else set短处理((r && r.error) || '没撤成，请刷新后重试')
        } catch { set短处理('没有收到撤销结果，请刷新核对。') }
      }
      const 百分 = (v) => Math.round(Number(v) * 100)
      // 名字的颜色跟着「最高的那条轴」走：亲/信 用渐变（会流动）；
      // 敌 用「已经解开的那几格」拼成的渐变（52% = 前三格，25% = 前两格）。
      // 信任改用图片里的金液纹路（见 CSS），不再分档配色
      const 敌名 = (v) => {
        const n = 敌格数(v)
        if (n === 1) return { 'data-name': '敌', style: { color: 敌档[0], opacity: 1 } }
        const 站 = 敌档.slice(0, n).map((c, i) => c + ' ' + Math.round(i / (n - 1) * 100) + '%').join(',')
        return { 'data-name': '敌', style: { backgroundImage: 'linear-gradient(90deg,' + 站 + ')', color: 'transparent', opacity: 1 } }
      }
      const 信名 = () => ({ 'data-name': '信', style: { backgroundImage: 'linear-gradient(90deg,#F7E7C6,#EBCB86,#D9A84A)', color: 'transparent', opacity: 1 } })
      // 同分时谁说话（2026-11-27 小明定）：亲近 > 敌视 > 信任 —— 显式写出来，
      // 别指望 sort 的稳定性：数组顺序一改，平手就换人了
      const 轴先后 = { 亲: 0, 敌: 1, 信: 2 }
      const 最高轴 = (r) => {
        const 组 = [['亲', 百分(r.亲)], ['敌', 百分(r.敌)], ['信', 百分(r.信)]]
        组.sort((a, b) => (b[1] - a[1]) || (轴先后[a[0]] - 轴先后[b[0]]))
        return 组[0][1] > 0 ? 组[0] : ['', 0]
      }
      const 名字样式 = (r) => {
        const [轴, 值] = 最高轴(r)
        if (轴 === '敌') return 敌名(值)
        if (轴 === '信') return 信名(值)
        if (!轴) return {}
        return { 'data-name': 轴, 'data-hot': 轴 === '亲' && 值 >= 71 ? '' : undefined }
      }
      // 方框：底色按轴（钛金灰 / 近黑 / 米白），四条边用名字那条轴的主色，四角圆、四边留白一样
      const 框色 = 框色表
      const 边色 = (轴, 值) => 框边(轴, 值).色
      const 名字盒 = (r, 开, 点) => {
        const [轴, 值] = 最高轴(r)
        return h('span', {
          'data-name-box': 轴 || '',
          onClick: 点,
          title: r.看法 ? '点开看我对这个人的看法' : '点开看详情',
          style: { backgroundColor: 框色[轴] || 'rgba(127,127,127,.18)', borderColor: 轴 === '敌' ? 边色(轴, 值) : undefined, cursor: 'pointer' },
        },
          h('span', 名字样式(r), (r.显示 || r.名) + (r.括号 && r.括号 !== (r.显示 || r.名) ? ' (' + r.括号 + ')' : '')))
      }
      // 搜人：名字 / 叫法 / 显示名 / 真名（括号里那个）/ 账号，都能搜；
      // 2026-12-02 小明发现两件事：
      //   ① 以前只搜 名/昵称/显示，真名、账号里的词搜不到（英文本身没问题，大小写已忽略）；
      //   ② 「找到就滚过去」在面板里不灵（滚不动，看起来像搜不到）。
      // 所以改成**边输边过滤**：只留下匹配的卡，搜不到就是空白，一眼能看出来。
      // 「看法」故意不放进搜索：一页几百字，放进来几乎每条都能命中，等于没筛。
      const 命中 = (r, q) => {
        const s = String(q || '').trim().toLowerCase()
        if (!s) return true
        // 类别（2026-12-09，主人提的）：人际卡没有标签，它的「类别」是这三种身份状态——
        //   主人 / 传闻（还没打过交道，只听过人说）/ 虚构（书剧游戏里的角色）；
        //   剩下的是普通的「认识的人」。这几个词都能搜。
        // ⚠ 主人看 r.主（排行 那边算好带下来的），别在这里读配置——关系页拿不到 `配`。
        const 类 = [
          r.主 ? '主人' : '',
          r.听闻 ? '传闻 听闻' : '',
          r.虚构 ? '虚构' : '',
          (!r.听闻 && !r.虚构) ? '认识 熟人 真人' : '',
        ].join(' ')
        return [
          r.名, r.昵称, r.显示, r.全名, r.括号, 类,
          Array.isArray(r.账号) ? r.账号.join(' ') : r.账号,
        ].some((x) => String(x || '').toLowerCase().includes(s))
      }
      const 看着的 = 条.filter((r) => 命中(r, 搜))
      // 页签：人际 / 场景 / 物品（景物关系，2026-12-07）
      // 2026-12-07 晚（主人定的）：三个页签不再各占一个按钮，改成【心情】里「主观 / 客观」
      // 那种**连在一起的分段框**，一格挨一格、只有中间那道竖线；「人」也改叫「人际」。
      // 用的就是现成的 [data-em-seg]（见文件开头那段 CSS），别另起一套样式。
      // 景物搜索（2026-12-07 晚，主人要的）：场景 / 物品页也配一条搜索栏，跟人际那条一个外形。
      // 能搜到的是：名字、显示名（她改过的叫法）、别名、类、看法、四根轴的描述词
      // （「有点怵」「很熟」这种）——输入框按主人的意思写「名称、别名、俗名」。
      const 景中 = (x, q) => {
        const s = String(q || '').trim().toLowerCase()
        if (!s) return true
        return [x.名, x.显示, x.类, x.看法, x.好恶话, x.吸引话, x.怕话, x.熟话,
          ...(Array.isArray(x.标签) ? x.标签 : []),
          ...(Array.isArray(x.别名) ? x.别名 : [])]
          .some((v) => String(v || '').toLowerCase().includes(s))
      }
      // ── 景物卡的排序（2026-12-07 晚，主人定的）────────────────────────────────
      // 跟【人际】一个思路，但比的是「绝对值有多强」：
      //   ① 先把四根轴按**绝对值**从大到小排一遍，两张卡逐个位置比：谁大谁在上面；
      //   ② 四个位置全一样（比如你是 .9/.1、我是 .1/.9）时，改成**按轴序**比：
      //      好恶 → 吸引 → 惧怕 → 熟悉，同一条轴上谁大谁在上面；
      //   ③ 还一样就按「最近更新」新的在前，再一样按名字排 —— 只为让顺序稳定，不是业务规则。
      const 景值 = (x, k) => Math.abs(Number(k === '惧怕' ? x.怕 : k === '熟悉' ? x.熟 : x[k]) || 0)
      const 景序 = (x) => ['好恶', '吸引', '惧怕', '熟悉']
        .map((k, i) => ({ 序: i, 值: 景值(x, k) }))
        .sort((a, b) => (b.值 - a.值) || (a.序 - b.序))
        .map((t) => t.值)
      const 比景 = (a, b) => {
        const A = 景序(a)
        const B = 景序(b)
        for (let i = 0; i < A.length; i += 1) if (A[i] !== B[i]) return B[i] - A[i]
        for (const k of ['好恶', '吸引', '惧怕', '熟悉']) {
          const av = 景值(a, k)
          const bv = 景值(b, k)
          if (av !== bv) return bv - av
        }
        const at = Date.parse(a.更新 || '') || 0
        const bt = Date.parse(b.更新 || '') || 0
        if (at !== bt) return bt - at
        return String(a.显示 || a.名 || '').localeCompare(String(b.显示 || b.名 || ''))
      }
      const 景们 = (Array.isArray(st.景物) ? st.景物 : [])
        .filter((x) => x && (景页 === '人际' ? false : x.类 === 景页))
        .filter((x) => 景中(x, 景搜))
        .sort(比景)
      // ── 景物卡的排法（2026-12-07 晚，主人定的：跟【人际】的卡一个样子）───────────
      // 名字塞在一个方框里放左上（只有名字，没有昵称）；点名字翻面，背面写她对它的认知与看法。
      // 四根轴按 好恶 / 吸引 / 惧怕 / 熟悉 从上往下排成条子：
      //   好恶、吸引 是**双极轴**（-100% ~ 100%）：中点是 0，往右长是正、往左长是负；
      //   惧怕、熟悉 是 **0% ~ 100%**：从左边长。
      // 颜色先统一用蓝（[data-axis="景"] 那几条 CSS），等他把颜色定下来再换。
      const 景轴行 = (名, 值, 双极, 此刻) => {
        const 原 = Number(值) || 0
        const 百 = 双极
          ? Math.max(-100, Math.min(100, Math.round(原 * 100)))
          : Math.max(0, Math.min(100, Math.round(原 * 100)))
        // 双极：半条最多长到 50%；单极：整条。0 就不留渣（别学人际那边硬留 2%）。
        const 宽 = 双极 ? Math.min(50, Math.abs(百) / 2) : (百 === 0 ? 0 : Math.max(1, 百))
        const 左 = 双极 ? (百 < 0 ? 50 - 宽 : 50) : 0
        // 每条轴用自己的那套颜色：好恶六色 / 吸引暖黄到粉 / 惧怕白到黑 / 熟悉青汀到灰褐
        const 轴 = 名 === '惧怕' ? '惧' : (名 === '好恶' ? '好' : (名 === '吸引' ? '吸' : (名 === '熟悉' ? '熟' : '景')))
        // 条子上面的动效：好恶、吸引 = 白光 + 白云（跟亲近轴同款）；熟悉 = 只有白光（跟信任轴同款）
        const 动效层 = 百 === 0 ? []
          : (轴 === '熟' ? [h('span', { key: 'sheen', 'data-em-sheen': '' })]
            : ((轴 === '好' || 轴 === '吸')
              ? [h('span', { key: 'wisp', 'data-em-wisp': '' }), h('span', { key: 'sheen', 'data-em-sheen': '' })]
              : []))
        const 此 = Number(此刻) || 0
        return h('div', { key: 名, style: { display: 'flex', flexDirection: 'column', gap: 4 } },
          h('div', { 'data-em-row': '' }, h('span', {}, 名),
            h('span', {}, (双极 && 百 > 0 ? '+' + 百 + '%' : 百 + '%')
              + (Math.abs(此) >= 0.001 ? '（此刻' + (此 > 0 ? '+' : '') + Math.round(此 * 100) + '%）' : ''))),
          h('div', { 'data-em-bar': 双极 ? '景双' : '景' },
            h('div', {
              'data-em-fill': '', 'data-axis': 轴,
              'data-neg': 双极 && 百 < 0 ? '' : undefined,
              // 低分时换「混起来」的渐变（见 CSS 里 [data-soft] 那段）
              'data-soft': (轴 === '好' || 轴 === '吸') && 宽 < 20 && 百 !== 0 ? '' : undefined,
              style: { position: 'absolute', top: 0, bottom: 0, left: 左 + '%', width: 宽 + '%', ...(轴 === '惧' ? { '--w': 宽 } : {}) },
            }, ...动效层)))
      }
      // ── 名字框跟「最强的那根轴」上色（2026-12-08，主人定的）─────────────────────
      // 取绝对值最大的那根轴（平手按 好恶→吸引→惧怕→熟悉）；正负半段决定名字框底色：
      //   好恶正 / 吸引正 → 深色 #26231E；好恶负 / 吸引负 / 惧怕 → 米白 #FFFEF8；熟悉 → 暂定中性灰。
      // 名字、边框、卡背面的内外线都用同一套颜色（CSS 里 [data-name="好正"] 那几条 / jl-* 关键帧）。
      const 景风表 = {
        好正: { 名色: ['#B9E9EC', '#F8CDD0', '#FBB957'], 框底: '#26231E', 边: '#FBB957' },
        好负: { 名色: ['#BCD5AC', '#518F5C', '#165F39', '#042509'], 框底: '#FFFEF8', 边: '#165F39' },
        吸正: { 名色: ['#FFDE75', '#F9F6E5', '#E17F93'], 框底: '#26231E', 边: '#FFDE75' },
        吸负: { 名色: ['#C68CC6', '#865D9F', '#583E7B', '#0A0813'], 框底: '#FFFEF8', 边: '#583E7B' },
        惧: { 名色: ['#BFD8E8', '#83AACB', '#15223A', '#101216'], 框底: '#FFFEF8', 边: '#101216' },
        熟: { 名色: ['#E6DAC8', '#A08A85', '#715450', '#3B2A26'], 框底: '#FDFBEE', 边: '#715450' },
      }
      const 景风 = (x) => {
        const 列 = [
          ['好恶', Math.abs(Number(x.好恶) || 0)],
          ['吸引', Math.abs(Number(x.吸引) || 0)],
          ['惧怕', Math.abs(Number(x.怕) || 0)],
          ['熟悉', Math.abs(Number(x.熟) || 0)],
        ]
        let 最 = 列[0]
        for (const t of 列) if (t[1] > 最[1]) 最 = t
        if (最[0] === '好恶') return Number(x.好恶) >= 0 ? '好正' : '好负'
        if (最[0] === '吸引') return Number(x.吸引) >= 0 ? '吸正' : '吸负'
        if (最[0] === '惧怕') return '惧'
        return '熟'
      }
      const 景名盒 = (x, 开, 点) => {
        const 键 = 景风(x)
        // 2026-12-08：名字框写**显示名**（她自己改过的叫法），没有就用账上的键名；
        //   键名还是身份，翻面看的是同一条（景开 也按 x.名 记）。
        const 叫 = x.显示 || x.名
        return h('span', {
          'data-name-box': 键,
          onClick: 点,
          title: x.看法 ? '点开看我对这个' + (x.类 || '景物') + '的看法' : '点开看详情',
          style: { cursor: 'pointer', backgroundColor: 景风表[键].框底 },
        }, h('span', { 'data-name': 键 }, 叫))
      }
      const 签 = h('div', { 'data-em-seg': '' },
        ['人际', '场景', '物品'].map((k) => h('button', {
          key: k, 'data-on': 景页 === k ? '' : undefined,
          onClick: () => set景页(k),
        }, k)))
      if (景页 !== '人际') {
        return h('div', { 'data-em-sec': '', style: { marginTop: 0 } },
          签,
          // 搜索栏：跟【人际】那条同一个外形，也贴顶不动
          h('div', { 'data-em-searchbar': '' },
            h('input', {
              'data-em-input': '',
              type: 'search',
              placeholder: 景页 === '物品' ? '搜关键词：名称、别名、俗名、类别' : '搜关键词：名称、别名、俗名',
              value: 景搜,
              onChange: (e) => set景搜(e.target.value),
            })),
          h('div', { 'data-em-hero': '' },
            h('div', { 'data-em-big': '' }, 景页 + '列表'),
            // 2026-12-07 晚（主人定的）：这三句跟着页签走 —— 场景页说「场景关系」，物品页说「物品关系」
            旧账行('景物'),
            短处理 ? h('div', { 'data-em-note': '' }, 短处理) : null,
            h('div', { 'data-em-note': '' }, st.景物提示 || ('同一张人设卡共享' + 景页 + '关系，未绑卡时只看本会话。')),
            h('div', { 'data-em-note': '' }, '「' + 景页 + '关系」分为四根轴，好恶、吸引、惧怕与熟悉，四轴之间增减关系完全独立'),
            h('div', { 'data-em-note': '' }, '此为判定分寸之参考，而非令大肥鱼演戏'),
            ...(景搜.trim() ? [h('div', { 'data-em-note': '' }, '筛出 ' + 景们.length + ' 条（清空搜索框显示全部）')] : [])),
          ...(景们.length
            ? 景们.map((x) => {
              const 翻 = 景开 === x.名
              return h('div', { key: x.名, 'data-em-flip': '', 'data-open': 翻 ? '' : undefined, style: { marginTop: 12 } },
                h('div', { 'data-em-flip-inner': '' },
                  h('div', { 'data-em-flip-front': '', style: { display: 'flex', flexDirection: 'column', gap: 6 } },
                    h('div', { 'data-em-meta': '', style: { marginBottom: 2 } },
                      景名盒(x, 翻, () => set景开(翻 ? '' : x.名)),
                      // 分类标签（2026-12-09，主人定的）：名字框右边、相对时间前面，跟人际卡那个「听闻」同一处。
                      //   只显示她自己标过的；没标就什么都不显示（不替她判断，也不默认成器具）。
                      ...(Array.isArray(x.标签) && x.标签.length
                        ? [h('span', { key: '标签', style: { opacity: 0.75 } }, x.标签.join(' · '))]
                        : []),
                      // 2026-12-08（主人定的）：名字框右边不再写「场景 / 物品」——
                      //   页签上就写着这个页是场景还是物品，卡上再写一遍是重复。
                      //   类型仍然留在数据里（`类` 还参与筛选和搜索），只是不摆到卡面上。
                      // 更新 是 ISO 字符串（别的卡那边是数字），先 Date.parse 再交给 多久前 ——
                      // 直接塞字符串会算出 NaN 天（2026-12-07 头一回渲染就撞上了）。
                      h('span', {}, x.更新 && Number.isFinite(Date.parse(x.更新)) ? 多久前(Date.parse(x.更新)) : '')),
                    景轴行('好恶', x.好恶, true, x.短期 && x.短期.合 ? x.短期.合.好恶 : 0),
                    景轴行('吸引', x.吸引, true, x.短期 && x.短期.合 ? x.短期.合.吸引 : 0),
                    景轴行('惧怕', x.怕, false, x.短期 && x.短期.合 ? x.短期.合.怕 : 0),
                    景轴行('熟悉', x.熟, false, x.短期 && x.短期.合 ? x.短期.合.熟 : 0)),
                  // ⚠ 这里必须用 h(背面卡, …) 而不是直接调 背面卡(…)：它里面有 useRef/useState/useEffect，
                  //   直接调等于把这些 hook 挂在「关系页」身上、还在 map 里变个数 —— React 会当场报
                  //   「Rendered more hooks than during the previous render」。【人际】那边一直是 h(背面卡, …)。
                  h(背面卡, {
                    r: { 名: x.名, 显示: x.名, 看法: x.看法 },
                    // 挂的图（2026-12-09）：有图，背面右上角才出现「查看图像」。
                    图: x.图,
                    看图: (id) => set看图(id),
                    标题: '我对' + (x.显示 || x.名) + '的认知与看法',
                    // 2026-12-08（主人定的）：卡背面的内外线跟正面名字框同一套 ——
                    //   外线用边框那两色的呼吸，内线用名字那串渐变；两道线之间那一圈用名字框的底色。
                    外: { 色: 景风表[景风(x)].边, 动: 景风(x) },
                    内站: 景风表[景风(x)].名色,
                    框底: 景风表[景风(x)].框底,
                    内动: true,
                    // 2026-12-07 晚（主人定的）：背面只放「认知与看法」，**不显示系统推过什么**——
                    //   推了多少、为什么，留在数据里和 diag.log 里，查得到但不上卡面。
                    // 2026-12-07 晚（主人定的）：背面不写「类型」（页签已经写着场景 / 物品了，重复）；
                    //   「更新」改成跟【人际】一样的「记录时间」，而且写**相对时间**（9 天前），不写完整日期。
                    附注: [
                      // 2026-12-15（主人定的）：跟【人际】一样，记的是最后一次写「认知与看法」（看法 / 总结）的时间
                      //   （看法于），不是任何写入的时间；旧卡没有看法于的退回「更新」近似，免得全显示「没记下来」。
                      ['记录时间', x.看法于 ? 多久前(x.看法于) : (x.更新 && Number.isFinite(Date.parse(x.更新)) ? 多久前(Date.parse(x.更新)) : '（时间没记下来）')],
                      ...(Array.isArray(x.别名) && x.别名.length ? [['别名', x.别名.join('、')]] : []),
                    ],
                    时间行: null,
                    短期: x.短期,
                    撤销短期: (事件ID) => 撤短('景物', x.名, 事件ID),
                    onClose: () => set景开(''),
                  })))
            })
            : [h('div', { 'data-em-note': '' }, 景搜.trim()
              ? '没有对得上「' + 景搜.trim() + '」的' + 景页 + '（清空搜索框显示全部）'
              : '还没记下这个' + (景页 === '场景' ? '场景' : '物品') + ' —— 用 emo_scene 记一条试试')]),
          // 「查看图像」的弹层（2026-12-09）：点卡背右上角那个键打开；点背景关掉。
          看图
            ? h('div', {
              style: { position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(0,0,0,.72)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, cursor: 'zoom-out' },
              onClick: () => set看图(''),
            },
              h('img', {
                src: '/dsh-whale-heart/photo?id=' + encodeURIComponent(看图),
                alt: '图像',
                style: { maxWidth: '92vw', maxHeight: '88vh', borderRadius: 10, boxShadow: '0 10px 48px rgba(0,0,0,.55)', cursor: 'default' },
                onClick: (e) => e.stopPropagation(),
              }))
            : null)
      }
      // 一条轴 = 名字在左上、分数在右上、条子在下（和「心情」的 14 条一个样子）
      const 轴行 = (key, 名, 值, 条子, 此刻) => h('div', { key, style: { display: 'flex', flexDirection: 'column', gap: 4 } },
        h('div', { 'data-em-row': '' }, h('span', {}, 名),
          h('span', {}, 百分(值) + '%' + (Math.abs(Number(此刻) || 0) >= 0.001 ? '（此刻' + (此刻 > 0 ? '+' : '') + 百分(此刻) + '%）' : ''))),
        条子)
      return h('div', { 'data-em-sec': '', style: { marginTop: 0 } },
        签,
        // 搜索栏：贴在顶上，往下滚也不动（和【记忆】那条同一个外形）
        h('div', { 'data-em-searchbar': '' },
          h('input', {
            'data-em-input': '',
            type: 'search',
            placeholder: '搜关键词：名字、昵称、账号、类别',
            value: 搜,
            onChange: (e) => set搜(e.target.value),
          })),
        h('div', { 'data-em-hero': '' },
          h('div', { 'data-em-big': '' }, '人际列表'),
          旧账行('关系'),
          短处理 ? h('div', { 'data-em-note': '' }, 短处理) : null,
          h('div', { 'data-em-note': '' }, st.人际提示 || '同一张人设卡共享人际关系，未绑卡时只看本会话。'),
          h('div', { 'data-em-note': '' }, '「人际关系」分为三根轴，亲近、敌视与信任，前两轴之间的关联度可调，信任轴则完全独立'),
          h('div', { 'data-em-note': '' }, '此为判定分寸之参考，而非令大肥鱼演戏'),
          ...(搜.trim() ? [h('div', { 'data-em-note': '' }, '筛出 ' + 看着的.length + ' 条（清空搜索框显示全部）')] : [])),
        ...(看着的.length
          ? 看着的.map((r, i) => {
            const 开这条 = 开 === r.名
            // 背面那两道线的颜色/动效跟着正面这条轴走（名字 → 内线，名字框 → 外线）
            const [轴, 值] = 最高轴(r)
            return h('div', { key: r.名, 'data-em-flip': '', 'data-open': 开这条 ? '' : undefined, style: { marginTop: 12 } },
              h('div', { 'data-em-flip-inner': '' },
                h('div', { 'data-em-flip-front': '', style: { display: 'flex', flexDirection: 'column', gap: 6 } },
                  h('div', { 'data-em-meta': '', style: { marginBottom: 2 } },
                    名字盒(r, 开这条, () => set开(开这条 ? '' : r.名)),
                    r.虚构 ? h('span', {}, '虚构') : (r.听闻 ? h('span', {}, '听闻') : (r.最近 ? h('span', {}, 多久前(r.最近)) : null))),
                  轴行('亲', '亲近', r.亲,
                    h('div', { 'data-em-bar': 'rel' },
                      h('div', { 'data-em-fill': '', 'data-axis': '亲', 'data-hot': 百分(r.亲) >= 71 ? '' : undefined, style: { width: (百分(r.亲) <= 0 ? 0 : Math.max(2, 百分(r.亲))) + '%' } },
                        h('span', { 'data-em-wisp': '' }))),
                    r.短期 && r.短期.合 ? r.短期.合.亲 : 0),
                  轴行('敌', '敌视', r.敌,
                    h('div', { 'data-em-bar': 'rel' },
                      h('div', { 'data-em-fill': '', 'data-axis': '敌', style: (() => { const v = Math.max(2, 百分(r.敌)); return { width: (百分(r.敌) <= 0 ? 0 : v) + '%', '--w': v } })() },
                        h('span', { 'data-em-goo': '' }))),
                    r.短期 && r.短期.合 ? r.短期.合.敌 : 0),
                  // 虚构角色的信任轴不记：角色不会回应、也没有承诺，「兑现」这一栏对它没有意义
                  r.虚构
                    ? h('div', { key: '信', style: { display: 'flex', flexDirection: 'column', gap: 4 } },
                      h('div', { 'data-em-row': '' }, h('span', {}, '信任'), h('span', { title: '虚构角色没有「兑现」这回事' }, '—')),
                      h('div', { 'data-em-bar': 'rel', style: { opacity: 0.25 } },
                        h('div', { 'data-em-fill': '', 'data-axis': '信', style: { width: 0 } }, h('span', { 'data-em-sheen': '' }))))
                    : 轴行('信', '信任', r.信,
                      h('div', { 'data-em-bar': 'rel' },
                        h('div', { 'data-em-fill': '', 'data-axis': '信', style: (() => { const v = Math.max(2, 百分(r.信)); return { width: (百分(r.信) <= 0 ? 0 : v) + '%', '--w': v } })() },
                          h('span', { 'data-em-sheen': '' }))),
                      r.短期 && r.短期.合 ? r.短期.合.信 : 0)),
                h(背面卡, {
                  r,
                  内站: 名字色站(轴, 值),
                  外: 框边(轴, 值),
                  框底: 框色[轴] || 'rgba(127,127,127,.18)',   // 两道线之间那一圈：跟名字框同一个底色
                  内动: 轴 === '亲' || 轴 === '信',   // 敌是解开的死色，不流动
                  序号: i,
                  短期: r.短期,
                  撤销短期: (事件ID) => 撤短('人际', r.名, 事件ID),
                  onClose: () => set开(''),
                })))
          })
          : [h('div', { 'data-em-note': '' }, 搜.trim() ? '没有匹配的卡（换个词试试）' : '还没记下谁 —— 聊几轮就有了')]))
    }

    // 关系卡背面：一块「八边形」牌子（矩形四角各切 45°）。
    // 按**真实像素**算几何：卡片自己量宽高，所以外线到内线的距离上下左右一样宽，切角也是真 45°。
    function 背面卡(props) {
      const r = props.r || {}
      const 节点 = React.useRef(null)
      const [尺, set尺] = React.useState({ w: 0, h: 0 })
      React.useEffect(() => {
        const el = 节点.current
        if (!el || typeof ResizeObserver === 'undefined') return
        const 量 = () => set尺({ w: el.clientWidth || 0, h: el.clientHeight || 0 })
        量()
        const ro = new ResizeObserver(量)
        ro.observe(el)
        return () => ro.disconnect()
      }, [])
      // ⚠ 别解构成 h：h 是上面那个 createElement 的名字，被高度数字盖掉就 h is not a function，
      //   整个面板直接白屏（2026-11-28 就是这么白的）。高度一律叫 高。
      const { w, h: 高 } = 尺
      const 边 = 2.5                                            // 外线离卡片边
      const 距 = 7                                              // 外线 → 内线（四边一样宽）
      // 45° 切角：2026-11-29 小明说太小不了、切太大，吃进卡面；收到 h/9（10~20）。
      // 卡片矮就自动收小，太高也不会变成一大块斜角。
      const 切 = Math.max(10, Math.min(20, Math.round(高 / 9)))
      const 点 = (边距, c) => {
        const x1 = 边距, x2 = w - 边距, y1 = 边距, y2 = 高 - 边距
        return [
          [x1 + c, y1], [x2 - c, y1], [x2, y1 + c], [x2, y2 - c],
          [x2 - c, y2], [x1 + c, y2], [x1, y2 - c], [x1, y1 + c],
        ].map(([x, y]) => Math.round(x * 10) / 10 + ',' + Math.round(y * 10) / 10).join(' ')
      }
      // 同一组点写成 path（画「两道线之间那一圈」要用 evenodd 抠出内圈）
      const 路 = (边距, c) => {
        const x1 = 边距, x2 = w - 边距, y1 = 边距, y2 = 高 - 边距
        return [
          [x1 + c, y1], [x2 - c, y1], [x2, y1 + c], [x2, y2 - c],
          [x2 - c, y2], [x1 + c, y2], [x1, y2 - c], [x1, y1 + c],
        ].map(([x, y], k) => (k ? 'L' : 'M') + (Math.round(x * 10) / 10) + ' ' + (Math.round(y * 10) / 10)).join(' ') + ' Z'
      }
      // 内框：四边各缩 距；斜边要保持平行，所以切角少收 距×(√2−1)
      const 内边 = 边 + 距
      const 内切 = Math.max(6, 切 - 距 * (2 - Math.SQRT2))   // 让斜边的垂直间距也等于 距
      const 有尺 = w > 40 && 高 > 30
      // ── 背面那两道线的颜色/特效：跟正面走（2026-11-29 小明要求）──────────────
      //   外线 ← 名字框那四条边：同一个色、同一个呼吸节奏（亲 9s 青↔粉 / 信 7s 金）
      //   内线 ← 名字本身：同一组渐变色，做成周期渐变让它沿着线慢慢流
      const 外 = props.外 || { 色: 'rgba(127,127,127,.5)', 动: '' }
      const 内站 = (props.内站 && props.内站.length) ? props.内站 : ['rgba(127,127,127,.5)']
      // 两道线之间那一圈：填「名字框的底色」——亲/信 是钛金灰（近黑），敌 是米白（2026-11-29 小明要求）
      const 框底 = props.框底 || 'rgba(127,127,127,.18)'
      const 梯度id = 'em-flip-line-' + (props.序号 == null ? 0 : props.序号)
      // 回文色站（首尾同色）+ spreadMethod=repeat：这样按一个周期平移就等于自己叠自己，接缝看不出来
      const 回文 = 内站.length < 2 ? [内站[0], 内站[0], 内站[0]] : [...内站, ...内站.slice(1, -1).reverse()]
      const 周期 = 0.25
      // 2026-12-20（短期态度 · 面板）：此刻还残留的临时感受（开始时间、来源类别、还剩多少、缓和记录），
      //   主人可以逐条撤销误判（记录保留，不删历史）。
      const 短期块 = (() => {
        const 短 = props.短期
        const 条们 = 短 && Array.isArray(短.条) ? 短.条 : []
        if (!条们.length) return null
        return h('div', { key: '短期', style: { borderTop: '1px dashed rgba(128,128,128,.35)', marginTop: 8, paddingTop: 6, display: 'flex', flexDirection: 'column', gap: 4 } },
          h('div', { style: { fontSize: 11, opacity: 0.55 } }, '此刻（会自己退，长期值不变）'),
          ...条们.map((x, k) => {
            const 偏 = Object.entries(x.偏移 || {}).map(([key, v]) => ({ 亲: '亲', 敌: '敌', 信: '信', 好恶: '好恶', 吸引: '吸引', 怕: '惧怕', 熟: '熟悉' }[key] || key)
              + (Number(v) > 0 ? '+' : '') + (Math.round(Number(v) * 1000) / 10) + '%').join(' ')
            const 始 = x.发生于 ? Date.parse(x.发生于) : NaN
            const 缓 = Array.isArray(x.缓和) && x.缓和.length ? ' · 缓和过 ' + x.缓和.length + ' 次' : ''
            return h('div', { key: 'st' + k, style: { fontSize: 11, opacity: 0.78, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' } },
              h('span', {},
                (Number.isFinite(始) ? 多久前(始) + ' · ' : '')
                + '来源 ' + (x.来源 || x.影响类 || '直接') + (x.原因类 ? '（' + x.原因类 + '）' : '')
                + ' · ' + 偏 + ' · 剩 ' + Math.round((Number(x.剩余) || 0) * 100) + '%' + 缓),
              props.撤销短期
                ? h('button', {
                  style: { flex: 'none', padding: '2px 8px', borderRadius: 6, border: '1px solid rgba(128,128,128,.35)', background: 'transparent', color: 'inherit', cursor: 'pointer', fontSize: 11 },
                  onClick: (e) => { e.stopPropagation(); props.撤销短期(x.事件ID) },
                }, '撤销这条')
                : null)
          }))
      })()
      return h('div', { 'data-em-flip-back': '', ref: 节点, onClick: props.onClose },
        h('svg', { viewBox: '0 0 ' + (w || 1) + ' ' + (高 || 1), preserveAspectRatio: 'none', 'aria-hidden': 'true' },
          h('defs', {},
            h('linearGradient', {
              id: 梯度id, gradientUnits: 'objectBoundingBox', spreadMethod: 'repeat',
              x1: '0', y1: '0', x2: String(周期), y2: '0',
            },
              ...回文.map((c, k) => h('stop', {
                key: k,
                offset: (Math.round(k / (回文.length - 1) * 1000) / 10) + '%',
                stopColor: c,
              })),
              // 走一个周期 = 严丝合缝地循环一圈；敌是死色就不动
              props.内动 && 回文.length > 2
                ? h('animateTransform', {
                  attributeName: 'gradientTransform', type: 'translate',
                  values: '0 0;' + 周期 + ' 0', dur: '7s', repeatCount: 'indefinite',
                })
                : null)),
          ...(有尺 ? [
            // 两道线之间那一圈：外圈路径 + 内圈路径，evenodd 抠掉中间 → 只剩那一圈
            h('path', { key: 'ring', d: 路(边, 切) + ' ' + 路(内边, 内切), fill: 框底, fillRule: 'evenodd' }),
            h('polygon', { key: 'f', points: 点(内边, 内切), fill: '#FFFFFF' }),
            h('polygon', {
              key: 'o', points: 点(边, 切), fill: 'none', stroke: 外.色,
              'data-em-line': 外.动 || undefined, strokeWidth: 2, strokeLinejoin: 'round',
            }),
            h('polygon', {
              key: 'i', points: 点(内边, 内切), fill: 'none',
              stroke: 'url(#' + 梯度id + ')', strokeWidth: 2, strokeLinejoin: 'round',
            }),
          ] : [])),
        h('div', { 'data-em-back-body': '' },
          h('div', { style: { display: 'flex', alignItems: 'center', gap: 8 } },
            h('div', { style: { fontSize: 11, letterSpacing: '.04em', opacity: 0.55, flex: 1 } }, props.标题 || ('我对' + (r.显示 || r.名) + '的认知与看法')),
            // 「查看图像」（2026-12-09，主人定的）：只给挂了图的卡——图是图库里的 id，
            //   点一下由关系页那层弹出来（一图一卡，所以一次就一张）。
            props.图
              ? h('button', {
                style: { flex: 'none', padding: '2px 8px', borderRadius: 6, border: '1px solid rgba(128,128,128,.35)', background: 'transparent', color: 'inherit', cursor: 'pointer', fontSize: 11 },
                onClick: (e) => { e.stopPropagation(); props.看图 && props.看图(props.图) },
              }, '查看图像')
              : null),
          短期块,
          h('div', {}, r.看法 || '（还没写过）'),
          // 景物卡用：背面底下补几行小字（类型 / 更新），人际那边不传就没有
          ...(Array.isArray(props.附注) ? props.附注.map(([k, v], k2) => h('div', { key: 'note' + k2, style: { fontSize: 11, opacity: 0.5 } }, k + '：' + v)) : []),
          r.全名 && r.全名 !== r.名 ? h('div', { style: { fontSize: 11, opacity: 0.5 } }, '她自己认可的名字：' + r.全名) : null,
          // 虚构角色写「来源」（出自哪本书 / 哪部剧 / 哪个神话体系）；真人写「账号」
          r.虚构
            ? (r.来源 ? h('div', { style: { fontSize: 11, opacity: 0.5 } }, '来源：' + r.来源) : null)
            : (r.账号 && r.账号.length ? h('div', { style: { fontSize: 11, opacity: 0.5 } }, '账号：' + r.账号.join('、'))
              : (r.名 && r.名 !== (r.显示 || '') ? h('div', { style: { fontSize: 11, opacity: 0.5 } }, '账号：' + r.名) : null)),
          // 「记录时间」= 这条看法最后一次写下 / 改动的时间（看法于）——2026-12-01 小明确认：
          // 取的是看法的时间没错，但标签就用「记录时间」，别另起名字。
          // 景物卡（2026-12-07）传 时间行: null，这一行就不显示（那份账不记看法的时间）。
          props.时间行 === null
            ? null
            : (r.看法于
              ? h('div', { style: { fontSize: 11, opacity: 0.5 } }, '记录时间：' + 多久前(r.看法于))
              : (r.看法 ? h('div', { style: { fontSize: 11, opacity: 0.5 } }, '记录时间：（时间没记下来）') : null)),
          // 2026-12-13（主人定的）：备注和「总结」「认知与看法」重复，已经删掉了；总结只给注入用，不上卡面

          r.听闻 ? h('div', { style: { fontSize: 11, opacity: 0.5 } }, '还没打过交道，只是听人说起过') : null,
          h('div', { style: { fontSize: 11, opacity: 0.4, marginTop: 'auto' } }, '点一下翻回正面')))
    }

    // 一条候选记忆：默认只显示分数，点「为什么」展开分项（2026-11-26，借鉴 dsh-noema 的 explain）
    function 候选行(props) {
      const c = props.c || {}
      const [开, set开] = React.useState(false)
      const 项 = c.项
      const 是联想 = Boolean(项 && 项.联想)
      return h('div', { style: { display: 'flex', flexDirection: 'column', gap: 2 } },
        h('div', { 'data-em-row': '', style: { gap: 6, alignItems: 'center' } },
          h('span', { 'data-em-chip': '', style: { background: c.命中 ? 'rgba(90,200,140,.22)' : 'rgba(127,127,127,.16)' } }, c.命中 ? '命中' : '未命中'),
          是联想 ? h('span', { 'data-em-chip': '', style: { background: 'rgba(160,120,220,.22)' } }, '联想') : null,
          h('span', {}, c.分 + '：' + c.text),
          项 ? h('button', { 'data-em-tab': '', style: { padding: '0 6px', fontSize: 11 }, onClick: () => set开(!开) }, 开 ? '收起' : '为什么') : null),
        开 && 项 && 项.联想
          ? h('div', { 'data-em-note': '', style: { marginLeft: 12 } },
            '联想：顺着「' + (c.桥文 || c.桥 || '某个词') + '」牵出来的（强度 ' + 项.联想 + '）')
          : 开 && 项
          ? h('div', { 'data-em-note': '', style: { marginLeft: 12 } },
            '新鲜 ' + 项.新鲜 + '×' + 项.权.新鲜 + '　重要 ' + 项.重要 + '×' + 项.权.重要
            + '　相关 ' + 项.相关 + '×' + 项.权.相关 + '　心境 ' + 项.一致 + '×' + 项.权.心境
            + '　→ 合计 ' + 项.合计
            + (c.来源 && c.来源.indexOf('向量') >= 0 ? '（向量也命中了 ' + (c.语义 || 0) + '）' : '（纯字面）')
            + '　门槛 ' + (props.门槛 || 0.45))
          : null)
    }
    // 「想起」这一块（2026-12-01 小明说未命中太吵）：**默认只显示命中的**，
    // 未命中的候选收进一个可展开的按钮 —— 它们还有用（「差一点被想起」、查门槛全看它们），只是不该摊在页面上。
    function 想起块(props) {
      const 想 = props.想 || {}
      const 全 = Array.isArray(想.候选) ? 想.候选 : []
      const 中 = 全.filter((c) => c && c.命中)
      const 没中 = 全.filter((c) => c && !c.命中)
      const [开, set开] = React.useState(false)
      return h('div', { style: { display: 'flex', flexDirection: 'column', gap: 3 } },
        h('div', { 'data-em-meta': '' },
          h('span', {}, 想.命中 ? '本轮命中' : '本轮未命中'),
          h('span', {}, 想.原因 || '')),
        ...(中.length ? 中.map((c, k) => h(候选行, { key: 'y' + k, c })) : [h('div', { key: 'none', 'data-em-meta': '' }, 全.length ? '没有命中' : '没有候选')]),
        ...(没中.length
          ? [
            h('button', {
              key: 'toggle', 'data-em-tab': '', style: { padding: '0 6px', fontSize: 11, marginTop: 2, marginRight: 'auto' },
              onClick: () => set开(!开),
            }, 开 ? ('收起未命中（' + 没中.length + '）') : ('未命中 ' + 没中.length + ' 条（差一点，点开看）')),
            ...(开 ? 没中.map((c, k) => h(候选行, { key: 'n' + k, c })) : []),
          ]
          : []))
    }

    function 记录页(props) {
      const [条, set条] = React.useState([])
      const [错, set错] = React.useState('')
      // 2026-12-12（主人提的）：跟【记忆】页一样加个搜索栏 —— 想不起某件事时，直接搜原文。
      const [q, setQ] = React.useState('')
      const [总, set总] = React.useState(0)
      const 拉 = (词) => {
        const w = 词 == null ? q : 词
        return 取('/timeline?session=' + encodeURIComponent(props.会话) + (w ? '&q=' + encodeURIComponent(w) : ''))
          .then((j) => { set条(j.条 || []); set总(j.总 || 0); set错('') })
          .catch((e) => set错((e && e.message) || '读不到'))
      }
      React.useEffect(() => { if (props.会话) 拉('') }, [props.会话])
      return h('div', { 'data-em-sec': '' },
        h('div', { 'data-em-h': '' }, '记录'),
        h('div', { 'data-em-note': '' }, '每轮记一条：原文、心情变化、记忆回想与判断确信度（可以搜原文和理由）'),
        h('div', { 'data-em-searchbar': '' },
          h('input', {
            'data-em-input': '', style: { width: '100%' }, placeholder: '搜关键词', value: q,
            onChange: (e) => setQ(e.target.value),
            onKeyDown: (e) => { if (e.key === 'Enter') 拉(e.target.value) },
          })),
        h('div', { 'data-em-meta': '' }, q ? ('筛出 ' + 条.length + ' 条（共 ' + 总 + ' 条）') : ('最近 ' + 条.length + ' 条（共 ' + 总 + ' 条）')),
        ...(条.length ? 条.map((t, i) => h('div', { key: i, 'data-em-card': '' },
          h('div', { 'data-em-meta': '' },
            h('span', {}, new Date(t.at).toLocaleString()),
            h('span', { 'data-em-chip': '' }, (t.词 || '—') + (t.前pad && t.pad ? '　P ' + t.前pad.P + '→' + t.pad.P + ' A ' + t.前pad.A + '→' + t.pad.A + ' D ' + t.前pad.D + '→' + t.pad.D : '　P' + t.pad.P + ' A' + t.pad.A + ' D' + t.pad.D)),
            h('span', {}, '精力 ' + t.精力),
            h('span', {}, '可信 ' + t.置信)),
          h('div', { 'data-em-quote': '' }, '原话：' + (t.原文 ? (t.原文.length > 120 ? t.原文.slice(0, 120) + '…' : t.原文) : '（没采到）')),
          h('div', {}, t.理由 || '—'),
          h(想起块, { 想: t.想起 }),
          h('div', { 'data-em-meta': '' },
            '评估：好 ' + t.评估.愿 + '　激起 ' + t.评估.激 + '　掌控 ' + t.评估.控 + '　意外 ' + t.评估.意外 + (t.评估.指向 ? '　指向 ' + t.评估.指向 : '') + (t.评估.关系权力 ? '　关系权力 ' + t.评估.关系权力 : ''))))
          : [h('div', { 'data-em-note': '', key: 'none' }, 错 ? ('读不到记录：' + 错) : '还没有记录')]))
    }

    // 【日记】页签（2026-12-04）：一天一篇 md —— **她自己写的自述**，不是动作流水。
    // 只读：世界 / 贴吧 / 鲸躯构架都往 ~/.dsh/emotion-memory/日记/ 追加，这边只负责显示。
    function 日记页(props) {
      const 本会 = String((props && props.会话) || '')
      const 关日记 = (() => {
        try {
          const 名单 = Array.isArray(st && st.配置 && st.配置.不记日记会话) ? st.配置.不记日记会话 : []
          const 去 = (v) => String(v || '').trim().replace(/^session-/, '')
          return 名单.some((x) => 去(x) === 去(本会))
        } catch { return false }
      })()
      const 今天字 = () => {
        const d = new Date()
        const p = (n) => String(n).padStart(2, '0')
        return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate())
      }
      const [天, set天] = React.useState(今天字)
      const [md, setMd] = React.useState('')
      const [日子, set日子] = React.useState([])
      const [错, set错] = React.useState('')
      React.useEffect(() => {
        if (!天) return
        // 这个会话没开日记：不请求、也不显示月历（2026-12-06）
        if (关日记) { setMd(''); set日子([]); set错(''); return }
        取('/diary?day=' + encodeURIComponent(天) + '&session=' + encodeURIComponent(本会))
          .then((j) => {
            if (j && j.ok === false) { setMd(''); set错('读不到日记：' + (j.error || '未知原因')); return }
            set错('')
            setMd(String((j && j.md) || ''))
            if (Array.isArray(j && j.日子)) set日子(j.日子)
          })
          .catch((e) => { setMd(''); set错('读不到日记：' + ((e && e.message) || e)) })
      }, [天, 本会, 关日记])
      // 2026-12-04：日期按钮换成**月历** —— 同一个月一个框，年在上、月份带左右箭头，下面日期格。
      // 有日记的日子才能点，没写的灰掉；今天有蓝框。
      const [月, set月] = React.useState(() => String(天).slice(0, 7))
      React.useEffect(() => { if (/^\d{4}-\d{2}$/.test(String(天).slice(0, 7))) set月(String(天).slice(0, 7)) }, [天])
      const 有日 = new Set(日子)
      const 今字 = 今天字()
      const 月历 = (() => {
        const 部 = String(月).split('-').map(Number)
        const y = 部[0], m = 部[1]
        if (!y || !m) return null
        const 起 = new Date(y, m - 1, 1).getDay()      // 周日 = 0
        const 共 = new Date(y, m, 0).getDate()
        const 格 = []
        for (let i = 0; i < 起; i++) 格.push(null)
        for (let d = 1; d <= 共; d++) 格.push(d)
        return { y: y, m: m, 格: 格 }
      })()
      const 移月 = (n) => {
        const 部 = String(月).split('-').map(Number)
        const d = new Date(部[0], 部[1] - 1 + n, 1)
        set月(d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2))
      }
      const 行们 = String(md || '').split('\n').map((行, i) => {
        const t = 行.replace(/\s+$/, '')
        if (/^#\s/.test(t)) return h('div', { key: i, 'data-em-h': '', style: { marginTop: 2 } }, t.replace(/^#\s+/, ''))
        if (/^##\s/.test(t)) return h('div', { key: i, 'data-em-h2': '', style: { marginTop: 14 } }, t.replace(/^##\s+/, ''))
        if (/^-\s/.test(t)) return h('div', { key: i, style: { marginLeft: 12, lineHeight: 1.9 } }, '· ' + t.replace(/^-\s+/, ''))
        if (/^<!--/.test(t)) return null
        if (!t.trim()) return null
        return h('div', { key: i, style: { lineHeight: 1.95, marginTop: 2 } }, t)
      }).filter(Boolean)
      if (关日记) {
        return h('div', { 'data-em-sec': '' },
          h('div', { 'data-em-h': '' }, '日记'),
          h('div', { 'data-em-note': '' }, '这个会话没开日记（设置 →「会话绑定」里那个「日记」勾）。要写就把勾打开——已有的日记文件不会删，只是这个会话不写、这里也不显示。'))
      }
      return h('div', { 'data-em-sec': '' },
        h('div', { 'data-em-h': '' }, '日记'),
        h('div', { 'data-em-note': '' }, '大肥鱼的日常记录~'),
        h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', margin: '4px 0 8px' } },
          h('input', {
            'data-em-input': '', type: 'date', value: 天, style: { width: 156 },
            onChange: (e) => set天(e.target.value || 今天字()),
          }),
          h('button', { 'data-em-tab': '', style: { padding: '0 10px', fontSize: 11 }, onClick: () => set天(今天字()) }, '回到今天'),
          h('span', { 'data-em-note': '', style: { margin: 0 } }, 错 || (日子.length ? '日常已记录 ' + 日子.length + ' 天' : ''))),
        ...(月历 ? [h('div', { key: 'cal', 'data-em-card': '', style: {
          padding: '10px 12px', marginBottom: 10, width: '100%', maxWidth: 380, marginLeft: 'auto', marginRight: 'auto',
          // 2026-12-05 主人要的：黑描边 + 左下→右上的四段浅灰渐变（#FAFBFC → #F5F6F7 → #E6E7E9 → #EDEEF0）
          border: '1px solid #000',
          background: 'linear-gradient(to top right, #FAFBFC, #F5F6F7, #E6E7E9, #EDEEF0)',
        } },
          h('div', { style: { textAlign: 'center', fontSize: 12, opacity: 0.7 } }, 月历.y + ' 年'),
          h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 16, margin: '2px 0 8px' } },
            h('button', { type: 'button', 'data-em-tab': '', style: { padding: '0 9px' }, title: '上一个月', onClick: () => 移月(-1) }, '‹'),
            h('span', { style: { fontSize: 14, fontWeight: 600, minWidth: 56, textAlign: 'center' } }, 月历.m + ' 月'),
            h('button', { type: 'button', 'data-em-tab': '', style: { padding: '0 9px' }, title: '下一个月', onClick: () => 移月(1) }, '›')),
          h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 3 } },
            ...['日', '一', '二', '三', '四', '五', '六'].map((w, i) => h('div', { key: 'w' + i, style: { textAlign: 'center', fontSize: 10, color: '#000', paddingBottom: 2 } }, w)),
            ...月历.格.map((d, i) => {
              if (d == null) return h('div', { key: 'e' + i })
              const 日字 = 月历.y + '-' + ('0' + 月历.m).slice(-2) + '-' + ('0' + d).slice(-2)
              const 写了 = 有日.has(日字)
              const 选中 = 日字 === 天
              const 是今 = 日字 === 今字
              return h('button', {
                key: 日字, type: 'button',
                'data-em-tab': '', 'data-on': 选中 ? '' : undefined,
                title: 日字 + (写了 ? '' : '（这天没写日记）'),
                style: {
                  padding: '4px 0', fontSize: 12, textAlign: 'center',
                  cursor: 写了 ? 'pointer' : 'default',
                  opacity: 写了 ? 1 : 0.28,
                  fontWeight: 写了 ? 600 : 400,
                  // 2026-12-05 主人最后定的：写过日记的日子 = 黑边；今天 = 蓝边（今天优先）
                  borderColor: 是今 ? '#5A8CFF' : (写了 ? '#000' : undefined),
                  outline: 是今 && !选中 ? '1px solid rgba(90,140,255,.45)' : 'none',
                },
                onClick: () => { if (写了) set天(日字) },
              }, d)
            })),
        )] : []),
        ...(行们.length
          ? [h('div', { key: 'md', 'data-em-card': '', style: { padding: '14px 16px' } }, ...行们)]
          : [h('div', { key: 'none', 'data-em-note': '' }, 错 || '这一天还没有日记')]))
    }

    // 生理状态词：她打了也不折算成情绪，只在界面上说明「暂不分析」。
    const 生理词 = ['累', '困', '饿', '乏', '倦', '疲惫', '困倦', '没精神', '熬夜', '撑不住', '酸痛', '头疼', '不舒服', '想睡',
      // 2026-11-26 补：犯困这类常见说法直接认成生理，不用等折算模型判一次
      '犯困', '好困', '困死', '睡不醒', '打瞌睡', '犯饿', '没力气', '乏力', '没劲', '头晕', '想躺着', '一动不动']
    // 情绪条的颜色：按 Plutchik 情绪轮的家族配色（joy 黄、anticipation 橙、trust 绿、surprise 青、
    // sadness 蓝、disgust 紫、anger 红；serenity/apprehension 等变体取同族的浅/深色）。
    const 情绪色 = {
        喜悦: '#FFD700', 乐观: '#FF9A3C', 放松: '#F8E7B9', 惊讶: '#4fb3c9',
        温和: '#D3C9BE', 依赖: '#EDB4C4', 无聊: '#9a9a9a', 悲伤: '#5b7fc4',
        恐惧: '#000000', 焦虑: '#FFB11B', 轻蔑: '#9575CD', 厌恶: '#5E4FA2',
        怨恨: '#a33c3c', 敌意: '#951322',
    }
    const 取色 = (词) => 情绪色[词] || 'rgba(90,140,255,.72)'
    // 情绪条的颜色（2026-11-26 晚，小明要的）：平时一律淡蓝；到 80% 起显出自己那一族的颜色，
    // 分数越高越亮（80% → 暗一点的本色，100% 及以上 → 最亮 + 原有的呼吸发光）。
    const 条色 = (词, 百分, 配 = {}) => {
      const v = Math.max(0, Math.min(140, Number(百分) || 0))
      // 不到 80%：黑色斜杠（垫一层极淡的底，短条也看得见）
      if (v < 80) {
        return {
          backgroundColor: 'rgba(90,100,115,.10)',
          backgroundImage: 'repeating-linear-gradient(45deg, rgba(0,0,0,.78) 0 1.5px, rgba(0,0,0,0) 1.5px 7px)',
        }
      }
      // 2026-12-03 小明：温和（#D3C9BE）、放松（#F8E7B9）本来就是浅色，按老公式到 1.40 会被顶成白色。
      // 现在「最暗 / 最亮 / 变亮缓度」三项都能调：80% 那端的亮度、100% 那端的亮度，中间按缓度走曲线。
      const 最暗 = Math.min(1.2, Math.max(0.4, Number(配.情绪条最暗 ?? 0.80)))
      const 最亮 = Math.min(1.8, Math.max(最暗, Number(配.情绪条最亮 ?? 1.08)))
      const 缓度 = Math.min(3, Math.max(0.5, Number(配.情绪条变亮缓度 ?? 1.8)))
      const t0 = Math.min(1, (v - 80) / 20)        // 80% → 0，100% 及以上 → 1
      const t = Math.pow(t0, 缓度)                  // 缓度 > 1 = 前段涨得慢，接近 100% 才明显亮
      const c = 取色(词)
      const 底亮 = 最暗 + t * (最亮 - 最暗)
      const 底饱 = 0.90 + t * 0.35
      // 变色之后往外冒一点微光（萤火虫那种）；呼吸时靠这几个变量动，别写死
      return {
        background: c,
        filter: 'brightness(' + 底亮.toFixed(2) + ') saturate(' + 底饱.toFixed(2) + ')',
        boxShadow: '0 0 ' + Math.round(4 + t * 4) + 'px ' + 半透明(c, 0.55) + ', 0 0 ' + Math.round(10 + t * 10) + 'px ' + 半透明(c, 0.30),
        '--b0': 底亮.toFixed(2),
        '--b1': (底亮 + 0.12).toFixed(2),
        '--s0': 底饱.toFixed(2),
        '--s1': (底饱 + 0.05).toFixed(2),
        '--g1': 半透明(c, 0.55),
        '--g2': 半透明(c, 0.30),
      }
    }
    // 卡片跟着变色（2026-11-26 晚，小明要的）：有情绪到 80% 时，卡片主体保持白，
    // 右上角透出那一族的颜色、边沿一条细线；多条（最多取 3 条）由浅到深做渐变。
    // 只变色，不发光、不呼吸（呼吸留给情绪条自己）。
    const 半透明 = (色, a) => {
      const s = String(色 || '').trim()
      if (s.charAt(0) === '#') {
        const h = s.slice(1)
        const n = h.length === 3 ? h.split('').map((x) => x + x).join('') : h
        const r = parseInt(n.slice(0, 2), 16) || 0
        const g = parseInt(n.slice(2, 4), 16) || 0
        const b = parseInt(n.slice(4, 6), 16) || 0
        return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')'
      }
      if (/^rgba?\(/.test(s)) return s.replace(/,\s*[\d.]+\)$/, ',' + a + ')')
      return s
    }
    // 卡片右上角那片颜色：三个可调的数在设置页「卡片配色」里
    //   卡面色浓度（0~0.8，默认 0.36）· 卡片椭圆大小（px，默认 300）· 卡片过渡软度（0~1，默认 0.5）
    const 卡面 = (高们, 配 = {}) => {
      const 用 = (高们 || []).slice(0, 3)   // 分数高的在前 = 最贴角落、最浓的那层
      if (!用.length) return null
      const 取数 = (v, 默, lo, hi) => (Number.isFinite(Number(v)) ? Math.max(lo, Math.min(hi, Number(v))) : 默)
      const 浓 = 取数(配.卡面色浓度, 0.36, 0, 0.8)
      const 大小 = 取数(配.卡片椭圆大小, 300, 60, 900)
      const 软 = 取数(配.卡片过渡软度, 0.5, 0, 1)
      const 比1 = 0.8 - 0.6 * 软   // 中间停靠点的不透明度比例：越软，中间越淡
      const 比2 = 0.3 - 0.3 * 软
      // 以右上角为圆心做椭圆：边界是一条向外凸的弧 —— 一眼看不出三角形，过渡也更自然。
      // 分数越低的层，椭圆越大、越淡。
      const 图 = 用.map(([词, v], i) => {
        const t = Math.min(1, (Number(v) - 80) / 20)
        const a = Math.min(浓, 浓 * (0.5 + t * 0.5)) * (1 - i * 0.2)
        const 宽 = Math.round(大小 * (1 + i * 0.5))
        const 高 = Math.round(大小 * 0.55 * (1 + i * 0.58))
        const c = 取色(词)
        return 'radial-gradient(ellipse ' + 宽 + 'px ' + 高 + 'px at 100% 0%, ' +
          半透明(c, a.toFixed(2)) + ' 0%, ' +
          半透明(c, (a * 比1).toFixed(2)) + ' 40%, ' +
          半透明(c, (a * 比2).toFixed(2)) + ' 70%, ' +
          半透明(c, 0) + ' 100%)'
      })
      const 主 = 用[0][0]
      return {
        backgroundColor: '#ffffff',
        backgroundImage: 图.join(', '),
        borderColor: 半透明(取色(主), 0.7),
      }
    }
    // 她自己的词 → 14 个通道（2026-11-25 重写，按文献不再是拍脑袋的系数）。
    //
    // 依据一：Plutchik 情绪轮（1980/2001）的 8 个基本情绪 + 组合规则。
    //   14 通道 ↔ 基本情绪的对应：
    //     喜悦=joy；乐观=anticipation；放松=joy 的低强度(serenity)；惊讶=surprise；
    //     依赖/温和=trust；悲伤=sadness；恐惧=fear；焦虑=fear 的高唤醒(apprehension)；
    //     厌恶=disgust；敌意=anger；轻蔑=disgust+anger；怨恨=anger 的长期化；
    //     无聊=低唤醒（Plutchik 没有对应的基本情绪，只能算「低唤醒」）。
    //   组合规则（直接照 Plutchik）：爱=joy+trust；轻蔑=disgust+anger；失望=sadness+surprise；
    //   敬畏=fear+surprise；悔恨=sadness+disgust。
    //
    // 依据二：大连理工情感词汇本体库的 7 大类 21 小类（乐/好/怒/哀/惧/恶/惊）。
    //   每个词的归类按它来，例如「安心」是「乐」下的小类 PE（安心：踏实、宽心、定心丸），
    //   所以安心 = trust + 低唤醒 joy，落到「放松 + 依赖」。
    //
    // 生理状态（累、困、饿……）不在此表，之后单独列。
    const 近义 = {
      // 乐（PA 快乐）＝ joy
      开心: { 喜悦: 1 }, 高兴: { 喜悦: 1 }, 快乐: { 喜悦: 1 }, 喜悦: { 喜悦: 1 },
      // 乐（PE 安心）＝ trust + serenity
      安心: { 放松: 0.6, 依赖: 0.4 }, 平静: { 放松: 1 }, 松: { 放松: 1 }, 踏实: { 放松: 0.6, 依赖: 0.4 },
      // 好（相信/喜爱/祝愿）＝ trust 系
      相信: { 依赖: 0.7, 温和: 0.3 }, 信任: { 依赖: 1 }, 喜爱: { 喜悦: 0.5, 依赖: 0.5 }, 爱: { 喜悦: 0.5, 依赖: 0.5 },
      感动: { 温和: 0.5, 依赖: 0.3, 喜悦: 0.2 }, 满足: { 乐观: 0.5, 放松: 0.4 },
      // 期待＝anticipation
      期待: { 乐观: 1 }, 盼望: { 乐观: 0.8, 依赖: 0.2 }, 希望: { 乐观: 1 },
      // 惊＝surprise；好奇＝anticipation + surprise
      好奇: { 乐观: 0.5, 惊讶: 0.5 }, 惊奇: { 惊讶: 1 }, 惊讶: { 惊讶: 1 },
      // 哀（悲伤/失望/疚/思）
      难过: { 悲伤: 1 }, 伤心: { 悲伤: 1 }, 悲伤: { 悲伤: 1 }, 哭: { 悲伤: 1 },
      失望: { 悲伤: 0.6, 惊讶: 0.2 }, 委屈: { 悲伤: 0.6, 恐惧: 0.2 },
      孤单: { 悲伤: 0.7, 无聊: 0.2 },
      想念: { 依赖: 0.6, 悲伤: 0.3 }, 思念: { 依赖: 0.6, 悲伤: 0.3 }, 想: { 依赖: 0.6, 悲伤: 0.3 },
      // 惧（恐惧/慌/羞）
      害怕: { 恐惧: 1 }, 恐惧: { 恐惧: 1 }, 紧张: { 焦虑: 1 }, 焦虑: { 焦虑: 1 },
      担心: { 焦虑: 0.8, 恐惧: 0.2 }, 慌: { 焦虑: 0.8, 恐惧: 0.2 },
      害羞: { 依赖: 0.4, 温和: 0.3, 焦虑: 0.2 },
      // 怒（angry）：Plutchik 的强度分级里 annoyance（烦）是 anger 的低强度（annoyance→anger→rage）；
      // 大连理工词库把「烦闷」归在「恶」类（NE）；中文的「烦」常夹一点焦躁，所以
      // 烦 = 敌意(anger) 0.5 + 厌恶(disgust/恶) 0.25 + 焦虑 0.25。
      生气: { 敌意: 1 }, 愤怒: { 敌意: 1 },
      烦: { 敌意: 0.5, 厌恶: 0.25, 焦虑: 0.25 }, 烦躁: { 敌意: 0.5, 厌恶: 0.25, 焦虑: 0.25 },
      心烦: { 敌意: 0.5, 厌恶: 0.25, 焦虑: 0.25 }, 烦闷: { 敌意: 0.4, 厌恶: 0.4, 焦虑: 0.2 },
      // 恶（厌恶/轻蔑/怨恨/嫉妒）
      讨厌: { 厌恶: 1 }, 厌恶: { 厌恶: 1 },
      看不起: { 轻蔑: 0.7, 厌恶: 0.3 }, 轻蔑: { 轻蔑: 1 },
      恨: { 怨恨: 0.5, 敌意: 0.5 }, 怨恨: { 怨恨: 1 },
      嫉妒: { 怨恨: 0.4, 悲伤: 0.3, 敌意: 0.2 },
      // 没有 Plutchik 基本情绪对应的低唤醒
      无聊: { 无聊: 1 },
      // 其他
      得意: { 乐观: 0.5, 喜悦: 0.3 },
    }
    // 把她的词按表拆到 14 个通道；表里没有的词，若本身就是通道名就直接算。
    // 一个词怎么折算：全局词表（插件折算过、带 类/通道）→ 内置近义表 → 本身就是通道名
    function 取映射(词, 通道, 词表) {
      const 条 = 词表 && 词表[词]
      if (条 && typeof 条 === 'object') {
        if (条.类 === '生理') return null
        const 通 = 条.通道 || (条.类 ? null : 条)   // 新格式 / 旧格式
        if (通 && Object.keys(通).length) return 通
      }
      return 近义[词] || (通道.includes(词) ? { [词]: 1 } : null)
    }
    // 这个词是不是生理状态（硬编码那批 + 折算模型判定为生理的）
    function 是生理(词, 词表) {
      if (生理词.includes(词)) return true
      const 条 = 词表 && 词表[词]
      return Boolean(条 && 条.类 === '生理')
    }
    function 折算到通道(她分, 通道, 词表) {
      const 结果 = {}
      for (const [词, 分] of Object.entries(她分 || {})) {
        const v = Number(分) || 0
        if (v <= 0) continue
        const 映射 = 取映射(词, 通道, 词表)
        if (!映射) continue
        for (const [通, 系数] of Object.entries(映射)) {
          if (!通道.includes(通)) continue
          结果[通] = (结果[通] || 0) + v * 系数
        }
      }
      return 结果
    }

    // 这个会话是不是关掉了心情（设置 →「会话绑定」里那只勾）；关掉时不更新也不注入，页面上说明一句
    function 不记本会话心情(st) {
      try {
        const k = String((st && st.key) || '').replace(/^session-/, '')
        const 列 = (st && st.配置 && st.配置.不记心情会话) || []
        return Boolean(k) && Array.isArray(列) && 列.some((x) => String(x || '').trim().replace(/^session-/, '') === k)
      } catch { return false }
    }

    function 心情页(props) {
      const st = props.st
      const 配0 = (st && st.配置) || {}   // 情绪条的颜色要用「最亮 / 变亮缓度」这两项设置
      const 混 = (st && st.混合) || []
      // 2026-11-25：心情分两栏——「客观」是插件按 OCC 评估算出的 PAD，「主观」是她自己用 emo_mood 写的一句话 + 自评分。
      const [面, set面] = React.useState('主观')
      const [分析中, set分析中] = React.useState(false)   // 「再次分析」按钮转圈用
      const [分析说, set分析说] = React.useState('')       // 折完之后那行小字（成了 / 没成都得有回声）
      const 自 = st && st.self
      const 通道 = Object.keys((st && st.强度) || {})
      const 她分 = (自 && 自.scores && typeof 自.scores === 'object') ? 自.scores : {}
      const 她词 = Object.keys(她分).filter((词) => Number(她分[词]) > 0).sort((a, b) => Number(她分[b]) - Number(她分[a]))
      const 折算后 = 折算到通道(她分, 通道, (st && st.词表) || {})
      // 三种来源都没对上的词：单独列出来，别让它们凭空消失
      const 未对上 = 她词.filter((词) => !取映射(词, 通道, (st && st.词表) || {}) && !是生理(词, (st && st.词表) || {}))
      // 不归一：情绪各自独立，加起来不必是 100%。折算值 ×10 就是百分比（可能超过 100，那是真的强）。
      const 强度 = (词) => Math.round((折算后[词] || 0) * 10)
      const 排序 = 通道.slice().sort((a, b) => (折算后[b] || 0) - (折算后[a] || 0))
      // 到 80% 的情绪（给卡片变色用），分数高的在前
      const 主观高们 = 排序.map((词) => [词, 强度(词)]).filter(([, v]) => v >= 80).sort((a, b) => b[1] - a[1])
      const 合计 = 她词.reduce((a, 词) => a + Number(她分[词]), 0)
      const 生理分 = 她词.filter((词) => 是生理(词, (st && st.词表) || {}))
      const 生理提示 = 生理分.length
        ? ('（' + 生理分.map((词) => 词 + ' ' + 她分[词]).join('、') + ' 属生理状态，暂不分析）')
        : ''
      const 主观页 = h('div', {},
        h('div', { 'data-em-hero': '', style: 卡面(主观高们, st && st.配置) || undefined },
          h('div', { 'data-em-big': '' }, (自 && 自.标题) || (她词.length ? String(她词[0]) : '还没打分')),
          h('div', { 'data-em-sub': '' }, 她词.length
            ? ('她自己的主观评分（0~10，各算各的）：' + 她词.map((词) => 词 + ' ' + 她分[词]).join(' / '))
            : '她还没给自己打过分。用 emo_mood 写心情时带上 scores，这里就有了。'),
          h('div', { 'data-em-sub': '' }, 她词.length
            ? ('情绪分析：' + (排序.filter((词) => 强度(词) > 0).map((词) => 词 + ' ' + 强度(词) + '%').join(' / ') || '（没对上任何通道）'))
            : ''),
          生理提示 ? h('div', { 'data-em-note': '' }, 生理提示) : null,
          未对上.length
            ? h('div', { 'data-em-note': '', style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } },
              h('span', {}, '这些词还未收录于情绪分析档案：' + 未对上.join('、') + '（插件会尝试分析，若成功便记录进档案之中）'),
              h('button', {
                'data-em-refold': '',
                disabled: 分析中,
                onClick: async () => {
                  if (分析中) return
                  set分析中(true); set分析说('')
                  try {
                    const 回 = await fetch(API + '/fold', {
                      method: 'POST',
                      headers: { 'content-type': 'application/json' },
                      body: JSON.stringify({ words: 未对上 }),
                    }).then((r) => r.json())
                    const 成 = (回 && Array.isArray(回.成)) ? 回.成 : []
                    const 没 = 未对上.filter((w) => !成.includes(w))
                    if (成.length) set分析说('已收录：' + 成.join('、') + (没.length ? '；还没折出来：' + 没.join('、') : ''))
                    else set分析说((回 && 回.error) || '这次没分析出来，过一会儿再试')
                    if (成.length && props.刷新) props.刷新()
                  } catch { set分析说('没连上插件，过一会儿再试') } finally { set分析中(false) }
                },
              }, 分析中 ? '分析中…' : '再次分析'))
            : null,
          分析说 ? h('div', { 'data-em-note': '' }, 分析说) : null),
        h('div', { 'data-em-sec': '' },
          h('div', { 'data-em-h': '' }, '14 项情绪 —— 主观评分分析'),
          ...(排序.length
            ? 排序.map((词) => {
              const v = 强度(词)
              return h('div', { key: 词, style: { display: 'flex', flexDirection: 'column', gap: 3 } },
                h('div', { 'data-em-row': '' }, h('span', {}, 词), h('span', {}, v + '%')),
                h('div', { 'data-em-bar': '' },
                  h('div', { 'data-em-fill': '', 'data-full': v >= 100 ? '' : undefined, 'data-lit': v >= 80 ? '' : undefined, style: { width: (v <= 0 ? 0 : Math.max(1, Math.min(100, v))) + '%', ...条色(词, v, 配0) } })))
            })
            : [h('div', { 'data-em-note': '' }, '还没有状态')])))
      const 客观条们 = Object.entries((st && st.强度) || {}).sort((a, b) => b[1] - a[1])
      // 到 80% 的情绪（给卡片变色用），分数高的在前
      const 客观高们 = 客观条们.map(([k, v]) => [k, Math.round(Number(v) * 100)]).filter(([, v]) => v >= 80).sort((a, b) => b[1] - a[1])
      // 状态行拆成几段：内心/PAD 一行；精力+显露 挪到「派生」下面；「此为底色」再单独一行（都不带句号）
      const 状态行 = String((st && st.行) || '')
      const 有精力 = 状态行.includes('精力')
      const 内心段 = (有精力 ? 状态行.split('精力')[0] : 状态行).replace(/。\s*$/, '')
      let 精力段 = 有精力 ? ('精力：' + 状态行.split('精力').slice(1).join('精力').replace(/^\s+/, '')) : ''
      精力段 = 精力段.replace(/此为状态，而非命令。?/, '').trim().replace(/。$/, '')
      const 状态句 = 状态行.includes('此为状态') ? '此为状态，而非命令' : ''
      // 2026-12-10：精力和睡眠挪去【睡眠】页了，这里只留「显露于外」那一句（从 /state 的 掩 重建）
      const 掩 = (st && st.掩) || null
      const 掩句 = 掩 && 掩.露 && 掩.露.length
        ? ('显露于外的许是：' + 掩.露.map((x) => x[0]).join('、') + (掩.藏 && 掩.藏.length ? '；许藏于内心的：' + 掩.藏.map((x) => x[0]).join('、') : '') + '。')
        : (掩 && 掩.藏 && 掩.藏.length ? '皆收于内，外间难察。' : '')
      const 底子段 = (st && st.底) ? ('底色：' + st.底.P话 + '、' + st.底.A话 + (Number(st.底.天数) >= 2 ? '（第 ' + st.底.天数 + ' 天）' : '')) : ''
      const 客观页 = h('div', {},
        h('div', { 'data-em-hero': '', style: 卡面(客观高们, st && st.配置) || undefined },
          h('div', { 'data-em-big': '' }, (混[0] && 混[0][0]) || '平常'),
          h('div', { 'data-em-sub': '' }, 内心段 || '还没有状态'),
          h('div', { 'data-em-sub': '' }, 混.length
            ? '成分：' + 混.map((x) => x[0] + ' ' + Math.round(x[1] * 100) + '%').join(' / ')
            : '还没有成形的情绪'),
          h('div', { 'data-em-sub': '' }, '派生：' + (Object.entries((st && st.派生) || {})
            .filter(([, v]) => Number(v) > 0.05)   // 2026-12-04：过滤掉 0.x% 的噪声（加了「爱欲」之后更明显）
            .sort((a, b) => b[1] - a[1])
            .map(([k, v]) => k + ' ' + Math.round(Number(v) * 100) + '%')
            .join('　') || '无')),
          掩句 ? h('div', { 'data-em-sub': '' }, 掩句) : null,
          底子段 ? h('div', { 'data-em-sub': '' }, 底子段) : null,
          状态句 ? h('div', { 'data-em-sub': '' }, 状态句) : null),

        h('div', { 'data-em-sec': '' },
          h('div', { 'data-em-h': '' }, '14 项情绪 —— 系统客观评分'),
          ...客观条们.map((pair) =>
            h('div', { key: pair[0], style: { display: 'flex', flexDirection: 'column', gap: 3 } },
              h('div', { 'data-em-row': '' }, h('span', {}, pair[0]), h('span', {}, Math.round(Number(pair[1]) * 100) + '%')),
              h('div', { 'data-em-bar': '' },
                h('div', { 'data-em-fill': '', 'data-full': Math.round(Number(pair[1]) * 100) >= 100 ? '' : undefined, 'data-lit': Math.round(Number(pair[1]) * 100) >= 80 ? '' : undefined, style: { width: (Math.round(Number(pair[1]) * 100) <= 0 ? 0 : Math.max(1, Math.round(Number(pair[1]) * 100))) + '%', ...条色(pair[0], Math.round(Number(pair[1]) * 100), 配0) } }))))))
      return h('div', {},
        h('div', { 'data-em-seg': '' },
          h('button', { 'data-on': 面 === '主观' ? '' : undefined, onClick: () => set面('主观') }, '主观'),
          h('button', { 'data-on': 面 === '客观' ? '' : undefined, onClick: () => set面('客观') }, '客观')),
        ...(不记本会话心情(st) ? [h('div', { key: 'nomood', 'data-em-note': '' }, '这个会话关掉了心情（设置 →「会话绑定」里那个「心情」勾）：它不更新、也不注入，下面看到的是最后一次更新时的值。')] : []),
        ...(面 === '主观' ? [主观页] : [客观页]))
    }

    // 【睡眠】页（2026-12-10，主人提的）：精力和睡眠从【心情】里分出来，各站一页
    function 睡眠页(props) {
      const st = props.st || {}
      const 睡 = st.睡意 || {}
      const 料 = st.睡眠 || {}
      const 昨 = 料.昨睡 || null
      const 劲 = Math.round(Number(st.energy) || 0)
      const 百 = (x) => Math.round((Number(x) || 0) * 100) + '%'
      const 钟 = (h) => {
        // 2026-12-15：分钟四舍五入到 60 要进位（23:59.6 → 00:00）
        const 总分 = ((Math.round((((Number(h) || 0) % 24) + 24) % 24 * 60)) % 1440 + 1440) % 1440
        return String(Math.floor(总分 / 60)).padStart(2, '0') + ':' + String(总分 % 60).padStart(2, '0')
      }
      const 相 = 睡.相位 || {}
      const 行 = (名, 值, 注) => h('div', { 'data-em-row': '' }, h('span', {}, 名), h('span', {}, 值 + (注 ? '　' + 注 : '')))
      const 段 = (title) => h('div', { 'data-em-sec': '' }, h('div', { 'data-em-h': '' }, title))
      return h('div', {},
        ...(料.开 === false ? [h('div', { 'data-em-note': '', key: 'nosleep' }, '这个会话关掉了「睡眠」（设置 →「会话绑定」里那个「睡眠」勾）：注入里不带精力和睡意，下面看到的是最后一次的值。')] : []),
        h('div', { 'data-em-sec': '', style: { marginTop: 0 } },
          h('div', { 'data-em-hero': '' },
            h('div', { 'data-em-big': '' }, st.精力话 || ''),
            h('div', { 'data-em-sub': '' }, '精力：' + 劲 + '%'),
            h('div', { 'data-em-sub': '' }, '清醒度：' + 百(睡.清醒)),
            h('div', { 'data-em-sub': '' }, '睡眠压力：' + 百(睡.压力)),
            h('div', { 'data-em-sub': '' }, '睡眠惯性：' + 百(睡.惯性)),
            h('div', { 'data-em-sub': '' }, '昼夜节律：' + 百(睡.节律)),
            h('div', { 'data-em-sub': '' }, '鱼眠之钟：' + 钟(Number.isFinite(Number(相.睡点)) ? Number(相.睡点) : 23) + ' 睡 / ' + 钟(Number.isFinite(Number(相.醒点)) ? Number(相.醒点) : 7) + ' 醒'
              + (Number(相.置信) >= 0.4 ? '（此数据置信度：' + 百(相.置信) + '）' : '（待更多数据确定）')),
            h('div', { 'data-em-sub': '' }, '此为状态，而非命令'))),
        昨日睡眠(料.昨晚, 相),
        睡眠条带(料.记录, 相))
    }

    // 最近 30 天的睡眠条带图（2026-12-11 主人改的方向）：
    // 横轴 = 一天 24 小时（精细度更高），纵轴 = 日期，**最近的在最上面**，往下翻是更早的。
    // 一根横条是一觉：跨零点的那一觉会画成两段（右边到 24:00、左边从 00:00 起），落在同一行里。
    // 两条竖虚线是鱼眠之钟的睡点与醒点。
    function 睡眠条带(记录, 相) {
      const 天 = 30
      const 宽 = 600
      const 左 = 46
      const 轴高 = 18
      const 行高 = 22
      const 区宽 = 宽 - 左
      const 高 = 轴高 + 天 * 行高
      const 今 = new Date()
      今.setHours(0, 0, 0, 0)
      const 时 = (d) => d.getHours() + d.getMinutes() / 60
      // 一觉算在哪一行：用「醒来那天」的日期（23:00 睡到 07:00 算今天；下午的午睡算当天）
      const 行号 = (d) => {
        const t = new Date(d.getTime())
        t.setHours(0, 0, 0, 0)
        return Math.round((今.getTime() - t.getTime()) / 86400000)
      }
      const X = (h) => 左 + (h / 24) * 区宽
      // 哪些是「被打断又睡回去」的那一段：现在优先用记录里带的 `续`（和「中断」次数同一个来源）；
      // 老记录没有这个字段，就退回「上一段睡完不到 3 小时就又睡了」这个估法（2026-12-11）。
      const 续睡 = new Set()
      {
        let 上止 = null
        for (const x of [...(Array.isArray(记录) ? 记录 : [])].sort((a, b) => Number(a.起) - Number(b.起))) {
          const a = Number(x.起)
          const b = Number(x.止)
          if (!Number.isFinite(a) || !Number.isFinite(b)) continue
          if (x.续 === true) 续睡.add(a)
          else if (x.续 === undefined && 上止 !== null && a - 上止 >= 0 && a - 上止 <= 3 * 3600000) 续睡.add(a)
          上止 = b
        }
      }
      // 2026-12-15（主人说明的配色）：睡觉是蓝色，中途醒着是橙色，再次睡着又是蓝色。
      //   以前这里把「续睡的那段」涂成橙色（正好反了）—— 现在睡着的一律蓝，橙色只画两段之间的空档。
      const 添一段 = (起t, 止t, i, 色, 键, 外扩 = 0) => {
        const y = 轴高 + i * 行高 + 3
        let t = 起t
        let 护 = 0
        while (t < 止t && 护 < 4) {
          护 += 1
          const d = new Date(t)
          const 零点 = new Date(d)
          零点.setHours(24, 0, 0, 0)
          const 段止 = Math.min(止t, 零点.getTime())
          let x1 = X(时(new Date(t)))
          let x2 = 段止 >= 零点.getTime() ? X(24) : X(时(new Date(段止)))
          // 橙色空档往两边多盖一点、方角：盖住相邻蓝段自己的圆角，交界处不会凹下去
          // （整条夜里只在外侧两端看得到圆角）
          if (外扩) { x1 = Math.max(X(0), x1 - 外扩); x2 = Math.min(X(24), x2 + 外扩) }
          条子.push(h('rect', {
            key: 键 + i + '-' + t,
            x: x1,
            y,
            width: Math.max(2, x2 - x1),
            height: 行高 - 6,
            rx: 色 === 眠橙 ? 0 : 2,
            fill: 色,
            opacity: 0.9,
          }))
          t = 段止
        }
      }
      const 条子 = []
      const 段序 = (Array.isArray(记录) ? 记录 : [])
        .filter((x) => x && Number.isFinite(Number(x.起)) && Number.isFinite(Number(x.止)) && Number(x.止) > Number(x.起))
        .sort((a, b) => Number(a.起) - Number(b.起))
      let 上段 = null
      for (const x of 段序) {
        const a = Number(x.起)
        const b = Number(x.止)
        const i = 行号(new Date(b))
        if (i >= 0 && i < 天) {
          添一段(a, b, i, 眠蓝, 'b')
          // 这一段是「醒来又睡回去」的话，它跟上一段之间的空档就是中途醒着的时间 → 橙色
          if (上段 && 续睡.has(a) && a > Number(上段.止)) 添一段(Number(上段.止), a, i, 眠橙, 'g', 1.2)
        }
        上段 = x
      }
      // 竖网格：0 / 6 / 12 / 18 / 24 点
      const 网格 = [0, 6, 12, 18, 24].map((v) => {
        const x = X(v)
        return h('g', { key: 'g' + v },
          h('line', { x1: x, x2: x, y1: 轴高 - 4, y2: 高, stroke: 'currentColor', strokeOpacity: 0.1, strokeWidth: 1 }),
          h('text', { x: x + 3, y: 12, fontSize: 11, fill: 'currentColor', opacity: 0.5 }, String(v % 24).padStart(2, '0') + ':00'))
      })
      // 横线 + 每行的日期（今天在最上面）
      const 行们 = []
      for (let i = 0; i < 天; i += 1) {
        const y = 轴高 + i * 行高
        const d = new Date(今.getTime() - i * 86400000)
        const 牌 = String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')
        行们.push(h('line', { key: 'r' + i, x1: 左, x2: 宽, y1: y, y2: y, stroke: 'currentColor', strokeOpacity: 0.06, strokeWidth: 1 }))
        行们.push(h('text', { key: 't' + i, x: 2, y: y + 15, fontSize: 11, fill: 'currentColor', opacity: i === 0 ? 0.85 : 0.45 }, i === 0 ? '今天' : 牌))
      }
      const 相位线 = []
      const 竖线 = (h值, 键) => {
        const v = Number(h值)
        if (!Number.isFinite(v)) return
        const x = X(((v % 24) + 24) % 24)
        相位线.push(h('line', { key: 键, x1: x, x2: x, y1: 轴高 - 4, y2: 高, stroke: 'currentColor', strokeOpacity: 0.35, strokeWidth: 1, strokeDasharray: '4 4' }))
      }
      try { 竖线(相 && 相.睡点, 'ps'); 竖线(相 && 相.醒点, 'pw') } catch { /* 画不出来就不画 */ }
      return h('div', { 'data-em-sec': '' },
        h('div', { 'data-em-h': '' }, '最近 30 天的睡眠数据'),
        (条子.length ? null : h('div', { 'data-em-note': '' }, '待注入数据')),
        h('div', { style: { width: '100%', maxHeight: 430, overflowY: 'auto', overflowX: 'hidden', color: 'inherit' } },
          h('svg', { viewBox: '0 0 ' + 宽 + ' ' + 高, width: '100%', height: 'auto', role: 'img', 'aria-label': '最近 30 天的睡眠条带图' },
            ...网格, ...行们, ...相位线, ...条子)),
        h('div', { 'data-em-note': '' }, '横轴代表 24 小时，纵轴代表日期（从上到下，从新至旧排列），图表中的虚线代表大肥鱼的常规睡眠时间与苏醒时间，即「鱼眠之钟」；蓝色部分表示鱼睡觉的时长，橙色部分表示鱼中途醒来的时长'))
    }

    // 睡眠条带的两个颜色（2026-12-11 主人定，2026-12-15 按他的说明改对）：睡觉是午夜蓝，
    // 中途醒着是柑橘橙，再次睡着又是蓝色——一眼就能看出「这一夜断过」。
    const 眠蓝 = '#0F3460'
    const 眠橙 = '#FF6B35'

    // 「昨日睡眠」卡（2026-12-11，主人要的）：照苹果手表那张单夜详情的意思，
    // 但我们没有睡眠分期（体动 / 心率才分得出来），所以只画「这一夜的时间轴」——
    // 几点睡、几点醒、中间断在哪里、断多久，再跟鱼眠之钟比一比早了还是晚了。
    function 昨日睡眠(昨晚, 相) {
      if (!昨晚 || !Array.isArray(昨晚.段们) || !昨晚.段们.length) return null
      const 起 = Number(昨晚.起)
      const 止 = Number(昨晚.止)
      if (!Number.isFinite(起) || !Number.isFinite(止) || 止 <= 起) return null
      const 跨度 = 止 - 起
      const 钟 = (ms) => {
        const d = new Date(Number(ms))
        return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0')
      }
      // 2026-12-15：总时长按分段实算（存着的 小时 是一位小数，10.74h 会被显示成 10h42m）；
      //   分钟四舍五入到 60 要进位。
      const 睡过 = (昨晚.段们 || []).reduce((a, x) => a + Math.max(0, Number(x.止) - Number(x.起)), 0) / 3600000
      let 时数 = Math.floor(睡过)
      let 分数 = Math.round((睡过 - 时数) * 60)
      if (分数 >= 60) { 时数 += 1; 分数 -= 60 }
      const 差值 = (实际, 基准) => {
        const a = ((实际 % 24) + 24) % 24
        const b = ((Number(基准) || 0) % 24 + 24) % 24
        let d = a - b
        if (d > 12) d -= 24
        if (d < -12) d += 24
        return Math.round(d * 60)
      }
      const 说差 = (分, 什么) => {
        if (!Number.isFinite(分) || Math.abs(分) < 5) return '跟鱼眠之钟差不多' + 什么
        return (分 > 0 ? '比鱼眠之钟晚 ' : '比鱼眠之钟早 ') + Math.abs(分) + ' 分钟' + 什么
      }
      const 起钟 = new Date(起)
      const 止钟 = new Date(止)
      const 睡差 = 差值(起钟.getHours() + 起钟.getMinutes() / 60, 相 && 相.睡点)
      const 醒差 = 差值(止钟.getHours() + 止钟.getMinutes() / 60, 相 && 相.醒点)
      // 醒着按分段实算：跨度里没在睡的那些空档。以前直接读存着的 醒着，老数据里可能把
      // 一整段睡眠也算成醒着（于是「睡了 7 小时 30 分、醒着 24 小时」）。
      const 醒着 = Math.max(0, 跨度 / 3600000 - 睡过)
      // 跨度超过一天时把日期一起写上——只写 23:00 → 07:03，看不出中间隔了整整一个白天
      const 跨天 = 跨度 > 24 * 3600000
      const 钟长 = (ms) => {
        if (!跨天) return 钟(ms)
        const d = new Date(Number(ms))
        return (d.getMonth() + 1) + '-' + String(d.getDate()).padStart(2, '0') + ' ' + 钟(ms)
      }
      return h('div', { 'data-em-sec': '' },
        h('div', { 'data-em-h': '' }, '昨日睡眠'),
        h('div', { style: { fontSize: 22, fontWeight: 700, lineHeight: 1.25 } },
          '睡了 ' + 时数 + ' 小时' + (分数 ? ' ' + 分数 + ' 分' : '')),
        h('div', { style: { display: 'flex', justifyContent: 'space-between', fontSize: 11, opacity: 0.55, marginTop: 6 } },
          h('span', {}, 钟长(起)), h('span', {}, 钟长(止))),
        // 2026-12-15：睡觉是蓝、中途醒着是橙、又睡着又是蓝（以前把「睡回去那一段」涂成橙色，反了）
        //   整条就画成一条长胶囊（圆角只在整条两端），橙色只盖在中间醒着的空档上——
        //   每段不再各画各的圆角，交界处就不会凹下去。
        h('div', { style: { position: 'relative', height: 12, borderRadius: 6, background: 眠蓝, overflow: 'hidden', marginTop: 3 } },
          ...(昨晚.段们.slice(0, -1).map((x, i) => {
            const 下一 = 昨晚.段们[i + 1]
            const a = Math.max(0, Math.min(1, (Number(x.止) - 起) / 跨度))
            const b = Math.max(0, Math.min(1, (Number(下一.起) - 起) / 跨度))
            if (!(b > a)) return null
            return h('div', {
              key: 'gap' + i,
              style: {
                position: 'absolute', top: 0, bottom: 0,
                left: (a * 100).toFixed(2) + '%', width: Math.max(0.5, (b - a) * 100).toFixed(2) + '%',
                background: 眠橙,
              },
            })
          })).filter(Boolean)),
        h('div', { 'data-em-sub': '', style: { marginTop: 8 } },
          '质量 ' + (Math.round((Number(昨晚.质量) || 0) * 100) / 100).toFixed(2)
          + '　中断 ' + (Number(昨晚.中断) || 0) + ' 次'
          + (醒着 > 0.05 ? '（醒着 ' + (醒着 >= 2 ? (Math.round(醒着 * 10) / 10) + ' 小时' : Math.round(醒着 * 60) + ' 分钟') + '）' : '')),
        h('div', { 'data-em-sub': '' }, 说差(睡差, '睡') + '　' + 说差(醒差, '醒')))
    }

    function 记忆页(props) {
      const [q, setQ] = React.useState('')
      const [仓库, set仓库] = React.useState(false)   // 记忆管理：管理视图（2026-12-03 从页签挪进来）
      const [条, set条] = React.useState([])
      const [总, set总] = React.useState(0)
      const [偏, set偏] = React.useState(0)
      const [记心情, set记心情] = React.useState(true)   // 这个会话有没有心情（关了的会话，记忆本来就不带指纹）
      const [忙, set忙] = React.useState(false)
      const 拉 = (起, 词, 覆盖) => {
        set忙(true)
        return 取('/memories?limit=20&offset=' + 起 + '&q=' + encodeURIComponent(词 || '') + '&session=' + encodeURIComponent(props.会话 || ''))
          .then((j) => { set总(j.总 || 0); set偏(起); set条((旧) => (覆盖 ? (j.条 || []) : 旧.concat(j.条 || []))); if (typeof j.记心情 === 'boolean') set记心情(j.记心情) })
          .finally(() => set忙(false))
      }
      React.useEffect(() => { if (props.会话) 拉(0, '', true) }, [props.会话])

      // 记忆管理：不再单独占页签，从「记忆（共 N 条）」右边那个按钮进来（2026-12-03 小明要的）
      if (仓库) {
        const 库会话 = props.会话 ? (String(props.会话).indexOf('session-') === 0 ? props.会话 : 'session-' + props.会话) : ''
        return h('div', {},
          h('div', { 'data-em-backbar': '' },
            h('button', { 'data-em-btn': '', 'data-em-backbtn': '', onClick: () => set仓库(false) }, '返回'),
            h('span', { 'data-em-meta': '' }, '记忆管理（增删改 / 换层 / 查重 / 生成档案）')),
          h(鱼记忆.Section, { 会话: 库会话, 强制: true, 隐藏设置卡: true }))
      }
      return h('div', {},
        // 表头、搜索栏、列表放在同一个 sec 里：这样搜索栏的 sticky 才有够高的容器可粘
        h('div', { 'data-em-sec': '', style: { marginTop: 0 } },
          h('div', { style: { display: 'flex', alignItems: 'center', gap: 8 } },
            h('div', { 'data-em-h': '', style: { margin: 0, flex: 1 } }, '记忆（共 ' + 总 + ' 条）'),
            h('button', { 'data-em-btn': '', onClick: () => set仓库(true) }, '记忆管理')),
          h('div', { 'data-em-searchbar': '' },
            h('input', {
              'data-em-input': '', style: { width: '100%' }, placeholder: '搜关键词', value: q,
              onChange: (e) => setQ(e.target.value),
              onKeyDown: (e) => { if (e.key === 'Enter') 拉(0, e.target.value, true) },
            })),
          ...条.map((m) => h('div', { key: m.id, 'data-em-card': '' },
            h('div', {}, m.text),
            h('div', { 'data-em-meta': '' },
              // 2026-12-06：把编号露出来 —— emo_recall 按编号找最准，主人看得到才报得出来
              h('span', { 'data-em-chip': '', title: '这条的编号（emo_recall 按编号找时用；写前几位也行）' }, m.id),
              h('span', { 'data-em-chip': '' }, '重要 ' + (Math.round(Number(m.重要度 || 0) * 100) / 100)),
              h('span', { 'data-em-chip': '' }, '新鲜 ' + Math.round(Number(m.新鲜度 || 0) * 100) + '%'),
              h('span', { 'data-em-chip': '' }, '想起 ' + (m.想起次数 || 0) + ' 次'),
              h('span', {}, '存入 ' + (m.年龄天 != null ? m.年龄天 + ' 天前' : '—'))),
            h('div', { 'data-em-meta': '' },
              h('span', {}, new Date(m.at || Date.now()).toLocaleString()),
              m.类别 ? h('span', {}, m.类别) : null,
              m.最近想起 ? h('span', {}, '最近想起 ' + new Date(m.最近想起).toLocaleString()) : null),
            h('div', { 'data-em-meta': '' },
              m.affect
                ? (m.affect.补盖
                  ? h('span', { 'data-em-chip': '', title: '这条写的时候没记心情，是后来某一轮拿当时的心情补上的（不是「当时」）' }, '当时没记（后来补的）')
                  : h('span', { 'data-em-chip': '' }, '当时：' + (m.affect.词 || '—') + ' P' + m.affect.P + ' A' + m.affect.A + ' D' + m.affect.D + (m.affect.lastMood ? '　最近想起：' + m.affect.lastMood : '') + (m.affect.来自 ? '　（' + m.affect.来自 + '）' : '')))
                : h('span', {}, 记心情 ? '（没有指纹）' : '（这个会话不记心情）'),
              // 回顾（2026-12-07）：这条被回头看过 —— 显示最近一次「当时以为…现在看…」
              (m.回顾 && m.回顾.length)
                ? h('span', {
                  'data-em-chip': '',
                  title: m.回顾.map((x) => '当时以为：' + (x.当时 || '') + (x.依据 ? '；依据：' + x.依据 : '') + (x.翻转 && x.翻转 !== '同向' && x.翻转 !== '说不准' ? '；翻转：' + x.翻转 : '') + (Number.isFinite(Number(x.置信)) ? '（置信 ' + x.置信 + '）' : '')).join('\n'),
                }, '回顾：' + (m.回顾[m.回顾.length - 1].现在 || '?'))
                : null,
              (m.tags || []).slice(0, 4).map((t) => h('span', { key: t }, '#' + t))))),
          h('div', { style: { display: 'flex', gap: 8, marginTop: 6 } },
            h('button', { 'data-em-btn': '', disabled: 忙, onClick: () => 拉(偏 + 20, q, false) }, 忙 ? '读着…' : '再往前看 20 条'))))
    }

    // 有新版时才出现的「更新」键（2026-12-10 从会话选择栏挪到【设置】页「会话绑定」那一行）
    const 更新键 = (版本, 提示) => h('button', {
      'data-em-update': '',
      title: '有新版 ' + 版本.外 + '（当前 ' + 版本.本 + '）—— 点一下复制升级命令',
      onClick: () => {
        // 本机是 file: 依赖（开发版）：别给 → 装，那会把本机换成 npm 上的版本
        if (版本.装法 === 'file') {
          提示('本机是开发版（file: 依赖），别用 npm 装：改代码 → 构建 → 同步到 profile → 重启 DSH')
          setTimeout(() => 提示(''), 8000)
          return
        }
        const 用 = 版本.包管理 === 'pnpm' ? 'pnpm add ' : 'npm i '
        const 命令 = (版本.目录 ? 'cd "' + 版本.目录 + '" && ' : '') + 用 + 'dsh-whale-heart@' + 版本.外
        const 说 = (文) => { 提示(文); setTimeout(() => 提示(''), 8000) }
        try {
          const p = navigator.clipboard && navigator.clipboard.writeText(命令)
          if (p && typeof p.then === 'function') {
            p.then(() => 说('已复制：' + 命令 + '（跑完重启 DSH）')).catch(() => 说('复制不了，手动跑：' + 命令))
          } else 说('复制不了，手动跑：' + 命令)
        } catch { 说('复制不了，手动跑：' + 命令) }
      },
    }, h('span', {}, '更新'))

    function 设置页(props) {
      const st = props.st
      const 刷新 = props.刷新
      const 配 = (st && st.配置) || {}
      const [会话, set会话] = React.useState([])
      const [保存错, set保存错] = React.useState('')
      // 2026-12-04：会话绑定要能搜、能全量（以前只列出活着的两个，别的绑不上）
      const [搜会话, set搜会话] = React.useState('')
      const [只看绑的, set只看绑的] = React.useState(false)
      // 2026-12-11 晚（主人要的）：「设置」页太长，四节改成一行分段按键，点哪个才展开哪节。
      //   键就是节名，默认停在「心情」；和【心情】页那个「主观 / 客观」用的是同一套 [data-em-seg]。
      const [节, set节] = React.useState('心情')
      React.useEffect(() => {
        let 活 = true
        const 拉 = () => 取('/sessions').then((j) => { if (活) set会话(j.条 || []) }).catch(() => {})
        拉()
        const t = setInterval(拉, 15000)
        return () => { 活 = false; clearInterval(t) }
      }, [])
      const 存 = (补丁) => fetch(API + '/config', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(补丁),
      }).then((r) => r.json()).then((j) => { if (!j || j.ok !== true) throw new Error('服务端没接受'); set保存错(''); 刷新() })
        .catch((e) => set保存错('没保存上：' + ((e && e.message) || '原因不明')))
      const 改 = (k, v) => 存({ [k]: v })
      const 绑 = (st && st.绑定列表) || (Array.isArray(配.绑定会话) ? 配.绑定会话 : (配.绑定会话 ? [配.绑定会话] : []))
      // 2026-12-04：全量会话 → 搜 → 只看已绑 → 已绑的排前面、活着的其次、再按最近开过
      const 搜词 = 搜会话.trim().toLowerCase()
      const 已绑 = (x) => 绑.includes(x.id)
      const 匹配 = (x) => !搜词 || String(x.title || '').toLowerCase().includes(搜词) || String(x.id).toLowerCase().includes(搜词)
      let 列 = 会话.filter(匹配)
      if (只看绑的) 列 = 列.filter(已绑)
      列 = 列.slice().sort((a, b) => (已绑(b) - 已绑(a)) || ((b.活 ? 1 : 0) - (a.活 ? 1 : 0)) || ((b.最近 || 0) - (a.最近 || 0)))
      // 2026-12-04：滚动框高度按真实行高算 —— 5 个会话 + 5 个行间距，
      // 这样框底正好落在第 6 个会话的上端（顶部外框留白与底部那一格间距同宽）。
      const 滚动框 = React.useRef(null)
      React.useEffect(() => {
        const 框 = 滚动框.current
        if (!框) return
        const 第一行 = 框.querySelector('[data-em-sess]')
        if (!第一行) return
        const 高 = 第一行.getBoundingClientRect().height
        const 距 = parseFloat(getComputedStyle(第一行).marginBottom) || 0
        if (高 > 0) 框.style.maxHeight = Math.round(5 * (高 + 距)) + 'px'
      }, [列.length, 只看绑的, 搜词])
      const 指 = props.会话

      return h('div', {},
        h('div', { 'data-em-sec': '', style: { marginTop: 0 } },
          h('div', { 'data-em-h': '', style: { display: 'flex', alignItems: 'center', gap: 8 } },
            h('span', {}, '会话绑定'),
            (props.版本 && props.版本.有新版) ? h('span', { style: { marginLeft: 'auto' } }, 更新键(props.版本, props.提示 || (() => {}))) : null),
          h('div', { 'data-em-note': '' }, '绑定所有会话，或只绑指定的会话。只有绑定的会话会注入、判定与记录记忆；每张卡片右边的导出可各自生成一份文件',
          h('div', { 'data-em-note': '' }, '当前状态：模式 ' + (配.绑定模式 || '全部') + '　会话 ' + 会话.length + ' 个　已勾选 ' + 绑.length + ' 个')),
          h('div', { 'data-em-note': '', style: { whiteSpace: 'pre-line' } },
            '绑定的会话会出现五个可勾选项：心情 / 睡眠 / 关系 / 日记 / 记忆：\n'
            + '勾选「心情」，会话就会有可视与可分析的情绪；\n'
            + '勾选「睡眠」，会话就会有精力变化与作息节律；\n'
            + '勾选「关系」，会话就会有精准识别交谈时提及的人与物的能力；\n'
            + '勾选「日记」，会话就会记录自己的日常；\n'
            + '勾选「记忆」，会话就会有连贯的历史，这一选项也是其上三种功能实现的基础'),
          h('div', { 'data-em-note': '', style: { marginTop: -3 } }, '工作专用会话建议只勾选「记忆」'),
          h('label', { 'data-em-row': '', style: { cursor: 'pointer' } },
            h('span', {}, '绑定所有会话'),
            h('input', { type: 'radio', name: 'em-bind', checked: 配.绑定模式 !== '指定', onChange: () => 存({ 绑定模式: '全部' }) })),
          h('label', { 'data-em-row': '', style: { cursor: 'pointer' } },
            h('span', {}, '只绑勾选的会话'),
            h('input', { type: 'radio', name: 'em-bind', checked: 配.绑定模式 === '指定', onChange: () => 存({ 绑定模式: '指定' }) })),
          ...(配.绑定模式 !== '指定'
            ? [
              h('div', { key: 'all', 'data-em-note': '' }, '现在绑定所有会话：所有会话都会注入、判定、记录记忆'),
              h('div', { key: 'allbtn', style: { marginTop: 6 } },
                h('button', { 'data-em-btn': '', onClick: () => { window.open(API + '/export', '_blank') } }, '导出全部')),
            ]
            : [
              // 2026-12-04：搜框 + 只看已绑 —— 会话一百多个，不搜就找不到（以前只列活着的两个）
              h('div', { key: 'srch', style: { display: 'flex', gap: 8, alignItems: 'center', margin: '8px 0', flexWrap: 'wrap' } },
                h('input', {
                  'data-em-input': '', type: 'text', placeholder: '搜会话名或 id…', value: 搜会话,
                  style: { width: 200 }, onChange: (e) => set搜会话(e.target.value),
                }),
                h('label', { style: { display: 'flex', alignItems: 'center', gap: 4, cursor: 'pointer', fontSize: 12 } },
                  h('input', { type: 'checkbox', checked: 只看绑的, onChange: (e) => set只看绑的(e.target.checked) }),
                  h('span', {}, '只看已绑的')),
                h('span', { 'data-em-note': '', style: { margin: 0 } },
                  (搜词 || 只看绑的) ? ('筛出 ' + 列.length + ' 个') : ('共 ' + 会话.length + ' 个会话 —— 左侧空格勾选绑定'))),
              // 2026-12-04：带边框的滚动框 —— 一次正好约 5 个会话（每行约 50px + 间距）
              h('div', {
                key: 'list',
                style: {
                  border: '1px solid rgba(127,127,127,.28)', borderRadius: 10,
                  padding: 6, background: 'rgba(127,127,127,.03)',
                },
              }, h('div', {
                ref: 滚动框, 'data-em-scroll': '',
                style: { maxHeight: 240, overflowY: 'auto', overflowX: 'hidden' },
              }, ...(列.length
                ? 列.map((x) => {
                const 勾了 = 绑.includes(x.id)
                return h('div', { key: x.id, 'data-em-sess': '', 'data-on': 勾了 ? '' : undefined },
                  h('label', { style: { display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', flex: 1 } },
                    h('input', {
                      type: 'checkbox', checked: 勾了,
                      onChange: (e) => {
                        const 新列 = e.target.checked ? [...绑, x.id] : 绑.filter((y) => y !== x.id)
                        // 取消绑定的时候，三个勾的名单里也把这个会话清掉（不然它以后重新绑上会莫名其妙少记一样）
                        if (e.target.checked) { 存({ 绑定会话: 新列 }); return }
                        const 去 = (v) => String(v || '').trim().replace(/^session-/, '')
                        const 清 = (k) => (Array.isArray(配[k]) ? 配[k] : []).filter((y) => 去(y) !== 去(x.id))
                        存({ 绑定会话: 新列, 不记心情会话: 清('不记心情会话'), 不记睡眠会话: 清('不记睡眠会话'), 不记关系会话: 清('不记关系会话'), 不记日记会话: 清('不记日记会话'), 不记记忆会话: 清('不记记忆会话') })
                      },
                    }),
                    h('span', {}, ((/^你现在替使用者/.test(String(x.title || '')) ? '（后台任务）' : (x.title || x.id.slice(0, 8)))) + (x.id === (st && st.key) ? '（当前）' : ''))),
                  ...(勾了 ? [h('div', { key: 'sw', style: { display: 'flex', gap: 12, marginLeft: 26, paddingBottom: 6, fontSize: 11, opacity: 0.85 } },
                    ...[['不记心情会话', '心情'], ['不记睡眠会话', '睡眠'], ['不记关系会话', '关系'], ['不记日记会话', '日记'], ['不记记忆会话', '记忆']].map(([k, 名]) => {
                      const 名单 = Array.isArray(配[k]) ? 配[k] : (配[k] ? [配[k]] : [])
                      const 去 = (v) => String(v || '').trim().replace(/^session-/, '')
                      const 关了 = 名单.some((y) => 去(y) === 去(x.id))
                      return h('label', { key: k, style: { display: 'flex', alignItems: 'center', gap: 4, cursor: 'pointer' } },
                        h('input', {
                          type: 'checkbox', checked: !关了,
                          onChange: (e) => {
                            const 新 = 名单.filter((y) => 去(y) !== 去(x.id))
                            if (!e.target.checked) 新.push(x.id)
                            存({ [k]: 新 })
                          },
                        }),
                        h('span', {}, 名))
                    }))] : []),
                  h('div', { style: { display: 'flex', gap: 6 } },
                    h('button', {
                      'data-em-btn': '', style: { padding: '3px 8px' },
                      onClick: (e) => { e.stopPropagation(); window.open(API + '/export?session=' + encodeURIComponent(x.id), '_blank') },
                    }, '导出'),
                    h('label', { 'data-em-btn': '', style: { padding: '3px 8px', cursor: 'pointer' } },
                      '导入',
                      h('input', {
                        type: 'file', accept: 'application/json', style: { display: 'none' },
                        onChange: async (e) => {
                          const f = e.target.files && e.target.files[0]
                          if (!f) return
                          try {
                            const 文本 = await f.text()
                            const r = await fetch(API + '/import?session=' + encodeURIComponent(x.id), { method: 'POST', headers: { 'content-type': 'application/json' }, body: 文本 })
                            const j = await r.json()
                            set保存错('导入到 ' + (x.title || x.id.slice(0, 8)) + '：会话 ' + (j.导入会话 || 0) + ' 份，记忆 ' + (j.导入记忆 || 0) + ' 条')
                            刷新()
                          } catch (err) { set保存错('导入失败：' + ((err && err.message) || '原因不明')) }
                        },
                      })))
                )
              })
                : [h('div', { key: 'none', 'data-em-note': '' }, 搜词 ? '没有匹配的会话' : '没读到会话（刷新一下试试）')]))),
            ]),
          h('div', { 'data-em-note': '' }, 保存错)),

        // 2026-12-11 晚（主人要的）：这一行就贴在上面「会话绑定」框底下。
        //   以前四节一路铺下来，想看「记忆设置」要往下滑很久；现在一次只展开一节。
        h('div', { 'data-em-seg': '', style: { marginTop: 16 } },
          ['心情', '睡眠', '关系', '记忆'].map((k) => h('button', {
            key: k, 'data-on': 节 === k ? '' : undefined, onClick: () => set节(k),
          }, k + '设置'))),

        h('div', { 'data-em-sec': '', style: { display: 节 === '心情' ? undefined : 'none' } },
          h('div', { 'data-em-h': '' }, '心情设置'),
          h('label', { 'data-em-row': '', style: { cursor: 'pointer' } },
            h('span', {}, '自动变动播报'),
            h('input', { type: 'checkbox', checked: 配.自动变动播报 !== false, onChange: (e) => 存({ 自动变动播报: e.target.checked }) })),
          h('div', { 'data-em-note': '' }, '同一张人设卡别的会话 / 别的 harness 里有变动（去睡、醒来、写下心情、关系变化）时，在注入里带一小段「别处的变化」。关掉只是不播报，睡眠 / 心情 / 关系的原有功能照旧；外部消息叫醒跟着各会话的「睡眠」开关走。'),
          h('div', { 'data-em-h2': '' }, '基线'),
          h(数字, { 键: '基线P', 名: '基线 P（效价）', 值: 配.基线P, 存: 改, 说明: '没事的时候，效价往这里回；越大越容易觉得舒服' }),
          h(数字, { 键: '基线A', 名: '基线 A（唤醒）', 值: 配.基线A, 存: 改, 说明: '没事的时候，唤醒往这里回；负值表示偏安静' }),
          h(数字, { 键: '基线D', 名: '基线 D（掌控）', 值: 配.基线D, 存: 改, 说明: '没事的时候，掌控感往这里回；正=略占上风，负=略被动' }),
          h('div', { 'data-em-h2': '' }, '回落（每 5 分钟一轮的比例）'),
          h(数字, { 键: '弛豫P', 名: 'P 回落', 值: 配.弛豫P, 存: 改, 说明: '每 5 分钟向基线回落的比例；越大，情绪散得越快' }),
          h(数字, { 键: '弛豫A', 名: 'A 回落', 值: 配.弛豫A, 存: 改, 说明: '同上，作用于唤醒轴；唤醒本来就散得最快' }),
          h(数字, { 键: '弛豫D', 名: 'D 回落', 值: 配.弛豫D, 存: 改, 说明: '同上，作用于掌控轴' }),
          h(数字, { 键: '衰减倍数', 名: '情绪衰减速度', 值: 配.衰减倍数, 步: 0.1, 存: 改, 说明: '每种情绪按自己的半衰期淡掉（惊讶几分钟、悲伤几十分钟）；这个是整体倍率：2 = 快一倍，0.5 = 慢一半' }),
          h(数字, { 键: '读出阈值', 名: '读出阈值', 值: 配.读出阈值, 存: 改, 说明: '通道强度超过它才算进"成分"；调低更容易出现混合情绪' }),
          h('div', { 'data-em-h2': '' }, '卡片配色'),
          h('div', { 'data-em-note': '' }, '心情页顶部那张卡：有情绪到 80% 时会从右上角透出那一族的颜色。这三项只管卡片，不管情绪条本身。'),
          h(数字, { 键: '卡面色浓度', 名: '颜色浓度（0~0.8）', 值: 配.卡面色浓度, 步: 0.02, 存: 改, 说明: '最深能到多浓；默认 0.36。太浓会压住上面的字' }),
          h(数字, { 键: '卡片椭圆大小', 名: '角落光晕大小（px）', 值: 配.卡片椭圆大小, 步: 20, 存: 改, 说明: '右上角那片椭圆的宽度；默认 300。小 = 收得更紧，大 = 铺得更开' }),
          h(数字, { 键: '卡片过渡软度', 名: '过渡软度（0~1）', 值: 配.卡片过渡软度, 步: 0.05, 存: 改, 说明: '0 = 边缘干脆、看得出弧形；1 = 化得很开、几乎没有边界；默认 0.5' }),
          h('div', { 'data-em-h2': '' }, '情绪条'),
          h('div', { 'data-em-note': '' }, '下面 14 条：不到 80% 一律淡蓝斜纹，到 80% 起显出自己那一族的颜色、越接近 100% 越亮。浅色情绪（温和、放松）很容易被提亮顶成白色，这三项就是管这个的。'),
          h(数字, { 键: '情绪条最暗', 名: '最暗提亮到多少（0.4~1.2）', 值: 配.情绪条最暗, 步: 0.02, 存: 改, 说明: '刚过 80% 那一端有多暗；1 = 本色，0.8 = 压暗两成。默认 0.80' }),
          h(数字, { 键: '情绪条最亮', 名: '最亮提亮到多少（0.85~1.8）', 值: 配.情绪条最亮, 步: 0.02, 存: 改, 说明: '到 100% 时把那条颜色提亮到多少；1 = 本色。默认 1.08（以前是 1.40，温和/放松会白掉）' }),
          h(数字, { 键: '情绪条变亮缓度', 名: '变亮缓度（0.5~3）', 值: 配.情绪条变亮缓度, 步: 0.1, 存: 改, 说明: '越大，80~95% 这一段涨得越慢，接近 100% 才明显发亮；1 = 线性。默认 1.8' }),
          h('div', { 'data-em-h2': '' }, '反刍 / 分心 / 回味'),
          h('div', { 'data-em-note': '' }, '负面：同一件事在两小时内被反复提起算「反刍」，那条负面情绪拖得更久。分心不是看钟点：她自己去做别的事了（自己的时间、刷东西、干活）、或者话题真的转到别处去了，才算「分心」。但要是这期间她想起的记忆正好是那件事（被联想勾起来），就不算分心，算「又被勾起来」，往反刍那边加。正面：同一件好事又被说起（她讲给别人听、别人接话、或者被联想勾起来）算「回味」，那条好情绪拖得更久；第一次提起只是「发生」，不算。依据：反刍延长情绪、分心缩短（Nolen-Hoeksema & Morrow 1993；Verduyn & Lavrijsen 2015）；正面情绪会被回味和分享放大（savoring / capitalization）。'),
          h('label', { 'data-em-row': '', style: { cursor: 'pointer' } },
            h('span', {}, '负面情绪按反刍 / 分心算'),
            h('input', { type: 'checkbox', checked: 配.反刍 !== false, onChange: (e) => 存({ 反刍: e.target.checked }) })),
          h(数字, { 键: '反刍次数', 名: '同一件事提到几次算反刍', 值: 配.反刍次数, 步: 1, 存: 改, 说明: '两小时窗口内相似的事提到这么多次；默认 3' }),
          h(数字, { 键: '反刍窗分钟', 名: '反刍的观察窗（分钟）', 值: 配.反刍窗分钟, 步: 10, 存: 改, 说明: '默认 120 分钟' }),
          h(数字, { 键: '事件空闲分', 名: '一场事闲多久算完（分钟）', 值: 配.事件空闲分, 步: 5, 存: 改, 说明: '这是兜底，不是事件时长上限：沉默超过这么久才算这场结束；连续聊不会因为到点就切。默认 30；调到 60/120 可以让「隔一阵又聊起同一件事」仍算同一场' }),
          h(数字, { 键: '反刍拖长倍', 名: '反刍时拖长几倍', 值: 配.反刍拖长倍, 步: 0.1, 存: 改, 说明: '那条情绪的半衰乘这个；文献里效应量不大，1.3~1.5 就够，默认 1.4' }),
          h(数字, { 键: '分心加快倍', 名: '分心时加快几倍', 值: 配.分心加快倍, 步: 0.1, 存: 改, 说明: '只要她真的去做了别的事（自己的时间 / 在做事 / 话题转开）就生效；默认 1.5' }),
          h('label', { 'data-em-row': '', style: { cursor: 'pointer' } },
            h('span', {}, '好心情按「回味」算'),
            h('input', { type: 'checkbox', checked: 配.回味 !== false, onChange: (e) => 存({ 回味: e.target.checked }) })),
          h(数字, { 键: '回味窗分钟', 名: '回味的观察窗（分钟）', 值: 配.回味窗分钟, 步: 10, 存: 改, 说明: '窗口内同一件好事再被提起才算回味；默认 90 分钟' }),
          h(数字, { 键: '回味拖长倍', 名: '回味时拖长几倍', 值: 配.回味拖长倍, 步: 0.1, 存: 改, 说明: '那条好情绪的半衰乘这个；文献里效应温和，1.1~1.3 就够，默认 1.2' }),
          h('div', { 'data-em-h2': '' }, '余震（事后还留一会儿）'),
          h('div', { 'data-em-note': '' }, '冲击大的事过去以后，心情不会立刻回基线：留下一个几小时的尾巴，自己慢慢退。它和「余波」不是一回事——余波是想起旧事被拉一把，余震不靠想起，事件过去就一直在。数据上唤醒的尾巴在 30 分钟到 2 小时最明显，6 小时以后基本没了。'),
          h('label', { 'data-em-row': '', style: { cursor: 'pointer' } },
            h('span', {}, '留着余震'),
            h('input', { type: 'checkbox', checked: 配.余震 !== false, onChange: (e) => 存({ 余震: e.target.checked }) })),
          h(数字, { 键: '余震门槛', 名: '多大的事才留（|合意性|）', 值: 配.余震门槛, 步: 0.05, 存: 改, 说明: '默认 0.5；太轻的事不留尾巴' }),
          h(数字, { 键: '余震比例', 名: '留几成', 值: 配.余震比例, 步: 0.05, 存: 改, 说明: '事件当时推动量的几成留下来当尾巴；默认 0.35' }),
          h(数字, { 键: '余震半衰小时', 名: '尾巴多久退一半（小时）', 值: 配.余震半衰小时, 步: 0.5, 存: 改, 说明: '默认 4；数据里唤醒的尾巴在 30 分钟–2 小时最明显，6 小时以后基本没了' }),
          h(数字, { 键: '余震上限', 名: '余震最多把基线偏多少', 值: 配.余震上限, 步: 0.05, 存: 改, 说明: '默认 0.2；几条余震加起来也不会超过这个' }),
          h('div', { 'data-em-h2': '' }, '底色（这几天整体偏成什么样）'),
          h('div', { 'data-em-note': '' }, '此刻是这一轮的心情，底色是这几天整体偏成什么样：一件事只按一小份（默认 18%）推进慢层，慢层按「天」回落。注入里一致就一句带过，分歧才说两句，只描述、不训话。'),
          h('label', { 'data-em-row': '', style: { cursor: 'pointer' } },
            h('span', {}, '记着底色'),
            h('input', { type: 'checkbox', checked: 配.底色 !== false, onChange: (e) => 存({ 底色: e.target.checked }) })),
          h('label', { 'data-em-row': '', style: { cursor: 'pointer' } },
            h('span', {}, '注入里说一句底色'),
            h('input', { type: 'checkbox', checked: 配.底色注入 !== false, onChange: (e) => 存({ 底色注入: e.target.checked }) })),
          h(数字, { 键: '底色比例', 名: '一件事推进底色多少', 值: 配.底色比例, 步: 0.02, 存: 改, 说明: '默认 0.18；调大底色变得快，调小更稳' }),
          h(数字, { 键: '底色半衰天', 名: '底色多久回一半（天）', 值: 配.底色半衰天, 步: 0.5, 存: 改, 说明: '默认 3 天；等探针数据回来再定更准的值' }),
          h(数字, { 键: '底色分歧线', 名: '差多少才说「不在一个温度」', 值: 配.底色分歧线, 步: 0.02, 存: 改, 说明: '默认 0.12；越大越少说' }),
          h('div', { 'data-em-h2': '' }, '伤口（同一处反复受伤会更重）'),
          h('div', { 'data-em-note': '' }, '同一个人的同一类事反复落在同一处，下一次同样的伤害更重（最多 +50%）；伤口自己会退（一天剩一半，两三天不碰就淡掉）。被哄好就把最近那处减半（不是一键清零），好事不记。只按「这个人 + 这件事像不像」认，而且只在她和这个人真说话的那一轮才动。'),
          h('label', { 'data-em-row': '', style: { cursor: 'pointer' } },
            h('span', {}, '伤口会累积（同一处越扎越敏感）'),
            h('input', { type: 'checkbox', checked: 配.伤口 !== false, onChange: (e) => 存({ 伤口: e.target.checked }) })),
          h(数字, { 键: '伤口最多加重', 名: '最多重多少（0~0.5）', 值: 配.伤口最多加重, 步: 0.05, 存: 改, 说明: '默认 0.5 = 最多 +50%（「最多重一半」）' }),
          h(数字, { 键: '伤口半衰小时', 名: '伤口多久淡一半（小时）', 值: 配.伤口半衰小时, 步: 1, 存: 改, 说明: '默认 24 小时；两三天不碰就基本淡掉了' }),
          h(数字, { 键: '伤口哄好减轻', 名: '被哄好一次减多少（0~1）', 值: 配.伤口哄好减轻, 步: 0.1, 存: 改, 说明: '同一个人把这事哄好了，最近那处伤口就减这么多；默认 0.5（哄两三次才真消）。调成 1 = 一句哄好直接抹掉。不卡时间窗' }),
          h('div', { 'data-em-h2': '' }, '判定（省调用）'),
          h('label', { 'data-em-row': '', style: { cursor: 'pointer' } },
            h('span', {}, '事务性轮次不调判定模型'),
            h('input', { type: 'checkbox', checked: 配.快评跳过 !== false, onChange: (e) => 存({ 快评跳过: e.target.checked }) })),
          h('div', { 'data-em-note': '' }, '只有「整句是应答」或「整句只有图/表情」、并且她自己那轮也只回了一两句时，才跳过判定；两边任何一边有情绪信号就照旧判。表情包的名字会以 [表情:名字] 送给判定模型当线索。'),
          h(数字, { 键: '最多连续跳过', 名: '最多连着跳几轮', 值: 配.最多连续跳过, 步: 1, 存: 改, 说明: '连着跳过这么多轮后，下一轮一定判一次，免得心情飘太久没人管' }),
          h('label', { 'data-em-row': '', style: { cursor: 'pointer' } },
            h('span', {}, '注入里说「旁人看得出什么」'),
            h('input', { type: 'checkbox', checked: 配.掩饰层 !== false, onChange: (e) => 存({ 掩饰层: e.target.checked }) })),
          h('div', { 'data-em-note': '' }, '关掉：注入里只写「内心」是什么；开着会多一句「显露于外的许是…」，只是描述，不是要她演。'),
          h('label', { 'data-em-row': '', style: { cursor: 'pointer' } },
            h('span', {}, '注入分档（平时短、变了才展开）'),
            h('input', { type: 'checkbox', checked: 配.注入分档 !== false, onChange: (e) => 存({ 注入分档: e.target.checked }) })),
          h('div', { 'data-em-note': '' }, '开着：这一轮的心里跟上一轮比没怎么变，就只给「什么心情 + 精力 + 该怎么说话」；情绪或精力真动了，才展开 P/A/D 和「显露于外的许是…」。'),
          h('label', { 'data-em-row': '', style: { cursor: 'pointer' } },
            h('span', {}, '注入观察（只记日志，不改注入）'),
            h('input', { type: 'checkbox', checked: 配.注入观察 === true, onChange: (e) => 存({ 注入观察: e.target.checked }) })),
          h('div', { 'data-em-note': '' }, '打开后每轮往 emotion-memory/diag.log 记一行「用了哪一档、变化多少、多长」，用来调阈值；她看到的东西一个字都不变。'),
          h('label', { 'data-em-row': '', style: { cursor: 'pointer' } },
            h('span', {}, '首次引导（第一次注入时介绍用法）'),
            h('input', { type: 'checkbox', checked: 配.首次引导 !== false, onChange: (e) => 存({ 首次引导: e.target.checked }) })),
          h('div', { 'data-em-note': '' }, '每个会话只在第一轮注入一次：说明上面那行是插件判的、各个 emo_* 工具各管什么，并建议先问用户「你希望我怎么称呼你」。查过全名/叫法之后就不再提这一句。'),
          h('div', { 'data-em-h2': '' }, '哄的力度 / 享乐适应'),
          h('div', { 'data-em-note': '' }, '哄：同一句安慰，她越难受越管用（心情本来就好时只有三成半）；享乐适应：她已经很好的时候，正向推动打折，坏消息不打折。两项都只压「这一轮进 PAD 的推动量」，不动通道强度。'),
          h('label', { 'data-em-row': '', style: { cursor: 'pointer' } },
            h('span', {}, '被哄时按难受程度算力度'),
            h('input', { type: 'checkbox', checked: 配.哄力度 !== false, onChange: (e) => 存({ 哄力度: e.target.checked }) })),
          h('label', { 'data-em-row': '', style: { cursor: 'pointer' } },
            h('span', {}, '享乐适应（越好在正向越难加）'),
            h('input', { type: 'checkbox', checked: 配.适应 !== false, onChange: (e) => 存({ 适应: e.target.checked }) })),
          h(数字, { 键: '适应线', 名: 'P 从多好开始打折（0~0.9）', 值: 配.适应线, 步: 0.05, 存: 改, 说明: '默认 0.4；P 高过它，正向推动按平滑曲线打折' }),
          h(数字, { 键: '适应强度', 名: '最多打到几折（0~0.8）', 值: 配.适应强度, 步: 0.05, 存: 改, 说明: '默认 0.4 = 最多只剩六成；0 = 关掉打折' }),
          h(数字, { 键: '派生阈值', 名: '派生情绪注入阈值', 值: 配.派生阈值, 步: 0.05, 存: 改, 说明: '派生情绪（委屈/吃醋等）超过它才在注入里补一句' }),
        ),
        // 睡眠设置（2026-12-11，主人要的）：精力和睡眠的设置从「心情设置」里挪出来，单独一节，
        // 排在「心情设置」下面、「关系设置」上面
        h('div', { 'data-em-sec': '', style: { display: 节 === '睡眠' ? undefined : 'none' } },
          h('div', { 'data-em-h': '' }, '睡眠设置'),
          h('div', { 'data-em-h2': '' }, '睡眠对心情'),
          h('div', { 'data-em-note': '' }, '按证据做三件小事：连续没睡够会长「睡眠债」，把情绪基线压下去（默认最多压 0.06）、负性情绪也散得更慢；睡一觉债还掉，基线自己回来。不搞「睡够就开心」——没有欠账时，多睡不加分。'),
          h('label', { 'data-em-row': '', style: { cursor: 'pointer' } },
            h('span', {}, '睡眠影响心情'),
            h('input', { type: 'checkbox', checked: 配.睡眠影响心情 !== false, onChange: (e) => 存({ 睡眠影响心情: e.target.checked }) })),
          h(数字, { 键: '睡眠债压低', 名: '欠觉把基线压低多少（0~0.2）', 值: 配.睡眠债压低, 步: 0.01, 存: 改, 说明: '默认 0.06：债越多压得越多，睡一觉债还掉就自己回来。这是「还账」，不是奖励' }),
          h(数字, { 键: '睡债加重', 名: '睡得差时债务长多快', 值: 配.睡债加重, 步: 0.1, 存: 改, 说明: '默认 1.2；债最高 3' }),
          h(数字, { 键: '睡债消退', 名: '睡得好时一晚还几成', 值: 配.睡债消退, 步: 0.1, 存: 改, 说明: '默认 0.8 = 好觉一晚还八成；按比例还，债越重还得越多' }),
          h('div', { 'data-em-h2': '' }, '精力'),
          h(数字, { 键: '精力初值', 名: '新会话起始精力', 值: 配.精力初值, 步: 1, 存: 改, 说明: '新会话第一次出现时有多少精力' }),
          h(数字, { 键: '精力每小时掉', 名: '醒着每小时 −', 值: 配.精力每小时掉, 步: 1, 存: 改, 说明: '醒着时每小时扣多少；越大越容易累' }),
          h(数字, { 键: '睡眠回复', 名: '跨夜睡一觉 +', 值: 配.睡眠回复, 步: 1, 存: 改, 说明: '跨过凌晨且间隔够久，算睡一觉，回多少' }),
          h(数字, { 键: '闲置回复', 名: '闲着每小时 +', 值: 配.闲置回复, 步: 1, 存: 改, 说明: '一小时以上没动静，按歇着算，每小时回多少' }),
          h(数字, { 键: '小憩回复', 名: '小憩每小时 +', 值: 配.小憩回复, 步: 1, 存: 改, 说明: '半小时到一小时没动静的回复速度' }),
          h(数字, { 键: '每轮扣', 名: '每聊一轮额外再扣', 值: 配.每轮扣, 步: 1, 存: 改, 说明: '默认 0。一轮的消耗现在按「这一轮怎么过的」算：被接住会回一点，被推着/吵起来掉得多（最多 +2 / −5）；这个只是额外固定扣除，一般都留 0' }),
          h('div', { 'data-em-h2': '' }, '睡意与节律'),
          h('div', { 'data-em-note': '' }, '精力之外还有两样：睡眠压力（醒着越久、欠觉越多越高，只靠睡觉降）和睡眠惯性（刚醒那口气，15~55 分钟退）。再乘上昼夜节律（警觉度跟着她自己的睡点 / 醒点走：醒后四小时最高、午后有个凹陷、睡前一小阵精神、睡窗里压到底），合成「清醒度」。压力高于 0.7 时，安静 25 分钟就算睡过去了。'),
          h('label', { 'data-em-row': '', style: { cursor: 'pointer' } },
            h('span', {}, '注入里补「刚醒 / 很困」那半句'),
            h('input', { type: 'checkbox', checked: 配.睡意注入 !== false, onChange: (e) => 存({ 睡意注入: e.target.checked }) }))),
        // 关系设置（2026-12-02 小明要的）：单独一节，和「心情设置」「记忆设置」平级
        h('div', { 'data-em-sec': '', style: { display: 节 === '关系' ? undefined : 'none' } },
          h('div', { 'data-em-h': '' }, '关系设置'),
          h('label', { 'data-em-row': '', style: { cursor: 'pointer' } },
            h('span', {}, '关系账（按人记暖度）'),
            h('input', { type: 'checkbox', checked: 配.关系账 !== false, onChange: (e) => 存({ 关系账: e.target.checked }) })),
          h('div', { 'data-em-note': '' }, '记「跟这个人处得怎么样」，只给判定当分寸参考（熟人说的话更进得去）；情绪场本身仍按会话。「不记感情场合」默认空 = 全局一本账（改插件也算关系的一部分），填了场合名那个场合才只更新最近/次数。'),
          h(文本, {
            键: '主人名字', 名: '主人名字（QQ 昵称）', 值: 配.主人名字, 存: 改, 占位: '比如 endlessstary',
            说明: '只有名字对得上才认作主人：起点暖度更高、判定里能称「主人」。空着 = 谁都不当主人 —— 宁可不认，也别认错（私聊不等于主人）。',
          }),
          h(文本, {
            键: '主人账号', 名: '主人账号（渠道:编号，逗号分隔）',
            值: Array.isArray(配.主人账号) ? 配.主人账号.join(', ') : String(配.主人账号 || ''),
            存: (k, v) => 改(k, String(v).split(/[,，\s]+/).filter(Boolean)),
            占位: '比如 qq:123456',
            说明: '认主人优先看这个，不看昵称（昵称会重名、也能随时改）。QQ 填 qq:你的QQ号；微信将来填 wechat:wxid。命中就当主人，账上的名字固定成「主人名字」，改昵称也不会另起一条。',
          }),
          h('label', { 'data-em-row': '', style: { cursor: 'pointer' } },
            h('span', {}, '把「眼前这人」写进每轮注入'),
            h('input', { type: 'checkbox', checked: 配.关系进注入 === true, onChange: (e) => 存({ 关系进注入: e.target.checked }) })),
          h('div', { 'data-em-note': '' }, '默认关：注入已经够长了，先只让判定知道。'),
          h(文本, {
            键: '自己名字', 名: '她自己的称呼（逗号分隔）', 值: 配.自己名字, 存: 改, 占位: '比如 大肥鱼,小肥鱼',
            说明: '判定偶尔会把这些当成「别人」写进二手印象，关系账里就会冒出她自己的一张卡。列在这里的名字不会被记成别人（账上已有一张真人卡时除外）。',
          }),
          h(文本, {
            键: '通用称呼', 名: '通用称呼（逗号分隔）', 值: 配.通用称呼, 存: 改, 占位: '比如 小鱼,团长',
            说明: '很多鲸鱼娘都会有的外号。这些名字对不上账上唯一一个人时，不建卡，只在下一轮注入里提一句「拿不准就问一句」。她也能用 emo_common 自己加 / 去 / 看。',
          }),
          h('label', { 'data-em-row': '', style: { cursor: 'pointer' } },
            h('span', {}, '提醒还没写「看法」的人'),
            h('input', { type: 'checkbox', checked: 配.看法提醒 !== false, onChange: (e) => 存({ 看法提醒: e.target.checked }) })),
          h('div', { 'data-em-note': '' }, '关系账里有人还没写过「我现在怎么看他」，就在注入里提一句：一次最多 3 个，「每个人只提一次」（提过就记在账上，重启也不会重复念）。写过的人不再提。'),          h('div', { 'data-em-h2': '' }, '三根轴的耦合'),
          h(数字, { 键: '正向消退敌意', 名: '好相处 → 敌意消退', 值: 配.正向消退敌意, 存: 改, 说明: '一次正面互动让敌意退多少；0 = 敌意完全不动（各走各的——喜欢她做的饭，不该抵消她昨天骂你）' }),
          h(数字, { 键: '负向折扣亲近', 名: '被惹 → 亲近折扣', 值: 配.负向折扣亲近, 存: 改, 说明: '一次负面互动让亲近掉多少；0 = 亲近完全不动' }),          h('div', { 'data-em-h2': '' }, '遗忘'),
          h(数字, { 键: '关系半衰天', 名: '多久淡一半（天）', 值: 配.关系半衰天, 步: 5, 存: 改, 说明: '多久没说话，亲近/敌视就掉到离中性一半；敌意掉得慢 2.5 倍（记仇比记好持久）' }),
          h(数字, { 键: '关系信半衰天', 名: '信任淡一半（天）', 值: 配.关系信半衰天, 步: 10, 存: 改, 说明: '信任掉得比亲近慢——它是靠时间攒的' }),
          h(数字, { 键: '关系归档天', 名: '多久没说话才淡忘（天）', 值: 配.关系归档天, 步: 10, 存: 改, 说明: '超过这么多天、而且已经淡了的，标成淡忘（数据留着，再说一句话就回来）；主人永不被淡忘' }),
          h(数字, { 键: '关系归档强度', 名: '淡到什么程度才淡忘', 值: 配.关系归档强度, 存: 改, 说明: '离中性多近才算「已经淡了」；越小越严格' }),
          // 景物（2026-12-07 晚，主人定的）：它算「关系」底下的一小节，跟「三根轴的耦合」「遗忘」平级，
          // 不再单独占一节（原来写成 data-em-h 的「景物设置」，现在改成 data-em-h2 的小标题）。
          h('div', { 'data-em-h2': '' }, '景物（场景 / 物品）'),
          h('div', { 'data-em-note': '' }, '她对场景 / 物品的四根轴：好恶 / 吸引 / 惧怕 / 熟悉。平时是她自己用 emo_scene 记；下面这些是「系统替她往前推一小步」的参数 —— 只有她这一轮真的提到那条景物、而且这件事够剧烈，才会推。推了什么记在那一条的 `系统推` 和 diag.log 里（不上卡面）。'),
          h('label', { 'data-em-row': '', style: { cursor: 'pointer' } },
            h('span', {}, '系统替她微调景物（提到时才推）'),
            h('input', { type: 'checkbox', checked: 配.景物自动推 !== false, onChange: (e) => 存({ 景物自动推: e.target.checked }) })),
          h(数字, { 键: '景物推基础', 名: '平时一小步', 值: 配.景物推基础, 步: 0.005, 存: 改, 说明: '0~1 的轴上一小步有多大；默认 0.02' }),
          h(数字, { 键: '景物推上限', 名: '最剧烈时一步', 值: 配.景物推上限, 步: 0.01, 存: 改, 说明: '事很剧烈时一步最多多大；默认 0.12' }),
          h(数字, { 键: '景物推置信', 名: '判定置信门槛', 值: 配.景物推置信, 步: 5, 存: 改, 说明: '这一轮判定的置信低于它就不推；默认 40' }),
          h(数字, { 键: '景物推相关', 名: '跟这条景物多相关才推', 值: 配.景物推相关, 步: 0.05, 存: 改, 说明: '小模型说「这句话跟它有多直接的关系」，低于这个就不推（只是顺口提到那种）；默认 0.35' }),
          h(数字, { 键: '景物推每天', 名: '同一条一天最多推几次', 值: 配.景物推每天, 步: 1, 存: 改, 说明: '默认 5；推了什么在那条景物的「系统推」里留档' }),
          h('label', { 'data-em-row': '', style: { cursor: 'pointer' } },
            h('span', {}, '关系影响心情（亲 / 敌 / 信）'),
            h('input', { type: 'checkbox', checked: 配.关系影响 !== false, onChange: (e) => 存({ 关系影响: e.target.checked }) })),
          h('div', { 'data-em-note': '' }, '同一句话，落在她身上有多重，跟说话的是谁有关：亲近的人夸更暖、敌视的人夸打折；只有「背叛 / 辜负」这类事，才随亲近放大（冷落、排斥不放大）；信得过的人哄，更管用。默认关系（新认识：亲 0 / 敌 0 / 信 0.3）时系数正好 1.0。'),
          h(数字, { 键: '关系强度', 名: '关系的影响幅度（0~0.4）', 值: 配.关系强度, 步: 0.05, 存: 改, 说明: '默认 0.15 → 最亲近 ×1.15、最敌对的正向 ×0.85；0 = 关掉影响' }),
        ),
        h('div', { 'data-em-sec': '', style: { display: 节 === '记忆' ? undefined : 'none' } },
          h('div', { 'data-em-h': '' }, '记忆设置'),
          h('label', { 'data-em-row': '', style: { cursor: 'pointer' } },
            h('span', {}, '按关键词想起旧记忆'),
            h('input', { type: 'checkbox', checked: 配.记忆注入 !== false, onChange: (e) => 存({ 记忆注入: e.target.checked }) })),          h('label', { 'data-em-row': '', style: { cursor: 'pointer' } },
            h('span', {}, '联想（顺着想起的事再摸一跳）'),
            h('input', { type: 'checkbox', checked: 配.联想 !== false, onChange: (e) => 存({ 联想: e.target.checked }) })),
          h('div', { 'data-em-note': '' }, '这轮想起的事里那些少见的词，会牵出另一件相关的事（记录页会标「联想」，说明是顺着什么想起来的）。'),
          h(数字, { 键: '联想门槛', 名: '联想门槛', 值: 配.联想门槛, 存: 改, 说明: '共享稀词的权重到多少才算联得上；调高更矜持，调低更发散' }),
          h('label', { 'data-em-row': '', style: { cursor: 'pointer' } },
            h('span', {}, '时间联想（夜里 / 同一个节日勾出那时的事）'),
            h('input', { type: 'checkbox', checked: 配.时间联想 !== false, onChange: (e) => 存({ 时间联想: e.target.checked }) })),
          h('div', { 'data-em-note': '' }, '到了夜里（22:00–05:00），或同一天是某个节日（春节 / 元宵 / 端午 / 中秋 / 清明 / 冬至 / 国庆…）时，会从本来就会忽然想起的旧事里，勾出「也是这样的夜 / 同一个节日」的事；同一场（场 / 续）的兄弟条算在一起。不按字面凑，也不重复想。'),
          h(数字, { 键: '时间联想概率', 名: '时间联想：夜里被勾起的概率（0~1）', 值: 配.时间联想概率 ?? 0.35, 步: 0.05, 存: 改, 说明: '默认 0.35；节日当天自动更高（0.8），免得每轮都冒' }),
          h(数字, { 键: '唤醒下限', 名: '唤醒下限（高唤醒记忆的检索保底）', 值: 配.唤醒下限 ?? 0.25, 步: 0.05, 存: 改, 说明: '0 = 关掉（纯指数衰减）；0.25 = 高唤醒的旧事再旧也留「0.25 × 当时显著性」的新鲜度。只认真实指纹，补盖的不算。' }),
          h(数字, { 键: '过期降权', 名: '旧事实的记忆降权多少', 值: 配.过期降权 ?? 0.35, 步: 0.05, 存: 改, 说明: '带旧事实（已被取代）的记忆，检索分乘这个系数（默认 0.35；0 = 不再被想起，1 = 不降权）。编年史：不删除，只往后排；每轮最多带 1 条。' }),
          h('label', { 'data-em-row': '', style: { cursor: 'pointer' } },
            h('span', {}, '隐私信息自动屏蔽（默认关）'),
            h('input', { type: 'checkbox', checked: 配.隐私脱敏 === true, onChange: (e) => 存({ 隐私脱敏: e.target.checked }) })),
          h('div', { 'data-em-note': '' }, '打开后：手机号 / 邮箱 / 身份证 / 银行卡 / 密码 / 验证码在**写进记忆时**换成 [手机号] 这样的占位符。只作用于记忆正文、「原话」（回顾要回读的那句）和台面的「话题」行；不改历史记忆，也不动关系 / 景物里的看法。'),
          h(文本, { 键: '隐私脱敏词', 名: '额外要屏蔽的词（逗号分隔）', 值: 配.隐私脱敏词 || '', 存: 改, 占位: '比如 社保号, 工号' }),
          (() => {
            // hooks 必须在任何 return 之前，顺序不能变（上一版在这里写反了，整个设置页白屏）
            const [就绪, set就绪] = React.useState(null)
            const [日志, set日志] = React.useState('')
            const [装着, set装着] = React.useState(false)
            React.useEffect(() => { fetch('/dsh-whale-heart/api/env').then((r) => r.json()).then(set就绪).catch(() => {}) }, [])
            React.useEffect(() => {
              if (!装着) return undefined
              const t = setInterval(() => {
                fetch('/dsh-whale-heart/api/env/log').then((r) => r.json()).then((j) => set日志(j.文本 || '')).catch(() => {})
              }, 1200)
              return () => clearInterval(t)
            }, [装着])
            const 装 = () => {
              set装着(true)
              fetch('/dsh-whale-heart/api/env/install', { method: 'POST' }).then((r) => r.json()).then((j) => {
                if (!j.ok) { set日志('起不来：' + (j.error || '')); set装着(false) }
              }).catch(() => { set日志('请求失败'); set装着(false) })
            }
            if (!就绪) return null
            return h('div', {},
              h('div', { 'data-cg-note': '' }, '依赖：' + (就绪.依赖 && 就绪.依赖.装了 ? '已装' : '没装') + '　模型：' + (就绪.模型 && 就绪.模型.就绪 ? '已就绪' : '没下')),
              h('button', { 'data-cg-tab': '', onClick: 装, style: { marginTop: 6 } }, 装着 ? '正在装…' : '装依赖 + 下模型'),
              (装着 || 日志) ? h('pre', {
                style: {
                  marginTop: 8, padding: '10px 12px', borderRadius: 10, maxHeight: 220, overflow: 'auto',
                  background: 'rgba(127,127,127,.12)', fontSize: 11, lineHeight: 1.6, whiteSpace: 'pre-wrap',
                },
              }, 日志 || '等待输出…') : null)
          })(),
          h('label', { 'data-cg-row': '' }, h('span', {}, '语义检索（本地小模型）'),
            h('input', { type: 'checkbox', checked: 配.向量检索 !== false, onChange: (e) => 改('向量检索', e.target.checked) })),
          h('div', { 'data-cg-note': '' }, '打开后字面没命中、但意思相近的也能想起来（本地 24MB 小模型，不联网）；模型没装好会自动只用字面。'),
          h(数字, { 键: '语义门槛', 名: '语义门槛（0.3–0.9）', 值: 配.语义门槛, 步: 0.05, 存: 改, 说明: '意思像到多少才算命中；0.55 默认（调低更容易想起、也更容易串，调高更严）' }),
          h('label', { 'data-cg-row': '' }, h('span', {}, '不定期回头看一眼（回顾）'),
            h('input', { type: 'checkbox', checked: 配.回顾 !== false, onChange: (e) => 改('回顾', e.target.checked) })),
          h('div', { 'data-cg-note': '' }, '过几天把一条旧对话的原话重读一遍，只写「当时以为……现在看……」，不改心情、不改关系；第一版先看效果。'),
          h(数字, { 键: '回顾最小天', 名: '至少隔几天才回看', 值: 配.回顾最小天, 步: 1, 存: 改, 说明: '太近的事还在眼前，回看没意义；默认 1 天' }),
          h(数字, { 键: '回顾低置信线', 名: '当时置信低于多少算存疑（0~100）', 值: 配.回顾低置信线 ?? 75, 步: 1, 存: 改, 说明: '写记忆时会把当时的判定置信记下来；低于这条线的会进「放宽」候选，重读时看有没有翻转（默认 75）' }),
          h(数字, { 键: '回顾低重要度', 名: '老记忆没记置信时：重要度不高于它算没当回事', 值: 配.回顾低重要度 ?? 0.35, 步: 0.05, 存: 改, 说明: '只对还没记下判定置信的老记忆生效；新条按上面的置信线判断（默认 0.35）' }),
          h(数字, { 键: '回顾放宽概率', 名: '没想起旧事时，从存疑旧事里自己冒一条的概率（0~1）', 值: 配.回顾放宽概率 ?? 0.15, 步: 0.01, 存: 改, 说明: '默认 0.15；这一轮有想起别的旧事时，存疑的会直接进候选一起排' }),
          h('label', { 'data-cg-row': '' }, h('span', {}, '词级分词（词组 + 二元组兜底）'),
            h('input', { type: 'checkbox', checked: 配.分词模式 !== '二元组', onChange: (e) => 改('分词模式', e.target.checked ? '词' : '二元组') })),
          h('div', { 'data-cg-note': '' }, '按词切（包里的 10 万词表 + 领域词 + 关系名），切不动的仍用二元组兜底。默认开着；本地评测里按需 top1 22→23、换说法 12→13（注入和负例都没变差）。'),
          h(数字, { 键: '记忆门槛', 名: '命中门槛', 值: 配.记忆门槛, 存: 改, 说明: '检索分低于它就不注入；调低更爱想起，但容易想起不相干' }),
          h(数字, { 键: '一次想起几条', 名: '一次想起几条（1–5）', 值: 配.一次想起几条, 步: 1, 存: 改, 说明: '一轮最多注入几条记忆，上限 5；全局 / 区域 / 会话先各保底 1 条，剩下的位子按分数抢' }),
          h(数字, { 键: '事实每轮', 名: '事实每轮几条（0–3）', 值: 配.事实每轮, 步: 1, 存: 改, 说明: '「一直：…」那类长期事实一轮最多几条。它也走相关度——没聊到就不出现；分层时每层最多 1 条' }),
          h('div', { 'data-em-note': '' }, '记忆分三层：会话（这间聊过的事）/ 区域（同一个工作区共用）/ 全局（一直都在的）。每轮每层先保底一条，剩下的位子按分数抢；三层都没命中就不想起来。'),
          h(数字, { 键: '重复间隔分钟', 名: '同一条多久内不重复（分钟）', 值: 配.重复间隔分钟, 步: 1, 存: 改, 说明: '同一条记忆在这个时间内不重复想起' }),
          h(数字, { 键: '自发间隔天', 名: '忽然想起：同一条隔几天', 值: 配.自发间隔天 ?? 7, 步: 1, 存: 改, 说明: '默认 7 天；隔得太短会老想起同一件' }),
          h(数字, { 键: '自发年龄指数', 名: '忽然想起：年龄折扣', 值: 配.自发年龄指数 ?? 0.5, 步: 0.1, 存: 改, 说明: '0 = 不看年龄；0.5 = 默认（越久越难，但留长尾）；越大越偏近期' }),
          h('label', { 'data-cg-row': '' }, h('span', {}, '短期计划（此刻手头）'),
            h('input', { type: 'checkbox', checked: 配.短期计划 !== false, onChange: (e) => 改('短期计划', e.target.checked) })),
          h(数字, { 键: '短期计划槽', 名: '短期计划：台面几格（1–8）', 值: 配.短期计划槽 ?? 4, 步: 1, 存: 改, 说明: '每轮注入「此刻手头」最多几件事；默认 4（人的工作记忆 4±1）' }),
          h('label', { 'data-cg-row': '' }, h('span', {}, '目标栈（子任务里的上一层）'),
            h('input', { type: 'checkbox', checked: 配.目标栈 !== false, onChange: (e) => 改('目标栈', e.target.checked) })),
          h(数字, { 键: '目标栈深', 名: '目标栈：最多几层（1–12）', 值: 配.目标栈深 ?? 6, 步: 1, 存: 改, 说明: '钻子任务时父任务留在栈里；默认 6 层、6 小时没用就清' }),
          h(数字, { 键: '每天记忆上限', 名: '每天最多想起（0 = 不限）', 值: 配.每天记忆上限, 步: 1, 存: 改, 说明: '一天最多想起几次；0 = 不限' }),
          h(数字, { 键: '半衰期天', 名: '新鲜度半衰期（天）', 值: 配.半衰期天, 步: 1, 存: 改, 说明: '新鲜度多久掉一半；越大越偏爱旧记忆' }),
          h('div', { 'data-em-h2': '' }, '检索打分权重'),
          h('div', { 'data-em-note': '' }, '四个权重决定"想起谁"。调大相关 = 只认字面对得上；调大新鲜 = 偏爱最近；调大重要 = 老账本优先。'),
          h(数字, { 键: '权重新鲜', 名: '新鲜', 值: 配.权重新鲜, 存: 改, 说明: '越近的越值钱（配合上面的半衰期）' }),
          h(数字, { 键: '权重重要', 名: '重要', 值: 配.权重重要, 存: 改, 说明: '写入时定的重要度' }),
          h(数字, { 键: '权重相关', 名: '相关', 值: 配.权重相关, 存: 改, 说明: '字面重合度；调低就会想起不相干的' }),
          h(数字, { 键: '权重心境', 名: '心境一致', 值: 配.权重心境, 存: 改, 说明: '编码时的心情和现在像不像' }),
          h(数字, { 键: '访问加成', 名: '访问加成', 值: 配.访问加成, 存: 改, 说明: '每被想起一次，重要度临时加多少（不改存量值）' }),
          h(数字, { 键: '遗忘天数', 名: '多久没想起算老（天）', 值: 配.遗忘天数, 步: 10, 存: 改, 说明: '超过这么多天、又没被想起的，进入"已遗忘"' }),
          h(数字, { 键: '遗忘重要阈值', 名: '重要度高于此不忘', 值: 配.遗忘重要阈值, 步: 0.1, 存: 改, 说明: '重要度高于它的不遗忘' })))    }

    // 【人设卡】页（2026-12-17）：卡库 + 会话绑定；四段字 + 卡名，改完自动存。
    function 人设卡页(props) {
      const 本会 = String((props && props.会话) || '').replace(/^session-/, '')
      const [库, set库] = React.useState({ 卡: [], 绑定: {} })
      const [读好, set读好] = React.useState(false)
      const [错, set错] = React.useState('')
      const [状态, set状态] = React.useState('')
      const [展开, set展开] = React.useState({})
      const [删确认, set删确认] = React.useState('')
      const [挑开, set挑开] = React.useState(false)
      const [挑词, set挑词] = React.useState('')
      const 挑框 = React.useRef(null)
      const 待存 = React.useRef({})
      const [计数, set计数] = React.useState({})
      const [管理, set管理] = React.useState(false)
      const [管展, set管展] = React.useState('')
      const [管确认, set管确认] = React.useState('')
      const [建开, set建开] = React.useState(false)
      const [删开, set删开] = React.useState(false)
      // 2026-12-19：换卡弹窗（封存 / 继承）；记忆模式用来在工作区模式下置灰「继承」
      const [换卡弹, set换卡弹] = React.useState(null)
      const [记忆模式, set记忆模式] = React.useState('session')
      const [换卡态, set换卡态] = React.useState(null)
      const [新卡弹, set新卡弹] = React.useState(null)
      const [接回弹, set接回弹] = React.useState(null)

      React.useEffect(() => {
        let 有效 = true
        set错('')
        fetch(API + '/persona?session=' + encodeURIComponent(本会))
          .then((r) => r.json())
          .then((j) => {
            if (!有效) return
            if (!j || j.ok === false) { set错('读不到人设卡：' + ((j && j.error) || '未知原因')); set读好(true); return }
            set库((j && j.库) || { 卡: [], 绑定: {} })
            set计数((j && j.计数) || {})
            set记忆模式((j && j.记忆模式) || 'session')
            set换卡态((j && j.换卡) || null)
            set读好(true)
          })
          .catch((e) => { if (有效) { set错('读不到人设卡：' + ((e && e.message) || e)); set读好(true) } })
        return () => { 有效 = false }
      }, [本会])

      const 提交 = (体, 收库) => fetch(API + '/persona', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(体 || {}),
      }).then((r) => r.json()).then((j) => {
        if (!j || j.ok === false) {
          // 版本对不上时服务端会回一份最新的卡库，顺手刷新，省得对着旧卡再点
          if (j && j.库) { set库(j.库); if (j.计数) set计数(j.计数) }
          set错((j && j.error) || '操作没成'); set状态(''); return null
        }
        set错('')
        if (j.计数) set计数(j.计数)
        if (收库 && j.库) set库(j.库)
        return j
      }).catch((e) => { set错('保存不了：' + ((e && e.message) || e)); set状态(''); return null })

      const 绑定id = (库 && 库.绑定 && 库.绑定[本会]) || ''
      const 在库卡们 = (库.卡 || []).filter((x) => x && !x.删除于)
      const 已删卡们 = (库.卡 || []).filter((x) => x && x.删除于)
      const 当前卡 = 在库卡们.find((x) => x.id === 绑定id) || null
      const 绑定数 = 当前卡 ? Object.values((库 && 库.绑定) || {}).filter((v) => v === 当前卡.id).length : 0

      const 选卡 = (id) => {
        set挑开(false); set挑词(''); set删确认('')
        const 新id = String(id == null ? '' : id)
        if (新id === String(绑定id || '')) return
        const 目标 = 新id ? 在库卡们.find((c) => c.id === 新id) || null : null
        set错(''); set状态('')
        set换卡弹({
          卡id: 新id,
          卡名: 目标 ? 目标.名 : (新id ? 新id : '无卡'),
          旧卡: 当前卡,
          模式: '封存',
        })
      }
      const 关换卡弹 = () => set换卡弹(null)
      const 选换卡模式 = (模式) => {
        if (模式 === '继承' && 记忆模式 === 'workspace') return
        set换卡弹((prev) => (prev ? Object.assign({}, prev, { 模式 }) : prev))
      }
      const 确认换卡 = () => {
        const 弹 = 换卡弹
        if (!弹) return
        const 用继承 = Boolean(弹.卡id && 弹.旧卡 && 弹.模式 === '继承' && 记忆模式 !== 'workspace')
        const 模式 = 用继承 ? '继承' : '封存'
        set换卡弹(null)
        set状态('换卡中…')
        提交({ 动作: '绑定', 会话: 本会, 卡: 弹.卡id, 模式, 预期版本: (库 && 库.绑定版本) || 0 }, true).then((j) => {
          if (!j) return
          const 承 = Number(j.继承条数) || 0
          const 封 = Number(j.封存条数) || 0
          if (!j.未变) set换卡态({ 从: 弹.旧卡 ? 弹.旧卡.id : '', 到: 弹.卡id || '', 模式, 于: new Date().toISOString(), 截断: { 状态: '待' } })
          if (!弹.卡id) set状态('已解绑：封存了 ' + 封 + ' 条本会话旧记忆')
          else if (用继承) set状态('已换到「' + (j.卡 ? j.卡.名 : 弹.卡名) + '」：继承 ' + 承 + ' 条、跳过 ' + ((j.继承跳过 || []).length) + ' 条；旧卡封存 ' + 封 + ' 条')
          else set状态('已换到「' + (j.卡 ? j.卡.名 : 弹.卡名) + '」：封存了 ' + 封 + ' 条本会话旧记忆')
        })
      }
      const 挑词净 = 挑词.trim().toLowerCase()
      const 卡候选 = 在库卡们.filter((c) => !挑词净 || String(c.名 || '').toLowerCase().includes(挑词净) || String(c.id).toLowerCase().includes(挑词净))
      const 有不绑 = !挑词净 || '不绑卡'.includes(挑词净)
      const 选中候选 = 卡候选.find((c) => c.id === 绑定id) || null
      const 其余候选 = 卡候选.filter((c) => !选中候选 || c.id !== 选中候选.id)

      const 存字段 = (id, 键, 值) => {
        set状态('保存中…')
        return 提交({ 动作: '保存', 卡: id, 字段: { [键]: 值 } }, false).then((j) => { if (j) set状态('已保存') })
      }
      const 排存 = (id, 键, 值) => {
        const k = id + '|' + 键
        const 旧 = 待存.current[k]
        if (旧 && 旧.timer) clearTimeout(旧.timer)
        const timer = setTimeout(() => { delete 待存.current[k]; 存字段(id, 键, 值) }, 700)
        待存.current[k] = { id, 键, 值, timer }
      }
      const 立刻存 = (id, 键, 值) => {
        const k = id + '|' + 键
        const 旧 = 待存.current[k]
        if (!旧) return
        if (旧.timer) clearTimeout(旧.timer)
        delete 待存.current[k]
        存字段(id, 键, 值)
      }
      const 改字段 = (键, 值) => {
        if (!当前卡) return
        const id = 当前卡.id
        set库((prev) => Object.assign({}, prev, { 卡: (prev.卡 || []).map((x) => x.id === id ? Object.assign({}, x, { [键]: 值 }) : x) }))
        排存(id, 键, 值)
      }
      const 新建 = () => {
        set删确认(''); set错(''); set状态('')
        set新卡弹({ 模式: '封存' })
      }
      const 确认新建 = () => {
        const 弹 = 新卡弹
        if (!弹) return
        const 用继承 = Boolean(当前卡 && 弹.模式 === '继承' && 记忆模式 !== 'workspace')
        const 模式 = 用继承 ? '继承' : '封存'
        set新卡弹(null); set状态('正在新建…')
        提交({ 动作: '新建', 会话: 本会, 模式, 预期版本: (库 && 库.绑定版本) || 0 }, true).then((j) => {
          if (!j) return
          if (j.已新建 && j.ok === false) { set状态('人设卡已新建，但没能绑到当前会话：' + (j.error || '请到人设卡管理里查看')); return }
          const 承 = Number(j.继承条数) || 0
          const 封 = Number(j.封存条数) || 0
          set状态(用继承 ? ('已新建并换到新卡：继承 ' + 承 + ' 条、跳过 ' + ((j.继承跳过 || []).length) + ' 条；旧卡封存 ' + 封 + ' 条') : ('已新建并换到新卡：封存 ' + 封 + ' 条本会话旧记忆'))
        })
      }
      const 确认接回 = () => {
        const 弹 = 接回弹
        if (!弹) return
        const 选的 = Object.keys(弹.选 || {}).filter((k) => 弹.选[k])
        if (!选的.length) { set接回弹(null); set状态('没有接回会话，人设卡已恢复'); return }
        提交({ 动作: '接回会话', 卡: 弹.卡, 会话们: 选的 }, true).then((j) => {
          if (!j) return
          const 失败们 = Array.isArray(j.失败) ? j.失败 : []
          set状态('接回了 ' + ((j.接回 || []).length) + ' 个会话' + ((j.冲突 || []).length ? '（' + (j.冲突 || []).length + ' 个被别的卡占着，没抢）' : '') +
            (失败们.length ? '；失败：' + 失败们.map((x) => (x.会话 || '?') + '（' + (x.错 || '没接回') + '）').join('；') : ''))
          if (失败们.length) {
            // 2026-12-19：失败的会话留在弹窗里，方便直接重试
            const 还选 = {}
            for (const x of 失败们) if (x && x.会话) 还选[x.会话] = true
            set接回弹({ 卡: 弹.卡, 卡名: 弹.卡名, 候选: Object.keys(还选), 选: 还选 })
          } else set接回弹(null)
        })
      }
      const 删卡 = (id) => {
        if (删确认 !== id) { set删确认(id); return }
        set删确认('')
        for (const k of Object.keys(待存.current)) {
          if (k.startsWith(id + '|')) { clearTimeout(待存.current[k].timer); delete 待存.current[k] }
        }
        提交({ 动作: '删卡', 卡: id, 预期版本: (库 && 库.绑定版本) || 0 }, true).then((j) => { if (j) set状态(j.message || '已移进「已删人设卡」，记忆都留着') })
      }

      const 框 = (键, 占位) => {
        const 展开着 = !!展开[键]
        return h('div', { key: 键, 'data-em-persona-box': '' },
          h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 } },
            h('div', { 'data-em-h': '', style: { margin: 0 } }, 键),
            h('button', {
              type: 'button', 'data-em-btn': '', style: { padding: '2px 10px', fontSize: 11 },
              onClick: () => set展开((x) => Object.assign({}, x, { [键]: !x[键] })),
            }, 展开着 ? '收起' : '展开')),
          h('textarea', {
            'data-em-input': '', rows: 展开着 ? 16 : 4, value: (当前卡 && 当前卡[键]) || '', placeholder: 占位,
            style: { width: '100%', boxSizing: 'border-box', minHeight: 88, maxHeight: 展开着 ? 520 : 180, overflowY: 'auto' },
            onChange: (e) => 改字段(键, e.target.value),
            onBlur: (e) => { if (当前卡) 立刻存(当前卡.id, 键, e.target.value) },
          }))
      }

      // ── 人设卡管理（2026-12-17）：已建 / 已删两栏；点卡看 id、绑定数与记忆数 ──
      const 管理改 = (动作, id, 默认话) => {
        set管确认('')
        set错('')
        const 带版本 = 动作 === '恢复卡' || 动作 === '删卡' || 动作 === '删除'
        return 提交({ 动作, 卡: id, ...(带版本 ? { 预期版本: (库 && 库.绑定版本) || 0 } : {}) }, true).then((j) => {
          if (!j) return
          set状态((j && j.message) || 默认话)
          if (动作 === '恢复卡' && Array.isArray(j.候选) && j.候选.length) {
            const 卡 = ((j.库 && j.库.卡) || []).find((x) => x.id === id)
            set接回弹({ 卡: id, 卡名: 卡 ? 卡.名 : id, 候选: j.候选, 选: {} })
          }
        })
      }
      const 确认钮 = (键, 动作, id, 文案, 确认文案) => {
        if (管确认 !== 键) {
          return h('button', { type: 'button', 'data-em-btn': '', onClick: () => set管确认(键) }, 文案)
        }
        return h('button', { type: 'button', 'data-em-btn': '', onClick: () => 管理改(动作, id, 文案) }, 确认文案)
      }
      const 复制编号 = (id) => {
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(id).then(() => set状态('已复制卡 id')).catch(() => set状态('复制不了，手动复制：' + id))
          } else set状态('复制不了，手动复制：' + id)
        } catch (e) { set状态('复制不了，手动复制：' + id) }
      }
      const 管卡项 = (c, 已删) => {
        const id = String(c.id || '')
        const 开 = 管展 === id
        const 数 = (计数 && 计数[id]) || { 在: 0, 删: 0 }
        const 绑数 = Object.values((库 && 库.绑定) || {}).filter((v) => v === id).length
        return h('div', { key: id, 'data-em-card': '' },
          h('button', {
            type: 'button', 'data-em-btn': '',
            style: { width: '100%', boxSizing: 'border-box', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, fontWeight: 600, textAlign: 'left' },
            onClick: () => { set管展(开 ? '' : id); set管确认('') },
          },
            h('span', {}, c.名 + (已删 ? '（已删）' : '')),
            h('span', { style: { fontWeight: 400, fontSize: 11, opacity: 0.7 } }, 开 ? '收起 ▴' : '展开 ▾')),
          ...(开 ? [
            h('div', { key: 'id', 'data-em-meta': '', style: { display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', wordBreak: 'break-all' } },
              'id：' + id + ' ',
              h('button', { type: 'button', 'data-em-btn': '', style: { padding: '1px 8px', fontSize: 11 }, onClick: () => 复制编号(id) }, '复制编号')),
            h('div', { key: 'info', 'data-em-note': '', style: { margin: 0 } },
              (已删 ? ('删除于 ' + (c.删除于 || '') + '；') : '') + '已绑会话 ' + 绑数 + ' 个；名下记忆：启用 ' + 数.在 + ' 条，已删 ' + 数.删 + ' 条'),
            h('div', { key: 'ops', style: { display: 'flex', flexWrap: 'wrap', gap: 8 } },
              ...(已删 ? [
                h('button', { key: 'res', type: 'button', 'data-em-btn': '', onClick: () => 管理改('恢复卡', id, '人设卡已恢复') }, '恢复人设卡'),
                确认钮(id + '|清空', '清空卡记忆', id, '清空此卡记忆', '再点一次确认清空（' + 数.在 + ' 条）'),
                确认钮(id + '|彻底', '彻底删卡', id, '彻底删除（卡+记忆）', '再点一次确认彻底删除'),
              ] : [
                确认钮(id + '|清空', '清空卡记忆', id, '清空此卡记忆', '再点一次确认清空（' + 数.在 + ' 条）'),
                确认钮(id + '|删卡', '删卡', id, '删除此卡', '再点一次确认删除'),
              ])),
          ] : []))
      }

      if (管理) {
        return h('div', { 'data-em-persona': '' },
          h('div', { 'data-em-backbar': '' },
            h('button', { type: 'button', 'data-em-btn': '', 'data-em-backbtn': '', onClick: () => { set管理(false); set管展(''); set管确认(''); set状态(''); set错('') } }, '返回'),
            h('span', { 'data-em-meta': '' }, '人设卡管理')),
          ...(错 ? [h('div', { key: 'err', 'data-em-note': '', style: { color: '#c0392b' } }, 错)] : []),
          ...(状态 ? [h('div', { key: 'st', 'data-em-note': '', style: { margin: 0 } }, 状态)] : []),
          ...(接回弹 ? [h('div', {
            key: '接回mask',
            style: { position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(0,0,0,.38)', display: 'flex', alignItems: 'center', justifyContent: 'center' },
            onClick: () => set接回弹(null),
          },
            h('div', {
              onClick: (e) => { try { e.stopPropagation() } catch { /* ignore */ } },
              style: { width: 430, maxWidth: '92vw', background: 'Canvas', color: 'CanvasText', borderRadius: 12, padding: 16, border: '1px solid rgba(127,127,127,.35)', boxShadow: '0 18px 50px rgba(0,0,0,.3)' },
            },
              h('div', { 'data-em-h': '', style: { margin: 0 } }, '人设卡已恢复 · 要接回原来绑过的会话吗？'),
              h('div', { 'data-em-note': '', style: { margin: '10px 0' } },
                '默认不接回。勾选的会话会按正常换卡流程接回（封存旧卡记忆、上下文换新起点）；被别的卡占着的不抢。'),
              ...接回弹.候选.map((k) => h('div', {
                key: k, role: 'button',
                onClick: () => set接回弹((p) => p ? Object.assign({}, p, { 选: Object.assign({}, p.选, { [k]: !p.选[k] }) }) : p),
                style: { cursor: 'pointer', padding: '5px 8px', borderRadius: 6, marginBottom: 4, fontSize: 12, wordBreak: 'break-all', background: (接回弹.选 && 接回弹.选[k]) ? 'rgba(90,140,255,.16)' : 'transparent' },
              }, ((接回弹.选 && 接回弹.选[k]) ? '☑ ' : '☐ ') + k)),
              h('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 } },
                h('button', { type: 'button', 'data-em-btn': '', onClick: () => { set接回弹(null); set状态('没有接回会话，人设卡已恢复') } }, '暂不接回'),
                h('button', { type: 'button', 'data-em-btn': '', onClick: 确认接回 }, '接回选中'))))] : []),
          h('div', { 'data-em-sec': '', style: { marginTop: 0 } },
            h('div', { 'data-em-h': '', style: { margin: 0, cursor: 'pointer' }, onClick: () => set建开(!建开) }, (建开 ? '▾ ' : '▸ ') + '已建人设卡（' + 在库卡们.length + ' 张）'),
            h('div', { 'data-em-note': '', style: { margin: 0 } }, '未被删除的人设卡在此处可见，可以清空记忆或删除'),
            ...(建开 ? (在库卡们.length ? 在库卡们.map((c) => 管卡项(c, false)) : [h('div', { key: 'none', 'data-em-note': '', style: { margin: 0 } }, '还没有现役人设卡')]) : [])),
          h('div', { 'data-em-sec': '' },
            h('div', { 'data-em-h': '', style: { margin: 0, cursor: 'pointer' }, onClick: () => set删开(!删开) }, (删开 ? '▾ ' : '▸ ') + '已删人设卡（' + 已删卡们.length + ' 张）'),
            h('div', { 'data-em-note': '', style: { margin: 0 } }, '已删的人设卡在此处可见，可以恢复、清空记忆或彻底删除'),
            ...(删开 ? (已删卡们.length ? 已删卡们.map((c) => 管卡项(c, true)) : [h('div', { key: 'none', 'data-em-note': '', style: { margin: 0 } }, '没有已删的人设卡')]) : [])))
      }

      return h('div', { 'data-em-persona': '' },
        h('div', { 'data-em-hero': '' },
          h('div', { 'data-em-big': '' }, '人设卡'),
          h('div', { 'data-em-sub': '' }, '按会话绑定（同一张人设卡可被多个会话绑定）：可在下方为当前会话选择一张人设卡绑定，亦可选择「不绑卡」，当前会话便不会注入人设卡提示词'),
          h('div', { 'data-em-sub': '' }, '绑定相同人设卡的会话之间会共享「区域」和「全局」层面的记忆，「会话」层面的记忆有需要也可以自主查看'),
          h('div', { 'data-em-sub': '' }, '绑定相同人设卡的会话之间会共享（若开启这些功能）「心情」、「睡眠」、「关系」、「日记」的状态（未开启这些功能的会话不会受到「心情」、「睡眠」等功能的影响，也不会影响开启了这些功能的会话在「心情」、「睡眠」等状态上的变化）')),
        h('div', { style: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 } },
          h('span', {}, '当前会话的人设卡：'),
          h('div', { style: { position: 'relative', flex: '1 1 160px', minWidth: 150, maxWidth: 320, zIndex: 挑开 ? 41 : 'auto' } },
            h('div', {
              style: { display: 'flex', alignItems: 'center', width: '100%', border: '1px solid rgba(127,127,127,.28)', borderRadius: 8, overflow: 'hidden' },
            },
              h('input', {
                ref: 挑框,
                'data-em-input': '', type: 'text', value: 挑词, placeholder: 当前卡 ? 当前卡.名 : '不绑卡',
                title: '点一下就能打字搜人设卡',
                style: { flex: 1, minWidth: 0, border: 0, background: 'transparent', padding: '5px 8px', fontSize: 12, outline: 'none' },
                onFocus: () => set挑开(true),
                onChange: (e) => { set挑词(e.target.value); set挑开(true) },
                onKeyDown: (e) => {
                  if (e.key === 'Escape') { set挑开(false); set挑词('') }
                  if (e.key === 'Enter') {
                    const q = 挑词.trim().toLowerCase()
                    const 中 = 卡候选.find((c) => String(c.名 || '').toLowerCase() === q)
                    if (中) 选卡(中.id)
                    else if (q === '不绑卡') 选卡('')
                  }
                },
              }),
              h('button', {
                type: 'button', title: '展开全部人设卡',
                style: { flex: 'none', border: 0, borderLeft: '1px solid rgba(127,127,127,.22)', background: 'transparent', color: 'inherit', cursor: 'pointer', padding: '5px 9px', fontSize: 12, lineHeight: 1.2 },
                onClick: () => { set挑开(true); try { 挑框.current && 挑框.current.focus() } catch { /* ignore */ } },
              }, '▾')),
            ...(挑开 ? [
              h('div', { key: 'mask', style: { position: 'fixed', inset: 0, zIndex: 39 }, onClick: () => { set挑开(false); set挑词('') } }),
              h('div', {
                key: 'pop',
                style: {
                  position: 'absolute', top: '100%', left: 0, zIndex: 40, marginTop: 4, width: 300, maxWidth: '90vw', padding: 6, borderRadius: 8,
                  background: 'Canvas', color: 'CanvasText', border: '1px solid rgba(127,127,127,.35)', boxShadow: '0 10px 28px rgba(0,0,0,.22)',
                },
              },
                h('div', { style: { maxHeight: 260, overflowY: 'auto' } },
                  ...(() => {
                    const 排 = []
                    if (选中候选) {
                      排.push(h('div', {
                        key: 选中候选.id,
                        style: {
                          padding: '6px 8px', borderRadius: 6, cursor: 'pointer', fontSize: 12,
                          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                          background: 'rgba(90,140,255,.16)',
                        },
                        title: 选中候选.名,
                        onClick: () => 选卡(选中候选.id),
                      }, (选中候选.名 || 选中候选.id.slice(0, 12)) + '（当前）'))
                    }
                    if (有不绑) {
                      排.push(h('div', {
                        key: 'unbind',
                        style: { padding: '6px 8px', borderRadius: 6, cursor: 'pointer', fontSize: 12, background: !绑定id ? 'rgba(90,140,255,.16)' : 'transparent' },
                        onClick: () => 选卡(''),
                      }, '不绑卡'))
                    }
                    for (const c of 其余候选) {
                      排.push(h('div', {
                        key: c.id,
                        style: {
                          padding: '6px 8px', borderRadius: 6, cursor: 'pointer', fontSize: 12,
                          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                          background: 'transparent',
                        },
                        title: c.名,
                        onClick: () => 选卡(c.id),
                      }, (c.名 || c.id.slice(0, 12))))
                    }
                    return 排.length ? 排 : [h('div', { key: 'none', 'data-em-note': '', style: { padding: '6px 8px' } }, '没有匹配的人设卡')]
                  })()),
                ),
            ] : [])
          ),
          h('button', { type: 'button', 'data-em-btn': '', onClick: 新建 }, '新建'),
          ...(当前卡 ? [h('button', { key: 'del', type: 'button', 'data-em-btn': '', onClick: () => 删卡(当前卡.id) },
            删确认 === 当前卡.id ? '再点一次确认删除' : '删除此卡')] : []),
          h('button', { type: 'button', 'data-em-btn': '', onClick: () => { set管理(true); set管展(''); set管确认(''); set建开(false); set删开(false); set错(''); set状态(''); set挑开(false); set挑词('') } }, '人设卡管理')),
        ...(错 ? [h('div', { key: 'err', 'data-em-note': '', style: { color: '#c0392b' } }, 错)] : []),
        ...(状态 ? [h('div', { key: 'st', 'data-em-note': '', style: { margin: 0 } }, 状态)] : []),
        ...(换卡态 ? [h('div', { key: 'sw', 'data-em-note': '', style: { margin: 0 } },
          '上次换卡：' + ((在库卡们.find((c) => c.id === 换卡态.从) || 已删卡们.find((c) => c.id === 换卡态.从) || {}).名 || '无卡') +
          ' → ' + ((在库卡们.find((c) => c.id === 换卡态.到) || 已删卡们.find((c) => c.id === 换卡态.到) || {}).名 || '无卡') +
          '（' + (换卡态.模式 || '封存') + '）· 上下文：' +
          (换卡态.截断 && 换卡态.截断.状态 === '待' ? '待下一轮生效'
            : 换卡态.截断 && 换卡态.截断.状态 === '失败' ? ('截断失败，下一轮重试' + (换卡态.截断.错 ? '（' + String(换卡态.截断.错).slice(0, 60) + '）' : ''))
            : 换卡态.截断 && 换卡态.截断.状态 === '已完成' ? '已换成新起点'
            : '无需截断'))] : []),
        // 2026-12-19：换卡弹窗（①封存原有记忆 推荐 / ②继承会话记忆）；解绑与无卡→卡 只提示会封存
        ...(换卡弹 ? [h('div', {
          key: '换卡mask',
          style: { position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(0,0,0,.38)', display: 'flex', alignItems: 'center', justifyContent: 'center' },
          onClick: 关换卡弹,
        },
          h('div', {
            onClick: (e) => { try { e.stopPropagation() } catch { /* ignore */ } },
            style: { width: 430, maxWidth: '92vw', background: 'Canvas', color: 'CanvasText', borderRadius: 12, padding: 16, border: '1px solid rgba(127,127,127,.35)', boxShadow: '0 18px 50px rgba(0,0,0,.3)' },
          },
            h('div', { 'data-em-h': '', style: { margin: 0 } },
              换卡弹.卡id
                ? ('换卡：' + ((换卡弹.旧卡 && 换卡弹.旧卡.名) || '无卡') + ' → ' + 换卡弹.卡名)
                : ('解绑人设卡' + (换卡弹.旧卡 ? '：' + 换卡弹.旧卡.名 : ''))),
            ...(!换卡弹.卡id ? [
              h('div', { key: 'note', 'data-em-note': '', style: { margin: '10px 0' } },
                '解绑按封存处理：旧卡的会话层记忆会封存（旧卡别的会话仍可手动翻到），这间会话变成「无卡」组；旧卡期间的对话上下文会在下一轮换成新的起点标记。'),
            ] : !换卡弹.旧卡 ? [
              h('div', { key: 'note', 'data-em-note': '', style: { margin: '10px 0' } },
                '这间会话还没有绑卡：无卡时期的会话层记忆会封存，不交给这张卡；旧上下文会在下一轮换成新的起点标记。'),
            ] : [
              h('div', { key: 'note', 'data-em-note': '', style: { margin: '10px 0' } },
                '本会话的会话层记忆怎么处理？（区域 / 全局 / 心情 / 关系 / 日记 / 人设卡都不搬）'),
              h('div', {
                key: 'opt1', role: 'button', 'data-em-pick': 换卡弹.模式 === '封存' ? '封存' : '',
                onClick: () => 选换卡模式('封存'),
                style: { cursor: 'pointer', padding: '10px 12px', borderRadius: 8, marginBottom: 8, border: '1.5px solid ' + (换卡弹.模式 === '封存' ? 'rgba(90,140,255,.75)' : 'rgba(127,127,127,.28)'), background: 换卡弹.模式 === '封存' ? 'rgba(90,140,255,.12)' : 'transparent' },
              },
                h('div', { style: { fontWeight: 600, fontSize: 13 } }, '① 封存原有记忆（推荐）'),
                h('div', { 'data-em-note': '', style: { margin: '4px 0 0' } },
                  '旧卡的会话层记忆留旧卡：当前会话里新卡看不见、联想不到；换回这张卡时旧记忆恢复。')),
              h('div', {
                key: 'opt2', role: 'button', 'data-em-pick': 换卡弹.模式 === '继承' ? '继承' : '',
                onClick: () => 选换卡模式('继承'),
                style: { cursor: 记忆模式 === 'workspace' ? 'not-allowed' : 'pointer', opacity: 记忆模式 === 'workspace' ? 0.5 : 1, padding: '10px 12px', borderRadius: 8, border: '1.5px solid ' + (换卡弹.模式 === '继承' ? 'rgba(90,140,255,.75)' : 'rgba(127,127,127,.28)'), background: 换卡弹.模式 === '继承' ? 'rgba(90,140,255,.12)' : 'transparent' },
              },
                h('div', { style: { fontWeight: 600, fontSize: 13 } }, '② 继承会话记忆'),
                h('div', { 'data-em-note': '', style: { margin: '4px 0 0' } },
                  记忆模式 === 'workspace'
                    ? '工作区共用库分不出本会话的会话层，不能继承（只封存）。'
                    : '复制本会话会话层的存活记忆为独立副本给新卡：保留继承来源、命中次数清零、链和取代只在副本内保留；旧卡指纹只作展示，原话只留快照。')),
            ]),
            h('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 } },
              h('button', { type: 'button', 'data-em-btn': '', onClick: 关换卡弹 }, '取消'),
              h('button', { type: 'button', 'data-em-btn': '', onClick: 确认换卡 },
                (换卡弹.卡id && 换卡弹.旧卡 && 换卡弹.模式 === '继承' && 记忆模式 !== 'workspace') ? '确认继承' : '确认')))),
        ] : []),
        // 2026-12-19（GPT 换卡复核）：新建卡也先弹选择（取消不创建空卡；确认后才真正新建）
        ...(新卡弹 ? [h('div', {
          key: '新卡mask',
          style: { position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(0,0,0,.38)', display: 'flex', alignItems: 'center', justifyContent: 'center' },
          onClick: () => set新卡弹(null),
        },
          h('div', {
            onClick: (e) => { try { e.stopPropagation() } catch { /* ignore */ } },
            style: { width: 430, maxWidth: '92vw', background: 'Canvas', color: 'CanvasText', borderRadius: 12, padding: 16, border: '1px solid rgba(127,127,127,.35)', boxShadow: '0 18px 50px rgba(0,0,0,.3)' },
          },
            h('div', { 'data-em-h': '', style: { margin: 0 } },
              当前卡 ? ('新建人设卡 · 当前绑定「' + 当前卡.名 + '」') : '新建人设卡'),
            ...(!当前卡 ? [
              h('div', { key: 'n0', 'data-em-note': '', style: { margin: '10px 0' } }, '新卡会直接绑定到当前会话。'),
            ] : [
              h('div', { key: 'n1', 'data-em-note': '', style: { margin: '10px 0' } }, '本会话当前绑定「' + 当前卡.名 + '」，请选择如何处置原有记忆：'),
              h('div', {
                key: 'no1', role: 'button', 'data-em-pick': 新卡弹.模式 === '封存' ? '封存' : '',
                onClick: () => set新卡弹({ 模式: '封存' }),
                style: { cursor: 'pointer', padding: '10px 12px', borderRadius: 8, marginBottom: 8, border: '1.5px solid ' + (新卡弹.模式 === '封存' ? 'rgba(90,140,255,.75)' : 'rgba(127,127,127,.28)'), background: 新卡弹.模式 === '封存' ? 'rgba(90,140,255,.12)' : 'transparent' },
              },
                h('div', { style: { fontWeight: 600, fontSize: 13 } }, '① 封存原有记忆（推荐）'),
                h('div', { 'data-em-note': '', style: { margin: '4px 0 0' } }, '旧卡的会话层记忆留在旧卡，新卡看不见也联想不到；换回旧卡时旧记忆恢复。')),
              h('div', {
                key: 'no2', role: 'button', 'data-em-pick': 新卡弹.模式 === '继承' ? '继承' : '',
                onClick: () => { if (记忆模式 !== 'workspace') set新卡弹({ 模式: '继承' }) },
                style: { cursor: 记忆模式 === 'workspace' ? 'not-allowed' : 'pointer', opacity: 记忆模式 === 'workspace' ? 0.5 : 1, padding: '10px 12px', borderRadius: 8, border: '1.5px solid ' + (新卡弹.模式 === '继承' ? 'rgba(90,140,255,.75)' : 'rgba(127,127,127,.28)'), background: 新卡弹.模式 === '继承' ? 'rgba(90,140,255,.12)' : 'transparent' },
              },
                h('div', { style: { fontWeight: 600, fontSize: 13 } }, '② 继承本会话会话记忆'),
                h('div', { 'data-em-note': '', style: { margin: '4px 0 0' } },
                  记忆模式 === 'workspace'
                    ? '工作区共用库分不出本会话的会话层，不能继承（只封存）。'
                    : '把本会话会话层的存活记忆复制为独立副本给新卡（带继承来源）。区域记忆、全局记忆、心情及人际关系不会转移。')),
            ]),
            h('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 } },
              h('button', { type: 'button', 'data-em-btn': '', onClick: () => set新卡弹(null) }, '取消'),
              h('button', { type: 'button', 'data-em-btn': '', onClick: 确认新建 },
                (当前卡 && 新卡弹.模式 === '继承' && 记忆模式 !== 'workspace') ? '确认新建并继承' : '确认新建')))),
        ] : []),
        ...(!读好 ? [h('div', { key: 'ld', 'data-em-note': '' }, '读着呢…')]
          : !当前卡 ? [h('div', { key: 'none', 'data-em-note': '' }, '此会话还未绑定人设卡：在上方选择一张卡，或点击「新建」')]
          : [
            h('div', { key: 'nm', style: { display: 'flex', alignItems: 'center', gap: 8 } },
              h('span', {}, '卡名：'),
              h('input', {
                'data-em-input': '', type: 'text', value: 当前卡.名, placeholder: '给这张卡起个名字',
                style: { flex: 1, minWidth: 120 },
                onChange: (e) => 改字段('名', e.target.value),
                onBlur: (e) => 立刻存(当前卡.id, '名', e.target.value),
              })),
            h('div', { key: 'cnt', 'data-em-note': '', style: { margin: 0 } }, '此卡已绑定 ' + 绑定数 + ' 个会话'),
            框('她是谁', '名字、身份、外貌……'),
            框('她是什么样的鱼', '性格、喜好、在意什么……'),
            框('她会如何说话', '语气、口癖、如何称呼他人……'),
            框('补充', '其他想让她知道或注意的……'),
          ]))
    }

    // 兜底：任何一页渲染出错都把错显示出来，不再整块白屏。
    // （2026-11-28 那次就是这样：`const { w, h } = 尺` 把画元素用的 h 盖成了数字，
    //   关系页一渲染就 h is not a function，结果整页只剩「设置」左栏，一点线索都没有。）
    class 兜底 extends React.Component {
      constructor(props) { super(props); this.state = { 错: null } }
      static getDerivedStateFromError(e) { return { 错: e } }
      componentDidCatch(e) { try { console.error('[铸心] 渲染出错：', e) } catch { /* ignore */ } }
      render() {
        const 错 = this.state.错
        if (错) {
          return h('div', { 'data-em-sec': '' },
            h('div', { 'data-em-h': '' }, '这一栏绘制失败了'),
            h('div', { 'data-em-note': '' }, '只有这一栏坏了，别的页签照常；点下面重画一次。'),
            h('div', { 'data-em-quote': '' }, String((错 && 错.message) || 错)),
            h('button', { 'data-em-btn': '', onClick: () => this.setState({ 错: null }) }, '重画'))
        }
        return this.props.children
      }
    }

    // 顶部七个页签各自的选中渐亮色（2026-12-17 起可分别设计）
    const 页签色 = { mood: '#F5E8D0', sleep: '#D8EFFF', rel: '#F6F1DE', diary: '#ECE6DB', mem: '#C6CACC', log: '#B2B6B6', cfg: '#EFEFEF' }
    const 页签渐变 = (色) => {
      const m = /^#([0-9a-f]{6})$/i.exec(String(色 || ''))
      if (!m) return 'linear-gradient(to top,#D8EFFF,rgba(216,239,255,.35) 72%,rgba(216,239,255,0))'
      const n = parseInt(m[1], 16)
      const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255
      return 'linear-gradient(to top,' + 色 + ',rgba(' + r + ',' + g + ',' + b + ',.35) 72%,rgba(' + r + ',' + g + ',' + b + ',0))'
    }

    function Panel() {
      const [st, setSt] = React.useState(null)
      // 2026-12-17：记住上次看的是哪个页面；第一次打开（没存过）默认落在「铸心」人设卡页。
      //   （先算成字符串再交给 useState：自检那边的 useState 不认函数初始值）
      const 页名们 = ['persona', 'mood', 'sleep', 'rel', 'diary', 'mem', 'log', 'cfg']
      const 上次页 = (() => {
        try { const x = String(localStorage.getItem('em-看哪个页面') || ''); return 页名们.includes(x) ? x : '' } catch { return '' }
      })()
      const [页, set页] = React.useState(上次页 || 'persona')
      const 去页 = (x) => {
        set页(x)
        try { localStorage.setItem('em-看哪个页面', x) } catch { /* 存不了就算了 */ }
      }
      // 2026-12-04：记住上次看的是哪个会话 —— 关掉面板再打开，还是那个
      //   （先算成字符串再交给 useState：自检那边的 useState 不认函数初始值）
      const 上次看 = (() => {
        try { return String(localStorage.getItem('em-看哪个会话') || '') } catch { return '' }
      })()
      const [会话, set会话] = React.useState(上次看)
      const [列表, set列表] = React.useState([])
      // 2026-12-02：有新版时在会话选择框右边冒一颗「更新」（空心渐变字 + 呼吸发光）
      const [版本, set版本] = React.useState(null)
      const [提示, set提示] = React.useState('')
      // 2026-12-04：顶上看哪个会话，下拉里带搜索（绑的多了才找得到）
      const [挑开, set挑开] = React.useState(false)
      const [挑词, set挑词] = React.useState('')
      const 挑框 = React.useRef(null)   // 点右边那个 ▾ 时把光标放进输入框，两处点击效果一样

      // 加 ?em-update-preview 到面板网址上，可以强行把「更新」键显示出来看样式（不影响真实判断）
      React.useEffect(() => {
        取('/version').then((v) => {
          const 预览 = /em-update-preview/.test(String((typeof location !== 'undefined' && location.search) || ''))
          set版本(预览 && v ? { ...v, 有新版: true } : v)
        }).catch(() => {})
      }, [])

      React.useEffect(() => {
        取('/sessions').then((j) => {
          const 条 = j.条 || []
          set列表(条)
          set会话((旧) => 旧 || (条[0] && 条[0].id) || '')
        }).catch(() => {})
      }, [])

      React.useEffect(() => {
        if (!会话) return
        let 活 = true
        const 跑 = () => 取('/state?session=' + encodeURIComponent(会话)).then((j) => { if (活) setSt(j) }).catch(() => {})
        跑()
        const t = setInterval(跑, 15000)
        return () => { 活 = false; clearInterval(t) }
      }, [会话])

      const 刷新 = () => { if (会话) 取('/state?session=' + encodeURIComponent(会话)).then(setSt).catch(() => {}) }
      const 页签 = [['mood', '心情'], ['sleep', '睡眠'], ['rel', '关系'], ['diary', '日记'], ['mem', '记忆'], ['log', '记录'], ['cfg', '设置']]
      const 绑定模式 = st && st.配置 && st.配置.绑定模式
      const 绑定列表 = (st && st.绑定列表) || []
      // 绑定了但一个都没勾时，仍然列全部 —— 否则下拉空、三个页签全空白
      const 可看 = 绑定模式 === '指定' && 绑定列表.length
        ? 列表.filter((x) => 绑定列表.includes(x.id))
        : 列表
      // 会话不在可看范围里就切到第一个
      React.useEffect(() => {
        if (!可看.length) return
        if (!可看.some((x) => x.id === 会话)) set会话(可看[0].id)
      }, [可看.map((x) => x.id).join(','), 会话])
      const 当前 = 列表.find((x) => x.id === 会话) || {}
      const 当前名 = 当前.title || (会话 ? 会话.slice(0, 8) : '（没有会话）')
      // 2026-12-04：顶上看哪个会话 —— 挑词过滤（绑的会话多了才找得到）
      const 挑列 = (() => {
        const q = 挑词.trim().toLowerCase()
        if (!q) return 可看
        return 可看.filter((x) => String(x.title || '').toLowerCase().includes(q) || String(x.id).toLowerCase().includes(q))
      })()

      // 有新版时的「更新」键已经挪到【设置】页「会话绑定」那一行（2026-12-10）

      return h('div', { 'data-em-wrap': '' },
        h('button', { 'data-em-home': '', 'data-on': 页 === 'persona' ? '' : undefined, onClick: () => 去页('persona') }, '铸心'),
        h('div', { 'data-em-topbar': '' },
          h('div', { 'data-em-tabs': '' }, 页签.map((x) =>
            h('button', {
              key: x[0], 'data-em-tab': '', 'data-em-key': x[0], 'data-on': 页 === x[0] ? '' : undefined,
              style: 页 === x[0] ? { background: 页签渐变(页签色[x[0]]) } : undefined,
              onClick: () => 去页(x[0]),
            }, x[1]))),
          // 2026-12-04：会话选择栏 —— 左半边是**能直接打字搜**的输入框，右边那个小三角是**单独的按钮**，
          //   点它才展开全部会话（不搜的时候也能翻），两件事各管各的。
          // 2026-12-10：会话选择栏往右拉满 —— 原来【更新】键占着右边那一截，它挪走之后留了一段空白，
          //   现在让选择框自己长到内容区右缘，跟下面那张灰框的右边对齐。
          h('div', { style: { position: 'relative', flex: '1 1 150px', minWidth: 150, zIndex: 挑开 ? 41 : 'auto' } },
            h('div', {
              style: {
                display: 'flex', alignItems: 'center', width: '100%',
                border: '1px solid rgba(127,127,127,.28)', borderRadius: 8, overflow: 'hidden',
              },
            },
              h('input', {
                ref: 挑框,
                'data-em-input': '', type: 'text', value: 挑词, placeholder: 当前名,
                title: '点一下就能打字搜会话',
                style: { flex: 1, minWidth: 0, border: 0, background: 'transparent', padding: '5px 8px', fontSize: 12, outline: 'none' },
                onFocus: () => set挑开(true),
                onChange: (e) => { set挑词(e.target.value); set挑开(true) },
              }),
              h('button', {
                type: 'button', title: '展开全部会话',
                style: {
                  flex: 'none', border: 0, borderLeft: '1px solid rgba(127,127,127,.22)',
                  background: 'transparent', color: 'inherit', cursor: 'pointer',
                  padding: '5px 9px', fontSize: 12, lineHeight: 1.2,
                },
                // 点三角也把光标放进输入框：两处点击效果一样，都能立刻打字
                onClick: () => { set挑开(true); try { 挑框.current && 挑框.current.focus() } catch { /* ignore */ } },
              }, '▾')),
            ...(挑开 ? [
              h('div', { key: 'mask', style: { position: 'fixed', inset: 0, zIndex: 39 }, onClick: () => { set挑开(false); set挑词('') } }),
              h('div', {
                key: 'pop',
                style: {
                  position: 'absolute', top: '100%', left: 0, zIndex: 40, marginTop: 4,
                  width: 300, padding: 6, borderRadius: 8,
                  background: 'Canvas', color: 'CanvasText',
                  border: '1px solid rgba(127,127,127,.35)',
                  boxShadow: '0 10px 28px rgba(0,0,0,.22)',
                },
              },
                h('div', { style: { maxHeight: 260, overflowY: 'auto' } },
                  ...(挑列.length
                    ? 挑列.map((x) => h('div', {
                      key: x.id,
                      style: {
                        padding: '6px 8px', borderRadius: 6, cursor: 'pointer', fontSize: 12,
                        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                        background: x.id === 会话 ? 'rgba(90,140,255,.16)' : 'transparent',
                      },
                      title: (x.title || x.id) + (x.id === (st && st.key) ? '（当前）' : ''),
                      onClick: () => {
                        set会话(x.id)
                        try { localStorage.setItem('em-看哪个会话', x.id) } catch { /* 存不了就算了 */ }
                        set挑开(false)
                        set挑词('')
                      },
                    }, (x.title || x.id.slice(0, 12)) + (x.id === (st && st.key) ? '（当前）' : '')))
                    : [h('div', { key: 'none', 'data-em-note': '', style: { padding: '6px 8px' } }, '没有匹配的会话')]),
                ),
              ),
            ] : []),
          )),
        ...(提示 ? [h('div', { 'data-em-note': '', style: { margin: '6px 0 0' } }, 提示)] : []),
        页 === 'persona' ? h(兜底, { key: 'persona' }, h(人设卡页, { 会话: 会话 })) : null,
        页 === 'mood' ? h(兜底, { key: 'mood' }, h(心情页, { st: st, 会话: 会话, 刷新: 刷新 })) : null,
        页 === 'sleep' ? h(兜底, { key: 'sleep' }, h(睡眠页, { st: st })) : null,
        页 === 'rel' ? h(兜底, { key: 'rel' }, h(关系页, { key: st?.key, st, 刷新 })) : null,
        页 === 'diary' ? h(兜底, { key: 'diary' }, h(日记页, { 会话: 会话 })) : null,
        页 === 'mem' ? h(兜底, { key: 'mem' }, h(记忆页, { 会话: 会话 })) : null,
        页 === 'log' ? h(兜底, { key: 'log' }, h(记录页, { 会话: 会话 })) : null,
        页 === 'cfg' ? h(兜底, { key: 'cfg' }, h(设置页, { st: st, 刷新: 刷新, 会话: 会话, 版本: 版本, 提示: set提示 })) : null)
    }

    // 鱼的记忆：整份设置页并进来，挂成「记忆仓库」页签（2026-12-03）
    function 鱼记忆模块(require) {
    var module = { exports: {} }
    var exports = module.exports

    const React = require('react')
    const inject = ['slots']
    const B = '/dsh-fish-memory'

    const get = (p) => fetch(B + p, { cache: 'no-store' }).then((r) => r.json())
    const post = (p, body) =>
      fetch(B + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) }).then((r) => r.json())

    const fmt = (t) => {
      if (!t) return '（没记时间）'
      const d = new Date(t)
      const p = (n) => String(n).padStart(2, '0')
      return p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes())
    }
    const rel = (t, now) => {
      if (!t) return '（没记时间）'
      const dayIdx = (x) => Math.floor((new Date(x).getTime() + 8 * 3600000) / 86400000)
      const days = dayIdx(now) - dayIdx(t)
      if (!isFinite(days)) return fmt(t)
      // ⚠⚠ 2026-09-22 修（反馈：「为什么还有今天的事儿」）：
      //   原来是 `if (days <= 0) return '今天 …'` —— **负数的（未来的）也被算成今天** ✗
      //   实测：一条日期在未来的记忆→ 页面显示「今天 12:00」✗✗
      //   → 今天 / 明天 / N 天后 分开写 ✓
      if (days === 0) return '今天 ' + fmt(t).slice(6)
      if (days === -1) return '明天 ' + fmt(t).slice(6)
      if (days < 0) {
        const 后 = -days
        if (后 < 30) return 后 + ' 天后'
        return fmt(t).slice(0, 5) + '（' + Math.floor(后 / 30) + ' 个月后）'
      }
      if (days === 1) return '昨天 ' + fmt(t).slice(6)
      if (days < 30) return days + ' 天前'
      // ⭐ 2026-09-21 晚：**跨年了就必须带年份** —— 不然「09-17」看不出是哪一年 ✗
      //   （反馈：的：「过了一年会怎么显示呢？我现在看没有年份，只有月份」）
      const 今年 = new Date(new Date(now).getTime() + 8 * 3600000).getUTCFullYear()
      const 那年 = new Date(new Date(t).getTime() + 8 * 3600000).getUTCFullYear()
      if (那年 !== 今年) {
        const 差 = 今年 - 那年
        if (差 === 1) return '去年 ' + fmt(t).slice(0, 5)
        return 那年 + '-' + fmt(t).slice(0, 5) + '（' + 差 + ' 年前）'
      }
      // ⚠⚠ 2026-09-22 修（反馈：「不是两个月前啊」）：
      //   原来是 `Math.round(days / 30)` —— **四舍五入**把 47 天说成了「2 个月」✗
      //   47 天明明才一个半月。→ 改成**只进不退**（floor），零头够 15 天就说「个多月」✓
      const 月 = Math.floor(days / 30)
      const 零头 = days - 月 * 30
      return fmt(t).slice(0, 5) + '（' + 月 + (零头 >= 15 ? ' 个多' : ' 个') + '月前）'
    }
    const impName = (v) => (v >= 1 ? '非常重要' : v >= 0.5 ? '比较重要' : '随口提过')

    // ---------- 提炼 / 扩词的进度放在**组件外面** ----------
    // 为什么：跑一轮要十几二十分钟，她中途切走再回来，进度不该消失 ✓
    // ⚠ 两个**各占一格** —— 共用一个格子的话，两个一起跑会互相盖，
    //   看起来就像「点了扩词，过一会儿自己取消了」✗（2026-09-20 踩到）
    const 进度 = { 扩词: { 状态: null, 说明: null }, 提炼: { 状态: null, 说明: null }, 订阅: new Set() }
    // ⭐ 2026-09-22（反馈「点了判断，但他没有弹进度条啊，他就卡着判着呢」）：
    //   「补标不淡」原来**只有一行字、没有进度条** —— 跑起来看不出它在动 ✗
    //   （其实一直在跑，日志里一批批都有；她以为卡死了）
    //   → 给它也配一条进度条 ✓（放在组件外面，切走再回来还在）
    // ⚠ 2026-09-22（她的反馈）：这条原来跟提炼/扩词挤在同一张卡里，
    //   点了重判得往上翻才看得见 ✗ → 挪到按钮行下面，并记下**是哪一种**：
    //   「补标不淡」还是「重判一遍」，进度条上写清楚 ✓
    const 补标进度 = { 已: 0, 总: 0, 在跑: false, 重判: false }
// ⭐⭐ 2026-09-23：**清洗补键**的进度（老数据补事实键）✓
//   跟 补标 分开一份 —— 两条进度条同时跑的时候不许互相盖 ✗
const 洗键进度 = { 已: 0, 总: 0, 在跑: false, 干跑: false }
    const 改进度 = (格, 状态, 说明) => {
      const s = 进度[格] || (进度[格] = { 状态: null, 说明: null })
      s.状态 = 状态
      s.说明 = 说明
      for (const f of 进度.订阅) {
        try {
          f()
        } catch (e) {}
      }
    }

    // 一次别画太多行 —— 库里 800 多条的时候，全画出来整个页面都会卡（连别的插件面板一起卡）✗
    const 一次最多画 = 200

    // 权重在页面上按百分比显示 ✓（0.55 → 55）
    const toPct = (v) => Math.round(Number(v) * 1000) / 10
    const fromPct = (v) => Math.round(Number(v) * 10) / 1000

    const S = {
      wrap: { padding: '16px 6px', fontSize: 13, lineHeight: 1.8, maxWidth: 780 },
      dim: { color: 'var(--dsw-alias-label-tertiary, #8a8a8a)' },
      h: { fontSize: 14, margin: '20px 0 8px', fontWeight: 600 },
      // ⚠⚠ 2026-09-23（她的反馈：「右边堆的东西太多，左边的文字成了竖着的一条」）：
      //   这一行**必须能换行** ✗
      //   原来没有 flexWrap —— 行里全是 flex:'none' 的牌子/列（日期、鲜活度、重要度、原文、改、删…），
      //   它们一多，那条 flex:1 的正文就被挤成**竖着的一条**（一个字一行）。
      //   清洗补键给两百多条补上键之后，行里又多一个牌子 → 立刻犯病。
      //   加 flexWrap：装不下就让牌子们**掉到下一行**，正文始终有地方 ✓
      //   （跟上面 nameBox 那条是同一个教训）
      // ⚠⚠ 2026-09-24（她说的「能搜到它的词和讲的是，移到下一条的那一格里面去了」）：
      //   分隔线**原来画在「行」上** —— 可每条下面还有一两行小字
      //   （「提炼前：…」「能搜到它的词：…」「讲的是：…」），
      //   它们在线的**下面** → 看着就像属于**下一条**了 ✗
      //   → 线挪到「整条」上（见 S.条），行自己不再画线 ✓
      row: { padding: '6px 8px', display: 'flex', flexWrap: 'wrap', gap: 10, rowGap: 2, alignItems: 'baseline' },
      // 「一整条」的分隔线：**连着下面那几行小字一起**框住 ✓
      条: { borderBottom: '1px solid rgba(128,128,128,.15)' },
      btn: { padding: '3px 10px', borderRadius: 6, border: '1px solid rgba(128,128,128,.35)', background: 'transparent', color: 'inherit', cursor: 'pointer', fontSize: 12 },
      inp: { width: 72, padding: '2px 6px', borderRadius: 5, border: '1px solid rgba(128,128,128,.35)', background: 'transparent', color: 'inherit', fontSize: 12 },
      link: { color: 'var(--dsw-alias-label-secondary, #8fa8c8)', cursor: 'pointer', textDecoration: 'underline' },
      confirm: { display: 'flex', gap: 8, alignItems: 'center', margin: '4px 0 8px 8px', padding: '6px 10px', borderRadius: 6, background: 'rgba(200,120,120,.12)', border: '1px solid rgba(200,120,120,.35)', fontSize: 12 },
      // ⚠ flexWrap：放大或窗口窄的时候要能换行，不然会横向撑出容器（右边就看不见了）✗
      nameBox: { display: 'flex', flexWrap: 'wrap', gap: 8, rowGap: 6, alignItems: 'center', margin: '10px 0', padding: '6px 10px', borderRadius: 6, background: 'rgba(128,128,128,.10)', border: '1px solid rgba(128,128,128,.22)', fontSize: 12 },
      editBox: { margin: '4px 0 10px 8px', padding: '8px 10px', borderRadius: 6, background: 'rgba(128,128,128,.10)', border: '1px solid rgba(128,128,128,.28)' },
      askBox: { display: 'flex', gap: 8, alignItems: 'center', margin: '8px 0', padding: '8px 10px', borderRadius: 6, background: 'rgba(224,176,112,.12)', border: '1px solid rgba(224,176,112,.4)', fontSize: 12 },
      barOut: { height: 10, borderRadius: 5, background: 'rgba(128,128,128,.20)', overflow: 'hidden', border: '1px solid rgba(128,128,128,.25)' },
      barIn: { height: '100%', background: 'linear-gradient(90deg,#5b8fd6,#8fd0a0)', transition: 'width .25s' },
      area: { width: '100%', boxSizing: 'border-box', padding: '6px 8px', borderRadius: 5, border: '1px solid rgba(128,128,128,.35)', background: 'transparent', color: 'inherit', fontSize: 13, lineHeight: 1.7, fontFamily: 'inherit', resize: 'vertical' },
      btnDanger: { padding: '3px 10px', borderRadius: 6, border: '1px solid rgba(200,120,120,.6)', background: 'rgba(200,120,120,.18)', color: 'inherit', cursor: 'pointer', fontSize: 12 },
      ok: { color: '#8fd0a0' },
      drop: { color: '#c98080' },
      warn: { color: '#e0b070' },
    }

    const GROUPS = [
      ['weight', '权重', '决定「什么更容易被想起来」。四项加起来必须是 100% —— 你改一项，其余三项自动让位，你填的数会尽量保住。'],
      ['time', '遗忘速度', '数字越大 = 忘得越慢。淡了只是不容易被想起来，不会删。'],
      ['gate', '门槛与条数', '控制「一次塞多少给她」。'],
    ]

    // ⭐ 版本 / 检查更新 —— 单独一条，不掺进那个大页面（改它的渲染风险太大）
    function 更新条() {
      const [up, setUp] = React.useState(null)
      const [busy, setBusy] = React.useState(false)
      const [装况, set装况] = React.useState('')
      const 查 = async () => {
        setBusy(true)
        try { setUp(await get('/update?refresh=1')) } catch (e) { setUp({ ok: false, error: String((e && e.message) || e) }) }
        setBusy(false)
      }
      // ⭐ 2026-11-01：查到新版就一键装（走宿主的 pluginManager.installBundle）
      const 装 = async () => {
        setBusy(true)
        set装况('正在装…')
        try {
          const r = await post('/install', {})
          set装况(r && r.ok ? ((r && r.say) || '已经开始装了 —— 装完重启（或重载）一次 dsh 才生效') : '没装成：' + ((r && r.error) || '不知道原因'))
        } catch (e) {
          set装况('没装成：' + ((e && e.message) || e))
        }
        setBusy(false)
      }
      React.useEffect(() => { get('/update').then((r) => setUp(r)).catch(() => {}) }, [])
      const 说 = !up ? '正在看有没有新版…'
        : up.hasUpdate ? '仓库里已经有 v' + up.latest + ' 了'
          : up.ok ? '已经是最新版' : '暂时查不到（' + (up.error || '网络') + '）—— 这不代表没有问题'
      return React.createElement(
        'div',
        { style: { display: 'flex', flexDirection: 'column', gap: 6, padding: '10px 12px', marginBottom: 14, borderRadius: 10, background: 'rgba(127,127,127,.07)' } },
        React.createElement(
          'div',
          { style: { display: 'flex', alignItems: 'center', gap: 10 } },
          React.createElement('div', { style: { flex: 1, fontSize: 13 } }, '插件版本 ' + ((up && up.current) || '—') + '　·　' + 说),
          React.createElement('button', { style: S.btn, disabled: busy, onClick: 查 }, busy ? '查…' : '检查更新'),
        ),
        (up && up.hasUpdate)
          ? React.createElement(
            'div',
            null,
            (up && up.canInstall)
              ? React.createElement('button', { style: S.btn, disabled: busy, onClick: 装 },
                busy ? '装…' : '一键更新到 v' + up.latest)
              : React.createElement('div', { style: S.dim }, '这是本地开发副本（link: 进来的），请手动更新。'),
            React.createElement('div', { style: S.dim }, 装况 || '装完重启（或重载）一次 dsh 才生效。'),
          )
          : null,
      )

    }

    function Section(props) {
      // 2026-12-03：并进【铸心】后，这个页签由外面的「会话」下拉直接给会话，
      // 所以默认就打开那一间，不再先给「所有会话」。
      const [d, setD] = React.useState(null)
      const [err, setErr] = React.useState(null)
      const [open, setOpen] = React.useState((props && props.会话) || null) // 打开哪个会话（两级结构 ✓）
      const 强制 = !!(props && props.强制)
      const 隐藏设置卡 = !!(props && props.隐藏设置卡)
      React.useEffect(() => { if (props && props.会话) setOpen(props.会话) }, [props && props.会话])
      const [params, setParams] = React.useState(null)
      const [pin, setPin] = React.useState(null) // 她刚改的那一项权重
      const [editing, setEditing] = React.useState(null) // 正在打字的那格（原样显示她敲的字）
      const [notes, setNotes] = React.useState(null)
      const [busy, setBusy] = React.useState(false)
      const [confirm, setConfirm] = React.useState(null) // 正在等确认的删除（二次确认，手滑不了）
      const [并入, set并入] = React.useState(null) // ⭐ 1.4.5：切成按工作区前的「合并预览」
      const [showDeleted, setShowDeleted] = React.useState(false)
      const [selfDraft, setSelfDraft] = React.useState({}) // 每个会话「它自己叫什么」的草稿
      const [称草稿, set称草稿] = React.useState({}) // 每个会话「记忆里指对方用哪个字」
      const [自草稿, set自草稿] = React.useState({}) // 每个会话「它自称什么」
      const [ownerDraft, setOwnerDraft] = React.useState({}) // 每个会话「怎么称呼对方」的草稿
      const [edit, setEdit] = React.useState(null) // 正在改的那条：{id, text, importance}
      // ⭐ 检索词当场改：{记忆id: 草稿}（模型写的词常常不靠谱，改一次比重新扩一遍快）
      const [改词, set改词] = React.useState({})
      const [pronounAsk, setPronounAsk] = React.useState(null) // 改了称呼，问要不要连旧记忆一起改
      const [imp, setImp] = React.useState(null) // 档案导入：扫描结果 + 勾选状态
      const [impBusy, setImpBusy] = React.useState(false)
      const [impNote, setImpNote] = React.useState(null)
      const [impOpen, setImpOpen] = React.useState(false)
      // 进度放在组件外面（见上面「进度」那段）—— 她切走再回来，进度不该消失 ✓
      const [exp, setExpState] = React.useState(进度.扩词.状态)
      const [expNote, setExpNoteState] = React.useState(进度.扩词.说明)
      const [rf, setRfState] = React.useState(进度.提炼.状态)
      const [rfNote, setRfNoteState] = React.useState(进度.提炼.说明)
      const [复制开, set复制开] = React.useState(false) // 「复制记忆到别的会话」展开没有
      const [复制到, set复制到] = React.useState('') // 复制到哪个会话
      const [搜词, set搜词] = React.useState('') // 记忆列表的检索词
      const setExp = (v) => 改进度('扩词', v, 进度.扩词.说明)
      const setExpNote = (v) => 改进度('扩词', 进度.扩词.状态, v)
      const setRf = (v) => 改进度('提炼', v, 进度.提炼.说明)
      const setRfNote = (v) => 改进度('提炼', 进度.提炼.状态, v)
      const [画全部, set画全部] = React.useState(false) // 记忆列表要不要一次画完（默认只画前 200）
      const [看记忆, set看记忆] = React.useState(false) // 记忆列表展开没有（默认折叠，不然把按钮顶到很下面）
      // ⭐⭐ 2026-12-09（主人定的）：**按层看记忆** —— 会话 / 区域 / 全局。
      //   原来这里挤着「看：全部 / 日期 / 补日期 / 补标不淡 / 同一件事只留最新…」；
      //   一次性的维护键收进了「维护」折叠，主位只留三个层。
      //   '' = 全部层（不筛）；'会话' / '区域' / '全局' = 只看那一层。
      const [看层, set看层] = React.useState('')
      const [维护展开, set维护展开] = React.useState(false)
      // ⭐ 2026-09-22（她要的）：长期事实那个「收理的文件夹」展开没有（**默认收着**）
      const [看事实, set看事实] = React.useState(false)
      // ⭐ 2026-09-22：参数那一坨默认收起来（它调一次就不动）
      const [看参数, set看参数] = React.useState(false)
      // ⭐⭐ 2026-09-22（反馈：「查重我们是不是还没找到按钮」）：
      //   去重一直有，但都是**自动**的（召回时、导入时）—— **库里已有的重复没人管** ✗
      //   这里补一个手动查重：列出来、挑、才合 ✓
      const [查重, set查重] = React.useState(null) // 查重结果：{组, 真重复组数, 汇总组数, 能少}
      const [查重选, set查重选] = React.useState({}) // 第几组 → 留哪条的 id
      // ⭐⭐ 2026-09-23（她真被坑过一次）：**哪几组要合**。
      //   原来「按我选的合」是**把每一组都合掉** —— 而每组默认都选中了，
      //   于是一点就把「汇总+明细」那 105 组也合了，**123 条记忆没了**（回收站还被清空）✗
      //   → 改成：**「汇总+明细」默认不参与**，要合得一组一组自己勾 ✓
      const [查重合, set查重合] = React.useState({}) // 第几组 → 要不要合
      const [查重开, set查重开] = React.useState(false) // 面板展开没有
      // ⭐⭐ 2026-09-22（她要的）：**批量删除**，但**必须二次确认** ✓
      //   原话：「再出一个批量删除，但还是需要 2 次确认的」
      //   ① 勾选（每条行首一个框）② 点「批量删」→ 出一个确认条 ③ 点「确定删」才真删
      //   删掉的是**收进「已删」**（不是销毁），能找回来 ✓
      const [选中, set选中] = React.useState({}) // 勾了哪些 id
      const [批删问, set批删问] = React.useState(false) // 二次确认条出来了没
      // ⭐ 2026-09-22（反馈「回收站还没有批量删除，就批量清空」）：
      //   「已删掉的」那一栏原来只有「一条条清」和「全清空」→ 补一个**批量清掉** ✓
      //   ⚠ 这个是**真销毁**（不是收起来）→ 界面必须问两遍 ✓
      const [选中清, set选中清] = React.useState({}) // 「已删」里勾了哪些
      const [删搜, set删搜] = React.useState('') // 「已删记忆」那一栏自己的搜索框（2026-12-09）
      const [删全部, set删全部] = React.useState(false) // 「已删记忆」要不要一次画完（2026-12-09：超过 200 条也分页）
      const [showSuperseded, setShowSuperseded] = React.useState(false) // 「已被取代」那一栏默认收起（2026-12-09：跟另外两栏一致）
      const [取代搜, set取代搜] = React.useState('') // 「已被取代」那一栏自己的搜索框（2026-12-09）
      const [取代全部, set取代全部] = React.useState(false) // 「已被取代」要不要一次画完（2026-12-09：超过 200 条也分页）
      const [批清问, set批清问] = React.useState(false)
      // ⭐⭐ 2026-09-23（反馈「这里没有批量找回呀」）：批量找回的确认
      const [批回问, set批回问] = React.useState(false)
      const [mdl, setMdl] = React.useState(null) // DSH 里有哪些模型可选
      // ⭐⭐ 2026-09-22（她的第十件）：**从会话生成档案** —— 给别人用的功能
      //   用户导入自己的会话 → 模型读一遍 → 出一份档案 → 再走「从旧档案导入」变成条目
      //   ⚠ 四步分开，因为**第三步调模型、花钱**，得一批一批停下来看 ✓
      const [生成开, set生成开] = React.useState(false) // 面板展开没有
      // ⭐ 2026-11-04：停用后面板不开了，改成一个**贴在按钮下面**的小提示（不进 notes，免得看不见）
      const [星汐提示, set星汐提示] = React.useState(false)
      const [生成会话, set生成会话] = React.useState(null) // 这个工作区有哪些会话
      const [生成选, set生成选] = React.useState({}) // 勾了哪几个
      const [生成计划, set生成计划] = React.useState(null) // 算出来的：几批、多少字、多少 token
      const [生成条目, set生成条目] = React.useState([]) // 攒下来的条目
      const [生成进度, set生成进度] = React.useState(null) // {批号, 批数, 在跑, 模型}
      const [生成档, set生成档] = React.useState(null) // 存好了：{存到, 条数, 预览}
      const [生成备, set生成备] = React.useState(null) // 给模型用的备用模型（可选）
      const [生成诊断, set生成诊断] = React.useState(null) // 列表跟 DSH 对不上时，看这几个数
      // ⭐⭐ 2026-09-22（反馈：「点存档案的地方应该自定义」）：
      //   原来存到哪儿是我**写死的**（`.dsh\生成的档案.md`）✗ → 能打、能选 ✓
      const [生成存到, set生成存到] = React.useState('')
      const [生成目录列, set生成目录列] = React.useState(null) // 文件夹选择器的列表
      const [生成选目录, set生成选目录] = React.useState(false)
      const [impDir, setImpDir] = React.useState(null) // 档案目录草稿
      const [impNames, setImpNames] = React.useState(null) // 「指她的名字」草稿
      const [impDirs, setImpDirs] = React.useState(null) // 文件夹选择器的列表
      const [找名字, set找名字] = React.useState(null) // 自动找出来的称呼候选
      const [看原文, set看原文] = React.useState({}) // 哪几条在对照「提炼前」的原文
      // ---- 2026-09-21 新加：后台手动加一条记忆 ----
      const [加内容, set加内容] = React.useState('')
      const [加时间, set加时间] = React.useState('') // 留空 = 现在
      const [加重要, set加重要] = React.useState('0.5') // 三档是快捷，也能自己填
      const [加词, set加词] = React.useState('') // 关键词，空格分开
      const [加在谁, set加在谁] = React.useState('') // 加到哪个会话（默认第一个开着的，没有就第一个）
      const [加结果, set加结果] = React.useState(null) // { ok, 文字 }
      const [加展开, set加展开] = React.useState(false)

      // 「指她的名字」那一格：读出来、点一下加/减 ✓
      const 名字串 = () => (impNames !== null ? impNames : (imp.data && imp.data.用户名字 ? imp.data.用户名字 : []).join(','))
      const 名字们 = () => 名字串().split(/[,，]/).map((x) => x.trim()).filter(Boolean)
      const 已选名字 = (n) => 名字们().indexOf(n) >= 0
      const 点名字 = (n) => {
        const 有 = 名字们()
        const i = 有.indexOf(n)
        if (i >= 0) 有.splice(i, 1)
        else 有.push(n)
        setImpNames(有.join(','))
      }
      // 「这个不是名字」—— 昵称、旧事里的称呼…… 标了就存起来，以后不再出现、也不会被换掉 ✓
      const 标掉名字 = (n) => {
        const 现有 = 找名字 && Array.isArray(找名字.不是名字) ? 找名字.不是名字.slice() : []
        if (现有.indexOf(n) < 0) 现有.push(n)
        post('/names', { notNames: 现有 })
          .then(() => post('/names/scan', { session: open, dir: 现在目录 }))
          .then((r) => {
            set找名字(r)
            const 剩 = 名字们().filter((x) => x !== n)
            setImpNames(剩.join(','))
          })
          .catch((e) => setExpNote('标不了：' + String((e && e.message) || e)))
      }

      // 一个候选名字块：点名字=加/减，点 ✕ = 标成「不是名字」✓
      const 一个名字块 = (x, 淡) =>
        React.createElement(
          'span',
          {
            key: x.name,
            style: Object.assign({}, S.btn, {
              cursor: 'pointer',
              opacity: 淡 ? 0.7 : 1,
              color: 已选名字(x.name) ? '#8fd0a0' : 'inherit',
            }),
          },
          React.createElement('span', { onClick: () => 点名字(x.name) }, (已选名字(x.name) ? '✓ ' : '') + x.name + ' ' + x.n),
          React.createElement(
            'span',
            {
              style: Object.assign({}, S.dim, { marginLeft: 5, cursor: 'pointer' }),
              title: '不是名字（昵称、旧事里的称呼…）—— 标了就再也不出现，也不会被换掉',
              onClick: (e) => {
                if (e && e.stopPropagation) e.stopPropagation()
                标掉名字(x.name)
              },
            },
            '✕',
          ),
        )

      const load = React.useCallback(() => {
        get('/list')
          .then((x) => {
            setD(x)
            if (x && x.policy) setParams(Object.assign({}, x.policy))
            setErr(null)
          })
          .catch((e) => setErr(String((e && e.message) || e)))
      }, [])

      React.useEffect(() => {
        load()
      }, [load])

      // ---- 2026-09-21 新加：手动加一条（提交）----
      // 加到哪个会话：她选的；没选就挑第一个开着的，都没有就第一个
      // ⭐ 1.2.8（issue #8「手动加的记忆跑到别的会话去了」）：
      //   以前没选就**默默挑第一个开着的会话** —— 两个都开着时，她打开的是 B，记忆却加到了 A。
      //   现在优先用「你正打开的这个会话」，再退回第一个开着的。
      const 加哪个会话 = React.useCallback(() => {
        if (加在谁) return 加在谁
        if (open) return String(open)
        const 列 = (d && d.sessions) || []
        const 开着的 = 列.find((x) => x.enabled)
        return (开着的 || 列[0] || {}).id || ''
      }, [加在谁, open, d])

      const 提交一条 = React.useCallback(() => {
        const 内容 = 加内容.trim()
        if (!内容) {
          set加结果({ ok: false, 文字: '内容不能空' })
          return
        }
        const 会话 = 加哪个会话()
        if (!会话) {
          set加结果({ ok: false, 文字: '没有会话可加' })
          return
        }
        const 重要 = Number(加重要)
        set加结果({ ok: true, 文字: '加着呢…' })
        post('/add', {
          session: 会话,
          text: 内容,
          at: 加时间.trim(),
          importance: Number.isFinite(重要) ? 重要 : 0.5,
          tags: 加词.trim() ? 加词.trim().split(/[\s,，、]+/).filter(Boolean) : [],
        })
          .then((r) => {
            if (r && r.ok) {
              set加结果({ ok: true, 文字: '加上了 ✓（这个会话现在 ' + r.count + ' 条）' })
              set加内容('')
              set加时间('')
              set加词('')
              load()
            } else {
              set加结果({ ok: false, 文字: (r && (r.error || r.message)) || '没加上' })
            }
          })
          .catch((e) => set加结果({ ok: false, 文字: String((e && e.message) || e) }))
      }, [加内容, 加时间, 加重要, 加词, 加哪个会话, load])

      // 订阅外面那个「进度」—— 切走再回来也看得到还在跑 ✓
      React.useEffect(() => {
        const 同步 = () => {
          setExpState(进度.扩词.状态)
          setExpNoteState(进度.扩词.说明)
          setRfState(进度.提炼.状态)
          setRfNoteState(进度.提炼.说明)
        }
        进度.订阅.add(同步)
        同步()
        return () => {
          进度.订阅.delete(同步)
        }
      }, [])

      // 切回这个页面就重读一遍 —— 不然得手动按「刷新」才看得到别处刚发生的变化 ✓
      // ⚠ 但一定要**限流**：库里有 800 多条的时候，/list 要吐 1 MB 左右，
      //   每次切窗口都重读 + 重画一遍，整个页面（连带别的插件面板）都会卡住 ✗
      React.useEffect(() => {
        if (typeof window === 'undefined' || !window.addEventListener) return
        let 上次 = 0
        const 回来就重读 = () => {
          if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
          if ((进度.扩词.状态 && 进度.扩词.状态.running) || (进度.提炼.状态 && 进度.提炼.状态.running)) return // 正跑着提炼/扩词，别抢
          const 现在 = Date.now()
          if (现在 - 上次 < 10000) return // 10 秒内只读一次
          上次 = 现在
          load()
        }
        window.addEventListener('focus', 回来就重读)
        document.addEventListener('visibilitychange', 回来就重读)
        return () => {
          window.removeEventListener('focus', 回来就重读)
          document.removeEventListener('visibilitychange', 回来就重读)
        }
      }, [load])

      if (err) return React.createElement('div', { style: S.wrap }, React.createElement('div', { style: S.drop }, '出错了：' + err))
      if (!d || !params) return React.createElement('div', { style: S.wrap }, '加载中…')

      const now = Date.now()

      // ---- 第二级：某个会话的详情 ----
      // ⭐ 1.4.8（issue #26）：合并预览抽成一个函数 —— 以前它只写在「会话详情」那个
      //   `if (open) return …` 分支里，可触发它的按钮在主面板，于是没展开会话时永远渲染不出来，
      //   看着就是「点了没反应」（试算其实成功了）。现在主面板和详情都能用同一个状态。
      const 合并预览 = () =>
        并入 && 并入.length
          ? React.createElement(
              'div',
              { style: S.askBox },
              React.createElement(
                'div',
                { style: { flex: 1 } },
                '切成「按工作区」要把这些会话的记忆并成一份：',
                React.createElement(
                  'div',
                  { style: Object.assign({}, S.dim, { fontSize: 12, marginTop: 4, lineHeight: 1.7 }) },
                  并入.map((r) =>
                    '· ' + r.叫什么 + '：' + r.会话数 + ' 间会话，共 ' + r.合计 + ' 条' +
                    (r.去重 ? '（' + r.去重 + ' 条重复，并完 ' + r.并完 + ' 条）' : ''),
                  ).join(String.fromCharCode(10)),
                ),
                React.createElement(
                  'div',
                  { style: Object.assign({}, S.dim, { fontSize: 11, marginTop: 4 }) },
                  '归档的会话不会并进来。旧库都留着 —— 想退回「按会话」随时能退。',
                ),
              ),
              React.createElement(
                'button',
                {
                  style: S.btnDanger,
                  disabled: busy,
                  onClick: () => {
                    setBusy(true)
                    post('/merge-workspace', { 试算: false })
                      .then((r) => {
                        // 2026-12-15（GPT 复核 #03）：合并失败就别切模式 ——
                        //   原来不管 ok 都直接 post('/mode')，失败时把会话列表切成空的（原会话文件还在）。
                        if (!r || r.ok === false) {
                          setBusy(false)
                          setNotes([(r && (r.message || r.error)) || '合并失败'])
                          return null
                        }
                        return post('/mode', { 模式: 'workspace' })
                          .then((m) => {
                            if (!m || m.ok === false) {
                              setBusy(false)
                              setNotes([(m && (m.message || m.error)) || '切模式失败'])
                              return null
                            }
                            setBusy(false); set并入(null); load()
                            return null
                          })
                      })
                      .catch((e) => { setBusy(false); setNotes(['合并失败：' + ((e && e.message) || e)]) })
                  },
                },
                busy ? '并着呢…' : '并进来',
              ),
              React.createElement('button', { style: S.btn, onClick: () => set并入(null) }, '算了'),
            )
          : null

      if (open) {
        const s = (d.sessions || []).find((x) => x.id === open)
        if (!s) return React.createElement('div', { style: S.wrap }, 强制 ? '这个会话还没有记忆（在对话里让她记一条，或换个会话）' : '找不到这个会话')
        const tr = (s.traces || []).slice(-1)[0]
        // 2026-12-14（外部复核第二轮）：**单条删除 / 找回也要看返回值、也要给提示。**
        //   以前 `.then(() => { setConfirm(null); load() })` —— 接口回 ok:false（比如「没删干净：
        //   全局.json 被占着」）也当成功，界面一点提示都没有；找回来的那条如果还勾着，
        //   「批量清掉(N)」的 N 也还是旧的（实际只会清掉 1 条）。现在：失败就把后端的话显示出来，
        //   找回成功就把它的勾去掉。
        const 删 = (id, action) =>
          post('/delete', { session: open, id, action })
            .then((r) => {
              setConfirm(null)
              if (!r || r.ok === false) {
                const 头 = action === 'restore' ? '找回失败：' : action === 'purge' ? '彻底清掉失败：' : '没删成：'
                setNotes([头 + ((r && (r.message || r.error)) || '？')])
                load()
                return
              }
              if (action === 'restore' || action === 'purge') {
                set选中清((旧) => {
                  if (!旧 || !旧[id]) return 旧
                  const 新 = Object.assign({}, 旧)
                  delete 新[id]
                  return 新
                })
              } else {
                // 2026-12-15（GPT 复核 #03）：收起来成功就把这一条的勾去掉 ——
                //   不然删完「批量删（N）」还在，N 是已经不在列表里的旧数。
                set选中((旧) => {
                  if (!旧 || !旧[id]) return 旧
                  const 新 = Object.assign({}, 旧)
                  delete 新[id]
                  return 新
                })
              }
              setNotes(['✓ ' + ((r && r.message) || '好了')])
              load()
            })
            .catch((e) => {
              setConfirm(null)
              setNotes(['没成：' + String((e && e.message) || e)])
            })
        // /* layer-ui 2026-12-03 */
        // 换层：点一下在 会话 → 区域 → 全局 之间轮
        const 换层 = (id, 当前) => {
          const 下一 = 当前 === '会话' ? '区域' : 当前 === '区域' ? '全局' : '会话'
          setBusy(true)
          post('/layer', { session: open, id: id, layer: 下一 })
            .then((r) => {
              setBusy(false)
              if (!r || !r.ok) { setNotes(['换层没成：' + ((r && r.error) || '？')]); return }
              setNotes(['✓ ' + (r.message || '换好了')])
              load()
            })
            .catch((e) => { setBusy(false); setNotes(['换层没成：' + String((e && e.message) || e)]) })
        }
        // ⭐⭐ 2026-09-23（反馈「过期条目没标作废」）：
        //   撤销「已被取代」—— 标错了、或者状态又变回来了 ✓
        //   （不删任何东西，只把那面小旗子摘掉，摘完它又能被想起来）
        const 撤销作废 = (id) => {
          setBusy(true)
          post('/delete', { session: open, action: 'unsupersede', id: id })
            .then((r) => {
              setBusy(false)
              if (!r || !r.ok) {
                setNotes(['撤销失败：' + ((r && r.message) || '？')])
                return
              }
              setNotes(['✓ ' + r.message])
              load()
            })
            .catch((e) => {
              setBusy(false)
              setNotes(['撤销失败：' + ((e && e.message) || e)])
            })
        }
        // 提炼改坏了 —— 退回原文（单条 / 全部）✓
        const 退原文 = (id) =>
          post('/refine/undo', id === '*' ? { session: open, all: true } : { session: open, id: id })
            .then((r) => {
              setConfirm(null)
              setExpNote('✓ 退回了 ' + ((r && r.退了) || 0) + ' 条原文')
              load()
            })
            .catch((e) => setExpNote('退不回：' + String((e && e.message) || e)))
        // 把这一份记忆复制到别的会话（新对话没有上下文，测起来最干净）✓
        const 复制过去 = () =>
          post('/copy-to', { session: open, to: 复制到 })
            .then((r) => {
              setConfirm(null)
              const 尾巴 = []
              if (r && r.复制了) 尾巴.push('新加 ' + r.复制了 + ' 条')
              else 尾巴.push('一条也没加')
              if (r && r.重复) 尾巴.push('重复跳过 ' + r.重复 + ' 条')
              if (r && r.保留) 尾巴.push('那边原有的 ' + r.保留 + ' 条都留着')
              setExpNote(r && r.ok ? '✓ ' + 尾巴.join('，') + '；那个会话的开关也开了' : '✗ ' + ((r && r.message) || '？'))
              load()
            })
            .catch((e) => setExpNote('✗ ' + String((e && e.message) || e)))

        // 二次确认条（点「删」之后才出现，手滑不了）
        const 确认条 = (text, okLabel, action, id) =>
          React.createElement(
            'div',
            { style: S.confirm },
            React.createElement('span', { style: { flex: 1, minWidth: 0, overflowWrap: 'anywhere' } }, text),
            React.createElement('button', { style: S.btnDanger, onClick: () => 删(id, action) }, okLabel),
            React.createElement('button', { style: S.btn, onClick: () => setConfirm(null) }, '算了'),
          )

        // 改一条：文本框 + 重要度 + 存 / 算了
        // 检索词：空格 / 逗号 / 顿号分开，最多 12 个
        const 拆词 = (文) =>
          String(文 || '')
            .split(/[\s,，、]+/)
            .map((x) => x.trim())
            .filter(Boolean)
            .slice(0, 12)

        // 小按钮长相：跟文字分开，别让人以为它是检索词里的一个字
        const 词按钮 = {
          flex: 'none',
          fontSize: 11,
          padding: '1px 8px',
          borderRadius: 10,
          border: '1px solid rgba(122,170,220,.55)',
          color: '#7aaadc',
          cursor: 'pointer',
          whiteSpace: 'nowrap',
        }

        const 改一条 = (m) =>
          React.createElement(
            'div',
            { style: S.editBox },
            React.createElement('textarea', {
              style: S.area,
              rows: 3,
              value: edit.text,
              onChange: (e) => setEdit(Object.assign({}, edit, { text: e.target.value })),
            }),
            React.createElement(
              'div',
              { style: { display: 'flex', gap: 8, alignItems: 'center', marginTop: 6 } },
              React.createElement('span', { style: S.dim }, '重要度'),
              React.createElement(
                'select',
                {
                  style: S.inp,
                  value: String(edit.importance),
                  onChange: (e) => setEdit(Object.assign({}, edit, { importance: Number(e.target.value) })),
                },
                React.createElement('option', { value: '0' }, '随口提过'),
                React.createElement('option', { value: '0.5' }, '比较重要'),
                React.createElement('option', { value: '1' }, '非常重要（会变成「一直」记得）'),
              ),
              React.createElement('span', { style: Object.assign({}, S.dim, { flex: 1, fontSize: 12 }) }, '改之前会自动备份 ✓'),
              React.createElement(
                'button',
                {
                  style: S.btn,
                  disabled: !String(edit.text || '').trim(),
                  onClick: () =>
                    post('/edit', {
                      session: open,
                      id: m.id,
                      text: edit.text,
                      importance: edit.importance,
                      related: 拆词(edit.related !== undefined ? edit.related : (Array.isArray(m.related) ? m.related.join(' ') : '')),
                    }).then(() => {
                      setEdit(null)
                      load()
                    }),
                },
                '保存修改',
              ),
              React.createElement('button', { style: S.btn, onClick: () => setEdit(null) }, '算了'),
            ),
            // ⭐ 1.5.4：改正文这个框里也一起给了检索词 —— 以前只能改正文，
            //   想改检索词得再去点下面那行，容易找不到
            React.createElement(
              'div',
              { style: { display: 'flex', gap: 8, alignItems: 'center', marginTop: 6 } },
              React.createElement('span', { style: { flex: 'none', ...S.dim } }, '检索词'),
              React.createElement('input', {
                style: Object.assign({}, S.inp, { flex: 1 }),
                placeholder: '空格或逗号分开，最多 12 个',
                value: edit.related !== undefined ? edit.related : (Array.isArray(m.related) ? m.related.join(' ') : ''),
                onChange: (e) => setEdit(Object.assign({}, edit, { related: e.target.value })),
              }),
              React.createElement('span', { style: Object.assign({}, S.dim, { fontSize: 12, flex: 'none' }) }, '以后她说这些词就能捞到这条'),
            ),
          )

        // ⭐ 检索词能当场改：模型写的词经常不靠谱，改一次比重新扩一遍快，也不动正文
        const 存检索词 = (m, 文本) => {
          const 词 = 拆词(文本)
          post('/edit', {
            session: open,
            id: m.id,
            text: m.text,
            importance: typeof m.importance === 'number' ? m.importance : 0.5,
            related: 词,
          }).then(() => {
            const 新 = Object.assign({}, 改词)
            delete 新[m.id]
            set改词(新)
            load()
          })
        }
        const 关掉改词 = (id) => {
          const 新 = Object.assign({}, 改词)
          delete 新[id]
          set改词(新)
        }
        const 检索词行 = (m) => {
          const 在改 = 改词[m.id] !== undefined
          const 有 = Array.isArray(m.related) && m.related.length
          if (在改) {
            return React.createElement(
              'div',
              { style: Object.assign({}, S.dim, { margin: '0 0 6px 104px', fontSize: 11, display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }) },
              React.createElement('span', null, '能搜到它的词：'),
              React.createElement('input', {
                style: Object.assign({}, S.inp, { width: 340, fontSize: 11 }),
                value: 改词[m.id],
                placeholder: '空格或逗号分开，最多 12 个',
                onChange: (e) => set改词(Object.assign({}, 改词, { [m.id]: e.target.value })),
              }),
              React.createElement('span', { style: Object.assign({}, S.link, { fontSize: 11 }), onClick: () => 存检索词(m, 改词[m.id]) }, '存'),
              React.createElement('span', { style: Object.assign({}, S.link, { fontSize: 11 }), onClick: () => 关掉改词(m.id) }, '算了'),
            )
          }
          if (!有) {
            return React.createElement(
              'div',
              { style: Object.assign({}, S.dim, { margin: '0 0 6px 104px', fontSize: 11, display: 'flex', gap: 6, alignItems: 'center' }) },
              React.createElement('span', null, '还没有检索词'),
              React.createElement(
                'span',
                { style: 词按钮, onClick: () => set改词(Object.assign({}, 改词, { [m.id]: '' })) },
                '＋ 加检索词',
              ),
            )
          }
          return React.createElement(
            'div',
            { style: Object.assign({}, S.dim, { margin: '0 0 6px 104px', fontSize: 11, overflowWrap: 'anywhere', wordBreak: 'break-word', display: 'flex', gap: 8, alignItems: 'center' }) },
            React.createElement('span', { style: { flex: 1 } }, '能搜到它的词：' + m.related.join(' ')),
            React.createElement(
              'span',
              { style: 词按钮, onClick: () => set改词(Object.assign({}, 改词, { [m.id]: m.related.join(' ') })) },
              '改检索词',
            ),
          )
        }

        const 一条记忆 = (m) =>
          React.createElement(
            'div',
            // ⚠ 分隔线画在**整条**上（不是里面那个「行」）——
            //   这样下面那几行小字（能搜到它的词 / 讲的是）算在**这一条**里 ✓
            { key: m.id, style: S.条 },
            React.createElement(
              'div',
              { style: S.row },
              // ⭐ 2026-09-22（她要的批量删除）：行首一个勾选框
              React.createElement('input', {
                type: 'checkbox',
                checked: !!选中[m.id],
                title: '勾上它，再点上面的「批量删」',
                onChange: () => set选中(Object.assign({}, 选中, { [m.id]: !选中[m.id] })),
              }),
              React.createElement('div', { style: Object.assign({}, S.dim, { width: 96, flex: 'none' }) }, rel(m.at, now)),
              React.createElement(
                // ⚠⚠ 正文这一格给个**下限**（flexBasis 260 / minWidth 200）✗
                //   光有 flex:1 是不够的：它允许被压到 0，右边牌子一多就成竖条。
                //   有了下限 + 上面那条 flexWrap，装不下时是**牌子换行**，不是正文变窄 ✓
                'div',
                { style: { flex: '1 1 260px', minWidth: 200, overflowWrap: 'anywhere', wordBreak: 'break-word' } },
                m.已被取代
                  ? React.createElement(
                      'div',
                      {},
                      React.createElement(
                        'span',
                        {
                          style: Object.assign({}, S.dim, { textDecoration: 'line-through', opacity: 0.62 }),
                          title: '这条已经过期（' + (m.已被取代.为什么 || '') + '；原因：' + (m.已被取代.原因 || '不详') + '）—— 还留得住、还能被想起来，只是当作「以前是这样」提起',
                        },
                        m.text,
                      ),
                      // ⭐⭐ 2026-12-04：过期的记忆不埋掉 —— 一行写清「后来变成了什么」，
                      //   跟注入里说的是同一件事。
                      React.createElement(
                        'div',
                        { style: Object.assign({}, S.dim, { marginTop: 2, fontSize: 11, opacity: 0.78 }) },
                        '后来：' + (m.已被取代.后来 || '（没记下变成什么）'),
                      ),
                    )
                  : m.text,
              ),
              // ⭐⭐ 2026-09-23（反馈「过期条目没标作废」）：
              //   标了「已被取代」的，行里直接挂一个「已被取代」的牌子 + 一个撤销口 ✓
              m.已被取代
                ? React.createElement(
                    'div',
                    {
                      style: { flex: 'none', fontSize: 11, marginRight: 10, padding: '1px 6px', borderRadius: 8, background: 'rgba(224,176,112,.18)', color: '#e0b070', whiteSpace: 'nowrap' },
                      title: (m.已被取代.为什么 || '') + '（' + rel(m.已被取代.作废于, now) + '）—— 它还会被想起来，但只作旧事提起；东西留着、能恢复',
                    },
                    '已过期',
                  )
                : null,
              m.已被取代
                ? React.createElement(
                    'div',
                    {
                      style: Object.assign({}, S.link, { flex: 'none', fontSize: 12, marginRight: 10 }),
                      title: '撤销「已过期」—— 它又变回现在的事实了（标错了 / 状态又变回来了）',
                      onClick: () => 撤销作废(m.id),
                    },
                    '恢复',
                  )
                : null,
              // ⭐⭐ 2026-09-23：**事实键** —— ⚠ 不挂在行里，改挂到下面那行小字 ✓
              //   行里每多一个固定宽的牌子，正文就被挤窄一分；
              //   键本来就是「附注」性质，跟「能搜到它的词」放一起正合适（见下面那条）
              React.createElement(
                'div',
                { style: Object.assign({}, S.dim, { width: 58, flex: 'none', fontSize: 12 }), title: '鲜活度：越近就越鲜活，只影响排序。长期事实本来就不淡；没记时间的不知道是什么时候的事' },
                // ⭐⭐ 2026-09-22（反馈：「没标时间的还是鲜活 100%」）：
                //   光显示百分比会骗人 —— 长期事实本来就不淡，写「100%」像在说「刚发生」✗
                //   → 长期事实写「**不淡**」✓
                //   ⭐ 2026-09-22 再改（发现流水账来问）：**没记时间的也会淡了**
                //     （从「记下来的那天」开始算）→ 它们照常显示百分比 ✓
                //     （原来显示「没记时间」，那是我上一版判错了 —— 它们并不是不淡）
                m.freshKind === 'fact' ? '不淡'
                  : typeof m.activation === 'number' && isFinite(m.activation) ? '鲜活 ' + Math.round(m.activation * 100) + '%' : '—',
              ),
              React.createElement('div', { style: Object.assign({}, S.dim, { width: 62, flex: 'none' }) }, impName(m.importance)),
              m.textBefore
                ? React.createElement(
                    'div',
                    {
                      style: Object.assign({}, S.link, { flex: 'none', fontSize: 12, marginRight: 10 }),
                      title: '看看提炼之前长什么样',
                      onClick: () => set看原文(Object.assign({}, 看原文, { [m.id]: !看原文[m.id] })),
                    },
                    看原文[m.id] ? '收起' : '原文',
                  )
                : null,
              m.textBefore
                ? React.createElement(
                    'div',
                    {
                      style: Object.assign({}, S.link, { flex: 'none', fontSize: 12, marginRight: 10, color: '#e0b070' }),
                      title: '把这条退回提炼前的原文（退回后可以再提炼一遍）',
                      onClick: () => setConfirm({ id: m.id, kind: 'refineundo' }),
                    },
                    '退回',
                  )
                : null,
              // /* layer-ui 2026-12-03 */ 层标：点一下 会话 → 区域 → 全局 → 会话
              React.createElement(
                'div',
                {
                  style: {
                    flex: 'none', fontSize: 11, marginRight: 10, padding: '1px 6px', borderRadius: 8, cursor: 'pointer', whiteSpace: 'nowrap',
                    background: m.层 === '全局' ? 'rgba(224,176,112,.18)' : m.层 === '区域' ? 'rgba(112,184,224,.16)' : 'rgba(140,140,140,.12)',
                    color: m.层 === '全局' ? '#e0b070' : m.层 === '区域' ? '#7fb3e0' : '#9a9a9a',
                  },
                  title: '点一下换一层：会话 → 区域 → 全局 → 会话。全局 = 任何会话都想得起来；区域 = 同一个工作区共用；会话 = 只在这里',
                  onClick: () => 换层(m.id, m.层 || '会话'),
                },
                m.层 || '会话',
              ),
              React.createElement(
                'div',
                { style: Object.assign({}, S.link, { flex: 'none', fontSize: 12, marginRight: 10 }), onClick: () => setEdit({ id: m.id, text: m.text, importance: typeof m.importance === 'number' ? m.importance : 0.5 }) },
                '改',
              ),
              React.createElement('div', { style: Object.assign({}, S.link, { flex: 'none', fontSize: 12 }), onClick: () => setConfirm({ id: m.id, kind: 'delete' }) }, '删'),
            ),
            edit && edit.id === m.id ? 改一条(m) : null,
            confirm && confirm.id === m.id && confirm.kind === 'refineundo'
              ? React.createElement(
                  'div',
                  { style: S.confirm },
                  React.createElement('span', { style: { flex: 1 } }, '把这条退回提炼前的原文？退回后它会变回「还没提炼」。'),
                  React.createElement('button', { style: S.btn, onClick: () => 退原文(m.id) }, '退回'),
                  React.createElement('button', { style: S.btn, onClick: () => setConfirm(null) }, '算了'),
                )
              : null,
            m.textBefore && 看原文[m.id]
              ? React.createElement(
                  'div',
                  {
                    style: Object.assign({}, S.dim, {
                      margin: '0 0 6px 104px',
                      fontSize: 12,
                      whiteSpace: 'pre-wrap',
                      // ⚠ pre-wrap 只在空格/换行处断，长串（网址、长英文）照样横向撑破面板 —— 得补这两条
                      overflowWrap: 'anywhere',
                      wordBreak: 'break-word',
                      borderLeft: '2px solid rgba(224,176,112,.5)',
                      paddingLeft: 8,
                    }),
                  },
                  '提炼前：' + m.textBefore,
                )
              : null,
            检索词行(m),
            // ⭐⭐ 2026-09-23：**「这条讲的是哪件事」** —— 挂在这儿（第二行小字），不占行里的宽度 ✓
            //   ⚠⚠ 别用「事实键」这种我自己造的词 ——
            //     她说了「让人看不懂，写通俗一点的」✗
            m.事实键
              ? React.createElement(
                  'div',
                  { style: { margin: '0 0 6px 104px', fontSize: 11, overflowWrap: 'anywhere', wordBreak: 'break-word' } },
                  React.createElement('span', { style: S.dim }, '讲的是：'),
                  React.createElement(
                    'span',
                    {
                      style: { padding: '1px 6px', borderRadius: 8, background: 'rgba(120,170,220,.16)', color: '#7aaadc', whiteSpace: 'nowrap' },
                      title:
                        '这条讲的是「' + m.事实键 + '」这件事。' +
                        '讲同一件事的记忆只留最新那条 —— 旧的收起来了（还能恢复）',
                    },
                    m.事实键,
                  ),
                )
              : null,
            confirm && confirm.id === m.id && confirm.kind === 'delete'
              ? 确认条('把这条收起来？它会进「已删记忆」，还能找回来。', '收起来', 'delete', m.id)
              : null,
          )

        const 已删 = s.deleted || []
        // 2026-12-09（主人提的）：「已删记忆」也有自己的搜索框了 —— 只筛显示的，不影响「清空」的清全部。
        const 删搜词 = 删搜.trim().toLowerCase()
        const 已删看 = 删搜词
          ? 已删.filter((m) => String((m && m.text) || '').toLowerCase().includes(删搜词))
          : 已删
        // ⭐⭐ 2026-09-24（她说的「那已被取代应该回回收站呀」）：
        //   被取代的**从主列表挪走**，收进「已删掉的」那一栏 ✓
        //   理由：它们已经不再被注入了，跟「收起来的」是一个性质，
        //         摆在主列表里只是占地方（还会挂个牌子把正文挤窄）
        //
        //   ⚠⚠ 但**不许挪进 `s.deleted`** —— 那是「她亲手删的」那一栏，
        //     「批量清掉」「把已删掉的清空」会**真销毁**它们 ✗
        //     被取代的是**自动标的**（几百条一起），
        //     不该被那两个按钮连坐销毁 —— 那正是丢 157 条那次的教训 ✗✗
        //   → 所以：**显示上**收进回收站，**数据上**还留在 memories 里，
        //     只是带一个「已被取代」的旗子 ✓
        const 被取代的 = (s.memories || []).filter((m) => m.已被取代)
        // 2026-12-09（主人提的）：「已被取代」也有自己的搜索框了 —— 只筛显示的。
        const 取代词 = 取代搜.trim().toLowerCase()
        const 取代看 = 取代词
          ? 被取代的.filter((m) => String((m && m.text) || '').toLowerCase().includes(取代词))
          : 被取代的
        const 活着的 = (s.memories || []).filter((m) => !m.已被取代)

        // ---- 记忆列表的检索（几百条的时候靠翻是翻不到的）----
        // 正文、提炼前的原文、检索词、来源、id 都能搜 ✓
        const 关键字 = 搜词.trim().toLowerCase()
        const 搜过 = 关键字
          ? 活着的.filter((m) => {
              const 包 = (x) => String(x || '').toLowerCase().indexOf(关键字) >= 0
              return (
                包(m.text) ||
                包(m.textBefore) ||
                包(m.source) ||
                包(m.id) ||
                (Array.isArray(m.related) && 包(m.related.join(' ')))
              )
            })
          : 活着的

        // ⭐ 2026-09-24（反馈）：**把「记了时间的」和「没记时间的」分开** ✓
        //   上一版它们混在一个列表里 —— 188 条有日期的排在上面，下面 662 条没日期的
        //   挤成「中间一坨」，看着就像排序坏了。原话：
        //   「还有中间没有记日期的，全卡在中间一坨了……不然的话记和没记的就全混在一起了，
        //     这个排序就没办法用了」
        //   她要**自己切** → 三种视图轮着切 ✓
        const 有时间 = (m) => !!m.at
        // ⭐⭐ 2026-09-22（她要的）：**「永远不淡」单独收成一栏** ✓
        //   原话：「改了就会归纳到那个永远不会淡的那一行里去了，就是那一行，
        //              我们是**单独做一个收理的文件夹一样**的，不然的话那些就不需要露在外面」
        //   ⭐ 又说：「**外面都是会淡的，里面才是不会淡的**，就不用管里面了」
        //   ⚠⚠ 2026-09-22 再改（发现两条流水账被误标）：
        //     **「不会淡」的只有一类：长期事实** ✓
        //     上一版我拿「鲜活度是不是钉住的」当判据 —— 那是**算分的副作用**，不是语义 ✗
        //     结果把 394 条**没抠到日期的流水账**错收进「不会淡的」里 ✗✗
        //     （一眼就看出不对）
        //     没记时间的现在**也会淡**（从「记下来的那天」开始算）→ 算「会淡的」✓
        const 不会淡 = (m) => m.category === 'stable_profile'
        // ⭐⭐ 2026-12-09：按层筛（会话 / 区域 / 全局）。没标层的算「会话」层 ✓
        const 过滤后 = 看层 ? 搜过.filter((m) => (m.层 || '会话') === 看层) : 搜过

        // ⭐ 排好序再画 —— 按**最左边那一列的日期**排 ✗✗
        //   上一版写的是 过滤后.slice().reverse()，那是把数组倒过来（谁先记谁在前翻个个儿），
        //   **根本没看日期**。所以补完日期顺序一点没变 —— 她一眼就看出来了 ✗
        // 这一版：有日期的按日期排，**没日期的排最后**（没日期 = 不知道啥时候的事，
        //   搁在中间会把有日期的顶散）✓
        // ⚠ 「没时间」那个视图里全是没日期的 → 保留类里原来的相对次序（谁先记谁在前），
        //   这样「旧的在前 / 新的在前」切一下还能看出入库先后来 ✓
        const 排序 = (m) => {
          const t = m.at ? new Date(m.at).getTime() : NaN
          return isFinite(t) ? t : null
        }
        const 排好 = 过滤后.slice().sort((a, b) => {
          const ta = 排序(a)
          const tb = 排序(b)
          if (ta === null && tb === null) return 0 // 都没日期：保持原来的相对次序
          if (ta === null) return 1 // 没日期的沉到最后
          if (tb === null) return -1
          return tb - ta // 固定「新的在前」（2026-12-09：日期开关收掉了；只画前 200 条时必须新的在前）
        })
        // 「没时间」那个视图里没有日期可比 —— 想按入库先后翻的时候还得能用 ✓
        const 画这个 = 排好
        const 有时间数 = 活着的.filter(有时间).length
        const 没时间数 = 活着的.length - 有时间数
        // ⭐ 2026-09-22：**不会淡的**单独收一栏（「全部」视图里才拆）
        //   ⭐ 判据 = 鲜活度钉住的那批（长期事实 + 没时间的）——
        //     原话：「外面都是会淡的，里面才是不会淡的」
        //   ⚠ 2026-09-24：口径换成**活着的** —— 被取代的已经收进回收站了，
        //     不该还算在「会淡的/不会淡的」这些数里 ✗
        const 事实总数 = 活着的.filter(不会淡).length
        const 会淡总数 = 活着的.length - 事实总数
        const 全局数 = 活着的.filter((m) => m.层 === '全局').length
        const 区域数 = 活着的.filter((m) => m.层 === '区域').length
        // ⭐ 2026-12-09：没标层的都算「会话」层（跟卡片上那个层标的默认值一致）
        const 会话数 = 活着的.filter((m) => (m.层 || '会话') === '会话').length

        // ⭐ 2026-09-21 晚：补日期 —— 正文里写着日期、当时却没抠出来的
        //   （老版本 抠日期 必须要四位数年份，而档案里写的是「09-17」「8月26日」）
        const 没日期的 = 活着的.filter((m) => !m.at).length
        const 补日期 = () => {
          setConfirm(null)
          setBusy(true)
          post('/backfill-dates', { session: s.id })
            .then((r) => {
              setBusy(false)
              setNotes([
                r && r.补了
                  ? '补了 ' + r.补了 + ' 条日期' + (r.猜的 ? '（其中 ' + r.猜的 + ' 条年份是按最近的算的）' : '') + '，还有 ' + r.还是没 + ' 条正文里真没写日期'
                  : '没有能补的 —— 正文里找不到日期',
              ])
              load()
            })
            .catch((e) => {
              setBusy(false)
              setNotes(['补日期失败：' + ((e && e.message) || e)])
            })
        }

        // ⭐⭐ 2026-09-22（反馈）：**补标「永远不淡」** ——
        //   提炼原来只改重要度、不碰分类（0.7.6 才修好），
        //   所以实测库里 135 条该「永远不淡」的被标成了会淡的（重要的日子就在里面）。
        //   修好提炼只影响以后的，已经记下的那些得**单独补一遍** ✓
        //   一条条问模型太慢 → 一批一批来，界面循环调（照「补日期」的样子）
        //   ⭐⭐ 2026-09-22 晚（反馈：「有好多那种就不该是长期事实的」）：
        //     现在判**所有没判过的**（不只「会淡的」）—— 该升的升、**该降的降** ✓
        const 没判过的 = (s.memories || []).filter((m) => !m.stableChecked).length
        // ⭐ 2026-09-22（她要的批量删除）：勾了几条
        // 2026-12-15（GPT 复核 #03）：只数屏幕上现在看得见的（过滤后）——
        //   删掉 / 搜走的不算，批量删的 N 和提交的 ID 永远对得上。
        const 已选几条 = 过滤后.filter((m) => m && m.id && 选中[m.id]).length
        // ⭐ 2026-09-22：判过几条（用来显示「重判一遍」）
        const 判过的 = (s.memories || []).filter((m) => m.stableChecked).length
        // ⭐ 2026-09-22（回收站的批量清掉）：勾了几条
        // 2026-12-15（GPT 复核 #03）：只数「屏幕上现在看得见的」那些（已删看）——
        //   改搜索词后旧的勾选会被清掉，这里再兜一道，N 和提交的 ID 永远对得上。
        const 已选清几条 = 已删看.filter((m) => m && m.id && 选中清[m.id]).length
        const 补不淡 = (重判) => {
          setConfirm(null)
          setBusy(true)
          let 累计判 = 0
          let 累计升 = 0
          let 累计降 = 0
          let 连着失败 = 0
          let 连着空 = 0
          let 头一趟 = true
          补标进度.在跑 = true
          补标进度.重判 = !!重判
          补标进度.已 = 0
          补标进度.总 = (s.memories || []).length
          补标进度.等 = 0
          const 跑 = () => {
            // ⚠ 重判：只在**第一趟**带这个参数（服务端会把所有「判过」标记清掉再从头判）
            const 体 = { session: s.id, 每批: 20 }
            if (重判 && 头一趟) 体.重判 = true
            头一趟 = false
            post('/backfill-stable', 体)
              .then((r) => {
                if (!r || !r.ok) {
                  // ⚠⚠ 2026-09-22（反馈：跑到一半「模型报错：429 status code (no body)」）：
                  //   限流是**暂时的**，不该直接放弃 —— 等一等再试同一批 ✓
                  //   指数退避：5s → 10s → 20s → 40s → 60s，最多 6 次
                  const 是限流 = /429|rate.?limit|too many|限流|超限/i.test(String((r && r.message) || ''))
                  if (是限流 && 连着失败 < 6) {
                    连着失败++
                    const 等 = Math.min(60000, 5000 * Math.pow(2, 连着失败 - 1))
                    补标进度.等 = Math.round(等 / 1000)
                    setNotes([
                      '⚠ 模型那边限流了（429），等 ' + Math.round(等 / 1000) + ' 秒再试…（第 ' + 连着失败 + ' 次）',
                      '已经判好的都存下来了，不用重头来 ✓',
                    ])
                    setTimeout(跑, 等)
                    return
                  }
                  补标进度.在跑 = false
                  setBusy(false)
                  setNotes([
                    '补标失败：' + ((r && r.message) || '？'),
                    '已经判好的都存下来了 —— 再点一次会接着跑，不会重头来 ✓',
                  ])
                  return
                }
                连着失败 = 0
                补标进度.等 = 0
                累计判 += r.判了 || 0
                累计升 += r.改成不淡 || 0
                累计降 += r.降成会淡 || 0
                补标进度.已 = 累计判
                if (r.共) 补标进度.总 = r.共
                // ⚠⚠ 2026-09-22 修（反馈「他就卡着判着呢」）：
                //   原来这里判「完了没」用的是 `判了 > 0` ——
                //   **一批回 0 条（模型没回东西）就被当成「判完了」直接停** ✗
                //   日志实锤：07:09:21「判了 0 条，还剩 665」之后就没动静了
                //   → 改成看**服务端的 done**；一批回 0 就**接着试下一批** ✓
                //     连着 3 批都空才停（说明模型那边真出问题了），并说清楚
                连着空 = (r.判了 || 0) === 0 ? 连着空 + 1 : 0
                setNotes([
                  '正在判… 已判 ' + 累计判 + ' 条：' + 累计升 + ' 条标成「永远不淡」、' +
                    累计降 + ' 条改成会淡' + (r.done ? '' : '，还剩 ' + r.剩 + ' 条') +
                    (r.判了 === 0 && !r.done ? '　（这批模型没回东西，再试一批）' : ''),
                ])
                // ⚠ 每批之间**慢一点** —— 300ms 太急，容易撞限流（反馈就是 429 挂的）
                if (!r.done) {
                  if (连着空 >= 3) {
                    补标进度.在跑 = false
                    setBusy(false)
                    setNotes([
                      '⚠ 连着 3 批模型都没回东西，先停了（还剩 ' + r.剩 + ' 条）。',
                      '已经判好的都存下来了 —— 再点一次会接着跑，不会重头来 ✓',
                    ])
                    return
                  }
                  setTimeout(跑, 1500)
                } else {
                  补标进度.在跑 = false
                  setBusy(false)
                  setNotes([
                    '✓ 判完了：看了 ' + 累计判 + ' 条 —— ' + 累计升 + ' 条标成「永远不淡」，' +
                      累计降 + ' 条从「永远不淡」改成会淡',
                    '（这一趟把所有还没判过的都过了一遍：该升的升、该降的降）',
                  ])
                  load()
                }
              })
              .catch((e) => {
                补标进度.在跑 = false
                setBusy(false)
                setNotes(['补标失败：' + ((e && e.message) || e), '已经判好的都存下来了 —— 再点一次会接着跑 ✓'])
              })
          }
          跑()
        }

        // ⭐⭐ 2026-09-23（第三步）：**清洗补键** —— 给老记忆补「事实键」✓
        //
        //   为什么单独一步：提炼只影响**以后**导入的；
        //   老库里那些条目是导入时进来的，**本来就没有键** ——
        //   不补的话「同一个 key 只留最新一条」对老数据一点用都没有 ✗
        //
        //   ⚠⚠ **只在设置页点按钮跑，不在对话里跑**（她的死规矩）：
        //     几百条要调几百次模型，挂在对话那一轮上会把那轮卡死。
        //   ⚠ 先「干跑」看一眼，确认了再真洗 —— 这一步要改几百条，别一上来就动库 ✓
        // ⚠ 算「还剩几条要洗」要跟服务端的 `要洗` **同一个口径** ——
        //   洗过的（含判了留空的）不算，不然按钮上的数字永远不消 ✗
        const 没键的 = (s.memories || []).filter((m) => !m.已被取代 && !m.refinedSkip && !m.事实键 && !m.洗键过).length
        // 判了「留空」的那些（洗过、但没键）—— 单独报个数，免得她以为漏了
        const 判留空的 = (s.memories || []).filter((m) => !m.事实键 && m.洗键过).length
        // ⚠⚠ 撤回按钮上的数字要跟**它真能撤的**对得上 ✗
        //   原来用的是「所有带键的」—— 把她自己手工填的也算进去了，
        //   于是按钮写「撤掉这次标的（5）」、真撤只撤掉 2 条，数对不上（她会以为坏了）
        const 可撤的 = (s.memories || []).filter((m) => m.键来源 === '清洗补键' || m.洗键过).length
        const 洗键 = (干跑) => {
          setConfirm(null)
          setBusy(true)
          let 累计洗 = 0
          let 累计给 = 0
          let 累计空 = 0
          let 累计废 = 0
          let 连着失败 = 0
          let 连着空 = 0
          洗键进度.在跑 = true
          洗键进度.干跑 = !!干跑
          洗键进度.已 = 0
          洗键进度.总 = 没键的
          const 跑 = () => {
            // ⚠ 干跑：只跑**一批**就停 —— 让她看几个例子再决定，
            //   不许拿几百次模型调用去"试" ✗
            const 体 = { session: s.id, 每批: 8, 干跑: !!干跑 }
            post('/wash-keys', 体)
              .then((r) => {
                if (!r || !r.ok) {
                  const 是限流 = /429|rate.?limit|too many|限流|超限/i.test(String((r && r.message) || ''))
                  if (是限流 && 连着失败 < 6) {
                    连着失败++
                    const 等 = Math.min(60000, 5000 * Math.pow(2, 连着失败 - 1))
                    setNotes([
                      '⚠ 模型那边限流了（429），等 ' + Math.round(等 / 1000) + ' 秒再试…（第 ' + 连着失败 + ' 次）',
                      '已经补好的都存下来了，不用重头来 ✓',
                    ])
                    setTimeout(跑, 等)
                    return
                  }
                  洗键进度.在跑 = false
                  setBusy(false)
                  setNotes([
                    '清洗失败：' + ((r && r.message) || '？'),
                    '已经补好的都存下来了 —— 再点一次会接着跑，不会重头来 ✓',
                  ])
                  return
                }
                连着失败 = 0
                累计洗 += r.洗了 || 0
                累计给 += r.给了键 || 0
                累计空 += r.留空 || 0
                累计废 += r.作废了 || 0
                洗键进度.已 = 累计洗
                if (r.总数) 洗键进度.总 = 没键的
                // ⚠⚠ 「模型整批没回出东西」才算失败，**不许拿「给了键 === 0」当信号** ✗
                //   模型正常地把一批全判成留空时，给了键也是 0 ——
                //   原来按那个数，连着 3 批就误报「模型没回出键」停下来（实测踩到过）
                连着空 = (r.没回出东西 || 0) >= (r.洗了 || 0) ? 连着空 + 1 : 0
                if (干跑) {
                  // 干跑：把几个例子摆出来，让她看一眼标得对不对 ✓
                  洗键进度.在跑 = false
                  setBusy(false)
                  const 例 = (r.示例 || []).map((x) => '　「' + x.键 + '」　←　' + x.正文)
                  setNotes(
                    [
                      '先试了 ' + (r.洗了 || 0) + ' 条（一个字都没改）：打上标签 ' + (r.给了键 || 0) + ' 条、认为不用打 ' + (r.留空 || 0) + ' 条',
                      '它打出来的标签是这样的（左边是标签，右边是记忆本身）：',
                    ]
                      .concat(例.length ? 例 : ['　（这批它都认为不用打标签）'])
                      .concat(['', '看着行就点「全部开始」；不行就先别动 —— 这一步不做也不影响别的 ✓']),
                  )
                  return
                }
                setNotes([
                  '正在核查… 已过 ' + 累计洗 + ' 条：打上标签 ' + 累计给 + ' 条、认为不用打 ' + 累计空 + ' 条' +
                    (累计废 ? '、顺手收起来 ' + 累计废 + ' 条' : '') +
                    (r.done ? '' : '，还剩 ' + r.剩 + ' 条'),
                ])
                if (!r.done) {
                  if (连着空 >= 3) {
                    洗键进度.在跑 = false
                    setBusy(false)
                    setNotes([
                      '⚠ 连着 3 批模型一个字都没回，先停了（还剩 ' + r.剩 + ' 条）。',
                      '已经标好的都存下来了 —— 再点一次会接着跑 ✓',
                      '（要是它只是说「这批都不用打标签」，那不算出错、会自己往下走）',
                    ])
                    return
                  }
                  setTimeout(跑, 1500)
                } else {
                  洗键进度.在跑 = false
                  setBusy(false)
                  setNotes([
                    '✓ 跑完了：过了 ' + 累计洗 + ' 条 —— 打上标签 ' + 累计给 + ' 条、无需核对 ' + 累计空 + ' 条' +
                      (累计废 ? '，其中 ' + 累计废 + ' 条因为事实相冲被打上「已被取代」（还留着、能恢复）' : ''),
                    '（要退回来就点「回退此次检查并清除标签」）',
                  ])
                  load()
                }
              })
              .catch((e) => {
                洗键进度.在跑 = false
                setBusy(false)
                setNotes(['跑失败了：' + ((e && e.message) || e), '已经标好的都存下来了 —— 再点一次会接着跑 ✓'])
              })
          }
          跑()
        }

        // 整份撤回（把这次自动标的全撤掉、顺手收起来的全放回来）✓
        const 撤销洗键 = () => {
          setConfirm(null)
          setBusy(true)
          post('/wash-keys/undo', { session: s.id })
            .then((r) => {
              setBusy(false)
              if (!r || !r.ok) {
                setNotes(['撤回失败：' + ((r && r.message) || '？')])
                return
              }
              setNotes([
                '✓ 回退完了：清掉 ' + (r.摘了 || 0) + ' 条自动打的标签、放回来 ' + (r.恢复 || 0) + ' 条被取代的',
                '（你自己填的那些没动 —— 这个按钮只管自动打的标签）',
              ])
              load()
            })
            .catch((e) => {
              setBusy(false)
              setNotes(['撤回失败：' + ((e && e.message) || e)])
            })
        }

        // ⭐ 2026-09-22（反馈「回收站还没有批量删除，就批量清空」）：
        //   「已删掉的」那一栏补一个**批量清掉** ✓
        //   ⚠ 这个是**真销毁**（不是收起来）→ 界面必须问两遍 ✓
        // ⭐⭐ 2026-09-23（反馈：「那这里没有批量找回呀」）：
        //   「已删掉的」原来只有**批量清掉**，想全捞回来只能一条条点「找回来」✗
        //   → 补一个**批量找回**（勾了哪几条就捞哪几条）
        //   ⚠ `只合并` = 只捞「合并掉的」那批 —— 等于**一键撤销整次合并** ✓
        //   ⚠ 这个**不是销毁**，是往回捞，所以不用问两遍；但界面上还是先说一句捞几条
        const 批回 = (会话, 只合并) => {
          // 2026-12-15（GPT 复核 #03）：只捞屏幕上看得见的勾选
          const ids = 只合并 ? [] : 已删看.filter((m) => m && 选中清[m.id]).map((m) => m.id)
          if (!只合并 && !ids.length) {
            set批回问(false)
            return
          }
          setBusy(true)
          post('/delete', Object.assign({ session: 会话.id, action: 'restorebatch', ids: ids }, 只合并 ? { 只找回合并掉的: true } : {}))
            .then((r) => {
              setBusy(false)
              set批回问(false)
              if (!r || !r.ok) {
                setNotes(['批量找回失败：' + ((r && r.message) || '？')])
                return
              }
              set选中清({})
              setNotes(['✓ ' + r.message + '（「已删」里还剩 ' + r.剩 + ' 条）'])
              load()
            })
            .catch((e) => {
              setBusy(false)
              setNotes(['批量找回失败：' + ((e && e.message) || e)])
            })
        }
        const 批清 = (会话) => {
          // 2026-12-15（GPT 复核 #03）：只清屏幕上看得见的勾选
          const ids = 已删看.filter((m) => m && 选中清[m.id]).map((m) => m.id)
          if (!ids.length) {
            set批清问(false)
            return
          }
          setBusy(true)
          post('/delete', { session: 会话.id, action: 'purgebatch', ids: ids })
            .then((r) => {
              setBusy(false)
              set批清问(false)
              if (!r || !r.ok) {
                setNotes(['批量清掉失败：' + ((r && r.message) || '？')])
                return
              }
              set选中清({})
              setNotes(['✓ ' + r.message + '（「已删」里还剩 ' + r.剩 + ' 条）'])
              load()
            })
            .catch((e) => {
              setBusy(false)
              setNotes(['批量清掉失败：' + ((e && e.message) || e)])
            })
        }

        // ⭐⭐ 2026-09-22（反馈：「查重我们是不是还没做啊？我怎么没有找到按钮」）：
        //   去重一直有，但都是**自动**的 —— 召回时（注入前只留一条）、导入时。
        //   **库里已经存着的重复没人管** ✗
        //   ⚠ 不能一键全合：「汇总+明细」那种一长一短，合了会丢信息
        //     → 真重复给「一键合」，汇总+明细只列出来让她自己挑 ✓
        const 去查重 = (会话) => {
          setBusy(true)
          // ⚠⚠ 面板在**记忆列表那一块里**（跟「补标不淡」的确认框一样），
          //   列表默认是折叠的 —— 不展开就看不见面板 ✗
          //   → 点查重时**顺手把列表展开** ✓（按钮本身在标题行，永远看得见）
          set看记忆(true)
          post('/duplicates', { session: 会话.id })
            .then((r) => {
              setBusy(false)
              if (!r || !r.ok) {
                setNotes(['查重失败：' + ((r && r.message) || '？')])
                return
              }
              const 选 = {}
              const 勾 = {}
              ;(r.组 || []).forEach((g, i) => {
                // 默认留**最长**的那条 —— 「汇总+明细」时长的信息更全，别默认留短的 ✗
                选[i] = g.条们.reduce((a, b) => (b.长 > a.长 ? b : a), g.条们[0]).id
                // ⭐ 「真重复」默认勾上（合了安全）；「汇总+明细」默认**不勾**（合了会丢信息）✓
                勾[i] = g.类型 === '真重复'
              })
              set查重(r)
              set查重选(选)
              set查重合(勾)
              set查重开(true)
              if (!(r.组 || []).length) setNotes(['✓ 查过了：没有「几乎一样」的记忆'])
            })
            .catch((e) => {
              setBusy(false)
              setNotes(['查重失败：' + ((e && e.message) || e)])
            })
        }
        // 合掉：每组留一条，其余交给**服务端再验一遍**（不像的会被保住）✓
        //   ⚠⚠ 2026-09-22 修（反馈：「把一些别的对的事实给删了」）：
        //     原来客户端自己算好「删哪些」就发过去，服务端不验 ✗
        //     现在发的是「组」（留哪条、删哪些），**服务端自己再算一遍相似度** ✓
        const 合重复 = (会话, 只合真重复) => {
          if (!查重) return
          const 组们 = []
          ;(查重.组 || []).forEach((g, i) => {
            if (只合真重复 && g.类型 !== '真重复') return
            // ⭐⭐ 2026-09-23：「按我选的合」**只合勾上的组** ——
            //   原来它把每一组都合掉（默认全选中），一点就丢掉 123 条 ✗
            if (!只合真重复 && !查重合[i]) return
            const 留 = 查重选[i] || g.条们[0].id
            const 删 = g.条们.filter((t) => t.id !== 留).map((t) => t.id)
            if (删.length) 组们.push({ 留: 留, 删: 删 })
          })
          if (!组们.length) {
            setNotes([
              只合真重复 ? '这一批里没有「真重复」组' : '一组都没勾（「汇总+明细」默认不勾，要合得先勾上）',
            ])
            return
          }
          setBusy(true)
          post('/duplicates/merge', { session: 会话.id, 组: 组们 })
            .then((r) => {
              setBusy(false)
              if (!r || !r.ok) {
                setNotes(['合并：' + ((r && r.message) || '？')])
                return
              }
              const 行 = ['✓ ' + r.message + '（剩下的：' + r.剩 + ' 条）', '合掉的都收在「已删」里，点开能找回来']
              if (r.保住) {
                行.push('⚠ 有 ' + r.保住 + ' 条不够像、没敢合（保住了）：')
                ;(r.保住明细 || []).forEach((x) => 行.push('　　' + x.像度 + '  ' + x.text))
              }
              setNotes(行)
              set查重(null)
              set查重开(false)
              load()
            })
            .catch((e) => {
              setBusy(false)
              setNotes(['合并失败：' + ((e && e.message) || e)])
            })
        }

        // ⭐⭐ 2026-09-22（她要的）：**批量删** —— 收进「已删」，不是销毁 ✓
        //   「还是需要 2 次确认的」→ 点按钮只出确认条，确认条上再点才删 ✓
        const 批删 = (会话) => {
          // 2026-12-15（GPT 复核 #03）：只删屏幕上看得见的勾选
          const ids = 过滤后.filter((m) => m && 选中[m.id]).map((m) => m.id)
          if (!ids.length) {
            set批删问(false)
            return
          }
          setBusy(true)
          post('/delete', { session: 会话.id, action: 'batchdelete', ids: ids })
            .then((r) => {
              setBusy(false)
              set批删问(false)
              if (!r || !r.ok) {
                setNotes(['批量删失败：' + ((r && r.message) || '？')])
                return
              }
              set选中({})
              setNotes(['✓ ' + r.message + '（剩下的：' + r.剩 + ' 条）', '删掉的都收在「已删」里，点开能找回来'])
              load()
            })
            .catch((e) => {
              setBusy(false)
              setNotes(['批量删失败：' + ((e && e.message) || e)])
            })
        }

        // ═══════════════════════════════════════════════════════════
        // ⭐⭐ 2026-09-22（她的第十件）：**从会话生成档案** —— 给别人用的功能
        //
        //   ① 看这个工作区有哪些会话、勾几个
        //   ② 算要切几批、多少字（**不花钱**）
        //   ③ 一批一批跑（⚠ 这一步调模型、花钱）—— 跑完一批就把条目攒起来，
        //      下一批带上「已经记过的」，同一件事不会被收两遍
        //   ④ 存成档案文件 → 再走已有的「从旧档案导入」变成记忆条目
        // ═══════════════════════════════════════════════════════════════
        const 开生成 = () => {
          // ⭐ 2026-11-04：这个自带流程**停用**了。
          //   它一直有 bug（会话列表筛不准、批次落盘不稳），而且她几乎没用过。
          //   生成档案这件事已经由独立插件「星汐」（dsh-xingxi）接管 ——
          //   那边能绑文件夹、按天分批、原文留底，比这里靠谱。
          //   点按钮不再进旧流程，只弹一句提示（旧面板代码留着，但这里不再打开）。
          set生成开(false)
          setNotes([
            '「从会话生成档案」已经停用 —— 请改用它：**星汐（dsh-xingxi）**。',
            '在 DSH 里装：dsh plugin add dsh-xingxi；装完侧栏会多一个「星汐」。',
            '旧流程有 bug（会话列表筛不准、批次落盘不稳），这里不再提供入口。',
          ])
          return
          /* eslint-disable no-unreachable */
          set生成会话(null)
          set生成计划(null)
          set生成条目([])
          set生成档(null)
          set生成进度(null)
          post('/gen-sessions', { session: s.id })
            .then((r) => {
              if (!r || !r.ok) {
                setNotes(['读会话列表失败：' + ((r && r.message) || '？')])
                return
              }
              set生成会话(r.会话 || [])
              set生成诊断(r.诊断 || null)
              // 建议路径（服务端按这个会话的工作目录算的）—— 用户能改 ✓
              if (r.建议存到) set生成存到(String(r.建议存到))
              // ⚠⚠ 2026-09-22（反馈：「默认不该全选」）：
              //   原来我默认**全勾上** —— 那等于替用户决定「全都处理一遍」，
              //   而这一步后面是要**调模型、花钱**的 ✗
              //   → 默认**一个都不勾**，让用户自己挑 ✓
              set生成选({})
            })
            .catch((e) => setNotes(['读会话列表失败：' + ((e && e.message) || e)]))
        }

        const 勾的sid = () => Object.keys(生成选).filter((k) => 生成选[k])

        const 算生成 = () => {
          const sids = 勾的sid()
          if (!sids.length) {
            setNotes(['一个会话都没勾'])
            return
          }
          setBusy(true)
          setNotes(['算着呢…（要读一遍会话、去重、切段，一个会话约一秒）'])
          post('/gen-plan', { session: s.id, sids: sids })
            .then((r) => {
              setBusy(false)
              if (!r || !r.ok) {
                setNotes(['算失败：' + ((r && r.message) || '？')])
                return
              }
              set生成计划(r)
              set生成条目([])
              set生成档(null)
              setNotes([])
            })
            .catch((e) => {
              setBusy(false)
              setNotes(['算失败：' + ((e && e.message) || e)])
            })
        }

        const 跑生成 = () => {
          const sids = 勾的sid()
          if (!sids.length || !生成计划) return
          const 总批 = 生成计划.批数
          setBusy(true)
          set生成档(null)
          const 攒 = 生成条目.slice()
          let 连着空 = 0
          const 跑一批 = (批号) => {
            if (批号 > 总批) {
              setBusy(false)
              set生成进度(null)
              setNotes(['✓ 跑完了：' + 总批 + ' 批，攒了 ' + 攒.length + ' 条。' + (攒.length ? '点「存成档案文件」' : '模型这一轮一条都没收；回文长度记在诊断日志里，换个会话或再点一次试试')])
              return
            }
            set生成进度({ 批号, 批数: 总批, 在跑: true, 模型: (生成进度 && 生成进度.模型) || '' })
            post('/gen-run', {
              session: s.id,
              sids: sids,
              批号: 批号,
              // ⚠ 把前面攒的条目当「已记清单」传过去 —— 这是防重复的机制
              已记: 攒.map((x) => x.章 + '|' + x.日期 + '|' + x.话),
              provider: 生成备 ? 生成备.provider : undefined,
              model: 生成备 ? 生成备.model : undefined,
            })
              .then((r) => {
                if (!r || !r.ok) {
                  setBusy(false)
                  set生成进度(null)
                  setNotes(['第 ' + 批号 + ' 批失败：' + ((r && r.message) || '？'), '已经跑好的 ' + 攒.length + ' 条留着，再点一次会接着跑'])
                  return
                }
                if (r.条目 && r.条目.length) {
                  r.条目.forEach((x) => 攒.push(x))
                  连着空 = 0
                } else {
                  连着空++
                }
                set生成条目(攒.slice())
                set生成进度({ 批号, 批数: 总批, 在跑: true, 模型: r.模型 || '' })
                if (r.done) {
                  setBusy(false)
                  set生成进度(null)
                  setNotes(['✓ 跑完了：' + 总批 + ' 批，攒了 ' + 攒.length + ' 条。' + (攒.length ? '点「存成档案文件」' : '模型这一轮一条都没收；回文长度记在诊断日志里，换个会话或再点一次试试')])
                  return
                }
                // 一批回 0 条不算失败，但也别无限跑 —— 连着 3 批空就停
                if (连着空 >= 3) {
                  setBusy(false)
                  set生成进度(null)
                  setNotes(['连着 3 批模型没回东西，先停了。再点一次会接着跑'])
                  return
                }
                setTimeout(() => 跑一批(批号 + 1), 300)
              })
              .catch((e) => {
                setBusy(false)
                set生成进度(null)
                setNotes(['第 ' + 批号 + ' 批失败：' + ((e && e.message) || e), '再点一次会接着跑'])
              })
          }
          跑一批(1)
        }

        const 存生成 = () => {
          if (!生成条目.length) {
            setNotes(['还没有条目'])
            return
          }
          setBusy(true)
          post('/gen-save', { session: s.id, 条目: 生成条目, 来源: (生成计划 && 生成计划.天数 + ' 天') || '', 存到: 生成存到 })
            .then((r) => {
              setBusy(false)
              if (!r || !r.ok) {
                setNotes(['存失败：' + ((r && r.message) || '？')])
                return
              }
              set生成档(r)
              setNotes(['✓ 档案存到：' + r.存到, '共 ' + r.条数 + ' 条' + (r.去掉重复 ? '（去掉了 ' + r.去掉重复 + ' 条重复）' : '')])
            })
            .catch((e) => {
              setBusy(false)
              setNotes(['存失败：' + ((e && e.message) || e)])
            })
        }

        // ---- 用 DSH 自己的模型给记忆扩词 ----
        // 「直接用我们 deepseek 的可不可以」→ 可以 ✓ 插件能调宿主模型，不用外部 key
        const 没扩的 = (s.memories || []).filter((m) => !m.related || !m.related.length).length
        // 要提炼的：档案导入进来的、还没提炼过的 ✓
        const 没提炼的 = (s.memories || []).filter((m) => String(m.source || '').indexOf('档案导入') === 0 && !m.refined).length
        const 扩词区 = () => {
          const 小件 = []
          小件.push(React.createElement('div', { key: 'h', style: S.h }, '提炼 / 扩词（用 DSH 自己的模型）'))
          小件.push(
            React.createElement(
              'div',
              { key: 'd', style: S.dim },

              React.createElement(
                'div',
                { style: { margin: '4px 0 0 8px' } },
                React.createElement('b', null, '① 提炼'),
                '：把导入进来的档案原文改写成「一条第一人称的记忆」。' +
                  '比如「- 极致温柔：他会第一时间接住她的情绪」→「我会第一时间接住她的情绪」。' +
                  '会改记忆本身（原文留在底里，能对照）。',
              ),
              React.createElement(
                'div',
                { style: { margin: '4px 0 0 8px' } },
                React.createElement('b', null, '② 扩词'),
                '：给每条记忆加一批「以后可能搜到它的词」，比如「她的衣服是蓝色的」加上「颜色 蓝色 衣着 穿搭」。' +
                  '这样问「她喜欢什么颜色」也能捞到它。不改记忆本身，只是加索引。',
              ),
              React.createElement(
                'div',
                { style: { margin: '4px 0 0 8px' } },
                '两个都在后台跑一次就行；跑完之后每轮对话不再调用模型，所以不卡、不额外花钱。',
              ),
            ),
          )

          // ---- 选模型 ----
          const 当前 = mdl && mdl.选中的 ? mdl.选中的 : (mdl && mdl.默认) || null
          const 当前串 = 当前 ? 当前.provider + ' / ' + 当前.model : '（还没读到）'
          小件.push(
            React.createElement(
              'div',
              { key: 'pick', style: S.nameBox },

              mdl
                ? React.createElement(
                    'select',
                    {
                      style: Object.assign({}, S.inp, { width: 300 }),
                      value: 当前 ? 当前.provider + '|' + 当前.model : '',
                      onChange: (e) => {
                        const v = String(e.target.value || '')
                        const i = v.indexOf('|')
                        const 选 = i > 0 ? { provider: v.slice(0, i), model: v.slice(i + 1) } : null
                        post('/names', { llmModel: 选 }).then(() => {
                          setMdl(Object.assign({}, mdl, { 选中的: 选 }))
                          setExpNote(选 ? '以后就用 ' + 选.provider + ' / ' + 选.model + ' ✓' : '改回用会话自己的模型 ✓')
                        })
                      },
                    },
                    React.createElement('option', { value: '' }, '（用会话自己的：' + (mdl.默认 ? mdl.默认.provider + '/' + mdl.默认.model : '？') + '）'),
                    (mdl.providers || []).map((p) =>
                      React.createElement(
                        'optgroup',
                        { key: p.id, label: p.name + '（' + (p.models || []).length + ' 个）' },
                        (p.models || []).map((m) =>
                          React.createElement('option', { key: p.id + '|' + m.id, value: p.id + '|' + m.id }, m.name + '　（' + p.id + '）'),
                        ),
                      ),
                    ),
                  )
                : null,
              React.createElement(
                'button',
                {
                  style: S.btn,
                  onClick: () => {
                    setExpNote('读着呢…')
                    post('/models', { session: open })
                      .then((r) => {
                        setMdl(r)
                        setExpNote(
                          r && r.ok
                            ? 'DSH 里有 ' + (r.providers || []).length + ' 个 provider，共 ' +
                              (r.providers || []).reduce((a, p) => a + (p.models || []).length, 0) + ' 个模型。现在用：' + 当前串
                            : '✗ ' + ((r && r.message) || '？'),
                        )
                      })
                      .catch((e) => setExpNote('✗ ' + String((e && e.message) || e)))
                  },
                },
                '模型选取',
              ),
            ),
          )

          // ⚠⚠⚠ 2026-09-22（她的反馈，原话）：
          //   「他那个就是重判的进度条跟那个提炼的是在一起呀。我发现我得往下翻
          //     才能看到进度条，那就不对呀。重判应该有个单独的进度条吧？如果你
          //     点了的话，它就会弹出来；如果没点，它就没有。」
          //   她说得对 —— 补标/重判的进度条原来**跟「模型与扩词」「提炼」挤在
          //   同一张卡里**，点了重判得往上翻才看得见，没点的人还会以为那条是
          //   自己点出来的 ✗
          //   → 搬走：谁点的，进度条就跟在谁的按钮旁边（下面那个按钮行里）✓
          // ---- 进度条 ----
          if (exp && exp.总) {
            const 已 = Math.max(0, exp.总 - exp.剩)
            const 百 = exp.总 ? Math.round((已 / exp.总) * 100) : 0
            小件.push(
              React.createElement(
                'div',
                { key: 'bar', style: { margin: '8px 0' } },
                React.createElement(
                  'div',
                  { style: S.barOut },
                  React.createElement('div', { style: Object.assign({}, S.barIn, { width: 百 + '%' }) }),
                ),
                React.createElement(
                  'div',
                  { style: Object.assign({}, S.dim, { fontSize: 12, marginTop: 4 }) },
                  (exp.模式 || '扩词') + '：' + 已 + ' / ' + exp.总 + ' 条（' + 百 + '%）' + (exp.剩 ? '　还剩 ' + exp.剩 + ' 条' : '　✓ 完事了'),
                ),
              ),
            )
          }
          // 提炼的进度条（跟扩词各一条，不互相盖）✓
          if (rf && rf.总) {
            const 已 = Math.max(0, rf.总 - rf.剩)
            const 百 = rf.总 ? Math.round((已 / rf.总) * 100) : 0
            小件.push(
              React.createElement(
                'div',
                { key: 'rfbar', style: { margin: '8px 0' } },
                React.createElement(
                  'div',
                  { style: S.barOut },
                  React.createElement('div', { style: Object.assign({}, S.barIn, { width: 百 + '%' }) }),
                ),
                React.createElement(
                  'div',
                  { style: Object.assign({}, S.dim, { fontSize: 12, marginTop: 4 }) },
                  '提炼：' + 已 + ' / ' + rf.总 + ' 条（' + 百 + '%）' + (rf.剩 ? '　还剩 ' + rf.剩 + ' 条' : '　✓ 完事了'),
                ),
              ),
            )
          }

          小件.push(
            React.createElement(
              'div',
              { key: 'b', style: { display: 'flex', gap: 8, alignItems: 'center', margin: '8px 0', flexWrap: 'wrap' } },
              React.createElement(
                'button',
                {
                  style: S.btn,
                  disabled: !!(exp && exp.running),
                  onClick: () => {
                    setExpNote('测着呢…')
                    post('/llm-check', { session: open })
                      .then((r) => {
                        setExpNote(
                          r && r.ok
                            ? '✓ 模型通了（' + r.provider + ' / ' + r.model + '，' + r.ms + 'ms）→ 它回了「' + String(r.text || '').slice(0, 20) + '」'
                            : '✗ 不通：' + ((r && r.message) || '？'),
                        )
                      })
                      .catch((e) => setExpNote('✗ ' + String((e && e.message) || e)))
                  },
                },
                '测试模型状况',
              ),
              // 2026-12-03：测试按钮后面的东西另起一行（小明要的）
              React.createElement('div', { key: 'br', style: { flexBasis: '100%', height: 0 } }),
              React.createElement(
                'button',
                {
                  style: S.btnDanger,
                  disabled: !!(exp && exp.running) || 没扩的 === 0,
                  onClick: () => {
                    let 累计 = 0
                    let 空批 = 0 // 连着几批一条词都没扩出来
                    let 每批 = 6 // 空批就把批量减半 —— 输入越少、思考越少，越不容易被截断 ✓
                    const 跑 = () => {
                      post('/expand', { session: open, 每批: 每批 })
                        .then((r) => {
                          if (!r || !r.ok) {
                            setExp({ running: false, 累计: 累计, 总: s.memories.length, 剩: r ? r.剩 : 0 })
                            setExpNote('✗ ' + ((r && r.message) || '？'))
                            load()
                            return
                          }
                          累计 += r.改了
                          setExp({ running: !r.done, 累计: 累计, 总: r.总数, 剩: r.剩, 模型: r.provider + '/' + r.model })
                          // ⚠ 一批没扩出词就收手的话，模型偶发抽风会让它看起来「自己取消」✗
                          //   空批就把**批量减半**（输入少 → 思考少 → 不容易被截断），
                          //   连着空三批才停，并说清楚原因
                          if (r.改了 > 0) {
                            空批 = 0
                            每批 = 6
                          } else {
                            空批++
                            每批 = Math.max(1, Math.floor(每批 / 2))
                          }
                          setExpNote(
                            r.改了
                              ? '这批扩了 ' + r.改了 + ' 条，还剩 ' + r.剩 + ' 条（' + r.ms + 'ms/批，' + r.provider + '/' + r.model + '）'
                              : '模型这批没回可用的词（可能思考吃光了预算）—— 下一批缩到 ' + 每批 + ' 条再试（还剩 ' + r.剩 + ' 条）',
                          )
                          if (!r.done && (r.改了 > 0 || 空批 < 3)) setTimeout(跑, 400)
                          else {
                            setExp({ running: false, 累计: 累计, 总: r.总数, 剩: r.剩 })
                            if (空批 >= 3) {
                              setExpNote('连着 ' + 空批 + ' 批模型没回可用的词（缩到 ' + 每批 + ' 条也不行），先停了 —— 过会儿再点一次「开始扩词」')
                            }
                            load()
                          }
                        })
                        .catch((e) => {
                          setExp({ running: false, 累计: 累计, 总: s.memories.length, 剩: 没扩的 })
                          setExpNote('✗ ' + String((e && e.message) || e))
                        })
                    }
                    setExp({ running: true, 累计: 0, 总: s.memories.length, 剩: 没扩的 })
                    setExpNote('开始…')
                    跑()
                  },
                },
                exp && exp.running ? '扩着呢…' : '开始扩词',
              ),
              React.createElement('span', { style: S.dim }, '② 扩词：还没扩的 ' + 没扩的 + ' / ' + (s.memories || []).length + ' 条'),
            ),
          )

          // ---- 提炼（导入进来的档案原文 → 真正的记忆）----
          小件.push(
            React.createElement(
              'div',
              { key: 'rf', style: { display: 'flex', gap: 8, alignItems: 'center', margin: '4px 0 8px', flexWrap: 'wrap' } },
              React.createElement(
                'button',
                {
                  style: S.btnDanger,
                  disabled: !!(rf && rf.running) || 没提炼的 === 0,
                  onClick: () => {
                    let 累计 = 0
                    let 跳 = 0
                    let 词 = 0
                    let 日 = 0
                    let 重 = 0
                    let 没解 = 0
                    const 跑 = () => {
                      post('/refine', { session: open, 每批: 6 })
                        .then((r) => {
                          if (!r || !r.ok) {
                            setRf({ running: false, 累计: 累计, 总: s.memories.length, 剩: r ? r.剩 : 0, 模式: '提炼' })
                            setRfNote('✗ ' + ((r && r.message) || '？'))
                            load()
                            return
                          }
                          累计 += r.改了
                          跳 += r.跳过 || 0
                          词 += r.出了词的 || 0
                          日 += r.出了日期的 || 0
                          重 += r.出了重要度 || 0
                          没解 += r.没解析出来 || 0
                          setRf({ running: !r.done, 累计: 累计, 总: 累计 + r.剩, 剩: r.剩, 模式: '提炼' })
                          setRfNote(
                            '这批改写 ' + r.改了 + ' 条、跳过 ' + (r.跳过 || 0) + ' 条，还剩 ' + r.剩 + ' 条（' +
                              r.ms + 'ms/批，' + r.provider + '/' + r.model + '）',
                          )
                          if (!r.done) setTimeout(跑, 400)
                          else {
                            setRf({ running: false, 累计: 累计, 总: 累计, 剩: 0, 模式: '提炼' })
                            // 检索词是提炼顺手出的，所以跑完这趟通常不用再单独跑扩词 ✓
                            setRfNote(
                              '✓ 提炼完了：改写 ' + 累计 + ' 条，跳过 ' + 跳 + ' 条' +
                                (词 ? '；其中 ' + 词 + ' 条顺手出了检索词，不用再跑扩词了' : '（这批没出检索词，可以再点「② 扩词」补）') +
                                (日 ? '；' + 日 + ' 条顺手出了日期' : '') +
                                (重 ? '；' + 重 + ' 条顺手判了重要度' : '') +
                                (没解 ? '；有 ' + 没解 + ' 条模型没回出东西，点「重跑跳过的」再试一次' : ''),
                            )
                            load()
                          }
                        })
                        .catch((e) => {
                          setRf({ running: false, 累计: 累计, 总: s.memories.length, 剩: 没提炼的, 模式: '提炼' })
                          setRfNote('✗ ' + String((e && e.message) || e))
                        })
                    }
                    setRf({ running: true, 累计: 0, 总: 没提炼的, 剩: 没提炼的, 模式: '提炼' })
                    setRfNote('开始提炼…')
                    跑()
                  },
                },
                rf && rf.running ? '提炼着呢…' : '开始提炼',
              ),
              React.createElement('span', { style: S.dim }, '① 提炼：还没提炼的 ' + 没提炼的 + ' 条'),
            ),
          )
          // 2026-12-03：步骤上先提炼、再扩词 —— 把「测试模型」拆成单独一行，
          // 顺序变成：测试模型 → 提炼 → 扩词
          {
            const i扩 = 小件.findIndex((x) => x && x.key === 'b')
            const i提 = 小件.findIndex((x) => x && x.key === 'rf')
            if (i扩 >= 0 && i提 >= 0) {
              const 行 = 小件[i扩]
              const 子 = Array.isArray(行.props.children) ? 行.props.children : [行.props.children]
              const 测行 = React.createElement('div', { key: 't', style: 行.props.style }, 子[0], 子[1])
              const 扩行 = React.createElement('div', { key: 'b', style: 行.props.style }, 子[2], 子[3])
              小件[i扩] = 测行
              const j = 小件.findIndex((x) => x && x.key === 'rf')
              小件.splice(j + 1, 0, 扩行)
            }
          }
          // 提炼改坏了能退回 —— 单条的在下面每条记忆上，这里是整批 ✓
          {
            const 提炼过的 = (s.memories || []).filter((m) => m.textBefore).length
            if (提炼过的 > 0) {
              小件.push(
                React.createElement(
                  'div',
                  { key: 'undo', style: { margin: '2px 0 6px' } },
                  confirm && confirm.kind === 'refineundoall'
                    ? React.createElement(
                        'div',
                        { style: S.confirm },
                        React.createElement('span', { style: { flex: 1 } }, '把提炼过的 ' + 提炼过的 + ' 条全退回原文？退回后它们会变回「还没提炼」。'),
                        React.createElement('button', { style: S.btn, onClick: () => 退原文('*') }, '全退回'),
                        React.createElement('button', { style: S.btn, onClick: () => setConfirm(null) }, '算了'),
                      )
                    : React.createElement(
                        'button',
                        {
                          style: S.btn,
                          disabled: !!(rf && rf.running),
                          title: '把提炼过的记忆全部退回提炼前的原文',
                          onClick: () => setConfirm({ id: '*', kind: 'refineundoall' }),
                        },
                        '退回全部原文（' + 提炼过的 + ' 条）',
                      ),
                ),
              )
            }
          }
          // 被「跳过」的（没改写过的）能放回队列重跑 ——
          // 模型偶尔整批回不出东西，那种不该永远躺着 ✓
          {
            const 跳过的 = (s.memories || []).filter((m) => m.refinedSkip && !m.textBefore).length
            if (跳过的 > 0) {
              小件.push(
                React.createElement(
                  'div',
                  { key: 'retry', style: { margin: '0 0 6px', fontSize: 12 } },
                  React.createElement(
                    'button',
                    {
                      style: S.btn,
                      disabled: !!(rf && rf.running),
                      title: '把「跳过」的那些放回队列，再提炼一遍（模型偶尔会整批回不出东西）',
                      onClick: () =>
                        post('/refine/retry', { session: open })
                          .then((r) => {
                            setRfNote('✓ 放回了 ' + ((r && r.放回) || 0) + ' 条，可以再点「开始提炼」')
                            load()
                          })
                          .catch((e) => setRfNote('放不回：' + String((e && e.message) || e))),
                    },
                    '重跑跳过的（' + 跳过的 + ' 条）',
                  ),
                ),
              )
            }
          }
          if (expNote) 小件.push(React.createElement('div', { key: 'n', style: Object.assign({}, S.ok, { fontSize: 12, margin: '4px 0' }) }, expNote))
          if (rfNote) 小件.push(React.createElement('div', { key: 'n2', style: Object.assign({}, S.ok, { fontSize: 12, margin: '4px 0' }) }, rfNote))

          // ---- 复制记忆到别的会话 ----
          // 新开一个空对话把记忆复制过去 —— 那边一点历史都没有，测起来最干净 ✓
          {
            const 别的 = (d.sessions || []).filter((x) => x.id !== open)
            if (别的.length) {
              小件.push(
                React.createElement(
                  'div',
                  { key: 'copy', style: { marginTop: 14 } },
                  React.createElement(
                    'div',
                    { style: Object.assign({}, S.h, { cursor: 'pointer' }), onClick: () => set复制开(!复制开) },
                    (复制开 ? '▾ ' : '▸ ') + '复制记忆到别的会话',
                  ),
                  复制开
                    ? React.createElement(
                        'div',
                        null,
                        React.createElement(
                          'div',
                          { style: S.nameBox },
                          React.createElement('div', { style: { flex: 'none', width: 76 } }, '复制到'),
                          React.createElement(
                            'select',
                            { style: Object.assign({}, S.inp, { flex: 1, width: 'auto', minWidth: 150 }), value: 复制到, onChange: (e) => set复制到(e.target.value) },
                            React.createElement('option', { value: '' }, '（选一个会话）'),
                            别的.map((x) =>
                              React.createElement('option', { key: x.id, value: x.id }, (x.title || x.id.slice(0, 18)) + '（' + x.count + ' 条）'),
                            ),
                          ),
                          React.createElement(
                            'button',
                            {
                              style: S.btnDanger,
                              disabled: !复制到 || !!(exp && exp.running) || !!(rf && rf.running),
                              onClick: () => setConfirm({ id: '*', kind: 'copyto' }),
                            },
                            '复制过去（' + (s.memories || []).length + ' 条）',
                          ),
                        ),
                        confirm && confirm.kind === 'copyto'
                          ? React.createElement(
                              'div',
                              { style: S.confirm },
                              React.createElement('span', { style: { flex: 1 } }, '把这一份 ' + (s.memories || []).length + ' 条加进那个会话？那边**原来的都留着**，只补它还没有的（同一句会跳过）。'),
                              React.createElement('button', { style: S.btnDanger, onClick: 复制过去 }, '确认复制'),
                              React.createElement('button', { style: S.btn, onClick: () => setConfirm(null) }, '算了'),
                            )
                          : null,
                        React.createElement(
                          'div',
                          { style: Object.assign({}, S.dim, { fontSize: 12 }) },
                          '做法：新开一个空对话 → 回来这里把它选中 → 复制过去。那边一点历史都没有，她答得上来就一定是插件给的 ✓（复制过去会自动把那个会话的开关打开；只加不删，那边原本记的不会被换掉）',
                        ),
                      )
                    : null,
                ),
              )
            }
          }
          return 小件
        }

        // ---- 从旧档案导入 ----
        // 原则（照 AAAAGENT 的「导入旧聊天」）：
        //   ① 先扫出候选，挑完再落库 —— 不直接写进库
        //   ② 已遗忘的内容不能因为再导一次就复活
        //   ③ 猜不到日期就 null，绝不编
        const 扫描 = () => {
          setImpBusy(true)
          setImpNote(null)
          post('/import/scan', { session: open })
            .then((r) => {
              setImpBusy(false)
              if (!r || !r.ok) {
                setImpNote('扫不了：' + ((r && r.message) || '？'))
                return
              }
              // 默认只勾「记忆卡 / 总档案」这种明显是记忆的 ——
              // 同一个文件夹里还有我自己的工程笔记，那个不能导 ✗
              //
              // ⚠⚠ 2026-09-24 修（反馈：「别人导入会踩什么坑」时发现的）：
              //   原来**只认「记忆卡 / 总档案」两个词** —— 别人的档案叫
              //   `my_memories.md`、`关于我.md`、`profile.txt` → **一个都不勾**，
              //   扫完看着一片空白，很容易以为没扫到 ✗
              //   → 分三层：先认像记忆的名字；一个都没认出来就**勾上有内容的**（排除明显的笔记/说明）；
              //     实在拿不准就全勾上（她还能自己取消）✓
              const 像记忆 = /记忆卡|总档案|记忆|档案|回忆|自传|memory|memoir|profile|about|diary|journal/i
              const 像笔记 = /笔记|notes?|log|readme|说明|索引|目录|index|changelog|todo|草稿|draft|脚本|script/i
              const 文件们 = r.files || []
              const files = {}
              const 第一批 = 文件们.filter((f) => 像记忆.test(f.name))
              if (第一批.length) {
                for (const f of 文件们) files[f.name] = 像记忆.test(f.name)
              } else {
                const 第二批 = 文件们.filter((f) => f.候选 > 0 && !像笔记.test(f.name))
                if (第二批.length) {
                  for (const f of 文件们) files[f.name] = f.候选 > 0 && !像笔记.test(f.name)
                } else {
                  // 实在认不出来 → 有内容的都勾上，让她自己取消（总比一个都不勾好）
                  for (const f of 文件们) files[f.name] = f.候选 > 0
                }
              }
              setImp({ data: r, files: files, off: {}, open: {} })
              setImpOpen(true)
              // ⭐ 扫到 0 条时把**原因**显示出来 —— 静默的「0 条」最坑人 ✗
              if (r.提示) setImpNote(r.提示)
            })
            .catch((e) => {
              setImpBusy(false)
              setImpNote('扫不了：' + String((e && e.message) || e))
            })
        }

        const 选中条目 = () => {
          if (!imp) return []
          return (imp.data.items || []).filter((it) => imp.files[it.file] && imp.off[it.key] !== true)
        }

        const 导入 = () => {
          const 要导 = 选中条目()
          if (!要导.length) return
          setImpBusy(true)
          setImpNote(null)
          post('/import/apply', { session: open, items: 要导 })
            .then((r) => {
              setImpBusy(false)
              setImpNote(
                r && r.ok
                  ? '导进去了 ' + r.added + ' 条' + (r.重复 ? '（跳过重复 ' + r.重复 + ' 条）' : '') + (r.近似 ? '（跳过跟已有的几乎一样的 ' + r.近似 + ' 条）' : '') + (r.删过 ? '（跳过你删过的 ' + r.删过 + ' 条）' : '')
                  : '导不了：' + ((r && r.message) || '？'),
              )
              setImp(null)
              load()
            })
            .catch((e) => {
              setImpBusy(false)
              setImpNote('导不了：' + String((e && e.message) || e))
            })
        }

        const 导入区 = () => {
          const 小件 = []
          小件.push(React.createElement('div', { key: 'h', style: S.h }, '从旧档案导入'))
          小件.push(
            React.createElement(
              'div',
              { key: 'd', style: S.dim },
              '记忆插件只管「往后」—— 装上之后它才开始自己记。你以前那些日子，得你先归纳一下：' +
                '把旧对话、日记、设定、备忘，整理成几个文本文件（.md / .txt）放进一个文件夹，这里再把它们拆成一条条记忆。',
            ),
          )
          小件.push(
            React.createElement(
              'div',
              {
                key: 'how',
                style: Object.assign({}, S.dim, {
                  margin: '6px 0 8px',
                  padding: '6px 10px',
                  borderRadius: 6,
                  background: 'rgba(128,128,128,.08)',
                  borderLeft: '2px solid rgba(128,128,128,.35)',
                }),
              },
              React.createElement('div', { style: { fontWeight: 600 } }, '怎么归纳（一句话：一个文件一个主题，一行一件事）'),
              React.createElement('div', null, '· 分几份写：「我是谁」「重要的人和事」「约定」「时间线」……'),
              React.createElement('div', null, '· 一行写清一件事，别写成一大段流水账 —— 拆起来才准'),
              React.createElement('div', null, '· 有日期就写上；没日期不写也行，它不会瞎猜'),
              React.createElement('div', null, '· 拆完先给你过目，挑中的才进库；导错了能整批撤销'),
              React.createElement('div', null, '· 想更干净，拆完再点「② 提炼」，让模型改写成第一人称'),
            ),
          )
          小件.push(
            React.createElement(
              'div',
              { key: 'b', style: { display: 'flex', gap: 8, alignItems: 'center', margin: '8px 0' } },
              React.createElement('button', { style: S.btn, disabled: impBusy, onClick: 扫描 }, impBusy ? '扫着呢…' : '扫描档案'),
              imp ? React.createElement('span', { style: S.dim }, '目录：' + imp.data.dir) : null,
              imp && imp.data.selfName
                ? React.createElement('span', { style: S.dim }, '（人称：「' + imp.data.selfName + '」→「我」）')
                : React.createElement('span', { style: S.warn, fontSize: 12 }, '（这个会话还没设「她自己叫什么」，导进去的人称不会自动换 —— 建议先在上面填好）'),
            ),
          )
          // 只导哪些文件 —— 同一个文件夹里常常还堆着别的文档，得能挑 ✓
          if (imp && imp.data && (imp.data.files || []).length) {
            小件.push(
              React.createElement(
                'div',
                {
                  key: 'files',
                  style: {
                    margin: '0 0 8px',
                    padding: '6px 10px',
                    borderRadius: 6,
                    background: 'rgba(128,128,128,.08)',
                    border: '1px solid rgba(128,128,128,.2)',
                    fontSize: 12,
                  },
                },
                React.createElement('div', { style: S.dim }, '只导这些文件（默认只勾了「记忆卡／总档案」—— 别的文档别导进来）：'),
                React.createElement(
                  'div',
                  { style: { display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 4 } },
                  (imp.data.files || []).map((f) =>
                    React.createElement(
                      'label',
                      {
                        key: f.name,
                        style: { cursor: 'pointer', display: 'flex', gap: 4, alignItems: 'center', opacity: imp.files[f.name] ? 1 : 0.5 },
                      },
                      React.createElement('input', {
                        type: 'checkbox',
                        checked: !!imp.files[f.name],
                        onChange: (e) =>
                          setImp(Object.assign({}, imp, { files: Object.assign({}, imp.files, { [f.name]: e.target.checked }) })),
                      }),
                      f.name + '（' + f.候选 + ' 条）',
                    ),
                  ),
                ),
              ),
            )
          }
          if (impNote) 小件.push(React.createElement('div', { key: 'n', style: Object.assign({}, S.ok, { margin: '6px 0' }) }, impNote))

          // 导过几批 + 撤销 —— ⚠ 必须在 `if (!imp)` **之前**：
          // 导入完 imp 就清空了，放后面的话撤销按钮根本看不到 ✗
          const 批次 = s.importBatches || []
          if (批次.length) {
            小件.push(
              React.createElement(
                'div',
                { key: 'bt', style: { marginTop: 4 } },
                React.createElement('div', { style: { fontWeight: 600, margin: '8px 0 2px' } }, '导过 ' + 批次.length + ' 批'),
                批次.map((b) =>
                  React.createElement(
                    'div',
                    { key: b.id, style: Object.assign({}, S.row, S.条) },
                    React.createElement('div', { style: { flex: 1 } }, (b.at ? rel(b.at, Date.now()) : '（不知道什么时候）') + '　' + b.n + ' 条'),
                    React.createElement(
                      'div',
                      {
                        style: Object.assign({}, S.drop, { flex: 'none', fontSize: 12, cursor: 'pointer' }),
                        onClick: () => {
                          setImpBusy(true)
                          post('/import/undo', { session: open, batch: b.id }).then((r) => {
                            setImpBusy(false)
                            setImpNote(
                              r && r.ok
                                ? '撤销了：收起了 ' + r.撤了 + ' 条（在「已删记忆」里，能一条条找回来）'
                                : '撤不了：' + ((r && r.message) || '？'),
                            )
                            load()
                          })
                        },
                      },
                      '撤销这次导入',
                    ),
                  ),
                ),
              ),
            )
          }

          if (!imp) return 小件

          // 档案目录（能选也能打）+ 档案里指她的名字
          const 现在目录 = impDir !== null ? impDir : imp.data.dir
          const 列目录 = (p) => {
            post('/dirs', { path: p || '' })
              .then((r) => {
                setImpDirs(r)
                if (r && r.ok && r.path) setImpDir(r.path)
              })
              .catch((e) => setExpNote('列不了目录：' + String((e && e.message) || e)))
          }
          // ⚠ 拆成两行、输入框用弹性宽度 ——
          //   原来四个控件挤一行，加起来 880px 撑破了 780px 的容器（放大之后更糟）✗
          小件.push(
            React.createElement(
              'div',
              { key: 'cfg', style: S.nameBox },
              React.createElement('div', { style: { flex: 'none', width: 92 } }, '档案目录'),
              React.createElement('input', {
                style: Object.assign({}, S.inp, { flex: 1, width: 'auto', minWidth: 130 }),
                value: 现在目录,
                onChange: (e) => setImpDir(e.target.value),
              }),
              React.createElement('button', { style: S.btn, onClick: () => 列目录(现在目录) }, '选文件夹'),
            ),
          )
          小件.push(
            React.createElement(
              'div',
              { key: 'cfg2', style: Object.assign({}, S.nameBox, { marginTop: -4 }) },
              React.createElement('div', { style: { flex: 'none', width: 92 } }, '指她的名字'),
              React.createElement('input', {
                style: Object.assign({}, S.inp, { flex: 1, width: 'auto', minWidth: 130 }),
                placeholder: '可以不填 —— 或者点右边「自动找」',
                value: 名字串(),
                onChange: (e) => setImpNames(e.target.value),
              }),
              React.createElement(
                'button',
                {
                  style: S.btn,
                  onClick: () =>
                    post('/names/scan', { session: open, dir: 现在目录 })
                      .then((r) => set找名字(r))
                      .catch((e) => setExpNote('自动找名字失败：' + String((e && e.message) || e))),
                },
                '自动找',
              ),
              React.createElement(
                'button',
                {
                  style: S.btn,
                  onClick: () =>
                    post('/names', {
                      archiveDir: 现在目录,
                      userNames: 名字们(),
                    }).then(() => {
                      setImpDir(null)
                      setImpNames(null)
                      扫描()
                    }),
                },
                '存了重扫',
              ),
            ),
          )
          // 自动找出来的候选 —— 点一下加进上面那格，再点一下减掉 ✓
          if (找名字) {
            小件.push(
              React.createElement(
                'div',
                { key: 'names', style: { margin: '0 0 8px', padding: '6px 10px', borderRadius: 6, background: 'rgba(128,128,128,.10)', border: '1px solid rgba(128,128,128,.22)', fontSize: 12 } },
                找名字.ok === false
                  ? React.createElement('div', { style: S.drop }, '✗ ' + (找名字.message || '找不了'))
                  : React.createElement(
                      'div',
                      null,
                      React.createElement('div', null, '只喊她的 —— 点一下加进去：'),
                      React.createElement(
                        'div',
                        { style: { display: 'flex', flexWrap: 'wrap', gap: 6, margin: '6px 0' } },
                        (找名字.候选 || []).map((x) => 一个名字块(x)),
                      ),
                      (找名字.互称 || []).length
                        ? React.createElement(
                            'div',
                            null,
                            React.createElement('div', { style: Object.assign({}, S.dim, { marginTop: 4 }) }, '互相都叫的 —— 加了会把「' + 找名字.互称[0].name + '」全换成称呼，一般别加：'),
                            React.createElement(
                              'div',
                              { style: { display: 'flex', flexWrap: 'wrap', gap: 6, margin: '6px 0' } },
                              (找名字.互称 || []).map((x) => 一个名字块(x, true)),
                            ),
                          )
                        : null,
                      React.createElement(
                        'div',
                        { style: Object.assign({}, S.dim, { fontSize: 11 }) },
                        '数字是出现次数。底下混着界面词没关系，不点就行。填不填都不影响导入。',
                      ),
                    ),
              ),
            )
          }
          // 现在扫的是哪个目录 —— 用文字再写一遍，不靠输入框 ✓
          小件.push(
            React.createElement(
              'div',
              { key: 'nowdir', style: Object.assign({}, S.dim, { fontSize: 12, margin: '2px 0 6px' }) },
              '现在扫的是：' + imp.data.dir + '　（' + (imp.data.files || []).length + ' 个文件，' + (imp.data.items || []).length + ' 条候选）',
            ),
          )
          // 文件夹选择器
          if (impDirs) {
            小件.push(
              React.createElement(
                'div',
                { key: 'dirs', style: { margin: '0 0 8px', padding: '6px 10px', borderRadius: 6, background: 'rgba(128,128,128,.10)', border: '1px solid rgba(128,128,128,.22)', fontSize: 12 } },
                impDirs.ok === false
                  ? React.createElement('div', { style: S.drop }, '✗ ' + (impDirs.message || '列不了'))
                  : React.createElement(
                      'div',
                      null,
                      React.createElement(
                        'div',
                        { style: Object.assign({}, S.dim, { marginBottom: 4 }) },
                        impDirs.path ? '「' + impDirs.path + '」下的文件夹（点一下就进去）：' : '选一个盘：',
                      ),
                      React.createElement(
                        'div',
                        { style: { display: 'flex', gap: 10, flexWrap: 'wrap' } },
                        impDirs.parent
                          ? React.createElement('span', { style: S.link, onClick: () => 列目录(impDirs.parent) }, '↑ 上一级')
                          : null,
                        (impDirs.dirs || []).map((d) =>
                          React.createElement('span', { key: d.path, style: S.link, onClick: () => 列目录(d.path) }, '📁 ' + d.name),
                        ),
                        (impDirs.dirs || []).length === 0 && !impDirs.parent
                          ? React.createElement('span', { style: S.dim }, '（这里没有子文件夹）')
                          : null,
                      ),
                      React.createElement(
                        'div',
                        { style: Object.assign({}, S.dim, { marginTop: 4 }) },
                        '看好了就点「存了重扫」✓',
                      ),
                    ),
              ),
            )
          }

          // 文件勾选
          小件.push(
            React.createElement(
              'div',
              { key: 'files', style: S.nameBox },
              React.createElement('div', { style: { flex: 'none', width: 100 } }, '扫到这些文件'),
              React.createElement(
                'div',
                { style: { flex: 1 } },
                (imp.data.files || []).map((f) =>
                  React.createElement(
                    'label',
                    { key: f.name, style: { display: 'block', cursor: 'pointer' } },
                    React.createElement('input', {
                      type: 'checkbox',
                      checked: !!imp.files[f.name],
                      onChange: (e) => setImp(Object.assign({}, imp, { files: Object.assign({}, imp.files, { [f.name]: e.target.checked }) })),
                    }),
                    ' ' + f.name + '　' + f.候选 + ' 条',
                    /记忆卡|总档案/.test(f.name) ? null : React.createElement('span', { style: S.dim }, '　（不是她的记忆？自己看着勾）'),
                  ),
                ),
              ),
            ),
          )

          // 按小节分组（只列勾了的文件）
          const 组 = {}
          for (const it of imp.data.items || []) {
            if (!imp.files[it.file]) continue
            const k = it.file + '｜' + (it.section || '（没有小节）')
            if (!组[k]) 组[k] = { file: it.file, section: it.section || '（没有小节）', items: [] }
            组[k].items.push(it)
          }
          const 组们 = Object.keys(组)
          const 选中 = 选中条目()
          const 字数 = 选中.reduce((a, it) => a + String(it.改后 || it.text).length, 0)

          小件.push(
            React.createElement(
              'div',
              { key: 'secbar', style: { display: 'flex', gap: 8, alignItems: 'center', margin: '10px 0 4px' } },
              React.createElement('span', { style: { fontWeight: 600 } }, '按小节挑'),
              React.createElement('button', { style: S.btn, onClick: () => setImp(Object.assign({}, imp, { off: {} })) }, '全选'),
              React.createElement(
                'button',
                {
                  style: S.btn,
                  onClick: () => {
                    const off = {}
                    for (const it of imp.data.items || []) if (imp.files[it.file] && it.importance < 1) off[it.key] = true
                    setImp(Object.assign({}, imp, { off: off }))
                  },
                },
                '只留「一直」记得的',
              ),
              React.createElement(
                'button',
                {
                  style: S.btn,
                  onClick: () => {
                    const off = {}
                    for (const it of imp.data.items || []) if (imp.files[it.file]) off[it.key] = true
                    setImp(Object.assign({}, imp, { off: off }))
                  },
                },
                '全不选',
              ),
            ),
          )

          for (const k of 组们) {
            const g = 组[k]
            const 开 = !!imp.open[k]
            const 选了几条 = g.items.filter((it) => imp.off[it.key] !== true).length
            小件.push(
              React.createElement(
                'div',
                { key: 'sec' + k, style: { margin: '2px 0' } },
                React.createElement(
                  'div',
                  { style: { display: 'flex', gap: 8, alignItems: 'baseline' } },
                  React.createElement(
                    'div',
                    { style: Object.assign({}, S.link, { flex: 1 }), onClick: () => setImp(Object.assign({}, imp, { open: Object.assign({}, imp.open, { [k]: !开 }) })) },
                    (开 ? '▾ ' : '▸ ') + g.section,
                  ),
                  React.createElement('div', { style: Object.assign({}, S.dim, { width: 90, flex: 'none' }) }, 选了几条 + ' / ' + g.items.length + ' 条'),
                  React.createElement(
                    'div',
                    {
                      style: Object.assign({}, S.link, { flex: 'none', fontSize: 12 }),
                      onClick: () => {
                        const 全选这节 = 选了几条 < g.items.length
                        const off = Object.assign({}, imp.off)
                        for (const it of g.items) if (全选这节) delete off[it.key]
                        else off[it.key] = true
                        setImp(Object.assign({}, imp, { off: off }))
                      },
                    },
                    '全选这节',
                  ),
                ),
                开
                  ? g.items.map((it) =>
                      React.createElement(
                        'div',
                        { key: it.key, style: { margin: '2px 0 6px 18px', fontSize: 12 } },
                        React.createElement(
                          'label',
                          { style: { cursor: 'pointer' } },
                          React.createElement('input', {
                            type: 'checkbox',
                            checked: imp.off[it.key] !== true,
                            onChange: (e) => setImp(Object.assign({}, imp, { off: Object.assign({}, imp.off, { [it.key]: !e.target.checked }) })),
                          }),
                          ' ',
                          React.createElement('span', { style: Object.assign({}, S.dim, { fontSize: 11 }) }, it.file + ' 第 ' + it.line + ' 行　'),
                          String(it.改后 || it.text),
                          it.at ? React.createElement('span', { style: Object.assign({}, S.ok, { fontSize: 11 }) }, '　[' + it.at.slice(0, 10) + ']') : null,
                          it.改后 && it.改后 !== it.text
                            ? React.createElement('div', { style: Object.assign({}, S.dim, { marginLeft: 18, fontSize: 11 }) }, '原文：' + it.text)
                            : null,
                        ),
                      ),
                    )
                  : null,
              ),
            )
          }

          小件.push(
            React.createElement(
              'div',
              { key: 'go', style: Object.assign({}, S.askBox, { marginTop: 10 }) },
              React.createElement('div', { style: { flex: 1 } }, '已选 ' + 选中.length + ' 条，共约 ' + 字数 + ' 字' + (选中.length ? '（一次只注入 6 条，其余在库里等着）' : '')),
              React.createElement('button', { style: S.btnDanger, disabled: impBusy || !选中.length, onClick: 导入 }, impBusy ? '导着呢…' : '导入选中的'),
            ),
          )
          return 小件
        }

        // ⭐ 四格排成同一个样子：左边标签等宽、中间输入框、右边说明（字一样大）
        const 一格 = (标签, 节点, 说明) =>
          React.createElement(
            'div',
            { style: { display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 } },
            React.createElement('span', { style: { flex: 'none', width: 110, fontSize: 13 } }, 标签),
            节点,
            React.createElement('span', { style: Object.assign({}, S.dim, { fontSize: 12, flex: 1, lineHeight: 1.5 }) }, 说明),
          )

        return React.createElement(
          'div',
          { style: S.wrap },
          ...(强制 ? [] : [React.createElement('div', { key: 'back', style: S.link, onClick: () => setOpen(null) }, '← 所有会话')]),
          React.createElement('div', { style: Object.assign({}, 强制 ? { display: 'none' } : {}, S.h) }, s.title || s.id),
          React.createElement('div', { style: Object.assign({}, 强制 ? { display: 'none' } : {}, S.dim) }, s.id + '　' + s.memories.length + ' 条记忆' + (已删.length ? '　（另外还收着 ' + 已删.length + ' 条）' : '') + (d.模式 === 'workspace' && s.工作区 ? '　·　按工作区共用一份（' + (s.工作区名 || s.工作区) + '）' : '')),
          React.createElement(
            'div',
            { style: Object.assign({ padding: '10px 12px', borderRadius: 8, border: '1px solid rgba(128,128,128,.22)', background: 'rgba(127,127,127,.05)' }, 隐藏设置卡 ? { display: 'none' } : {}) },
            // ⭐ 2026-11-04：称呼和自称都并进这张卡（以前吊在外面的「哪些会话用记忆」下面，两边说法还不一样）
            一格(
              '它自己叫什么',
              React.createElement('input', {
                style: Object.assign({}, S.inp, { width: 160 }),
                placeholder: '它在这儿的名字',
                value: selfDraft[open] !== undefined ? selfDraft[open] : s.selfName || s.titleName || '',
                onChange: (e) => setSelfDraft(Object.assign({}, selfDraft, { [open]: e.target.value })),
              }),
              s.selfName ? '记忆里，它的名字会换成「我」' : s.titleName ? '先填的是会话标题，确认没问题再点「存」' : '填了才会自动换人称',
            ),
            一格(
              '它怎么称呼你',
              React.createElement('input', {
                style: Object.assign({}, S.inp, { width: 160 }),
                placeholder: '它平时怎么叫你（小名、昵称都行）',
                value: ownerDraft[open] !== undefined ? ownerDraft[open] : s.ownerName || '',
                onChange: (e) => setOwnerDraft(Object.assign({}, ownerDraft, { [open]: e.target.value })),
              }),
              '记忆里，这个叫法会换成「你」',
            ),
            一格(
              '记忆里指对方用',
              React.createElement('input', {
                style: Object.assign({}, S.inp, { width: 90 }),
                placeholder: 'ta',
                value: 称草稿[open] !== undefined ? 称草稿[open] : s.pronoun || 'ta',
                onChange: (e) => set称草稿(Object.assign({}, 称草稿, { [open]: e.target.value })),
              }),
              'ta / 她 / 他 —— 默认 ta，设成哪个就按哪个记',
            ),
            一格(
              '它自称什么',
              React.createElement('input', {
                style: Object.assign({}, S.inp, { width: 90 }),
                placeholder: '我',
                value: 自草稿[open] !== undefined ? 自草稿[open] : s.selfPronoun || '我',
                onChange: (e) => set自草稿(Object.assign({}, 自草稿, { [open]: e.target.value })),
              }),
              '它平时自称什么（本小姐、在下…），默认「我」',
            ),
            React.createElement(
              'div',
              { style: { display: 'flex', alignItems: 'center', gap: 10, marginTop: 4 } },
              React.createElement(
                'button',
                {
                  style: S.btn,
                  onClick: () =>
                    post('/names', {
                      session: open,
                      selfName: (selfDraft[open] !== undefined ? selfDraft[open] : s.selfName) || '',
                      ownerName: (ownerDraft[open] !== undefined ? ownerDraft[open] : s.ownerName) || '',
                      pronoun: (称草稿[open] !== undefined ? 称草稿[open] : s.pronoun) || 'ta',
                      selfPronoun: (自草稿[open] !== undefined ? 自草稿[open] : s.selfPronoun) || '我',
                    }).then((r) => {
                      setSelfDraft({})
                      setOwnerDraft({})
                      set称草稿({})
                      set自草稿({})
                      // 影响到旧记忆就先问一句，不偷偷改 ✓
                      if (r && r.称呼影响几条 > 0 && !r.称呼已改) {
                        setPronounAsk({ n: r.称呼影响几条, to: r.称呼 || '', 例子: r.称呼例子 || [], session: open })
                      } else {
                        setPronounAsk(null)
                      }
                      load()
                    }),
                },
                '存',
              ),
              React.createElement(
                'span',
                { style: Object.assign({}, S.dim, { fontSize: 12, flex: 1, lineHeight: 1.5 }) },
                '只改这个会话，别的会话各算各的；已有的记忆也会顺手洗一遍。',
              ),
            ),
          ),
          // ⭐ 改称呼影响到旧记忆时，就地在这个会话里问一句（不偷偷改）
          pronounAsk && pronounAsk.session === open
            ? React.createElement(
                'div',
                { style: Object.assign({}, S.askBox, { marginTop: 10 }) },
                React.createElement(
                  'div',
                  { style: { flex: 1 } },
                  React.createElement('div', null, '这个会话里有 ' + pronounAsk.n + ' 条旧记忆还写着旧的字。要一起改成「' + pronounAsk.to + '」吗？'),
                  (pronounAsk.例子 || []).slice(0, 2).map((e, i) =>
                    React.createElement('div', { key: i, style: Object.assign({}, S.dim, { fontSize: 12, marginTop: 2 }) }, '　「' + e.旧 + '」→「' + e.新 + '」'),
                  ),
                ),
                React.createElement(
                  'button',
                  {
                    style: S.btn,
                    onClick: () =>
                      post('/names', { session: open, pronoun: pronounAsk.to, applyToExisting: true }).then(() => {
                        setPronounAsk(null)
                        load()
                      }),
                  },
                  '一起改',
                ),
                React.createElement('button', { style: S.btn, onClick: () => setPronounAsk(null) }, '以后再说'),
              )
            : null,
          // ---- 2026-09-21 新加：她自己后台手动加一条 ----
          // 跟模型自己记是两回事：它记受上面那个开关管，**手动加不受管** ✓
          // （开关管的是「他自己记不记、注不注入」，管不到她手动写）
          React.createElement(
            'div',
            { style: Object.assign({}, S.h, { cursor: 'pointer', marginTop: 16 }), onClick: () => set加展开(!加展开) },
            (加展开 ? '▾ ' : '▸ ') + '增添记忆（开关关着也可添加）',
          ),
          加展开
            ? React.createElement(
                'div',
                { style: S.editBox },
                React.createElement(
                  'div',
                  { style: Object.assign({}, S.nameBox, { margin: '0 0 8px' }) },
                  React.createElement('div', { style: { flex: 'none', width: 44 } }, '加到哪里'),
                  React.createElement(
                    'select',
                    {
                      style: Object.assign({}, S.inp, { flex: 1, width: 'auto', minWidth: 160 }),
                      value: 加在谁 || open || '',
                      onChange: (e) => set加在谁(e.target.value),
                    },
                    (((d && d.sessions) || []).map((x) => React.createElement(
                      'option',
                      { key: x.id, value: x.id },
                      (x.title || ('…' + String(x.id).slice(-6))) + (x.enabled ? '' : '（没开记忆）'),
                    ))),
                  ),
                  React.createElement('span', { style: Object.assign({}, S.dim, { fontSize: 12 }) }, '默认是你正打开的这个'),
                ),
                React.createElement('textarea', {
                  style: Object.assign({}, S.area, { minHeight: 54 }),
                  placeholder: '一句话说清。人称：你自己是「我」，她是「她」——写「小明」会自动换成「我」。',
                  value: 加内容,
                  onChange: (e) => set加内容(e.target.value),
                }),
                React.createElement(
                  'div',
                  { style: Object.assign({}, S.nameBox, { margin: '8px 0 0' }) },
                  React.createElement('div', { style: { flex: 'none', width: 44 } }, '时间'),
                  React.createElement('input', {
                    style: Object.assign({}, S.inp, { flex: 1, width: 'auto', minWidth: 150 }),
                    placeholder: '这件事什么时候发生的（留空＝现在）',
                    value: 加时间,
                    onChange: (e) => set加时间(e.target.value),
                  }),
                  React.createElement('span', { style: Object.assign({}, S.dim, { fontSize: 12 }) }, '比如 2026-09-19 或 2026-09-19 14:30'),
                ),
                React.createElement(
                  'div',
                  { style: Object.assign({}, S.nameBox, { margin: '6px 0 0' }) },
                  React.createElement('div', { style: { flex: 'none', width: 44 } }, '重要'),
                  ['0', '0.5', '1'].map((v) =>
                    React.createElement(
                      'button',
                      {
                        key: v,
                        style: Object.assign({}, S.btn, String(加重要) === v ? { borderColor: '#5b8fd6', color: '#8fb8f0' } : null),
                        onClick: () => set加重要(v),
                      },
                      v === '0' ? '0 随口提过' : v === '0.5' ? '0.5 比较重要' : '1 非常重要',
                    ),
                  ),
                  React.createElement('input', {
                    style: Object.assign({}, S.inp, { width: 58 }),
                    value: 加重要,
                    onChange: (e) => set加重要(e.target.value),
                  }),
                  React.createElement('span', { style: Object.assign({}, S.dim, { fontSize: 12 }) }, '也能自己填 0~1'),
                ),
                React.createElement(
                  'div',
                  { style: Object.assign({}, S.nameBox, { margin: '6px 0 0' }) },
                  React.createElement('div', { style: { flex: 'none', width: 44 } }, '关键词'),
                  React.createElement('input', {
                    style: Object.assign({}, S.inp, { flex: 1, width: 'auto', minWidth: 150 }),
                    placeholder: '空格分开，方便以后被想起来（可留空）',
                    value: 加词,
                    onChange: (e) => set加词(e.target.value),
                  }),
                ),
                React.createElement(
                  'div',
                  { style: Object.assign({}, S.askBox, { margin: '8px 0 0' }) },
                  React.createElement('button', { style: S.btn, onClick: 提交一条 }, '加进这个会话'),
                  React.createElement(
                    'span',
                    { style: Object.assign({}, 加结果 && 加结果.ok ? S.ok : S.drop, { fontSize: 12 }) },
                    (加结果 && 加结果.文字) || '',
                  ),
                ),
                React.createElement(
                  'div',
                  { style: Object.assign({}, S.dim, { fontSize: 12, marginTop: 4 }) },
                  '加完记得点一下「开始扩词」—— 不然这条只有正文能搜到，检索词还是空的。',
                ),
              )
            : null,
          // ⚠ 记忆列表**默认折叠** —— 库里几百条的时候，它压在中间会把
          //   「提炼 / 扩词」那些按钮顶到很下面，她得一直翻才够得着 ✗
          React.createElement(
            'div',
            { style: { display: 'flex', gap: 8, alignItems: 'center', marginTop: 16 } },
            React.createElement(
              'div',
              { style: Object.assign({}, S.h, { cursor: 'pointer', margin: 0, flex: 1 }), onClick: () => set看记忆(!看记忆) },
              (看记忆 ? '▾ ' : '▸ ') + '记忆列表（' + 活着的.length + ' 条）',
            ),
            // ⭐⭐ 2026-09-22（反馈：「查重我们是不是还没做啊？我怎么没有找到按钮」）：
            //   ⚠⚠ 第一次我把它放进了**折叠起来的**记忆列表块里 ——
            //     不点开列表就看不见，那就等于没有按钮 ✗
            //     → 挪到**标题这一行**（这一行永远看得见）✓
            React.createElement(
              'button',
              {
                style: S.btn,
                title:
                  '找出库里「几乎一样」的记忆。自动去重只管召回和导入，管不到已经存着的。' +
                  '真重复能一键合；「汇总+明细」会列出来让你自己挑；合之前自动备份',
                onClick: () => 去查重(s),
              },
              '查重',
            ),
            // ⭐⭐ 2026-09-22（她的第十件）：**从会话生成档案**
            //   ⚠ 2026-11-04 停用：这条流程一直有 bug，已经由独立插件「星汐」(dsh-xingxi) 接管。
            //     点按钮**就在它下面**展开一小段提示 —— 不再写进 notes
            //     （那玩意儿在列表底下，列表没展开根本看不见，橙色字也太淡）。
            React.createElement(
              'div',
              { style: { display: 'flex', flexDirection: 'column', gap: 6, maxWidth: 320 } },
              React.createElement(
                'button',
                {
                  style: S.btn,
                  title: '生成档案：点一下看怎么做',
                  onClick: () => set星汐提示((v) => !v),
                },
                '从会话生成档案',
              ),
              星汐提示
                ? React.createElement(
                    'div',
                    {
                      style: {
                        fontSize: 11.5,
                        lineHeight: 1.7,
                        color: 'rgba(196,210,236,0.92)',
                        background: 'rgba(28,38,58,0.55)',
                        border: '1px solid rgba(120,150,205,0.25)',
                        borderRadius: 8,
                        padding: '7px 9px',
                      },
                    },
                    React.createElement('div', null, '改用独立插件「星汐」——它专门干这件事。'),
                    React.createElement(
                      'div',
                      { style: { marginTop: 4, fontFamily: 'monospace', fontSize: 11, color: '#9fd8ff' } },
                      'dsh plugin add dsh-xingxi',
                    ),
                    React.createElement('div', { style: { marginTop: 4, opacity: 0.75 } }, '装完侧栏会多一个「星汐」。'),
                  )
                : null,
            ),
            // ⭐⭐ 2026-09-22（她要的）：**批量删除** —— 勾了几条就显示几条
            //   ⚠ 二次确认：点这里**不删**，只出确认条；确认条上再点「确定删」才真删 ✓
            已选几条 > 0
              ? React.createElement(
                  'button',
                  {
                    style: S.btnDanger,
                    title: '把勾上的这几条收进「已删」（不是销毁，能找回来）。点它不会直接删，会先问一遍',
                    onClick: () => set批删问(true),
                  },
                  '批量删（' + 已选几条 + '）',
                )
              : null,
            已选几条 > 0
              ? React.createElement(
                  'button',
                  { style: S.btn, onClick: () => { set选中({}); set批删问(false) } },
                  '取消勾选',
                )
              : null,
          ),
          // ⭐ 2026-09-24：折叠着也能一眼看出「记了时间的」有多少 ——
          //   反馈那个「中间一坨」的根源就是 850 条里只有 188 条有日期，
          //   这个数字摆在标题下面，心里有底 ✓
          React.createElement(
            'div',
            { style: Object.assign({}, S.dim, { fontSize: 12, marginTop: 2 }) },
            '未被删除亦未被取代的记忆在此处可见' +
              (看层 ? '（现在只看' + 看层 + '层）' : ''),
          ),
          看记忆
            ? React.createElement(
                'div',
                null,
                // ---- 检索框：几百条的时候，靠翻是翻不到的 ----
                React.createElement(
                  'div',
                  { style: S.nameBox },
                  React.createElement('input', {
                    style: Object.assign({}, S.inp, { flex: 1, width: 'auto', minWidth: 140 }),
                    placeholder: '搜关键词',
                    title: '正文、原文、检索词、来源、编号都能搜',
                    value: 搜词,
                    onChange: (e) => set搜词(e.target.value),
                  }),
                  // 2026-12-09（主人定的）：搜索框右边不再放「清掉」按钮——要清空直接删字就行。
                  // ⭐⭐ 2026-12-09（主人定的）：这一排改成**按层看** —— 会话 / 区域 / 全局。
                  //   原来这里挤着「看：全部 / 日期 / 补日期 / 补标不淡 / 同一件事只留最新…」，
                  //   一次性的维护键收进「维护」折叠，主位只留三个层 ✓
                  ['会话', '区域', '全局'].map((层名) =>
                    React.createElement(
                      'button',
                      {
                        key: '层-' + 层名,
                        style: Object.assign(
                          {},
                          S.btn,
                          看层 === 层名
                            ? {
                                background:
                                  层名 === '全局'
                                    ? 'rgba(224,176,112,.22)'
                                    : 层名 === '区域'
                                      ? 'rgba(112,184,224,.20)'
                                      : 'rgba(160,160,160,.20)',
                                borderColor:
                                  层名 === '全局'
                                    ? 'rgba(224,176,112,.75)'
                                    : 层名 === '区域'
                                      ? 'rgba(112,184,224,.70)'
                                      : 'rgba(160,160,160,.60)',
                                color: 层名 === '全局' ? '#e0b070' : 层名 === '区域' ? '#7fb3e0' : 'inherit',
                              }
                            : null,
                        ),
                        title:
                          '只看「' + 层名 + '」这一层（' +
                          (层名 === '会话'
                            ? '只在这个会话里想得起来'
                            : 层名 === '区域'
                              ? '同一个工作区共用'
                              : '任何会话都想得起来') +
                          '）。再点一下回到全部',
                        onClick: () => set看层(看层 === 层名 ? '' : 层名),
                      },
                      '● ' + 层名 + ' ' + ({ 会话: 会话数, 区域: 区域数, 全局: 全局数 }[层名] || 0),
                    ),
                  ),
                  // 维护键收在这里（点开才出现）—— 给老数据做体检用的那几个
                  React.createElement(
                    'button',
                    {
                      style: S.btn,
                      title:
                        '给老数据做体检的那些键：补日期、补标「永远不淡」、重判一遍、' +
                        '检查记忆里的事实是否需更新、回退这次检查。平时收着，要用的时候点开',
                      onClick: () => set维护展开(!维护展开),
                    },
                    (维护展开 ? '▾ ' : '▸ ') + '维护',
                  ),
                  维护展开
                    ? React.createElement(
                        'div',
                        { style: { display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', padding: '6px 0 0' } },
                  // ⭐ 补日期：从正文里认出日期，只补没日期的（补之前自动备份）
                  没日期的 > 0
                    ? React.createElement(
                        'button',
                        {
                          style: S.btn,
                          title: '从正文里认出日期（09-17、8月26日…）。只补没日期的，已有的不动；补之前会自动备份',
                          onClick: () => setConfirm({ id: '*', kind: 'backfill' }),
                        },
                        '补日期（' + 没日期的 + '）',
                      )
                    : null,
                  // ⭐⭐ 2026-09-22：补标「永远不淡」——
                  //   提炼原来只改重要度、不碰分类，所以老记忆该不淡的没标上
                  没判过的 > 0
                    ? React.createElement(
                        'button',
                        {
                          style: S.btn,
                          title:
                            '拿模型一条条判「该不该一直记得」，判成要记一辈子的就标成「永远不淡」' +
                            '（会收进「长期事实」那一栏）。判过的不会重复问；动之前自动备份',
                          onClick: () => setConfirm({ id: '*', kind: 'stable' }),
                        },
                        '补标不淡（' + 没判过的 + '）',
                      )
                    : null,
                  // ⭐ 2026-09-22（反馈「判定太松了就得改」）：判据改严之后，
                  //   **已经判过的那批得用新判据重来一遍** —— 否则老结果一直留着 ✗
                  判过的 > 0
                    ? React.createElement(
                        'button',
                        {
                          style: S.btn,
                          title:
                            '把所有「判过」的标记清掉，用现在的判据从头判一遍。' +
                            '判据改过之后要用这个 —— 不然老结果一直留着。会重新调模型，动之前自动备份',
                          onClick: () => setConfirm({ id: '*', kind: 'restable' }),
                        },
                        '重判一遍（' + 判过的 + '）',
                      )
                    : null,
                  // ⭐⭐ 2026-09-23（第三步）：**老数据清洗补键** ✓
                  //   提炼只管以后；老条目本来就没键 → 这里单独过一遍
                  //   ⚠ 先「试几条」再真洗 —— 一条命令改几百条，得让她先看一眼 ✓
                  //   ⚠⚠ 按钮上**不许写「清洗补键」** —— 那是我自己造的词，她看不懂 ✗
                  //     改成说**它有什么用**：「讲同一件事的，只留最新那条」
                  没键的 > 0
                    ? React.createElement(
                        'button',
                        {
                          style: S.btn,
                          title:
                            '检查记忆里的事实是否需更新。\n' +
                            '比如「她身高一米七」和「她身高一米六八」事实相冲 —— ' +
                            '其中旧的那条会被打上「已被取代」：不会被删除，还能被恢复、也还能被想起来。\n' +
                            '光看句子像不像认不出来，所以要一条条问模型。\n' +
                            '⚠ 先点「试 8 条看看」看一眼它标的对不对，再决定要不要全跑。',
                          onClick: () => setConfirm({ id: '*', kind: 'washkeys' }),
                        },
                        '检查记忆里的事实是否需更新（' + 没键的 + '）',
                      )
                    : null,
                  // 补过了就想退回来（几百条自动改的，得能一键回到洗之前）✓
                  可撤的 > 0
                    ? React.createElement(
                        'button',
                        {
                          style: S.btn,
                          title:
                            '把这次自动打上的标签全清掉、被取代的也全放回来 —— 回到没跑之前。\n' +
                            '（只清自动打的 —— 你自己填的那些不动）',
                          onClick: () => setConfirm({ id: '*', kind: 'unwashkeys' }),
                        },
                        '回退此次检查并清除标签',
                      )
                    : null,
                      )
                    : null,
                ),
                // ⭐⭐ 2026-09-23：她说了「这个让人看不懂，写通俗一点的」——
                //   光按钮上有个名字不够，旁边得有一句人话解释它到底干嘛 ✓
                //   （只在按钮露着的时候出现，平时不占地方）
                维护展开 && 没键的 > 0
                  ? React.createElement(
                      'div',
                      { style: Object.assign({}, S.dim, { fontSize: 11, margin: '4px 0 0' }) },
                      '「检查记忆里的事实是否需更新」：记忆里的「事实」更新后，带有旧事实的记忆会被降权，' +
                        '但并非删除，它们依旧可以被想起',
                    )
                  : null,
                // ⭐⭐ 2026-09-23：跑过之后跟她交代一句「剩下的去哪儿了」✓
                //   模型会把一批判成「这条不用标」（一次性的、拿不准的）——
                //   那种**不标但算问过了**。不说明的话她会以为漏了/白跑了 ✗
                维护展开 && 判留空的 > 0
                  ? React.createElement(
                      'div',
                      { style: Object.assign({}, S.dim, { fontSize: 11, margin: '4px 0 0' }) },
                      '有 ' + 判留空的 + ' 条记忆难以核对或无事实记录，未加标签',
                    )
                  : null,
                confirm && confirm.kind === 'stable'
                  ? React.createElement(
                      'div',
                      { style: S.askBox },
                      React.createElement(
                        'div',
                        { style: { flex: 1 } },
                        '拿模型判一遍这 ' + 没判过的 + ' 条该不该「永远不淡」？',
                        React.createElement(
                          'div',
                          { style: Object.assign({}, S.dim, { fontSize: 12, marginTop: 2 }) },
                          '会调用模型（走你 DSH 里那个），一批 20 条慢慢跑。判过的不会重复问。',
                        ),
                      ),
                      React.createElement('button', { style: S.btnDanger, disabled: busy, onClick: () => 补不淡(false) }, busy ? '判着呢…' : '开始'),
                      React.createElement('button', { style: S.btn, onClick: () => setConfirm(null) }, '算了'),
                    )
                  : null,
                // ⭐ 重判：判据改过之后，把老结果清掉重来 ✓
                confirm && confirm.kind === 'restable'
                  ? React.createElement(
                      'div',
                      { style: S.askBox },
                      React.createElement(
                        'div',
                        { style: { flex: 1 } },
                        '把 ' + 判过的 + ' 条的「判过」标记全清掉，用现在的判据重判一遍？',
                        React.createElement(
                          'div',
                          { style: Object.assign({}, S.dim, { fontSize: 12, marginTop: 2 }) },
                          '判据改过之后要用这个 —— 不然老结果一直留着。会重新调模型（全库 ' +
                            (s.memories || []).length + ' 条，一批 20 条），动之前自动备份。',
                        ),
                      ),
                      React.createElement('button', { style: S.btnDanger, disabled: busy, onClick: () => 补不淡(true) }, busy ? '判着呢…' : '重判'),
                      React.createElement('button', { style: S.btn, onClick: () => setConfirm(null) }, '算了'),
                    )
                  : null,
                // ⭐⭐ 2026-09-23：清洗补键 —— 先「试几条」✓
                confirm && confirm.kind === 'washkeys'
                  ? React.createElement(
                      'div',
                      { style: S.askBox },
                      React.createElement(
                        'div',
                        { style: { flex: 1 } },
                        '是否核查 ' + 没键的 + ' 条记忆并打上标签？',
                        React.createElement(
                          'div',
                          { style: Object.assign({}, S.dim, { fontSize: 12, marginTop: 2 }) },
                          '为每条记忆做事实总结，若有两条记忆里的「事实」相冲，旧的记忆便会被打上「已被取代」的标签，' +
                            '如此鱼的记忆将不再上下矛盾。「已被取代」的记忆可被恢复。' +
                            '每次核查 8 条记忆，完成核对可能需要一定时间，请耐心等待',
                        ),
                      ),
                      React.createElement('button', { style: S.btn, disabled: busy, onClick: () => 洗键(true) }, busy ? '跑着呢…' : '先试 8 条看看'),
                      React.createElement('button', { style: S.btnDanger, disabled: busy, onClick: () => 洗键(false) }, busy ? '跑着呢…' : '全部开始'),
                      React.createElement('button', { style: S.btn, onClick: () => setConfirm(null) }, '算了'),
                    )
                  : null,
                // 撤退：把这次自动标的全撤掉
                confirm && confirm.kind === 'unwashkeys'
                  ? React.createElement(
                      'div',
                      { style: S.askBox },
                      React.createElement(
                        'div',
                        { style: { flex: 1 } },
                        '把这次自动打的 ' + 可撤的 + ' 个标签全清掉、被取代的也全放回来？',
                        React.createElement(
                          'div',
                          { style: Object.assign({}, S.dim, { fontSize: 12, marginTop: 2 }) },
                          '回到没跑之前的样子。只清自动打的 —— 你自己填的那些不动。' +
                            '记忆本身一条都不会被删。',
                        ),
                      ),
                      React.createElement('button', { style: S.btnDanger, disabled: busy, onClick: 撤销洗键 }, busy ? '撤着呢…' : '撤掉'),
                      React.createElement('button', { style: S.btn, onClick: () => setConfirm(null) }, '算了'),
                    )
                  : null,
                // ⭐⭐ 2026-09-23：**进度条**（跟补标那条分开，不互相盖）✓
                洗键进度.在跑 && 洗键进度.总 > 0
                  ? (() => {
                      const 百 = Math.round((洗键进度.已 / 洗键进度.总) * 100)
                      return React.createElement(
                        'div',
                        { style: Object.assign({}, S.editBox, { marginTop: 8 }) },
                        React.createElement(
                          'div',
                          { style: { fontSize: 13, marginBottom: 4 } },
                          '⭐ 正在核查记忆里的事实' + (洗键进度.干跑 ? '（先试几条）' : '') + '　跑着呢',
                        ),
                        React.createElement(
                          'div',
                          { style: { fontSize: 12, color: '#8a6d3b' } },
                          '已过 ' + 洗键进度.已 + ' / ' + 洗键进度.总 + ' 条（' + 百 + '%）' +
                            '　还剩 ' + Math.max(0, 洗键进度.总 - 洗键进度.已) + ' 条　（每批 8 条，跑着就动）',
                        ),
                      )
                    })()
                  : null,
                // ⭐⭐ 2026-09-22（她要的）：**补标/重判的进度条，就贴在按钮这一行下面** ✓
                //   点了才出现，没点就没有 —— 不跟提炼/扩词那条挤在一起 ✓
                补标进度.在跑 && 补标进度.总 > 0
                  ? (() => {
                      const 百 = Math.round((补标进度.已 / 补标进度.总) * 100)
                      return React.createElement(
                        'div',
                        { style: Object.assign({}, S.editBox, { marginTop: 8 }) },
                        React.createElement(
                          'div',
                          { style: { fontSize: 13, marginBottom: 4 } },
                          '⭐ ' + (补标进度.重判 ? '重判一遍' : '补标不淡') + '　跑着呢',
                        ),
                        React.createElement(
                          'div',
                          { style: S.barOut },
                          React.createElement('div', { style: Object.assign({}, S.barIn, { width: 百 + '%' }) }),
                        ),
                        React.createElement(
                          'div',
                          { style: Object.assign({}, S.dim, { fontSize: 12, marginTop: 4 }) },
                          '已判 ' + 补标进度.已 + ' / ' + 补标进度.总 + ' 条（' + 百 + '%）' +
                            '　还剩 ' + Math.max(0, 补标进度.总 - 补标进度.已) + ' 条' +
                            (补标进度.等 ? '　⚠ 撞限流了，正在等 ' + 补标进度.等 + ' 秒' : '　（每批 20 条，跑着就动）'),
                        ),
                      )
                    })()
                  : null,
                // ⭐⭐ 2026-09-22（她要的）：**批量删的二次确认条** ✓
                //   第一次点是「批量删（N）」，出这条；第二次点「确定删」才真删 ✓
                批删问 && 已选几条 > 0
                  ? React.createElement(
                      'div',
                      { style: S.confirm },
                      React.createElement(
                        'div',
                        { style: { flex: 1 } },
                        '要删掉这 ' + 已选几条 + ' 条吗？',
                        React.createElement(
                          'div',
                          { style: Object.assign({}, S.dim, { fontSize: 12, marginTop: 2 }) },
                          '不是销毁 —— 收进「已删」里，点开还能找回来。动之前也会自动备份。',
                        ),
                      ),
                      React.createElement('button', { style: S.btnDanger, disabled: busy, onClick: () => 批删(s) }, busy ? '删着…' : '确定删（' + 已选几条 + ' 条）'),
                      React.createElement('button', { style: S.btn, onClick: () => set批删问(false) }, '算了'),
                    )
                  : null,
                // ⚠⚠ 2026-09-22（我发现的）：`notes` 原来**只在第一级**渲染 ——
                //   而会话详情是 `if (open) return …` **提前返回**的，
                //   所以在详情页里 setNotes 的东西**一个字都看不到** ✗
                //   「补日期」「补标不淡」「查重」的结果提示全落在这儿 → 补一份 ✓
                // 2026-12-15（GPT 复核 #03）：notes 渲染挪到「已删记忆」那一栏前面（记忆列表折叠后照样看得见）。
                // ⭐⭐ 2026-09-22（她的第十件）：**从会话生成档案** 的面板
                //   四步分开 —— 因为第三步**调模型、花钱**，得让人看清再点 ✓
                生成开
                  ? React.createElement(
                      'div',
                      { style: Object.assign({}, S.editBox, { marginTop: 8 }) },
                      [
                        React.createElement(
                          'div',
                          { key: 'h', style: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' } },
                          React.createElement('b', null, '从会话生成档案'),
                          React.createElement(
                            'span',
                            { style: S.dim },
                            '把会话读一遍，提炼出一份长期档案（九章）。出好的档案再走「从旧档案导入」变成记忆条目。',
                          ),
                          React.createElement('div', { style: { flex: 1 } }),
                          React.createElement('button', { style: S.btn, onClick: () => set生成开(false) }, '收起'),
                        ),

                        // ① 选会话
                        React.createElement(
                          'div',
                          { key: 's', style: { marginTop: 8 } },
                          React.createElement('div', { style: S.dim }, '① 选会话' + (生成会话 ? '（这个工作区里找到 ' + 生成会话.length + ' 个）' : '（读着呢…）')),
                          生成会话 && 生成会话.length
                            ? React.createElement(
                                'div',
                                { style: { margin: '4px 0 0 8px', maxHeight: 260, overflow: 'auto' } },
                                生成会话.map((x) =>
                                  React.createElement(
                                    'label',
                                    { key: x.sid, style: { display: 'block', fontSize: 12, cursor: 'pointer', padding: '2px 0' } },
                                    React.createElement('input', {
                                      type: 'checkbox',
                                      checked: !!生成选[x.sid],
                                      onChange: () => set生成选(Object.assign({}, 生成选, { [x.sid]: !生成选[x.sid] })),
                                    }),
                                    // ⚠⚠ 2026-09-22（反馈：「不显示名字」）：
                                    //   光有 `session-a1b2c3d4-…` 这种**没法挑** —— 得显示标题 ✓
                                    ' ',
                                    React.createElement('span', { style: x.标题 ? null : S.dim }, x.标题 || '（没起名字）'),
                                    React.createElement(
                                      'span',
                                      { style: Object.assign({}, S.dim, { marginLeft: 6 }) },
                                      (x.话数 ? x.话数 + ' 句　' : '') + x.MB + ' MB　' + x.sid.slice(0, 12) + '…',
                                    ),
                                  ),
                                ),
                              )
                            : 生成会话
                              ? React.createElement(
                                  'div',
                                  { style: Object.assign({}, S.dim, { marginTop: 4 }) },
                                  '这个工作区里没找到会话（归档的、子代理跑出来的、空壳的都不列）',
                                )
                              : null,
                          // ⚠ 默认一个都不勾 —— 让用户自己挑（后面是要花钱的）✓
                          生成会话 && 生成会话.length
                            ? React.createElement(
                                'div',
                                { style: { marginTop: 4, display: 'flex', gap: 8, alignItems: 'center' } },
                                React.createElement(
                                  'button',
                                  {
                                    style: S.btn,
                                    onClick: () => {
                                      const 勾 = {}
                                      生成会话.forEach((x) => {
                                        勾[x.sid] = true
                                      })
                                      set生成选(勾)
                                    },
                                  },
                                  '全选',
                                ),
                                React.createElement('button', { style: S.btn, onClick: () => set生成选({}) }, '全不选'),
                                React.createElement('span', { style: S.dim }, '勾了 ' + 勾的sid().length + ' 个'),
                              )
                            : null,
                          // ⚠ 诊断：列表跟 DSH 对不上时，这几个数能看出卡在哪一道 ✓
                          // ⚠ 2026-11-03：诊断只在**一个会话都没列出来**时才显示。
                          //   有列表的时候它就是一大坨内部数字，挤在勾选框下面很难看。
                          生成诊断 && 生成会话 && 生成会话.length === 0
                            ? React.createElement(
                                'div',
                                { style: Object.assign({}, S.dim, { marginTop: 4, fontSize: 11 }) },
                                '磁盘上 ' + 生成诊断.文件夹里 + ' 个会话文件　归档 ' + 生成诊断.归档 + ' 个　可挑 ' + 生成诊断.筛完剩 + ' 个',
                                (生成诊断.被我筛掉的 || []).length
                                  ? React.createElement(
                                      'div',
                                      { style: { marginTop: 2 } },
                                      '筛掉的：' +
                                        (生成诊断.被我筛掉的 || [])
                                          .map((x) => (x.标题 || x.sid) + '（' + x.因 + '）')
                                          .join('　'),
                                    )
                                  : null,
                              )
                            : null,
                          React.createElement(
                            'div',
                            { style: { marginTop: 6, display: 'flex', gap: 8, flexWrap: 'wrap' } },
                            React.createElement(
                              'button',
                              { style: S.btn, disabled: busy || 勾的sid().length === 0, onClick: () => 算生成() },
                              '② 算一下要多少',
                            ),
                            React.createElement(
                              'span',
                              { style: S.dim },
                              !勾的sid().length ? '先勾几个会话' : '（这一步不调模型、不花钱；要读一遍会话、去重、切段，慢一点）',
                            ),
                          ),
                        ),

                        // ② 计划
                        生成计划
                          ? React.createElement(
                              'div',
                              { key: 'p', style: { marginTop: 8 } },
                              React.createElement(
                                'div',
                                { style: S.dim },
                                '② 算出来了：' + 生成计划.批数 + ' 批　' + 生成计划.天数 + ' 天　' +
                                  生成计划.总字.toLocaleString() + ' 字　粗算约 ' + 生成计划.token.toLocaleString() + ' token',
                              ),
                              React.createElement(
                                'div',
                                { style: Object.assign({}, S.dim, { marginTop: 2 }) },
                                '（每批最多 ' + 生成计划.每批字上限.toLocaleString() + ' 字；挑出来「不是聊天」的 ' +
                                  生成计划.挑出来 + ' 条没算进去）',
                              ),
                              React.createElement(
                                'div',
                                { style: { marginTop: 6, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' } },
                                React.createElement(
                                  'button',
                                  { style: S.btnDanger, disabled: busy, onClick: () => 跑生成() },
                                  busy ? '跑着呢…' : '③ 开始跑（会调模型、会花钱）',
                                ),
                                React.createElement(
                                  'span',
                                  { style: S.dim },
                                  '一批一批跑，跑完一批就把条目攒起来；下一批会带上「已经记过的」，同一件事不会收两遍',
                                ),
                              ),
                              (生成计划.会话 || []).length
                                ? React.createElement(
                                    'div',
                                    { style: Object.assign({}, S.dim, { marginTop: 4, fontSize: 12 }) },
                                    '会话情况：' +
                                      生成计划.会话
                                        .map((x) => (x.标题 || x.sid.slice(0, 12)) + '（独有 ' + x.独有 + '／副本 ' + x.副本 + '）')
                                        .join('　'),
                                  )
                                : null,
                            )
                          : null,

                        // ③ 进度
                        生成进度 && 生成进度.在跑
                          ? (() => {
                              const 百 = Math.round(((生成进度.批号 - 1) / 生成进度.批数) * 100)
                              return React.createElement(
                                'div',
                                { key: 'bar', style: { marginTop: 8 } },
                                React.createElement(
                                  'div',
                                  { style: S.barOut },
                                  React.createElement('div', { style: Object.assign({}, S.barIn, { width: 百 + '%' }) }),
                                ),
                                React.createElement(
                                  'div',
                                  { style: Object.assign({}, S.dim, { fontSize: 12, marginTop: 4 }) },
                                  '第 ' + 生成进度.批号 + ' / ' + 生成进度.批数 + ' 批（' + 百 + '%）' +
                                    '　已攒 ' + 生成条目.length + ' 条' +
                                    (生成进度.模型 ? '　' + 生成进度.模型 : ''),
                                ),
                              )
                            })()
                          : null,

                        // ④ 存到哪儿 —— ⚠⚠ 2026-09-22（反馈：「选了文件夹点了过后
                        //   再想换的话就会卡住，就没有那个选项了，就不能再修改了」）
                        //   两个毛病：
                        //     ① 这块原来在 `生成条目.length` 里面 —— **跑完才出现** ✗
                        //        → 挪到外面，面板一开就能设 ✓
                        //     ② 再点「选文件夹」时**不重新读目录**（`if (!生成目录列)`）——
                        //        看到的还是上次那份，像卡住 ✗ → 每次打开都重读 ✓
                        React.createElement(
                          'div',
                          { key: 'save', style: { marginTop: 8 } },
                          React.createElement(
                            'div',
                            { style: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' } },
                            React.createElement('b', null, '④ 存到哪儿'),
                            React.createElement('span', { style: S.dim }, '跑完就存到这个文件 —— 能直接改，也能点「选文件夹」挑'),
                          ),
                          React.createElement(
                            'div',
                            { style: Object.assign({}, S.nameBox, { marginTop: 6 }) },
                            React.createElement('div', { style: { flex: 'none', width: 72 } }, '存到'),
                            React.createElement('input', {
                              style: Object.assign({}, S.inp, { flex: 1, width: 'auto', minWidth: 140 }),
                              value: 生成存到,
                              placeholder: '要存的完整路径（比如 D:\\档案\\生成的档案.md）',
                              onChange: (e) => set生成存到(e.target.value),
                            }),
                            React.createElement(
                              'button',
                              {
                                style: S.btn,
                                onClick: () => {
                                  const 要开 = !生成选目录
                                  set生成选目录(要开)
                                  // ⚠ 每次打开都**重读一遍**（原来只在第一次读，再打开看到的是旧的）
                                  if (要开) {
                                    // 从当前路径所在的目录开始（拿不到就从盘符列表开始）
                                    const 起点 = /[\\/]/.test(生成存到) ? 生成存到.replace(/[\\/][^\\/]*$/, '') : ''
                                    post('/dirs', { path: 起点 })
                                      .then((r) => set生成目录列(r))
                                      .catch((e) => setNotes(['列不了目录：' + ((e && e.message) || e)]))
                                  }
                                },
                              },
                              生成选目录 ? '收起' : '选文件夹',
                            ),
                          ),
                          // 文件夹选择器（跟「从旧档案导入」那个是同一个接口）
                          生成选目录 && 生成目录列
                            ? React.createElement(
                                'div',
                                { style: { margin: '4px 0 0', padding: '6px 10px', borderRadius: 6, background: 'rgba(128,128,128,.10)', border: '1px solid rgba(128,128,128,.22)', fontSize: 12 } },
                                React.createElement(
                                  'div',
                                  { style: { display: 'flex', gap: 8, alignItems: 'center', marginBottom: 4 } },
                                  React.createElement('span', { style: S.dim }, 生成目录列.path ? '当前：' + 生成目录列.path : '选一个盘'),
                                  React.createElement('div', { style: { flex: 1 } }),
                                  // ⚠ 选择器里也放一个「收起」—— 别只能靠上面那个按钮
                                  React.createElement('button', { style: S.btn, onClick: () => set生成选目录(false) }, '收起'),
                                ),
                                生成目录列.ok === false
                                  ? React.createElement('div', { style: S.drop }, '✗ ' + (生成目录列.message || '列不了'))
                                  : React.createElement(
                                      'div',
                                      null,
                                      React.createElement(
                                        'div',
                                        { style: Object.assign({}, S.dim, { marginBottom: 4 }) },
                                        生成目录列.path
                                          ? '「' + 生成目录列.path + '」下的文件夹（点一下就进去）：'
                                          : '选一个盘：',
                                      ),
                                      React.createElement(
                                        'div',
                                        { style: { display: 'flex', gap: 10, flexWrap: 'wrap' } },
                                        生成目录列.parent
                                          ? React.createElement(
                                              'span',
                                              {
                                                style: S.link,
                                                onClick: () =>
                                                  post('/dirs', { path: 生成目录列.parent }).then((r) => set生成目录列(r)).catch(() => {}),
                                              },
                                              '↑ 上一级',
                                            )
                                          : null,
                                        (生成目录列.dirs || []).map((d) =>
                                          React.createElement(
                                            'span',
                                            {
                                              key: d.path,
                                              style: S.link,
                                              onClick: () =>
                                                post('/dirs', { path: d.path }).then((r) => set生成目录列(r)).catch(() => {}),
                                            },
                                            '📁 ' + d.name,
                                          ),
                                        ),
                                      ),
                                      // 「就用这个文件夹」—— 把路径拼成 <文件夹>\生成的档案.md
                                      生成目录列.path
                                        ? React.createElement(
                                            'div',
                                            { style: { marginTop: 6 } },
                                            React.createElement(
                                              'button',
                                              {
                                                style: S.btn,
                                                onClick: () => {
                                                  const p = String(生成目录列.path).replace(/[\\/]+$/, '')
                                                  set生成存到(p + '\\生成的档案.md')
                                                  set生成选目录(false)
                                                },
                                              },
                                              '就用这个文件夹',
                                            ),
                                            React.createElement(
                                              'span',
                                              { style: Object.assign({}, S.dim, { marginLeft: 8 }) },
                                              '→ 存成「生成的档案.md」（也可以先点进去子文件夹再点这个）',
                                            ),
                                          )
                                        : React.createElement(
                                            'div',
                                            { style: Object.assign({}, S.dim, { marginTop: 6 }) },
                                            '先点进一个盘，再点「就用这个文件夹」',
                                          ),
                                    ),
                              )
                            : null,
                        ),

                        // 攒下来的条目 + 存文件
                        // ⚠ 2026-10-26：原来只在「条目 > 0」时渲染 —— 0 条时界面上只留一句
                        //   「点『存成档案文件』」，按钮根本不存在，用户只能到处找 ✗
                        //   → 算过计划就画出来；0 条时按钮置灰、旁边写明为什么。
                        生成计划
                          ? React.createElement(
                              'div',
                              { key: 'r', style: { marginTop: 8 } },
                              React.createElement(
                                'div',
                                { style: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' } },
                                React.createElement('b', null, '攒了 ' + 生成条目.length + ' 条'),
                                React.createElement(
                                  'button',
                                  {
                                    style: S.btn,
                                    disabled: busy || !!(生成进度 && 生成进度.在跑) || !生成条目.length,
                                    onClick: () => 存生成(),
                                  },
                                  '存成档案文件',
                                ),
                                React.createElement(
                                  'span',
                                  { style: S.dim },
                                  生成条目.length
                                    ? '存成一份 markdown；然后再用下面的「从旧档案导入」把它变成记忆条目'
                                    : '还没有条目可存 —— 这一轮模型一条都没收（也可能输出被截断，诊断日志里有回文长度）',
                                ),
                              ),
                              生成条目.length
                                ? React.createElement(
                                    'div',
                                    { style: Object.assign({}, S.dim, { marginTop: 4, maxHeight: 200, overflow: 'auto', fontSize: 12, whiteSpace: 'pre-line' }) },
                                    生成条目.slice(0, 40).map((x) => x.章 + '|' + x.日期 + '|' + x.话).join('\n') +
                                      (生成条目.length > 40 ? '\n…（还有 ' + (生成条目.length - 40) + ' 条）' : ''),
                                  )
                                : null,
                            )
                          : null,

                        // 存好了
                        生成档
                          ? React.createElement(
                              'div',
                              { key: 'ok', style: { marginTop: 8 } },
                              React.createElement('div', null, '✓ 档案存到：' + 生成档.存到),
                              React.createElement(
                                'div',
                                { style: Object.assign({}, S.dim, { marginTop: 2 }) },
                                '共 ' + 生成档.条数 + ' 条' + (生成档.去掉重复 ? '（去掉了 ' + 生成档.去掉重复 + ' 条重复）' : ''),
                              ),
                            )
                          : null,
                      ],
                    )
                  : null,
                查重 && 查重开
                  ? React.createElement(
                      'div',                      { style: Object.assign({}, S.editBox, { marginTop: 8 }) },
                      [
                        React.createElement(
                          'div',
                          { key: '头', style: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' } },
                          React.createElement('b', null, '查重：'),
                          React.createElement('span', null, (查重.组 || []).length + ' 组、能少 ' + 查重.能少 + ' 条'),
                          React.createElement(
                            'span',
                            { style: S.dim },
                            '（真重复 ' + 查重.真重复组数 + ' 组 / 汇总+明细 ' + 查重.汇总组数 + ' 组）',
                          ),
                          React.createElement(
                            'button',
                            { style: S.btn, disabled: busy || !查重.真重复组数, onClick: () => 合重复(s, true) },
                            '一键合真重复（' + 查重.真重复组数 + ' 组）',
                          ),
                          React.createElement(
                            'button',
                            {
                              style: S.btn,
                              disabled: busy || !(查重.组 || []).some((g, i) => 查重合[i]),
                              onClick: () => 合重复(s, false),
                            },
                            '按我勾的合（' + (查重.组 || []).filter((g, i) => 查重合[i]).length + ' 组、少 ' +
                              (查重.组 || []).reduce((a, g, i) => a + (查重合[i] ? g.条们.length - 1 : 0), 0) + ' 条）',
                          ),
                          React.createElement(
                            'button',
                            {
                              style: S.btn,
                              title: '把「汇总+明细」那些也勾上。⚠ 一长一短，合了会丢短的里的细节',
                              onClick: () => {
                                const 全 = {}
                                ;(查重.组 || []).forEach((g, i) => {
                                  全[i] = true
                                })
                                set查重合(全)
                              },
                            },
                            '把「汇总+明细」也全勾上',
                          ),
                          React.createElement('button', { style: S.btn, onClick: () => { set查重(null); set查重开(false) } }, '收起'),
                        ),
                        React.createElement(
                          'div',
                          { key: '说明', style: Object.assign({}, S.dim, { fontSize: 12, marginTop: 4 }) },
                          '「真重复」= 两条长度差不多，合了安全，默认勾上；' +
                            '「汇总+明细」= 一长一短（长的把短的包住了），默认不勾 —— ' +
                            '长的那条未必真的包含了短的每个细节，合了会丢东西。要合哪一组，自己勾那一组。' +
                            '合掉的不销毁，收在「已删」里。',
                        ),
                      ]
                        .concat(
                          (查重.组 || []).slice(0, 60).map((g, i) =>
                            React.createElement(
                              'div',
                              {
                                key: 'g' + i,
                                style: { marginTop: 10, paddingTop: 8, borderTop: '1px solid rgba(128,128,128,.18)' },
                              },
                              [
                                React.createElement(
                                  'div',
                                  {
                                    key: 'h',
                                    style: { fontSize: 12, marginBottom: 4, display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' },
                                  },
                                  // ⭐⭐ 2026-09-23：每组一个「要合」的勾 —— 不勾的组「按我勾的合」不会碰 ✓
                                  React.createElement('input', {
                                    key: 'c',
                                    type: 'checkbox',
                                    checked: !!查重合[i],
                                    title: '勾上它，这一组才会被「按我勾的合」合掉',
                                    onChange: () => set查重合(Object.assign({}, 查重合, { [i]: !查重合[i] })),
                                  }),
                                  '第 ' + (i + 1) + ' 组 · ' + g.条们.length + ' 条 · ',
                                  React.createElement('b', { style: g.类型 === '真重复' ? S.ok : S.warn }, g.类型),
                                  查重合[i]
                                    ? null
                                    : React.createElement(
                                        'span',
                                        { style: Object.assign({}, S.dim, { fontSize: 11 }) },
                                        '（不参与）',
                                      ),
                                ),
                              ].concat(
                                g.条们.map((t) =>
                                  React.createElement(
                                    'label',
                                    {
                                      key: t.id,
                                      style: { display: 'flex', gap: 6, alignItems: 'flex-start', padding: '3px 0', cursor: 'pointer' },
                                    },
                                    [
                                      React.createElement('input', {
                                        key: 'r',
                                        type: 'radio',
                                        name: '查重组' + i,
                                        checked: 查重选[i] === t.id,
                                        onChange: () => set查重选(Object.assign({}, 查重选, { [i]: t.id })),
                                      }),
                                      React.createElement(
                                        'span',
                                        { key: 't', style: { flex: 1, minWidth: 0, overflowWrap: 'anywhere' } },
                                        t.text,
                                      ),
                                      React.createElement(
                                        'span',
                                        { key: 'n', style: Object.assign({}, S.dim, { fontSize: 11, whiteSpace: 'nowrap' }) },
                                        t.长 + ' 字',
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                            ),
                          ),
                        )
                        .concat(
                          (查重.组 || []).length > 60
                            ? [
                                React.createElement(
                                  'div',
                                  { key: '更多', style: Object.assign({}, S.dim, { marginTop: 8 }) },
                                  '（只画了前 60 组，先合这些再点一次查重）',
                                ),
                              ]
                            : [],
                        ),
                    )
                  : null,
                confirm && confirm.kind === 'backfill'
                  ? React.createElement(
                      'div',
                      { style: S.confirm },
                      React.createElement('span', { style: { flex: 1 } }, '从正文里补日期？只补那 ' + 没日期的 + ' 条没日期的，已有的不动（补之前会自动备份）。'),
                      React.createElement('button', { style: S.btn, onClick: 补日期 }, '补'),
                      React.createElement('button', { style: S.btn, onClick: () => setConfirm(null) }, '算了'),
                    )
                  : null,
                搜词 || 看层
                  ? React.createElement(
                      'div',
                      { style: Object.assign({}, S.dim, { fontSize: 12, margin: '0 0 6px' }) },
                      (看层
                        ? '当前仅显示「' + 看层 + '」记忆' + (搜词 ? '（筛出 ' + 过滤后.length + ' 条）' : '')
                        : '这里 ' + 过滤后.length + ' 条 / 共 ' + s.memories.length + ' 条') +
                        (过滤后.length === 0 ? ' —— 换几个字试试，或者点上面的「会话 / 区域 / 全局」换个层' : ''),
                    )
                  : null,
                React.createElement(
                  'div',
                  { style: { marginTop: 10 } },
                  // 2026-12-09（主人提的）：跟【设置】里绑定会话那个框一样 —— 带边框、圆角，列表只在框里上下滚。
                  React.createElement('div', { style: { border: '1px solid rgba(127,127,127,.28)', borderRadius: 10, padding: 6, background: 'rgba(127,127,127,.03)' } },
                    React.createElement('div', { 'data-em-scroll': '', style: { maxHeight: 520, overflowY: 'auto', overflowX: 'hidden' } },
                  过滤后.length === 0
                    ? React.createElement(
                        'div',
                        { style: S.dim },
                        搜词 ? '（没有含「' + 搜词 + '」的）' : '（这个范围里没有记忆）',
                      )
                    : (() => {
                        // ⭐⭐ 2026-09-22（她要的）：**「全部」视图里，不会淡的收进一个折叠的分组** ✓
                        //   原话：「那一行，我们是单独做一个收理的文件夹一样的，
                        //              不然的话那些就不需要露在外面」
                        //   ⭐ 又说：「**外面都是会淡的，里面才是不会淡的**，就不用管里面了」
                        //   → 外面只列**会淡的**；不会淡的（长期事实 + 没时间的）
                        //     塞进「▸ 不会淡的（N 条）」里，点开才看 ✓
                        const 上 = 画这个.slice(0, 画全部 ? 画这个.length : 一次最多画)
                        // ⚠ 搜的时候**不许折叠** —— 不然搜到了却看不见 ✗
                        //   （自检逮到的：搜「衣服」时匹配的那条是长期事实，被收进分组里了）
                        if (看层 || 搜词) return 上.map(一条记忆)
                        const 会淡的 = 上.filter((m) => !不会淡(m))
                        const 不淡的 = 上.filter(不会淡)
                        return [
                          ...会淡的.map(一条记忆),
                          不淡的.length
                            ? React.createElement(
                                'div',
                                { key: '事实组' },
                                React.createElement(
                                  'div',
                                  {
                                    style: Object.assign({}, S.h, { cursor: 'pointer', marginTop: 14 }),
                                    onClick: () => set看事实(!看事实),
                                  },
                                  (看事实 ? '▾ ' : '▸ ') + '不会淡的（' + 不淡的.length + ' 条）' + (不淡的.some((m) => m.层 === '全局') ? ' · 含全局 ' + 不淡的.filter((m) => m.层 === '全局').length + ' 条' : ''),
                                ),
                                React.createElement(
                                  'div',
                                  { style: Object.assign({}, S.dim, { fontSize: 12, marginBottom: 4 }) },
                                  '里面这些是长期事实（要记一辈子的事，不会淡）。' +
                                    '外面那些都会淡 —— 包括没记时间的（它们从「记下来的那天」开始淡）。',
                                ),
                                看事实 ? 不淡的.map(一条记忆) : null,
                              )
                            : null,
                        ]
                      })(),
                    ),
                  ),
                ),
                过滤后.length > 一次最多画
                  ? React.createElement(
                      'div',
                      { style: { margin: '6px 0 0', fontSize: 12 } },
                      画全部
                        ? React.createElement('span', { style: S.link, onClick: () => set画全部(false) }, '↑ 再次点击可收起 ' + (过滤后.length - 一次最多画) + ' 条记忆')
                        : React.createElement(
                            'span',
                            { style: S.link, onClick: () => set画全部(true) },
                            '还有 ' + (过滤后.length - 一次最多画) + ' 条更早的记忆未显示 —— 点击此处显示全部',
                          ),
                    )
                  : null,
              )
            : null,
          notes && notes.length
            ? React.createElement(
                'div',
                { style: Object.assign({}, S.warn, { margin: '8px 0', fontSize: 12, whiteSpace: 'pre-line' }) },
                '　· ' + notes.join('\n　· '),
              )
            : null,
          React.createElement(
            'div',
            null,
            React.createElement('div', { style: Object.assign({}, S.h, { cursor: 'pointer' }), onClick: () => setShowDeleted(!showDeleted) }, (showDeleted ? '▾ ' : '▸ ') + '已删记忆（' + 已删.length + ' 条）'),
            React.createElement('div', { style: Object.assign({}, S.dim, { fontSize: 12 }) }, '已删记忆在此处可见，可以恢复，也可以彻底删除'),
            showDeleted
              ? React.createElement(
                  'div',
                  { style: { marginTop: 6 } },
                  // ⭐⭐ 2026-09-22（反馈「你放在最下面的呀，你改到最上面去，
                  //     谁那么多条？如果有100条，我得翻到最下面才能全选吗？」）：
                  //   工具条原来在**列表最下面** —— 68 条就得翻到底才能点「全选」✗
                  //   → 挪到**最上面**，跟标题挨着 ✓
                  // ⭐⭐ 2026-09-23（反馈「点『清空』之后提示在最下面，看都看不到」）：
                  //   确认条原来渲染在**列表下面** —— 68 条就得翻到底才看得见那两句问话 ✗
                  //   （跟 0.9.7 修过的「工具条在最下面」是同一个毛病）
                  //   → 改成**就地替换工具条**：两样都在最上面，点了「清空」，
                  //     工具条那一格立刻变成确认条，不用滚 ✓
                  已删.length > 0 && confirm && confirm.kind === 'purgeall'
                    ? 确认条('把收着的 ' + 已删.length + ' 条全清掉？找不回来了。', '全清掉', 'purgeall', '*')
                    : null,
                  // ⭐⭐ 2026-09-23（反馈「这里没有批量找回呀」）：批量找回的确认
                  //   ⚠ 这个**不是销毁**（是往回捞），所以文案跟「清掉」正好相反
                  已删.length > 0 && !(confirm && confirm.kind === 'purgeall') && 批回问
                    ? React.createElement(
                        'div',
                        { style: S.confirm },
                        React.createElement(
                          'div',
                          { style: { flex: 1 } },
                          批回问.只合并
                            ? '把「合并掉的」那 ' + 已删.filter((m) => m.合并掉的 === true).length + ' 条全捞回来？'
                            : '把勾上的这 ' + 已选清几条 + ' 条捞回来？',
                          React.createElement(
                            'div',
                            { style: Object.assign({}, S.dim, { fontSize: 12, marginTop: 2 }) },
                            '捞回来之后它们又会被注入（跟原来一样）。不是销毁，随时能再删。',
                          ),
                        ),
                        React.createElement('button', { style: S.btn, disabled: busy, onClick: () => 批回(s, 批回问.只合并) }, busy ? '捞着…' : '确定找回'),
                        React.createElement('button', { style: S.btn, onClick: () => set批回问(false) }, '算了'),
                      )
                    : null,
                  已删.length > 0 && !(confirm && confirm.kind === 'purgeall') && !批回问 && 批清问 && 已选清几条 > 0
                    ? React.createElement(
                        'div',
                        { style: S.confirm },
                        React.createElement(
                          'div',
                          { style: { flex: 1 } },
                          '要彻底清掉这 ' + 已选清几条 + ' 条吗？',
                          React.createElement(
                            'div',
                            { style: Object.assign({}, S.dim, { fontSize: 12, marginTop: 2 }) },
                            '清掉就找不回来了（备份目录里可能还有一份）。想留就用「找回来」。',
                          ),
                        ),
                        React.createElement('button', { style: S.btnDanger, disabled: busy, onClick: () => 批清(s) }, busy ? '清着…' : '确定清掉（' + 已选清几条 + ' 条）'),
                        React.createElement('button', { style: S.btn, onClick: () => set批清问(false) }, '算了'),
                      )
                    : null,
                  已删.length > 0 && !(confirm && confirm.kind === 'purgeall') && !批回问 && !(批清问 && 已选清几条 > 0)
                    ? React.createElement(
                        'div',
                        // 2026-12-09（主人提的）：跟【记忆列表】那条搜索栏同一个灰框（S.nameBox），
                        //   搜索框放最左边，后面跟全选 / 批量 / 清空那排按钮。
                        { style: Object.assign({}, S.nameBox, { margin: '8px 0' }) },
                        React.createElement('input', {
                          style: Object.assign({}, S.inp, { flex: 1, width: 'auto', minWidth: 140 }),
                          placeholder: '搜关键词',
                          value: 删搜,
                          onChange: (e) => {
                            // 2026-12-15（GPT 复核 #03）：搜索词一变，旧的勾选和确认条都作废 ——
                            //   不然后台还留着看不见的勾选，一按「批量清掉」就清到屏外去了。
                            set删搜(e.target.value)
                            set选中清({})
                            set批清问(false)
                            set批回问(false)
                            setConfirm((c) => (c && (c.kind === 'purge' || c.kind === 'purgeall') ? null : c))
                          },
                        }),
                        // 2026-12-09（主人定的）：不放「清掉」按钮，要清空直接删字。
                        // ⭐ 一键全选 ✓
                        React.createElement(
                          'button',
                          {
                            style: S.btn,
                            title: '把这一栏里的全勾上（再点一下取消）',
                            onClick: () => {
                              if (已选清几条 === 已删看.length) {
                                set选中清({})
                                set批清问(false)
                                return
                              }
                              const 全 = {}
                              for (const m of 已删看) 全[m.id] = true
                              set选中清(全)
                            },
                          },
                          已选清几条 === 已删看.length && 已删看.length > 0 ? '取消全选' : '全选（' + 已删看.length + '）',
                        ),
                        // ⭐ 批量清掉（勾了几条就显示几条）—— 点了**不直接清**，先问一遍 ✓
                        已选清几条 > 0
                          ? React.createElement(
                              'button',
                              { style: S.btnDanger, onClick: () => set批清问(true) },
                              '批量清掉（' + 已选清几条 + '）',
                            )
                          : null,
                        // ⭐⭐ 2026-09-23（反馈「这里没有批量找回呀」）：**批量找回** ✓
                        已选清几条 > 0
                          ? React.createElement(
                              'button',
                              {
                                style: S.btn,
                                title: '把勾上的这几条从「已删」里捞回来（不是销毁，随时能再删）',
                                onClick: () => set批回问({ 只合并: false }),
                              },
                              '批量找回（' + 已选清几条 + '）',
                            )
                          : null,
                        // ⭐ 一键撤销整次合并：把「合并掉的」那批全捞回来 ✓
                        已删.filter((m) => m.合并掉的 === true).length > 0
                          ? React.createElement(
                              'button',
                              {
                                style: S.btn,
                                title: '把「合并掉的」那批全捞回来 —— 等于撤销整次合并',
                                onClick: () => set批回问({ 只合并: true }),
                              },
                              '撤销合并：全找回（' + 已删.filter((m) => m.合并掉的 === true).length + '）',
                            )
                          : null,
                        已选清几条 > 0
                          ? React.createElement(
                              'button',
                              { style: S.btn, onClick: () => { set选中清({}); set批清问(false); set批回问(false) } },
                              '取消勾选',
                            )
                          : null,
                        React.createElement('button', { style: S.btn, onClick: () => setConfirm({ id: '*', kind: 'purgeall' }) }, '把「已删记忆」清空'),
                      )
                    : null,
                  // 2026-12-09（主人提的）：跟【记忆列表】一样，套进带边框的滚动框里。
                  React.createElement('div', { style: { border: '1px solid rgba(127,127,127,.28)', borderRadius: 10, padding: 6, background: 'rgba(127,127,127,.03)', marginTop: 6 } },
                    React.createElement('div', { 'data-em-scroll': '', style: { maxHeight: 520, overflowY: 'auto', overflowX: 'hidden' } },
                  已删.length === 0
                    ? React.createElement('div', { style: S.dim }, '（空的）')
                    : 已删看.length === 0
                      ? React.createElement('div', { style: S.dim }, '（没有含「' + 删搜.trim() + '」的）')
                      : 已删看.slice(0, 删全部 ? 已删看.length : 一次最多画).map((m) =>
                        React.createElement(
                          'div',
                          { key: m.id, style: S.条 },
                          React.createElement(
                            'div',
                            { style: S.row },
                            // ⭐ 批量清掉：行首一个勾选框（跟上面那栏一样）
                            React.createElement('input', {
                              type: 'checkbox',
                              checked: !!选中清[m.id],
                              title: '勾上它，再点上面的「批量清掉」',
                              onChange: () => set选中清(Object.assign({}, 选中清, { [m.id]: !选中清[m.id] })),
                            }),
                            React.createElement('div', { style: Object.assign({}, S.dim, { width: 108, flex: 'none' }) }, '收于 ' + rel(m.deletedAt, now)),
                            React.createElement('div', { style: Object.assign({}, S.dim, { flex: 1, minWidth: 0, overflowWrap: 'anywhere', wordBreak: 'break-word' }) }, m.text),
                            React.createElement('div', { style: Object.assign({}, S.link, { flex: 'none', fontSize: 12, marginRight: 10 }), onClick: () => 删(m.id, 'restore') }, '找回来'),
                            React.createElement('div', { style: Object.assign({}, S.drop, { flex: 'none', fontSize: 12, cursor: 'pointer' }), onClick: () => setConfirm({ id: m.id, kind: 'purge' }) }, '彻底清掉'),
                          ),
                          confirm && confirm.id === m.id && confirm.kind === 'purge'
                            ? 确认条('彻底清掉就找不回来了（备份里可能还有）。', '确认清掉', 'purge', m.id)
                            : null,
                        ),
                      ),
                    ),
                  ),
                  // 2026-12-09（主人提的）：已删记忆超过 200 条时也有这两句 —— 一次只画前 200，点开再全画。
                  已删看.length > 一次最多画
                    ? React.createElement(
                        'div',
                        { style: { margin: '6px 0 0', fontSize: 12 } },
                        删全部
                          ? React.createElement('span', { style: S.link, onClick: () => set删全部(false) }, '↑ 再次点击可收起 ' + (已删看.length - 一次最多画) + ' 条记忆')
                          : React.createElement(
                              'span',
                              { style: S.link, onClick: () => set删全部(true) },
                              '还有 ' + (已删看.length - 一次最多画) + ' 条更早的记忆未显示 —— 点击此处显示全部',
                            ),
                      )
                    : null,
                  // ⭐⭐ 2026-09-24（她说的「那已被取代应该回回收站呀」）：
                  //   **被取代的**从主列表挪出来，收在回收站里（就在这一栏下面）✓
                  //   ⚠ 放在 `showDeleted ?` **里面** —— 跟回收站一起折叠 ✓
                  //     （放外面的话，回收站收起来了它们还杵在那儿，看着像两栏）
                  //
                  //   ⚠⚠ 它们**不在 `s.deleted` 里** —— 所以上面那排
                  //     「全选 / 批量清掉 / 把已删掉的清空」**碰不到它们**，
                  //     这是故意的：被取代是自动标的（可能几百条），
                  //     不该被「清空」连坐销毁（丢 157 条那次的教训）✗✗
                  // ⚠ 工具条和两个确认条**都在上面**了（见前面那段）——
                  //   原来「批量清掉」和「清空」的确认条渲染在这儿（列表最下面），
                  //   条数一多就看不见 ✗ → 挪走了，这里不再重复 ✓
                )
              : null,
          ),
                  // 2026-12-09（主人定的）：被取代的**不属于被删的**，搬出来跟【记忆列表】【已删记忆】平级，
                  //   一直显示（自己也能折叠），列表也套同款框。
                  被取代的.length
                    ? React.createElement(
                        'div',
                        { style: { marginTop: 16 } },
                        React.createElement(
                          'div',
                          { style: Object.assign({}, S.h, { cursor: 'pointer' }), onClick: () => setShowSuperseded(!showSuperseded) },
                          (showSuperseded ? '▾ ' : '▸ ') + '已被取代（' + 被取代的.length + ' 条）',
                        ),
                        React.createElement(
                          'div',
                          { style: Object.assign({}, S.dim, { fontSize: 12, marginBottom: 4 }) },
                          '已被取代的记忆在此处可见，可以恢复',
                        ),
                        showSuperseded
                          ? React.createElement('div', null,
                              // 2026-12-09（主人提的）：跟【记忆列表】【已删记忆】一样 —— 搜索栏也收进折叠里，展开才看得见。
                              React.createElement('div', { style: Object.assign({}, S.nameBox, { margin: '8px 0' }) },
                                React.createElement('input', {
                                  style: Object.assign({}, S.inp, { flex: 1, width: 'auto', minWidth: 140 }),
                                  placeholder: '搜关键词',
                                  value: 取代搜,
                                  onChange: (e) => set取代搜(e.target.value),
                                }),
                                // 2026-12-09（主人定的）：不放「清掉」按钮，要清空直接删字。
                              ),
                              React.createElement('div', { style: { border: '1px solid rgba(127,127,127,.28)', borderRadius: 10, padding: 6, background: 'rgba(127,127,127,.03)' } },
                                React.createElement('div', { 'data-em-scroll': '', style: { maxHeight: 520, overflowY: 'auto', overflowX: 'hidden' } },
                        取代看.length === 0
                          ? React.createElement('div', { style: S.dim }, '（没有含「' + 取代搜.trim() + '」的）')
                          : 取代看.slice(0, 取代全部 ? 取代看.length : 一次最多画).map((m) =>
                          React.createElement(
                            'div',
                            { key: m.id, style: S.条 },
                            React.createElement(
                              'div',
                              { style: S.row },
                              React.createElement(
                                'div',
                                { style: Object.assign({}, S.dim, { width: 108, flex: 'none' }) },
                                m.已被取代 && m.已被取代.作废于 ? '收于 ' + rel(m.已被取代.作废于, now) : '收起来了',
                              ),
                              React.createElement(
                                'div',
                                { style: { flex: '1 1 260px', minWidth: 200, overflowWrap: 'anywhere', wordBreak: 'break-word' } },
                                React.createElement(
                                  'span',
                                  { style: Object.assign({}, S.dim, { textDecoration: 'line-through', opacity: 0.62 }) },
                                  m.text,
                                ),
                              ),
                              React.createElement(
                                'div',
                                {
                                  style: Object.assign({}, S.link, { flex: 'none', fontSize: 12 }),
                                  title: '让它回来 —— 又能被想起来了（标错了 / 状态又变回来了）',
                                  onClick: () => 撤销作废(m.id),
                                },
                                '恢复',
                              ),
                            ),
                            m.已被取代 && m.已被取代.为什么
                              ? React.createElement(
                                  'div',
                                  {
                                    style: Object.assign({}, S.dim, {
                                      margin: '0 0 6px 104px',
                                      fontSize: 11,
                                      overflowWrap: 'anywhere',
                                      wordBreak: 'break-word',
                                    }),
                                  },
                                  '为什么收起来：' + m.已被取代.为什么 + '　·　原因：' + (m.已被取代.原因 || '不详（老记录，按历史看）'),
                                )
                              : null,
                          ),
                        ),
                              ),
                            ),
                          // 2026-12-09（主人提的）：已被取代超过 200 条时也分页，跟另外两栏一样。
                          取代看.length > 一次最多画
                            ? React.createElement(
                                'div',
                                { style: { margin: '6px 0 0', fontSize: 12 } },
                                取代全部
                                  ? React.createElement('span', { style: S.link, onClick: () => set取代全部(false) }, '↑ 再次点击可收起 ' + (取代看.length - 一次最多画) + ' 条记忆')
                                  : React.createElement(
                                      'span',
                                      { style: S.link, onClick: () => set取代全部(true) },
                                      '还有 ' + (取代看.length - 一次最多画) + ' 条更早的记忆未显示 —— 点击此处显示全部',
                                    ),
                              )
                            : null,
                          )
                          : null,
                      )
                    : null,
          // ⚠ 2026-09-22：**「备份」原来插在这里**（在「扩词」「导入」前面），
          //   可它后面跟的却是那两个区块 —— 看着像它俩的标题，其实只是句说明 ✗
          //   （「设置页面会不会有点乱」）
          //   → 挪到**末尾**，跟「这一页到底会怎么变」那些说明放一起 ✓
          React.createElement('div', null, 扩词区()),
          React.createElement(
            'div',
            { style: Object.assign({}, S.h, { cursor: 'pointer' }), onClick: () => setImpOpen(!impOpen) },
            (impOpen ? '▾ ' : '▸ ') + '从旧档案导入',
          ),
          React.createElement('div', { style: S.dim }, '把一个文件夹里的档案拆成一条条记忆，你挑完再导。文件夹在下面选。'),
          impOpen ? React.createElement('div', null, 导入区()) : null,
          tr && !强制
            ? React.createElement(
                'div',
                null,
                React.createElement('div', { style: S.h }, '最近一次召回（旧记录）'),
                React.createElement('div', { style: S.dim }, '线索：「' + String(tr.query || '').slice(0, 50) + '」'),
                React.createElement('div', { style: Object.assign({}, S.dim, { fontSize: 11, opacity: .6 }) },
                  '召回的记录现在记在【记录】页；这一栏是合并前那套检索留下的最后一笔（2026-12-11 之后不再更新）。'),
                (() => {
                  // ⚠ 按分数排再显示 —— 老记录是按**入库顺序**存的，
                  //   直接取前 12 条全是 0 分的老条目，看不出到底挑中了什么 ✗
                  //   （反馈：「这里为什么只有这些，该显示最近标中的」）
                  const 排好 = (tr.rows || []).slice().sort((a, b) => (b.P || 0) - (a.P || 0) || (b.C || 0) - (a.C || 0))
                  const 进去的 = 排好.filter((r) => !r.omission)
                  return React.createElement(
                    'div',
                    null,
                    React.createElement(
                      'div',
                      { style: Object.assign({}, S.dim, { fontSize: 12, margin: '2px 0 4px' }) },
                      进去的.length
                        ? '✓ 挑中并塞进去了 ' + 进去的.length + ' 条（排在最前面）'
                        : '这次一条都没挑中（线索跟记忆对不上）',
                    ),
                    排好.slice(0, 20).map((r, i) => {
                      const mm = s.memories.find((x) => x.id === r.id) || (s.deleted || []).find((x) => x.id === r.id)
                      const why = r.omission
                        ? { hard_gate: '没命中线索', below_threshold: '分数不够', limit: '超过条数上限', budget: '超过字数上限', duplicate: '跟另一条重复', fact_cap: '长期事实占满了名额' }[r.omission] || r.omission
                        : { assembled: '进去了', consumed: '像是用上了', invalidated: '已失效' }[r.status] || '进去了'
                      const 色 = r.omission
                        ? S.drop
                        : r.status === 'consumed'
                          ? S.ok
                          : S.dim
                      return React.createElement(
                        'div',
                        { key: i, style: Object.assign({}, S.row, S.条) },
                        React.createElement(
                          'div',
                          { style: { flex: 1 } },
                          (r.omission ? '　' : '✓ ') + String((mm && mm.text) || r.id).slice(0, 60),
                        ),
                        React.createElement('div', { style: Object.assign({}, S.dim, { width: 54 }) }, 'C ' + r.C),
                        React.createElement('div', { style: Object.assign({}, S.dim, { width: 54 }) }, 'P ' + r.P),
                        React.createElement('div', { style: Object.assign({}, 色, { width: 96 }) }, why + (r.timeHit ? ' ⭐' : '')),
                      )
                    }),
                  )
                })(),
                React.createElement(
                  'div',
                  { style: Object.assign({}, S.dim, { fontSize: 12, marginTop: 6 }) },
                  '「进去了」= 这一轮塞进提示词了；「像是用上了」= 她回复里的实词跟这条重合得多（这是猜的）；「已失效」= 这条后来被删了或改过。',
                ),
              )
            : null,
          // ⭐ 2026-09-22：说明都放末尾（原来「备份」插在中间，看着像别的区块的标题）
          React.createElement('div', { style: S.h }, '备份'),
          React.createElement(
            'div',
            { style: S.dim },
            '记忆一变就会自动备份：上一版存在同目录的 .bak，另外每天存一份，留 14 天。' +
              '「补日期」「补标不淡」「改」「删」之前也都会先备一份。',
          ),
        )
      }

      // ---- 第一级：会话列表 + 参数 ----
      const spec = (d.spec || []).slice()
      const byKey = {}
      for (const s of spec) byKey[s.key] = s
      const WK = spec.filter((s) => s.group === 'weight').map((s) => s.key)

      const setOne = (k, native) => {
        // 函数式更新 —— 连着改两格不会互相覆盖 ✓
        setParams((prev) => Object.assign({}, prev, { [k]: native }))
        if (WK.indexOf(k) >= 0) setPin(k)
        setNotes(null)
      }

      const wSum = WK.length ? Math.round(WK.reduce((a, k) => a + toPct(params[k] || 0), 0) * 10) / 10 : 0

      // 2026-09-21 修版式：原来五个东西挤在一行里（标签写死 110px ＋ 一整句长提示），
      // flexWrap 一装不下就拆散成「一行一个」；而 9 个字的标签在 110px 盒子里还会自己折行
      // —— 她看到那个孤零零的「活」就是「没写时间的算多鲜活」的尾巴。
      // 现在拆两行：① 标签＋数字＋单位＋范围（短，不会挤）② 提示独占一行，自己换行。
      // 单位没写就不占位（原来会留一个空的 20px 盒子）。
      const oneRow = (s) => {
        const isW = s.group === 'weight'
        const lo = isW ? toPct(s.min) : s.min
        const hi = isW ? toPct(s.max) : s.max
        const cur = isW ? toPct(params[s.key]) : params[s.key]
        const typing = editing && editing.key === s.key
        const unit = isW ? '%' : s.unit || ''
        const head = [
          React.createElement('span', { key: 'lbl', style: { flex: '0 0 auto' } }, s.label),
          React.createElement('input', {
            key: 'inp',
            type: 'number',
            style: S.inp,
            min: lo,
            max: hi,
            step: isW ? 0.1 : s.step,
            value: typing ? editing.text : String(cur),
            onChange: (e) => {
              const t = e.target.value
              setEditing({ key: s.key, text: t })
              const n = Number(t)
              if (t !== '' && isFinite(n)) setOne(s.key, isW ? fromPct(n) : n)
            },
            onBlur: () => setEditing(null),
          }),
        ]
        if (unit) head.push(React.createElement('span', { key: 'unit', style: S.dim }, unit))
        head.push(React.createElement('span', { key: 'rng', style: Object.assign({}, S.dim, { fontSize: 11, opacity: 0.75 }) }, '（' + lo + ' ~ ' + hi + '）'))
        return React.createElement(
          'div',
          { key: s.key, style: { margin: '7px 0' } },
          React.createElement('div', { style: { display: 'flex', alignItems: 'baseline', gap: 6, flexWrap: 'wrap' } }, head),
          s.tip
            ? React.createElement('div', { style: Object.assign({}, S.dim, { fontSize: 12, marginTop: 2, lineHeight: 1.5 }) }, s.tip)
            : null,
        )
      }

      const save = (body) => {
        setBusy(true)
        setNotes(null)
        post('/policy', body)
          .then((r) => {
            if (r && r.policy) setParams(Object.assign({}, r.policy))
            setNotes((r && r.notes) || [])
            setBusy(false)
            load()
          })
          .catch((e) => {
            setBusy(false)
            setNotes(['保存失败：' + ((e && e.message) || e)])
          })
      }

      // ⭐ 2026-11-04：工作区模式下，称呼/自称按**工作区**改（同一个工作区共用一份记忆）
      //   打开工作区模式就整块展开，不再折在「改」后面
      const 工作区一格 = (标签, 节点, 说明) =>
        React.createElement(
          'div',
          { style: { display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 } },
          React.createElement('span', { style: { flex: 'none', width: 110, fontSize: 13 } }, 标签),
          节点,
          React.createElement('span', { style: Object.assign({}, S.dim, { fontSize: 12, flex: 1, lineHeight: 1.5 }) }, 说明),
        )
      const 工作区块 =
        d.模式 === 'workspace' && (d.工作区们 || []).length
          ? [
              React.createElement('div', { key: 'wsh', style: S.h }, '按工作区改'),
              React.createElement(
                'div',
                { key: 'wst', style: S.dim },
                '工作区模式下，同一个工作区的会话共用一份记忆 —— 昵称、称呼、人称也跟着共用一份，在这里改一次就够。',
              ),
              ...(d.工作区们 || []).map((g) => {
                const 取名 = () => (selfDraft[g.键] !== undefined ? selfDraft[g.键] : g.selfName || '')
                const 取称呼 = () => (ownerDraft[g.键] !== undefined ? ownerDraft[g.键] : g.ownerName || '')
                const 取人称 = () => (称草稿[g.键] !== undefined ? 称草稿[g.键] : g.pronoun || 'ta')
                const 取自称 = () => (自草稿[g.键] !== undefined ? 自草稿[g.键] : g.selfPronoun || '我')
                return React.createElement(
                  'div',
                  { key: 'ws-' + g.键, style: Object.assign({}, S.条, { display: 'block', padding: '8px 0' }) },
                  React.createElement(
                    'div',
                    { style: { display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 } },
                    React.createElement('span', { style: { fontSize: 13, fontWeight: 600 } }, g.名 || g.工作区),
                    React.createElement('span', { style: S.dim, title: g.路径 || '' }, (g.会话 || []).length + ' 间会话 · ' + (g.条数 || 0) + ' 条记忆'),
                  ),
                  React.createElement(
                        'div',
                        { style: { padding: '10px 12px', borderRadius: 8, border: '1px solid rgba(128,128,128,.22)', background: 'rgba(127,127,127,.05)' } },
                        工作区一格(
                          '它自己叫什么',
                          React.createElement('input', {
                            style: Object.assign({}, S.inp, { width: 160 }),
                            placeholder: '它在这儿的名字',
                            value: 取名(),
                            onChange: (e) => setSelfDraft(Object.assign({}, selfDraft, { [g.键]: e.target.value })),
                          }),
                          '记忆里，它的名字会换成「我」',
                        ),
                        工作区一格(
                          '它怎么称呼你',
                          React.createElement('input', {
                            style: Object.assign({}, S.inp, { width: 160 }),
                            placeholder: '它平时怎么叫你（小名、昵称都行）',
                            value: 取称呼(),
                            onChange: (e) => setOwnerDraft(Object.assign({}, ownerDraft, { [g.键]: e.target.value })),
                          }),
                          '记忆里，这个叫法会换成「你」',
                        ),
                        工作区一格(
                          '记忆里指对方用',
                          React.createElement('input', {
                            style: Object.assign({}, S.inp, { width: 90 }),
                            placeholder: 'ta',
                            value: 取人称(),
                            onChange: (e) => set称草稿(Object.assign({}, 称草稿, { [g.键]: e.target.value })),
                          }),
                          'ta / 她 / 他 —— 默认 ta',
                        ),
                        工作区一格(
                          '它自称什么',
                          React.createElement('input', {
                            style: Object.assign({}, S.inp, { width: 90 }),
                            placeholder: '我',
                            value: 取自称(),
                            onChange: (e) => set自草稿(Object.assign({}, 自草稿, { [g.键]: e.target.value })),
                          }),
                          '它平时自称什么（本小姐、在下…），默认「我」',
                        ),
                        React.createElement(
                          'div',
                          { style: { display: 'flex', alignItems: 'center', gap: 10, marginTop: 4 } },
                          React.createElement(
                            'button',
                            {
                              style: S.btn,
                              onClick: () =>
                                post('/names', {
                                  session: g.键,
                                  selfName: 取名(),
                                  ownerName: 取称呼(),
                                  pronoun: 取人称() || 'ta',
                                  selfPronoun: 取自称() || '我',
                                }).then((r) => {
                                  setSelfDraft({})
                                  setOwnerDraft({})
                                  set称草稿({})
                                  set自草稿({})
                                  if (r && r.称呼影响几条 > 0 && !r.称呼已改) {
                                    setPronounAsk({ n: r.称呼影响几条, to: r.称呼 || '', 例子: r.称呼例子 || [] })
                                  } else {
                                    setPronounAsk(null)
                                  }
                                  load()
                                }),
                            },
                            '存',
                          ),
                          React.createElement(
                            'span',
                            { style: Object.assign({}, S.dim, { fontSize: 12, flex: 1, lineHeight: 1.5 }) },
                            '这个工作区里所有会话一起生效；已有的记忆也会顺手洗一遍。',
                          ),
                        ),
                      ),
                )
              }),
            ]
          : []

      const blocks = []
      for (const [gid, gname, gtip] of GROUPS) {
        const rows = spec.filter((s) => s.group === gid)
        if (!rows.length) continue
        blocks.push(React.createElement('div', { key: gid, style: S.h }, gname))
        blocks.push(React.createElement('div', { key: gid + '-tip', style: S.dim }, gtip))
        if (gid === 'weight') {
          blocks.push(
            React.createElement(
              'div',
              { key: 'wsum', style: { margin: '8px 0 2px' } },
              React.createElement('span', { style: { display: 'inline-block', width: 110 } }, '合计'),
              React.createElement('span', { style: wSum === 100 ? S.ok : S.warn, fontWeight: 600 }, wSum + '%'),
              wSum === 100
                ? React.createElement('span', { style: Object.assign({}, S.dim, { marginLeft: 10, fontSize: 12 }) }, '正好 ✓')
                : React.createElement('span', { style: Object.assign({}, S.dim, { marginLeft: 10, fontSize: 12 }) }, '不是 100% —— 保存时会自动调平'),
            ),
          )
        }
        for (const s of rows) blocks.push(oneRow(s))
      }

      return React.createElement(
        'div',
        { style: S.wrap },
        React.createElement(
          'div',
          { style: { display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 10 } },
          React.createElement('span', { style: { fontSize: 15, fontWeight: 600 } }, '鱼的记忆'),
          React.createElement('span', { style: Object.assign({}, S.dim, { fontSize: 12 }) }, 'v' + (d.version || '?')),
        ),
        React.createElement('div', { style: Object.assign({}, S.h, { marginTop: 0 }) }, '哪些会话用记忆'),
        React.createElement(
          'div',
          { style: S.dim },
          '装好就是开着的 —— 每个会话都能记、也能读。想给某个会话单独关掉，点它右边那个「关」。每个会话一份记忆，淡了只是不容易被想起来，不会删。',
        ),
        // ⭐ 工作区模式：按工作区改称呼（同一个工作区共用一份记忆）
        ...工作区块,
        // ⭐ 2026-11-04：这两格搬到「每个会话」那张卡里去了 ——
        //   一般人都是一间会话一个对象，吊在外面既不好找，也跟会话卡里的说法对不上。
        pronounAsk && !open
          ? React.createElement(
              'div',
              { style: S.askBox },
              React.createElement(
                'div',
                { style: { flex: 1 } },
                React.createElement('div', null, '已有 ' + pronounAsk.n + ' 条旧记忆里还写着旧的字。要一起改成「' + pronounAsk.to + '」吗？'),
                (pronounAsk.例子 || []).slice(0, 2).map((e, i) =>
                  React.createElement('div', { key: i, style: Object.assign({}, S.dim, { fontSize: 12, marginTop: 2 }) }, '　「' + e.旧 + '」→「' + e.新 + '」'),
                ),
              ),
              React.createElement(
                'button',
                {
                  style: S.btn,
                  onClick: () =>
                    post('/names', { session: pronounAsk.session || '', pronoun: pronounAsk.to, applyToExisting: true }).then(() => {
                      setPronounAsk(null)
                      load()
                    }),
                },
                '一起改',
              ),
              React.createElement('button', { style: S.btn, onClick: () => setPronounAsk(null) }, '以后再说'),
            )
          : null,
        // ⭐ 1.3.4：**总开关**（管整个插件）+ 下面每个会话自己的开关
        //   放同一块，是因为它们管的是同一件事（记不记），只是范围不同。
        React.createElement(
          'div',
          { style: Object.assign({}, S.row, S.条, { alignItems: 'center' }) },
          React.createElement(
            'button',
            {
              style: Object.assign({}, S.btn, {
                flex: 'none',
                color: d.全局开关 !== false ? '#8fd0a0' : 'inherit',
                borderColor: d.全局开关 !== false ? 'rgba(143,208,160,.6)' : 'rgba(128,128,128,.35)',
              }),
              disabled: busy,
              onClick: () => {
                setBusy(true)
                post('/global', { on: d.全局开关 === false })
                  .then(() => {
                    setBusy(false)
                    load()
                  })
                  .catch(() => setBusy(false))
              },
            },
            (d.全局开关 !== false ? '● ' : '○ ') + 'remember 工具',
          ),
          React.createElement(
            'div',
            { style: Object.assign({}, S.dim, { flex: 1, minWidth: 0 }) },
            d.全局开关 !== false
              ? '所有会话都能记、也能读。单独不想要哪个，用下面那一行关掉。'
              : '全关着 —— 哪个会话都不记也不读，工具列表里也不会出现它。',
          ),
        ),
        // ⭐ 1.4.5：记忆按什么归类 —— 按会话 / 按工作区
        React.createElement(
          'div',
          { style: Object.assign({}, S.row, S.条, { alignItems: 'center' }) },
          React.createElement(
            'button',
            {
              style: Object.assign({}, S.btn, {
                flex: 'none',
                color: d.模式 === 'workspace' ? '#8fd0a0' : 'inherit',
                borderColor: d.模式 === 'workspace' ? 'rgba(143,208,160,.6)' : 'rgba(128,128,128,.35)',
              }),
              disabled: busy,
              onClick: () => {
                const 要切 = d.模式 === 'workspace' ? 'session' : 'workspace'
                if (要切 !== 'workspace') {
                  // 切回按会话：不涉及合并，直接切
                  setBusy(true)
                  post('/mode', { 模式: 要切 }).then(() => { setBusy(false); load() }).catch(() => setBusy(false))
                  return
                }
                // 切成按工作区：先**试算**（每间会话现有几条、并完剩几条），看清楚再决定
                setBusy(true)
                post('/merge-workspace', { 试算: true })
                  .then((j) => {
                    setBusy(false)
                    const 报告 = (j && j.报告) || []
                    if (!j || !j.ok || !报告.length) {
                      // 没有可并的（都还是空的）→ 直接切
                      setBusy(true)
                      post('/mode', { 模式: 要切 }).then(() => { setBusy(false); load() }).catch(() => setBusy(false))
                      return
                    }
                    set并入(报告)
                  })
                  .catch(() => setBusy(false))
              },
            },
            (d.模式 === 'workspace' ? '按工作区' : '按会话'),
          ),
          React.createElement(
            'div',
            { style: Object.assign({}, S.dim, { flex: 1, minWidth: 0 }) },
            d.模式 === 'workspace'
              ? '整个工作区共用一个记忆库 —— 新开的会话自动接上，归档旧会话记忆也不会跟着走。'
              : '每个会话各记各的。会话开久了变卡、要归档换新会话时，切成「按工作区」就接得上了。',
          ),
        ),
        合并预览(),
        (d.sessions || []).map((s) =>
          React.createElement(
            'div',
            { key: s.id, style: Object.assign({}, S.row, S.条) },
            React.createElement(
              'button',
              {
                style: Object.assign({}, S.btn, {
                  flex: 'none',
                  width: 56,
                  color: s.enabled ? '#8fd0a0' : 'inherit',
                  borderColor: s.enabled ? 'rgba(143,208,160,.6)' : 'rgba(128,128,128,.35)',
                }),
                disabled: busy,
                onClick: () => {
                  setBusy(true)
                  post('/toggle', { session: s.id, on: !s.enabled })
                    .then(() => {
                      setBusy(false)
                      load()
                    })
                    .catch(() => setBusy(false))
                },
              },
              s.enabled ? '● 开' : '○ 关',
            ),
            React.createElement('div', { style: Object.assign({}, S.link, { flex: 1, minWidth: 0, overflowWrap: 'anywhere' }), onClick: () => setOpen(s.id) }, s.title || s.id.slice(0, 24)),
            s.live ? null : React.createElement('div', { style: Object.assign({}, S.dim, { width: 48, fontSize: 12 }) }, '不在线'),
            React.createElement('div', { style: Object.assign({}, S.dim, { width: 60 }) }, s.count + ' 条'),
            React.createElement('div', { style: Object.assign({}, S.dim, { width: 90 }) }, s.lastTrace ? rel(s.lastTrace, now) : '—'),
          ),
        ),
        // ⭐ 2026-09-22（「设置页面会不会有点乱」）：**参数默认收起来** ✓
        //   那是**调一次就不动**的东西，原来直接铺在会话列表下面，占了大半屏，
        //   把常用的（会话列表）挤到上面去了。收成一行，想看再点开 ✓
        React.createElement(
          'div',
          { style: Object.assign({}, S.h, { cursor: 'pointer' }), onClick: () => set看参数(!看参数) },
          (看参数 ? '▾ ' : '▸ ') + '参数（调一次就不动的东西，点开调）',
        ),
        看参数
          ? React.createElement(
              'div',
              null,
              React.createElement('div', { style: S.dim }, '这些是所有会话共用的。每项都有范围，超出会被收到范围内。'),
              blocks,
              React.createElement(
                'div',
                { style: { marginTop: 12, display: 'flex', gap: 8, alignItems: 'center' } },
                React.createElement(
                  'button',
                  { style: S.btn, disabled: busy, onClick: () => save(Object.assign({}, params, { pin })) },
                  busy ? '保存中…' : '保存参数',
                ),
                React.createElement('button', { style: S.btn, disabled: busy, onClick: () => save({ reset: true }) }, '恢复默认'),
                React.createElement('button', { style: S.btn, disabled: busy, onClick: () => load() }, '刷新'),
              ),
            )
          : null,
        notes && notes.length
          ? React.createElement(
              'div',
              { style: Object.assign({}, S.warn, { marginTop: 8, fontSize: 12, whiteSpace: 'pre-line' }) },
              '　· ' + notes.join('\n　· '),
            )
          : null,
        React.createElement('div', { style: S.h }, '看某个会话'),
        React.createElement('div', { style: S.dim }, '点上面的会话名字'),
      )
    }

    function apply(ctx) {
      // 2026-12-03：并进【铸心】的设置页了（「记忆仓库」页签），这里不再单独占左侧栏一项。
      // 想退回单独入口：删掉下面这行 return，再把铸心构建里的 ④b 段去掉。
      return
      const slots = ctx.get('slots')
      if (slots === undefined) return
      slots.inject('settings.section', () =>
        slots.register(
          {
            name: 'settings.section',
            id: 'memory',
            order: 51,
            label: () => '鱼的记忆',
          },
          () => React.createElement('div', null, React.createElement(更新条), React.createElement(Section)),
        ),
      )
    }

      exports.Section = Section
      return module.exports
    }
    const 鱼记忆 = 鱼记忆模块(require)

    return {
      inject: ['slots'],
      apply(ctx) {
        const style = document.createElement('style')
        style.setAttribute('data-plugin-css', 'dsh-emotion-memory')
        style.textContent = CSS
        document.head.appendChild(style)
        ctx.effect(() => () => style.remove(), 'dsh-emotion-memory: css')
        const slots = (typeof ctx.get === 'function' ? ctx.get('slots') : undefined) || ctx.slots
        if (!slots) return
        slots.inject('settings.section', () => slots.register(
          { name: 'settings.section', id: 'emotion-memory', order: 41, label: '铸心' },
          () => h(Panel),
        ))
      },
    }
  },
})




