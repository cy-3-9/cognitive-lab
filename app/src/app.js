'use strict';
const $=id=>document.getElementById(id);
const games=LAB_DATA.games;
const byId=id=>games.find(g=>g.id===id);
const esc=s=>String(s).replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]));
let lang='zh', records=[];
const tr=(zh,en)=>lang==='zh'?zh:en;
const t=arr=>tr(...arr);
const repo='https://github.com/cy-3-9/cognitive-lab';
const paths={
  arrow:'M4 12h16m-6-6 6 6-6 6', back:'M20 12H4m6 6-6-6 6-6',
  go:'M5 19 19 5M6 5h13v13',
  clock:'M12 6v6l4 2M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0',
  globe:'M2 12h20M12 2C6 7 6 17 12 22 18 17 18 7 12 2M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0',
  star:'M12 1v22M1 12h22M4 4l16 16M4 20 20 4',
  export:'M12 2v13m-5-5 5 5 5-5M3 15v6h18v-6'
};
const icon=(id,size=18)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[id]}"/></svg>`;
const brand=`<svg viewBox="0 0 44 44" width="37" height="37" aria-hidden="true"><g transform="translate(22 22)" fill="currentColor">${Array.from({length:8},(_,i)=>`<path transform="rotate(${i*45})" d="M0 -2Q-10 -12 -4 -19Q0 -23 4 -19Q10 -12 0 -2"/>`).join('')}</g></svg>`;
const github=`<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 .7a11.5 11.5 0 0 0-3.64 22.4c.57.1.78-.25.78-.55v-2.16c-3.2.7-3.86-1.36-3.86-1.36-.52-1.34-1.28-1.69-1.28-1.69-1.04-.71.08-.7.08-.7 1.16.08 1.76 1.18 1.76 1.18 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.3-5.23-1.28-5.23-5.69 0-1.25.45-2.28 1.18-3.08-.12-.29-.51-1.46.11-3.04 0 0 .97-.31 3.17 1.17a11 11 0 0 1 5.76 0c2.2-1.48 3.17-1.17 3.17-1.17.62 1.58.23 2.75.11 3.04a4.45 4.45 0 0 1 1.18 3.08c0 4.42-2.7 5.39-5.26 5.68.42.36.78 1.06.78 2.14v3.18c0 .3.21.66.79.55A11.5 11.5 0 0 0 12 .7"/></svg>`;
let page='', filter='all', active=false, dispose=()=>{}, keyboard=null, archiveFilter='', archiveQuery='', archivePage=0;
const link=(dest,name,css='')=>`<button class="${css}" data-page="${dest}">${name}</button>`;
const projectLink=()=>`<a href="${repo}" target="_blank" rel="noopener">${tr('GitHub 开源项目','Open source on GitHub')} <span aria-hidden="true">↗</span></a>`;
function chromeBar(){
  document.documentElement.lang=tr('zh-CN','en');
  document.title=tr('认知实验室','Cognitive Lab')+' · '+(byId(page)?t(byId(page).title):APP_VERSION);
  $('sidebar').innerHTML=link('home',brand+'<b>'+tr('认知实验室','Cognitive Lab')+'</b><em>'+APP_VERSION+'</em>','brand')+
    '<nav>'+[['home',tr('实验大厅','Explore')],['history',tr('我的档案','My archive')],['about',tr('关于','About')]].map(([k,v])=>link(k,v,page===k?'selected':'')).join('')+'</nav>'+
    `<div class="tools"><label class="theme-select" title="${tr('切换主题','Theme')}">
      <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 0 0 18Z" fill="currentColor"/></svg>
      <select id="theme" aria-label="${tr('主题','Theme')}"><option value="dark">${tr('暗色','Dark')}</option><option value="light">${tr('浅色','Light')}</option><option value="system">${tr('跟随系统','System')}</option></select></label><button id="language" aria-label="${tr('切换为英文 EN','Switch to Chinese 中文')}">${icon('globe',17)} ${tr('EN','中文')}</button><a aria-label="GitHub" href="${repo}" target="_blank" rel="noopener">${github}</a></div>`;
  Theme.mount();
  $('language').onclick=()=>{
    if(active&&!exitOK())return;
    lang=tr('en','zh');ArchiveStore.language();navigate(page,true,null,'language');
  };
  $('footer').innerHTML='<span>© 2026 '+tr('涧微 · 认知实验室','Cognitive Lab')+' &nbsp; / &nbsp; MIT</span><span>'+projectLink()+' · '+tr('记录保存在本机','Saved on this device')+'</span>';
}
const exitOK=()=>confirm(tr('离开会结束本轮，未保存的内容会丢失。继续吗？','Leave this round and discard unsaved work?'));
function navigate(to,force=false,initial=null,menuControl=null){
  if(active&&!force&&!exitOK())return;
  const previousY=scrollY;
  Navigation.visit(to);
  stopNBackReview();dispose();active=false;keyboard=null;
  ArchiveStore.refresh();
  page=to;chromeBar();
  $('main').className=byId(to)?'experiment':'';
  let target;
  if(to==='history')target=historyPage(initial?.record);else if(to==='about')about();else if(byId(to))play(byId(to),initial);else home();
  Navigation.reset(menuControl,previousY);
  if(target){
    target.querySelector('summary').focus({preventScroll:true});
    target.scrollIntoView({block:'start'});
  }
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button[data-nb-play]');
  if(!b)return;
  const status=b.closest('details').querySelector('[role="status"]');
  status.textContent='';
  if(reviewAudio==null)reviewAudio=nbackAudio();
  reviewAudio.play(Number(b.dataset.nbPlay),()=>{status.textContent=tr('无法回放，请检查声音。','Could not play the sound.');});
});

document.addEventListener('click',e=>{const a=e.target.closest('[data-page]');if(a)Navigation.go(a.dataset.page,a.closest('#sidebar')!==null);});
document.addEventListener('keydown',e=>{
  if(!keyboard||e.repeat||e.ctrlKey||e.altKey||e.metaKey||/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return;
  if(keyboard(e))e.preventDefault();
});
window.addEventListener('beforeunload',e=>{if(ArchiveStore.inFlight||(active&&!$('stage')?.hasAttribute('data-saved'))){e.preventDefault();e.returnValue='';}});
function home(){
  $('main').innerHTML=`
    <section class="hero">
      <div class="hero-art"></div>
      <div class="hero-copy">
        <div class="eyebrow"><i></i> ${tr('精选实验','FEATURED')}<span>/</span> LAB 01</div>
        <h1>${tr('规则切换','Rule Switch')}</h1>
        <p>${tr('从每一次对错中猜出扑克牌的分类规则。<br>当规则悄悄改变，你会在第几张牌发现？','Discover a hidden rule from the cards.<br>How soon will you notice when it changes?')}</p>
        <div class="skills">${t(LAB_DATA.skills.cards)}</div><div class="hero-cta">${link('cards',tr('开始实验','Start experiment')+icon('arrow',20),'button primary')}</div>
      </div>
    </section>
    <section><div class="section-bar"><h2>${tr('更多实验','More experiments')}</h2><div id="filters"></div></div><div id="gallery"></div></section>`;
  drawGallery();
}
function drawGallery(){
  const fs={all:COPY('全部','All'),...LAB_DATA.groups};
  $('filters').innerHTML=Object.keys(fs).map(k=>`<button data-filter="${k}" aria-pressed="${k===filter}">${t(fs[k])}</button>`).join('');
  $('filters').querySelectorAll('button').forEach(b=>b.onclick=()=>{filter=b.dataset.filter;drawGallery();});
  $('gallery').innerHTML=games.slice(1).filter(g=>filter==='all'||g.group===filter).map(g=>link(g.id,`
    <div class="art ${g.id}"><span>LAB ${g.n}</span><img src="assets/${g.id}.svg" alt=""></div>
    <div class="summary"><div class="row"><h3>${t(g.title)}</h3>${icon('go',20)}</div><p>${t(g.desc)}</p><div class="row"><span class="skills">${t(LAB_DATA.skills[g.id])}</span></div></div>`,'tile')).join('');
}
function visibilityHistory(started,ended,fallback){
  let entries=[];
  try{entries=performance.getEntriesByType('visibility-state');}catch{}
  if(!entries.length)return fallback;
  const out=[];let hidden=null;
  for(const entry of entries){
    if(entry.startTime>ended)break;
    if(entry.name==='hidden'){if(hidden==null)hidden=entry.startTime;}
    else if(entry.name==='visible'&&hidden!=null){
      if(entry.startTime>=started)out.push({hiddenAt:Math.max(0,Math.round(hidden-started)),visibleAt:Math.max(0,Math.round(entry.startTime-started))});
      hidden=null;
    }
  }
  if(hidden!=null&&hidden<ended)out.push({hiddenAt:Math.max(0,Math.round(hidden-started)),visibleAt:null});
  return out;
}
// Older mobile browsers use the visible height when small viewport units are unavailable.
if(!CSS.supports('height','1svh')){
  const measure=()=>document.documentElement.style.setProperty('--vh',window.innerHeight/100+'px');
  measure();
  window.addEventListener('resize',measure);
}

function play(g,initial){
  const tasks=new Set(),endFns=[],rng=Random.create(Random.newSeed()),fallbackVisibility=[];
  let started=performance.now(),pausedMs=0;
  let hiddenAt=null;
  const onVisibility=()=>{
    if(!active)return;
    const now=performance.now();
    if(document.hidden){if(hiddenAt==null)hiddenAt=now;}
    else if(hiddenAt!=null){fallbackVisibility.push({hiddenAt:Math.round(hiddenAt-started),visibleAt:Math.round(now-started)});hiddenAt=null;}
  };
  document.addEventListener('visibilitychange',onVisibility);
  dispose=()=>{
    delete document.body.dataset.round;
    document.body.classList.remove('live-view');
    document.removeEventListener('visibilitychange',onVisibility);
    for(const h of tasks){clearTimeout(h);clearInterval(h);}
    tasks.clear();keyboard=null;
    endFns.splice(0).forEach(f=>f());
  };
  $('main').innerHTML=link('home',icon('back')+tr('实验大厅','Explore'),'back')+
    `<section class="lab"><div class="labtop"><span>LAB ${g.n}</span><b>${t(g.title)}</b></div><div id="stage" tabindex="-1"></div></section>`;
  const el=$('stage');
  let done=false,setupY=null;
  const ctx={el,rng,
    now:()=>performance.now()-pausedMs,
    confirmPaused(message){
      const before=performance.now(),accepted=confirm(message);
      pausedMs+=performance.now()-before;
      return accepted;
    },
    askExit(){
      return ctx.confirmPaused(tr('退出本局并返回设置？这局的进度不会保存。','Exit to settings? Progress in this round will be lost.'));
    },
    backToSetup(options){
      navigate(g.id,true,options);
      if(setupY!==null)window.scrollTo(0,setupY);
    },
    exit:()=>{if(ctx.askExit())ctx.backToSetup();},
    begin(){Navigation.round();started=performance.now();active=true;hiddenAt=document.hidden?started:null;fallbackVisibility.length=0;},
    later(fn,ms){
      const at=ctx.now()+ms,paused=pausedMs;
      const h=setTimeout(()=>{
        tasks.delete(h);
        const left=at-ctx.now();
        if(paused!==pausedMs&&left>1)ctx.later(fn,left);
        else fn();
      },ms);
      tasks.add(h);
    },
    repeat(fn,ms){tasks.add(setInterval(fn,ms));},
    cleanup(fn){endFns.push(fn);},
    focus(){el.focus({preventScroll:true});},
    stage(s){
      keyboard=null;
      const exit=active&&(['logic','recall','story'].includes(g.id)||g.id==='cards'&&!s.includes('class="live sorting'));
      const entering=exit&&setupY===null&&(g.id==='logic'||g.id==='story');
      if(entering)setupY=scrollY;
      el.innerHTML=(exit?'<div class="round-nav">'+btn(icon('back')+tr('退出本局','Exit round'),'exit-round','link')+'</div>':'')+s;
      $('main').classList.toggle('setup-view',!!el.querySelector('.config,.nb-setup,.stroop-setup'));
      // Keep the in-game layout independent of CSS :has() support.
      document.body.classList.toggle('live-view',!!el.querySelector('.live'));
      if(exit||el.querySelector('.live,.nb-session,.stroop-live'))document.body.dataset.round=g.id;
      else delete document.body.dataset.round;
      if(exit)el.querySelector('[data-do=exit-round]').onclick=()=>ctx.exit();
      if(entering){ctx.focus();window.scrollTo(0,0);}
    },
    bind(map,keyHandler=null){
      el.querySelectorAll('[data-do]').forEach(b=>{if(map[b.dataset.do])b.onclick=map[b.dataset.do];});
      keyboard=keyHandler;
    },
    show(html,options){
      const helper={
        cards:tr('A 算 1，J、Q、K 算 11、12、13。1–6 是小牌，J、Q、K 是花牌。可用 ← → 出牌。「我的猜测」随时可改。','A is 1. J, Q, K are 11, 12, 13. Low is 1–6. Face cards are J, Q, K. Use ← → to sort and optionally record a guess.'),
        nback:tr('1-back 比上一轮，2-back 比上上轮。可用 A 和 L 键，按下即记录。','1-back compares with the last turn, 2-back with two turns ago. Use A and L. Each press counts immediately.')
      };
      el.innerHTML=`<div class="intro-art ${g.id}"><img alt="" src="assets/${g.id}.svg"></div><h1>${options.title}</h1><p>${options.info}</p>${helper[g.id]?'<p class="muted">'+helper[g.id]+'</p>':''}${html}<div>${btn(options.action+icon('arrow'),'start','primary')}</div>`;
      $('main').classList.add('setup-view');
      el.insertAdjacentHTML('beforeend',otherGuide(g.id));
      ctx.bind({start(){ctx.begin();options.start();}});
    },
    async finish(entry,html,again){
      if(done)return;
      if(hiddenAt!=null){fallbackVisibility.push({hiddenAt:Math.round(hiddenAt-started),visibleAt:null});hiddenAt=null;}
      const visibility=visibilityHistory(started,performance.now(),fallbackVisibility),session=entry.extra?.session;
      done=true;dispose();active=false;
      const record={...entry,id:g.id,date:Date.now(),meta:{appVersion:APP_VERSION,seed:session?session.seed??null:rng.seed,visibility}};
      ArchiveStore.refresh();
      if(record.localTable&&!visibility.length&&record.extra.input!=='mixed'){
        record.extra.recent=recentTable(record.mode,record.extra.input);
      }
      if(typeof html==='function')html=html();
      el.inert=true;
      const writable=await ArchiveStore.append(record);
      if(!el.isConnected)return;
      el.inert=false;
      $('main').classList.add('has-result');
      archiveFilter=g.id+'/'+entry.mode;archivePage=0;archiveQuery='';
      const warning=visibility.length?'<div class="mini-note">'+tr('本局曾切到后台，计时可能受影响。','This session included background time. Interpret timing with caution.')+'</div>':'';
      const settings=['schulte','stroop','nback'].includes(g.id)||session;
      const primary=again||link(g.id,tr('再来一次','Try again'),'button primary');
      const saved=writable?tr('已保存到本机浏览器','Saved in this browser'):tr('保存失败，请在离开前导出档案。','Save failed. Export your records before leaving.');
      el.innerHTML=`<div class="result"><h2>${tr('本轮回顾','Your results')}</h2>${html}${warning}
        <div class="result-footer"><small class="save-status${writable?'':' wrong'}">${saved}</small>
          <div class="result-actions">${primary}${settings?link(g.id,tr('调整设置','Settings'),'button quiet'):''}${link('history',tr('查看战绩','History'),'button quiet')}</div>
          ${link('home',icon('back',16)+tr('返回大厅','Home'),'button link result-home')}
        </div></div>`;
      if(writable)el.querySelector('.result-actions [data-page=history]').onclick=e=>{
        e.stopPropagation();
        navigate('history',false,{record});
      };
      ctx.focus();window.scrollTo(0,0);
      return {writable};
    }
  };
  GAME[g.id](ctx,initial);
}
function cardLog(rows){
  return '<ol class="card-log">'+rows.map((r,i)=>{
    const rule=t(LAB_DATA.rules[r.actual][0]);
    const guess=r.guess==null?'':tr('猜测 ','Guess ')+t(LAB_DATA.rules[r.guess][0]);
    return '<li><b class="'+(r.correct?'good':'wrong')+'">'+(r.correct?'✓ ':'× ')+LAB_DATA.suits[r.c.suit]+LAB_DATA.ranks[r.c.rank-1]+' <span class="log-direction">'+(r.left?'←':'→')+'</span></b> '+rule+
      (i&&rows[i-1].actual!==r.actual?chip(tr('切换','Switch')):'')+
      (r.flipped?chip(tr('反馈反转','Reversed')):'')+' <small>'+guess+'</small></li>';
  }).join('')+'</ol>';
}
function modeName(r){
  const v=r.mode;
  if(r.id==='schulte')return r.extra?.config?tableName(r.extra.config):tr('旧版 ','Legacy ')+v+' × '+v;
  if(r.extra?.session)return cardName(r.extra.session);
  if(r.id==='nback'&&r.extra?.protocol===2)return nbackLabel(r.extra.cue)+' · '+r.extra.n+'-back · '+(r.extra.pace||(r.extra.adaptive?3:2.5))+' s · '+(r.extra.cue==='sound'?r.extra.adaptive?tr('自动升降','Adaptive'):tr('固定等级','Fixed'):r.extra.adaptive?tr('外圈八格','Outer eight'):tr('九格固定','Fixed nine'))+(v.endsWith('-skipped')?tr(' · 无作答',' · No responses'):'');
  if(r.id==='stroop'&&[2,3].includes(r.extra?.format))return stroopName(r.extra,r.mode.split('-')[0]);
  if(r.id==='story'&&r.extra?.format===2)return (r.extra.level===undefined?'':storyLevel(r.extra.level)+' · ')+r.extra.prompts.length+tr(' 个词',' words');
  if(r.id==='recall'&&r.extra?.format===2)return (v.startsWith('zh')?tr('中文','Chinese'):tr('英文','English'))+' · '+r.extra.study.length+tr(' 词',' words');
  if(v==='v12')return tr('早期记录','Earlier session');
  const names={
    guided:tr('带练','Guided'),classic:tr('经典','Classic'),expert:tr('挑战','Challenge'),'expert-noise':tr('挑战 · 干扰','Challenge · noise'),
    increasing:tr('递增','Increasing'),sum:tr('求和','Sum'),even:tr('偶数','Even'),
    steps:tr('等差','Equal steps'),'even-increasing':tr('偶数递增','Increasing evens'),
    story:tr('3 个词','3 words'),'story-single':tr('1 个词','1 word')
  };
  return names[v]||v.replace('visual',tr('视觉','visual')).replace('audio',tr('听觉','audio')).replace('both',tr('视听','both')).replace('fallback',tr('备用视觉','fallback')).replace('zh',tr('中文','Chinese')).replace('en',tr('英文','English')).replace('-steps',tr(' · 三步练习',' · Three steps')).replace('-timed',tr(' · 五色计时',' · Five timed')).replace('-mix6',tr(' · 六色混合',' · Six mixed')).replace('-six',tr(' · 六色冲突',' · Six inks')).replace('-outer',tr(' · 外圈',' · Outer eight'));
}
function about(){
  $('main').innerHTML=`<section class="document about-page"><h1>${tr('关于认知实验室','About Cognitive Lab')}</h1>
    <p>${tr('一张牌，刚才放左边还对，怎么下一张就错了？认知实验室从这个小问题开始。现在有七种玩法，你可以试试自己什么时候会分心、记错，或突然换个思路。','Why did sorting a card to the left work a moment ago and fail now? That question started Cognitive Lab. These seven games let you explore how you focus, remember and change your mind.')}</p>
    <h2>${tr('今天想练什么？','What would you like to practice?')}</h2>
    ${games.map(g=>`<details><summary><b>${t(g.title)}</b><span>${t(LAB_DATA.skills[g.id])}</span></summary>
      <p>${t(g.benefit)}</p><p>${t(g.science)}</p>${link(g.id,tr('试一局','Try it')+icon('arrow'),'back')}</details>`).join('')}
    <h2>${tr('想看看自己有没有进步？','Curious about your progress?')}</h2>
    <p>${tr('在「我的档案」里选同一种玩法和难度。比如练舒尔特表时，看看用时短了几秒，误点有没有变多。偶尔一局手快，多玩几次就知道能不能稳住。','Compare rounds with the same settings in My archive. In Schulte, for example, see whether a faster time came with more misses. A few rounds will tell you more than a personal best.')}</p>
    ${link('history',tr('打开我的档案','Open my archive')+icon('arrow'),'back')}
    <h2>${projectLink()}</h2>
    <p>${tr('认知实验室免费开源，无需注册。实验记录和故事保存在当前浏览器中。想长期保留记录，请勿使用无痕模式。更换设备或清理网站数据前，记得在「我的档案」中导出备份。','Cognitive Lab is free and open source. No account needed. Your records and stories stay in this browser. Avoid private browsing if you want to keep them. Before switching devices or clearing site data, export a backup from My archive.')}</p>
  </section>`;
}
ArchiveStore.start();
navigate('home');
