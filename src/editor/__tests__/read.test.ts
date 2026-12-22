import { describe, expect, it } from 'vitest'
import { toBlocks } from '../../engine/render'
import { domToMd, isMarkdown, mdToHtml, pastedHtml, pastedText } from '../md'
import { plainLines, understand } from '../read'

// Texts as they come out of a phone, and the documents they mean.
const READ: Record<string, [string, string]> = {
  'numbered tips without a space': [
    '新手做饭必备的5个技巧\n1.热锅凉油：先把锅烧热，再放油。\n2.肉丝要上浆：一点盐，一点淀粉。',
    '# 新手做饭必备的5个技巧\n\n1. 热锅凉油：先把锅烧热，再放油。\n2. 肉丝要上浆：一点盐，一点淀粉。',
  ],
  'minutes from Word': [
    '部门周例会纪要\n时间：12月22日\n地点：3楼会议室\n一、上周工作回顾\n•完成首页改版\n•修复登录问题\n二、本周重点\n1、上线支付\n2、整理文档',
    '# 部门周例会纪要\n\n时间：12月22日\n地点：3楼会议室\n\n## 一、上周工作回顾\n\n- 完成首页改版\n- 修复登录问题\n\n## 二、本周重点\n\n1. 上线支付\n2. 整理文档',
  ],
  'chapters, and headings under them': [
    '一、准备\n（一）材料\n面粉和水，一比二。\n（二）工具\n一只大碗，一双筷子。\n二、开始\n把水慢慢倒进去。',
    '## 一、准备\n\n### （一）材料\n\n面粉和水，一比二。\n\n### （二）工具\n\n一只大碗，一双筷子。\n\n## 二、开始\n\n把水慢慢倒进去。',
  ],
  'a poem with its poet': [
    '静夜思\n李白\n床前明月光，\n疑是地上霜。\n举头望明月，\n低头思故乡。',
    '# 静夜思\n\n李白\n\n床前明月光，\n疑是地上霜。\n举头望明月，\n低头思故乡。',
  ],
  'rings, brackets and emoji for numbers': ['①甲乙\n②丙丁\n\n（1）子丑\n（2）寅卯\n\n1️⃣早睡\n2️⃣早起', '1. 甲乙\n2. 丙丁\n\n1) 子丑\n2) 寅卯\n\n1. 早睡\n2. 早起'],
  'boxes to tick': ['出差行李清单\n□身份证\n□充电器\n☑电脑', '# 出差行李清单\n\n- [ ] 身份证\n- [ ] 充电器\n- [x] 电脑'],
  'a list in a list': ['要带的\n1. 证件\n  • 身份证\n  • 驾照\n2. 衣服', '# 要带的\n\n1. 证件\n   - 身份证\n   - 驾照\n2. 衣服'],
  'labels of one kind': [
    '杭州两日游\n📍Day1 西湖\n上午去断桥，人少好拍照。\n📍Day2 灵隐\n早点去，香火很旺。',
    '# 杭州两日游\n\n## 📍Day1 西湖\n\n上午去断桥，人少好拍照。\n\n## 📍Day2 灵隐\n\n早点去，香火很旺。',
  ],
  'labels above lists': [
    '番茄炒蛋\n用料\n番茄 2个\n鸡蛋 3个\n盐 少许\n做法\n1. 番茄切块。\n2. 鸡蛋打散。',
    '# 番茄炒蛋\n\n## 用料\n\n番茄 2个\n鸡蛋 3个\n盐 少许\n\n## 做法\n\n1. 番茄切块。\n2. 鸡蛋打散。',
  ],
  'a few words above each paragraph': [
    '为什么我不建议你裸辞\n\n存款花得很快\n房租、社保、吃饭，每个月固定支出至少五千块。\n\n找工作很慢\n我投了一百多份简历，拿到面试的不到十个。',
    '# 为什么我不建议你裸辞\n\n## 存款花得很快\n\n房租、社保、吃饭，每个月固定支出至少五千块。\n\n## 找工作很慢\n\n我投了一百多份简历，拿到面试的不到十个。',
  ],
  'a timetable is not a list': ['周末作息\n7:30 起床\n8:00 早饭\n9:00 出门', '# 周末作息\n\n7:30 起床\n8:00 早饭\n9:00 出门'],
  'numbers that are part of the words': ['第一讲 入门\n1.1 环境\n1.2 语法\n第二讲 进阶\n2.1 并发', '## 第一讲 入门\n\n1.1 环境\n1.2 语法\n\n## 第二讲 进阶\n\n2.1 并发'],
  'a letter has no title': ['亲爱的妈妈：\n您好！\n这个月工作很忙，周末大概回不去了，您别等我吃饭。\n女儿', '亲爱的妈妈：\n\n您好！\n\n这个月工作很忙，周末大概回不去了，您别等我吃饭。\n\n女儿'],
  'people talking have none either': ['小林：到了吗\n老周：刚出地铁\n小林：我在门口', '小林：到了吗\n老周：刚出地铁\n小林：我在门口'],
  'a sheet': ['价目表\t\t\n型号\t价格\t续航\nA|1\t899\t30h\nB\t\t40h', '# 价目表\n\n| 型号 | 价格 | 续航 |\n| --- | --- | --- |\n| A\\|1 | 899 | 30h |\n| B |  | 40h |'],
  'dividers and page breaks': ['第一段文字。\n——————\n第二段文字。\n+++\n第三段文字。', '第一段文字。\n\n---\n\n第二段文字。\n\n+++\n\n第三段文字。'],
  'indents of the writer': ['　　天刚亮，街上没有人，只有扫地的声音。\n　　他推开门，往左边看了一眼，又往右边看了一眼。', '天刚亮，街上没有人，只有扫地的声音。\n\n他推开门，往左边看了一眼，又往右边看了一眼。'],
  'a chat with dates': ['2026-12-22 12:03 小林\n周六有空吗\n2026-12-22 12:05 老周\n有，去哪', '2026-12-22 12:03 小林\n周六有空吗\n\n2026-12-22 12:05 老周\n有，去哪'],
  'labels with a colon': [
    'Banana Bread\n\nIngredients:\n3 ripe bananas\n1 cup sugar\n\nDirections:\n1. Mash the bananas.\n2. Bake for 60 minutes.',
    '# Banana Bread\n\n## Ingredients:\n\n3 ripe bananas\n1 cup sugar\n\n## Directions:\n\n1. Mash the bananas.\n2. Bake for 60 minutes.',
  ],
  'names above what they say': ['小林：\n到了吗\n老周：\n刚出地铁\n小林：\n我在门口', '小林：\n到了吗\n老周：\n刚出地铁\n小林：\n我在门口'],
  'versions, and what changed in each': [
    '1.4.0 - 2026-12-20\nAdded\n- Dark mode\nFixed\n- A crash\n1.3.2 - 2026-12-02\nFixed\n- Page numbers',
    '## 1.4.0 - 2026-12-20\n\n### Added\n\n- Dark mode\n\n### Fixed\n\n- A crash\n\n## 1.3.2 - 2026-12-02\n\n### Fixed\n\n- Page numbers',
  ],
  'clauses of a law': [
    '第十二条 有下列情形之一的，用人单位可以解除劳动合同：\n（一）严重违反规章制度的；\n（二）严重失职的。\n第十三条 用人单位应当提前三十日以书面形式通知劳动者本人。',
    '第十二条 有下列情形之一的，用人单位可以解除劳动合同：\n\n（一）严重违反规章制度的；\n\n（二）严重失职的。\n\n第十三条 用人单位应当提前三十日以书面形式通知劳动者本人。',
  ],
  'books, and what is said of them': [
    '年度书单\n《秋园》杨本芬\n八十岁老人写下的母亲一生，朴素得让人说不出话。\n《我在北京送快递》胡安焉\n写的是工作。',
    '# 年度书单\n\n## 《秋园》杨本芬\n\n八十岁老人写下的母亲一生，朴素得让人说不出话。\n\n## 《我在北京送快递》胡安焉\n\n写的是工作。',
  ],
  'songs': ['下雨天歌单\n《晴天》周杰伦\n《雨爱》杨丞琳', '# 下雨天歌单\n\n《晴天》周杰伦\n《雨爱》杨丞琳'],
  'words to learn': ['Unit 3 单词\napple 苹果\nbanana 香蕉', '# Unit 3 单词\n\napple 苹果\nbanana 香蕉'],
  'questions above their answers': [
    '退款说明\n可以退款吗？\n购买后七天内未使用，可以全额退款。\n多久到账？\n一般三到五个工作日原路退回。',
    '# 退款说明\n\n## 可以退款吗？\n\n购买后七天内未使用，可以全额退款。\n\n## 多久到账？\n\n一般三到五个工作日原路退回。',
  ],
  'facts in the middle of a letter': [
    '邀请函\n尊敬的张先生：\n我们诚挚地邀请您参加公司十周年庆典。\n时间：1月8日 18:00\n地点：1 号厅\n期待您的光临！\n某某科技有限公司\n2026年12月22日',
    '# 邀请函\n\n尊敬的张先生：\n\n我们诚挚地邀请您参加公司十周年庆典。\n\n时间：1月8日 18:00\n地点：1 号厅\n\n期待您的光临！\n\n某某科技有限公司\n2026年12月22日',
  ],
  'a chat out of another app': [
    'Anna Chen  12:03 PM\nMorning! Is the deck ready?\nTom Reed  12:05 PM\nAlmost. Two slides left.',
    'Anna Chen  12:03 PM\nMorning! Is the deck ready?\n\nTom Reed  12:05 PM\nAlmost. Two slides left.',
  ],
  'a timetable set with blanks': ['车次    出发    到达\nG7301   07:00   08:12\nG7303   08:30   09:41', '| 车次 | 出发 | 到达 |\n| --- | --- | --- |\n| G7301 | 07:00 | 08:12 |\n| G7303 | 08:30 | 09:41 |'],
  'a menu, with one dish in the last part': [
    "TODAY'S MENU\nStarters\nTomato soup 6\nGreen salad 7\nMains\nRoast chicken 18\nMushroom risotto 16\nDesserts\nApple tart 8",
    "# TODAY'S MENU\n\n## Starters\n\nTomato soup 6\nGreen salad 7\n\n## Mains\n\nRoast chicken 18\nMushroom risotto 16\n\n## Desserts\n\nApple tart 8",
  ],
  '1.1 under 1.': [
    '服务协议\n1. 服务内容\n1.1 乙方提供网站设计服务。\n1.2 具体内容见附件一。\n2. 费用\n2.1 服务费总计 20000 元。',
    '# 服务协议\n\n## 1. 服务内容\n\n1.1 乙方提供网站设计服务。\n\n1.2 具体内容见附件一。\n\n## 2. 费用\n\n2.1 服务费总计 20000 元。',
  ],
  'a text and its translation': [
    'A room without books is like a body without a soul.\n没有书的房间，就像没有灵魂的身体。\nReading is to the mind what exercise is to the body.\n阅读之于心灵，犹如运动之于身体。',
    'A room without books is like a body without a soul.\n没有书的房间，就像没有灵魂的身体。\n\nReading is to the mind what exercise is to the body.\n阅读之于心灵，犹如运动之于身体。',
  ],
  'versions with a v': ['v2.1.0\n新功能\n· 批量导出\n· 深色模式\nv2.0.3\n修复\n· 偶发闪退', '## v2.1.0\n\n### 新功能\n\n- 批量导出\n- 深色模式\n\n## v2.0.3\n\n### 修复\n\n- 偶发闪退'],
  'a second line under the title': [
    'Garlic Shrimp\nServes 2 | 15 minutes\n\nIngredients\n3 tbsp butter\n4 cloves garlic',
    '# Garlic Shrimp\n\nServes 2 | 15 minutes\n\n## Ingredients\n\n3 tbsp butter\n4 cloves garlic',
  ],
  'an address book': ['李娜\n138 0000 0000\n文三路 100 号 502 室\n\n王磊\n139 0000 0000\n中山东路 88 号', '## 李娜\n\n138 0000 0000\n文三路 100 号 502 室\n\n## 王磊\n\n139 0000 0000\n中山东路 88 号'],
  'steps that say so, and a tip': [
    '红烧肉\n食材\n五花肉 500克\n冰糖 30克\n步骤\n步骤1：切块，冷水下锅焯水。\n步骤2：炒糖色，放入肉块翻炒。\n小贴士\n别频繁开盖，肉会更软。',
    '# 红烧肉\n\n## 食材\n\n五花肉 500克\n冰糖 30克\n\n## 步骤\n\n步骤1：切块，冷水下锅焯水。\n\n步骤2：炒糖色，放入肉块翻炒。\n\n## 小贴士\n\n别频繁开盖，肉会更软。',
  ],
  'the bullets of Word': ['搬家清单\n•\t两个月前\no\t整理东西\no\t找三家报价\n•\t一周前\no\t冰箱除霜', '# 搬家清单\n\n- 两个月前\n   - 整理东西\n   - 找三家报价\n- 一周前\n   - 冰箱除霜'],
  'news with its source': [
    '城西又添一座图书馆\n来源：都市日报\n记者 王某\n12月22日，城西图书馆正式开馆。馆内藏书二十万册，每天开放到晚上九点。',
    '# 城西又添一座图书馆\n\n来源：都市日报\n记者 王某\n\n12月22日，城西图书馆正式开馆。馆内藏书二十万册，每天开放到晚上九点。',
  ],
  'a day by the hour': [
    '上海一日游\n09:00 外滩\n早上人少，沿江走一圈。\n11:30 南京东路\n吃本帮菜，记得取号。',
    '# 上海一日游\n\n## 09:00 外滩\n\n早上人少，沿江走一圈。\n\n## 11:30 南京东路\n\n吃本帮菜，记得取号。',
  ],
  'lines that begin alike': ['12.22 更新内容\n[新增] 批量导出\n[修复] 偶发闪退', '# 12.22 更新内容\n\n\\[新增\\] 批量导出\n\\[修复\\] 偶发闪退'],
  'pairs': ['写作业时听的\nSummer / 久石让\n天空之城 / 久石让', '# 写作业时听的\n\nSummer / 久石让\n天空之城 / 久石让'],
  'a poem, its poet and its notes': [
    '登鹳雀楼\n[唐] 王之涣\n白日依山尽，黄河入海流。\n欲穷千里目，更上一层楼。\n\n注释\n①鹳雀楼：在今山西永济。\n②穷：尽，使达到极点。',
    '# 登鹳雀楼\n\n\\[唐\\] 王之涣\n\n白日依山尽，黄河入海流。\n欲穷千里目，更上一层楼。\n\n## 注释\n\n1. 鹳雀楼：在今山西永济。\n2. 穷：尽，使达到极点。',
  ],
  'parts that begin with a very short line': [
    '喜宴菜单\n\n冷盘\n五香牛肉、白切鸡\n\n热菜\n清蒸石斑鱼\n黑椒牛柳\n\n水果\n时令水果拼盘',
    '# 喜宴菜单\n\n## 冷盘\n\n五香牛肉、白切鸡\n\n## 热菜\n\n清蒸石斑鱼\n黑椒牛柳\n\n## 水果\n\n时令水果拼盘',
  ],
  'verses are no such parts': ['雨停了\n我还在等你的消息\n\n天亮了\n街上没有人\n\n风起了\n你也没有来', '雨停了\n我还在等你的消息\n\n天亮了\n街上没有人\n\n风起了\n你也没有来'],
  'a week': ['一周健身计划\n周一 胸\n周二 背\n周三 休息', '# 一周健身计划\n\n周一 胸\n周二 背\n周三 休息'],
  'steps after what is needed': [
    'How to descale a kettle\n\nYou will need\n- vinegar\n- water\n\nStep 1: Mix\nFill the kettle halfway.\n\nStep 2: Boil\nLet it sit for a while.',
    '# How to descale a kettle\n\n## You will need\n\n- vinegar\n- water\n\n## Step 1: Mix\n\nFill the kettle halfway.\n\n## Step 2: Boil\n\nLet it sit for a while.',
  ],
  'steps under a heading of their own': ['手冲咖啡\n做法\n1. 磨豆\n像白砂糖那么粗。\n2. 注水\n绕圈慢慢倒。', '# 手冲咖啡\n\n## 做法\n\n### 1. 磨豆\n\n像白砂糖那么粗。\n\n### 2. 注水\n\n绕圈慢慢倒。'],
  'a song with its parts in brackets': [
    '小城夜雨\n作词：阿南\n作曲：阿南\n\n[主歌]\n石板路上的灯亮了又灭\n\n[副歌]\n雨下在小城的夜',
    '# 小城夜雨\n\n作词：阿南\n作曲：阿南\n\n## \\[主歌\\]\n\n石板路上的灯亮了又灭\n\n## \\[副歌\\]\n\n雨下在小城的夜',
  ],
  'a sign in two languages': [
    '安全提示 Safety\n请勿靠近电梯门 Keep clear of the doors\n儿童须由成人陪同 Children must be accompanied\n火警时请走楼梯 Use the stairs in case of fire',
    '# 安全提示 Safety\n\n请勿靠近电梯门 Keep clear of the doors\n儿童须由成人陪同 Children must be accompanied\n火警时请走楼梯 Use the stairs in case of fire',
  ],
  'facts with pictures in front': ['周日读书会第12期\n📖 书目：《我与地坛》\n📍 地点：河边书店二楼\n这一次我们聊聊“地坛”对你意味着什么。', '# 周日读书会第12期\n\n📖 书目：《我与地坛》\n📍 地点：河边书店二楼\n\n这一次我们聊聊“地坛”对你意味着什么。'],
  'a menu with a price for each size': [
    '阿婆茶楼点心纸\n小点 ¥16\n虾饺\n凤爪\n中点 ¥22\n叉烧包\n流沙包',
    '# 阿婆茶楼点心纸\n\n## 小点 ¥16\n\n虾饺\n凤爪\n\n## 中点 ¥22\n\n叉烧包\n流沙包',
  ],
  'cups and carrots': [
    "Lentil soup\n\nIngredients\n2 cups red lentils\n1 onion, chopped\n2 carrots, diced\n\nSteps\n1. Fry the onion.\n2. Add the lentils.",
    "# Lentil soup\n\n## Ingredients\n\n2 cups red lentils\n1 onion, chopped\n2 carrots, diced\n\n## Steps\n\n1. Fry the onion.\n2. Add the lentils.",
  ],
  'a poem in long lines, with its poet': [
    '浣溪沙\n晏殊〔宋〕\n一曲新词酒一杯，去年天气旧亭台。夕阳西下几时回？\n无可奈何花落去，似曾相识燕归来。小园香径独徘徊。',
    '# 浣溪沙\n\n晏殊〔宋〕\n\n一曲新词酒一杯，去年天气旧亭台。夕阳西下几时回？\n无可奈何花落去，似曾相识燕归来。小园香径独徘徊。',
  ],
  'a chat with two blanks before the date': [
    '舅妈  2026/12/20 19:02\n年夜饭订哪家？\n表哥  2026/12/20 19:05\n老地方吧，包间大\n舅妈  2026/12/20 19:06\n那我明天去交定金，每家先转300\n我  2026/12/20 19:10\n收到',
    '舅妈  2026/12/20 19:02\n年夜饭订哪家？\n\n表哥  2026/12/20 19:05\n老地方吧，包间大\n\n舅妈  2026/12/20 19:06\n那我明天去交定金，每家先转300\n\n我  2026/12/20 19:10\n收到',
  ],
  'a week with one time in it': ['第51周计划\n周一 交季度报告\n周二 牙医 16:30\n周三 和小北吃饭', '# 第51周计划\n\n周一 交季度报告\n周二 牙医 16:30\n周三 和小北吃饭'],
  'the last thing needed, right above the steps': [
    '红豆沙\n红豆 200克\n陈皮 一小块\n清水 1.5升\n1. 红豆提前泡一晚。\n2. 冷水下锅。',
    '# 红豆沙\n\n红豆 200克\n陈皮 一小块\n清水 1.5升\n\n1. 红豆提前泡一晚。\n2. 冷水下锅。',
  ],
  'days, and a sentence at the end': [
    '考试安排\n1月8日\n上午 语文\n下午 物理\n1月9日\n上午 英语\n考试前十五分钟进场，迟到半小时不得入场。',
    '# 考试安排\n\n## 1月8日\n\n上午 语文\n下午 物理\n\n## 1月9日\n\n上午 英语\n\n考试前十五分钟进场，迟到半小时不得入场。',
  ],
  'two parts, each with a name': [
    "What's new in 5.4\n\nEditor\nPaste tables from a sheet\nUndo goes back 200 steps\n\nExport\nFiles are half the size\nCards keep their order\n\nThanks for the reports.",
    "# What's new in 5.4\n\n## Editor\n\nPaste tables from a sheet\nUndo goes back 200 steps\n\n## Export\n\nFiles are half the size\nCards keep their order\n\nThanks for the reports.",
  ],
  'a menu with a line under its name': [
    'Sunday Brunch\nserved until 3 pm\n\nEggs\nEggs Benedict 11\nShakshuka 10\n\nDrinks\nOrange juice 5\nMimosa 8',
    '# Sunday Brunch\n\nserved until 3 pm\n\n## Eggs\n\nEggs Benedict 11\nShakshuka 10\n\n## Drinks\n\nOrange juice 5\nMimosa 8',
  ],
  'a song with three names': [
    '雨夜的士\n曲：阿Ken\n词：小鹿\n唱：小鹿\n\nVerse 1\n雨水打湿霓虹\n司机问我去哪\n\nChorus\n带我回那年夏天\n那里还有你的声音',
    '# 雨夜的士\n\n曲：阿Ken\n词：小鹿\n唱：小鹿\n\n## Verse 1\n\n雨水打湿霓虹\n司机问我去哪\n\n## Chorus\n\n带我回那年夏天\n那里还有你的声音',
  ],
  'two poems under one title': [
    '悯农二首\n李绅 唐\n其一\n春种一粒粟，秋收万颗子。\n其二\n锄禾日当午，汗滴禾下土。',
    '# 悯农二首\n\n李绅 唐\n\n## 其一\n\n春种一粒粟，秋收万颗子。\n\n## 其二\n\n锄禾日当午，汗滴禾下土。',
  ],
  'a poem in short stanzas, with its poet': ['站台\n陆小弦\n\n火车开走以后\n站台忽然宽了\n\n像一个人\n拿不定主意', '# 站台\n\n陆小弦\n\n火车开走以后\n站台忽然宽了\n\n像一个人\n拿不定主意'],
  'an order': ['三号桌\n酸菜鱼 不要花椒\n米饭 x3\n可乐 x2 去冰\n加急', '# 三号桌\n\n酸菜鱼 不要花椒\n米饭 x3\n可乐 x2 去冰\n加急'],
  'a recipe with a line under its name': [
    'Miso butter salmon\nServes 2 | 20 minutes\n\n2 salmon fillets\n1 tbsp white miso\n1 tsp honey\n\nMash the miso and honey together. Spread it on the salmon.',
    '# Miso butter salmon\n\nServes 2 | 20 minutes\n\n2 salmon fillets\n1 tbsp white miso\n1 tsp honey\n\nMash the miso and honey together. Spread it on the salmon.',
  ],
  'days with a name each': [
    'Monday: legs\nSquats 4x8\nLunges 3x12\nWednesday: push\nBench press 4x8\nDips 3x10',
    '## Monday: legs\n\nSquats 4x8\nLunges 3x12\n\n## Wednesday: push\n\nBench press 4x8\nDips 3x10',
  ],
  'a rota, in which a name comes back': ['本周值班\n12/22 周二 小林\n12/23 周三 阿泽\n12/24 周四 小林\n12/25 周五 老何', '# 本周值班\n\n12/22 周二 小林\n12/23 周三 阿泽\n12/24 周四 小林\n12/25 周五 老何'],
  'versions without a v': [
    '2.8.1\nFIX crash on empty file\nFIX wrong date in header\n2.8.0\nADD dark theme\nCHANGE smaller download',
    '## 2.8.1\n\nFIX crash on empty file\nFIX wrong date in header\n\n## 2.8.0\n\nADD dark theme\nCHANGE smaller download',
  ],
  'a song and its translation, line by line': ['Somewhere the rivers meet\n在河流相遇的某处\nI will wait for you\n我会等你', 'Somewhere the rivers meet\n在河流相遇的某处\nI will wait for you\n我会等你'],
  'verse in sentences that run over two lines': ['The moon came in without knocking\nand sat down on the bed.\nI had nothing to offer\nbut the last of the bread.', 'The moon came in without knocking\nand sat down on the bed.\nI had nothing to offer\nbut the last of the bread.'],
  'facts, and a list that begins with a colon': [
    '麦田面包\n营业时间：7:30-20:00（周一休息）\n地址：桂花路17号\n每日出炉：\n8:00 吐司\n10:30 可颂\n15:00 欧包',
    '# 麦田面包\n\n营业时间：7:30-20:00（周一休息）\n地址：桂花路17号\n\n每日出炉：\n8:00 吐司\n10:30 可颂\n15:00 欧包',
  ],
  'fields to fill in': ['租金：每月3200元，押一付一。\n\n借款人：李某\n身份证号：\n日期：2026年12月22日\n\n甲方签字：\n乙方签字：', '租金：每月3200元，押一付一。\n\n借款人：李某\n身份证号：\n日期：2026年12月22日\n\n甲方签字：\n乙方签字：'],
  'a menu with a part of one character': [
    '晨光咖啡\n\n咖啡\n美式 ... 18\n拿铁 ... 24\n\n茶\n桂花乌龙 ... 20\n洛神花茶 ... 20\n\n甜点\n巴斯克 ... 32\n柠檬挞 ... 28',
    '# 晨光咖啡\n\n## 咖啡\n\n美式 ... 18\n拿铁 ... 24\n\n## 茶\n\n桂花乌龙 ... 20\n洛神花茶 ... 20\n\n## 甜点\n\n巴斯克 ... 32\n柠檬挞 ... 28',
  ],
  'dishes with a line about each': [
    'The Little Oven\n\nStarters\nTomato soup – 6\nwith basil and sourdough\nBurrata – 9\npeaches, mint, olive oil\n\nMains\nRoast chicken – 16\nlemon, thyme, new potatoes',
    '# The Little Oven\n\n## Starters\n\nTomato soup – 6\nwith basil and sourdough\nBurrata – 9\npeaches, mint, olive oil\n\n## Mains\n\nRoast chicken – 16\nlemon, thyme, new potatoes',
  ],
  'steps that could count something': [
    '1 鸡翅两面划刀\n2 把油烧热\n3 倒可乐没过鸡翅\n4 小火20分钟，大火收汁',
    '1. 鸡翅两面划刀\n2. 把油烧热\n3. 倒可乐没过鸡翅\n4. 小火20分钟，大火收汁',
  ],
  'a song in which a part has no words': [
    '[主歌]\n霓虹灯照住你个影\n风吹过湿了的街\n[间奏]\n[主歌]\n糖水铺已经关了门\n剩低一张旧餐牌',
    '## \\[主歌\\]\n\n霓虹灯照住你个影\n风吹过湿了的街\n\n## \\[间奏\\]\n\n## \\[主歌\\]\n\n糖水铺已经关了门\n剩低一张旧餐牌',
  ],
  'days in two languages': [
    "图书馆元旦开放时间\nLibrary Hours on New Year's Day\n\n12月31日 9:00–17:00\nDec 31, 9 am–5 pm\n\n1月1日 闭馆\nJan 1, closed\n\n1月2日起恢复正常。\nRegular hours resume on Jan 2.",
    "# 图书馆元旦开放时间\n\nLibrary Hours on New Year's Day\n\n12月31日 9:00–17:00\nDec 31, 9 am–5 pm\n\n1月1日 闭馆\nJan 1, closed\n\n1月2日起恢复正常。\nRegular hours resume on Jan 2.",
  ],
  'an empty line after every line': [
    '老灶火锅\n\n锅底\n\n牛油锅 68元\n\n番茄锅 48元\n\n酒水\n\n酸梅汤 12元\n\n啤酒 8元',
    '# 老灶火锅\n\n## 锅底\n\n牛油锅 68元\n\n番茄锅 48元\n\n## 酒水\n\n酸梅汤 12元\n\n啤酒 8元',
  ],
  'a poem with an empty line after every line': ['登鹳雀楼\n\n王之涣（唐）\n\n白日依山尽，\n\n黄河入海流。', '# 登鹳雀楼\n\n王之涣（唐）\n\n白日依山尽，\n\n黄河入海流。'],
  'the rows of a sheet with empty lines between them': ['联系方式\n\n姓名\t部门\t电话\n\n林一\t设计\t8126\n\n周二\t运营\t8127', '# 联系方式\n\n姓名\t部门\t电话\n\n林一\t设计\t8126\n\n周二\t运营\t8127'],
  'a title right above the first section': [
    'Keeping a basil plant alive\nLight\nPut it on a sunny windowsill, at least six hours a day.\nWater\nWater from below when the top of the soil feels dry.',
    '# Keeping a basil plant alive\n\n## Light\n\nPut it on a sunny windowsill, at least six hours a day.\n\n## Water\n\nWater from below when the top of the soil feels dry.',
  ],
  'versions, the last one with a word more': [
    '1.8.0 更新内容（12月18日）\n- 新增：订单可以分开寄\n- 修复：部分安卓机型无法付款\n1.7.2（12月2日）\n- 修复：优惠券不显示',
    '## 1.8.0 更新内容（12月18日）\n\n- 新增：订单可以分开寄\n- 修复：部分安卓机型无法付款\n\n## 1.7.2（12月2日）\n\n- 修复：优惠券不显示',
  ],
  'what was added and fixed in each version': [
    'v2.1.0\nAdded\nDark mode for the reader\nSwipe to go back\nFixed\nPage numbers in PDF export\n\nv2.0.1\nFixed\nLogin on old devices',
    '## v2.1.0\n\n### Added\n\nDark mode for the reader\nSwipe to go back\n\n### Fixed\n\nPage numbers in PDF export\n\n## v2.0.1\n\n### Fixed\n\nLogin on old devices',
  ],
  'a title in two languages, above facts': [
    '冬日市集\nWinter Market\n时间 Time：12月24日 14:00\n地点 Place：老码头 Old Pier\n热红酒、手作、现场音乐',
    '# 冬日市集\n\nWinter Market\n时间 Time：12月24日 14:00\n地点 Place：老码头 Old Pier\n热红酒、手作、现场音乐',
  ],
  'notes of which one part ends with a colon': [
    '普通心理学 第3讲\n\n记忆的三个阶段：\n编码 → 存储 → 提取\n\n短时记忆\n容量：7±2 个组块\n时间：约20秒\n\n长时记忆\n容量几乎无限，但提取会失败',
    '# 普通心理学 第3讲\n\n## 记忆的三个阶段：\n\n编码 → 存储 → 提取\n\n## 短时记忆\n\n容量：7±2 个组块\n时间：约20秒\n\n## 长时记忆\n\n容量几乎无限，但提取会失败',
  ],
  'a plan by the times of the day': [
    '明天的计划\n上午\n背单词\n数学卷子一套\n下午\n物理错题\n晚上\n看一集纪录片\n早睡！',
    '# 明天的计划\n\n## 上午\n\n背单词\n数学卷子一套\n\n## 下午\n\n物理错题\n\n## 晚上\n\n看一集纪录片\n早睡！',
  ],
  'parts in capitals': [
    'BUBBLE TEA\nBrown sugar 6\nTaro 6\n\nFRUIT TEA\nMango 5.5\nLychee 5.5\n\nTOPPINGS +0.8\npearls, coconut jelly, pudding',
    '## BUBBLE TEA\n\nBrown sugar 6\nTaro 6\n\n## FRUIT TEA\n\nMango 5.5\nLychee 5.5\n\n## TOPPINGS +0.8\n\npearls, coconut jelly, pudding',
  ],
  'two journeys': [
    '12月30日 周三\nG1234 上海虹桥 09:12 → 北京南 13:40\n座位 07车12F\n\n1月3日 周日\nG1267 北京南 16:05 → 上海虹桥 20:33\n座位 03车05A',
    '## 12月30日 周三\n\nG1234 上海虹桥 09:12 → 北京南 13:40\n座位 07车12F\n\n## 1月3日 周日\n\nG1267 北京南 16:05 → 上海虹桥 20:33\n座位 03车05A',
  ],
  'opening hours, some of them days off': [
    '游泳馆开放时间\n周一 闭馆\n周二至周五 12:00-21:00\n周六、周日 9:00-21:00\n1月1日 闭馆一天\n最后入场时间为闭馆前一小时。',
    '# 游泳馆开放时间\n\n周一 闭馆\n周二至周五 12:00-21:00\n周六、周日 9:00-21:00\n1月1日 闭馆一天\n\n最后入场时间为闭馆前一小时。',
  ],
  'shops with their hours': [
    '体验店地址\n\n上海\n静安区南京西路1266号3楼\n周一至周日 10:00-22:00\n\n成都\n锦江区中纱帽街8号\n周一至周日 10:00-22:00',
    '# 体验店地址\n\n## 上海\n\n静安区南京西路1266号3楼\n周一至周日 10:00-22:00\n\n## 成都\n\n锦江区中纱帽街8号\n周一至周日 10:00-22:00',
  ],
  'an address with a country in it': ['Hotel Lindenhof\nLindenstrasse 12\n8001 Zurich\nSwitzerland\nTel. +41 44 000 00 00\nCheck-in from 15:00', 'Hotel Lindenhof\nLindenstrasse 12\n8001 Zurich\nSwitzerland\nTel. +41 44 000 00 00\nCheck-in from 15:00'],
  'a song with a line in brackets under its name': [
    "THE FERRYMAN'S DAUGHTER\n(Traditional, arr. J. Holt)\n\nThe ferryman's daughter had hair like the sun,\nAnd she rowed the river till daylight was done.",
    "# THE FERRYMAN'S DAUGHTER\n\n(Traditional, arr. J. Holt)\n\nThe ferryman's daughter had hair like the sun,\nAnd she rowed the river till daylight was done.",
  ],
  'commands': ['Git 常用命令\ngit status 查看状态\ngit add . 添加改动\ngit push 推送', '# Git 常用命令\n\ngit status 查看状态\ngit add . 添加改动\ngit push 推送'],
  'a song with its writer': ["Lantern Street\nWords and music: May Lin\n\nThere's a light on Lantern Street\nWhere we used to meet", "# Lantern Street\n\nWords and music: May Lin\n\nThere's a light on Lantern Street\nWhere we used to meet"],
  'one sentence in three languages': ['中文：请勿触摸展品。\nEnglish: Please do not touch.\n日本語：展示品に触れないでください。', '中文：请勿触摸展品。\n\nEnglish: Please do not touch.\n\n日本語：展示品に触れないでください。'],
  'a poem with long lines': [
    '如梦令\n宋代：李清照\n昨夜雨疏风骤，浓睡不消残酒。\n试问卷帘人，却道海棠依旧。',
    '# 如梦令\n\n宋代：李清照\n\n昨夜雨疏风骤，浓睡不消残酒。\n试问卷帘人，却道海棠依旧。',
  ],
  'the parts of a song': [
    '海边的信\n词曲：小林\n\n主歌\n潮水退去的时候\n副歌\n我把信折成一只船\n主歌\n灯塔亮起的时候\n副歌\n我把信折成一只船',
    '# 海边的信\n\n词曲：小林\n\n## 主歌\n\n潮水退去的时候\n\n## 副歌\n\n我把信折成一只船\n\n## 主歌\n\n灯塔亮起的时候\n\n## 副歌\n\n我把信折成一只船',
  ],
  'a policy and its date': [
    'Privacy Policy\nLast updated: December 1, 2026\n\nWhat we collect\nWe collect your email address when you sign up.\n\nHow we use it\nWe use it to send you receipts and nothing else.',
    '# Privacy Policy\n\nLast updated: December 1, 2026\n\n## What we collect\n\nWe collect your email address when you sign up.\n\n## How we use it\n\nWe use it to send you receipts and nothing else.',
  ],
  'lines cut to the width of a page': [
    '随着人工智能技术的快速发展，越来越多的企业开始\n尝试将其应用到日常工作中。然而，如何衡量投入与产\n出，仍然是一个没有标准答案的问题。\n本文结合三个案例，讨论中小企业在引入人工智能时常\n见的误区，并给出若干建议。',
    '随着人工智能技术的快速发展，越来越多的企业开始尝试将其应用到日常工作中。然而，如何衡量投入与产出，仍然是一个没有标准答案的问题。\n\n本文结合三个案例，讨论中小企业在引入人工智能时常见的误区，并给出若干建议。',
  ],
  'a letter cut by a mail program': [
    'Dear Anna,\n\nthank you for your letter. I was very glad to hear that the move went\nwell and that the children have already found friends in the new school,\nwhich is not easy in the middle of the year.\n\nTom has to be in Hamburg for work at the end of March, so we could stay\nfor the weekend and leave on Monday.\n\nMaria',
    'Dear Anna,\n\nthank you for your letter. I was very glad to hear that the move went well and that the children have already found friends in the new school, which is not easy in the middle of the year.\n\nTom has to be in Hamburg for work at the end of March, so we could stay for the weekend and leave on Monday.\n\nMaria',
  ],
  'lines that are as wide by chance': [
    '早上八点半在公司楼下集合，千万不要迟到了\n车是九点出发，大概十点半到，带好颈枕水杯\n到了先去酒店放行李，然后十一点半一起吃饭\n下午的会从一点半开始，中间会休息十五分钟。',
    '早上八点半在公司楼下集合，千万不要迟到了\n车是九点出发，大概十点半到，带好颈枕水杯\n到了先去酒店放行李，然后十一点半一起吃饭\n下午的会从一点半开始，中间会休息十五分钟。',
  ],
  'signs that Markdown would take': [
    '用 List<String> 存，乘法写 3*4*5。\n路径是 C:\\Users\\me，变量叫 __init__。\n[1]: https://example.com\n---\n人均100~150元，排队30~40分钟',
    '用 List\\<String> 存，乘法写 3\\*4\\*5。\n\n路径是 C:\\\\Users\\\\me，变量叫 \\_\\_init\\_\\_。\n\n\\[1\\]: https://example.com\n\n---\n\n人均100\\~150元，排队30\\~40分钟',
  ],
  'Markdown keeps its meaning': ['# 说明\n## 安装\n要用的\n1. 甲\n2. 乙\n\n**重点**和`code`\n\n| a | b |\n|---|---|\n| 1 | 2 |', '# 说明\n\n## 安装\n\n要用的\n\n1. 甲\n2. 乙\n\n**重点**和`code`\n\n| a | b |\n| --- | --- |\n| 1 | 2 |'],
  'an answer with Markdown and other marks': ['**结论**：可以。\n一、价格\n• 便宜\n• 稳定\n二、服务\n• 快', '**结论**：可以。\n\n## 一、价格\n\n- 便宜\n- 稳定\n\n## 二、服务\n\n- 快'],
  'a reply under a quoted line': ['> 今天开会吗\n改到周四了', '> 今天开会吗\n\n改到周四了'],
}

const html = (md: string) => {
  const box = document.createElement('div')
  box.innerHTML = mdToHtml(md)
  return box
}
/** Marks that a list, a divider or a sheet draws in its own way; in Markdown, its signs too. */
const MARKS = /^[ \u3000]*(?:[•□☑·]|o\t|- |\d+[.、]|[1-9] (?=[\u4e00-\u9fff])|（\d+）|[①②]|\d\ufe0f\u20e3|[-—]{3,}$|\+{3}$)/gm
const SIGNS = /^(?:> |#+ |[-|]+$)|[*`|]/gm
/** What of a text cannot be found in its picture, in the order it was written. */
function lost(text: string) {
  const drawn = toBlocks(pastedText(text, true))
    .map((b) => ('runs' in b ? b.runs : b.type === 'table' ? [b.head, ...b.rows].flat(2) : []).map((r) => r.text).join(''))
    .join('')
  let at = 0
  return Array.from(text.replace(MARKS, '').replace(isMarkdown(text) ? SIGNS : '', '').replace(/\s/g, '')).filter((c) => {
    const found = drawn.indexOf(c, at)
    if (found >= 0) at = found + c.length
    return found < 0
  })
}

describe('pasting plain text', () => {
  it.each(Object.keys(READ))('reads %s', (name) => {
    const [text, md] = READ[name]
    expect(pastedText(text, true)).toBe(md)
  })

  it.each(Object.keys(READ))('loses nothing of %s', (name) => {
    expect(lost(READ[name][0])).toEqual([])
  })

  it.each(Object.keys(READ))('shows and stores the same: %s', (name) => {
    const md = pastedText(READ[name][0], true)
    expect(domToMd(html(md))).toBe(md)
  })

  it('keeps a signature together, and paragraphs apart', () => {
    expect(pastedText('致毕业生：\n愿你们走出校门的时候，仍然记得第一次走进来的样子。\n                  班主任 陈老师\n                  2026年6月')).toMatch(/班主任 陈老师\n2026年6月$/)
    expect(pastedText('　　第一段话\n　　第二段话写得比第一段长一些，也比一句诗要长')).toBe('第一段话\n\n第二段话写得比第一段长一些，也比一句诗要长')
  })

  it('takes no longer for a line the more there are above it', () => {
    const took = (many: number) => {
      const lines = plainLines(Array.from({ length: many }, (_, i) => '苹果' + '一二三四五六七八九'[i % 9] + '个').join('\n'))
      const from = performance.now()
      understand(lines, true, true)
      return performance.now() - from
    }
    took(400)
    // ten times the lines: a hundred times the work, if each looked at all the others
    // the best of three, for the machine may have other things to do
    const best = (many: number) => Math.min(took(many), took(many), took(many))
    expect(best(4000)).toBeLessThan(90 * Math.max(4, best(400)))
  })

  it('reads nothing where there is nothing', () => {
    for (const text of ['', '\n', ' \n\t\n']) expect(pastedText(text, true)).toBe('')
  })

  it('finds a table right under lines, without an empty one', () => {
    expect(pastedText('班委\n先开会\n先报名\n职务\t姓名\n班长\t周航\n学委\t苏晴', true)).toBe(
      '# 班委\n\n先开会\n\n## 先报名\n\n| 职务 | 姓名 |\n| --- | --- |\n| 班长 | 周航 |\n| 学委 | 苏晴 |',
    )
  })

  it('guesses a title on an empty page only', () => {
    const text = '周末清单\n\n1、买菜\n2、洗车'
    expect(pastedText(text, true)).toBe('# 周末清单\n\n1. 买菜\n2. 洗车')
    expect(pastedText(text)).toBe('## 周末清单\n\n1. 买菜\n2. 洗车')
  })
})

describe('the title of a paste', () => {
  const titled = (text: string) => pastedText(text, true).startsWith('# ')

  it.each([
    ['is a name for the lines below', '复习重点\n函数的单调性\n三角函数图像变换\n数列求和的四种方法'],
    ['is a name with 的', '周末想做的事\n去海边走走\n把书架整理好\n给外婆打电话'],
    ['is a name in English', 'House rules\nNo shoes inside\nQuiet after ten\nFeed the cat'],
    ['begins unlike the lines below', '我的一天\n先洗脸刷牙\n先喝一杯水\n先开窗'],
    ['stands above lines in two parts', '宿舍值日\n小马 扫地\n阿强 倒垃圾\n老周 拖地'],
    ['stands above lines with a comma', '三种咖啡豆\n云南保山，坚果味\n埃塞耶加，花香\n巴西，巧克力味'],
    ['is much shorter', '小满\n麦粒渐满\n雨水渐满\n心事刚刚好'],
    ['is longer than the things below', '面包店今日上新\n海盐可颂\n黑芝麻贝果\n肉桂卷'],
    ['only names what the others say', '第三次搬家\n箱子比上次少了一半\n带走的只有书和锅\n钥匙放在鞋柜上了'],
    ['is a question', 'iPad 和笔记本怎么选？\n记笔记、画画选 iPad\n写论文、写代码选笔记本\n出门多就选轻的'],
    ['is a question with options', '你是哪种朋友？\nA. 随叫随到\nB. 一年见一次\nC. 带大家吃好吃的'],
    ['is a name with a colon', '家长会记录：\n1、每天阅读30分钟\n2、寒假作业1月20日发'],
    ['has one line between it and the first heading', 'Weekly sync, Dec 21\nAttendees: Priya, Tom\nDecisions\n- Ship on Jan 6\n- Drop the beta flag\nAction items\n- Tom: update the docs'],
    ['is an invitation, with a letter below', '诚挚邀请\n张先生阖家：\n我们定于2027年1月16日举行婚礼。'],
  ])('%s', (_, text) => expect(titled(text)).toBe(true))

  it.each([
    ['somebody who says who he is', '大家好，我是小林\n\n今年刚来杭州，平时喜欢爬山、拍照、逛菜市场，也喜欢下雨天待在家里看书。\n\n想认识周末能一起出门的朋友。'],
    ['a chat out of Telegram', 'Anna, [22.12.26 12:03]\n\nAre we still on for tomorrow? I would like to bring my sister.\n\nTom, [22.12.26 12:05]\n\nYes, of course!'],
    ['a short talk', '晚饭吃什么？\n随便\n那就吃面'],
    ['a list with a few words before it', '麻烦分别寄到：\n1. 北京 张敏\n2. 成都 刘洋'],
    ['things to buy', '鸡胸肉\n西兰花\n糙米饭\n水煮蛋'],
    ['things to buy, counted', '胡萝卜两根\n土豆三个\n洋葱一个\n牛腩一斤'],
    ['a song', '没有什么能够阻挡\n你对自由的向往\n天马行空的生涯\n你的心了无牵挂'],
    ['a few words broken by hand', '愿你\n有好运气\n如果没有\n愿你在慈悲中学会坚强'],
    ['lines that begin alike', '一杯敬朝阳\n一杯敬月光\n唤醒我的向往\n温柔了寒窗'],
    ['books, one a line', '《秋园》，杨本芬，讲母亲的一生\n《也许你该找个人聊聊》，洛莉，写咨询\n《坛经校释》，慧能，一本读了很久的书'],
    ['an address', 'Marta Silva\nRua das Flores 12\n4050-265 Porto\nPortugal'],
  ])('is not the first line of %s', (_, text) => expect(titled(text)).toBe(false))
})

describe('pasting formatted text that is only bold', () => {
  const md = (h: string) => domToMd(html(domToMd(Object.assign(document.createElement('div'), { innerHTML: pastedHtml(h, '', true)!.html }))))

  it('takes bold lines above paragraphs for headings', () => {
    expect(md('<p>天冷了，羊肉汤开始排队。</p><p><strong>01 汤要白</strong></p><p>大火冲开。</p><p><strong>02 肉要薄</strong></p><p>入口才嫩。</p>')).toBe(
      '天冷了，羊肉汤开始排队。\n\n## 01 汤要白\n\n大火冲开。\n\n## 02 肉要薄\n\n入口才嫩。',
    )
  })

  it('but not bold sentences', () => {
    const p = '<p>先说。</p><p><b>这件事很重要，请认真听。</b></p><p>后面。</p><p><b>这件事也重要，不要忘记。</b></p><p>完了。</p>'
    expect(md(p)).toBe('先说。\n\n**这件事很重要，请认真听。**\n\n后面。\n\n**这件事也重要，不要忘记。**\n\n完了。')
  })

  it('reads numbers and dots typed into paragraphs', () => {
    expect(md('<p><b>周末要买的</b></p><p>1. 鸡蛋</p><p>2. 牛奶</p>')).toBe('# 周末要买的\n\n1. 鸡蛋\n2. 牛奶')
  })
})
