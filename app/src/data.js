'use strict';

const APP_VERSION = '2.3.4';
const BACKUP_SCHEMA_VERSION = 1;
const COPY = (zh, en) => [zh, en];
// Drafts store numeric indices. Keep existing entries in order and append new pools at the end.
const storyPools={
  daily:[
    COPY('旧钥匙','old key'),COPY('搪瓷杯','enamel mug'),COPY('橘子','orange'),COPY('怀表','pocket watch'),COPY('雨伞','umbrella'),COPY('石子','pebble'),COPY('火柴盒','matchbox'),COPY('帆布包','canvas bag'),COPY('明信片','postcard'),COPY('棉线','cotton thread'),COPY('风铃','wind chime'),COPY('柠檬','lemon'),COPY('收音机','radio'),COPY('旧船票','ferry ticket'),COPY('钢笔','fountain pen'),COPY('铃铛','bell'),COPY('半支蜡烛','half a candle'),COPY('薄荷糖','mint'),COPY('围巾','scarf'),COPY('玻璃瓶','glass bottle'),COPY('口哨','whistle'),COPY('木梳','wooden comb'),COPY('茶叶罐','tea tin'),COPY('丝带','ribbon'),
    COPY('桂花糕','osmanthus cake'),COPY('车票夹','ticket wallet'),COPY('雨靴','rain boots'),
    COPY('草帽','straw hat'),COPY('竹篮','bamboo basket'),COPY('饭盒','lunch box'),
    COPY('热水袋','hot water bottle'),COPY('羽毛球','shuttlecock'),COPY('帆布鞋','canvas shoes'),
    COPY('保温杯','thermos'),COPY('铅笔屑','pencil shavings'),COPY('松果','pine cone'),
    COPY('盐汽水','salted soda'),COPY('棉花糖','cotton candy'),COPY('蟹壳','crab shell'),
    COPY('蓝墨水','blue ink'),COPY('针线盒','sewing kit'),COPY('纸飞机','paper plane'),
    COPY('零钱包','coin purse'),COPY('扑克牌','playing card'),COPY('爆米花','popcorn'),
    COPY('洗衣粉','washing powder'),COPY('栀子花','gardenia'),COPY('猫爪印','cat paw print')
  ],
  past:[
    COPY('旧怀表','antique watch'),COPY('煤油灯','kerosene lamp'),COPY('竹简','bamboo slip'),
    COPY('铜镜','bronze mirror'),COPY('算盘','abacus'),COPY('银元','silver dollar'),
    COPY('黑胶唱片','vinyl record'),COPY('泛黄的电报','yellowed telegram'),COPY('黄包车','rickshaw'),
    COPY('胶片相机','film camera'),COPY('手摇电话','crank telephone'),COPY('羊皮卷','parchment scroll'),
    COPY('玉玺','jade seal'),COPY('马车','carriage'),COPY('油纸伞','oiled paper parasol'),
    COPY('木活字','wood type'),COPY('留声机','gramophone'),COPY('古井','old well'),
    COPY('铠甲','suit of armor'),COPY('船锚','anchor'),COPY('宫灯','palace lantern'),
    COPY('打字机','typewriter'),COPY('粮票','ration coupon'),COPY('毛笔','ink brush')
  ],
  modern:[
    COPY('智能手机','smartphone'),COPY('无线耳机','wireless earbuds'),COPY('充电宝','power bank'),
    COPY('外卖柜','delivery locker'),COPY('二维码','QR code'),COPY('扫地机器人','robot vacuum'),
    COPY('无人机','drone'),COPY('高铁票','bullet train ticket'),COPY('移动硬盘','portable drive'),
    COPY('智能手环','fitness tracker'),COPY('全息投影','hologram'),COPY('电子书','e-book'),
    COPY('门禁卡','key card'),COPY('自动售货机','vending machine'),COPY('行车记录仪','dashcam'),
    COPY('太空服','spacesuit'),COPY('光纤','optical fiber'),COPY('电竞椅','gaming chair'),
    COPY('地铁闸机','subway turnstile'),COPY('3D 打印机','3D printer'),COPY('潜水艇','submarine'),
    COPY('卫星天线','satellite dish'),COPY('虚拟现实眼镜','VR headset'),COPY('机械义肢','prosthetic arm')
  ],
  fantasy:[
    COPY('时光机','time machine'),COPY('未来飞船','starship from the future'),COPY('失重的海','weightless sea'),
    COPY('会说谎的镜子','lying mirror'),COPY('梦境售票亭','dream ticket booth'),COPY('月球旅馆','lunar hotel'),
    COPY('会下雪的邮筒','snowing mailbox'),COPY('平行世界的门','portal to a parallel world'),COPY('星尘沙漏','stardust hourglass'),
    COPY('黑洞列车','black hole express'),COPY('记忆典当行','memory pawnshop'),COPY('海底钟楼','undersea bell tower'),
    COPY('倒着流的瀑布','uphill waterfall'),COPY('影子裁缝','shadow tailor'),COPY('会长大的地图','growing map'),
    COPY('永夜灯塔','lighthouse of eternal night'),COPY('最后一颗太阳','last sun'),COPY('漂浮的城堡','floating castle'),
    COPY('装着雷声的瓶子','bottled thunder'),COPY('穿越千年的信','letter across a millennium'),COPY('银河渡口','galactic ferry dock'),
    COPY('时间碎片','shard of time'),COPY('云上的鲸鱼','whale above the clouds'),COPY('会呼吸的星球','breathing planet')
  ],
  abstract:[
    COPY('遗忘','oblivion'),COPY('乡愁','homesickness'),COPY('勇气','courage'),
    COPY('自由','freedom'),COPY('孤独','loneliness'),COPY('好奇心','curiosity'),
    COPY('悔意','regret'),COPY('信任','trust'),COPY('永恒','eternity'),
    COPY('嫉妒','jealousy'),COPY('秘密','a secret'),COPY('直觉','intuition'),
    COPY('承诺','a promise'),COPY('重逢','reunion'),COPY('偏见','prejudice'),
    COPY('侥幸','a lucky escape'),COPY('沉默','silence'),COPY('谎言','a lie'),
    COPY('宿命','fate'),COPY('告别','farewell'),COPY('愿望','a wish'),
    COPY('错觉','an illusion'),COPY('代价','a price to pay'),COPY('希望','hope')
  ]
};
// The original 144 IDs remain readable in drafts. New draws use the replacements below.
const storyCatalog=Object.values(storyPools).flat();
const storyReplacements=new Map([
  ['遗忘',COPY('遗失的记忆','a lost memory')],['自由',COPY('自由的代价','the price of freedom')],
  ['孤独',COPY('孤独感','a sense of loneliness')],['信任',COPY('信任的裂痕','a breach of trust')],
  ['永恒',COPY('永恒的誓言','an eternal vow')],['嫉妒',COPY('嫉妒心','a pang of jealousy')],
  ['承诺',COPY('童年的约定','a childhood pact')],['重逢',COPY('重逢的喜悦','the joy of reunion')],
  ['侥幸',COPY('意外的好运','a stroke of luck')],['沉默',COPY('长久的沉默','a long silence')],
  ['告别',COPY('临别的祝福','a parting blessing')],['希望',COPY('一线希望','a glimmer of hope')]
]);
storyCatalog.push(...storyReplacements.values());
storyPools.abstract=storyPools.abstract.map(pair=>storyReplacements.get(pair[0])||pair);
const LAB_DATA = {
  groups: {
    focus: COPY('注意与反应', 'Attention'),
    memory: COPY('记忆', 'Memory'),
    thinking: COPY('推理与创作', 'Reasoning & creativity')
  },
  skills:{
    cards:COPY('认知灵活性 · 逻辑推理','Flexibility · Reasoning'),
    schulte:COPY('视觉搜索 · 注意力','Visual search · Focus'),
    stroop:COPY('抗干扰 · 反应速度','Inhibition · Speed'),
    nback:COPY('工作记忆 · 注意分配','Working memory · Focus'),
    recall:COPY('记忆辨别 · 信息识别','Recognition memory'),
    logic:COPY('推理 · 检验猜想','Reasoning · Testing ideas'),
    story:COPY('想象力 · 感官表达','Imagination · Description')
  },
  games: [
    { id:'cards', n:'01', group:'thinking', accent:'mint', title:COPY('规则切换','Rule Switch'),
      desc:COPY('从出牌反馈里发现隐藏规则。小心，规则会在你没留意时改变。','Learn a hidden rule from feedback. Then notice when it changes.'),
      benefit:COPY('有助于锻炼认知灵活性和逻辑推理能力。遇到新情况时，能更快察觉旧办法失效，想到别的解法。','Build mental flexibility and reasoning. Notice when a familiar approach stops working and consider another explanation.'),
      science:COPY('玩法借鉴威斯康星卡片分类测验（WCST）。心理学家用它观察人们如何从对错中摸清规则，又如何在规则变化后调整判断。','Inspired by the Wisconsin Card Sorting Test (WCST), which explores how people learn from feedback and adapt to changing rules.'), practice:[5,10] },
    { id:'schulte', n:'02', group:'focus', accent:'gold', title:COPY('舒尔特表','Schulte Table'),
      desc:COPY('在打乱的方格里，你能多快找到下一个目标？','How quickly can you find each target in a grid?'),
      benefit:COPY('有助于锻炼专注力和视觉搜索速度，让你在密密麻麻的信息里更快找到目标，也更少漏看。','Practice sustained attention and visual search speed to spot what you need in a busy display and miss fewer details.'),
      science:COPY('经典舒尔特表把 1 到 25 打乱，放进 5×5 的方格。按顺序找数，考验你能否持续集中注意力。换成红黑交替，还要在两组目标之间切换注意力。','The classic Schulte table scatters 1 to 25 on a 5×5 grid. Finding them in order calls for sustained attention. Alternating red and black adds practice shifting attention between two sets.'), practice:[2,5] },
    { id:'stroop', n:'03', group:'focus', accent:'coral', title:COPY('斯特鲁普效应','Stroop Effect'),
      desc:COPY('字义和字的颜色打架时，你能选对吗？','Can you pick the right answer when the word and its ink disagree?'),
      benefit:COPY('有助于提升选择性注意力和抗干扰能力。两条信息互相冲突时，练习压住第一反应，把注意力放在真正重要的那一条上。','Train selective attention and impulse control. When two cues conflict, resist your first impulse and focus on the one that matters.'),
      science:COPY('这就是斯特鲁普效应。读字太熟练，字义反而会干扰我们辨认它的颜色。','The Stroop effect shows how automatic reading can get in the way of naming the ink color.'), practice:[2,4] },
    { id:'nback', n:'04', group:'memory', accent:'blue', title:COPY('双重 N-Back','Dual N-Back'),
      desc:COPY('同时追踪方块的位置和字母的声音。','Track the position of a square and the sound of a letter.'),
      benefit:COPY('有助于锻炼工作记忆和注意力分配。工作记忆让你能在心里短暂记住几条信息，同时用它们做判断。','Train working memory and divided attention. Working memory lets you hold a few details in mind while you use them to make decisions.'),
      science:COPY('比如心算找零时，要记住刚算出的总价，接着拿它做减法。视听一起练时，还要兼顾眼睛和耳朵收到的信息。','When calculating change, you keep the total in mind while subtracting it. Dual practice adds the challenge of tracking sights and sounds together.'), practice:[3,6] },
    { id:'recall', n:'05', group:'memory', accent:'violet', title:COPY('错误记忆','False Memory'),
      desc:COPY('先读一组词，然后检查哪些词真的见过。','Study a list, then decide which words actually appeared.'),
      benefit:COPY('有助于锻炼记忆辨别能力，减少把熟悉感当成真实记忆的情况。回想一次谈话时，试着分清对方的原话和自己补上的意思。','Practice recognizing what you actually remember and spotting misleading familiarity. Can you separate the words someone said from what you inferred?'),
      science:COPY('玩法借鉴 DRM 错误记忆实验。一连串相关的词，可能让人确信自己见过一个从没出现的词。','Based on the DRM false-memory task, where related words can make an unseen word seem familiar.'), practice:[2,5] },
    { id:'logic', n:'06', group:'thinking', accent:'gold', title:COPY('猜数字规律','Guess the Rule'),
      desc:COPY('我说 2、4、6 符合规则。你会拿哪三个数来问我？','2, 4, 6 fits my rule. Which three numbers will you try?'),
      benefit:COPY('有助于锻炼归纳推理和批判性思维。想到一种解释后，还能主动寻找反例，判断自己的想法是否站得住。','Build inductive reasoning and critical thinking. Look for counterexamples that might change your mind about a plausible idea.'),
      science:COPY('玩法借鉴沃森的 2–4–6 实验。人们往往喜欢寻找支持自己的证据，容易漏掉能推翻猜想的线索。','Inspired by Wason’s 2–4–6 task, which explores our tendency to look for confirming evidence.'), practice:[3,6] },
    { id:'story', n:'07', group:'thinking', accent:'coral', title:COPY('五感故事','Five-Sense Story'),
      desc:COPY('抽几个名词，用五感把它们串成故事。','Draw a few nouns and weave them into a sensory story.'),
      benefit:COPY('有助于拓展联想力，提升感官观察和文字表达能力。把相隔很远的事物联系起来，再把脑海里的画面写得让人身临其境。','Develop imagination, sensory awareness and descriptive writing by connecting distant ideas and making a scene feel real.'),
      science:COPY('抽到「风铃、玻璃瓶、橘子」。风铃叮当一响，外婆推门进来，怀里抱着个玻璃瓶。隔着冰凉的瓶壁，我看见一瓣瓣金黄的橘子。盖子一开，清香扑鼻。我偷吃了一瓣，酸得眯起了眼。','You drew “wind chime,” “glass bottle” and “orange.” The wind chime tinkled as Grandma came in carrying a wide-mouthed glass bottle. I pressed my fingers to the cold glass. Golden orange slices floated inside. When she opened the lid, the sweet smell filled the room. I stole a slice. It was so sour my eyes squeezed shut.'), practice:[3,10] }
  ],
  suits: ['♥','♠','♦','♣'],
  ranks: ['A','2','3','4','5','6','7','8','9','10','J','Q','K'],
  rules: [
    [COPY('红左黑右','Red left, black right'), c => c.suit % 2 === 0],
    [COPY('奇左偶右','Odd left, even right'), c => c.rank % 2 === 1],
    [COPY('小左大右','Low left, high right'), c => c.rank <= 6],
    [COPY('黑左红右','Black left, red right'), c => c.suit % 2 === 1],
    [COPY('偶左奇右','Even left, odd right'), c => c.rank % 2 === 0],
    [COPY('大左小右','High left, low right'), c => c.rank >= 7],
    [COPY('花牌放左','Face cards left'), c => c.rank >= 11],
    [COPY('红奇或黑偶放左','Red odd or black even left'), c => (c.suit % 2 === 0) === (c.rank % 2 === 1)]
  ],
  colors: [
    {name:COPY('红','Red'), hex:'#ff8889'}, {name:COPY('绿','Green'), hex:'#75deb6'},
    {name:COPY('蓝','Blue'), hex:'#82b9ff'}, {name:COPY('黄','Yellow'), hex:'#f8cd7d'}
  ],
  lexicons: [
    { words:[COPY('枕头','pillow'),COPY('床','bed'),COPY('毛毯','blanket'),COPY('做梦','dream'),COPY('小憩','nap'),COPY('困倦','drowsy'),COPY('夜晚','night'),COPY('打鼾','snore'),COPY('醒来','wake'),COPY('打哈欠','yawn'),COPY('休息','rest'),COPY('打盹','doze')],
      lure:COPY('睡觉','sleep'), foils:[COPY('窗户','window'),COPY('海滩','beach'),COPY('陶罐','jar'),COPY('吉他','guitar')] },
    { words:[COPY('糖果','candy'),COPY('酸','sour'),COPY('糖霜','icing'),COPY('蛋糕','cake'),COPY('蜂蜜','honey'),COPY('巧克力','chocolate'),COPY('糖浆','syrup'),COPY('葡萄糖','glucose'),COPY('甜味剂','sweetener'),COPY('蜜饯','preserves'),COPY('甜点','dessert'),COPY('饼干','cookie')],
      lure:COPY('甜','sweet'), foils:[COPY('瀑布','waterfall'),COPY('皮带','belt'),COPY('盒子','box'),COPY('纸巾','tissue')] },
    { words:[COPY('桌子','table'),COPY('坐下','sit'),COPY('腿','leg'),COPY('座位','seat'),COPY('沙发','sofa'),COPY('书桌','desk'),COPY('靠背','backrest'),COPY('木头','wood'),COPY('凳子','stool'),COPY('扶手','armrest'),COPY('长凳','bench'),COPY('家具','furniture')],
      lure:COPY('椅子','chair'), foils:[COPY('歌曲','song'),COPY('鲸鱼','whale'),COPY('手套','gloves'),COPY('公园','park')] },
    { words:[COPY('学生','student'),COPY('老师','teacher'),COPY('教室','classroom'),COPY('黑板','blackboard'),COPY('课本','textbook'),COPY('铅笔','pencil'),COPY('考试','exam'),COPY('作业','homework'),COPY('课程','course'),COPY('书包','schoolbag'),COPY('学习','study'),COPY('粉笔','chalk')],
      lure:COPY('学校','school'), foils:[COPY('月亮','moon'),COPY('足球','football'),COPY('面包','bread'),COPY('自行车','bicycle')] },
    { words:[COPY('勺子','spoon'),COPY('锅','pot'),COPY('盘子','plate'),COPY('刀','knife'),COPY('叉','fork'),COPY('烤箱','oven'),COPY('冰箱','refrigerator'),COPY('食谱','recipe'),COPY('洗碗','wash dishes'),COPY('厨师','chef'),COPY('餐桌','dining table'),COPY('杯子','cup')],
      lure:COPY('厨房','kitchen'), foils:[COPY('沙丘','dune'),COPY('汽车','car'),COPY('花园','garden'),COPY('小说','novel')] },
    { words:[COPY('行李箱','suitcase'),COPY('护照','passport'),COPY('机票','plane ticket'),COPY('酒店','hotel'),COPY('地图','map'),COPY('车站','station'),COPY('行李','luggage'),COPY('出租车','taxi'),COPY('旅程','journey'),COPY('景点','attraction'),COPY('路线','route'),COPY('出发','depart')],
      lure:COPY('旅行','travel'), foils:[COPY('计算机','computer'),COPY('袜子','socks'),COPY('镜子','mirror'),COPY('橘子','orange')] },
    { words:[COPY('琴键','keys'),COPY('旋律','melody'),COPY('音符','note'),COPY('节拍','beat'),COPY('演奏','perform'),COPY('乐谱','sheet music'),COPY('指挥','conductor'),COPY('合唱','choir'),COPY('和弦','chord'),COPY('节奏','rhythm'),COPY('舞台','stage'),COPY('乐队','band')],
      lure:COPY('音乐','music'), foils:[COPY('水壶','kettle'),COPY('城墙','rampart'),COPY('松鼠','squirrel'),COPY('丝巾','scarf')] },
    { words:[COPY('树木','trees'),COPY('枝条','branch'),COPY('苔藓','moss'),COPY('松果','pinecone'),COPY('灌木','shrub'),COPY('树叶','leaves'),COPY('树荫','shade'),COPY('树干','trunk'),COPY('鸟巢','nest'),COPY('蘑菇','mushroom'),COPY('野鹿','deer'),COPY('野营','camping')],
      lure:COPY('森林','forest'), foils:[COPY('电梯','elevator'),COPY('玻璃','glass'),COPY('领带','tie'),COPY('字典','dictionary')] }
  ],
  puzzles: [
    { example:[2,4,6], already:'2,4,6', id:'increasing', candidates:['consecutive','increasing','steps'], ok:(a,b,c)=>a<b&&b<c, name:COPY('三个数严格递增','Three numbers in strictly increasing order'),
      options:[COPY('从偶数开始，每次加 2','Start even, then add two each time'),COPY('三个数严格递增','Three numbers in strictly increasing order'),COPY('相邻两数的差相同','The same step between each pair')], answer:1, counter:[1,2,9] },
    { example:[2,4,6], already:'2,4,6', id:'sum', candidates:['sum','increasing','steps'], ok:(a,b,c)=>a+b===c, name:COPY('前两个数相加等于第三个数','The first two numbers add up to the third'),
      options:[COPY('前两个数相加等于第三个数','The first two numbers add up to the third'),COPY('三个数严格递增','Three numbers in strictly increasing order'),COPY('相邻两数的差相同','The same step between each pair')], answer:0, counter:[2,3,5] },
    { example:[2,4,6], already:'2,4,6', id:'even', candidates:['increasing','sum','even'], ok:(a,b,c)=>[a,b,c].every(n=>n%2===0), name:COPY('三个数都是偶数','All three numbers are even'),
      options:[COPY('三个数严格递增','Three numbers in strictly increasing order'),COPY('前两个数相加等于第三个数','The first two numbers add up to the third'),COPY('三个数都是偶数','All three numbers are even')], answer:2, counter:[8,2,4] },
    { example:[2,4,6], already:'2,4,6', id:'steps', candidates:['increasing','sum','steps'], ok:(a,b,c)=>b-a===c-b, name:COPY('相邻两数的差相同','The same step between each pair'),
      options:[COPY('三个数严格递增','Three numbers in strictly increasing order'),COPY('前两个数相加等于第三个数','The first two numbers add up to the third'),COPY('相邻两数的差相同','The same step between each pair')], answer:2, counter:[1,4,7] },
    { example:[2,4,6], already:'2,4,6', id:'even-increasing', candidates:['increasing','even','even-increasing'], ok:(a,b,c)=>a<b&&b<c&&[a,b,c].every(n=>n%2===0), name:COPY('三个数都是偶数且严格递增','All even and strictly increasing'),
      options:[COPY('三个数严格递增','Three numbers in strictly increasing order'),COPY('三个数都是偶数','All three numbers are even'),COPY('三个数都是偶数且严格递增','All even and strictly increasing')], answer:2, counter:[2,6,10] }
  ],
  objects:storyCatalog,
  senses:[COPY('视觉','Sight'),COPY('听觉','Sound'),COPY('嗅觉','Smell'),COPY('触觉','Touch'),COPY('味觉','Taste')]
};
