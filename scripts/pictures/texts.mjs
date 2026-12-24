// my own short texts, one for each style; the poems are old enough to be free
export const NINE = {
  zh: {
    book: `修表的人

巷口修表的师傅姓周，桌上一盏灯，一个放大镜，一排拆开的表。

他说修表不难，难的是等。零件要等，胶干要等，走得准不准，还要再等一天一夜。

我去取表那天下雨。他把表贴在耳边听了一会儿，才递给我。`,
    cover: `周六旧物集市

上午九点到下午四点，三号楼前的空地。

旧书、旧衣服、不玩了的玩具，都可以拿来换。

下雨就改到周日。`,
    quote: `不急。

水开了，

它自己会响。

—— 外婆`,
    rail: `租房前要问的事

## 押金什么时候退

写进合同：交房后七天内。

## 提前退租怎么办

提前三十天说，押金照退。

## 东西坏了谁修

老化的房东修，弄坏的自己修。`,
    steps: `溏心蛋

## 水开了再放蛋

鸡蛋提前从冰箱拿出来。

## 煮六分半钟

大一点的蛋，煮七分钟。

## 马上过冷水

凉透了才好剥。`,
    vertical: `夜雨寄北

李商隐

君问归期未有期，
巴山夜雨涨秋池。
何当共剪西窗烛，
却话巴山夜雨时。`,
    talk: `晚上九点半

老板：宽面还是细面？

我：宽的，多放香菜。

老板：蛋要溏心的？

我：要。

老板：那得等三分钟。

我：我等。`,
    list: `周末露营

- [x] 帐篷
- [x] 睡袋：夜里只有 8 度
- [x] 头灯
- [ ] 火柴
- [ ] 开瓶器：上次忘了
- [ ] 垃圾袋：都带下山`,
    collage: `傍晚的海

![](lc:dusk)

船都回来了。

![](lc:boat)

没有人说话。`,
  },
}
NINE.en = {
  book: `The Watch Mender

Mr Zhou mends watches at the corner: one lamp, one glass, one row of open watches.

Mending is easy, he says. Waiting is the hard part. You wait for the part, you wait for the glue, then you wait a day and a night to see if it keeps time.

It rained when I went to fetch mine. He held it to his ear for a while before he gave it to me.`,
  cover: `Saturday Swap Market

Nine to four, on the grass in front of Building 3.

Old books, old clothes, toys nobody plays with any more: bring them and swap.

If it rains, we do it on Sunday.`,
  quote: `No hurry.

The kettle sings

when it is ready.

—— Grandma`,
  rail: `Before You Rent

## When do I get the deposit back?

Put it in the lease: seven days after you hand over the keys.

## What if I leave early?

Give thirty days' notice and the deposit is still yours.

## Who pays for repairs?

Wear is the landlord's. Breakage is yours.`,
  steps: `Jammy Eggs

## Boil the water first

Take the eggs out of the fridge early.

## Six and a half minutes

Seven for large ones.

## Straight into cold water

They only peel well once they are cold.`,
  vertical: NINE.zh.vertical,
  talk: `Half Past Nine

Owner: Wide noodles or thin?

Me: Wide, extra coriander.

Owner: Soft egg?

Me: Yes please.

Owner: That takes three minutes.

Me: I'll wait.`,
  list: `Weekend Camping

- [x] Tent
- [x] Sleeping bag: 8 °C at night
- [x] Head torch
- [ ] Matches
- [ ] Bottle opener: forgot it last time
- [ ] Rubbish bags: take it all home`,
  collage: `The Sea at Dusk

![](lc:dusk)

The boats are back.

![](lc:boat)

Nobody says a word.`,
}
/** authors long out of copyright */
export const READING = {
  zh: {
    excerpt: '花开了，就像花睡醒了似的。鸟飞了，就像鸟上天了似的。虫子叫了，就像虫子在说话似的。一切都活了。\n\n—— 萧红《呼兰河传》',
    window: '此情可待成追忆，只是当时已惘然。\n\n—— 李商隐《锦瑟》',
    marked: '路上只我一个人，背着手踱着。这一片天地好像是我的；我也像超出了平常的自己，到了另一世界里。==我爱热闹，也爱冷静；爱群居，也爱独处。==像今晚上，一个人在这苍茫的月下，什么都可以想，什么都可以不想，便觉是个自由的人。\n\n—— 朱自清《荷塘月色》',
    note: '其实地上本没有路，走的人多了，也便成了路。\n\n—— 鲁迅《故乡》\n\n初中背过，只当是考点。今天在地铁上又看到，才注意到前面还有半句：希望是本无所谓有，无所谓无的。',
  },
  en: {
    excerpt: 'Hope is the thing with feathers that perches in the soul.\n\n— Emily Dickinson',
    window: 'I am out with lanterns, looking for myself.\n\n— Emily Dickinson',
    marked: 'I went to the woods because I wished to live deliberately, ==to front only the essential facts of life==, and see if I could not learn what it had to teach, and not, when I came to die, discover that I had not lived.\n\n— Thoreau, Walden',
    note: 'It is not down in any map; true places never are.\n\n— Melville, Moby-Dick\n\nI read this on a train and missed my stop. The next town had one bakery and no signal.',
  },
}
export const EVERYDAY = {
  zh: {
    letter: '外婆：\n\n虾干收到了，分了一半给隔壁。海边的风比家里大，您寄来的围巾刚好用上。\n\n周日中午到家，不用准备菜，想吃您腌的萝卜。',
    diary: '12月24日 小雪\n\n早上推开窗，楼下的车都白了。煮了一锅粥，喝了两碗。\n\n下午去修表，师傅说明天才能好。回来的路上买了糖炒栗子，边走边剥，到家只剩一半。',
    review: '# 夜航船\n\n![](lc:boat)\n\n8.5\n\n前半小时差点睡着，后来船灯一亮，就再没看过手机。最好的一场戏没有台词，两个人只是把船划回来。\n\n适合一个人看',
  },
  en: {
    letter: 'Dear Grandma,\n\nThe shrimp came yesterday. I gave half to the people next door. It is windy by the sea, and your scarf fits just right.\n\nI will be home on Sunday at noon.',
    diary: 'Dec 24, light snow\n\nThe cars were white this morning. I made a pot of porridge and had two bowls.\n\nBought roast chestnuts on the way back. Half of them made it home.',
    review: '# Night Boat\n\n![](lc:boat)\n\n8.5\n\nSlow at first. Then the lamp came on, and I never looked at my phone again.\n\nBest seen alone',
  },
}
export const OCCASIONS = {
  zh: {
    year: '# 阿木的 2026\n\n31 本书读完了\n\n4 次看海\n\n212 顿自己做的饭\n\n还有 1 只猫，是在楼下捡的。',
    invite: '请你来\n\n# 搬新家 吃火锅\n\n一月二日　星期六　晚六点\n青石巷 12 号 三楼\n带上胃口就行\n\n阿木 和 小满',
  },
  en: {
    year: '# Amu’s 2026\n\n31 books finished\n\n4 trips to the sea\n\n212 dinners at home\n\nAnd one cat, found downstairs.',
    invite: '# Come and see our new place\n\nSaturday, January 2, 6 pm\n12 Qingshi Lane, third floor\n\nJust bring your appetite.\n\nAmu and Xiaoman',
  },
}
export const HANDY = {
  zh: {
    recipe: '# 番茄炒蛋\n\n2 人份 · 10 分钟\n\n- 番茄 2 个\n- 鸡蛋 3 个\n- 糖 1 小勺\n- 盐 少许\n\n1. 鸡蛋打散，热油下锅，凝固就盛出。\n2. 番茄切块，炒到出沙，放糖和盐。\n3. 鸡蛋回锅，翻两下关火。',
    entry: '# 落苏\n\nluò sū 名词\n\n江浙一带对茄子的叫法。\n\n> “今朝落苏蛮新鲜，\n> 买两根回去蒸蒸。”\n\n蒸熟撕开，拌酱油和麻油，夏天就吃这个。',
    trip: '# 岛上一天\n\n![](lc:noon)\n\n06:40 码头看日出\n风大，多穿一件\n\n09:00 环岛骑车\n一圈 14 公里\n\n12:30 阿婆面馆\n点小份就够\n\n17:50 灯塔\n最后一班船 18:30',
  },
  en: {
    recipe: '# Tomato and Eggs\n\nServes 2 · 10 minutes\n\n- Tomatoes: 2\n- Eggs: 3\n- Sugar: 1 tsp\n- Salt: a pinch\n\n1. Fry the beaten eggs until just set. Take them out.\n2. Cook the tomatoes soft. Add sugar and salt.\n3. Put the eggs back, stir twice.',
    entry: '# petrichor\n\n/ˈpɛtrɪkɔː/ noun\n\nThe smell of rain on dry ground.\n\n> We opened the window for the petrichor.\n\nFrom Greek petra, stone, and ichor, the blood of the gods.',
    trip: '# On the island\n\n![](lc:noon)\n\n06:40 Sunrise at the pier\nWindy, bring a coat\n\n09:00 Ride around the island\n14 km in all\n\n12:30 Noodles\nA small bowl will do\n\n17:50 Lighthouse\nLast boat at 18:30',
  },
}
export const MODERN = {
  zh: {
    line: '雪落在水里，没有声音。',
    essay: '# 山里的邮局\n\n邮局只有一间屋，门朝着河。邮递员姓陈，每天下午三点骑车上来，车铃先到，人后到。\n\n我在那里住了一个秋天，寄出去十一封信，收到两封。\n\n走的那天，他多按了两下铃。',
    caption: '# 傍晚的海\n\n![](lc:dusk)\n\n在码头等了四十分钟，天色只好了三分钟。拍完这张，手机就没电了。',
    roll: '# 冬天听的歌\n\n- 夜车 - 小满\n- 雪线以上 - 北屋乐队\n- 给外婆 - 阿木\n- 空房间 - 林一\n- 天亮之前 - 小满',
    film: '# 夜航\n\n![](lc:boat)\n\n船灯一亮，岸就远了。我们都没有说话。',
    tiles: '# 这周三件事\n\n- 新店周六开门：青石巷 12 号，上午十点。前五十位送热豆浆。\n- 老店照常：营业到晚上九点。\n- 招一位店员：会骑车就行。',
  },
  en: {
    line: 'Snow falls on the water, and makes no sound.',
    essay: '# The Post Office\n\nIt had one room, and a door that faced the river. The postman came at three. You heard the bell first, then you saw him.\n\nI stayed for an autumn, sent eleven letters and got two back.',
    caption: '# The sea at dusk\n\n![](lc:dusk)\n\nForty minutes of waiting for three minutes of light.',
    roll: '# Songs for winter\n\n- Night Train - Amu\n- Snow Line - North House\n- For Grandma - Amu\n- Empty Room - Lin\n- Before Dawn - Amu',
    film: '# Night boat\n\n![](lc:boat)\n\nThe lamp came on, and the shore was gone.',
    tiles: '# This week\n\n- New shop opens Saturday: 12 Qingshi Lane, 10 am.\n- Old shop: open until nine.\n- We are hiring: Can you ride a bike?',
  },
}
export const NAMES = {
  zh: { line: '一句', essay: '长文', caption: '图说', roll: '歌单', film: '封面', tiles: '要点', book: '书页', cover: '海报', quote: '引文', rail: '边栏', steps: '步骤', vertical: '竖排', talk: '对话', list: '清单', collage: '拼贴', excerpt: '书摘', window: '窗光', marked: '划线', note: '感想', letter: '信', diary: '日记', review: '短评', year: '小结', invite: '请柬', recipe: '菜谱', entry: '词条', trip: '行程' },
  en: { line: 'One line', essay: 'Essay', caption: 'Caption', roll: 'Playlist', film: 'Photo cover', tiles: 'Points', book: 'Book', cover: 'Poster', quote: 'Quote', rail: 'Rail', steps: 'Steps', vertical: 'Vertical', talk: 'Talk', list: 'List', collage: 'Collage', excerpt: 'Excerpt', window: 'Window', marked: 'Marked', note: 'Response', letter: 'Letter', diary: 'Diary', review: 'Review', year: 'Recap', invite: 'Invite', recipe: 'Recipe', entry: 'Word', trip: 'Day plan' },
}
NINE.zh.cover = `周六旧物集市

上午九点到下午四点，就在三号楼前的空地上。

旧书、旧衣服、不玩了的玩具，都可以拿来换。

下雨就改到周日。`
export const ESSAY = {
  zh: `外婆的腌菜坛子

外婆家灶台边上，一直摆着三个腌菜坛子。坛口用旧碗扣着，碗沿压一圈水，说是“封气”。小时候我总想掀开看看，被她拿筷子敲手背：“开一次，酸一次，急什么。”

那时候不懂。觉得酸菜就是酸菜，早一天晚一天有什么分别。后来自己学着腌，才知道分别大得很。盐多了发苦，盐少了生花，水封干了，整坛都得倒掉。外婆从来不称盐，抓一把，在手心掂两下，撒进去，十几年没坏过一坛。

我问她怎么知道多少合适。她想了半天，说：“手知道。”

这句话我记了很多年。工作以后，碰到说不清的事，常常想起它。有些东西书上写得清清楚楚，照着做却总差一口气；差的那口气，大概就是外婆说的“手知道”，是一遍一遍做出来的，没法抄。

去年外婆搬去城里和舅舅住，老房子空了。我回去收拾东西，三个坛子还在，碗还扣着，水早就干了。我站在灶台边上，没有掀开。

有些味道，记得就够了。`,
  en: `Grandma's Pickle Jars

Three pickle jars always stood by my grandmother's stove. Each had an old bowl over its mouth and a ring of water round the rim, to keep the air out. When I tried to lift one, she rapped my knuckles with her chopsticks. “Open it once and it sours once. What's the hurry?”

I didn't see the point. Pickles were pickles, a day sooner or later. Then I tried it myself. Too much salt and they turn bitter; too little and they grow a skin; let the water dry up and you throw out the whole jar. She never weighed the salt. She took a handful, felt its weight and threw it in, and in ten years she never lost a jar.

I asked her how she knew how much. She thought for a long time. “The hand knows.”

Last year she moved to town to live with my uncle. I went back to clear out the house. The three jars were still there, the bowls still on, the water long gone. I stood by the stove and did not open them.`,
}
