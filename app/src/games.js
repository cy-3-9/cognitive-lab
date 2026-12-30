'use strict';

const shuffled = (items) => {
  const list = [...items];
  for(let i=list.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1)); [list[i],list[j]]=[list[j],list[i]];}
  return list;
};
const mean = (values) => values.length ? values.reduce((a,b)=>a+b,0)/values.length : null;
const round = (n, digits=0) => Number(n.toFixed(digits));
const random = (items) => items[Math.floor(Math.random()*items.length)];
const pct = (a,b) => b ? Math.round(a/b*100) : 0;
const fsec = (ms) => (ms/1000).toFixed(1)+' s';
const field = (label, control) => '<label class="field"><span>'+ label +'</span>'+control+'</label>';
const chip = (s) => '<span class="chip">'+s+'</span>';
const number = (value, label) => '<div class="number"><small>'+label+'</small><strong>'+value+'</strong></div>';
const numbers = (...items) => '<div class="numbers">'+items.map(([v,l])=>number(v,l)).join('')+'</div>';
const btn = (s, action, type='quiet', attrs='') => '<button type="button" class="button '+type+'" data-do="'+action+'" '+attrs+'>'+s+'</button>';
const select = (id, values) => '<select id="'+id+'">'+values.map(([v,l])=>'<option value="'+v+'">'+l+'</option>').join('')+'</select>';
const deck = Array.from({length:52},(_,i)=>({suit:Math.floor(i/13),rank:i%13+1}));
function cardFace(c){
  const r=LAB_DATA.ranks[c.rank-1], symbol=LAB_DATA.suits[c.suit], sl=[['红桃','hearts'],['黑桃','spades'],['方块','diamonds'],['梅花','clubs']][c.suit];
  return '<div class="playing-card '+(c.suit%2===0?'red':'black')+'" role="img" aria-label="'+tr(r+' '+sl[0],r+' of '+sl[1])+'"><b>'+r+'<span>'+symbol+'</span></b><i aria-hidden="true">'+symbol+'</i><b>'+r+'<span>'+symbol+'</span></b></div>';
}
const storyLevel=level=>[tr('初级','Easy'),tr('中级','Medium'),tr('高级','Hard')][level];
const storyMode=x=>'story-'+x.prompts.length+(x.level?'-'+x.level:'');
function storyWords(rng,level,count,previous=[]){
  const sets=[
    ['daily'],
    ['past','modern','daily'],
    ['fantasy','abstract','daily','past','modern']
  ][level];
  const choices=sets.map(name=>Random.shuffle(rng,storyPools[name].map(pair=>LAB_DATA.objects.indexOf(pair)).filter(i=>!previous.includes(i))));
  return Random.shuffle(rng,Array.from({length:count},(_,i)=>choices[i%choices.length].pop()));
}
const GAME = {
  shortCards(ctx,previous){
    ctx.exit=()=>navigate('cards',true,{short:{level:levels.indexOf(setting),noise}});
    const rng=ctx.rng;
    const rules=LAB_DATA.rules;
    const levels=[
      {id:'guided', title:tr('带练','Guided'), length:16, pool:[0,1], segment:8},
      {id:'classic', title:tr('经典','Classic'), length:24, pool:[0,1,2], segment:8},
      {id:'expert', title:tr('挑战','Challenge'), length:36, pool:[0,1,2,3,4,5,6,7], segment:9}
    ];
    let setting=levels[0], noise=false, index=0, rows=[], route=[], cards=[], pending=false, nextTime=0, feedback='', guessed=null, lastGuess=null, startTime=0;
    const setup=()=>ctx.show('<div class="setup">'+field(tr('难度','Difficulty'),select('card-level',levels.map((l,i)=>[i,l.title+' · '+l.length+' '+tr('张','cards')])) )+
      '<label class="checkbox"><input id="card-noise" type="checkbox"> '+tr('干扰反馈（约 10%，仅挑战生效）','Noisy feedback (about 10%, Challenge only)')+'</label></div>',{
      title:tr('把牌放在左边还是右边？','Does the card go left or right?'),
      info:tr('根据对错反馈判断规则。每隔几张牌，规则会悄悄改变。','Use the feedback to infer the rule. Every few cards, the rule changes without warning.'),
      action:tr('开始实验','Start experiment'), start(){
        setting=levels[Number(ctx.el.querySelector('#card-level').value)];
        noise=setting.id==='expert'&&ctx.el.querySelector('#card-noise').checked;
        route=Random.shuffle(rng,setting.pool).slice(0,setting.length/setting.segment);
        cards=route.flatMap((r,i)=>{
          const alternatives=i===0?setting.pool.filter(x=>x!==r):[route[i-1]];
          const d=Random.shuffle(rng,deck);
          const diagnostic=d.filter(c=>alternatives.some(a=>rules[a][1](c)!==rules[r][1](c)));
          return [...diagnostic.slice(0,2),...d.filter(c=>!diagnostic.slice(0,2).includes(c)).slice(0,setting.segment-2)];
        });
        if(setting.id==='guided')tutorial();
        else {startTime=performance.now();render(true);}
      }});
    function tutorial(){
      ctx.stage('<h2>'+tr('哪张牌能区分两条规则？','Which card separates the two rules?')+'</h2>'+
        '<p>'+tr('红牌放左、黑牌放右。另一种可能是奇数放左、偶数放右。选一张让它们给出不同答案的牌。','Red goes left and black goes right. Or odd goes left and even goes right. Pick a card that gives different answers.')+'</p>'+
        '<div class="training">'+[{rank:3,suit:0},{rank:3,suit:1},{rank:8,suit:3}].map((c,i)=>btn(cardFace(c),'pick'+i,'sample-card')).join('')+'</div>'+
        '<div id="explain" role="status" class="mini-note">'+tr('点一张牌试试。这一步不计分。','Tap a card to try. This step is unscored.')+'</div>'+
        btn(tr('开始出牌','Start sorting'),'deal','primary'));
      const hints=[
        tr('红桃 3 是红色，也是奇数。两条规则都让你放左，再试试黑桃 3。','The red 3 is odd. Both rules say left. Try the black 3.'),
        tr('选对了！黑桃 3 按颜色放右，按奇偶放左。只用这张牌，就能区分两条规则。','Exactly! The black 3 goes right by color but left by parity. One card can distinguish the rules.'),
        tr('梅花 8 是黑色，也是偶数。两条规则都让你放右，再试试黑桃 3。','The black 8 is even. Both rules say right. Try the black 3.')
      ];
      const hint=j=>{ctx.el.querySelector('#explain').textContent=hints[j];};
      ctx.bind({pick0:()=>hint(0),pick1:()=>hint(1),pick2:()=>hint(2),deal(){startTime=performance.now();render(true);}});
    }
    function render(focus=false){
      const c=cards[index], showHint=setting.id==='guided';
      ctx.stage('<div class="stimulus-line">'+chip(tr('出牌','Card')+' '+(index+1)+' / '+cards.length)+chip(setting.title)+(noise?chip(tr('含干扰','Noisy')):'')+'</div>'+
        '<div class="card-play">'+cardFace(c)+'</div><div class="turn-feedback" role="status">'+feedback+'</div>'+
        '<div class="choice-row">'+btn('← '+tr('放左','Left'),'left','quiet',pending?'disabled':'')+btn(tr('放右','Right')+' →','right','quiet',pending?'disabled':'')+'</div>'+
        (showHint?'<div class="mini-note">'+tr('候选规则：红左黑右，或奇左偶右。黑色奇数牌能帮你区分它们。','Candidate rules: red left or odd left. A black odd card helps distinguish them.')+'</div>':'')+
        '<div class="guess"><label for="rule-guess">'+tr('我的猜测（可选）','My guess (optional)')+'</label>'+select('rule-guess',[['',tr('尚未确定','Undecided')],...setting.pool.map(r=>[r,t(rules[r][0])])])+'</div>');
      const sel=ctx.el.querySelector('#rule-guess');sel.value=guessed==null?'':guessed;
      sel.onchange=()=>{guessed=sel.value===''?null:Number(sel.value);};
      ctx.bind({left:()=>answer(true),right:()=>answer(false)},e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){answer(e.key==='ArrowLeft');return true;}});
      if(focus){nextTime=performance.now();ctx.focus();}
    }
    function answer(left){
      if(pending)return;
      pending=true;
      const c=cards[index], seg=Math.floor(index/setting.segment), actual=route[seg], expected=rules[actual][1](c), correct=left===expected;
      const flipped=noise&&Random.next(rng)<.1;
      const differs=seg>0&&rules[route[seg-1]][1](c)!==expected;
      rows.push({correct,differs,guess:guessed,actual,changed:guessed!==lastGuess,rt:performance.now()-nextTime,c,left,flipped});
      lastGuess=guessed;
      const seen=correct!==flipped;
      feedback='<span class="'+(seen?'good':'wrong')+'">'+(seen?'✓ '+tr('符合规则','Fits the rule'):'× '+tr('不符合规则','Does not fit'))+'</span>';
      render();
      ctx.later(()=>{
        index++;pending=false;feedback='';
        if(index===cards.length)finish();else render(true);
      },440);
    }
    function finish(){
      const rate=pct(rows.filter(r=>r.correct).length,rows.length);
      const changeRows=rows.filter(r=>r.differs), former=changeRows.filter(r=>!r.correct).length;
      const guessRows=rows.filter(r=>r.changed&&r.guess!=null);
      const recap=route.map((r,i)=>{
        const block=rows.slice(i*setting.segment,(i+1)*setting.segment);
        return '<li><b>'+tr('第','Cards ') +(i*setting.segment+1)+'–'+((i+1)*setting.segment)+tr(' 张','')+' · '+t(rules[r][0])+'</b><span>'+block.filter(x=>x.correct).length+' / '+block.length+'</span></li>';
      }).join('');
      const example=changeRows.find(r=>!r.correct)||changeRows[0];
      ctx.finish({mode:setting.id+(noise?'-noise':''), value:rate, display:rate+'%', duration:performance.now()-startTime, extra:{former,diagnostic:changeRows.length,guesses:guessRows.length,rows,route:route.slice()}},
        numbers([rate+'%',tr('分类正确率','Sorting accuracy')],[route.length-1,tr('规则切换次数','Rule changes')],[former+' / '+changeRows.length,tr('新旧规则冲突时选了旧规则','Old-rule answers on conflicting cards')])+
        '<ul class="result-list">'+recap+'</ul>'+
        (example?'<p>'+tr('第 ','Card #')+(rows.indexOf(example)+1)+tr(' 张 ',' ')+LAB_DATA.suits[example.c.suit]+LAB_DATA.ranks[example.c.rank-1]+tr('，你选了',' — you chose ')+(example.left?tr('左','left'):tr('右','right'))+tr('。新规则要求放',' and the new rule points ')+(rules[example.actual][1](example.c)?tr('左','left'):tr('右','right'))+tr('，旧规则给出相反答案。',' while the old rule points the other way.')+'</p>':'')+
        '<details><summary>'+tr('逐张回看','Review each card')+'</summary>'+cardLog(rows)+'</details>'+
        (noise?'<p>'+tr('本局干扰反馈 ','Feedback reversals: ')+rows.filter(r=>r.flipped).length+'</p>':''));
    }
    setup();
    const noiseBox=ctx.el.querySelector('#card-noise');
    ctx.el.querySelector('#card-level').value=previous?.level??0;
    noiseBox.checked=!!previous?.noise;
    noiseBox.disabled=previous?.level!==2;
    const back=ctx.el.closest('main').querySelector('.back');
    back.dataset.page='cards';back.innerHTML=icon('back')+tr('返回规则切换','Back to Rule Switch');
    ctx.el.querySelector('#card-level').onchange=e=>{noiseBox.disabled=e.target.value!=='2';};
  },
  recall(ctx){
    const rng=ctx.rng;
    const history=records.filter(r=>r.id==='recall').map(r=>r.extra?.packIds||[recallPack(r.extra)]);
    const excluded=history[0]||[],lists=LAB_DATA.lexicons;
    let start,i=0,shown=[],pool=[],packIds,lureWords=[],repeat;
    const sizeKey='lab-recall-count',last=loadLocal(sizeKey);
    ctx.show('<div class="setup">'+field(tr('词表长度','Study list'),select('recall-count',[6,12,24,48].map(n=>[n,n+tr(' 个词',' words')])))+'<small id="study-duration"></small></div>',{
      title:tr('哪些词真的出现过？','Which words did you see?'),
      info:tr('每个词停留 1.4 秒。看完后，只选刚才见过的词。','Each word appears for 1.4 seconds. Then select only the words you saw.'),
      action:tr('开始记忆','Start studying'),start(){
        const n=+$('recall-count').value;saveLocal(sizeKey,n);
        packIds=Random.shuffle(rng,lists.map((_,j)=>j).filter(j=>!excluded.includes(j))).slice(0,Math.ceil(n/12));
        repeat=packIds.some(j=>history.some(ids=>ids.includes(j)));
        for(const j of packIds){
          const pack=lists[j],block=Random.shuffle(rng,pack.words).slice(0,n);
          shown.push(...block);
          lureWords.push(t(pack.lure));
          pool.push(...Random.shuffle(rng,block).slice(0,n===6?3:7),pack.lure,...Random.shuffle(rng,pack.foils).slice(0,n===6?2:4));
        }
        ctx.stage('<div class="recall-live"><div class="study-view"><div class="flash" role="status"></div></div></div>');
        const bar=ctx.el.querySelector('.round-nav');
        bar.insertAdjacentHTML('beforeend','<div class="study-meter"><span></span><progress max="'+n+'" value="0"></progress></div>'+
          '<div class="recall-menu">'+btn(tr('菜单','Menu'),'menu','quiet','aria-expanded="false" aria-controls="study-links"')+
          '<div id="study-links" hidden>'+link('home',tr('实验大厅','Explore'))+link('history',tr('我的档案','My archive'))+link('about',tr('关于','About'))+'</div></div>');
        const menu=bar.querySelector('.recall-menu'),toggle=menu.querySelector('button'),links=$('study-links');
        function expand(open){links.hidden=!open;toggle.setAttribute('aria-expanded',String(open));}
        let hovering=false;
        menu.onpointerenter=e=>{if(e.pointerType==='mouse'&&links.hidden){hovering=true;expand(true);}};
        menu.onpointerleave=()=>{if(hovering&&!links.contains(document.activeElement)){hovering=false;expand(false);}};
        toggle.onclick=()=>{expand(hovering||links.hidden);hovering=false;};
        menu.onfocusout=e=>{if(!menu.contains(e.relatedTarget)){hovering=false;expand(false);}};
        menu.onkeydown=e=>{if(e.key==='Escape'){hovering=false;expand(false);toggle.focus();}};
        ctx.el.onclick=e=>{if(!menu.contains(e.target)){hovering=false;expand(false);}};
        ctx.cleanup(()=>{ctx.el.onclick=null;});
        window.scrollTo(0,0);ctx.focus();ready(3);
      }});
    const picker=$('recall-count');
    picker.value=[6,12,24,48].includes(last)?last:6;
    picker.onchange=()=>{
      const seconds=Math.round(+picker.value*1.4);
      $('study-duration').textContent=tr('播放约 '+seconds+' 秒，不含答题时间','About '+seconds+' s of study, plus answers');
    };
    picker.onchange();
    function ready(n){
      if(!n){start=ctx.now();flash();return;}
      ctx.el.querySelector('.study-meter span').textContent=tr('准备记词','Get ready');
      ctx.el.querySelector('.flash').textContent=n;
      ctx.later(()=>ready(n-1),1000);
    }
    function flash(){
      if(i===shown.length)return test();
      ctx.el.querySelector('.flash').textContent=t(shown[i++]);
      ctx.el.querySelector('.study-meter span').textContent=i+' / '+shown.length;
      ctx.el.querySelector('progress').value=i;
      ctx.later(flash,1400);
    }
    function test(){
      const list=Random.shuffle(rng,pool),old=list.filter(w=>shown.includes(w)).length,fresh=list.length-old;
      ctx.el.querySelector('.study-meter').textContent=tr('选出刚才见过的词','Select the words you saw');
      ctx.el.querySelector('.recall-live').innerHTML='<div class="words count-'+list.length+'">'+list.map((w,j)=>btn(t(w),'w'+j,'quiet','aria-pressed="false"')).join('')+'</div><div class="study-submit"><small id="selection-count"></small>'+btn(tr('确认选择','Confirm'),'done','primary')+'</div>';
      const seen=new Set();
      const update=()=>{$('selection-count').textContent=tr('共 '+list.length+' 个词 · 已选 '+seen.size,list.length+' words · '+seen.size+' selected');};update();
      ctx.el.querySelectorAll('[aria-pressed]').forEach((b,j)=>b.onclick=()=>{
        if(seen.has(list[j]))seen.delete(list[j]);else seen.add(list[j]);b.setAttribute('aria-pressed',String(seen.has(list[j])));update();
      });
      ctx.bind({done(){
        if(!seen.size&&!ctx.confirmPaused(tr('你还没选任何词。要直接提交吗？','No words selected. Submit without choosing any?')))return;
        const hits=[...seen].filter(w=>shown.includes(w)).length;
        const wrong=seen.size-hits,rate=pct(hits+fresh-wrong,list.length);
        const extra={format:2,hits,wrong,lureWords,packIds,repeat,excluded,
          study:shown.map(t),test:list.map(t),selected:list.filter(w=>seen.has(w)).map(t)};
        ctx.finish({mode:lang+'-'+shown.length,value:rate,display:rate+'%',duration:ctx.now()-start,extra},
          numbers([hits+' / '+old,tr('认出 / 受测旧词','Found / old words tested')],[wrong+' / '+fresh,tr('误认的新词','False alarms')],[rate+'%',tr('全部判断正确率','Overall accuracy')])+recallSummary(extra));
      }});
    }
  },
  logic(ctx){
    const rng=ctx.rng;
    const puzzle=Random.pick(rng,LAB_DATA.puzzles),tests=[];
    let start;
    ctx.show('<div class="mini-note">'+tr('比如，2、4、6 既是从小到大，也满足 2 + 4 = 6。试试 1、2、9，它从小到大，可是 1 + 2 不等于 9。看系统怎么答，就有了线索。','2, 4, 6 is in order and 2 + 4 = 6. Try 1, 2, 9. It is in order but 1 + 2 is not 9. See what happens.')+'</div>',{
      title:tr('猜数字规律','Guess the rule'),
      info:tr('我藏了一条规则，2、4、6 能通过。换三个数试一试，再猜我用的是哪条规则。','I picked a rule. The trio 2, 4, 6 passes. Test other trios and guess my rule.'),
      action:tr('开始猜','Play'),start(){start=performance.now();draw();}});
    function draw(){
      const remaining=logicCandidates(puzzle,tests),sample=distinguish(remaining);
      const hint=!tests.length?tr('点一组数，或自己填三个整数。可以试很多次。','Tap a trio or enter three integers. Try as often as you like.'):
        remaining.length>1?tr('还有 '+remaining.length+' 种可能，再试一组？',remaining.length+' rules still work. Try another trio?'):
        tr('线索够了，看看哪条规则符合全部结果。','You have enough clues. Which rule fits every result?');
      const examples=[[1,2,9],[8,6,4],[4,6,8]];
      if(sample&&!examples.some(x=>String(x)===String(sample)))examples.unshift(sample);
      const unused=examples.filter(ns=>!tests.some(t=>String(t.ns)===String(ns))).slice(0,3);
      ctx.stage('<h2>'+tr('已知 2、4、6 符合规则','2, 4, 6 fits the rule')+'</h2><p id="logic-hint">'+hint+'</p>'+
        '<div class="samples">'+unused.map((ns,j)=>btn(ns.join(' · '),'try-'+j)).join('')+'</div>'+
        '<form id="probe"><div class="digits">'+[1,2,3].map(n=>'<input type="number" aria-label="'+tr('数字','Number')+n+'" step="1" min="-9999" max="9999" placeholder="?" required>').join('')+'</div><button class="button primary">'+tr('检验这组数','Test trio')+'</button></form><div id="warning" role="status"></div>'+
        '<div class="samples" aria-live="polite">'+tests.map(x=>chip(x.ns.join(' · ')+' <b class="'+(x.valid?'good':'wrong')+'">'+(x.valid?tr('✓ 符合','✓ Fits'):tr('× 不符合','× Fails'))+'</b>')).join('')+'</div>'+
        '<h3>'+tr('你猜是哪条？','What is my rule?')+'</h3><small>'+tr('选一条就揭晓答案，也可以继续试数。','Choose to reveal the answer or keep testing.')+'</small><div class="stack">'+puzzle.options.map((o,j)=>btn(t(o),'o'+j)).join('')+'</div>');
      function probe(ns){
        if([puzzle.already,...tests.map(x=>String(x.ns))].includes(String(ns))){
          $('warning').textContent=tr('这组数已经试过了。换一组，或直接点上面的示例。','Already tested. Try a new trio or tap an example.');return;
        }
        tests.push({ns,valid:puzzle.ok(...ns)});draw();
      }
      unused.forEach((ns,j)=>ctx.el.querySelector('[data-do="try-'+j+'"]').onclick=()=>probe(ns));
      const form=ctx.el.querySelector('form');
      form.onsubmit=e=>{e.preventDefault();probe(Array.from(form.querySelectorAll('input'),v=>Number(v.value)));};
      ctx.bind(Object.fromEntries(puzzle.options.map((_,j)=>['o'+j,()=>{
        const correct=j===puzzle.answer;
        const extra={tests,puzzle:puzzle.id,selected:j,correct};
        ctx.finish({mode:puzzle.id,value:correct?100:0,display:correct?'✓':'×',duration:performance.now()-start,extra},
          numbers([correct?'✓':'×',tr('最终猜测','Final guess')],[tests.length,tr('测试次数','Probes')])+logicSummary(extra));
      }])));
    }
  },
  story(ctx,previous){
    const key='lab-story-draft-v1',rng=ctx.rng;
    let draft=loadLocal(key),owned=false,start,objects,level=previous?.level??0;
    const valid=draft&&typeof draft.story==='string'&&draft.story.length<=6000&&Array.isArray(draft.objects)&&
      [1,3,5,7].includes(draft.objects.length)&&draft.objects.every(i=>Number.isInteger(i)&&LAB_DATA.objects[i])&&
      new Set(draft.objects).size===draft.objects.length;
    const resume=valid?'<div class="draft-actions">'+btn(tr('继续草稿','Resume draft'),'restore')+btn(tr('删除草稿','Delete draft'),'discard-draft','link')+'</div>':'';
    const kinds=[tr('日常物品','Everyday'),tr('古今相遇','Across eras'),tr('奇幻想象','Fantasy')];
    ctx.show(resume+'<div class="setup">'+field(tr('难度','Difficulty'),select('story-level',kinds.map((v,i)=>[i,storyLevel(i)+' · '+v])))+
      field(tr('名词数量','Number of nouns'),select('story-count',[3,5,7].map(n=>[n,n+tr(' 个词',' words')])))+'</div>',{
      title:tr('让故事有声音、有味道','Give your story sound and flavor'),
      info:tr('把抽到的名词都写进故事里。随时可以换一组，写好的文字会保留。','Weave all the nouns into one story. Redraw at any time without losing your text.'),
      action:tr('抽取名词','Draw nouns'),start(){start=performance.now();level=+$('story-level').value;objects=drawObjects(+$('story-count').value);draw();}});
    $('story-level').value=level;$('story-count').value=previous?.count??3;
    const recent=records.find(r=>r.id==='story')?.extra?.prompts||[];
    const lastWords=LAB_DATA.objects.flatMap((pair,i)=>pair.some(word=>recent.includes(word))?[i]:[]);
    function drawObjects(n){return storyWords(rng,level,n,objects||previous?.objects||lastWords);}
    if(valid)ctx.bind({
      restore(){ctx.begin();start=performance.now();owned=true;level=[0,1,2].includes(draft.level)?draft.level:0;objects=draft.objects.slice();if(objects.length===1)objects.push(...drawObjects(2));draw();},
      'discard-draft'(){
        if(!confirm(tr('删除本机的故事草稿？','Delete the local story draft?')))return;
        if(saveLocal(key,null))navigate('story');
        else alert(tr('未能删除草稿。','Unable to delete draft.'));
      }
    });
    function draw(){
      const prompts=()=>objects.map(i=>t(LAB_DATA.objects[i]));
      const tags=()=>prompts().map(chip).join('');
      const minutes=objects.length;
      let deadline=0,remaining=0;
      ctx.stage('<div class="samples" id="prompts">'+tags()+'</div>'+
        btn(tr('换一组名词','Redraw nouns'),'again','link')+
        '<div class="story-time"><output id="story-time" role="timer"></output>'+btn(tr('开始倒计时','Start timer'),'timer')+'</div>'+
        '<textarea rows="7" maxlength="6000" aria-label="'+tr('故事正文','Story text')+'" placeholder="'+tr('把它们写进你的故事里……','Imagine a scene…')+'"></textarea>'+
        '<small>'+tr('也可以用键盘自带的语音输入。','You can also dictate with your keyboard.')+'</small>'+
        '<div class="draft-actions">'+btn(tr('保存作品','Save story'),'save','primary','disabled')+btn(tr('存草稿','Save draft'),'draft')+'</div>'+
        check('story-auto',tr('本次编辑自动存草稿','Autosave this draft while editing'))+
        '<small id="save-msg" role="status"></small>');
      const area=ctx.el.querySelector('textarea'),auto=$('story-auto'),message=$('save-msg');
      const leave=()=>ctx.backToSetup({level,count:objects.length,objects});
      const saved=()=>owned&&draft.story===area.value&&JSON.stringify(objects)===JSON.stringify(draft.objects)&&JSON.stringify(loadLocal(key))===JSON.stringify(draft);
      ctx.exit=()=>{
        if(!area.value||saved())return leave();
        const wasRunning=deadline>0;
        if(wasRunning)pauseTimer();
        const dialog=document.createElement('dialog');
        dialog.setAttribute('aria-labelledby','story-exit');
        dialog.innerHTML='<h2 id="story-exit">'+tr('离开前要保存草稿吗？','Save a draft before leaving?')+'</h2><div class="exit-actions">'+
          btn(tr('继续写','Keep writing'),'stay')+btn(tr('不保存退出','Leave without saving'),'discard','quiet')+
          btn(tr('存草稿并退出','Save draft and exit'),'save-exit','primary')+'</div>';
        ctx.el.append(dialog);
        dialog.onclose=()=>{dialog.remove();if(wasRunning&&remaining&&area.isConnected)startTimer();};
        dialog.querySelector('[data-do=stay]').onclick=()=>dialog.close();
        dialog.querySelector('[data-do=discard]').onclick=leave;
        dialog.querySelector('[data-do=save-exit]').onclick=()=>{dialog.close();saveDraft();if(saved())leave();};
        dialog.showModal();
      };
      const timerButton=ctx.el.querySelector('[data-do="timer"]');
      function showTime(){
        const left=Math.max(0,Math.ceil((deadline-performance.now())/1000));
        if(deadline&&left){
          $('story-time').textContent=Math.floor(left/60)+':'+String(left%60).padStart(2,'0');
          return;
        }
        $('story-time').textContent=deadline?tr('时间到，还可以接着写。','Time’s up. Keep writing if you like.'):
          tr('建议用时 '+minutes+' 分钟','Try '+minutes+' minutes');
        timerButton.textContent=tr('开始倒计时','Start timer');deadline=remaining=0;
      }
      showTime();
      let ticking=false;
      function startTimer(){
        if(!ticking){ctx.repeat(()=>{if(deadline)showTime();},250);ticking=true;}
        deadline=performance.now()+(remaining||minutes*60000);remaining=0;
        timerButton.textContent=tr('暂停倒计时','Pause timer');showTime();
      }
      function pauseTimer(){
        showTime();if(!deadline)return;
        remaining=Math.max(1,deadline-performance.now());deadline=0;
        timerButton.textContent=tr('继续倒计时','Resume timer');
      }
      timerButton.onclick=()=>deadline?pauseTimer():startTimer();
      function saveDraft(){
        const old=loadLocal(key);
        if(old&&(!owned||JSON.stringify(old)!==JSON.stringify(draft))&&!confirm(tr('覆盖浏览器里已有的草稿？','Replace the existing draft?'))){
          auto.checked=false;return;
        }
        const data={story:area.value,objects,level};
        if(saveLocal(key,data)){
          owned=true;draft=data;ctx.el.setAttribute('data-saved','');
          message.textContent=tr('草稿已保存在此浏览器，未加入档案。','Draft saved here, outside the archive.');
        }else{
          auto.checked=false;
          message.textContent=tr('保存失败，请先复制正文。','Unable to save. Copy the text first.');
        }
      }
      function changed(){
        ctx.el.querySelector('[data-do="save"]').disabled=!area.value.trim();
        message.textContent='';
        ctx.el.toggleAttribute('data-saved',!area.value||saved());
        if(auto.checked)saveDraft();
      }
      if(owned){
        area.value=draft.story;
        changed();message.textContent=tr('已恢复草稿。','Draft restored.');
      }
      ctx.el.toggleAttribute('data-saved',!area.value||saved());
      area.oninput=changed;
      auto.onchange=()=>{if(auto.checked)saveDraft();};
      ctx.bind({again(){
        objects=drawObjects(objects.length);
        $('prompts').innerHTML=tags();changed();
      },draft:saveDraft,async save(){
        const story=area.value;if(!story.trim())return;
        const extra={format:2,story,level,prompts:prompts()};
        const result=await ctx.finish({mode:storyMode(extra),display:tr('已保存','Saved'),value:0,duration:performance.now()-start,extra},storyView(extra));
        if(!result)return;
        bindStoryCopy(ctx.el,extra);
        if(result.writable&&owned&&JSON.stringify(loadLocal(key))===JSON.stringify(draft))saveLocal(key,null);
      }});
    }
  }
};

function storyPrompt(x){
  return tr('我在做五感故事练习。请逐一指出我用了哪些指定名词，哪些没有写到，再看它们是否自然地融入故事，并举例说明哪些视觉、听觉、嗅觉、味觉或触觉细节让场景更鲜活。我想尽量写齐五感。若有遗漏，请结合故事建议在哪里补一笔最自然。请引用原句，指出一处亮点和一处值得改进的地方，给一个具体改写示例。保留我的语气。\n指定词语：','I wrote a sensory story. Note which assigned nouns appear and which are missing, then check how naturally they fit the story and which details of sight, sound, smell, taste or touch bring it to life. I aim to include all five senses. If one is missing, suggest where to add it naturally. Quote one strength and one line to improve. Suggest one specific revision in my voice.\nWords: ')+x.prompts.join(' · ')+tr('\n故事原文：\n','\nStory:\n')+x.story;
}
function storyView(x){
  return '<div class="saved-story"><div class="samples">'+x.prompts.map(w=>chip(esc(w))).join('')+'</div><blockquote>'+esc(x.story)+'</blockquote>'+
    '<div class="draft-actions">'+btn(tr('复制原文','Copy story'),'copy-story')+btn(tr('复制点评提示词和原文','Copy prompt and story'),'copy-prompt')+'</div>'+
    '<small role="status">'+tr('想听听点评？复制后粘贴到你常用的 AI。内容由你决定是否发送。','For feedback, paste into an AI of your choice. You decide what to share.')+'</small>'+
    '<details><summary>'+tr('查看点评提示词','Preview prompt')+'</summary><blockquote>'+esc(storyPrompt(x).slice(0,-x.story.length))+'</blockquote></details></div>';
}
function bindStoryCopy(root,x){
  const view=root.querySelector('.saved-story'),status=view.querySelector('[role=status]');
  async function copy(text){
    view.querySelector('textarea')?.remove();
    try{await navigator.clipboard.writeText(text);}
    catch{
      const box=document.createElement('textarea');
      box.value=text;box.readOnly=true;box.setAttribute('aria-label',tr('待复制文字','Text to copy'));view.append(box);box.select();
      let ok=false;try{ok=document.execCommand('copy');}catch{}
      if(!ok){status.textContent=tr('请长按或按 Ctrl+C 复制下方选中的文字。','Copy the selected text below.');return;}
      box.remove();
    }
    status.textContent=tr('已复制。','Copied.');
  }
  view.querySelector('[data-do=copy-story]').onclick=()=>copy(x.story);
  view.querySelector('[data-do=copy-prompt]').onclick=()=>copy(storyPrompt(x));
}
function logicCandidates(puzzle,tests){
  return puzzle.candidates.map(id=>id==='consecutive'?
    (a,b,c)=>a%2===0&&b===a+2&&c===b+2:LAB_DATA.puzzles.find(p=>p.id===id).ok)
    .filter(rule=>tests.every(test=>rule(...test.ns)===test.valid));
}
function distinguish(rules){
  return [[1,2,9],[3,2,5],[8,2,4],[1,4,7],[2,6,10],[1,2,3]].find(ns=>
    rules.some(rule=>rule(...ns))&&!rules.every(rule=>rule(...ns)));
}
function logicSummary(x){
  const puzzle=LAB_DATA.puzzles.find(p=>p.id===x.puzzle);
  if(!puzzle?.options[x.selected]||!Array.isArray(x.tests))return '';
  const remaining=logicCandidates(puzzle,x.tests).length;
  return '<p>'+tr('你的猜测','Your guess')+' · '+t(puzzle.options[x.selected])+'</p><p>'+
    tr('本局规则','Chosen rule')+' · '+t(puzzle.name)+'</p><p>'+puzzle.counter.join(' · ')+tr(' 也符合这条规则。',' also fits this rule.')+'</p>'+
    (remaining>1?'<p class="mini-note">'+tr('作答时仍有 '+remaining+' 条解释符合反馈。下次可再找一个反例。',remaining+' explanations still fit at the time of your guess. Try another counterexample next time.')+'</p>':'')+
    '<div class="samples">'+x.tests.map(test=>chip(esc(test.ns.join(' · '))+(test.valid?' ✓':' ×'))).join('')+'</div>';
}
function recallPack(x){
  if(!Array.isArray(x?.study))return -1;
  if(Number.isInteger(x.packId)&&LAB_DATA.lexicons[x.packId])return x.packId;
  return LAB_DATA.lexicons.findIndex(list=>list.words.length===x.study.length&&list.words.every(pair=>pair.some(word=>x.study.includes(word))));
}
function recallSummary(x){
  if(![x.study,x.selected,x.test].every(Array.isArray))return '';
  const list=LAB_DATA.lexicons[recallPack(x)];
  const lure=x.lureWord??list?.lure.find(word=>x.test.includes(word));
  const related=x.lureWords||(lure?[lure]:[]);
  const words=arr=>arr.length?arr.map(esc).join(' / '):tr('无','None');
  const missed=x.test.filter(w=>x.study.includes(w)&&!x.selected.includes(w));
  const wrong=x.selected.filter(w=>!x.study.includes(w));
  const tested=x.test.filter(w=>x.study.includes(w)).length;
  return '<p>'+tr('记过的 '+x.study.length+' 个词中，有 '+tested+' 个出现在选择页。旧词成绩只算这 '+tested+' 个。','Of '+x.study.length+' studied words, '+tested+' appeared in the test. Only these count toward hits.')+'</p>'+(x.repeat?'<p class="mini-note">'+tr('复练词表，熟悉程度也会影响成绩。','Repeated list. Familiarity can affect results.')+'</p>':'')+
    related.map(w=>'<p>'+tr('相关新词','Related lure')+' · '+esc(w)+' · '+(x.selected.includes(w)?tr('已误选','Selected'):tr('已跳过','Skipped'))+'</p>').join('')+
    '<p>'+tr('漏认的旧词','Missed')+' · '+words(missed)+'</p><p>'+tr('误认的新词','False alarms')+' · '+words(wrong)+'</p>'+
    section(tr('回看词表与选择','Study list and choices'),'<p>'+tr('原词表','Study list')+' · '+words(x.study)+'</p><p>'+tr('你的选择','Selected')+' · '+words(x.selected)+'</p>');
}
