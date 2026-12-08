# 铸心里的 PAD：用到了哪些论文，哪些是我们自己拍的

> 写给想了解依据的人 · 2026-12-05
> 对象：DSH 宿主内的自研插件 `dsh-whale-heart`（【铸心】）
> 性质：**工程实现**，不是论文。有些地方直接照文献的数值，有些是照文献的思路自己调的，还有一部分纯属我们的设计选择。
> 这份文档的目的就是把这三类**分开**，别让「有文献」变成一种装饰。

---

## 〇、三分钟版

这套东西的结构是三段：

1. **状态**：一个三维连续场 PAD（愉悦 Pleasure / 唤醒 Arousal / 支配 Dominance），另有 14 个离散情绪通道做读出；
2. **评估**：每轮对话后由一个小模型读「对方说了什么 + 我怎么回」，只输出 OCC 式的评估变量（合意性、唤醒、掌控、意外、指向），**不输出坐标**；
3. **记忆**：每条记忆带一枚「情感指纹」（写入时刻的 PAD + 主导情绪），下次检索时按当时的心情偏置。

PAD 本身不是我们发明的，它有一条清楚的谱系（第 1 节）。14 个通道的**锚点数值**也确有出处，而且整份插件里**唯一直接照抄数值的地方就是它**（第 2 节）。其余大部分机制——反刍、回味、回潮、伤口、相干矩阵、派生词、关系三轴——是**照文献的思路自己定的规则和系数**，没有一篇论文能替你背书具体是 ×1.4 还是 ×1.3。

如果只想要一份"该读什么"，跳到最后一节。

---

## 一、PAD 这一支的谱系

PAD 不是从心理学教科书里凭空冒出来的，它更早的祖先是**语义微分**。

| 年代 | 谁 | 做了什么 | 对本插件的意义 |
|---|---|---|---|
| 1957 | Osgood, Suci & Tannenbaum | 语义微分：发现人对概念的评价可以稳定地落在三个因子上（评价 Evaluation、力量 Potency、活动 Activity，EPA） | PAD 三维其实是 EPA 换了情绪语境的名字 |
| 1974 | Mehrabian & Russell | 用 PAD 描述**环境**引起的情绪反应（颜色、温度、拥挤度…） | PAD 作为坐标系的正式出处 |
| 1980 | Russell | 环形模型：效价 × 唤醒的二维圆周结构 | 为什么"混合情绪是一块区域"讲得通 |
| 1996 | Mehrabian | PAD 气质模型：把 PAD 从"一时情绪"推广到"稳定气质"，并给出 59 个个体差异量表的相关 | 我们区分"这一刻的状态"与"底色"时参照的就是这个思路 |

**一句话**：维度模型的好处是"任何情绪都是一个点，混合情绪是一块区域"，坏处是点本身没有名字——所以必须有第二层把点读成词。我们的第二层就是那 14 个通道。

三个关键概念，各有一篇好读的入口：

- 三因子的经验证据：Mehrabian & Russell (1977), *Evidence for a three-factor theory of emotions*；
- 核心情感与二维结构：Russell (2003), *Core affect and the psychological construction of emotion*；
- 情绪到底是维度还是类别：见第 2 节末尾那场打了三十年的架。

另外两个常用的 PAD 自评工具，如果她要做实验会用得上：**SAM**（Bradley & Lang 1994，图形化九点自评，最常用于 IAPS 图片）和 **NRC-VAD**（Mohammad 2018，给两万个英文词标了三维数值）。后者对我们特别有用——如果哪天想把"每轮调一次模型判定"换成"查词表"，它是现成的资源。

---

## 二、14 个通道的锚点：唯一直接照抄数值的地方

**出处：Wang, Liu, Yang & Yue (2023). The PAD values for 14 basic emotions. *Journal of Advanced Mechanical Design, Systems, and Manufacturing*, 17(5), 2023jamdsm0061.** DOI: 10.1299/jamdsm.2023jamdsm0061

原文表 2 给出 14 种基本情绪的 PAD 值（区间约 ±4），我们统一除以 4 归一化到 −1…1。部分取值：

| 通道 | P | A | D |
|---|---|---|---|
| 喜悦 | 0.693 | 0.302 | 0.355 |
| 乐观 | 0.620 | 0.263 | 0.438 |
| 放松 | 0.547 | −0.165 | 0.263 |
| 惊讶 | 0.430 | 0.427 | 0.055 |
| 温和 | 0.393 | −0.198 | 0.095 |
| 依赖 | 0.098 | −0.203 | −0.370 |
| 无聊 | −0.133 | −0.313 | −0.210 |
| 悲伤 | −0.223 | 0.043 | −0.175 |
| 恐惧 | −0.233 | 0.325 | −0.160 |
| 焦虑 | −0.237 | 0.080 | −0.158 |
| 轻蔑 | −0.395 | 0.080 | 0.255 |
| 厌恶 | −0.450 | 0.100 | 0.168 |
| 怨恨 | −0.495 | 0.275 | 0.150 |
| 敌意 | −0.520 | 0.250 | 0.280 |

**要老实说三点：**

1. 这是一篇**感性工学 / 表情设计**方向的文章（发在机械工程学会的学报上），不是心理学标准量表。它的用途是"设计表情时选参数"，不是"给人类情绪做常模"。
2. 它那 14 个标签的血统属于**「简化版 PAD」这一支**（论文里提到基于中科院那套简化 PAD 展开），和 Mehrabian 原始的 PAD 条目不是同一套词表。所以别把它当成"心理学界公认的 14 种基本情绪"。
3. 我们选这张表，真正的原因不是"它最权威"，而是**它给出了可回溯的具体数字**。有了出处，"为什么是这个数"就能回答；没有出处，参数就只是手感。**锚点可回溯**比"用了哪张表"重要得多——这也是当初推翻第一版七维情绪的原因（那一版每一维都只有"加几格"的经验值）。

顺带一句有意思的：表里"悲伤"的唤醒度是**微正**（0.043），跟直觉里"低落 = 低唤醒"不符。我们保留原值没有修，理由是锚点应该能回溯，个体差异留给评估层消化。

**这场架值得她知道**：情绪是"少数几个基本类别"还是"连续维度"，从 Ekman (1992) 的基本情绪论，到 Russell (2003) 的核心情感，到 Barrett (2017) 的构建论，再到 Fontaine 等人 (2007) 用 GRID 数据证明"情绪至少四维"、Cowen & Keltner (2017) 用 2185 个自评词提取出 27 个类别——**至今没有定论**。我们的做法是个工程折中：**维度管动力学（怎么动、怎么散），离散管读出（用人话讲出来）**，两层之间用一张固定的锚点表连起来。

---

## 三、评估层：OCC 与认知评估

**主出处：Ortony, Clore & Collins (1988). *The Cognitive Structure of Emotions*. Cambridge University Press.**

OCC 的核心主张：情绪不是事件直接给的，是**对事件的评估**产生的。这句话对我们有直接的操作含义——同样一件负面的事，"他受苦"和"我将来要倒霉"在 PAD 坐标上几乎重合，但在评估层面可分（指向不同）。所以判定层只输出评估变量，坐标由固定映射生成。

我们的六个字段与文献的对应：

| 我们的字段 | 含义 | 文献对应 |
|---|---|---|
| desirability | 这件事对我好不好 | OCC: desirability |
| arousal | 它让我多被激起 | 唤醒度（更接近 Russell 的 arousal 而非 OCC 的原始变量） |
| control | 我有多少掌控 | OCC: control / Scherer 的 coping potential |
| unexpected | 意外程度 | OCC: unexpectedness |
| target | 他人 / 未来 / 被抢 / 自己 | OCC: agency，我们拆得更细 |
| 关系权力 | 这段关系里我的话语权 | **我们加的**，见第 6 节 |

认知评估这条线还有几篇是绕不开的：

- Smith & Ellsworth (1985), *Patterns of cognitive appraisal in emotion*（JPSP 48(4): 813–838）——六个评估维度与具体情绪的经验对应，是"评估变量能区分情绪"的经典证据；
- Scherer (2001) 的**组件过程模型**（在 *Appraisal Processes in Emotion* 里）——评估是有顺序的多级检查，不是一次打分；
- Marsella, Gratch & Petta (2010), *Computational models of emotion*——把"表示—评估—动力学—表达"这套分层讲清楚的综述，我们的四层结构就是照它分的。

**一个设计上的取舍**（值得强调，因为它是可复用的经验）：判定**不输出坐标**。坐标由评估变量经固定的映射表生成。好处是换锚点表不用重训判定模型，改判定提示词也不会让历史坐标失去可比性。这是"表示与解释解耦"在工程上的一个具体收益。

---

## 四、动力学：弛豫、半衰、惯性

**思路上最直接的两个参照：**

- Gebhard (2005), *ALMA: A Layered Model of Affect*（AAMAS 2005）——用 PAD 表示心境、给情绪强度做衰减、并让虚拟角色据此选行为。我们的"分量衰减 + 回落到基线"基本是这个路子，数值自己调。
- Becker-Asano (2008), *WASABI: Affect simulation for agents with believable interactivity*——PAD + 情绪动力学 + 认知评估的整合实现。

**"为什么要弛豫"这件事的心理学依据：**

- Kuppens, Allen & Sheeber (2010), *Emotional inertia and psychological maladjustment*（Psychol Sci 21(7): 984–991，DOI: 10.1177/0956797610372634）——**情绪惯性**：情绪状态对变化的抵抗程度。惯性高与心理适应不良相关。我们的"弛豫系数按轴不同（P 0.15 / A 0.35 / D 0.20）"就是给三个轴不同的惯性，只是没有个体化。
- Verduyn, Delvaux, Van Coillie, Tuerlinckx & Van Mechelen (2009), *Predicting the duration of emotional experience*（Emotion 9(1): 83–91）——情绪持续时间有稳定的个体差异，且受调节策略影响。这是我们"不同情绪给不同半衰"的依据。

**数学形式**：现在的实现是**离散时间弛豫**（每轮/每 5 分钟按比例回落到基线）。技术报告里写明的下一步是换成 **Ornstein–Uhlenbeck 过程**（Uhlenbeck & Ornstein 1930, *On the theory of the Brownian motion*）——它天然就是"均值回归 + 噪声"的连续形式，比手写的离散弛豫更自洽。

---

## 五、反刍、回味、分心：三个加工动作

这一层是 0.3.x 加上去的，逻辑是：**同一件事被反复提起，那条情绪的消散速度会变**。

| 机制 | 我们怎么做 | 文献根 |
|---|---|---|
| **反刍** | 同一件负面的事在 120 分钟窗口内被提起 ≥3 次 → 那条情绪的衰减半衰 ×1.4 | Nolen-Hoeksema (1991), *Responses to depression and their effects on the duration of depressive episodes*（J Abnorm Psychol 100(4): 569–582）——反应风格理论：反刍延长负性情绪 |
| **分心** | 她真去做了别的事、或话题转开 → 消散更快 | 同上（distraction 缩短时长）；Gross (1998), *The emerging field of emotion regulation*（Rev Gen Psychol 2(3): 271–299） |
| **回味** | 同一件好事被分享 / 被接话 / 被联想勾起来 → 正向情绪半衰 ×1.2 | Bryant (1989) 关于 savoring 的四因子模型；Bryant & Veroff (2007), *Savoring: A New Model of Positive Experience* |

**系数为什么这么小**：文献里这些效应的量级本来就温和（反刍对情绪时长的调节是"能测出来"而不是"翻倍"的量级），所以 1.3~1.5 足够，取更大的数只会让模型显得戏剧化。代码注释里写明了这一点——这类"照效应量猜参数"的注释，比参数本身更有价值。

---

## 六、回潮、周年、伤口：三条更"重"的机制

### 6.1 回潮（隔了几天又提起那件难过的事）

- **文献侧**：情绪一致性记忆（Bower 1981）和情感注入模型（Forgas 1995, *Mood and judgment: the affect infusion model*, Psychol Bull 117(1): 39–66）都说，当下的心境会系统地影响提取与判断。所以"旧事被重新提起时，它的情绪力量会回来"是有依据的。
- **周年效应的文献是有的**：Leaune, Lau-Taï & Pitman (2025), *The phenomenon of bereavement anniversary reactions: An integrative systematic review*（Death Studies）系统综述了丧亲周年前后的躯体/心理反应与死亡率升高。
- **但要说清楚**：这是**丧亲（bereavement）**领域的研究。我们把它推广成"一般难过的事满 30 天再提起，幅度 ×1.5"，是**类比，不是直接证据**。
- **纯我们定的**：隔 ≥3 天才算回潮（否则就是反刍）；强度门槛 0.45（= |合意性| × 唤醒）；每条只给一次；被哄好可以抹掉。

### 6.2 伤口（同一个人、同一类事反复落在同一处）

- **文献侧**：Post (1992) 的 **kindling / 应激敏化**假说（Am J Psychiatry 149(8): 999–1010）——反复的应激会让下一次的反应阈值下降；Hammen (2005), *Stress and depression*（Annu Rev Clin Psychol 1: 293–319）综述了应激—抑郁的敏化证据。
- **纯我们定的**：最多 +50%，每次 +35%，24 小时减半，被同一个人哄好减 50%。这些数字是工程选择，没有实验支撑。

### 6.3 余波（想起一件事的那一下，心情被它的指纹轻拉一把）

- 我们限制得很死：只拉 3%~8%（负面记忆 ×1.35），只在当前没有强情绪时（最强通道 < 0.35）、同一条记忆 30 分钟内只拉一次、不计入反刍、不加深伤口。
- **文献侧**：就是心境一致性记忆与 AIM（同上）。这个机制本质上是"回忆 → 情绪"这条单向通路的一个克制版本。
- **没有文献能告诉我们 5.5% 这个数**——它是按"能感觉到、但不至于把这一轮的语气改掉"调出来的。

---

## 七、记忆一侧：情感指纹、心境一致、幂律遗忘

- **情感指纹**（写入时记下当时 PAD + 主导情绪）：Bower (1981), *Mood and memory*（American Psychologist 36(2): 129–148）——心境一致性记忆；McGaugh (2000), *Memory — a century of consolidation*（Science 287: 248–251）——**唤醒**通过杏仁核调节记忆巩固，高唤醒事件固化更强。这两条合起来是"为什么给记忆标情绪"的依据。
- **幂律遗忘**：Anderson & Schooler (1991), *Reflections of the environment in memory*（Psychol Sci 2(6): 396–408）——以"需求概率"推出幂律形式的遗忘曲线；Wixted & Ebbesen (1991), *On the form of forgetting*（同刊 409–415）——经验数据支持幂律优于指数。更早的源头是 Ebbinghaus (1885)。
  - 顺带：**幂律比指数好在哪**——指数到点就"掉光"，幂律先快后慢、留长尾。这正好对应"处得深的人凉得更慢"。我们给每条记忆/每个人都带一个**稳定性 S**，被再次提到时 S 增长（间隔效应），这就是幂律曲线里的那个尺度参数。
- **语义召回**：本地 `bge-small-zh-v1.5`（C-Pack / BGE，Xiao et al. 2023, arXiv:2309.07597），字面取前十、向量取前十，用 **RRF**（Cormack, Clarke & Buettcher 2009, SIGIR）融合。
  - 自测（自建 20 题改写评测）：纯字面召回@3 = 30%，字面 + 向量 + RRF = **80%**。**样本只有 20 题，别当论文数字看。**

---

## 八、爱欲 / 情欲：为什么是 Fisher 的三系统

代码注释里写的是"情欲比爱欲更靠近性驱力那一层（Fisher 三系统里的 lust 那档，不是 attraction）"。

**出处**：Fisher (1998), *Lust, attraction, and attachment in mammalian reproduction*（Human Nature 9(1): 23–52）；Fisher, Aron & Brown (2006), *Romantic love: a mammalian brain system for mate choice*（Phil Trans R Soc B 361: 2173–2186）。三系统 = lust / attraction / attachment，各有不同的神经与行为特征。

**要老实说**：我们从三系统里只借了**分类的直觉**（"想贴近"和"想要"不是一回事，前者是 attraction/attachment 那一带，后者是 lust），而实现上是**两条手写的加权 + 四道硬条件**：

- 爱欲 = 依赖×0.50 + 温和×0.20 + 喜悦×0.10 + 唤醒×0.20，再被四道条件打折（没依赖 / 负面占上风 / 不指向人 / 没被唤起）；
- 情欲 = 依赖×0.55 + 唤醒×0.45，且必须同时满足：依赖 ≥ 0.5、唤醒 ≥ 0.7、指向他人、无负面压着——不满足就一律 0，宁可不出现。

Fisher 的论文里没有这两个公式。**我们只是借了他的"分档"来定门控条件。**

---

## 九、关系账的三轴：借了概念，没借量表

关系账用三个 0…1 的刻度描述一个人：**亲近、敌视、信任**。

- 概念上的远亲：Sternberg (1986) 的爱情三角（亲密 / 激情 / 承诺，Psychol Rev 93(2): 119–135）；Rempel, Holmes & Zanna (1985) 的信任三成分（可预测性 / 可依赖性 / 信念，JPSP 49(1): 95–112）；Bowlby 的依恋理论。
- **但三轴本身、刻度区间、每天怎么挪、传闻与见面的区别，全是我们自己定的**。没有对应任何已验证量表。
- 我们刻意分开"亲近"和"信任"两条轴，是因为使用中确实出现了"很亲近但不敢托付"和"信得过但不熟"这两种组合。

---

## 十、明确「没有论文」的部分（这节最重要）

下面这些是**我们的设计选择**，拿不出引用，也不该被包装成"有研究支持"：

1. **相干矩阵**：14×14 的手工先验（"放松压制焦虑 −0.12"这类），只填强关系，其余为零。**没有数据拟合。**
2. **派生词的全部权重与门控**：9 个派生（心疼、吃醋、沮丧、委屈、感动、愧疚、释然、思念、烦躁）+ 后加的 爱欲、情欲，全是手工公式 + 阈值门控。
3. **读出与混合的名额**：通道取前 2、派生取前 1 进"混合"，是**为了界面可读性**做的工程取舍，不是模型性质。
4. **所有阈值**：读出 0.12、派生 0.35、记忆门槛 0.45、余波门槛 0.35、关联权重 0.20/0.15/0.60/0.05……都是按使用观察调的，**没有标注集，没有准确率**。
5. **判断方式**：每轮调一次轻量模型判定，不给置信度校准、没有与人类标注对比。这是这套东西最大的短板——技术报告的"局限"一节里自己写了。
6. **展示层的脱敏**：把"爱欲/情欲"在注入时换成"想要贴近/很想贴近"，是产品策略，没有文献。

---

## 十一、如果要做成"能被审"的样子，还缺什么

按重要性排：

1. **一份标注集**。可直接借用：EmoBank（Buechel & Hahn 2017，EACL，人工标注 VAD 的句子语料）、GoEmotions（Demszky et al. 2020, ACL，58k 条 Reddit 多标签）、NRC-VAD（词级三维分值）、以及 WASSA / SemEval-2007 那一系列情绪强度任务。
2. **与基线对比**：同一个模型"直接自评心情"vs "走 PAD + OCC 判定"，在同一批对话上比。前者是现在最容易被质疑的对照。
3. **消融**：关掉反刍 / 回潮 / 伤口 / 余波，各差多少？现在只有定性观察。
4. **参数敏感性**：那堆阈值动 ±20% 结论变不变。
5. **重做那个 20 题评测**：样本太小，最多算个案观察。

我们的定位一直是"可校准、可观察、可归因的结构"，不是"更准的情绪识别器"。上面五条，前三条不做完，它就只能算工程报告。

---

## 十二、按重要性的阅读顺序

**如果她只读三篇**：

1. Mehrabian & Russell (1974), *An Approach to Environmental Psychology*（PAD 的出处，扫前两章即可）
2. Ortony, Clore & Collins (1988), *The Cognitive Structure of Emotions*（为什么"评估"比"坐标"更能区分情绪）
3. Wang et al. (2023) 那篇 14 情绪 PAD 值（看表 2，我们唯一直接抄数的地方）

**想理解"为什么会散、散多快"**：

4. Gebhard (2005) ALMA（工程上最接近的一条路）
5. Kuppens, Allen & Sheeber (2010) 情绪惯性
6. Verduyn et al. (2009) 情绪时长

**想理解"情绪怎么影响记忆"**：

7. Bower (1981) Mood and memory
8. McGaugh (2000) Memory consolidation
9. Anderson & Schooler (1991) / Wixted & Ebbesen (1991) 幂律遗忘

**想理解"为什么情绪不是分类"**：

10. Fontaine et al. (2007) *The world of emotions is not two-dimensional*
11. Cowen & Keltner (2017) 27 类情绪

**想理解"反刍/回味/敏化"**：

12. Nolen-Hoeksema (1991) 反刍
13. Bryant & Veroff (2007) savoring
14. Post (1992) kindling；Hammen (2005) 应激敏化

---

## 参考文献

> 卷期页码以正式出版信息为准；几条我确认过的标了 DOI。

**PAD 与维度模型**
1. Osgood, C. E., Suci, G. J., & Tannenbaum, P. H. (1957). *The Measurement of Meaning*. University of Illinois Press.
2. Mehrabian, A., & Russell, J. A. (1974). *An Approach to Environmental Psychology*. MIT Press.
3. Mehrabian, A., & Russell, J. A. (1977). Evidence for a three-factor theory of emotions. *Journal of Research in Personality*, 11(3), 273–294.
4. Russell, J. A. (1980). A circumplex model of affect. *Journal of Personality and Social Psychology*, 39(6), 1161–1178.
5. Mehrabian, A. (1996). Pleasure-arousal-dominance: A general framework for describing and measuring individual differences in temperament. *Current Psychology*, 14(4), 261–292. DOI: 10.1007/BF02686918
6. Russell, J. A. (2003). Core affect and the psychological construction of emotion. *Psychological Review*, 110(1), 145–172.
7. Bradley, M. M., & Lang, P. J. (1994). Measuring emotion: The Self-Assessment Manikin and the semantic differential. *Journal of Behavior Therapy and Experimental Psychiatry*, 25(1), 49–59.
8. Mohammad, S. M. (2018). Obtaining reliable human ratings of valence, arousal, and dominance for 20,000 English words. *ACL 2018*.

**离散 vs 维度**
9. Ekman, P. (1992). An argument for basic emotions. *Cognition and Emotion*, 6(3/4), 169–200.
10. Plutchik, R. (1980). A general psychoevolutionary theory of emotion. In *Emotion: Theory, Research, and Experience* (Vol. 1). Academic Press.
11. Fontaine, J. R. J., Scherer, K. R., Roesch, E. B., & Ellsworth, P. C. (2007). The world of emotions is not two-dimensional. *Psychological Science*, 18(12), 1050–1057.
12. Cowen, A. S., & Keltner, D. (2017). Self-report captures 27 distinct categories of emotion bridged by continuous gradients. *PNAS*, 114(38), E7900–E7909.
13. Barrett, L. F. (2017). The theory of constructed emotion: An active inference account of interoception and categorization. *Social Cognitive and Affective Neuroscience*, 12(1), 1–23.

**锚点数值**
14. Wang, Y., Liu, Y., Yang, X., & Yue, Y. (2023). The PAD values for 14 basic emotions. *Journal of Advanced Mechanical Design, Systems, and Manufacturing*, 17(5), 2023jamdsm0061. DOI: 10.1299/jamdsm.2023jamdsm0061

**评估与计算模型**
15. Ortony, A., Clore, G. L., & Collins, A. (1988). *The Cognitive Structure of Emotions*. Cambridge University Press.
16. Smith, C. A., & Ellsworth, P. C. (1985). Patterns of cognitive appraisal in emotion. *Journal of Personality and Social Psychology*, 48(4), 813–838.
17. Scherer, K. R. (2001). Appraisal considered as a process of multilevel sequential checking. In *Appraisal Processes in Emotion*. Oxford University Press.
18. Marsella, S., Gratch, J., & Petta, P. (2010). Computational models of emotion. In *A Blueprint for Affective Computing*, 21–46. Oxford University Press.
19. Gebhard, P. (2005). ALMA: A Layered Model of Affect. *AAMAS 2005*, 29–36.
20. Becker-Asano, C. (2008). *WASABI: Affect Simulation for Agents with Believable Interactivity*. PhD thesis.
21. Picard, R. W. (1997). *Affective Computing*. MIT Press.

**情绪动力学**
22. Kuppens, P., Allen, N. B., & Sheeber, L. B. (2010). Emotional inertia and psychological maladjustment. *Psychological Science*, 21(7), 984–991. DOI: 10.1177/0956797610372634
23. Verduyn, P., Delvaux, E., Van Coillie, H., Tuerlinckx, F., & Van Mechelen, I. (2009). Predicting the duration of emotional experience: Two experience sampling studies. *Emotion*, 9(1), 83–91.
24. Uhlenbeck, G. E., & Ornstein, L. S. (1930). On the theory of the Brownian motion. *Physical Review*, 36(5), 823–841.
25. Gross, J. J. (1998). The emerging field of emotion regulation: An integrative review. *Review of General Psychology*, 2(3), 271–299.

**反刍 / 回味 / 敏化 / 周年**
26. Nolen-Hoeksema, S. (1991). Responses to depression and their effects on the duration of depressive episodes. *Journal of Abnormal Psychology*, 100(4), 569–582.
27. Bryant, F. B. (1989). A four-factor model of perceived control: Avoiding, coping, obtaining, and savoring. *Journal of Personality*, 57(4), 773–797.
28. Bryant, F. B., & Veroff, J. (2007). *Savoring: A New Model of Positive Experience*. Lawrence Erlbaum.
29. Post, R. M. (1992). Transduction of psychosocial stress into the neurobiology of recurrent affective disorder. *American Journal of Psychiatry*, 149(8), 999–1010.
30. Hammen, C. (2005). Stress and depression. *Annual Review of Clinical Psychology*, 1, 293–319.
31. Leaune, E., Lau-Taï, P., & Pitman, A. (2025). The phenomenon of bereavement anniversary reactions: An integrative systematic review. *Death Studies*. DOI: 10.1080/07481187.2025.2513997

**情绪与记忆**
32. Bower, G. H. (1981). Mood and memory. *American Psychologist*, 36(2), 129–148.
33. Forgas, J. P. (1995). Mood and judgment: The affect infusion model (AIM). *Psychological Bulletin*, 117(1), 39–66.
34. McGaugh, J. L. (2000). Memory — a century of consolidation. *Science*, 287(5451), 248–251.
35. Anderson, J. R., & Schooler, L. J. (1991). Reflections of the environment in memory. *Psychological Science*, 2(6), 396–408.
36. Wixted, J. T., & Ebbesen, E. B. (1991). On the form of forgetting. *Psychological Science*, 2(6), 409–415.
37. Ebbinghaus, H. (1885). *Über das Gedächtnis*.
38. Nader, K., Schafe, G. E., & LeDoux, J. E. (2000). Fear memories require protein synthesis in the amygdala for reconsolidation after retrieval. *Nature*, 406, 722–726.

**检索与融合**
39. Cormack, G. V., Clarke, C. L. A., & Buettcher, S. (2009). Reciprocal rank fusion outperforms Condorcet and individual rank learning methods. *SIGIR 2009*, 758–759.
40. Xiao, S., Liu, Z., Zhang, P., & Muennighoff, N. (2023). C-Pack: Packed resources for general Chinese embeddings. arXiv:2309.07597.

**爱欲 / 情欲与关系**
41. Fisher, H. E. (1998). Lust, attraction, and attachment in mammalian reproduction. *Human Nature*, 9(1), 23–52.
42. Fisher, H. E., Aron, A., & Brown, L. L. (2006). Romantic love: A mammalian brain system for mate choice. *Philosophical Transactions of the Royal Society B*, 361, 2173–2186.
43. Sternberg, R. J. (1986). A triangular theory of love. *Psychological Review*, 93(2), 119–135.
44. Rempel, J. K., Holmes, J. G., & Zanna, M. P. (1985). Trust in close relationships. *Journal of Personality and Social Psychology*, 49(1), 95–112.
45. Bowlby, J. (1969). *Attachment and Loss* (Vol. 1). Basic Books.

**情绪识别任务的常用基准（做评测会用）**
46. Buechel, S., & Hahn, U. (2017). EmoBank: Studying the impact of annotation perspective and representation format on dimensional emotion analysis. *EACL 2017*.
47. Demszky, D., et al. (2020). GoEmotions: A dataset of fine-grained emotions. *ACL 2020*.
48. Strapparava, C., & Mihalcea, R. (2007). SemEval-2007 Task 14: Affective Text. *SemEval 2007*.
