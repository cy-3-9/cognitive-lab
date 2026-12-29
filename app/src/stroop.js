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
function validStroop(record){
  const x=record.extra;
  if(x.format===2||record.mode.includes('-clock-')){
    const {rule,size,seconds,answers}=x,langCode=record.mode.split('-')[0];
    if(x.format!==2||!['en','zh'].includes(langCode)||!['word','ink'].includes(rule)||![4,6,8].includes(size)||![60,120].includes(seconds)||
       record.mode!==stroopMode(langCode,x)||record.duration!==seconds*1000||!Array.isArray(answers))return false;
    let total=0;
    return answers.every(a=>{
      if(!a||![a.ink,a.word,a.response].every(n=>Number.isInteger(n)&&n>=0&&n<size))return false;
      total+=a.time;
      return a.target===a[rule]&&a.correct===(a.target===a.response)&&a.same===(a.word===a.ink)&&
        Number.isFinite(a.time)&&a.time>=0&&total<=record.duration+1;
    })&&record.value===answers.filter(a=>a.correct).length;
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
const stroopMode=(language,x)=>[language,'clock',x.rule,x.size,x.seconds].join('-');
const stroopName=(x,language)=>[language==='zh'?tr('中文','Chinese'):tr('英文','English'),stroopRule(x.rule),x.size+tr(' 色',' colors'),x.seconds+' s'].join(' · ');
function stroopResult(x){
  const rows=x.answers,correct=rows.filter(a=>a.correct);
  const metrics=numbers([correct.length,tr('答对题数','Correct')],[rows.length?pct(correct.length,rows.length)+'%':'—',tr('正确率','Accuracy')],[msText(mean(correct.map(a=>a.time))),tr('答对平均用时','Mean correct')]);
  const groups=[true,false].map(same=>{
    const all=rows.filter(a=>a.same===same),ok=all.filter(a=>a.correct);
    return [same?tr('字义与颜色一致','Match'):tr('字义与颜色不同','Conflict'),ok.length+' / '+all.length,msText(mean(ok.map(a=>a.time)))];
  });
  return metrics+section(tr('对比两类题目','Compare trials'),gridTable([tr('题目','Trial'),tr('答对 / 已答','Correct / total'),tr('答对均时','Mean correct')],groups));
}
GAME.stroop=function(ctx,initial){
  const colors=stroopColors(),saved=initial||loadLocal('lab-stroop-v2')||{};
  const x={format:2,rule:saved.rule==='ink'?'ink':'word',size:[4,6,8].includes(saved.size)?saved.size:4,
    seconds:saved.seconds===120?120:60,answers:[]};
  const group=(key,label,values)=>'<fieldset class="pick" data-setting="'+key+'"><legend>'+label+'</legend><div>'+
    values.map(([v,title])=>btn(title,key+'-'+v,'quiet','data-value="'+v+'" aria-pressed="'+(v===x[key])+'"')).join('')+'</div></fieldset>';
  ctx.stage('<div class="stroop-setup"><h1>'+tr('读字，还是辨色？','Word or ink?')+'</h1>'+
    group('rule',tr('玩法','Task'),['word','ink'].map(k=>[k,stroopRule(k)]))+
    '<div class="ink-example"><strong style="color:'+colors[1][1]+'">'+tr('红色','RED')+'</strong><span id="ink-answer"></span></div>'+
    group('size',tr('难度','Colors'),[4,6,8].map(v=>[v,v+tr(' 色',' colors')]))+
    '<div id="ink-palette"></div>'+
    group('seconds',tr('一局时长','Round length'),[60,120].map(v=>[v,v+tr(' 秒',' s')]))+
    '<small>'+tr('倒计时内尽量多答对。点颜色按钮，或按对应的数字键。','Get as many right as you can before time runs out. Click a color or press its number.')+'</small>'+
    btn(tr('开始挑战','Start round')+icon('arrow'),'start','primary')+otherGuide('stroop')+'</div>');
  const dot=c=>'<i class="swatch" style="--swatch:'+c[1]+'"></i>';
  function update(){
    $('ink-answer').innerHTML=x.rule==='word'?tr('字写的是“红色”，选','The word says RED. Pick ')+dot(colors[0])+colors[0][0]:
      tr('字是蓝色的，选','The ink is blue. Pick ')+dot(colors[1])+colors[1][0];
    $('ink-palette').innerHTML=colors.slice(0,x.size).map(c=>'<span>'+dot(c)+c[0]+'</span>').join('');
    for(const b of ctx.el.querySelectorAll('[data-setting] button'))b.setAttribute('aria-pressed',String(x[b.closest('fieldset').dataset.setting])===b.dataset.value);
  }
  for(const b of ctx.el.querySelectorAll('[data-setting] button'))b.onclick=()=>{
    const key=b.closest('fieldset').dataset.setting;x[key]=key==='rule'?b.dataset.value:+b.dataset.value;update();
  };
  update();
  let trial,deadline,shown,queue=[],ended=false;
  const ids=Array.from({length:8},(_,i)=>i);
  const seed=()=>({rule:x.rule,size:x.size,seconds:x.seconds});
  ctx.bind({start(){
    saveLocal('lab-stroop-v2',seed());
    ctx.stage('<div class="stroop-live"><div class="stimulus-line"><b>'+stroopRule(x.rule)+'</b><b id="stroop-clock"></b>'+btn(tr('退出','Exit'),'stop-stroop','link')+'</div>'+
      '<div class="stroop-word paper"></div><div class="turn-feedback" role="status"></div>'+
      '<div class="choice-row ink-choices count-'+x.size+'">'+colors.slice(0,x.size).map((c,j)=>btn(dot(c)+c[0]+' <kbd>'+(j+1)+'</kbd>','c'+j)).join('')+'</div></div>');
    ctx.bind({...Object.fromEntries(ids.slice(0,x.size).map(j=>['c'+j,()=>answer(j)])),'stop-stroop':()=>{if(ctx.askExit())navigate('stroop',true);}},e=>{
      if(/^[1-8]$/.test(e.key)&&+e.key<=x.size){answer(+e.key-1);return true;}
    });
    ctx.begin();ctx.focus();next();deadline=shown+x.seconds*1000;tick();
  }});
  if(initial?.auto)ctx.el.querySelector('[data-do=start]').click();
  function next(){
    if(!queue.length){
      // Pair each ink with the next word in a shuffled ring. Each color is
      // the correct answer twice per complete batch under either rule.
      const pool=Random.shuffle(ctx.rng,ids.slice(0,x.size));
      queue=Random.shuffle(ctx.rng,pool.flatMap((ink,j)=>[ink,pool[(j+1)%pool.length]].map(word=>
        ({ink,word,same:ink===word,target:x.rule==='word'?word:ink}))));
      if(trial&&queue[0].word===trial.word&&queue[0].ink===trial.ink)queue.reverse();
    }
    trial=queue.shift();
    const el=ctx.el.querySelector('.stroop-word');
    el.style.color=colors[trial.ink][1];el.textContent=colors[trial.word][0]+tr('色','');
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
    if(ended)return;
    const now=ctx.now();if(now>=deadline)return finish();
    if(document.documentElement.dataset.touch&&document.activeElement?.closest('.ink-choices'))document.activeElement.blur();
    const correct=j===trial.target,time=now-shown;
    x.answers.push({...trial,response:j,correct,time});
    const status=ctx.el.querySelector('.turn-feedback');
    status.className='turn-feedback '+(correct?'good':'wrong');
    status.textContent=tr('上一题 ','Last ')+(correct?'✓ '+round(time)+' ms':'× '+tr('应选','Pick ')+colors[trial.target][0]);
    next();
  }
  async function finish(){
    if(ended)return;ended=true;
    const mode=stroopMode(lang,x),value=x.answers.filter(r=>r.correct).length;
    const prior=records.find(r=>r.id==='stroop'&&r.mode===mode&&r.extra?.answers?.length);
    const delta=prior?value-prior.value:0;
    const diff=prior&&x.answers.length?'<p>'+tr('与上次同设置相比，答对题数 ','Change vs previous round · ')+(delta>0?'+':'')+delta+'</p>':'';
    const result=await ctx.finish({mode,value,display:x.answers.length?value+' / '+x.answers.length:tr('未作答','No answers'),duration:x.seconds*1000,extra:x},
      chip(stroopName(x,lang))+stroopResult(x)+diff,btn(tr('同设置再来','Repeat round'),'repeat-stroop','primary'));
    if(!result)return;
    ctx.bind({'repeat-stroop':()=>navigate('stroop',true,{...seed(),auto:true})});
  }
};
