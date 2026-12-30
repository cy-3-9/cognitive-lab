'use strict';
// Task rules shared by play, the archive and backup validation.
const NBack=(()=>{
  const sounds=['B','F','K','M','Q','R','T','X'];
  const positions=[0,1,2,3,4,5,6,7,8];
  function trial(sequence,n,i,mp,ml){
    const current=sequence[i],past=sequence[i-n];
    return {index:i,p:current.p===past.p,l:current.l===past.l,mp,ml,position:current.p,letter:current.l};
  }
  const channels=cue=>cue==='position'?['p']:cue==='sound'?['l']:['p','l'];
  function score(trials,cue){
    return channels(cue).map(k=>{
      const targets=trials.filter(t=>t[k]).length;
      const hits=trials.filter(t=>t[k]&&t['m'+k]).length;
      const falseAlarms=trials.filter(t=>!t[k]&&t['m'+k]).length;
      const negatives=trials.length-targets;
      const balanced=negatives?50*(hits/targets+(1-falseAlarms/negatives)):100*hits/targets;
      return {targets,hits,falseAlarms,balanced};
    });
  }
  function valid(record){
    const x=record.extra;
    if(Array.isArray(x))return !record.mode.includes('-v2')&&x.length===2&&x.every(s=>s&&Number.isFinite(s.balanced)&&s.balanced>=0&&s.balanced<=100&&
      ['hits','targets','falseAlarms'].every(k=>s[k]==null||Number.isSafeInteger(s[k])&&s[k]>=0)&&!(s.hits>s.targets));
    const {n,adaptive,sequence,trials,stats,cue='dual',pace=0}=x;
    if(!['dual','position','sound'].includes(cue)||![0,1,2].includes(pace)||x.protocol!==2&&(cue!=='dual'||pace))return false;
    if(!Number.isInteger(n)||n<1||n>(x.protocol===2?7:3)||typeof adaptive!=='boolean')return false;
    const count=adaptive?20:18;
    if(!Array.isArray(sequence)||sequence.length!==count+n||!Array.isArray(trials)||trials.length!==count)return false;
    if(sequence.some(t=>!t||!positions.includes(t.p)||adaptive&&t.p===4||!Number.isInteger(t.l)||t.l<0||t.l>=sounds.length))return false;
    for(let i=0;i<count;i++){
      const row=trials[i];
      if(!row||cue==='sound'&&row.mp||cue==='position'&&row.ml||typeof row.mp!=='boolean'||typeof row.ml!=='boolean')return false;
      const expected=trial(sequence,n,i+n,row.mp,row.ml);
      if(Object.keys(expected).some(k=>row[k]!==expected[k]))return false;
    }
    const real=score(trials,cue);
    if(!Array.isArray(stats)||stats.length!==real.length||!real.every((s,i)=>s.targets&&stats[i]&&
       ['targets','hits','falseAlarms'].every(k=>s[k]===stats[i][k])&&Number.isFinite(stats[i].balanced)&&Math.abs(stats[i].balanced-s.balanced)<1e-7))return false;
    if(x.protocol===2){
      if(adaptive&&(real.some(s=>s.targets!==6)||trials.filter(t=>t.p&&t.l).length!==2))return false;
      if(record.mode!==mode(n,adaptive,real,cue,pace)||record.value!==value(real))return false;
    }else if(x.protocol!=null||record.mode.includes('-v2')||record.value!==round(mean(stats.map(s=>s.balanced))))return false;
    return true;
  }
  const skipped=stats=>stats.every(s=>!s.hits&&!s.falseAlarms);
  const value=stats=>skipped(stats)?0:round(mean(stats.map(s=>s.balanced)));
  const mode=(n,adaptive,stats,cue='dual',pace=0)=>n+'-back-audio'+(adaptive?'-outer':'')+'-v2'+
    (cue==='dual'?'':'-'+cue)+(pace?'-'+pace+'s':'')+(skipped(stats)?'-skipped':'');
  // Bits 1 and 2 mean position and sound. Plan the matches first, then
  // exclude accidental matches when sampling non-targets.
  function generate(rng,n,adaptive){
    const grid=positions.filter(p=>!adaptive||p!==4),letters=sounds.map((_,i)=>i);
    const plan=adaptive?Random.shuffle(rng,[1,1,1,1,2,2,2,2,3,3,...Array(10).fill(0)]):
      Array.from({length:18},()=>Number(Random.next(rng)<.32)+2*Number(Random.next(rng)<.32));
    for(const bit of [1,2])if(!plan.some(mask=>mask&bit))plan[Math.floor(Random.next(rng)*plan.length)]|=bit;
    const sequence=[];
    for(let i=0;i<n+plan.length;i++){
      const prior=sequence[i-n],mask=plan[i-n]||0;
      const pick=(values,k,bit)=>mask&bit?prior[k]:Random.pick(rng,values.filter(v=>v!==prior?.[k]));
      sequence.push({p:pick(grid,'p',1),l:pick(letters,'l',2)});
    }
    return sequence;
  }
  return {sounds,positions,trial,score,valid,skipped,value,mode,generate};
})();

// Loading can be retried independently of the random sequence. A late event
// from a cancelled voice must not be allowed to stop a subsequent round.
function nbackAudio(){
  const voices=new Map(),pending=new Set();
  let stop=()=>{};
  function voice(i){
    if(!voices.has(i))voices.set(i,new Audio('assets/audio/'+NBack.sounds[i]+'.wav'));
    return voices.get(i);
  }
  function ready(i){
    const v=voice(i);
    if(!v.error&&v.readyState>=3)return Promise.resolve(true);
    return new Promise(resolve=>{
      let done=false;
      function finish(ok){
        if(done)return;done=true;
        clearTimeout(timer);pending.delete(cancel);
        v.removeEventListener('canplay',loaded);v.removeEventListener('error',failed);
        resolve(ok);
      }
      const loaded=()=>finish(true),failed=()=>finish(false),cancel=()=>finish(false);
      const timer=setTimeout(failed,3000);
      pending.add(cancel);
      v.addEventListener('canplay',loaded);v.addEventListener('error',failed);
      v.load();
    });
  }
  function play(i,failure){
    stop();
    const v=voice(i);
    let live=true;
    const clear=()=>{
      live=false;clearTimeout(timeout);
      v.removeEventListener('pause',pause);v.removeEventListener('error',fail);
      v.removeEventListener('ended',clear);
    };
    const fail=()=>{if(!live)return;clear();v.pause();failure();};
    const pause=()=>{if(v.paused&&!v.ended)fail();};
    const timeout=setTimeout(fail,2250);
    stop=()=>{clear();v.pause();};
    v.addEventListener('error',fail);v.addEventListener('pause',pause);v.addEventListener('ended',clear);
    try{
      if(v.currentTime)v.currentTime=0;
      v.play().catch(fail);
    }catch{fail();}
  }
  return {voice,play,stop:()=>stop(),readError:()=>[...voices.values()].some(v=>v.error),prepare:async()=>{
    stop();
    return (await Promise.all(NBack.sounds.map((_,i)=>ready(i)))).every(Boolean);
  },dispose(){stop();for(const cancel of pending)cancel();}};
}

function nbackGrid(position,outer){
  return '<div class="nb-grid" aria-label="'+tr('位置网格','Position grid')+'">'+NBack.positions.map(x=>{
    if(outer&&x===4)return '<span class="nb-center" aria-hidden="true"></span>';
    const on=x===position,label=tr('第 '+(x+1)+' 格','Position '+(x+1));
    return '<span role="img" aria-label="'+label+(on?tr('，当前刺激',' (current)'):'')+'" aria-current="'+on+'" class="'+(on?'on':'')+'"></span>';
  }).join('')+'</div>';
}

function nbackLabel(cue){
  return cue==='position'?tr('只看位置','Position only'):cue==='sound'?tr('只听声音','Sound only'):tr('视听一起','Both');
}
function nextN(n,channels){
  if(NBack.skipped(channels)||channels.some(x=>x.balanced<50))return Math.max(1,n-1);
  if(channels.every(x=>x.balanced>=80))return Math.min(7,n+1);
  return n;
}
GAME.nback=function(ctx,initial){
  const audio=nbackAudio();
  let disposed=false,loading=false,playing=false;
  // Position-only practice does not need any media.
  ctx.cleanup(()=>{disposed=true;playing=false;audio.dispose();});
  function message(zh,en){$('audio-msg').textContent=tr(zh,en);}
  function abort(hidden=false){
    if(!playing||disposed)return;
    playing=false;
    navigate('nback',true,{n,adaptive});
    $('audio-msg').textContent=hidden?
      tr('页面已离开前台，本局已停止且未保存。可以从原等级重新开始。','Page hidden. This round was stopped without saving. Restart at the same level.'):
      tr('音频播放中断，本局已停止且未保存。请试听后重试。','Audio playback failed. This round was stopped and not saved. Check the sound and retry.');
    $('stage').focus({preventScroll:true});
  }
  const onHidden=()=>{if(document.hidden)abort(true);};
  document.addEventListener('visibilitychange',onHidden);
  ctx.cleanup(()=>document.removeEventListener('visibilitychange',onHidden));
  function lock(disabled){
    for(const e of ctx.el.querySelectorAll('select,input,[data-do="start"],[data-do^="cue-"],[data-do="listen"],[data-do^="voice-"],[data-do="demo"]'))e.disabled=disabled;
  }
  async function load(){
    if(loading||disposed)return;
    if(cue==='position'){
      playing=true;
      if(document.hidden)return abort(true);
      prepareRound();return;
    }
    loading=true;lock(true);message('音频加载中…','Loading audio…');
    const ok=await audio.prepare();
    if(disposed)return;
    loading=false;
    if(!ok){
      const warning=location.protocol==='file:'&&audio.readError()?
        tr('无法读取本地语音。请确认已完整解压，再用 Edge 或 Chrome 打开。也可将离线包解压到全英文路径后重试。','Local audio could not be read. Extract the entire package and open it in Edge or Chrome. You can also try a path with only English characters.'):
        tr('音频还没准备好。','Audio is not ready yet.');
      $('audio-msg').innerHTML=warning+'<div class="choice-row">'+
        btn(tr('继续等待 / 重试','Wait / retry'),'audio-wait')+btn(tr('取消本次','Cancel round'),'audio-cancel')+'</div>';
      ctx.bind({'audio-wait':load,'audio-cancel'(){
        active=false;lock(false);message('已取消，本次尚未开始。','Cancelled. The round has not started.');
        ctx.el.querySelector('[data-do="start"]').focus({preventScroll:true});
      }});
      ctx.el.querySelector('[data-do="audio-wait"]').focus({preventScroll:true});
      return;
    }
    playing=true;
    if(document.hidden)return abort(true);
    prepareRound();
  }
  function listen(i=0){
    if(loading)return;
    message('正在试听，请确认能听清声音。','Testing sound. Make sure you can hear it.');
    audio.play(i,()=>{if(!disposed&&!playing)message('未能播放声音。请检查音频设置后重试。','Audio unavailable. Check sound and retry.');});
  }
  const settingsKey='lab-nback-options-v2',prefs=loadLocal(settingsKey)||{};
  const today=()=>new Date().toDateString();
  const level=x=>Number.isInteger(x)&&x>=1&&x<=7?x:1;
  const levels={};
  for(const prefix of ['','position','sound']){
    levels[prefix+'adaptive']=prefs.daily&&prefs.day!==today()?1:level(prefs[prefix+'adaptive']);
    levels[prefix+'fixed']=level(prefs[prefix+'fixed']);
  }
  let cue=['position','sound'].includes(prefs.cue)?prefs.cue:'dual';
  let pace=[1,2].includes(prefs.pace)?prefs.pace:0;
  const seconds=()=>pace||(adaptive?3:2.5);
  const levelKey=()=>(cue==='dual'?'':cue)+(adaptive?'adaptive':'fixed');
  let adaptive=initial?.adaptive??(prefs.mode!=='fixed');
  let n=initial?.n??levels[levelKey()],i=0,sequence,marks,scores=[],start,interval,demo=false;
  let daily=!!prefs.daily,goal=[5,10,20].includes(prefs.goal)?prefs.goal:0;
  function save(next=n){
    const mode=adaptive?'adaptive':'fixed';
    levels[levelKey()]=next;
    saveLocal(settingsKey,{...levels,day:today(),mode,daily,goal,cue,pace});
  }
  function progress(){
    const total=records.filter(r=>r.id==='nback'&&r.extra?.protocol===2&&!NBack.skipped(r.extra.stats)&&new Date(r.date).toDateString()===today()).length;
    return tr('今天已练 '+total+' 轮','Today · '+total+' rounds')+(goal?' / '+goal:'')+(goal&&total>=goal?' ✓':'');
  }
  function setup(){
    const format=[['adaptive',tr('八格 · 自动调难度','Outer eight · adaptive')],['fixed',tr('九格 · 自选难度','Nine · fixed')]];
    ctx.stage(`<div class="nb-setup">
      <div class="nb-head"><div><div class="nb-today" id="nb-today"></div>
        <h1 id="nb-title"></h1><div id="nb-info"></div></div>
        <img src="assets/nback.svg" alt=""></div>
      <div class="nb-cues" role="group" aria-label="${tr('练习内容','Practice')}">
        ${['position','sound','dual'].map(k=>btn(nbackLabel(k),'cue-'+k,'quiet','aria-pressed="'+(cue===k)+'"')).join('')}
      </div>
      <div class="nb-settings">
        ${field(tr('模式','Mode'),select('nb-mode',format))}
        ${field(tr('回看步数','Lookback'),select('nb-level',[1,2,3,4,5,6,7].map(k=>[k,k+'-back'])))}
        ${field(tr('每步','Step'),select('nb-pace',[[0,''],[2,tr('2 秒','2 s')],[1,tr('1 秒','1 s')]]))}
      </div>
      <small id="nb-level-help"></small>
      <div class="nb-actions">${btn('', 'start','primary')}${btn('▷ '+tr('试听声音','Test sound'),'listen')}${btn(tr('四步带练','Guided demo'),'demo')}</div>
      <details class="sound-check"><summary>${tr('逐个试听 8 种声音','Preview all 8 sounds')}</summary>
        <div>${NBack.sounds.map((_,i)=>btn('▷ '+(i+1),'voice-'+i)).join('')}</div>
      </details>
      <div id="audio-msg" role="status"></div>
      <div class="nb-keys"></div><p id="nb-hint"></p>
      <details><summary>${tr('每日目标与等级设置','Daily goal and level')}</summary>
        <div class="nb-settings">${field(tr('每日目标','Daily goal'),select('nb-goal',[0,5,10,20].map(k=>[k,k?k+tr(' 轮',' rounds'):tr('不限','Off')])))}
          ${check('nb-daily',tr('自动模式每天从 1-back 开始','Reset adaptive level daily'),daily)}</div></details>
      ${otherGuide('nback')}</div>`);
    $('nb-mode').value=adaptive?'adaptive':'fixed';$('nb-level').value=n;$('nb-goal').value=goal;
    $('nb-pace').value=pace;
    function update(){
      $('nb-pace').options[0].textContent=(adaptive?3:2.5)+tr(' 秒',' s');
      const visual=cue!=='sound',audible=cue!=='position';
      format.forEach(([,label],j)=>{
        $('nb-mode').options[j].textContent=visual?label:j?tr('自选难度','Fixed'):tr('自动调难度','Adaptive');
      });
      for(const k of ['position','sound','dual']){
        const b=ctx.el.querySelector('[data-do=cue-'+k+']');
        b.setAttribute('aria-pressed',String(k===cue));
        b.onclick=()=>{
          audio.stop();cue=k;$('nb-level').value=levels[levelKey()];$('audio-msg').textContent='';
          update();save();
        };
      }
      ctx.el.querySelector('[data-do=listen]').hidden=!audible;
      ctx.el.querySelector('.sound-check').hidden=!audible;
      ctx.el.querySelector('[data-do=demo]').hidden=cue!=='dual';
      ctx.el.querySelector('.nb-keys').innerHTML=(visual?'<span><kbd>A</kbd> '+tr('位置相同','Same position')+'</span>':'')+
        (audible?'<span><kbd>L</kbd> '+tr('声音相同','Same sound')+'</span>':'');
      $('nb-hint').textContent=cue==='dual'?tr('两项都相同就都按，都不同就不按。按下即记录，不可撤回。','Mark both if both match, neither if neither does. Each response is final.'):
        tr('相同才按，不同就等下一步。按下即记录，不可撤回。','Press only for a match. Each response is final.');
      n=Number($('nb-level').value);
      $('nb-title').textContent=n+'-back';
      $('nb-level-help').textContent=adaptive?
        tr('下一轮会按这轮的成绩调难度。表现好就多记一步，吃力就少记一步。','Your score sets the next level. A strong round adds one step, a tough one drops one.') :
        tr('每轮都跟 '+n+' 步前比，直到你自己换难度。','Keep comparing with '+n+' back until you change the level.');
      const count=adaptive?20:18,stepSeconds=seconds();
      $('nb-today').textContent=progress();
      $('nb-info').textContent=tr('先记 '+n+' 步，之后每次都跟 '+n+' 步前比。共判断 '+count+' 次。','Remember the first '+n+' cue'+(n===1?'':'s')+', then compare with '+n+' back. '+count+' decisions.');
      ctx.el.querySelector('[data-do="start"]').innerHTML=tr('开始训练','Start round')+' · '+((n+count)*stepSeconds)+' s '+icon('arrow');
    }
    $('nb-pace').onchange=()=>{pace=+$('nb-pace').value;update();save();};
    $('nb-mode').onchange=()=>{adaptive=$('nb-mode').value==='adaptive';$('nb-level').value=levels[levelKey()];update();save();};
    $('nb-level').onchange=()=>{update();save();};
    $('nb-goal').onchange=()=>{goal=Number($('nb-goal').value);update();save();};
    $('nb-daily').onchange=()=>{daily=$('nb-daily').checked;save();};
    update();
    ctx.bind({listen:()=>listen(),...Object.fromEntries(NBack.sounds.map((_,i)=>['voice-'+i,()=>listen(i)])),start:()=>{demo=false;save();load();},demo:()=>{demo=true;load();}});
  }
  function prepareRound(){
    ctx.begin();
    if(demo)return tutorial(0,true);
    interval=seconds()*1000;
    sequence=NBack.generate(ctx.rng,n,adaptive);
    const visual=cue!=='sound',audible=cue!=='position';
    const response=(label,id)=>btn(label,id,'quiet','disabled aria-pressed="false"');
    ctx.stage('<div class="nb-session" data-waiting><div class="stimulus-line">'+chip('0 / '+sequence.length)+
      '<b>'+n+'-back</b><span class="nb-phase">'+tr('先记住','Remember')+'</span>'+btn(tr('退出','Exit'),'nb-leave','quiet')+'</div>'+
      (visual?nbackGrid(-1,adaptive):'<div class="nb-listening">'+tr('听声音','Listen')+'</div>')+
      '<div class="choice-row">'+(visual?response(tr('位置相同','Position')+' <kbd>A</kbd>','pos'):'')+
      (audible?response(tr('声音相同','Sound')+' <kbd>L</kbd>','letter'):'')+'</div></div>');
    const session=ctx.el.querySelector('.nb-session'),grid=session.querySelector('.nb-grid');
    const buttons=[session.querySelector('[data-do="pos"]'),session.querySelector('[data-do="letter"]')];
    function mark(idx){
      const button=buttons[idx];
      if(!button||button.disabled||marks[idx])return;
      marks[idx]=true;
      const step=marks;
      button.setAttribute('aria-pressed','true');
      if(document.documentElement.dataset.touch)button.blur();
      ctx.later(()=>{if(marks===step)button.setAttribute('aria-pressed','false');},110);
    }
    ctx.bind({pos:()=>mark(0),letter:()=>mark(1),'nb-leave':()=>{
      if(session.hasAttribute('data-waiting')||ctx.askExit())navigate('nback',true,{n,adaptive});
    }},e=>{
      const k=e.key.toLowerCase();
      if(k==='a'||k==='l'){mark(k==='a'?0:1);return true;}
    });
    ctx.focus();window.scrollTo(0,0);

    // The player sees the actual board before the first cue. Keep its DOM throughout the round.
    ctx.later(()=>{
      if(!playing||document.hidden)return abort(true);
      ctx.begin();start=ctx.now();
      session.removeAttribute('data-waiting');
      present();
    },2000);

    function present(){
      const board=grid?.getBoundingClientRect();
      if(board&&(board.width<90||board.top< -1||board.bottom>innerHeight+1||board.left< -1||board.right>innerWidth+1)){
        playing=false;
        navigate('nback',true,{n,adaptive});
        message('画面放不下完整网格。请放大窗口或调整屏幕方向后再试，本局未保存。','The grid does not fit. Enlarge the window or rotate your screen. No score was saved.');
        return;
      }
      const warm=i<n,step=sequence[i],tile=grid?.children[step.p];
      session.querySelector('.chip').textContent=(i+1)+' / '+sequence.length;
      session.querySelector('.nb-phase').textContent=warm?tr('先记住','Remember'):tr('请判断','Compare');
      marks=[false,false];
      for(const button of buttons)if(button){
        button.disabled=warm;
        button.setAttribute('aria-pressed','false');
      }
      if(tile){
        const label=tile.getAttribute('aria-label');
        tile.classList.add('on');tile.setAttribute('aria-current','true');
        tile.setAttribute('aria-label',label+tr('，当前刺激',' (current)'));
        ctx.later(()=>{
          tile.classList.remove('on');tile.setAttribute('aria-current','false');
          tile.setAttribute('aria-label',label);
        },Math.min(900,interval*.5));
      }
      if(audible)audio.play(step.l,()=>abort());
      ctx.later(()=>{
        if(!playing)return;
        if(document.hidden)return abort(true);
        if(!warm)scores.push(NBack.trial(sequence,n,i,...marks));
        i++;if(i<sequence.length)present();else finish();
      },interval);
    }
  }
  function tutorial(step=0,waiting=false){
    const pair=[{p:0,l:0},[{p:0,l:2},{p:8,l:0},{p:0,l:0},{p:8,l:2}][step]];
    const expected=NBack.trial(pair,1,1,false,false);
    const explain=[
      tr('位置一样，声音变了。只标记位置。','Same position, different sound. Mark only position.'),
      tr('声音一样，位置变了。只标记声音。','Same sound, different position. Mark only sound.'),
      tr('位置和声音都相同，两个都标记。','Both match. Mark both.'),
      tr('两项都不同，不标记。正式训练时等待下一步。','Neither matches. In training, simply wait for the next turn.')
    ][step];
    let second=false,done=false;
    ctx.stage(`<div class="live nb-demo">
      <div class="strip">${chip(tr('1-back 带练','1-back demo')+' · '+(step+1)+' / 4')}${btn(tr('返回设置','Settings'),'return','link')}</div>
      <h2 id="demo-text" role="status">${tr('先记住这个位置和声音','Remember this position and sound')}</h2>
      <div id="demo-cue">${nbackGrid(pair[0].p,true)}</div>
      <div class="choice-row">${btn(tr('位置相同','Position')+' <kbd>A</kbd>','pos','quiet','aria-pressed="false" disabled')}${btn(tr('声音相同','Sound')+' <kbd>L</kbd>','letter','quiet','aria-pressed="false" disabled')}</div>
      <div class="nb-actions">${btn(tr('重播这一对','Replay pair'),'replay','quiet','disabled')}${btn(tr('确认判断','Check'),'confirm','primary','disabled')}</div>
      <small>${tr('不计分 · 都不同就不选，直接确认。','Unscored · If neither matches, check with no buttons selected.')}</small></div>`);
    const button=k=>ctx.el.querySelector('[data-do="'+k+'"]');
    const toggle=k=>{if(second&&!done)button(k).setAttribute('aria-pressed',button(k).getAttribute('aria-pressed')!=='true');};
    function checkAnswer(){
      if(done){
        if(step<3)tutorial(step+1);else navigate('nback',true,{n,adaptive,auto:true});
        return;
      }
      if(!second)return;
      const correct=(button('pos').getAttribute('aria-pressed')==='true')===expected.p&&
        (button('letter').getAttribute('aria-pressed')==='true')===expected.l;
      $('demo-text').textContent=(correct?tr('答对了！','Correct! '):tr('再试试。','Try again. '))+explain;
      if(correct){
        done=true;button('pos').disabled=button('letter').disabled=true;
        button('confirm').textContent=step===3?tr('开始正式训练','Start training'):tr('下一组','Next pair');
      }
    }
    ctx.bind({'return':()=>navigate('nback',true,{n,adaptive}),pos:()=>toggle('pos'),letter:()=>toggle('letter'),confirm:checkAnswer,replay:()=>tutorial(step)},e=>{
      const k=e.key.toLowerCase();if(k==='a'||k==='l'){toggle(k==='a'?'pos':'letter');return true;}
    });
    ctx.focus();ctx.el.querySelector('.nb-demo').scrollIntoView({block:'center'});
    if(waiting){
      $('demo-text').textContent=tr('看两次闪格，听两次声音，再判断哪里相同。','Watch and listen twice, then mark the matches.');
      $('demo-cue').innerHTML=nbackGrid(-1,true);
      button('replay').disabled=false;
      button('replay').textContent=tr('播放第一对','Play first pair');
      button('confirm').hidden=true;
      return;
    }
    audio.play(pair[0].l,()=>abort());
    ctx.later(()=>{$('demo-cue').innerHTML=nbackGrid(-1,true);},950);
    ctx.later(()=>{
      if(!playing)return;
      $('demo-cue').innerHTML=nbackGrid(pair[1].p,true);
      $('demo-text').textContent=tr('和刚才相比，哪一项相同？','What matches the previous cue?');
      audio.play(pair[1].l,()=>abort());second=true;
      for(const k of ['pos','letter','replay','confirm'])button(k).disabled=false;
    },1650);
  }
  async function finish(){
    playing=false;
    const stats=NBack.score(scores,cue),value=NBack.value(stats),next=adaptive?nextN(n,stats):n;
    const skipped=NBack.skipped(stats);
    const extra={protocol:2,stats,n,adaptive,cue,pace,sequence,trials:scores};
    const change=next>n?tr('升一级','Level up'):next<n?tr('降一级','Level down'):tr('保持等级','Same level');
    const headline=skipped?tr('未命中 · 本轮没有按键，不计入今日目标。','No responses. This round does not count towards your goal.'):
      tr('平衡正确率 ','Balanced accuracy ')+value+'%';
    save(next);
    const result=await ctx.finish({mode:NBack.mode(n,adaptive,stats,cue,pace),value,display:skipped?'0 / '+stats.reduce((sum,s)=>sum+s.targets,0):value+'%',duration:ctx.now()-start,extra},
      '<div class="nb-result"><div class="nb-score">'+headline+'</div>'+
      '<div class="nb-today" id="nb-summary"></div>'+nbackReview(extra)+
      (next!==n?btn(tr('再练 ','Repeat ')+n+'-back','repeat-n','link'):'')+'</div>',
      btn(tr('下一轮 · ','Next · ')+next+'-back','next-n','primary'));
    if(!result)return;
    $('nb-summary').textContent=change+' · '+progress();
    const again=level=>navigate('nback',false,{adaptive,n:level,auto:true});
    ctx.bind({'next-n':()=>again(next),'repeat-n':()=>again(n)});
  }
  setup();
  if(initial?.auto)ctx.el.querySelector('[data-do="start"]').click();
};

function nbackReview(x){
  const stats=Array.isArray(x)?x:x.stats;
  const visual=x.cue!=='sound',audible=x.cue!=='position';
  const names=[visual&&tr('位置','Position'),audible&&tr('声音','Sound')].filter(Boolean);
  if(!Array.isArray(stats)||stats.length!==names.length)return '';
  const table=gridTable([tr('通道','Cue'),tr('命中','Hits'),tr('漏按','Missed'),tr('误按','False'),tr('平衡正确率','Balanced')],
    stats.map((s,i)=>[names[i],esc(s.hits??'—')+' / '+esc(s.targets??'—'),s.targets==null||s.hits==null?'—':s.targets-s.hits,esc(s.falseAlarms??'—'),cardRate(s.balanced)]));
  if(!Array.isArray(x.trials))return table;
  const wrong=x.trials.filter(r=>visual&&r.p!==r.mp||audible&&r.l!==r.ml);
  const errors=wrong.map(r=>{
    const mistake=(same,marked,label)=>same===marked?'':label+(same?tr('漏按',' missed'):tr('误按',' false alarm'));
    const reason=[visual&&mistake(r.p,r.mp,names[0]),audible&&mistake(r.l,r.ml,names[names.length-1])].filter(Boolean).join(' · ');
    const pair=[r.index-x.n,r.index].map(i=>{
      const cue=x.sequence[i];
      const label=tr('第 '+(i+1)+' 步','Step '+(i+1));
      return '<div>'+(visual?nbackGrid(cue.p,x.adaptive):'')+(audible?
        '<button class="button quiet" data-nb-play="'+cue.l+'">▷ '+label+'</button>':label)+'</div>';
    }).join('');
    return '<details><summary>'+tr('第 '+(r.index+1)+' 步','Step '+(r.index+1))+' · '+reason+'</summary><div class="nb-pair">'+pair+'</div><small role="status"></small></details>';
  }).join('');
  const note=NBack.skipped(stats)?'<p>'+tr('没有按键。分项平衡正确率包含正确跳过的判断，命中数为零。','No responses. Balanced scores include correct skips. There were no hits.')+'</p>':'';
  return '<div class="nb-metrics">'+table+'</div>'+note+(errors?section(tr('回看错步','Review errors')+' · '+wrong.length,
    '<div class="nb-review"><p>'+tr('左边是前 '+x.n+' 步，右边是当时的提示。','Left: '+x.n+' steps earlier. Right: current cue.')+'</p>'+errors+'</div>'):
    '<p class="good">'+tr('每一步都判断正确。','All decisions were correct.')+'</p>');
}

let reviewAudio=null;
function stopNBackReview(){
  reviewAudio?.dispose();reviewAudio=null;
}
