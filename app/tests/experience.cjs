'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const playwright=require('playwright');
const url=require('node:url').pathToFileURL(path.join(process.cwd(),'index.html')).href;
(async()=>{
 const browser=await playwright[process.env.BROWSER||'chromium'].launch({headless:true,executablePath:process.env.CHROME_PATH||undefined});
 const errors=[];
 const page=async()=>{
   const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
   p.setDefaultTimeout(process.env.BROWSER==='webkit'?15000:9000);p.on('pageerror',e=>errors.push(e.message));
   return p;
 };
 const act=(p,k)=>p.locator('[data-do="'+k+'"]').first().click();
 const go=async(p,id)=>{
   if(['home','history','about'].includes(id)){
     // A previous click can scroll a document before its scroll handler runs.
     await p.waitForFunction(()=>!document.body.classList.contains('main-page')||
       document.getElementById('menu-handle').hidden===(scrollY<document.getElementById('sidebar').offsetHeight));
     if(await p.isVisible('#menu-handle[aria-expanded=false]'))await p.click('#menu-handle');
   }
   await p.locator('[data-page="'+id+'"]').first().click();
   if(id==='home')await p.waitForSelector('#gallery');
 };
 const pickTheme=async(p,value)=>{
   if(await p.isVisible('#menu-handle[aria-expanded=false]'))await p.click('#menu-handle');
   await p.selectOption('#theme',value);
   if(await p.isVisible('#sidebar.revealed'))await p.keyboard.press('Escape');
 };
 // Keep media-dependent tests deterministic. Actual playback and HTTP loading
 // are checked separately by frontend.cjs and the release smoke test.
 const mockAudio=(p,fail=false)=>p.addInitScript(fail=>{
   window.sounds=[];
   window.Audio=class extends EventTarget{
     readyState=4;
     pause(){}
     play(){
       sounds.push(this);
       setTimeout(()=>this.dispatchEvent(new Event(fail?'error':'ended')),fail?140:10);
       return Promise.resolve();
     }
   };
 },fail);
 try{
   {
     const p=await page();await mockAudio(p);await p.goto(url);await go(p,'nback');
     assert.equal(await p.inputValue('#nb-mode'),'adaptive');
     assert.equal(await p.locator('#nb-level option').count(),7);
     await p.click('.sound-check summary');for(let i=0;i<8;i++)await act(p,'voice-'+i);
     assert.equal(await p.evaluate(()=>new Set(sounds).size),8);
     await p.selectOption('#nb-level','7');await act(p,'start');
     await p.waitForSelector('.nb-session[data-waiting]');
     const board=await p.locator('.nb-grid').elementHandle();
     const rect=await board.boundingBox();
     assert.equal(await p.locator('.nb-grid .on,#ready-count,.nb-ready').count(),0);
     assert.equal(await p.locator('.nb-session .choice-row button:disabled').count(),2);
     await p.waitForTimeout(700);
     assert.equal(await p.evaluate(()=>sounds.length),8);
     assert.equal(await p.locator('.nb-grid .on').count(),0);
     await p.waitForSelector('.nb-grid .on');
     assert.equal(await p.evaluate(()=>sounds.length),9);
     assert.deepEqual(await board.boundingBox(),rect,'the original grid stays in place');
     assert.ok(await p.isDisabled('[data-do=pos]'));assert.match(await p.innerText('.stimulus-line'),/7-back/);
     p.once('dialog',d=>d.accept());await act(p,'nb-leave');await p.selectOption('#nb-level','3');await act(p,'demo');
     await p.waitForSelector('.nb-demo');
     const before=await p.evaluate(()=>sounds.length);
     await p.waitForTimeout(300);
     assert.equal(await p.evaluate(()=>sounds.length),before);
     assert.equal(await p.locator('.nb-demo .on').count(),0);
     await act(p,'replay');
     for(const keys of ['a','l','al','']){
       await p.waitForFunction(()=>document.querySelector('[data-do="confirm"]')?.disabled===false);
       if(keys==='a'){
         const [replay,confirm]=await p.locator('.nb-demo .nb-actions button').evaluateAll(els=>els.map(b=>b.getBoundingClientRect().toJSON()));
         assert.equal(replay.top,confirm.top);assert.equal(replay.height,confirm.height);
       }
       if(keys==='a'){await act(p,'confirm');assert.match(await p.innerText('#demo-text'),/再试/);}
       if(keys==='a'){await p.keyboard.press('a');await p.keyboard.press('a');assert.equal(await p.getAttribute('[data-do="pos"]','aria-pressed'),'false');}
       for(const key of keys)await p.keyboard.press(key);
       await act(p,'confirm');assert.match(await p.innerText('#demo-text'),/答对/);
       await act(p,'confirm');
     }
     await p.waitForSelector('.nb-session');assert.equal(await p.evaluate(()=>records.length),0);
     assert.match(await p.innerText('.stimulus-line'),/3-back/);
     p.once('dialog',d=>d.accept());await act(p,'nb-leave');await p.selectOption('#nb-mode','fixed');
     await p.selectOption('#nb-level','2');await act(p,'start');await p.waitForSelector('.nb-session');
     assert.match(await p.innerText('.stimulus-line'),/20/);p.once('dialog',d=>d.accept());await act(p,'nb-leave');await p.reload({waitUntil:'domcontentloaded'});
     await go(p,'nback');assert.equal(await p.inputValue('#nb-level'),'2');await p.selectOption('#nb-mode','adaptive');assert.equal(await p.inputValue('#nb-level'),'3');
     await p.evaluate(()=>{const key='lab-nback-options-v2';saveLocal(key,{...loadLocal(key),daily:true,day:'yesterday'});});
     await p.reload({waitUntil:'domcontentloaded'});await go(p,'nback');assert.equal(await p.inputValue('#nb-level'),'1');
     await act(p,'start');await p.waitForSelector('.nb-grid .on');
     for(const [width,height] of [[320,568],[844,390],[568,320],[390,844]]){
       await p.setViewportSize({width,height});
       await p.waitForFunction(()=>['.nb-grid','.stimulus-line','[data-do="pos"]','[data-do="letter"]'].every(q=>{
         const r=document.querySelector(q).getBoundingClientRect();
         return r.top>=-1&&r.bottom<=innerHeight+1&&r.left>=-1&&r.right<=innerWidth+1&&r.width>40;
       }));
     }
     await p.waitForFunction(()=>!document.querySelector('.nb-grid .on'));
     assert.equal(await p.locator('.nb-grid [aria-current="true"]').count(),0);
     await p.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'));});
     assert.match(await p.innerText('#audio-msg'),/前台/);assert.equal(await p.evaluate(()=>records.length),0);
     await p.close();
   }
   {
     const p=await page();
     await mockAudio(p,true);
     await p.goto(url);await go(p,'nback');await act(p,'start');
     await p.waitForFunction(()=>document.querySelector('#audio-msg')?.textContent.includes('已停止'));
     assert.equal(await p.evaluate(()=>records.length),0);await p.close();
   }
   {
     const p=await page();await mockAudio(p);await p.goto(url);
     await p.evaluate(async()=>{
       const seq=NBack.generate(Random.create('review'),2,true);
       const trials=seq.slice(2).map((_,i)=>NBack.trial(seq,2,i+2,false,false));
       const stats=NBack.score(trials);
       const modern={id:'nback',date:1000000,duration:66000,mode:NBack.mode(2,true,stats),value:0,display:'0 / 12',
         extra:{protocol:2,n:2,adaptive:true,sequence:seq,trials,stats}};
       const legacy={...modern,mode:'2-back-audio-outer',value:50,display:'50%',extra:{...modern.extra}};
       delete legacy.extra.protocol;
       await mergeArchive([legacy,modern,{...legacy,mode:'audio',extra:stats}]);navigate('history');
     });
     assert.equal(await p.locator('#mode option').count(),3);
     const row=p.locator('#record-list>details').nth(1);await row.locator('summary').first().click();
     await row.locator('.nb-metrics + p + details > summary').click();
     await row.locator('.nb-review summary').first().click();
     for(const i of [0,1])await row.locator('[data-nb-play]').nth(i).click();
     assert.equal(await p.evaluate(()=>sounds.length),2);assert.equal(await p.evaluate(()=>records.length),3);
     await p.close();
   }
   console.log('PASS N-back demo, daily reset, separate levels, landscape, hidden tab, late media failure and legacy replay');
   {
     const p=await page();
     await p.goto(url);await go(p,'cards');await act(p,'reverse');
     assert.equal(await p.inputValue('#lesson-index'),'1');
     await go(p,'home');await go(p,'schulte');await p.selectOption('#kind','dual');
     assert.equal(await p.inputValue('#look'),'blocks');
     await act(p,'start');assert.match(await p.innerText('#target'),/黑 1/);
     const tiles=p.locator('.board-size.blocks');
     assert.equal(await tiles.locator('button.red').count(),12);
     await tiles.locator('[aria-label="黑 1"]').click();assert.match(await p.innerText('#target'),/红 12/);
     await tiles.locator('[aria-label="红 12"]').click();assert.match(await p.innerText('#target'),/黑 2/);
     await p.close();
   }
   {
     const p=await page();await p.goto(url);
     const appearance=()=>p.getAttribute('html','data-theme');
     assert.equal(await appearance(),'dark');assert.match(await p.getAttribute('.tools a','href'),/github.com\/cy-3-9\/cognitive-lab/);
     await p.emulateMedia({colorScheme:'light'});await p.selectOption('#theme','system');
     await p.waitForSelector('html[data-theme=light]');await p.emulateMedia({colorScheme:'dark'});await p.waitForSelector('html[data-theme=dark]');
     await p.selectOption('#theme','light');await p.reload({waitUntil:'domcontentloaded'});assert.equal(await appearance(),'light');
     await go(p,'stroop');await p.emulateMedia({reducedMotion:'reduce'});
     for(const theme of ['dark','light']){
       await pickTheme(p,theme);await act(p,'size-6');
       const different=await p.evaluate(()=>[...document.querySelectorAll('.pick')].every(group=>{
         const fill=value=>getComputedStyle(group.querySelector('[aria-pressed="'+value+'"]')).backgroundColor;
         return fill(true)!==fill(false);
       }));
       assert.ok(different,theme+' must highlight the selected Stroop settings');
     }
     await go(p,'home');await go(p,'cards');assert.equal(await p.locator('a[href*="v12"]').count(),0);
     await act(p,'quick0');await act(p,'end');assert.equal(await p.evaluate(()=>records.length),0);
     assert.ok(await p.locator('.lab-setup').isVisible());
     assert.ok(await p.locator('.starter [data-do=short]').isVisible());
     await pickTheme(p,'light');
     for(const mode of ['experiment','practice']){
       await act(p,mode);
       const [bg,fg,gap]=await p.evaluate(()=>{
         const button=document.querySelector('.play-choice [aria-pressed=true]');
         return [getComputedStyle(button).backgroundColor,getComputedStyle(button.querySelector('small')).color,
           document.querySelector('.repeat-last').getBoundingClientRect().top-document.querySelector('.quick-phases').getBoundingClientRect().bottom];
       });
       const lum=color=>color.match(/\d+/g).slice(0,3).map(v=>v/255).reduce((sum,v,i)=>sum+[.2126,.7152,.0722][i]*(v<=.04045?v/12.92:((v+.055)/1.055)**2.4),0);
       assert.ok((lum(bg)+.05)/(lum(fg)+.05)>=4.5&&gap>=12,mode+' contrast and spacing');
     }
     await act(p,'quick0');await p.keyboard.press('ArrowLeft');await act(p,'end');await act(p,'finish-again');await p.waitForFunction(()=>loadLocal(cardSlot)?.rows.length===0);
     await p.waitForSelector('.sorting');await p.keyboard.press('ArrowRight');await act(p,'end');await act(p,'finish-back');await p.waitForSelector('.lab-setup');assert.ok(await p.locator('.lab-setup').isVisible());
     assert.equal(await p.evaluate(()=>records.length),2);
     await act(p,'short');await act(p,'start');await act(p,'exit-round');
     assert.equal(await p.inputValue('#card-level'),'0');await p.click('.experiment>.back');
     assert.ok(await p.locator('.lab-setup').isVisible());
     await go(p,'home');await go(p,'schulte');assert.match(await p.textContent('.guide'),/余光/);
     for(const [n,look,theme] of [[5,'tiles','light'],[4,'color','light'],[3,'classic','dark'],[9,'color','dark'],[10,'tiles','dark']]){
       await pickTheme(p,theme);await p.selectOption('#schulte-size',String(n));
       await p.selectOption('#look',look);await p.check('#dot');await act(p,'start');
       for(const [width,height] of [[320,568],[568,320],[820,1180],[1024,1366],[1180,820],[1215,732],[1536,732],[1366,768]]){
         await p.setViewportSize({width,height});
         await p.waitForFunction(()=>document.documentElement.scrollWidth<=innerWidth+1);
         const b=await p.locator('#table-board').boundingBox(),t=await p.locator('#target').boundingBox();
         assert.ok(b.y+b.height<=height+1&&t.x>=0&&t.x+t.width<=width+1,JSON.stringify([width,b,t]));
         assert.ok(width>height?t.x>b.x+b.width-1:t.y<b.y);
         assert.ok(Math.abs(b.x+b.width/2-width/2)<1,JSON.stringify([width,b]));
       }
       const dot=await p.evaluate(()=>{
         const board=document.querySelector('#table-board'),rect=board.getBoundingClientRect(),dot=getComputedStyle(board,'::after');
         const x=rect.x+parseFloat(dot.left),y=rect.y+parseFloat(dot.top);
         const cell=document.elementFromPoint(x,y);
         return {w:parseFloat(dot.width),alpha:Number(dot.opacity),capture:dot.pointerEvents,mid:rect.height/2,top:parseFloat(dot.top),
           v:cell?.dataset.v,center:board.children[Math.floor(board.children.length/2)].dataset.v};
       });
       assert.ok(dot.w>=5.9&&dot.w<=14.1&&dot.alpha<=.8&&dot.capture==='none');
       assert.ok(Math.abs(dot.top-dot.mid)<1);if(n%2)assert.equal(dot.v,dot.center);
       const count=await p.locator('#table-board button').evaluateAll((all,look)=>new Set(all.map(x=>getComputedStyle(x)[look==='tiles'?'backgroundColor':'color'])).size,look);
       assert.equal(count,look==='classic'?1:8);
       await p.locator('#table-board button').nth(Math.floor(n*n/2)).click();
       await act(p,'leave');await act(p,'confirm-table');
     }
     await p.close();
   }
   console.log('PASS themes, exit before first card, optional report, Schulte palettes, dot and target placement');
   {
     const p=await page();await p.goto(url);await go(p,'stroop');
     await act(p,'kind-fixed');await act(p,'less');
     assert.ok(await p.isDisabled('[data-do=less]'));
     for(let i=0;i<6;i++)await act(p,'more');
     assert.ok(await p.isDisabled('[data-do=more]'));
     for(let i=0;i<6;i++)await act(p,'less');
     await act(p,'start');
     for(let i=0;i<10;i++){
       await p.waitForSelector('.stroop-word:not(.ink-response)');
       await p.evaluate(()=>{
         const word=document.querySelector('.stroop-word').textContent;
         const b=document.querySelector('.ink-choices [aria-label="'+word+'"]');
         b.click();b.click();
       });
     }
     await p.waitForSelector('.result');
     const data=await p.evaluate(()=>{
       const r=normalizeRecord(records[0]),a=r.extra.answers;
       const legacy={...r,mode:'zh-clock-word-4-60',duration:60000,extra:{...r.extra,format:2,seconds:60}};
       return [r.value,a.length,a.filter(v=>v.same).length,r.duration===Math.round(a.reduce((s,v)=>s+v.time,0)),validStroop(legacy),validStroop({...r,duration:r.duration+4000})];
     });
     assert.deepEqual(data,[10,10,5,true,true,false]);
     await p.close();
   }
   console.log('PASS fixed trials, repeated input, timing and legacy Stroop records');
   {
     const p=await page();await p.goto(url);
     await p.evaluate(()=>{const now=performance.now.bind(performance);window.offset=0;performance.now=()=>now()+window.offset;});
     for(const [size,mode,seconds] of [[4,'word',30],[6,'ink',60],[8,'word',120],[8,'ink',60]]){
       await go(p,'home');await go(p,'stroop');await act(p,'rule-'+mode);await act(p,'size-'+size);await act(p,'seconds-'+seconds);
       assert.equal(await p.locator('.pick [aria-pressed=true]').count(),4);
       await act(p,'start');const choices=p.locator('.ink-choices button');
       assert.deepEqual(await choices.evaluateAll(bs=>bs.map(b=>b.getAttribute('aria-label')[0])),['红','蓝','绿','黄','紫','粉','黑','橙'].slice(0,size));
       for(const [width,height] of [[320,568],[568,320],[844,390],[1366,768],[390,844]]){
         await p.setViewportSize({width,height});
         await p.waitForFunction(()=>[...document.querySelectorAll('.stroop-live button,.stroop-word')].every(el=>{
           const r=el.getBoundingClientRect();
           return r.left>=0&&r.right<=innerWidth+1&&r.top>=-1&&r.bottom<=innerHeight+1;
         }));
         const boxes=await choices.evaluateAll(buttons=>buttons.map(b=>[b.offsetWidth,b.offsetHeight]));
         assert.ok(boxes.every(([w,h])=>Math.abs(w-boxes[0][0])<=1&&h===boxes[0][1]&&h>=44),JSON.stringify(boxes));
       }
       for(let i=0;i<size*2;i++){
         const k=await p.evaluate(mode=>{
           const el=document.querySelector('.stroop-word'),probe=document.createElement('span');
           return [...document.querySelectorAll('.ink-choices button')].findIndex((b,j)=>{
             probe.style.color=stroopColors()[j][1];
             if(mode==='word')return !b.textContent&&getComputedStyle(b).backgroundColor===probe.style.color&&b.getAttribute('aria-label')===el.textContent;
             return !b.querySelector('i')&&b.textContent===stroopColors()[j][0]+'色'&&probe.style.color===getComputedStyle(el).color;
           });
         },mode);
         assert.ok(k>=0);await p.keyboard.press(String(1+(i===0?(k+1)%size:k)));
       }
       // A press after the deadline must not score, even before the timer fires.
       await p.evaluate(s=>{window.offset+=1000*s;document.querySelector('[data-do="c0"]').click();},seconds);
       await p.waitForSelector('.result');const record=await p.evaluate(()=>normalizeRecord(records[0]));
       assert.equal(record.duration,seconds*1000);assert.equal(record.value,2*size-1);
       for(let j=0;j<size;j++)assert.equal(record.extra.answers.filter(r=>r.target===j).length,2);
       assert.equal(record.extra.answers.length,2*size);assert.equal(record.extra.answers.filter(r=>r.same).length,size);
     }
     await act(p,'repeat-stroop');assert.equal(await p.locator('.ink-choices button').count(),8);
     p.once('dialog',d=>d.accept());await act(p,'stop-stroop');await go(p,'history');await p.locator('#record-list>details>summary').first().click();
     await p.waitForSelector('#record-list table',{state:'attached'});assert.equal(await p.locator('#record-list table').first().locator('tbody tr').count(),2);
     assert.equal(await p.locator('#chart .first-round').count(),1);
     await p.close();
   }
   console.log('PASS two Stroop rules, 4/6/8 colors, equal buttons, 30/60/120 s deadlines and archive');
   {
     const p=await page();await p.goto(url);
     await p.evaluate(()=>{Random.newSeed=()=>'4';const slow=window.setTimeout;window.setTimeout=(f,t,...a)=>slow(f,t===1400||t===1000?5:t,...a);});
     await go(p,'logic');await act(p,'start');
     const probe=async values=>{
       for(let i=0;i<3;i++)await p.locator('#probe input').nth(i).fill(String(values[i]));
       await p.click('#probe button');
     };
     assert.ok(await p.isEnabled('[data-do=o1]'));
     await probe([2,4,6]);assert.match(await p.innerText('#warning'),/试过/);
     await probe([4,6,8]);assert.match(await p.innerText('#logic-hint'),/3 种/);
     await act(p,'try-0');assert.match(await p.innerText('#logic-hint'),/线索够/);
     await act(p,'o1');await p.waitForSelector('.result');assert.equal(await p.evaluate(()=>normalizeRecord(records[0]).value),100);
     for(const length of [6,12,24,48,48,48]){
       await go(p,'home');await go(p,'recall');await p.selectOption('#recall-count',String(length));await act(p,'start');await p.waitForSelector('.words');
       if(length===6){
         const count=await p.evaluate(()=>records.length);
         p.once('dialog',d=>d.dismiss());await act(p,'done');
         assert.ok(await p.isVisible('.words'));
         assert.equal(await p.evaluate(()=>records.length),count);
       }
       if(length>=24){
         await p.setViewportSize({width:1024,height:576});
         await p.waitForFunction(()=>document.querySelector('.words').getBoundingClientRect().bottom<=document.querySelector('[data-do=done]').getBoundingClientRect().top&&
           document.querySelector('[data-do=done]').getBoundingClientRect().bottom<=innerHeight);
         const before=await p.locator('.words').boundingBox();
         await p.focus('[data-do=menu]');await p.keyboard.press('Enter');await p.waitForSelector('#study-links');
         assert.deepEqual(await p.locator('.words').boundingBox(),before);await p.keyboard.press('Escape');
       }
       await p.evaluate(()=>{
         const lures=LAB_DATA.lexicons.map(l=>t(l.lure));
         [...document.querySelectorAll('.words button')].find(b=>lures.includes(b.textContent)).click();
       });
       await act(p,'done');assert.match(await p.innerText('.result'),/已误选/);
       if(length===6)assert.match(await p.innerText('.result'),/只算这 3 个/);
       const extra=await p.evaluate(()=>normalizeRecord(records[0]).extra);
       assert.equal(extra.study.length,length);assert.equal(extra.test.length,length);assert.equal(extra.wrong,1);
     }
     const recalls=await p.evaluate(()=>records.slice(0,3).map(r=>normalizeRecord(r).extra));
     for(const n of [0,1])assert.ok(recalls[n].packIds.every(id=>!recalls[n+1].packIds.includes(id)));
     assert.equal(recalls[0].repeat,true);
     await go(p,'history');
     for(const [i,match] of [[0,/漏认的旧词/],[6,/4 · 6 · 8/]]){
       const row=p.locator('#record-list>details').nth(i);
       await row.locator('summary').first().click();await row.locator('p').first().waitFor();assert.match(await row.innerText(),match);
     }
     await go(p,'home');await go(p,'story');await p.selectOption('#story-count','7');await act(p,'start');
     const sample='灯下 <词> & 伞';await p.fill('textarea',sample);assert.equal(await p.locator('#senses').count(),0);
     assert.equal(await p.evaluate(()=>loadLocal('lab-story-draft-v1')),null);
     const first=await p.innerText('#prompts');await act(p,'again');
     assert.notEqual(await p.innerText('#prompts'),first);assert.equal(await p.inputValue('textarea'),sample);
     await act(p,'draft');await p.check('#story-auto');await p.fill('textarea',sample+'。');
     assert.equal(await p.evaluate(()=>records.length),7);
     assert.equal(await p.isVisible('#menu-handle'),false);
     await act(p,'exit-round');await go(p,'home');await p.reload({waitUntil:'domcontentloaded'});await go(p,'story');await act(p,'restore');
     assert.equal(await p.inputValue('textarea'),sample+'。');assert.equal(await p.locator('#senses').count(),0);
     assert.equal(await p.locator('#prompts .chip').count(),7);await act(p,'save');await p.waitForSelector('.result');
     assert.equal(await p.evaluate(()=>loadLocal('lab-story-draft-v1')),null);
     assert.equal(await p.evaluate(()=>normalizeRecord(records[0]).mode),'story-7');
     assert.equal(await p.innerText('.saved-story>blockquote'),sample+'。');
     await p.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text;}}}));
     await act(p,'copy-story');assert.equal(await p.evaluate(()=>copied),sample+'。');
     await go(p,'history');await p.locator('#record-list>details>summary').first().click();await act(p,'copy-prompt');
     assert.ok(await p.evaluate(()=>records[0].extra.prompts.every(w=>copied.includes(w))&&copied.endsWith(records[0].extra.story)));
     assert.equal(await p.locator('#chart svg').count(),0);
     await p.evaluate(()=>saveLocal('lab-story-draft-v1',{objects:[1],story:'旧稿',senses:[3]}));
     await go(p,'home');await go(p,'story');await act(p,'restore');assert.equal(await p.inputValue('textarea'),'旧稿');
     assert.equal(await p.locator('#prompts .chip').count(),3);await act(p,'save');await p.waitForSelector('.result');
     await go(p,'home');await go(p,'story');await p.selectOption('#story-count','5');await act(p,'start');
     assert.equal(await p.locator('#prompts .chip').count(),5);
     await p.close();
   }
   console.log('PASS ambiguous rule, repeat and lure feedback, opt-in draft, redraw and recovery');
   {
     const p=await page();await p.setViewportSize({width:1215,height:732});await p.goto(url);
     for(const id of ['cards','schulte','stroop','nback','recall','logic','story']){
       await p.evaluate(id=>navigate(id,true),id);
       const guide=await p.locator('#stage .guide').last().textContent();
       for(const title of ['练什么','怎么玩','建议用时'])assert.ok(guide.includes(title),id+' missing '+title);
     }
     await act(p,'start');assert.match(await p.innerText('#story-time'),/3 分钟/);
     await p.fill('textarea','还在写');await act(p,'timer');
     await p.evaluate(()=>{const now=performance.now.bind(performance);performance.now=()=>now()+181000;});
     await p.waitForFunction(()=>document.querySelector('#story-time').textContent.includes('时间到'));
     assert.equal(await p.inputValue('textarea'),'还在写');assert.equal(await p.evaluate(()=>records.length),0);
     await act(p,'save');await p.waitForSelector('.result-home');
     const [status,actions,home]=await p.locator('.save-status,.result-actions,.result-home').evaluateAll(els=>els.map(el=>el.getBoundingClientRect().toJSON()));
     assert.ok(status.bottom<=actions.top&&actions.bottom<=home.top);
     await p.close();
   }
   console.log('PASS seven guides, optional timer preserves story, separate footer rows');
   for(const [cue,pace,key] of [['position',1,'a'],['sound',2,'l']]){
     const p=await page();await mockAudio(p);await p.goto(url);await go(p,'nback');
     await act(p,'cue-'+cue);await p.selectOption('#nb-pace',String(pace));
     await p.evaluate(()=>{const delay=window.setTimeout;window.setTimeout=(f,t,...args)=>delay(f,t===1000||t===2000?130:t,...args);});
     await act(p,'start');await p.waitForSelector('.nb-session');
     assert.equal(await p.locator('.nb-session .choice-row button').count(),1);
     if(cue==='position')assert.equal(await p.innerText('.nb-center'),'');
     else assert.equal(await p.locator('.nb-grid').count(),0);
     await p.waitForSelector('.nb-session .choice-row button:enabled');
     await p.evaluate(k=>{
       document.dispatchEvent(new KeyboardEvent('keydown',{key:k}));
       const b=document.querySelector('.nb-session .choice-row button');
       b.click();
       if(b.getAttribute('aria-pressed')!=='true')throw Error('second press cancelled the choice');
     },key);
     await p.waitForSelector('.result');
     const result=await p.evaluate(()=>[records[0].extra.cue,records[0].extra.pace,records[0].extra.stats.length,sounds.length]);
     assert.equal(await p.evaluate(k=>records[0].extra.trials.filter(t=>t[k]).length,cue==='position'?'mp':'ml'),1);
     assert.deepEqual(result,[cue,pace,1,cue==='position'?0:21]);await p.close();
   }
   console.log('PASS single-channel N-back, blank outer-grid center, separate scoring and sound');
   {
     const p=await page();await p.goto(url);
     for(const id of ['logic','recall','story']){
       await go(p,id);
       if(id==='recall')await p.selectOption('#recall-count','48');
       await act(p,'start');
       if(id!=='story'){
         p.once('dialog',d=>d.dismiss());await act(p,'exit-round');
         assert.ok(await p.locator('.round-nav').isVisible());
         p.once('dialog',d=>d.accept());
       }
       await act(p,'exit-round');
       if(id==='recall')assert.equal(await p.inputValue('#recall-count'),'48');
       assert.equal(await p.evaluate(()=>page),id);await go(p,'home');
     }
     await go(p,'story');
     const pool=await p.evaluate(()=>Object.values(storyPools).flat());
     for(const lang of [0,1])assert.equal(new Set(pool.map(pair=>pair[lang])).size,144);
     const nouns=pool.map(pair=>pair[0]);
     for(const noun of ['风铃','玻璃瓶','橘子','帆布包','口哨','雨靴','倒着流的瀑布','永恒的誓言'])assert.ok(nouns.includes(noun));
     for(const word of ['想家','遗忘','永恒','重逢','侥幸'])assert.ok(!nouns.includes(word));
     const example=await p.textContent('.guide-intro');
     const examples=await p.evaluate(()=>byId('story').science);
     assert.ok(example.includes(examples[0]));
     for(const zh of ['风铃','玻璃瓶','橘子']){
       const pair=pool.find(words=>words[0]===zh);
       for(const lang of [0,1])assert.ok(examples[lang].split(pair[lang]).length>=3,pair[lang]);
     }
     assert.equal(await p.evaluate(()=>t(LAB_DATA.objects[128])),'永恒');
     assert.ok(await p.evaluate(()=>Object.values(storyPools).flat().every(pair=>LAB_DATA.objects.includes(pair))));
     for(const level of [0,1,2])for(const n of [3,5,7]){
       await p.selectOption('#story-level',String(level));await p.selectOption('#story-count',String(n));await act(p,'start');
       const tags=()=>p.locator('#prompts .chip').allInnerTexts();
       const first=await tags();await act(p,'again');const second=await tags();
       assert.equal(new Set([...first,...second]).size,2*n);
       const pools=await p.evaluate(words=>Object.keys(storyPools).filter(k=>storyPools[k].some(pair=>words.includes(t(pair)))),second);
       for(const name of [['daily'],['past','modern'],['abstract','fantasy']][level])assert.ok(pools.includes(name));
       await act(p,'exit-round');
     }
     await act(p,'start');await p.fill('textarea','一座城');await act(p,'timer');
     await p.evaluate(()=>{const now=performance.now.bind(performance);window.skip=30000;performance.now=()=>now()+skip;});
     await act(p,'exit-round');const time=await p.innerText('#story-time');
     await p.evaluate(()=>{window.skip+=90000});await act(p,'stay');
     await p.waitForFunction(()=>document.querySelector('[data-do=timer]').textContent.includes('暂停'));
     assert.equal(await p.innerText('#story-time'),time);
     await act(p,'timer');await act(p,'timer');assert.notEqual(await p.innerText('#story-time'),'7:00');
     assert.equal(await p.inputValue('textarea'),'一座城');await act(p,'exit-round');await act(p,'save-exit');
     await act(p,'restore');assert.equal(await p.inputValue('textarea'),'一座城');await act(p,'save');await p.waitForSelector('.result');
     assert.equal(await p.evaluate(()=>normalizeRecord(records[0]).mode),'story-7-2');
     await p.close();
   }
   console.log('PASS one-level exits, story word pools, redraw and draft recovery');
   {
     const p=await page();await p.goto(url);
     const tap=k=>p.locator('[data-do="'+k+'"]').first().tap();
     const tile=p.locator('[data-page="recall"]');
     await tile.evaluate(el=>el.scrollIntoView({block:'center'}));await p.waitForTimeout(120);
     const offset=await p.evaluate(()=>scrollY);
     await tile.tap();await p.waitForSelector('#recall-count');
     assert.equal(await p.isVisible('#sidebar'),false);
     assert.equal(await p.evaluate(()=>scrollY),0);
     await p.tap('#menu-handle');await p.waitForSelector('#sidebar.revealed');
     await p.selectOption('#theme','light');
     assert.equal(await p.locator('.theme-select').evaluate(el=>getComputedStyle(el).outlineStyle),'none');
     await p.keyboard.press('Escape');
     await p.goBack();await p.waitForSelector('#gallery');
     await p.waitForFunction(y=>Math.abs(scrollY-y)<3,offset);
     // A second physical tap should not ask the automation driver to re-center the tile.
     const box=await tile.boundingBox();
     await p.touchscreen.tap(box.x+box.width/2,box.y+box.height/2);
     await p.locator('.experiment>.back').tap();
     await p.waitForSelector('#gallery');await p.waitForFunction(y=>Math.abs(scrollY-y)<3,offset);
     await go(p,'cards');await tap('short');await p.goBack();await p.waitForSelector('.lab-setup');
     await p.click('.lab-setup>details:last-of-type summary');
     const dynamic=p.locator('.guide p').filter({hasText:/^[①-⑫]/});
     assert.ok(await dynamic.count()>=12);await dynamic.first().scrollIntoViewIfNeeded();
     await p.waitForSelector('#menu-handle');const y=await p.evaluate(()=>scrollY);
     await p.tap('#menu-handle');await p.waitForSelector('#sidebar.revealed');
     assert.ok(Math.abs((await p.evaluate(()=>scrollY))-y)<3);
     await p.waitForSelector('#sidebar.revealed',{state:'detached'});
     await tap('quick1');
     assert.equal(await p.locator('#guess optgroup').first().locator('option').count(),6);
     await p.selectOption('#guess','1');await p.fill('#typed','红右黑左');
     assert.match(await p.innerText('#guess-hint'),/当前猜测.*红右黑左/);assert.equal(await p.inputValue('#guess'),'');
     await p.fill('#typed','');assert.equal(await p.inputValue('#guess'),'1');
     assert.match(await p.evaluate(()=>cardGoal({cfg:{goal:'switch'},changes:Array(6)},{})),/累计切换 6 次/);
     await p.goBack();await p.waitForSelector('.lab-setup');
     await p.goBack();await p.waitForSelector('#gallery');
     await go(p,'story');await tap('start');await p.fill('textarea','故事');
     await p.goBack();await p.waitForSelector('dialog[open]');await tap('stay');
     assert.equal(await p.inputValue('textarea'),'故事');await tap('save');
     assert.match(await p.textContent('.saved-story details'),/尽量写齐五感/);
     await p.close();
   }
   console.log('PASS native back, scroll restoration, touch menu, grouped guesses and story protection');
   {
     const p=await page();await p.goto(url);await go(p,'schulte');
     await p.selectOption('#schulte-size','3');await act(p,'start');
     const cell=i=>p.locator('#table-board button[data-v="'+i+'"]');
     const color=()=>cell(1).evaluate(b=>{const css=getComputedStyle(b);return [css.borderColor,css.backgroundColor,css.outlineStyle];});
     const before=await color();
     const start=await p.evaluate(()=>performance.now());
     let held=0;
     for(const key of ['restart','leave']){
       await act(p,key);
       await p.waitForSelector('.table-confirm[open]');
       assert.equal(await p.isVisible('#table-board'),false);
       await p.waitForTimeout(160);
       const clock=await p.innerText('#clock'),pause=await p.evaluate(()=>performance.now());
       await p.waitForTimeout(400);
       assert.equal(await p.innerText('#clock'),clock);
       held+=await p.evaluate(()=>performance.now())-pause;
       if(key==='leave')await p.keyboard.press('Escape');else await act(p,'stay');
       await p.waitForSelector('#table-board');
     }
     await cell(1).tap();await p.waitForTimeout(300);assert.deepEqual(await color(),before);
     for(let i=2;i<=9;i++)await cell(i).tap();
     await p.waitForSelector('.result');
     const timed=await p.evaluate(()=>({now:performance.now(),duration:records[0].duration,
       sum:records[0].extra.splits.reduce((total,step)=>total+step.ms,0)}));
     assert.ok(Math.abs(timed.sum-timed.duration)<1);
     assert.ok(timed.duration<timed.now-start-held+200);
     const roundIndex=await p.evaluate(()=>history.state.index);
     await act(p,'repeat-table');
     assert.equal(await p.evaluate(()=>history.state.index),roundIndex);
     for(let i=1;i<=9;i++)await cell(i).tap();
     await p.waitForSelector('.table-comparison');
     assert.match(await p.innerText('.table-comparison'),/上次/);
     assert.equal(await p.evaluate(()=>recentTable(records[0].mode,'keyboard')),null);
     await p.goBack();await p.waitForSelector('#schulte-size');await p.goBack();await p.waitForSelector('#gallery');
     await go(p,'stroop');await act(p,'start');
     assert.equal(await p.locator('.stroop-word').evaluate(el=>getComputedStyle(el).webkitTextStrokeWidth),'0px');
     const ink=p.locator('.ink-choices button').nth(1);
     const inkStyle=()=>ink.evaluate(el=>{
       const s=getComputedStyle(el);
       return [s.borderColor,s.backgroundColor,s.outlineStyle,s.boxShadow];
     });
     for(const theme of ['dark','light']){
       await p.evaluate(t=>document.documentElement.dataset.theme=t,theme);
       await p.waitForTimeout(250);
       const initial=await inkStyle();
       await ink.tap();await p.waitForTimeout(300);
       assert.deepEqual(await inkStyle(),initial,'touch left a highlighted Stroop answer in '+theme);
     }
     await p.close();
   }
   console.log('PASS touch selection, same-input Schulte history and pure Stroop inks');
   assert.deepEqual(errors,[]);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
