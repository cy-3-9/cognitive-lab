'use strict';
const cardSlot='lab-cards-resume-v1', prefsSlot='lab-cards-options-v1', lastCardsSlot='lab-cards-last-v1';
function loadLocal(k){
  try{return JSON.parse(localStorage.getItem(k));}catch{return null;}
}
function saveLocal(k,v){
  try{if(v===null)localStorage.removeItem(k);else localStorage.setItem(k,JSON.stringify(v));return true;}catch{return false;}
}
const phaseTitles=()=>[tr('入门','Intro'),tr('标准','Standard'),tr('进阶','Advanced'),tr('大师','Master'),tr('自定义','Custom')];
const goalTitles=()=>({switch:tr('完成 5 次切换','5 rule switches'),accuracy:tr('至少 20 张且正确率 ≥ 80%','At least 20 cards and ≥ 80%'),adapt:tr('快速适应 · 连续 3 次或最近 5 次中 4 次 < 2 秒','Adapt in < 2 s · 3 in a row or 4 of 5'),free:tr('自由练习','Free practice')});
const noiseChoices=()=>[['hint',tr('方向提示 ✓? / ×?','Directional ✓? / ×?')],['neutral',tr('中性提示 ?','Neutral ?')],['none',tr('不提示','Hidden')]];
const cardKeys='1234567890qwert';
const cardText=c=>c?LAB_DATA.suits[c.suit]+LAB_DATA.ranks[c.rank-1]:'—';
const cardRate=v=>v==null?'—':round(v,1)+'%';
const msText=v=>v==null?'—':(v/1000).toFixed(2)+' s';
const check=(id,title,on=false)=>`<label class="checkbox"><input type="checkbox" id="${id}" ${on?'checked':''}>${title}</label>`;
const section=(title,body,open=false)=>`<details ${open?'open':''}><summary>${title}</summary>${body}</details>`;
function cardName(s){
  const c=s.cfg;
  return [!c.play?tr('旧版 2.1','Legacy 2.1'):playTitle(c),cardStage(c),c.phase===4&&c.step==null?c.ids.join('·'):c.wild?tr('外卡','Wild'):'',c.dynamic?tr('动态','Dynamic'):'',
    c.noise?tr('干扰','Noise')+' '+(s.mixed?tr('混合','Mixed'):noiseChoices().find(a=>a[0]===c.noiseMode)?.[1]):'',
    s.explored?tr('手选','Manual'):'',c.play!=='experiment'&&c.probe==='streak'?tr('连对验证','Streak probes'):'',s.rows.some(r=>r.verify)?tr('已验证','Probed'):'',s.assisted?tr('辅助','Assisted'):'',c.replay?tr('同种子对照','Replay'):''].filter(Boolean).join(' / ');
}
function cardMode(s){
  const c=s.cfg;
  return ['full22',c.play,c.step??'level',c.play==='experiment'?'off':c.probe,c.phase,c.ids.join(','),+c.dynamic,c.noise?s.mixed?'mixed':c.noiseMode:'clean',+s.explored,+s.assisted,+s.rows.some(r=>r.verify)].join('-')+(c.replay?'-replay':'');
}
function observed(r){
  if(r.flipped&&r.mode==='neutral')return '?';
  const ok=r.correct!==r.flipped;
  return `<b class="${ok?'good':'wrong'}">${ok?'✓':'×'}${r.flipped&&r.mode==='hint'?'?':''}</b>`;
}
const guessLabel=r=>r.text?esc(r.text):Sorting.name(r.parsed);
function cardGoal(s,a){
  const c=s.cfg;
  if(c.goal==='switch'&&s.changes.length>=5)return '✓ '+tr('目标已达成 · 累计切换 '+s.changes.length+' 次','Goal reached · '+s.changes.length+' switches');
  const status={switch:s.changes.length+' / 5',accuracy:a.total+tr(' 张',' cards')+' · '+cardRate(a.rate),adapt:a.quick+' / 3'+(a.samples>=5?' · '+a.lastFive+' / 5':''),free:''};
  return (a.met?'✓ ':'')+goalTitles()[c.goal]+' &nbsp; '+status[c.goal];
}
function phaseRules(i,wild){
  return [...Sorting.phases[i],...(wild?Sorting.ids.slice(9):[])];
}
function preset(i){
  return {phase:i,play:'practice',probe:'budget',ids:phaseRules(i,i===3),wild:i===3,dynamic:i===3,noise:false,noiseMode:'hint',goal:'switch',auto:true,hand:false,swipe:true,keys:true,haptic:true};
}

function cardStage(c){
  const lesson=Number.isInteger(c.step)?cardSteps()[c.step]:null;
  return lesson?tr('渐进 ','Step ')+(c.step+1)+' · '+lesson.title:phaseTitles()[c.phase];
}
function stepOptions(step){
  const item=cardSteps()[step],saved=loadLocal(prefsSlot)||{};
  return {...preset(0),phase:4,step,ids:item.ids,dynamic:item.dynamic,keys:saved.keys??true,hand:!!saved.hand,swipe:saved.swipe??true,haptic:saved.haptic??true};
}
const playTitle=c=>c.play==='experiment'?tr('实验','Experiment'):tr('练习','Practice');
GAME.cards=function(ctx,initial){
  const usable=cfg=>Array.isArray(cfg?.ids)&&new Set(cfg.ids).size>=2&&cfg.ids.every(id=>Sorting.ids.includes(id));
  const validSession=s=>usable(s?.cfg)&&Array.isArray(s.rows)&&Array.isArray(s.changes)&&Sorting.rules.has(s.rule)&&s.card;
  function launch(cfg,replaySeed){
    const {seed,rngState,replay,...settings}=cfg;
    saveLocal(lastCardsSlot,settings);
    const startSeed=replaySeed??ctx.rng.seed;
    train(ctx,Sorting.create({...settings,seed:startSeed,rngState:Random.hash(startSeed),replay:!!replaySeed}));
  }
  if(initial?.short)return GAME.shortCards(ctx,initial.short);
  if(validSession(initial?.session))return train(ctx,initial.session);
  if(usable(initial?.cfg))return launch(initial.cfg,initial.replaySeed);
  const stored=loadLocal(cardSlot),draft=validSession(stored)&&hasCardProgress(stored)?stored:null;
  const previous=loadLocal(lastCardsSlot);
  const saved=loadLocal(prefsSlot);
  const last={...preset(0),...saved};
  if(saved&&!saved.probe)last.probe='streak';
  const custom=Array.isArray(last.custom)?last.custom:Sorting.phases[0];
  const labels=phaseTitles();
  const levels=[tr('奇偶、红黑、大小','Odd, red, low'),tr('加入三条反向规则','Add three opposites'),tr('加入 A 或质数','Add ace or prime'),tr('全部规则与动态外卡','All + dynamic')];
  ctx.stage(`<div class="config lab-setup">
    <div class="strip setup-heading"><h1>${tr('找出牌的分类规则','Discover the sorting rule')}</h1></div>
    <p>${tr('点左或右，或按 ← → 出牌。入门时，放左的可能是奇数、红牌或小牌（A–6），其余放右。根据 ✓ 和 × 猜规则，连对几张后规则会换。','Tap a side or press ← or →. In Intro, odd, red or low (A–6) cards go left, others go right. Use ✓ and × to guess the rule. A streak can change it.')}</p>
    <div class="starter"><span><b>${tr('第一次玩？先跟着出几张牌','New here? Try a few cards')}</b><small>${tr('先看例子，再用 16 张牌试试两条规则。','See an example, then try two rules over 16 cards.')}</small></span>${btn(tr('新手带练与短局','Tutorial & short rounds')+icon('arrow',16),'short','primary')}</div>
    ${draft?`<div class="strip resume">${btn(tr('继续上次训练','Resume session'),'resume','primary')}<span>${esc(cardName(draft))} · ${Sorting.stats(draft).total} ${tr('张','cards')}</span>${btn(tr('放弃存档','Discard'),'discard','link')}</div>`:''}
    <div class="play-choice" role="group" aria-label="${tr('玩法','Format')}">
      ${btn('<b>'+tr('练习','Practice')+'</b><small>'+tr('实时统计，可选牌验证和查看答案','Live stats, probes and inspection')+'</small>','practice')}
      ${btn('<b>'+tr('实验','Experiment')+'</b><small>'+tr('自动发牌，结束后揭示切换和成绩','Auto-deal. Changes and scores revealed at the end')+'</small>','experiment')}
    </div>
    <div class="strip choose-stage"><b>${tr('点一个阶段直接开始','Pick a level to start')}</b><small>${tr('默认设置 · 无干扰','Preset · no noise')}</small></div>
    <div class="quick-phases">${levels.map((desc,i)=>btn(`<b>${i+1} · ${labels[i]} ${icon('arrow',16)}</b><small>${desc}</small>`,'quick'+i)).join('')}</div>
    ${usable(previous)?`<div class="strip repeat-last">${btn(tr('按上次设置再来','Repeat last settings'),'repeat-last','quiet')}<small>${playTitle(previous)} · ${cardStage(previous)} · ${previous.ids.length}${tr(' 条规则，新一局',' rules, new session')}</small></div>`:''}
    <div class="step-links"><button class="step-link" data-do="lessons"><span>${tr('渐进训练','Guided practice')}<small>${tr('从入门到标准，每次只加一条反向规则','Add one opposite rule at a time on the way to Standard')}</small></span>${icon('arrow',22)}</button>
    <button class="step-link" data-do="reverse"><span>${tr('第二阶段 · 逐条加练','Ease into Standard')}<small>${tr('从 4 条规则起步，逐条加入反向规则，练到 6 条','Start with four rules and add reversals up to six')}</small></span>${icon('arrow',22)}</button></div>
    <details id="configure"><summary>${tr('自定义训练与设置','Custom session & settings')}<small>${tr('选规则、目标、验证方式与干扰','Rules, goals, probes and noise')}</small></summary>
    <div class="strip select-phase">${labels.map((x,i)=>btn(i===4?tr('自己选规则','Pick rules'):x,'level'+i)).join('')}</div>
    <div id="rule-set" hidden><div class="strip">${btn(tr('全选','Select all'),'all','link')}${btn(tr('清空','Clear'),'clear','link')}</div><div class="options rules">${Sorting.ids.map(n=>check('r'+n,n+' · '+Sorting.name(n),custom.includes(n))).join('')}</div></div>
    <div class="options settings-grid">
      ${field(tr('本局目标','Goal'),select('goal',Object.entries(goalTitles())))}
      ${field(tr('验证方式','Probes'),select('probe',[['budget',tr('开局 2 次，每 5 张补 1 次','Start with 2, +1 per 5 cards')],['streak',tr('原版 · 连对 3 张解锁','Classic · 3 hits unlock')]]))}
      ${check('wild',tr('加入 6 条预设外卡','Add 6 wildcards'))}${check('dynamic',tr('动态外卡 · 12 种模板','Dynamic · 12 templates'))}
      ${check('noise',tr('约 10% 反转反馈','10% feedback reversal'))}${field(tr('干扰提示','Noise cue'),select('noiseMode',noiseChoices()))}
      ${check('auto',tr('自动发牌','Auto-deal'))}${check('hand',tr('单手操作','One-handed'))}${check('keys',tr('显示键位','Show hotkeys'))}${check('swipe',tr('横滑牌面提交','Swipe to play'))}${check('haptic',tr('出牌振动（需设备支持）','Vibrate on play if supported'))}</div>
    <div class="strip main-start">${btn(tr('按设置开始','Start with settings')+icon('arrow'),'start','primary')}${btn(tr('恢复默认','Reset settings'),'reset','link')}<span id="config-note" role="status"></span></div></details>
    ${cardGuide()}
  </div>`);
  let phase,play=last.play||'practice',practiceAuto=last.auto;
  const picked=()=>Sorting.ids.filter(n=>$('r'+n).checked);
  function options(){
    const ids=phase===4?picked():phaseRules(phase,$('wild').checked);
    return {phase,play,ids,custom:picked(),...Object.fromEntries(['keys','auto','hand','swipe','haptic','dynamic','wild','noise'].map(k=>[k,$(k).checked])),probe:$('probe').value,goal:$('goal').value,noiseMode:$('noiseMode').value};
  }
  function update(){
    const experiment=play==='experiment';
    $('probe').disabled=$('auto').disabled=experiment;
    if(experiment)$('auto').checked=true;
    else practiceAuto=$('auto').checked;
    for(const id of ['practice','experiment'])ctx.el.querySelector('[data-do="'+id+'"]').setAttribute('aria-pressed',id===play);
    const c=options(),start=ctx.el.querySelector('[data-do="start"]');
    start.disabled=c.ids.length<2;
    $('noiseMode').disabled=!c.noise;
    $('config-note').textContent=start.disabled?tr('至少选择两条规则','Choose at least 2 rules'):
      [playTitle(c),c.ids.length+tr(' 条规则',' rules'),c.dynamic?tr('动态','Dynamic'):'',c.noise?tr('干扰','Noise'):'',c.auto?tr('自动发牌','Auto-deal'):tr('手选','Manual'),goalTitles()[c.goal]].filter(Boolean).join(' · ');
    saveLocal(prefsSlot,{...c,auto:practiceAuto});
  }
  function setLevel(c){
    phase=c.phase;
    ctx.el.querySelectorAll('.select-phase button').forEach((b,i)=>b.setAttribute('aria-pressed',i===phase));
    $('rule-set').hidden=phase!==4;$('wild').disabled=phase===4;
    for(const k of ['wild','dynamic','noise','keys','hand','auto','swipe','haptic'])$(k).checked=c[k]??true;
    $('noiseMode').value=c.noiseMode;$('goal').value=c.goal;$('probe').value=c.probe;
    update();
  }
  function tick(ids){for(const n of Sorting.ids)$('r'+n).checked=ids.includes(n);update();}
  const confirmDrop=()=>confirm(tr('放弃未结束的训练？已完成的档案会保留。','Discard unfinished training? Completed records will stay.'));
  function begin(cfg){if(usable(cfg)&&(!draft||confirmDrop()))launch(cfg);}
  function lessons(index){
    const previous=records.find(r=>Number.isInteger(r.extra?.session?.cfg.step));
    cardLessons(ctx,step=>begin(stepOptions(step)),()=>GAME.cards(ctx),index??previous?.extra.session.cfg.step??0);
  }
  ctx.el.querySelector('.config').onchange=update;
  ctx.bind({
    ...Object.fromEntries(labels.map((x,i)=>['level'+i,()=>setLevel({...options(),phase:i,wild:i===3,dynamic:i===3})])),
    ...Object.fromEntries(levels.map((x,i)=>['quick'+i,()=>{
      const {hand,keys,swipe,haptic}=options();
      begin({...preset(i),play,hand,keys,swipe,haptic});
    }])),
    experiment(){play='experiment';update();},
    practice(){play='practice';$('auto').checked=practiceAuto;update();},
    lessons:()=>lessons(),reverse:()=>lessons(1),start:()=>begin(options()),'repeat-last':()=>begin(previous),resume:()=>{if(draft)train(ctx,draft);},
    discard(){if(confirmDrop()){saveLocal(cardSlot,null);navigate('cards');}},
    short(){GAME.shortCards(ctx);window.scrollTo(0,0);},
    reset(){play='practice';setLevel(preset(0));tick(Sorting.phases[0]);},
    all(){tick(Sorting.ids);},clear(){tick([]);}
  });
  setLevel(last);
  if(initial?.lessons)lessons(initial.step);
};

function hasCardProgress(s){
  return !!(s.rows.length||s.verify||s.typed||s.guess||!s.auto&&(s.manual?.suit||s.manual?.rank!==1));
}

function train(ctx,s){
  ctx.begin();
  Sorting.upgrade(s);
  function dropEmpty(){
    if(!s.rows.length&&loadLocal(cardSlot)?.uid===s.uid)saveLocal(cardSlot,null);
  }
  ctx.cleanup(()=>{if(!hasCardProgress(s))dropEmpty();});
  const c=s.cfg,experiment=c.play==='experiment';
  const back=()=>navigate('cards',true,Number.isInteger(c.step)?{lessons:true,step:c.step}:null);
  let since=performance.now(),blocked=0,paused=false,guessSince=null;
  const hot=k=>c.keys?' <kbd>'+k+'</kbd>':'';
  const guessIds=experiment?Sorting.ids:[...c.ids,...Sorting.ids.filter(n=>!c.ids.includes(n))];
  function guessMenu(){
    const opt=n=>'<option value="'+n+'">'+n+' · '+esc(Sorting.name(n))+'</option>';
    const group=(name,ids)=>ids.length?'<optgroup label="'+name+'">'+ids.map(opt).join('')+'</optgroup>':'';
    const items=experiment?Sorting.ids.map(opt).join(''):group(tr('本局固定规则','In this round'),c.ids)+
      group(tr('其他规则','Other rules'),guessIds.slice(c.ids.length));
    return '<select id="guess"><option value="">'+tr('暂不确定','Undecided')+'</option>'+items+'</select>';
  }
  const marked=n=>!experiment&&c.ids.includes(n);
  const card=()=>s.auto?s.card:s.manual;
  const save=()=>{
    const ok=saveLocal(cardSlot,s);
    if($('storage'))$('storage').textContent=ok?'':tr('续局保存失败，请检查浏览器存储空间。','Could not save this round. Check browser storage.');
    ctx.el.toggleAttribute('data-saved',ok);
  };
  const candidates=()=>experiment?tr('观察每张牌的反馈，推断该放哪边。记录猜测不影响得分，结束后可以核对。','Infer the rule from feedback. Guesses do not affect your score. Review them at the end.'):`<p>${tr('本局固定规则','Fixed rules')} · ${c.ids.map(Sorting.name).join(' / ')}${c.dynamic?tr('，另有动态外卡。',' plus dynamic rules.'):''}</p>`;
  function freeze(){
    if(!paused){s.pending=(s.pending||0)+performance.now()-since;paused=true;save();}
  }
  function thaw(){
    paused=false;since=performance.now();ctx.focus();
  }
  function dismiss(){
    if(guessSince!=null){
      s.pending+=performance.now()-guessSince;
      guessSince=null;save();
    }
    $('modal').close();
    thaw();
  }
  function openDialog(title,body,actions={},handler=null){
    freeze();
    const modal=$('modal');
    modal.innerHTML=`<div class="strip"><h2>${title}</h2>${btn(tr('返回','Back')+hot('Esc'),'close','quiet')}</div>${body}`;
    modal.oncancel=e=>{e.preventDefault();dismiss();};
    modal.querySelectorAll('[data-do]').forEach(b=>b.onclick=actions[b.dataset.do]||dismiss);
    modal.onkeydown=e=>{
      if(e.repeat)return;
      if(handler&&handler(e.key.toLowerCase()))e.preventDefault();
    };
    modal.showModal();
  }
  function changeGuess(n){
    s.guess=n?String(n):'';s.typed='';$('guess').value=s.guess;$('typed').value='';hint();save();ctx.focus();
  }
  function guesses(){
    const choose=n=>{changeGuess(n);dismiss();};
    const list=guessIds;
    openDialog(tr('我的猜测 · 计时中','My guess · clock running'),`${candidates()}<div class="options rules">${list.map(n=>btn(hot(cardKeys[n-1].toUpperCase())+Sorting.name(n),'g'+n,marked(n)?'quiet eligible':'quiet')).join('')}</div>${btn(tr('清空猜测','Clear guess'),'empty','link')}`,
      {empty:()=>choose(null),...Object.fromEntries(list.map(n=>['g'+n,()=>choose(n)]))},
      k=>{if(k==='g')dismiss();else if(k.length===1&&cardKeys.includes(k))choose(cardKeys.indexOf(k)+1);else return false;return true;});
    guessSince=performance.now();
  }
  function question(){
    if(experiment)return;
    const r=s.rows[s.rows.length-1];if(!r)return;
    s.assisted=true;r.asked=true;save();
    openDialog(tr('核对上一张','Inspect last card'),`<p>${cardText(r.card)} ${r.isLeft?'←':'→'} · ${Sorting.name(r.rule)} · ${tr('参照牌','Reference')} ${cardText(s.rows[s.rows.length-2]?.card)}</p>
      <p>${tr('当时显示','Shown')} ${observed(r)}　${tr('真实结果','Actual')} ${r.correct?'✓':'×'}　${tr('应放','Expected')} ${r.correct===r.isLeft?'←':'→'} ${r.flipped?tr('反馈已反转','Reversed'):''}</p>
      <p>${tr('只揭示上一张的规则。本局会标为辅助练习。标记仅保留在本地复盘里。','Only the previous rule is revealed. This session is marked assisted. Flags stay in your report.')}</p>
      ${btn(r.flag?tr('取消标记','Unflag'):tr('标记问题','Flag for review'),'flag')}`,
      {flag(){r.flag=!r.flag;save();dismiss();}},k=>{if(k==='q'){dismiss();return true;}});
  }
  function pause(){
    openDialog(tr('已暂停','Paused'),`${candidates()}<p>${tr('本次暂停不计入耗时。','Time is paused.')}</p>${btn(tr('继续训练','Resume'),'close','primary')} ${btn(hasCardProgress(s)?tr('保存并退出','Save and exit'):tr('退出','Exit'),'leave')}${experiment?'':cardGuide()}`,
      {leave(){save();if(ctx.el.hasAttribute('data-saved')||exitOK())back();}});
  }

  function trends(){
    const previous=records.filter(r=>r.extra?.session&&r.mode===cardMode(s)).slice(0,10).reverse();
    openDialog(tr('同条件历史趋势','History with these settings'),
      '<p>'+esc(experiment?playTitle(c)+' / '+cardStage(c):cardName(s))+'</p>'+(previous.length?cardTrends(previous):tr('暂无同条件的已完成记录。可在我的档案查看全部历史。','No completed sessions with these settings yet. View other sessions in My archive.')));
  }
  function conclude(){
    const a=Sorting.stats(s);
    if(!a.total){dropEmpty();return back();}
    openDialog(tr('结束本局','Finish round'),`<p>${experiment?
      tr('报告会揭示本局规则，实验到此结束。','The report reveals the rules and ends this experiment.'):
      tr('报告会揭示规则。之后可以续玩，同一局只记一次。','The report reveals the rules. Continuing updates the same record.')}</p><div class="exit-actions">${btn(tr('查看报告','Show results'),'confirm','primary')}
      ${btn(tr('保存并再来','Save and play again'),'finish-again')} ${btn(tr('保存并返回','Save and return'),'finish-back')}</div>`,
      {confirm:()=>finish(), 'finish-back':()=>finish('back'), 'finish-again':()=>finish('again')});
    async function finish(destination){
      if(s.verify)restoreCard();
      const entry={mode:cardMode(s),uid:s.uid,value:round(a.rate,1),display:cardRate(a.rate),duration:s.elapsed,extra:{session:s}};
      const next=Number.isInteger(c.step)?cardSteps()[c.step+1]:null;
      const choices=`<div class="strip replay">
        ${next?btn(tr('下一步 · ','Next · ')+next.title,'next-level','primary'):''}
        ${s.seed?btn(tr('同种子对照','Same-seed comparison'),'same-seed','quiet'):''}
        ${!experiment?btn(tr('继续本局 · 辅助练习','Continue · assisted'),'more'):''}</div>`;
      const result=await ctx.finish(entry,destination?'':cardReport(s)+choices,btn(tr('相同设置再来','Repeat settings'),'again-cards','primary'));
      if(!result)return;
      if(result.writable){
        if(loadLocal(cardSlot)?.uid===s.uid)saveLocal(cardSlot,null);
        if(destination==='back')return back();
        if(destination==='again')return navigate('cards',true,{cfg:{...c}});
      }
      ctx.bind({
        'again-cards':()=>navigate('cards',false,{cfg:{...c}}),
        'same-seed':()=>navigate('cards',false,{cfg:c,replaySeed:s.seed}),
        'next-level':()=>navigate('cards',false,{cfg:stepOptions(c.step+1)}),
        more(){
          const copy=typeof structuredClone==='function'?structuredClone(s):JSON.parse(JSON.stringify(s));copy.assisted=true;copy.pending=0;
          navigate('cards',false,{session:copy});
        }
      });
    }
  }
  // Keep the pending card and its active response time separate from a probe.
  function restoreCard(){
    if(s.hold){
      s.auto=s.hold.auto;s.manual=s.hold.manual;s.pending=s.hold.pending;
      delete s.hold;
    }
    s.verify=false;
  }
  function answer(left){
    const now=performance.now();
    if(paused||now<blocked)return;
    if($('quick-rank')?.getAttribute('aria-invalid')==='true'){
      $('quick-rank').focus();return;
    }
    const row=Sorting.submit(s,left,(s.pending||0)+now-since);
    if(!row)return;
    blocked=now+150;
    // Haptics must communicate exactly what the player sees, including noise.
    if(c.haptic!==false&&typeof navigator.vibrate==='function'){
      const unknown=row.flipped&&row.mode==='neutral';
      navigator.vibrate(unknown?25:row.correct!==row.flipped?10:[15,10,15]);
    }
    s.pending=0;
    if(row.verify)restoreCard();
    draw(true);since=performance.now();
  }
  function verify(){
    if(experiment||paused)return;
    if(s.verify)restoreCard();
    else{
      if(!Sorting.canProbe(s))return;
      s.hold={auto:s.auto,manual:s.manual,pending:(s.pending||0)+performance.now()-since};
      s.manual={...card()};s.auto=false;s.verify=true;s.pending=0;
    }
    draw();since=performance.now();
  }
  function toggleAuto(){
    if(experiment||s.verify)return;
    if(s.auto){s.manual={...s.card};s.explored=true;}
    s.auto=!s.auto;
    draw();
  }
  function focus(){s.focus=!s.focus;draw();}
  function keys(e){
    if(paused||e.defaultPrevented)return false;
    const k=e.key.toLowerCase();
    const fn={arrowleft:()=>answer(true),arrowright:()=>answer(false),v:verify,g:guesses,q:question,f:focus,escape:s.verify?verify:s.focus?focus:pause}[k];
    if(fn){fn();return true;}
    return false;
  }
  function hint(){
    const id=Sorting.parse(s.typed);
    const typed=!!s.typed.trim(),hint=$('guess-hint');
    $('guess').value=typed?'':s.guess;
    $('guess').options[0].textContent=typed?tr('使用下方文字','Using text below'):tr('暂不确定','Undecided');
    hint.classList.toggle('effective',typed);
    hint.textContent=typed?(id?tr('当前猜测 · ','Active guess · ')+Sorting.name(id):tr('文字仅作笔记，当前不计猜测命中','Note only · excluded from guess accuracy')):
      s.guess?tr('当前猜测 · ','Active guess · ')+Sorting.name(Number(s.guess)):
      tr('可不填，选一条或写下你的想法','Optional · select a rule or write your own');
  }
  function face(card){
    const rank=LAB_DATA.ranks[card.rank-1],suit=LAB_DATA.suits[card.suit];
    return `<div role="img" aria-label="${cardText(card)}" class="lab-card ${card.suit%2?'black':'red'}">
      <span aria-hidden="true">${suit}</span><b>${rank}</b></div>`;
  }
  function picker(){
    return `<div class="deck-picker">
      <div class="suit-keys" role="group" aria-label="${tr('花色','Suit')}">
        ${[0,2,1,3].map(i=>`<button data-suit="${i}" class="${i%2?'':'red'}" aria-pressed="${s.manual.suit===i}">${LAB_DATA.suits[i]}</button>`).join('')}
        <label><span>${tr('快输','Type')}</span><input autocomplete="off" id="quick-rank" aria-label="${tr('快速输入牌','Quick card')}" maxlength="3" placeholder="H7 / SK"></label>
      </div>
      <div class="rank-keys" role="group" aria-label="${tr('点数','Rank')}">
        ${LAB_DATA.ranks.map((r,i)=>`<button data-rank="${i+1}" aria-pressed="${s.manual.rank===i+1}">${r}</button>`).join('')}
      </div></div>`;
  }
  function bindPicker(){
    const input=$('quick-rank');
    const pick=(suit,rank)=>{
      s.manual={suit,rank};$('face').innerHTML=face(s.manual);
      for(const b of ctx.el.querySelectorAll('[data-suit],[data-rank]')){
        b.setAttribute('aria-pressed',b.hasAttribute('data-suit')?+b.dataset.suit===suit:+b.dataset.rank===rank);
      }
      input.removeAttribute('aria-invalid');save();
    };
    for(const b of ctx.el.querySelectorAll('[data-suit],[data-rank]'))b.onclick=()=>{
      pick(+(b.dataset.suit??s.manual.suit),+(b.dataset.rank??s.manual.rank));input.value='';ctx.focus();
    };
    input.oninput=()=>{
      const parts=input.value.trim().toUpperCase().match(/^([HSDC♥♠♦♣]?)(A|[2-9]|1[0-3]?|J|Q|K)$/);
      input.setAttribute('aria-invalid',!parts&&!!input.value);
      if(!parts)return;
      pick(parts[1]?'HSDC♥♠♦♣'.indexOf(parts[1])%4:s.manual.suit,Number(parts[2])||LAB_DATA.ranks.indexOf(parts[2])+1);
    };
    input.onkeydown=e=>{
      if(e.key==='Escape'){input.value='';input.removeAttribute('aria-invalid');ctx.focus();}
      if(e.key==='Enter'&&input.getAttribute('aria-invalid')!=='true')ctx.focus();
    };
    input.onfocus=()=>input.select();
  }
  function meter(a,last,hidden){
    const metrics=(labels)=>`<div class="meters">${labels.map(([title,value])=>`<div><small>${title}</small><b>${value}</b></div>`).join('')}</div>`;
    const time=last?last.rt+' ms':'—';
    if(hidden)return metrics([[tr('已作答','Answered'),a.total],[tr('上一张用时','Last time'),time]])+
      `<div class="blind-note">${experiment?tr('实验中仅显示出牌反馈，结束时查看规则变化。','Use the feedback. Rule changes are revealed at the end.'):tr('已隐藏实时成绩，避免从统计中看出干扰。','Live scores hidden to protect noise cues.')}</div>`;
    const percent={switch:s.changes.length*20,accuracy:Math.min(a.total*5,(a.rate||0)/.8),adapt:Math.max(a.quick/3,a.samples>=5?a.lastFive/4:0)*100,free:0};
    const pressure=7-s.base;
    return metrics([[tr('连对','Streak'),s.streak],[tr('上一张用时','Last time'),time],
      [tr('规则切换','Changes'),s.changes.length],[tr('错误中符合旧规则','Old-rule errors'),a.old]])+
      `<div class="goal">${cardGoal(s,a)}</div>
        ${c.goal==='free'?'':`<progress aria-label="${tr('目标进度','Progress')}" max="100" value="${Math.min(percent[c.goal],100)}"></progress>`}
        <div class="pace"><span>${tr('切换节奏','Switch pace')}</span>
        <div class="pace-bar">${[1,2,3,4].map(n=>`<i class="${pressure>=n?'on':''}"></i>`).join('')}</div>
        <strong>${[tr('慢','Slow'),tr('适中','Moderate'),tr('快','Fast'),tr('很快','Rapid')][pressure-1]}</strong></div>
        ${s.consecutive>=3?`<small class="wrong">${tr('连续几张都符合旧规则，试试别的解释。','Several errors follow the old rule. Try a different explanation.')}</small>`:''}`;
  }
  function logItem(r){
    const time=new Date(r.at);
    const stamp=Number.isFinite(time.getTime())?time.toTimeString().slice(0,8):'—';
    return `<div><time>${stamp}</time><small>${r.verify?tr('验证','Probe'):'#'+r.turn}</small><b class="${r.card.suit%2?'':'warm'}">${cardText(r.card)}</b><span>${r.isLeft?'←':'→'}</span><span>${observed(r)}</span><small>${r.rt} ms</small></div>`;
  }
  function draw(animate=false){
    const a=Sorting.stats(s),last=s.rows[s.rows.length-1];
    const hidden=experiment||(c.noise&&c.noiseMode!=='hint');
    const probeLabel=s.verify?tr('取消验证','Cancel probe'):tr('验证','Probe')+
      (c.probe==='budget'?' · '+s.credits:Sorting.canProbe(s)?' ✓':tr(' · 连对 3 张',' · 3 hits'));
    const caption=s.verify?tr('自选验证牌 · 不计分','Choose a probe · unscored'):s.auto?tr('自动发牌','Auto-deal'):tr('自己选牌 · 计分','Manual · scored');
    const feedback=last?`${last.verify?tr('验证 ','Probe '):''}${cardText(last.card)} ${last.isLeft?'←':'→'}　${observed(last)} <small>${last.rt} ms</small>`:tr('先选一边，再根据反馈调整','Try a side and watch the feedback');
    const keepScroll=ctx.el.querySelector('.played')?.scrollTop||0;
    ctx.stage(`<div class="live sorting ${s.focus?'focused':''} ${c.hand?'hand':''} ${s.auto?'dealing':'choosing'} ${s.verify?'probing':''}">
      <div class="strip top-actions"><b>${playTitle(c)}　/　${esc(cardStage(c))}</b>
      ${btn(tr('换设置','Setup'),'new')}
      ${btn(s.focus?tr('退出专注','Exit focus'):tr('专注','Focus')+hot('F'),'focus')}
      ${btn(experiment?tr('暂停','Pause'):tr('暂停 / 说明','Pause / Help'),'pause')}
      ${btn(a.total?tr('结束','End'):tr('退出','Exit'),'end','link')}</div>
      <div id="storage" role="status"></div>
      <div class="panes">
        <div class="play-area">
          <div class="strip play-tools"><b>${s.verify?'V':'#'+(a.total+1)}　${caption}</b>
          ${!experiment&&!s.verify?btn(s.auto?tr('自己选牌','Manual'):tr('自动发牌','Auto-deal'),'auto','link'):''}
          ${experiment?'':btn(probeLabel+hot('V'),'verify','quiet probe-control',Sorting.canProbe(s)||s.verify?'':'disabled')}</div>
          <div class="card-space">
            <div class="previous">${tr('上张','Last')}<strong>${cardText(s.previous)}</strong></div>
            <div id="face">${face(card())}</div>
            ${animate&&last?`<div class="pulse" aria-hidden="true">${observed(last)}</div>`:''}
          </div>
          ${s.auto?'':picker()}
          <div class="feedback" role="status">${s.verify?tr('猜左或右，验证牌会成为新的「上张」','Pick a side. This becomes the previous card.'):feedback}</div>
          <div class="drop-zones">${btn('←　'+tr('放左','Left'),'left')}${btn(tr('放右','Right')+'　→','right')}</div>
          <div class="strip aids">
          ${btn(tr('猜测','Guess')+hot('G'),'pick','link')}
          ${experiment?'':btn(tr('核对上一张','Inspect last')+hot('Q'),'ask','link',last?'':'disabled')}
          ${btn(tr('趋势','Trends'),'trends','link')}</div>
        </div>
        <div class="desk">
          <div class="track">${meter(a,last,hidden)}
          ${c.noise&&!experiment?field(tr('干扰提示','Noise cue'),select('noise-cue',noiseChoices())):''}</div>
          <div class="log-panel"><div class="strip"><b>${tr('出牌记录','Plays')}</b><small>${tr('计分用时 ','Scored time ')}${msText(s.scoredElapsed)}</small></div>
          <div class="played" tabindex="0">${s.rows.length?s.rows.slice(-60).reverse().map(logItem).join(''):`<div class="initial-note">${experiment?tr('根据对错推断规则。','Infer the rule from feedback.'):c.probe==='budget'?tr('拿不准时，点「验证」自己出一道题。每 5 张补 1 次，最多存 2 次。','Choose Probe to test a card. Earn 1 per 5 plays, up to 2.'):tr('连对 3 张后，按 V 验证自己的猜测。','Press V to test a guess after three hits.')}</div>`}</div></div>
          <div class="guess-panel"><label for="guess">${tr('我的猜测','My guess')}</label>${guessMenu()}
          <input maxlength="80" id="typed" value="${esc(s.typed)}" placeholder="${tr('也可输入规则，文字优先','Type to override selection')}" aria-label="${tr('文字猜测','Text guess')}" ${c.dynamic?'list="dynamic-options"':''}>
          ${c.dynamic?'<datalist id="dynamic-options">'+Sorting.templates.flat().map(id=>'<option value="'+esc(Sorting.name(id))+'"></option>').join('')+'</datalist>':''}
          <small id="guess-hint" role="status"></small></div>
        </div>
      </div><dialog id="modal"></dialog>
    </div>`);
    $('guess').value=s.guess;hint();
    $('guess').onchange=e=>changeGuess(e.target.value);
    $('typed').oninput=e=>{s.typed=e.target.value;hint();save();};
    $('typed').onkeydown=e=>{if(!e.isComposing&&e.key==='Enter')ctx.focus();};
    if($('noise-cue')){
      $('noise-cue').value=c.noiseMode;
      $('noise-cue').onchange=e=>{c.noiseMode=e.target.value;s.mixed=true;draw();};
    }
    if(!s.auto)bindPicker();
    if(keepScroll>8)ctx.el.querySelector('.played').scrollTop=keepScroll+(animate?31:0);
    let origin;
    $('face').onpointerdown=e=>{if(c.swipe===false)return;origin=[e.clientX,e.clientY];e.currentTarget.setPointerCapture(e.pointerId);};
    $('face').onpointerup=e=>{if(!origin)return;const dx=e.clientX-origin[0],dy=e.clientY-origin[1];origin=null;if(Math.abs(dx)>48&&Math.abs(dx)>Math.abs(dy)*1.5)answer(dx<0);};
    $('face').onpointercancel=()=>{origin=null;};
    ctx.bind({left:()=>answer(true),right:()=>answer(false),verify,focus,ask:question,pick:guesses,pause,end:conclude,
      auto:toggleAuto,trends,new(){freeze();if(ctx.el.hasAttribute('data-saved')||exitOK())navigate('cards',true);else thaw();}},keys);
    ctx.focus();save();
  }
  const hide=()=>{
    if(!document.hidden)return;
    if(guessSince!=null)dismiss();
    if(!paused)pause();
  };
  document.addEventListener('visibilitychange',hide);
  window.addEventListener('pagehide',freeze);
  ctx.cleanup(()=>{document.removeEventListener('visibilitychange',hide);window.removeEventListener('pagehide',freeze);ctx.el.removeAttribute('data-saved');});
  draw();since=performance.now();window.scrollTo(0,0);
}


function gridTable(labels,rows){
  return `<div class="scroll" tabindex="0"><table><thead><tr>${labels.map(x=>'<th>'+x+'</th>').join('')}</tr></thead><tbody>${rows.map(cols=>'<tr>'+cols.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`;
}
