'use strict';
// Read the previous six scoring formats in the archive only.
const stroopTasks=()=>[tr('读字义','Read the word'),tr('认色块','Identify the patch'),tr('忽略颜色，读字义','Ignore ink, read the word')];
function stroopSummary(answers,mode){
  const timed=mode.endsWith('-timed'),steps=timed||mode.endsWith('-steps');
  const avg=rows=>mean(rows.filter(a=>a.correct).map(a=>a.time));
  const correct=answers.filter(a=>a.correct).length,errors=answers.length-correct,raw=avg(answers);
  const metrics=[[correct+' / '+answers.length,tr('答对 / 已答','Correct / answered')],
    [answers.length?pct(correct,answers.length)+'%':'—',tr('正确率','Accuracy')],[msText(raw),tr('答对平均用时','Mean correct time')]];
  const group=(label,rows)=>{
    const n=rows.filter(a=>a.correct).length;
    return [label,n+' / '+rows.length,rows.length-n,msText(avg(rows))];
  };
  const rows=steps?stroopTasks().map((name,i)=>group(name,answers.filter(a=>a.phase===i))):
    [group(tr('词色一致','Matching'),answers.filter(a=>a.same)),group(tr('词色冲突','Conflicting'),answers.filter(a=>!a.same))];
  let note=timed?tr('每段 30 秒，只统计倒计时内提交的答案。','Each step lasts 30 s. Only answers submitted before the deadline count.'):'';
  if(mode.endsWith('-mix6')){
    metrics.push([raw==null?'—':msText(raw+250*errors),tr('修正用时','Adjusted time')]);
    note=tr('修正用时为答对平均用时加上每次误按的 0.25 秒，仅供本机对照。','Adjusted time adds 0.25 s per error to the mean correct time for local comparison.');
  }else if(!steps&&!mode.endsWith('-six')){
    const same=avg(answers.filter(a=>a.same)),conflict=avg(answers.filter(a=>!a.same));
    note=same==null||conflict==null?tr('缺少可比较的正确回答。','Too few correct answers to compare.'):
      tr('两类平均用时相差 ','Difference in mean correct times · ')+round(Math.abs(conflict-same))+' ms';
  }
  return numbers(...metrics)+'<div class="nb-metrics">'+gridTable([tr('任务','Task'),tr('答对 / 已答','Correct / total'),tr('误按','Errors'),tr('答对均时','Mean correct')],
    mode.endsWith('-six')?rows.slice(1):rows)+'</div>'+(note?'<p>'+note+'</p>':'');
}
const validTrialCount=n=>Number.isInteger(n)&&n>=10&&n<=70&&n%10===0;
function validStroop(record){
  const x=record.extra;
  if([2,3].includes(x.format)||/-(clock3?|fixed3)-/.test(record.mode)){
    const fixed=fixedStroop(x);
    if(x.format===3&&(!['fixed','timed'].includes(x.kind)||!validTrialCount(x.count)))return false;
    const {rule,size,seconds,answers}=x,langCode=record.mode.split('-')[0];
    if(![2,3].includes(x.format)||!['en','zh'].includes(langCode)||!['word','ink'].includes(rule)||![4,6,8].includes(size)||!(x.format===3?[30,60,120]:[60,120]).includes(seconds)||
       record.mode!==stroopMode(langCode,x)||!Array.isArray(answers)||(fixed?answers.length!==x.count:record.duration!==seconds*1000))return false;
    let total=0;
    return answers.every(a=>{
      if(!a||![a.ink,a.word,a.response].every(n=>Number.isInteger(n)&&n>=0&&n<size))return false;
      total+=a.time;
      return a.target===a[rule]&&a.correct===(a.target===a.response)&&a.same===(a.word===a.ink)&&
        Number.isFinite(a.time)&&a.time>=0&&total<=record.duration+1;
    })&&(!fixed||(Math.round(total)===record.duration&&answers.filter(a=>a.same).length===x.count/2))&&record.value===answers.filter(a=>a.correct).length;
  }
  const rows=record.extra.answers,mode=record.mode;
  const timed=mode.endsWith('-timed'),mix=mode.endsWith('-mix6');
  if(rows==null)return !timed&&!mix;
  if(!Array.isArray(rows)||mix&&rows.length!==20||timed&&record.duration!==90000)return false;
  const limit=timed?5:6;
  const valid=rows.every((a,i)=>{
    if(!a||!Number.isFinite(a.time)||a.time<0||typeof a.correct!=='boolean')return false;
    if(a.response==null)return !timed&&!mix;
    if(![a.ink,a.word,a.target,a.response].every(v=>Number.isInteger(v)&&v>=0&&v<limit)||a.correct!==(a.response===a.target))return false;
    if(timed)return [0,1,2].includes(a.phase)&&(!i||a.phase>=rows[i-1].phase)&&a.time<=30000&&
      a.target===a.word&&(a.phase===2||a.ink===a.word);
    if(mix)return a.target===a.ink&&a.same===(a.ink===a.word);
    return true;
  });
  if(!valid||mix&&rows.filter(a=>a.same).length!==10)return false;
  return !(mix||timed)||record.value===pct(rows.filter(a=>a.correct).length,rows.length);
}
const stroopColors=()=>[
  [tr('红','Red'),'#cc1729'],[tr('蓝','Blue'),'#185bc9'],[tr('绿','Green'),'#078549'],[tr('黄','Yellow'),'#edc200'],
  [tr('紫','Purple'),'#7934be'],[tr('粉','Pink'),'#fa70b4'],[tr('黑','Black'),'#15191f'],[tr('橙','Orange'),'#ed6911']
];
const stroopRule=rule=>rule==='word'?tr('读字 · 看字义','Read the word'):tr('辨色 · 看字的颜色','Choose ink');
const fixedStroop=x=>x.format===3&&x.kind==='fixed';
const stroopMode=(language,x)=>[language,x.format===2?'clock':fixedStroop(x)?'fixed3':'clock3',x.rule,x.size,fixedStroop(x)?x.count:x.seconds].join('-');
const stroopName=(x,language)=>[language==='zh'?tr('中文','Chinese'):tr('英文','English'),stroopRule(x.rule),x.size+tr(' 色',' colors'),fixedStroop(x)?x.count+tr(' 题',' trials'):x.seconds+' s'].join(' · ');
const inkTime=t=>Number.isFinite(t)?(t/1000).toFixed(3)+tr(' 秒',' s'):'—';
const inkLabel=c=>c[0]+tr('色','');
function stroopResult(x){
  const rows=x.answers,correct=rows.filter(a=>a.correct),times=correct.map(a=>a.time).sort((a,b)=>a-b);
  const metrics=numbers([correct.length+' / '+rows.length,tr('答对 / 已答','Correct / total')],[rows.length?pct(correct.length,rows.length)+'%':'—',tr('正确率','Accuracy')],[inkTime(mean(times)),tr('答对平均用时','Mean correct time')]);
  const groups=[true,false].map(same=>{
    const all=rows.filter(a=>a.same===same),ok=all.filter(a=>a.correct);
    return {label:same?tr('字义与颜色一致','Match'):tr('字义与颜色不同','Conflict'),n:ok.length,total:all.length,avg:mean(ok.map(a=>a.time))};
  });
  const diff=groups[1].avg-groups[0].avg;
  const interrupted=rows.some(a=>a.time>10000);
  const note=interrupted?tr('有题目用时超过 10 秒，可能中途停顿过。记录已保留。','A response took over 10 seconds. A pause may have affected the times.'):
    groups.some(g=>g.n<3)?tr('两类题目各答对至少 3 题，再比较用时。','Answer at least three correctly in each group to compare times.'):
    Math.abs(diff)<.5?tr('两类题目的平均用时相同。','Both groups took the same time on average.'):
    tr('字义与颜色冲突时，你平均'+(diff>0?'慢':'快')+'了 ','With conflicting colors you were ')+inkTime(Math.abs(diff))+tr('。',diff>0?' slower on average.':' faster on average.');
  const label=x.rule==='word'?tr('颜色对读字的影响','Color interference when reading'):tr('斯特鲁普干扰效应','Stroop interference');
  const compare=gridTable([tr('题目','Trial'),tr('答对 / 已答','Correct / total'),tr('答对均时','Mean correct')],groups.map(g=>[g.label,g.n+' / '+g.total,inkTime(g.avg)]));
  if(!rows.length)return metrics;
  const colors=stroopColors().map(inkLabel),errors=rows.filter(a=>!a.correct);
  const median=times.length?mean([times[Math.floor((times.length-1)/2)],times[Math.floor(times.length/2)]]):null;
  const stats=numbers([inkTime(rows.reduce((t,a)=>t+a.time,0)),tr('答题总用时','Response time total')],[inkTime(median),tr('答对用时中位数','Median correct')],[inkTime(times[0]),tr('最快答对','Fastest correct')])+
    '<p>'+tr('答错 ','Errors ')+errors.length+tr(' 题 · 答错平均用时 ',' · Mean error time ')+inkTime(mean(errors.map(a=>a.time)))+'</p>';
  const detail=gridTable(['#',tr('字义','Word'),tr('字色','Ink'),tr('你的选择','Picked'),tr('正确答案','Answer'),tr('用时','Time')],rows.map((a,i)=>[i+1,colors[a.word],colors[a.ink],(a.correct?'✓ ':'× ')+colors[a.response],colors[a.target],inkTime(a.time)]));
  return metrics+'<h3>'+label+'</h3><p>'+note+'</p>'+compare+section(tr('逐题回看与更多数据','Trial history and details'),stats+detail);
}
GAME.stroop=function(ctx,initial){
  const colors=stroopColors(),saved=initial||loadLocal('lab-stroop-v2')||{};
  const x={format:3,rule:saved.rule==='ink'?'ink':'word',size:[4,6,8].includes(saved.size)?saved.size:4,
    kind:saved.kind==='fixed'?'fixed':'timed',count:validTrialCount(saved.count)?saved.count:20,
    seconds:[30,60,120].includes(saved.seconds)?saved.seconds:60,answers:[]};
  const group=(key,label,values)=>'<fieldset class="pick" data-setting="'+key+'"><legend>'+label+'</legend><div>'+
    values.map(([v,title])=>btn(title,key+'-'+v,'quiet','data-value="'+v+'" aria-pressed="'+(v===x[key])+'"')).join('')+'</div></fieldset>';
  ctx.stage('<div class="stroop-setup"><h1>'+tr('读字，还是辨色？','Word or ink?')+'</h1>'+
    group('rule',tr('玩法','Task'),['word','ink'].map(k=>[k,stroopRule(k)]))+
    '<div class="ink-example"><strong style="color:'+colors[1][1]+'">'+tr('红色','RED')+'</strong><span id="ink-answer"></span></div>'+
    group('size',tr('难度','Colors'),[4,6,8].map(v=>[v,v+tr(' 色',' colors')]))+
    '<div id="ink-palette"></div>'+
    group('kind',tr('挑战方式','Challenge'),[['timed',tr('限时挑战','Timed')],['fixed',tr('定量挑战','Fixed count')]])+
    group('seconds',tr('一局时长','Round length'),[30,60,120].map(v=>[v,v+tr(' 秒',' s')]))+
    '<div id="ink-count">'+btn('−','less','quiet','aria-label="'+tr('减少十题','Ten fewer')+'"')+'<output id="ink-total"></output>'+btn('+','more','quiet','aria-label="'+tr('增加十题','Ten more')+'"')+'</div>'+
    '<small id="ink-tip"></small>'+
    btn(tr('开始挑战','Start round')+icon('arrow'),'start','primary')+otherGuide('stroop')+'</div>');
  const dot=c=>'<i class="swatch" style="--swatch:'+c[1]+'"></i>';
  const less=ctx.el.querySelector('[data-do="less"]'),more=ctx.el.querySelector('[data-do="more"]');
  less.onclick=()=>{x.count-=10;update();};
  more.onclick=()=>{x.count+=10;update();};
  function update(){
    const fixed=fixedStroop(x);
    ctx.el.querySelector('[data-setting="seconds"]').hidden=fixed;
    $('ink-count').hidden=!fixed;
    $('ink-total').textContent=x.count+tr(' 题',' trials');
    less.disabled=x.count===10;more.disabled=x.count===70;
    $('ink-tip').textContent=fixed?tr('答完全部题目。每题后显示对错和用时。','Finish all trials. See feedback after each answer.'):tr('倒计时内尽量多答对，作答后立即换题。','Get as many right as possible. The next trial starts immediately.');
    $('ink-answer').innerHTML=x.rule==='word'?tr('字写的是“红色”，选','The word says RED. Pick ')+dot(colors[0])+colors[0][0]:
      tr('字是蓝色的，选','The ink is blue. Pick ')+dot(colors[1])+colors[1][0];
    $('ink-palette').innerHTML=colors.slice(0,x.size).map(c=>'<span>'+dot(c)+c[0]+'</span>').join('');
    for(const b of ctx.el.querySelectorAll('[data-setting] button'))b.setAttribute('aria-pressed',String(x[b.closest('fieldset').dataset.setting])===b.dataset.value);
  }
  for(const b of ctx.el.querySelectorAll('[data-setting] button'))b.onclick=()=>{
    const key=b.closest('fieldset').dataset.setting;x[key]=['rule','kind'].includes(key)?b.dataset.value:+b.dataset.value;update();
  };
  update();
  let trial,deadline,shown,queue=[],ended=false,waiting=false,right=0;
  const seed=()=>({rule:x.rule,size:x.size,seconds:x.seconds,kind:x.kind,count:x.count});
  ctx.bind({start(){
    saveLocal('lab-stroop-v2',seed());
    const word=x.rule==='word';
    const choices=colors.slice(0,x.size).map((c,j)=>'<div class="ink-option"><kbd aria-hidden="true">'+(j+1)+'</kbd>'+
      btn(word?'':inkLabel(c),'c'+j,word?'ink-option-btn color-block':'ink-option-btn','aria-label="'+inkLabel(c)+'" aria-keyshortcuts="'+(j+1)+'"'+(word?' style="background:'+c[1]+'"':''))+'</div>').join('');
    ctx.stage('<div class="stroop-live"><div class="stimulus-line"><b>'+stroopRule(x.rule)+'</b><b id="stroop-clock"></b>'+
      btn(tr('退出','Exit'),'stop-stroop','link')+'</div><div class="stroop-word paper"></div>'+
      '<div class="turn-feedback" role="status">'+(fixedStroop(x)?'':'<span id="ink-tally"></span><span id="ink-last"></span>')+'</div><div class="choice-row ink-choices count-'+x.size+'">'+choices+'</div></div>');
    ctx.bind({...Object.fromEntries(colors.map((_,j)=>['c'+j,()=>answer(j)])),'stop-stroop':()=>{if(ctx.askExit())navigate('stroop',true);}},e=>{
      if(/^[1-8]$/.test(e.key)&&+e.key<=x.size){answer(+e.key-1);return true;}
    });
    ctx.begin();ctx.focus();next();
    if(!fixedStroop(x)){deadline=shown+x.seconds*1000;tick();}
  }});
  if(initial?.auto)ctx.el.querySelector('[data-do=start]').click();
  function next(){
    if(!queue.length){
      const pool=Random.shuffle(ctx.rng,Array.from({length:x.size},(_,i)=>i));
      // Each pair has one match and one conflict, even in the final short batch.
      const pairs=fixedStroop(x)?Math.min(x.size,(x.count-x.answers.length)/2):x.size;
      queue=Random.shuffle(ctx.rng,pool.slice(0,pairs).flatMap((ink,j)=>[ink,pool[(j+1)%pool.length]].map(word=>
        ({ink,word,same:ink===word,target:x.rule==='word'?word:ink}))));
      if(trial&&queue[0].word===trial.word&&queue[0].ink===trial.ink)queue.reverse();
    }
    waiting=false;
    trial=queue.shift();
    const el=ctx.el.querySelector('.stroop-word');
    el.classList.remove('ink-response');
    el.style.color=colors[trial.ink][1];el.textContent=inkLabel(colors[trial.word]);
    const n=x.answers.length;
    if(fixedStroop(x))$('stroop-clock').textContent=(n+1)+' / '+x.count;
    else $('ink-tally').textContent=tr('已答 ','Total ')+n+'　✓ '+right+'　× '+(n-right);
    shown=ctx.now();
  }
  function tick(){
    if(ended)return;
    const left=deadline-ctx.now();
    if(left<=0)return finish();
    $('stroop-clock').textContent=Math.ceil(left/1000)+' s';
    ctx.later(tick,Math.min(100,left));
  }
  function answer(j){
    if(ended||waiting)return;
    const now=ctx.now();if(!fixedStroop(x)&&now>=deadline)return finish();
    if(document.documentElement.dataset.touch&&document.activeElement?.closest('.ink-choices'))document.activeElement.blur();
    const correct=j===trial.target,time=now-shown;
    x.answers.push({...trial,response:j,correct,time});
    if(correct)right++;
    const feedback=(correct?'✓ ':'× ')+inkTime(time)+(correct?'':' · '+tr('应选','Pick ')+inkLabel(colors[trial.target]));
    if(fixedStroop(x)){
      waiting=true;
      const el=ctx.el.querySelector('.stroop-word');
      el.classList.add('ink-response');
      el.style.color=correct?'#087359':'#b42334';
      el.textContent=correct?tr('✓ 正确 · ','✓ Correct · ')+inkTime(time):feedback;
      ctx.later(()=>x.answers.length===x.count?finish():next(),400);
    }else{
      next();
      $('ink-last').className=correct?'good':'wrong';
      $('ink-last').textContent=tr('上一题 ','Last ')+feedback;
    }
  }
  async function finish(){
    if(ended)return;ended=true;
    const mode=stroopMode(lang,x),value=x.answers.filter(r=>r.correct).length;
    const prior=records.find(r=>r.id==='stroop'&&r.mode===mode&&r.extra?.answers?.length);
    const delta=prior?value-prior.value:0;
    const prev=prior&&fixedStroop(x)?mean(prior.extra.answers.filter(a=>a.correct).map(a=>a.time)):null;
    const avg=mean(x.answers.filter(a=>a.correct).map(a=>a.time));
    const pace=prev!=null&&avg!=null?' · '+tr('上次答对均时 ','Previous mean ')+inkTime(prev):'';
    const diff=prior&&x.answers.length?'<p>'+tr('与上次同设置相比，答对题数 ','Change vs previous round · ')+(delta>0?'+':'')+delta+pace+'</p>':'';
    const result=await ctx.finish({mode,value,display:x.answers.length?value+' / '+x.answers.length:tr('未作答','No answers'),duration:fixedStroop(x)?Math.round(x.answers.reduce((t,a)=>t+a.time,0)):x.seconds*1000,extra:x},
      chip(stroopName(x,lang))+stroopResult(x)+diff,btn(tr('同设置再来','Repeat round'),'repeat-stroop','primary'));
    if(!result)return;
    ctx.bind({'repeat-stroop':()=>navigate('stroop',true,{...seed(),auto:true})});
  }
};
