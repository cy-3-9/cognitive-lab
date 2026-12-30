'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),http=require('node:http');
const {chromium,firefox,webkit}=require('playwright');
const type={chromium,firefox,webkit}[process.env.BROWSER||'chromium'];
const url=require('node:url').pathToFileURL(path.join(process.cwd(),'index.html')).href;
async function serveApp(missing=()=>false){
 const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.wav':'audio/wav'};
 let audioGate,release;
 const server=http.createServer(async(req,res)=>{
  const root=process.cwd()+path.sep,file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);
  if(missing(file)){res.writeHead(404,{'Cache-Control':'no-store'});res.end();return;}
  if(!file.startsWith(root)){res.writeHead(403);res.end();return;}
  if(audioGate&&file.endsWith('.wav'))await audioGate;
  if(res.destroyed)return;
  fs.readFile(file,(err,data)=>{
   if(err){res.writeHead(404);res.end();return;}
   res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(data);
  });
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 // Hold real audio responses until the test releases them, even when
 // the media engine bypasses Playwright's request interception.
 server.holdAudio=()=>{audioGate=new Promise(resolve=>{release=resolve;});};
 server.releaseAudio=()=>{release?.();audioGate=release=null;};
 return server;
}
// Simulate missing layout features, independently of the Playwright engine version.
async function compactBrowser(browser){
 const server=await serveApp(),p=await browser.newPage({viewport:{width:375,height:620},hasTouch:true});
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.setDefaultTimeout(12000);
 try{
  await p.addInitScript(()=>{
   const supports=CSS.supports.bind(CSS);
   CSS.supports=(...args)=>!/:has|[sd]vh|cqw|container-type|aspect-ratio/.test(args.join(' '))&&supports(...args);
   delete Array.prototype.at;
   delete window.structuredClone;
  });
  await p.route('**/*.css*',route=>{
   const name=path.basename(new URL(route.request().url()).pathname);
   const body=fs.readFileSync(name,'utf8').replaceAll(':has(',':unknown-has(')
    .replace(/[sd]vh\b/g,'novh').replaceAll('cqw','nocqw').replaceAll('container-type','no-container-type')
    .replaceAll('aspect-ratio','no-aspect-ratio');
   return route.fulfill({contentType:'text/css',body});
  });
  const tap=id=>p.tap('[data-do="'+id+'"]');
  const open=async id=>{
   await p.goto('http://127.0.0.1:'+server.address().port+'/index.html');
   await p.tap('main [data-page="'+id+'"]');
  };
  const activeLayout=async()=>{
   for(const s of ['footer','.labtop','.back','#menu-handle'])assert.equal(await p.isVisible(s),false,s);
  };
  const square=async(sel,min)=>{
   await p.waitForFunction(({sel,min})=>{
    const el=document.querySelector(sel);
    if(!el)return false;
    const r=el.getBoundingClientRect();
    return r.width>=min&&Math.abs(r.width-r.height)<2&&r.left>=-1&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1;
   },{sel,min});
  };
  for(const n of [5,10]){
   await open('schulte');
   await p.selectOption('#schulte-size',String(n));
   await tap('start');
   await square('#table-board',350);await activeLayout();
   await p.tap('#table-board button[data-v="1"]');
   assert.equal(await p.textContent('#progress'),'2 / '+n*n);
   await p.setViewportSize({width:844,height:390});await square('#table-board',320);
   await p.setViewportSize({width:820,height:1180});await square('#table-board',750);
   await p.setViewportSize({width:375,height:620});await square('#table-board',350);
   await tap('leave');await tap('confirm-table');
   await p.waitForSelector('#schulte-size');
   assert.ok(await p.isVisible('.labtop'));
  }
  await open('recall');await tap('start');await p.waitForSelector('.recall-live');await activeLayout();
  assert.ok((await p.locator('#stage').boundingBox()).height>=619);
  await open('cards');await tap('quick0');await p.waitForSelector('.lab-card');await activeLayout();
  assert.ok(await p.locator('.lab-card b').evaluate(el=>parseFloat(getComputedStyle(el).fontSize)>38));
  await open('nback');await tap('cue-position');await tap('start');await square('.nb-session .nb-grid',290);
  for(const id of ['stroop','logic','story']){
   await open(id);await tap('start');await p.waitForSelector('.stroop-live,.round-nav');
   assert.equal(await p.isVisible('#menu-handle'),false);
  }
  assert.deepEqual(errors,[]);
  console.log('PASS reduced CSS and JS features, Schulte rotation, in-round layout across seven activities');
 }finally{await p.close();server.close();}
}
async function roundNavigation(browser){
 const p=await browser.newPage({hasTouch:true,viewport:{width:740,height:360}});
 try{
  await p.goto(url);
  for(const id of ['logic','story']){
   await p.click('main [data-page='+id+']');
   const start=p.locator('#stage [data-do=start]');
   await start.evaluate(b=>b.scrollIntoView({block:'center'}));
   const setupY=await p.evaluate(()=>scrollY);assert.ok(setupY>0);
   await start.tap();
   await p.waitForFunction(()=>scrollY===0);
   for(const sel of ['.round-nav',id==='story'?'#prompts':'#logic-hint']){
    const box=await p.locator(sel).boundingBox();
    assert.ok(box.y>=0&&box.y+box.height<=360,sel);
   }
   if(id==='logic'){
    p.once('dialog',d=>d.accept());await p.tap('[data-do=exit-round]');
    assert.ok(Math.abs(await p.evaluate(()=>scrollY)-setupY)<2);
    await p.tap('main>.back');await p.waitForSelector('#gallery');
   }
  }
  await p.fill('textarea','Original story');
  await p.click('[data-do=save]');
  await p.waitForSelector('.result');
  // Simulate another tab saving a full page of newer records with the same settings.
  await p.evaluate(()=>{
   const r=records[0];
   const newer=Array.from({length:51},(_,i)=>({...r,date:r.date+51-i,extra:{...r.extra,story:'Another story'}}));
   localStorage.setItem('cognitive-lab-v2',JSON.stringify({records:[...newer,r]}));
  });
  await p.tap('.result-actions [data-page=history]');
  const open=p.locator('#record-list>details[open]');
  await open.waitFor();
  assert.equal(await open.count(),1);
  assert.match(await open.innerText(),/Original story/);
  const box=await open.locator(':scope > summary').boundingBox();
  assert.ok(box.y>=-1&&box.y+box.height<=360);
  await p.click('#menu-handle');await p.click('#sidebar [data-page=history]');
  await p.waitForFunction(()=>scrollY===0);
  assert.equal(await open.count(),0);
  console.log('PASS landscape round entry and exact result link across archive pages');
 }finally{await p.close();}
}
async function noNbackLetters(p){
 const cells=await p.locator('.nb-grid span').allTextContents();
 assert.ok(cells.every(text=>!text.trim()),'N-Back grids must never reveal letters: '+JSON.stringify(cells));
}
async function smallControls(p,selector){
 return p.evaluate(selector=>[...document.querySelectorAll(selector)].filter(el=>{
  const s=getComputedStyle(el),r=el.getBoundingClientRect();return s.display!=='none'&&s.visibility!=='hidden'&&r.width>0&&r.height>0;
 }).map(el=>{const r=el.getBoundingClientRect();return {name:(el.textContent||el.id).trim().replace(/\s+/g,' ').slice(0,50),width:r.width,height:r.height};}).filter(x=>x.width<44||x.height<44),selector);
}
(async()=>{
 const launchOptions={headless:true};
 if(process.env.CHROME_PATH)launchOptions.executablePath=process.env.CHROME_PATH;
 const browser=await type.launch(launchOptions);
 try{
  await compactBrowser(browser);
  await roundNavigation(browser);
  for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
   const p=await browser.newPage({viewport});await p.goto(url);
   for(let i=0;i<2;i++){
    const visible=(await p.locator('#language').innerText()).trim();
    const label=await p.locator('#language').getAttribute('aria-label');
    assert.ok(label.includes(visible),'language accessible name must include '+visible);
    await p.locator('#language').click();
   }
   await p.close();
  }
  console.log('PASS language button accessible names');
  for(const width of [320,1280]){
   const p=await browser.newPage({viewport:{width,height:800}});await p.goto(url);
   for(const [name,note,intro] of [
    ['GitHub 开源项目','记录保存在本机','认知实验室免费开源'],
    ['Open source on GitHub','Saved on this device','Cognitive Lab is free and open source']
   ]){
    await p.click('nav [data-page="about"]');
    const about=p.locator('.about-page h2 a');
    for(const a of [about,p.locator('#footer a')]){
     assert.equal(await a.textContent(),name+' ↗');
     assert.equal(await a.getAttribute('href'),'https://github.com/cy-3-9/cognitive-lab');
     assert.equal(await a.getAttribute('target'),'_blank');
     assert.equal(await a.getAttribute('rel'),'noopener');
    }
    assert.equal(await p.locator('#footer > span:last-child').textContent(),name+' ↗ · '+note);
    assert.ok((await p.locator('.about-page').innerText()).includes(intro));
    assert.match(await p.locator('.about-page').innerText(),/请勿使用无痕模式|Avoid private browsing/);
    assert.doesNotMatch(await p.locator('body').innerText(),/普通模式|普通浏览模式|离线也能玩|离线可玩|play offline/i);
    assert.ok(await p.isVisible('#sidebar'));
    // Measure in CSS layout pixels, avoiding fractional compositor coordinates.
    const height=await about.evaluate(el=>el.offsetHeight);
    assert.ok(height>=44,'About link hit area: '+height+'px at width '+width);
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await p.goBack();await p.waitForSelector('#gallery');await p.click('#language');
   }
   await p.close();
  }
  console.log('PASS bilingual GitHub links and compact footer on mobile and desktop');
  {
   const p=await browser.newPage({viewport:{width:1280,height:771}});
   await p.goto(url);
   const version=require('../package.json').version;
   assert.equal(await p.evaluate(()=>APP_VERSION),version);
   assert.deepEqual(await p.evaluate(v=>[...document.querySelectorAll('script[src],link[rel=stylesheet]')]
    .map(node=>new URL(node.src||node.href)).filter(u=>u.searchParams.get('v')!==v).map(u=>u.pathname),version),[]);
   const ring=()=>p.locator('.theme-select').evaluate(el=>getComputedStyle(el).outlineStyle);
   for(const choice of ['light','dark','system']){
    await p.click('#theme');await p.selectOption('#theme',choice);
    assert.equal(await ring(),'none','pointer selection should not leave a theme outline');
   }
   await p.keyboard.press('Tab');await p.focus('#theme');
   assert.equal(await ring(),'solid','keyboard users need a visible focus indicator');
   await p.click('[data-page="nback"]');await p.waitForSelector('#nb-level');
   assert.equal(await p.isVisible('#sidebar'),false);
   const top=await p.locator('.lab').boundingBox();
   await p.mouse.move(560,2);await p.waitForSelector('#sidebar.revealed');
   assert.deepEqual(await p.locator('.lab').boundingBox(),top);
   await p.mouse.move(560,340);await p.waitForTimeout(500);
   assert.equal(await p.isVisible('#sidebar'),true);
   await p.waitForSelector('#sidebar',{state:'hidden'});
   assert.deepEqual(await p.locator('.lab').boundingBox(),top);
   await p.close();
  }
  console.log('PASS desktop theme, keyboard focus and navigation on entry without scrolling');
  {
   const p=await browser.newPage({viewport:{width:1280,height:771},hasTouch:true});
   await p.goto(url);
   for(const width of [1280,390]){
    await p.setViewportSize({width,height:width===390?844:771});
    for(const id of ['cards','schulte','stroop','nback','recall','logic','story']){
     await p.locator('main [data-page="'+id+'"]').first().click();
     assert.equal(await p.locator('nav .selected').count(),0);
     const gap=await p.evaluate(()=>{
       const top=document.querySelector('#stage details').getBoundingClientRect().top;
       const buttons=[...document.querySelectorAll('#stage button')].map(b=>b.getBoundingClientRect())
         .filter(b=>b.height&&b.bottom<=top+1);
       return top-Math.max(...buttons.map(b=>b.bottom));
     });
     assert.ok(gap>=16&&gap<=28,id+' divider gap at '+width+'px: '+gap);
     await p.goBack();await p.waitForSelector('#gallery');
    }
   }
   await p.setViewportSize({width:1280,height:771});
   await p.click('main [data-page="stroop"]');await p.mouse.move(580,2);
   assert.equal(await p.locator('nav .selected').count(),0);
   await p.click('#language');
   await p.waitForTimeout(2050);assert.ok(await p.isVisible('#sidebar'),'pointer still over menu');
   await p.mouse.move(560,360);await p.waitForTimeout(400);assert.ok(await p.isVisible('#sidebar'));
   await p.waitForSelector('#sidebar',{state:'hidden'});
   await p.setViewportSize({width:390,height:844});
   await p.tap('#menu-handle');await p.waitForTimeout(2200);
   assert.ok(await p.isVisible('#sidebar'),'allow time to read before choosing');
   await p.tap('#language');await p.waitForTimeout(500);
   assert.ok(await p.isVisible('#sidebar'));
   await p.tap('nav [data-page="history"]');
   const docked=async id=>{
    await p.waitForSelector('nav .selected[data-page="'+id+'"]');
    assert.equal(await p.isVisible('#menu-handle'),false);
    assert.equal(await p.evaluate(()=>scrollY),0);
    assert.ok((await p.locator('#sidebar').boundingBox()).y===0);
   };
   await docked('history');
   await p.tap('nav [data-page="home"]');await docked('home');
   const height=await p.locator('#sidebar').evaluate(el=>el.offsetHeight);
   await p.evaluate(h=>scrollTo(0,h/2),height);
   await p.waitForFunction(()=>Number(getComputedStyle(document.querySelector('#sidebar')).opacity)<1);
   assert.equal(await p.isVisible('#menu-handle'),false);
   await p.evaluate(h=>scrollTo(0,h+60),height);
   await p.waitForSelector('#menu-handle.floating');
   await p.tap('#menu-handle');
   // WebKit can auto-scroll a moving locator into view before dispatching the tap.
   await p.waitForSelector('#sidebar.revealed');
   await p.waitForTimeout(400);
   assert.equal(await p.evaluate(()=>scrollY),height+60);
   await p.locator('nav [data-page="about"]').tap();
   await docked('about');
   await p.goBack();await p.waitForSelector('#gallery');
   await p.waitForFunction(y=>Math.abs(scrollY-y)<3,height+60);
   await p.evaluate(()=>scrollTo(0,0));await p.waitForSelector('#sidebar',{state:'visible'});
   await docked('home');
   await p.tap('nav [data-page="about"]');await docked('about');
   await p.evaluate(()=>scrollTo(0,160));
   await p.waitForSelector('#menu-handle.floating');
   const reading=await p.evaluate(()=>scrollY);
   if(type===chromium){
    await p.tap('#menu-handle');await p.waitForSelector('#sidebar.revealed');
    await p.waitForTimeout(350);
    const touch=await p.context().newCDPSession(p);
    for(const y of [85,73,59,45,28,14,0]){
     await touch.send('Input.dispatchTouchEvent',{type:y===85?'touchStart':y?'touchMove':'touchEnd',
       touchPoints:y?[{x:172,y}]:[]});
     await p.waitForTimeout(25);
    }
    await touch.detach();
    await p.waitForSelector('#sidebar',{state:'hidden',timeout:1200});
    assert.equal(await p.evaluate(()=>scrollY),reading,'swiping away the menu moved the page');
   }
   await p.tap('#menu-handle');
   await p.waitForSelector('#sidebar.revealed');
   await p.tap('#menu-handle');
   await p.waitForSelector('#sidebar',{state:'hidden'});
   assert.equal(await p.evaluate(()=>scrollY),reading);
   await p.tap('#menu-handle');await p.selectOption('#theme','light');
   await p.waitForTimeout(500);assert.ok(await p.isVisible('#sidebar'));
   await p.waitForSelector('#sidebar',{state:'hidden'});await p.close();
  }
  console.log('PASS seven setup dividers and navigation timing, selection and reading position');
  {
   const p=await browser.newPage({viewport:{width:390,height:880},hasTouch:true});
   await p.goto(url);
   const top=p.locator('#back-top'),guide=p.locator('.lab-setup>details:last-of-type');
   for(const tab of ['nav [data-page="home"]','#sidebar .brand']){
    await p.evaluate(()=>scrollTo(0,document.body.scrollHeight));
    await p.waitForFunction(()=>scrollY>300&&document.querySelector('#menu-handle.floating'));
    await p.waitForTimeout(300);
    assert.equal(await top.isVisible(),false);
    await p.tap('main [data-page="recall"]');await p.waitForSelector('#recall-count');
    await p.tap('#menu-handle');await p.waitForTimeout(400);
    await p.tap(tab);await p.waitForSelector('#gallery');
    assert.equal(await p.evaluate(()=>scrollY),0);
   }
   await p.tap('main [data-page="cards"]');
   await guide.locator('summary').first().tap();
   const count=await p.evaluate(()=>history.length);
   const scroll=async screens=>p.evaluate(n=>scrollTo(0,innerHeight*n),screens);
   await scroll(1.2);await top.waitFor();
   await scroll(.75);await p.waitForTimeout(220);assert.ok(await top.isVisible());
   await p.tap('#menu-handle');await top.waitFor({state:'hidden'});
   await p.keyboard.press('Escape');await top.waitFor();
   await scroll(6);await p.waitForFunction(()=>scrollY>innerHeight*2);
   await top.tap();await p.waitForFunction(()=>scrollY===0);
   assert.equal(await guide.evaluate(d=>d.open),true);
   assert.equal(await p.evaluate(()=>history.length),count);
   await top.waitFor({state:'hidden'});
   await p.close();
  }
  console.log('PASS explicit navigation to top, long guide, menu and history preservation');
  for(const width of [320,390]){
   const context=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true});
   const p=await context.newPage();await p.goto(url);await p.locator('[data-page="cards"]').first().tap();await p.locator('[data-do="quick0"]').tap();
   assert.ok(await p.evaluate(()=>matchMedia('(pointer: coarse)').matches),'touch emulation required');
   const audit=await p.evaluate(()=>{
    const small=[...document.querySelectorAll('button,a.button,a.back,select,input:not([type="checkbox"])')].filter(el=>{
     const s=getComputedStyle(el),r=el.getBoundingClientRect();return s.display!=='none'&&s.visibility!=='hidden'&&r.width>0&&r.height>0;
    }).map(el=>{const r=el.getBoundingClientRect();return {name:(el.textContent||el.id).trim().replace(/\s+/g,' ').slice(0,50),width:r.width,height:r.height};}).filter(x=>x.width<44||x.height<44);
    return {small,overflow:document.documentElement.scrollWidth-innerWidth};
   });
   assert.equal(audit.overflow,0);assert.deepEqual(audit.small,[],'44px touch targets at '+width);
   await context.close();
  }
  console.log('PASS 44px touch targets at 320 and 390 pixels');
  {
   const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});await p.goto(url);
   await p.locator('[data-page="cards"]').first().tap();await p.locator('#configure>summary').tap();
   assert.deepEqual(await smallControls(p,'button,a.button,a.back,select,input:not([type="checkbox"])'),[],'card config touch targets');
   await p.tap('#menu-handle');await p.locator('[data-page="home"]').first().tap();await p.locator('[data-page="schulte"]').first().tap();await p.locator('[data-do="start"]').tap();
   assert.deepEqual(await smallControls(p,'button'),[],'Schulte touch targets');
   await p.tap('[data-do=leave]');await p.tap('[data-do=confirm-table]');await p.tap('#menu-handle');await p.locator('[data-page="home"]').first().tap();
   await p.waitForSelector('#gallery');
   const languageHeight=await p.locator('#language').evaluate(el=>el.getBoundingClientRect().height);assert.ok(languageHeight>=44,'language button touch height');
   await p.locator('[data-page="cards"]').first().tap();await p.locator('[data-do="quick0"]').tap();
   const left=await p.evaluate(()=>{const s=loadLocal(cardSlot);return Sorting.left(s.rule,s.card,s.previous);});await p.keyboard.press(left?'ArrowLeft':'ArrowRight');
   await p.locator('[data-do="end"]').tap();await p.locator('[data-do="confirm"]').tap();await p.waitForSelector('.result');
   for(const height of await p.locator('.report-nav a').evaluateAll(links=>links.map(a=>a.getBoundingClientRect().height)))assert.ok(height>=44,'report navigation touch height');
   await p.tap('#menu-handle');await p.locator('[data-page="home"]').first().tap();await p.locator('[data-page="nback"]').first().tap();
   assert.equal(await p.locator('#audio-msg').getAttribute('role'),'status');
   assert.equal(await p.locator('#nb-cue').count(),0,'letter presentation modes must be removed');
   assert.match(await p.locator('[data-do="listen"]').innerText(),/试听声音|Test sound/);
   await p.locator('[data-do="start"]').tap();
   const activeCell=await p.waitForFunction(()=>{
    const el=document.querySelector('.nb-grid .on');
    if(el)return {label:el.getAttribute('aria-label'),current:el.getAttribute('aria-current')};
    if(document.querySelector('[data-do="audio-wait"]'))return 'wait';
   }).then(handle=>handle.jsonValue());
   if(activeCell==='wait'){
    await p.locator('[data-do="audio-cancel"]').tap();assert.equal(await p.locator('.nb-grid').count(),0);
   }else{
    assert.ok(activeCell.label&&activeCell.label.includes('格'),'active grid cell needs a position label');
    assert.equal(activeCell.current,'true');await noNbackLetters(p);
   }
   await p.close();
  }
  console.log('PASS full touch targets and audio accessibility');
  {
   const p=await browser.newPage({viewport:{width:1440,height:900}});await p.goto(url);await p.locator('[data-page="cards"]').first().click();
   await p.locator('#configure>summary').click();await p.locator('[data-do="level2"]').click();await p.locator('#noise').check();await p.locator('[data-do="start"]').click();
   const first=await p.evaluate(()=>loadLocal(cardSlot));assert.equal(first.cfg.ids.length,7);assert.equal(first.cfg.noise,true);
   await p.evaluate(()=>{saveLocal(cardSlot,null);navigate('cards',true);});
   await p.locator('[data-do="repeat-last"]').click();
   const second=await p.evaluate(()=>loadLocal(cardSlot));assert.equal(second.cfg.ids.length,7);assert.equal(second.cfg.noise,true);assert.notEqual(second.seed,first.seed);
   const left=await p.evaluate(()=>{const s=loadLocal(cardSlot);return Sorting.left(s.rule,s.card,s.previous);});await p.keyboard.press(left?'ArrowLeft':'ArrowRight');
   await p.locator('[data-do="end"]').click();await p.locator('[data-do="confirm"]').click();await p.waitForSelector('.result');
   assert.equal(await p.locator('.report-nav a').count(),4);
   for(const id of ['report-overview','report-changes','report-performance','report-log'])assert.ok(await p.locator('#'+id).count(),id);
   await p.locator('.report-nav a[href="#report-changes"]').click();assert.equal(await p.evaluate(()=>location.hash),'#report-changes');
   assert.equal(await p.locator('.report-nav').evaluate(el=>getComputedStyle(el).position),'sticky');
   assert.equal(await p.locator('.report-summary li').count(),3);assert.doesNotMatch(await p.locator('.report-summary').innerText(),/undefined|NaN/);
   await p.locator('[data-do="same-seed"]').click();
   const replay=await p.evaluate(()=>loadLocal(cardSlot));assert.equal(replay.seed,second.seed);assert.equal(replay.cfg.ids.length,7);assert.equal(replay.cfg.noise,true);assert.notEqual(replay.uid,second.uid);assert.deepEqual(replay.card,second.card);assert.equal(replay.rule,second.rule);
   await p.keyboard.press('ArrowLeft');await p.click('[data-do="end"]');await p.click('[data-do="confirm"]');await p.waitForSelector('.result');
   await p.click('[data-do="again-cards"]');
   const fresh=await p.evaluate(()=>loadLocal(cardSlot));assert.notEqual(fresh.seed,replay.seed);
   assert.equal(fresh.cfg.replay,false);assert.deepEqual(fresh.cfg.ids,replay.cfg.ids);
   await p.keyboard.press('ArrowRight');await p.click('[data-do="end"]');await p.click('[data-do="confirm"]');await p.waitForSelector('.result');
   await p.click('#menu-handle');await p.click('[data-page="history"]');
   const summaries=p.locator('#record-list > details > summary');
   await summaries.nth(0).click();await summaries.nth(1).click();
   await p.click('[href="#record-1-report-log"]');
   assert.equal(await p.evaluate(()=>location.hash),'#record-1-report-log');
   assert.equal(await p.locator('#record-1-report-log').count(),1);
   await p.close();
  }
  {
   const p=await browser.newPage();await p.goto(url);
   const go=async()=>{if(await p.isVisible('#menu-handle'))await p.click('#menu-handle');await p.click('[data-page="home"]');await p.click('[data-page="cards"]');};
   await go();await p.click('#configure>summary');await p.click('[data-do="level4"]');await p.click('[data-do="clear"]');
   assert.ok(await p.isDisabled('[data-do="start"]'));await go();
   assert.equal(await p.locator('[data-do="repeat-last"]').count(),0);
   await p.click('[data-do="quick1"]');await p.keyboard.press('ArrowLeft');await p.click('[data-do="end"]');await p.click('[data-do="confirm"]');await p.waitForSelector('.result');
   await go();await p.click('[data-do="repeat-last"]');assert.equal(await p.evaluate(()=>loadLocal(cardSlot).cfg.ids.length),6);
   await p.close();
  }
  console.log('PASS validated repeat settings, distinct replay seeds and archive navigation');
  {
   const context=await browser.newContext(),p=await context.newPage(),wav=[];
   await p.addInitScript(()=>{const native=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){(window.audioPlays??=[]).push(this.currentSrc||this.src);return native.call(this);};});
   p.on('request',r=>{if(r.url().endsWith('.wav'))wav.push(r.url().split('/').at(-1));});
   await p.goto(process.env.TEST_HTTP_URL||url);await p.locator('[data-page="nback"]').first().click();await p.waitForTimeout(200);
   assert.ok(wav.every(x=>x==='B.wav'),'other letters must not preload on the config page');
   await p.locator('[data-do="listen"]').click();await p.waitForTimeout(200);
   const plays=await p.evaluate(()=>window.audioPlays),audioError=await p.locator('#audio-msg').textContent();
   assert.ok(plays.some(x=>x.includes('B.wav'))||/未能播放声音|音频不可用|Audio unavailable/.test(audioError),'the audition plays or reports an audio error');
   await p.locator('[data-do="start"]').click();
   await Promise.race([p.waitForSelector('.nb-grid .on'),p.waitForSelector('[data-do="audio-wait"]')]);
   const allowed=new Set('B F K M Q R T X'.split(' ').map(x=>x+'.wav'));
   assert.ok(wav.every(x=>allowed.has(x)),'session audio requests stay within the packaged letter set');
   if(await p.locator('[data-do="audio-wait"]').count())await p.locator('[data-do="audio-cancel"]').click();
   else await noNbackLetters(p);
   await context.close();
  }
  console.log('PASS lazy N-Back audio loading');
  {
   const server=await serveApp(),context=await browser.newContext({viewport:{width:390,height:844}});
   try{
    const p=await context.newPage();
    await p.addInitScript(()=>{
     window.audioEvents=[];
     const NativeAudio=window.Audio;
     window.Audio=function(...args){const a=new NativeAudio(...args);a.addEventListener('canplay',()=>window.audioEvents.push({type:'canplay',at:performance.now(),src:a.currentSrc||a.src}));return a;};
     const native=HTMLMediaElement.prototype.play;
     HTMLMediaElement.prototype.play=function(){window.audioEvents.push({type:'play-call',at:performance.now(),src:this.currentSrc||this.src,readyState:this.readyState});return native.call(this);};
    });
    await p.route('**/*.wav',async route=>{await new Promise(resolve=>setTimeout(resolve,400));await route.continue();});
    await p.goto(`http://127.0.0.1:${server.address().port}/index.html`);await p.locator('[data-page="nback"]').first().click();
    await p.locator('[data-do="start"]').click();await p.waitForTimeout(100);
    assert.match(await p.locator('#audio-msg').textContent(),/加载中|Loading/);
    await p.waitForFunction(()=>window.audioEvents.some(e=>e.type==='play-call'));
    const result=await p.evaluate(()=>{const first=window.audioEvents.find(e=>e.type==='play-call');return {first,readyBefore:window.audioEvents.some(e=>e.type==='canplay'&&e.src===first.src&&e.at<=first.at)};});
    assert.ok(result.first.readyState>=3||result.readyBefore,'the first session sound must wait until playable, got '+JSON.stringify(result));
   }finally{server.releaseAudio();await context.close();await new Promise(resolve=>server.close(resolve));}
  }
  console.log('PASS weak-network audio readiness before starting');
  {
   const server=await serveApp(),context=await browser.newContext({viewport:{width:390,height:844}});
   try{
    const p=await context.newPage();
    server.holdAudio();
    await p.goto(`http://127.0.0.1:${server.address().port}/index.html`);await p.locator('[data-page="nback"]').first().click();await p.locator('[data-do="start"]').click({force:true});
    await p.waitForSelector('[data-do="audio-wait"]',{timeout:process.env.BROWSER==='webkit'?12000:6000});
    assert.equal(await p.locator('[data-do="audio-visual"]').count(),0,'visual letter fallback must be removed');
    assert.ok(await p.locator('[data-do="audio-cancel"]').isVisible(),'audio timeout must allow cancellation');
    await p.locator('[data-do="audio-cancel"]').click();
    assert.equal(await p.locator('.nb-grid').count(),0);assert.ok(await p.locator('[data-do="start"]').isEnabled());
    assert.match(await p.locator('#audio-msg').textContent(),/尚未开始|not started/);
   }finally{server.releaseAudio();await context.close();await new Promise(resolve=>server.close(resolve));}
  }
  console.log('PASS audio timeout cancellation without letter fallback');
  {
   const p=await browser.newPage();
   await p.addInitScript(()=>{Object.defineProperties(HTMLMediaElement.prototype,{readyState:{configurable:true,get:()=>4},error:{configurable:true,get:()=>null}});HTMLMediaElement.prototype.play=()=>Promise.reject(new DOMException('Audio failed','NotSupportedError'));});
   await p.goto(url);await p.locator('[data-page="nback"]').first().click();await p.locator('[data-do="start"]').click();
   await p.waitForFunction(()=>/本局已停止|round was stopped/.test(document.querySelector('#audio-msg')?.textContent||''));
   assert.equal(await p.locator('.nb-grid').count(),0);assert.equal(await p.locator('.result').count(),0);
   assert.equal(await p.evaluate(()=>records.length),0,'failed audio must not save an invalid round');
   await p.close();
  }
  console.log('PASS audio interruption stops the round without saving');
  {
   const server=await serveApp(),context=await browser.newContext({viewport:{width:390,height:844}});
   try{
    const p=await context.newPage();server.holdAudio();
    await p.addInitScript(()=>{window.audioEvents=[];const native=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){window.audioEvents.push({type:'play-call',at:performance.now(),src:this.currentSrc||this.src,readyState:this.readyState});return native.call(this);};const NativeAudio=window.Audio;window.Audio=function(...args){const a=new NativeAudio(...args);a.addEventListener('canplay',()=>window.audioEvents.push({type:'canplay',at:performance.now(),src:a.currentSrc||a.src}));return a;};});
    await p.goto(`http://127.0.0.1:${server.address().port}/index.html`);await p.evaluate(()=>navigate('nback'));
    await p.locator('[data-do="start"]').click({force:true});
    await p.waitForSelector('[data-do="audio-wait"]',{timeout:process.env.BROWSER==='webkit'?12000:6000});server.releaseAudio();await p.locator('[data-do="audio-wait"]').click();
    await p.waitForFunction(()=>window.audioEvents.some(e=>e.type==='play-call'));
    const result=await p.evaluate(()=>{const first=window.audioEvents.find(e=>e.type==='play-call');return {first,readyBefore:window.audioEvents.some(e=>e.type==='canplay'&&e.src===first.src&&e.at<=first.at)};});
    assert.ok(result.first.readyState>=3||result.readyBefore,'continuing to wait must start after audio is ready');
   }finally{server.releaseAudio();await context.close();await new Promise(resolve=>server.close(resolve));}
  }
  console.log('PASS optional continued audio waiting');
  {
   // Fail one file at the HTTP server until a retry. Some engines load
   // media outside the page's request interception layer.
   let failed=true,requests=0;
   const server=await serveApp(file=>{
    if(path.basename(file)!=='F.wav')return false;
    requests++;
    return failed;
   }),context=await browser.newContext();
   try{
    const p=await context.newPage();
    await p.goto(`http://127.0.0.1:${server.address().port}/index.html`);
    await p.evaluate(()=>{Random.newSeed=()=>'audit-retry';navigate('nback');});
    await p.selectOption('#nb-level','2');await p.click('[data-do="start"]');
    await p.waitForSelector('[data-do="audio-wait"]',{timeout:8000});assert.equal(await p.isDisabled('#nb-level'),true);
    failed=false;await p.click('[data-do="audio-wait"]');
    await p.waitForSelector('.nb-session .nb-grid .on',{timeout:8000});
    assert.ok(requests>=2);
    const first=await p.evaluate(()=>[...document.querySelectorAll('.nb-grid span')].indexOf(document.querySelector('.nb-grid .on')));
    assert.equal(first,await p.evaluate(()=>NBack.generate(Random.create('audit-retry'),2,true)[0].p));
   }finally{server.releaseAudio();await context.close();await new Promise(resolve=>server.close(resolve));}
  }
  console.log('PASS retry after a missing voice with the original seed');
  {
   const p=await browser.newPage({viewport:{width:390,height:844}});await p.goto(url);
   await p.evaluate(async()=>{
    const list=Array.from({length:55},(_,i)=>({id:'logic',mode:'needle-'+i,date:1700000000000+i*1000,duration:1000,value:100,display:'✓',extra:{tests:[],puzzle:'increasing',selected:1,correct:true}}));
    await mergeArchive(list);navigate('history',true);
   });
   assert.equal(await p.locator('#record-list>details').count(),50);assert.ok(await p.locator('[data-do="record-next"]').isEnabled());assert.ok(await p.locator('[data-do="record-prev"]').isDisabled());
   await p.locator('[data-do="record-next"]').click();assert.equal(await p.locator('#record-list>details').count(),5);
   await p.locator('#record-list>details>summary').first().click();assert.match(await p.locator('#record-list>details').first().innerText(),/needle-4/);
   const removeIndex=await p.evaluate(()=>records.findIndex(r=>r.mode==='needle-4'));
   p.once('dialog',d=>d.accept());await p.locator('[data-do="remove-'+removeIndex+'"]').click();await p.waitForFunction(()=>records.length===54);
   assert.equal(await p.evaluate(()=>records.length),54);assert.equal(await p.evaluate(()=>records.some(r=>r.mode==='needle-4')),false);
   assert.equal(await p.locator('#record-list>details').count(),4);
   assert.ok(await p.locator('label[for="archive-search"]').count());
   await p.locator('#archive-search').fill('needle-54');await p.locator('#archive-search-form button[type="submit"]').click();
   assert.equal(await p.locator('#record-list>details').count(),1);assert.match(await p.locator('#record-list').innerText(),/needle-54/);
   await p.locator('[data-do="archive-clear"]').click();assert.equal(await p.locator('#record-list>details').count(),50);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
   await p.close();
  }
  console.log('PASS archive search and 50-record pagination');
  if((process.env.BROWSER||'chromium')==='chromium'){
   const server=await serveApp();
   const context=await browser.newContext({viewport:{width:412,height:823},deviceScaleFactor:1.75,isMobile:true,hasTouch:true});
   try{
    const p=await context.newPage();
    await p.addInitScript(()=>{window.shifts=[];new PerformanceObserver(list=>{for(const e of list.getEntries())window.shifts.push({value:e.value,hadRecentInput:e.hadRecentInput});}).observe({type:'layout-shift',buffered:true});});
    const cdp=await context.newCDPSession(p);await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
    await cdp.send('Network.enable');await cdp.send('Network.setCacheDisabled',{cacheDisabled:true});await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:150,downloadThroughput:1474.56*1024/8,uploadThroughput:675*1024/8});
    await p.goto(`http://127.0.0.1:${server.address().port}/index.html?cls-audit=${Date.now()}`);await p.waitForTimeout(2500);
    const cls=await p.evaluate(()=>window.shifts.filter(e=>!e.hadRecentInput).reduce((sum,e)=>sum+e.value,0));
    console.log('weak-network CLS',cls);
    assert.ok(cls<=0.1,'mobile first-load CLS must be <= 0.1, got '+cls);
   }finally{server.releaseAudio();await context.close();await new Promise(resolve=>server.close(resolve));}
   console.log('PASS weak-network mobile CLS');
  }else console.log('SKIP CDP-only weak-network CLS measurement');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
