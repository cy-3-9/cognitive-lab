'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const type=require('playwright')[process.env.BROWSER||'chromium'];
const key='cognitive-lab-v2';
const server=http.createServer((req,res)=>{
  const file=new URL(req.url,'http://localhost').pathname.slice(1);
  if(!/^(?:index\.html|[\w-]+\.css|src\/[\w-]+\.js|assets\/[\w-]+\.svg)$/.test(file)||!fs.existsSync(file)){
    res.writeHead(404);return res.end();
  }
  res.setHeader('Content-Type',({'.js':'text/javascript','.html':'text/html','.svg':'image/svg+xml','.css':'text/css'})[path.extname(file)]);
  fs.createReadStream(file).pipe(res);
});
async function story(p,text){
  await p.goto(url,{waitUntil:'domcontentloaded'});await p.click('main [data-page=story]');await p.click('[data-do=start]');await p.fill('textarea',text);
}
async function save(p){
  await p.click('[data-do=save]');await p.waitForSelector('.save-status');
}
const raw=p=>p.evaluate(k=>localStorage.getItem(k),key);
const stories=async p=>JSON.parse(await raw(p)).records.map(r=>r.extra.story).sort();
const historyPage=p=>p.evaluate(()=>navigate('history',true));
async function download(p,id){
  const [d]=await Promise.all([p.waitForEvent('download'),p.click('[data-do='+id+']')]);
  return fs.readFileSync(await d.path(),'utf8');
}
let url;
(async()=>{
  const b=await type.launch(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{});
  try{
    await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
    url='http://127.0.0.1:'+server.address().port+'/index.html';
    const c=await b.newContext(),p=await c.newPage(),q=await c.newPage();
    c.setDefaultTimeout(16000);
    await q.goto(url,{waitUntil:'domcontentloaded'});await story(p,'A');await save(p);
    const original=await raw(p);
    await historyPage(p);
    assert.match(await p.innerText('.archive-title'),/请勿使用无痕模式/);
    await q.click('#language');assert.equal(await raw(q),original);
    await q.waitForFunction(()=>records.length===1);
    await Promise.all([story(p,'B'),story(q,'C')]);
    await Promise.all([save(p),save(q)]);
    assert.deepEqual(await stories(p),['A','B','C']);
    await historyPage(p);await historyPage(q);
    assert.match(await q.innerText('.archive-title'),/private browsing/);
    assert.equal(await p.locator('details.backup-info').count(),2);
    await q.evaluate(()=>{window.stale=records;});
    await p.locator('#record-list>details>summary').first().click();
    p.once('dialog',d=>d.accept());await p.click('[data-do=remove-0]');
    await q.waitForFunction(()=>records.length===2);
    assert.equal(await q.evaluate(()=>ArchiveStore.replace(window.stale,[])),'changed');
    const backup=JSON.parse(await download(p,'export'));
    assert.equal(backup.records.length,2);
    p.once('dialog',d=>d.accept());await p.click('[data-do=erase]');
    await q.waitForFunction(()=>records.length===0);await q.click('#menu-handle');await q.click('#language');
    assert.deepEqual(await stories(p),[]);
    assert.match(await q.evaluate(x=>mergeArchive(x,window.stale),backup),/取消|changed/);
    assert.deepEqual(await stories(q),[]);
    await p.evaluate(x=>mergeArchive(x),backup);
    await q.waitForFunction(()=>records.length===2);await q.reload({waitUntil:'domcontentloaded'});
    const restored=await stories(p);assert.equal(restored.length,2);
    console.log('PASS concurrent saves, language, stale clear/import, deletion and restore');
    await q.close();
    const prior=JSON.stringify({...JSON.parse(original),lang:'en'});
    await p.evaluate(([k,v])=>{localStorage.clear();localStorage.setItem(k,v);},[key,prior]);await p.reload({waitUntil:'domcontentloaded'});
    assert.equal(await p.getAttribute('html','lang'),'en');
    await p.click('#language');await p.reload({waitUntil:'domcontentloaded'});assert.equal(await raw(p),prior);
    assert.equal(await p.getAttribute('html','lang'),'zh-CN');
    await story(p,'quota');
    await p.evaluate(k=>{
      const write=Storage.prototype.setItem;
      Storage.prototype.setItem=function(name,value){
        if(name===k)throw new DOMException('full','QuotaExceededError');
        return write.call(this,name,value);
      };
      window.restoreWrite=()=>{Storage.prototype.setItem=write;};
    },key);
    await save(p);assert.match(await p.innerText('.save-status'),/失败/);await historyPage(p);
    assert.ok(await p.isVisible('.archive-warning'));assert.equal(await raw(p),prior);
    assert.equal(JSON.parse(await download(p,'export')).records.length,2);
    p.once('dialog',d=>d.accept());await p.click('[data-do=erase]');await p.waitForFunction(()=>document.querySelector('#notice').textContent);
    assert.equal(await raw(p),prior);assert.equal(await p.evaluate(()=>records.length),2);
    await p.evaluate(()=>window.restoreWrite());await p.click('[data-do=retry-save]');
    await p.waitForSelector('.archive-warning',{state:'detached'});
    assert.deepEqual(await stories(p),['A','quota']);
    console.log('PASS 2.3.1 migration, quota warning, failed delete rollback and unsaved export');
    for(const originalData of ['{broken',JSON.stringify({records:[null,...JSON.parse(original).records]})]){
      await p.evaluate(([k,v])=>localStorage.setItem(k,v),[key,originalData]);
      await p.goto(url,{waitUntil:'domcontentloaded'});await p.click('#language');await historyPage(p);
      assert.ok(await p.isVisible('.archive-warning'));assert.equal(await download(p,'raw'),originalData);
      if(originalData!=='{broken')assert.equal(JSON.parse(await download(p,'export')).records.length,1);
      assert.equal(await raw(p),originalData);
    }
    await story(p,'recover');await save(p);await historyPage(p);
    assert.equal(JSON.parse(await download(p,'export')).records.length,2);
    assert.ok(await p.isVisible('.archive-warning'));assert.equal(await raw(p),await download(p,'raw'));
    await c.close();
    console.log('PASS unreadable and partially damaged archives protected, salvage and raw export');
  }finally{server.close();await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
