'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium,firefox,webkit}=require('playwright');
const type={chromium,firefox,webkit}[process.env.BROWSER||'chromium'];
const url=require('node:url').pathToFileURL(path.join(process.cwd(),'index.html')).href;
(async()=>{
 const launchOptions={headless:true};
 if(process.env.CHROME_PATH)launchOptions.executablePath=process.env.CHROME_PATH;
 const browser=await type.launch(launchOptions);
 const p=await browser.newPage({viewport:{width:1484,height:732}}),errors=[];
 p.setDefaultTimeout(process.env.BROWSER==='webkit'?10000:4200);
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

 try{
 await p.goto(url);

 const press=k=>p.keyboard.press(k);
 const saved=()=>p.evaluate(()=>loadLocal(cardSlot));
 const configure=()=>click('#configure>summary');
 const end=async()=>{await act('end');await act('confirm');await p.waitForSelector('.audit');};
 const discard=async()=>{
   const started=(await saved()).rows.length;
   await act('new');
   if(started){p.once('dialog',d=>d.accept());await act('discard');}
   else assert.equal(await p.locator('[data-do="resume"]').count(),0);
   assert.equal(await saved(),null);
 };
 const size=async(width,height)=>p.setViewportSize({width,height});
 const fits=async()=>{
   const layout=await p.evaluate(()=>[innerWidth,document.documentElement.scrollWidth]);
   assert.ok(layout[1]<=layout[0]+1,'Overflow '+layout);
 };
 const play=async(correct=true)=>{
   const [left,count]=await p.evaluate(ok=>{
     const s=loadLocal(cardSlot);
     return [Sorting.left(s.rule,s.auto?s.card:s.manual,s.previous)===ok,s.rows.length];
   },correct);
   await p.waitForTimeout(165);
   await press(left?'ArrowLeft':'ArrowRight');
   const s=await saved();
   assert.equal(s.rows.length,count+1);assert.equal(s.rows.at(-1).correct,correct);
   return s;
 };
 const hidden=async()=>{
   assert.equal(await p.locator('.goal,.pace,.deck-picker,[data-do="auto"],[data-do="verify"],[data-do="ask"],#noise-cue').count(),0);
   assert.equal(await p.locator('.meters>div').count(),2);
   assert.doesNotMatch(await p.innerText('#guess'),/•/);
   assert.doesNotMatch(await p.innerText('.live'),/连对|正确率|已切换|切换次数|旧规则|原规则/);
 };
 const audit=()=>p.evaluate(()=>Sorting.review(records[0].extra.session));
 await p.context().setOffline(true);
 await go('cards');
 for(const i of [0,1,2,3]){
   await act('quick'+i);
   const c=(await saved()).cfg;
   assert.equal(c.ids.length,[3,6,7,15][i]);assert.equal(c.dynamic,i===3);
   assert.equal(c.noise,false);assert.equal(c.play,'practice');
   await discard();
 }
 await act('lessons');
 for(const i of [0,1,2,3,4,5,6,7]){
   await act('lesson-step-'+i);
   assert.equal(await p.locator('.lesson-focus li').count(),[3,4,5,6,7,9,15,15][i]);
   const answers=[];
   for(let k=0;k<3;k++){
     await act('lesson-card-'+k);
     answers.push(await p.getAttribute('[data-do="lesson-card-'+k+'"]','data-answer'));
   }
   assert.deepEqual(answers.sort(),['same','same','split']);
   await act('lesson-shuffle');assert.equal(await p.locator('[data-answer]').count(),0);
   await fits();
 }
 await act('lesson-step-1');await act('lesson-start');
 assert.deepEqual((await saved()).cfg.ids,[1,2,3,5]);
 await play(false);await end();assert.equal((await audit()).oldRate,null);
 assert.equal(await p.innerText('.report-line strong'),'—');
 await act('next-level');assert.deepEqual((await saved()).cfg.ids,[1,2,3,4,5]);
 await discard();
 console.log('PASS direct levels, eight examples, next step and no-switch report');

 await configure();await act('level4');await act('clear');await click('#r1');await click('#r2');await act('start');
 await play(false);let immediate;
 for(let i=0;i<12;i++){
   immediate=await play();
   if(immediate.changes.length)break;
 }
 assert.equal(immediate.changes.length,1);const switchTurn=immediate.changes[0].turn;
 await end();let note=await p.locator('.report-example .report-note').first().innerText();
 assert.match(note,new RegExp('第 '+switchTurn+' 张后发生切换'));
 assert.match(note,/此前.*原规则阶段.*此后.*新规则/);assert.doesNotMatch(note,/刚刚切换/);
 await act('more');await play();await end();note=await p.locator('.report-example .report-note').first().innerText();
 assert.match(note,/第一张能区分两条规则/);assert.doesNotMatch(note,/还没有在新规则下计分/);
 console.log('PASS switch-boundary report before and after new-rule scoring');

 // Two opposite rules make every card after a switch a reliable comparison.
 await go('home');await go('cards');await configure();await act('level4');await act('clear');await click('#r1');await click('#r2');
 await click('#auto');await p.selectOption('#goal','accuracy');await act('experiment');
 assert.ok(await p.isChecked('#auto'));assert.ok(await p.isDisabled('#auto'));assert.ok(await p.isDisabled('#probe'));
 await act('practice');assert.equal(await p.isChecked('#auto'),false);
 await act('experiment');await act('start');await hidden();
 await press('v');await press('q');assert.equal((await saved()).verify,false);
 await act('pause');assert.equal(await p.locator('#modal .guide').count(),0);
 assert.doesNotMatch(await p.innerText('#modal'),/本局固定规则|奇左偶右/);await press('Escape');
 await press('g');assert.equal(await p.locator('#modal .eligible').count(),0);
 await p.waitForTimeout(250);await press('1');
 assert.equal((await saved()).guess,'1');assert.ok((await saved()).pending>=240);
 let s;
 for(let i=1;i<=20;i++){
   s=await play();
   assert.equal(await p.evaluate(()=>Sorting.stats(loadLocal(cardSlot)).met),i===20);
   if(s.rows.at(-1).switch)await hidden();
 }
 await press('q');await press('v');await hidden();
 assert.equal(await p.locator('dialog[open]').count(),0);assert.equal((await saved()).assisted,false);
 assert.ok(s.changes.length>=2);await shot('22-blind');await end();
 assert.equal(await p.locator('[data-do="more"]').count(),0);
 assert.equal(await p.locator('.report-changes details').count(),s.changes.length);
 assert.match(await p.innerText('.report-label'),/✓/);
 const report=await audit();
 assert.ok(report.evidenceCount>=2);
 assert.equal(report.changes[0].firstEvidence,s.changes[0].turn+1);
 assert.equal(await p.innerText('.report-line strong'),(report.evidenceMs/1000).toFixed(2)+' s');
 await click('.report-changes summary');await fits();await shot('22-multi');
 await go('history');await click('#chart summary');
 const cellText=await p.locator('#chart tbody tr').last().locator('td').allTextContents();
 assert.equal(cellText.at(-2),(report.evidenceMs/1000).toFixed(2)+' s');
 assert.equal(cellText.at(-1),String(report.evidenceCount));
 const wait=p.waitForEvent('download');await act('csv');
 const csv=fs.readFileSync(await (await wait).path(),'utf8').trim().split('\n');
 assert.ok(csv[1].trim().endsWith('"'+Number((report.evidenceMs/1000).toFixed(2))+'","'+report.evidenceCount+'"'));
 console.log('PASS experiment restrictions, timing, goal, review, trend table and CSV');

 await go('home');await go('cards');await configure();await act('reset');
 await act('start');
 const first=(await saved()).card;
 await press('v');assert.equal(await p.locator('[data-suit]').count(),4);assert.equal(await p.locator('[data-rank]').count(),13);
 await click('[data-suit="1"]');await click('[data-rank="13"]');
 const held=await saved();assert.equal(held.hold.auto,true);assert.equal(held.explored,false);
 assert.deepEqual(held.manual,{suit:1,rank:13});
 await p.reload({waitUntil:'domcontentloaded'});await go('cards');await act('resume');s=await saved();
 await p.evaluate(()=>{window.pulses=[];navigator.vibrate=pattern=>window.pulses.push(pattern);});
 assert.deepEqual(s.hold,held.hold);assert.deepEqual(s.manual,held.manual);
 await press('Escape');s=await saved();assert.equal(s.verify,false);assert.equal(s.credits,2);
 assert.deepEqual(s.card,first);assert.equal(s.pending,held.hold.pending);
 await press('v');await p.fill('#quick-rank','D10');await press('Enter');s=await play();
 assert.equal(s.explored,false);assert.equal(s.credits,1);assert.ok(s.auto);
 assert.deepEqual(s.previous,{rank:10,suit:2});assert.deepEqual(s.card,first);
 assert.equal(s.scoredElapsed,0);assert.equal(s.streak,0);
 await act('auto');await click('[data-suit="3"]');await click('[data-rank="11"]');
 await press('v');await click('[data-suit="1"]');await click('[data-rank="2"]');
 s=await play(false);
 assert.deepEqual(s.manual,{suit:3,rank:11});assert.deepEqual(s.previous,{suit:1,rank:2});
 assert.deepEqual(await p.evaluate(()=>window.pulses),[10,[15,10,15]]);
 assert.equal(s.credits,0);assert.equal(s.auto,false);assert.equal(s.explored,true);
 assert.equal(await p.isDisabled('[data-do="verify"]'),true);await press('v');assert.equal((await saved()).verify,false);
 await p.fill('#quick-rank','H0');await act('left');assert.equal((await saved()).rows.length,2);
 await p.fill('#quick-rank','CA');await press('Enter');s=await play();assert.equal(s.rows.at(-1).card.rank,1);
 await act('auto');assert.deepEqual((await saved()).card,first);
 for(let i=2;i<=5;i++)s=await play();
 assert.equal(s.credits,1);
 await press('v');await press('q');await act('flag');assert.equal((await saved()).verify,true);
 await press('v');await end();
 assert.match(await p.innerText('.report-label'),/手选.*已验证.*辅助/);
 await act('again-cards');assert.equal((await saved()).cfg.probe,'budget');await discard();
 console.log('PASS probe cancel and resume, manual and automatic cards, credits and inspection');

 await configure();await p.selectOption('#probe','streak');await act('start');
 for(let i=0;i<3;i++){
   assert.ok(await p.isDisabled('[data-do="verify"]'));s=await play();
 }
 assert.equal(s.streak,3);assert.ok(s.threshold>=4);await press('v');assert.ok((await saved()).verify);
 await act('pause');await act('leave');
 // Restore a 2.1 in-progress probe, with no separate pending card or scored clock.
 await p.evaluate(()=>{
   const old=loadLocal(cardSlot);
   delete old.cfg.play;delete old.cfg.probe;delete old.credits;delete old.scoredElapsed;delete old.hold;
   old.auto=true;old.pending=123;
   saveLocal(cardSlot,old);
 });
 await p.reload({waitUntil:'domcontentloaded'});await go('cards');await act('resume');s=await saved();
 assert.equal(s.cfg.probe,'streak');assert.ok(s.verify);assert.equal(s.auto,false);assert.equal(s.hold.pending,123);
 assert.equal(s.scoredElapsed,s.rows.reduce((a,b)=>a+b.rt,0));
 await p.fill('#quick-rank','H7');await press('Enter');const restored=await play();
 assert.equal(restored.auto,true);assert.equal(restored.pending,123);assert.equal(restored.streak,3);
 assert.deepEqual(restored.card,s.card);await end();
 console.log('PASS classic unlock and 2.1 resume');

 await go('cards');await click('#menu-handle');await click('#language');
 for(const [width,height] of [[320,568],[390,844],[1280,720],[1484,732]]){
   await size(width,height);await fits();
   await click('.config>details:last-of-type>summary');
   assert.equal(await p.locator('.guide .reference li').count(),15);
   assert.match(await p.innerText('.guide'),/20 scored/);await fits();
   await act('lessons');await fits();
   if(width<800)await p.selectOption('#lesson-index','6');else await act('lesson-step-6');
   await act('lesson-card-1');await fits();await act('lesson-start');
   assert.equal((await saved()).cfg.step,6);await fits();
   await act('focus');await act('verify');await fits();
   const box=await p.locator('.drop-zones').boundingBox();
   assert.ok(box.y+box.height<=height+1,'buttons below fold at '+width);
   await act('verify');await act('focus');await fits();
   await play();await end();await fits();
   assert.doesNotMatch(await p.innerText('.audit'),/NaN|undefined|0 \/ 0/);
   await go('cards');
 }
 console.log('PASS English instructions, focused controls and reports at four sizes');

 assert.deepEqual(errors,[]);console.log("PASS");
 }catch(e){console.error(e,await p.locator('body').innerText().then(s=>s.slice(0,700)));process.exitCode=1;}
 finally{await browser.close();}
})();
