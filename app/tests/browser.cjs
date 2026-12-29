'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium,firefox,webkit}=require('playwright');
const type={chromium,firefox,webkit}[process.env.BROWSER||'chromium'];
// Fast-forwarded scoring must never start a real file request. frontend.cjs
// exercises real media, including retry after an HTTP failure.
function fastVoices(){
  window.Audio=class extends EventTarget{
    readyState=4;
    pause(){}
    play(){setTimeout(()=>this.dispatchEvent(new Event('ended')),5);return Promise.resolve();}
  };
}
const url=require('node:url').pathToFileURL(path.join(process.cwd(),'index.html')).href;
(async()=>{
 const launchOptions={headless:true};
 if(process.env.CHROME_PATH)launchOptions.executablePath=process.env.CHROME_PATH;
 const browser=await type.launch(launchOptions);
 const p=await browser.newPage({viewport:{width:1484,height:732}}),errors=[];
 p.setDefaultTimeout(process.env.BROWSER==='webkit'?15000:4200);
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message,e.stack)});
 p.on('console',m=>{if(m.type()==='error')console.error(m.text())});
 const click=sel=>p.locator(sel).first().click();
 const go=async id=>{
   if(['home','history','about'].includes(id)){
     // A previous click can scroll a document before its scroll handler runs.
     await p.waitForFunction(()=>!document.body.classList.contains('main-page')||
       document.getElementById('menu-handle').hidden===(scrollY<document.getElementById('sidebar').offsetHeight));
     if(await p.isVisible('#menu-handle[aria-expanded=false]'))await p.click('#menu-handle');
   }
   await click('[data-page="'+id+'"]');
   if(id==='home')await p.waitForSelector('#gallery');
 },act=id=>click('[data-do="'+id+'"]');
 const shot=name=>p.screenshot({path:path.join(require('node:os').tmpdir(),'clab-'+name+'.png')});
 const screen=async()=>console.log(await p.evaluate(()=>[innerWidth,innerHeight,document.documentElement.scrollWidth,document.documentElement.scrollHeight,document.querySelector('.live')?.getBoundingClientRect().height]));
 try{
 await p.goto(url,{waitUntil:'domcontentloaded'});

 const saved=()=>p.evaluate(()=>loadLocal(cardSlot));
 const count=()=>p.evaluate(()=>records.length);
 const press=k=>p.keyboard.press(k);
 const configure=()=>click('#configure>summary');
 const noOverflow=async()=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 const hit=async()=>{
   await p.waitForTimeout(170);
   const left=await p.evaluate(()=>{const s=loadLocal(cardSlot);return Sorting.left(s.rule,s.auto?s.card:s.manual,s.previous);});
   await press(left?'ArrowLeft':'ArrowRight');
 };
 await go('cards');await configure();
 for(const i of [0,1,2,3]){
   await act('level'+i);
   const cfg=await p.evaluate(()=>loadLocal(prefsSlot));
   assert.equal(cfg.ids.length,[3,6,7,15][i]);assert.equal(cfg.dynamic,i===3);
 }
 await act('level4');await act('clear');await click('#r1');assert.ok(await p.locator('[data-do="start"]').isDisabled());
 await click('#r2');await act('all');await act('level3');await act('start');
 await press('g');await press('q');await p.waitForSelector('#modal',{state:'hidden'});
 assert.equal((await saved()).guess,'11');
 await p.fill('#typed','红左黑右');await press('Enter');await press('f');assert.ok(await p.locator('.focused').count());await press('Escape');
 await hit();await hit();await hit();
 const beforeProbe=await saved();
 assert.equal(beforeProbe.streak,3);assert.equal(beforeProbe.credits,2);assert.equal(beforeProbe.auto,true);
 await press('v');
 const probe=await saved();
 assert.equal(probe.verify,true);assert.equal(probe.auto,false);assert.equal(probe.credits,2);
 await p.fill('#quick-rank','SK');await press('Enter');await hit();
 let s=await saved();assert.equal(s.streak,3);assert.equal(s.rows.length,4);assert.ok(s.rows[3].verify);assert.equal(s.previous.suit,1);assert.equal(s.previous.rank,13);assert.equal(s.rows[0].parsed,3);
 assert.equal(s.auto,true);assert.equal(s.verify,false);assert.equal(s.credits,1);
 assert.deepEqual(s.card,beforeProbe.card);assert.equal(s.scoredElapsed,beforeProbe.scoredElapsed);
 assert.equal(s.pending,probe.hold.pending);
 await p.evaluate(()=>{window.randomNextBackup=Random.next;Random.next=()=>.001;});
 for(let i=0;i<4&&!(await saved()).changes.length;i++)await hit();
 s=await saved();assert.equal(typeof s.rule,'string');assert.ok(s.rows.at(-1).switch);
 await p.reload({waitUntil:'domcontentloaded'});await go('cards');await act('resume');
 const resumed=await saved();
 for(const k of ['uid','changes','rule','previous','card','typed','guess','streak','base','rows','credits','scoredElapsed'])assert.deepEqual(resumed[k],s[k],k);
 await hit();assert.ok((await saved()).rows.at(-1).correct);
 await press('q');await act('flag');await p.waitForSelector('#modal',{state:'hidden'});assert.ok((await saved()).rows.at(-1).flag);
 await act('pause');await p.waitForTimeout(400);await act('leave');await act('resume');await hit();
 await act('end');await act('confirm');await p.waitForSelector('.result');await shot('report');assert.equal(await count(),1);
 const meta=await p.evaluate(()=>records[0].meta);
 assert.equal(meta.appVersion,require('../package.json').version);assert.ok(meta.seed);assert.ok(Array.isArray(meta.visibility));
 assert.equal(await saved(),null);
 await act('more');await hit();await act('end');await act('confirm');await p.waitForSelector('.result');assert.equal(await count(),1);
 await go('history');await click('#record-list summary');await p.waitForSelector('.audit');await noOverflow();
 await go('home');await go('cards');await configure();await act('reset');
 await click('#noise');await p.selectOption('#noiseMode','neutral');await act('start');await p.evaluate(()=>{
   window.randomNextBackup=Random.next;Random.next=()=>.001;
   window.pulses=[];navigator.vibrate=value=>window.pulses.push(value);
 });
 await hit();assert.match(await p.innerText('.feedback'),/\?/);
 await p.selectOption('#noise-cue','none');await hit();assert.match(await p.innerText('.feedback'),/×/);
 await p.selectOption('#noise-cue','hint');await hit();assert.match(await p.innerText('.feedback'),/×\?/);
 assert.deepEqual(await p.evaluate(()=>window.pulses),[25,[15,10,15],[15,10,15]]);
 await p.evaluate(()=>{Random.next=window.randomNextBackup;delete navigator.vibrate;});
 await p.evaluate(()=>{
   window.visibilityEntriesBackup=performance.getEntriesByType;
   performance.getEntriesByType=function(type){return type==='visibility-state'?[]:window.visibilityEntriesBackup.call(this,type);};
   window.testHidden=true;Object.defineProperty(document,'hidden',{configurable:true,get:()=>window.testHidden});
   document.dispatchEvent(new Event('visibilitychange'));window.testHidden=false;document.dispatchEvent(new Event('visibilitychange'));
 });
 if(await p.locator('#modal[open]').count())await act('close');
 await act('end');await act('confirm');await p.waitForSelector('.result');assert.equal(await count(),2);
 const interrupted=await p.evaluate(()=>records[0].meta);
 assert.equal(interrupted.visibility.length,1);assert.ok(interrupted.visibility[0].visibleAt>=interrupted.visibility[0].hiddenAt);
 assert.match(await p.innerText('#stage'),/后台/);
 await go('history');await click('#record-list summary');await p.waitForSelector('.session-meta');
 assert.ok((await p.innerText('#record-list')).includes(interrupted.seed));assert.match(await p.innerText('#record-list'),/后台/);
 await p.evaluate(()=>{performance.getEntriesByType=window.visibilityEntriesBackup;delete document.hidden;});
 await go('home');await go('cards');await configure();await act('reset');
 await act('quick0');assert.deepEqual((await saved()).cfg.ids,[1,3,5]);
 await press('g');assert.equal(await p.locator('#modal .eligible').count(),3);await press('Escape');
 await press('ArrowLeft');await press('ArrowRight');assert.equal((await saved()).rows.length,1);
 await act('pause');const frozen=(await saved()).pending;await p.waitForTimeout(800);await act('close');await press('ArrowRight');
 assert.ok((await saved()).rows.at(-1).rt-frozen<500);
 const swipe=async()=>{
   await p.waitForTimeout(160);const b=await p.locator('#face').boundingBox();
   const x=b.x+b.width/2,y=b.y+b.height/2;
   await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+80,y);await p.mouse.up();
 };
 await swipe();assert.equal((await saved()).rows.length,3);
 await act('pause');await act('leave');p.once('dialog',d=>d.accept());await act('discard');
 await configure();await click('#swipe');await act('start');await swipe();
 assert.equal((await saved()).rows.length,0);
 await act('end');assert.equal(await saved(),null);assert.ok(await p.locator('.lab-setup').isVisible());
 console.log('cards passed');
 await go('home');await go('schulte');assert.match(await p.innerText('.config > p'),/25/);
 assert.equal(await p.isChecked('#shuffle'),false);assert.equal(await p.isChecked('#dot'),false);
 await click('#shuffle');await act('start');
 const positions=()=>p.locator('#table-board button').evaluateAll(b=>b.map(x=>x.dataset.v));
 const cell=n=>click('[data-v="'+n+'"]');
 const original=await positions();assert.equal(original.length,25);
 await cell(2);assert.deepEqual(await positions(),original);
 await cell(1);const changed=await positions();assert.notDeepEqual(changed,original);
 await cell(1);assert.deepEqual(await positions(),changed);assert.equal(await p.locator('#errors').count(),0);
 assert.equal(await p.locator('#table-board button:disabled').count(),0);
 assert.ok(await p.locator('#table-board button').evaluateAll(b=>b.every(x=>getComputedStyle(x).opacity==='1')));
 for(let i=2;i<=25;i++)await cell(i);
 await p.waitForSelector('.result');
 assert.equal(await p.evaluate(()=>records[0].extra.splits.length),25);assert.equal(await p.evaluate(()=>records[0].extra.errors),2);
 await go('schulte');await p.selectOption('#kind','dual');await p.selectOption('#schulte-size','3');assert.match(await p.innerText('.config > p'),/9/);assert.doesNotMatch(await p.innerText('.config > p'),/25/);await click('#shuffle');await click('#dot');await p.selectOption('#look','circle');await act('start');
 const fixed=await positions();await cell(1);assert.deepEqual(await positions(),fixed);assert.match(await p.innerText('#target'),/红 4/);
 for(let i=2;i<=9;i++)await cell(i);
 await act('repeat-table');assert.equal((await positions()).length,9);
 await cell(1);p.once('dialog',d=>d.accept());await act('restart');assert.match(await p.innerText('#target'),/黑 1/);
 p.once('dialog',d=>d.accept());await act('leave');
 await p.selectOption('#kind','letters');await p.selectOption('#schulte-size','10');await p.selectOption('#order','down');assert.match(await p.innerText('#schulte-instruction'),/CV.*CU.*A/);await p.selectOption('#look','color');await act('start');
 assert.match(await p.innerText('#target'),/CV/);
 await cell(100);assert.match(await p.innerText('#target'),/CU/);
 await act('fullscreen');await p.waitForTimeout(120);await act('fullscreen');
 await p.setViewportSize({width:320,height:640});await noOverflow();await shot('small-grid');
 p.once('dialog',d=>d.accept());await act('leave');
 await act('defaults');await p.selectOption('#schulte-size','3');await p.selectOption('#order','random');await act('start');
 for(let i=0;i<9;i++)await cell(Number((await p.innerText('#target')).match(/\d+/)[0]));
 await p.waitForSelector('.result');
 console.log('table passed');
 await go('home');await go('cards');await noOverflow();
 await click('#stage details:last-of-type summary');await noOverflow();
 await act('short');
 await p.setViewportSize({width:390,height:844});
 await p.evaluate(()=>{const tm=window.setTimeout;window.setTimeout=(f,n,...args)=>tm(f,active?Math.min(60,n):n,...args);});
 const begin=async id=>{await go('home');await go(id);await act('start')};
 const finish=async id=>{await p.waitForSelector('.result');let saved=await p.evaluate(()=>JSON.parse(localStorage.getItem('cognitive-lab-v2')).records[0]);assert.equal(saved.id,id);console.log(id,saved.display);return saved;};
 const settleNback=async()=>{await p.waitForSelector('.result');};
 await act('start');await act('pick1');await act('deal');
 for(let i=0;i<16;i++)await act(i%2?'left':'right');
 const short=await finish('cards');assert.equal(short.extra.route.length,2);
 await click('.result summary');assert.equal(await p.locator('.card-log li').count(),16);

await begin('logic');for(let i=0;i<3;i++)await p.locator('#probe input').nth(i).fill(String(i+1));await click('#probe button');await act('o1');
const logic=await finish('logic');assert.equal(typeof logic.extra.puzzle,'string');assert.ok(Number.isInteger(logic.extra.selected));assert.equal(typeof logic.extra.correct,'boolean');assert.equal(logic.extra.tests.length,1);
await begin('recall');await act('w1');await act('w3');await act('done');
const recall=await finish('recall');assert.equal(recall.extra.study.length,6);assert.equal(recall.extra.test.length,6);assert.equal(recall.extra.selected.length,2);
const expire=()=>p.evaluate(()=>{const read=performance.now.bind(performance);performance.now=()=>read()+61000;});
await begin('stroop');for(let i=0;i<24;i++)await act('c'+i%4);await expire();
const stroop=await finish('stroop');assert.equal(stroop.extra.answers.length,24);
for(const row of stroop.extra.answers)for(const key of ['ink','word','response','target'])assert.ok(Number.isInteger(row[key]),key);
await begin('story');await act('again');await p.fill('textarea','<故事> test & good');await act('save');await finish('story');
await p.evaluate(fastVoices);
await begin('nback');await settleNback();
const nback=await finish('nback');assert.equal(nback.extra.n,1);assert.equal(nback.extra.stats.length,2);assert.equal(nback.extra.sequence.length,21);assert.equal(nback.extra.trials.length,20);
assert.equal(nback.value,0);assert.equal(nback.extra.protocol,2);assert.equal(nback.extra.adaptive,true);

 await p.reload({waitUntil:'domcontentloaded'});await click('#language');await go('history');await noOverflow();await shot('history');
 const n=await count();assert.equal(n,11);
 await p.locator('#record-list>details>summary').nth(1).click();assert.match(await p.locator('.saved-story>blockquote').innerText(),/故事/);
 const download=async id=>{const wait=p.waitForEvent('download');await act(id);return fs.readFileSync(await (await wait).path());};
 const all=await download('export');
 const exported=JSON.parse(all);
 assert.equal(exported.schemaVersion,1);assert.equal(exported.appVersion,require('../package.json').version);
 assert.ok(Number.isFinite(Date.parse(exported.exportedAt)));assert.equal(exported.records.length,n);
 const csv=await download('csv');assert.ok(csv.toString().includes('Adaptation'));assert.equal(csv.toString().trim().split('\n').length,n+1);
 const upload=async data=>{await p.setInputFiles('#import-file',{name:'backup.json',mimeType:'application/json',buffer:data});await p.waitForTimeout(200);};
 await upload(Buffer.from(JSON.stringify(exported.records)));assert.equal(await count(),n);
 await upload(Buffer.from(JSON.stringify({schemaVersion:999,records:[]})));assert.match(await p.innerText('#notice'),/failed/i);
 await p.locator('#record-list>details>summary').nth(1).click();
 p.once('dialog',d=>d.accept());await act('remove-1');await p.waitForFunction(n=>records.length===n-1,n);assert.equal(await count(),n-1);
 await upload(all);assert.equal(await count(),n);
 await upload(all);assert.equal(await count(),n);
 const v12=path.join(__dirname,'fixtures','wcst-v12.json');
 const old=fs.readFileSync(v12);
 await upload(old);const total=await count();assert.equal(total,n+JSON.parse(old).length);await upload(old);assert.equal(await count(),total);
 await upload(Buffer.from('[null]'));assert.equal(await count(),total);assert.match(await p.innerText('#notice'),/failed/i);
 for(const mutate of [x=>x.trials.pop(),x=>{x.sequence[4].p=55;},x=>{x.stats[0].hits++;}]){
  const bad=JSON.parse(all);mutate(bad.records.find(r=>r.id==='nback').extra);
  await upload(Buffer.from(JSON.stringify(bad)));assert.equal(await count(),total);assert.match(await p.innerText('#notice'),/failed/i);
 }
 const malformed=JSON.parse(all),malformedStroop=malformed.records.find(r=>r.id==='stroop'&&r.extra.answers?.length===24);
 malformedStroop.extra.answers[0].response=-1;await upload(Buffer.from(JSON.stringify(malformed)));
 assert.equal(await count(),total);assert.match(await p.innerText('#notice'),/failed/i);
 await p.selectOption('#mode',{index:10});await noOverflow();assert.equal(await p.locator('.plots>div').count(),4);await shot('trend');
 await p.selectOption('#mode',{index:11});assert.equal(await p.locator('.plots>div').count(),4);
 const combined=await download('export');
 p.once('dialog',d=>d.accept());await act('erase');await p.waitForFunction(()=>records.length===0);assert.equal(await count(),0);
 await upload(combined);assert.equal(await count(),total);await upload(old);assert.equal(await count(),total);
 await go('home');await click('[data-filter="memory"]');assert.equal(await p.locator('#gallery button').count(),2);await go('about');assert.equal(await p.locator('details').count(),7);
 console.log('archive passed with',total-n,'v12 records');
 await p.evaluate(()=>{const tm=window.setTimeout;window.setTimeout=(f,n,...args)=>tm(f,active?Math.min(85,n):n,...args);});
 for(const mode of ['word','ink']){
   await go('home');await click('[data-filter="all"]');await go('stroop');await act('rule-'+mode);await act('size-8');await act('start');
   for(let i=0;i<16;i++){
     const answer=await p.evaluate(meaning=>{
       const word=document.querySelector('.stroop-word'),buttons=[...document.querySelectorAll('.choice-row button')];
       const probe=document.createElement('span');
       return buttons.findIndex((b,j)=>{
         if(meaning)return b.ariaLabel===word.innerText||b.getAttribute('aria-label')===word.innerText;
         probe.style.color=stroopColors()[j][1];return probe.style.color===getComputedStyle(word).color;
       });
     },mode==='word');
     assert.ok(answer>=0);await press(String(answer+1));
   }
   await expire();await finish('stroop');assert.equal(await p.evaluate(()=>normalizeRecord(records[0]).value),16);
 }
 await go('home');await p.evaluate(fastVoices);await go('nback');await p.selectOption('#nb-mode','adaptive');await p.selectOption('#nb-level','2');
 await act('start');await p.waitForSelector('.result');
 assert.match(await p.innerText('.result'),/No responses/);await act('next-n');
 assert.match(await p.innerText('.stimulus-line'),/21/);
 await p.waitForSelector('.result');
 assert.equal(await p.evaluate(()=>records[0].mode),'1-back-audio-outer-v2-skipped');
 console.log('new Stroop and N-back modes passed');

 assert.deepEqual(errors,[]);console.log("PASS");
 }catch(e){console.error(e,await p.locator('body').innerText({timeout:1500}).then(s=>s.slice(0,700)).catch(()=>p.url()));process.exitCode=1;}
 finally{await browser.close();}
})();
