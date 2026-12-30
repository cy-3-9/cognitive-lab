'use strict';
// Keep only unsaved rounds in the overlay. Never merge a stale tab's entire history.
const ArchiveStore=(()=>{
  const key='cognitive-lab-v2',languageKey='lab-language-v1';
  let raw,pending=[],fault='',legacyLanguage,busy=0;
  function apply(list,r){
    return [r,...(r.uid?list.filter(x=>x.uid!==r.uid):list)];
  }
  function refresh(){
    let next;
    try{next=localStorage.getItem(key);}
    catch{fault='blocked';return false;}
    if(next===raw&&fault!=='blocked')return false;
    const valid=[];
    fault='';
    try{
      const data=next===null?{records:[]}:JSON.parse(next);
      const rows=Array.isArray(data)?data:data.records;
      if(!Array.isArray(rows)||data.schemaVersion!=null&&data.schemaVersion!==BACKUP_SCHEMA_VERSION)throw Error();
      legacyLanguage=data.lang;
      for(const r of rows){
        try{valid.push(normalizeRecord(r));}catch{fault='damaged';}
      }
    }catch{fault='damaged';}
    raw=next;
    records=pending.reduce(apply,valid);
    return true;
  }
  function start(){
    refresh();
    lang=(loadLocal(languageKey)??legacyLanguage)==='en'?'en':'zh';
    function sync(){
      if(refresh()&&page==='history')historyPage();
    }
    addEventListener('storage',e=>{if(e.key===key||e.key===null)sync();});
    addEventListener('pageshow',sync);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync();});
  }
  function language(){
    if(!saveLocal(languageKey,lang))alert(tr('语言只在当前页面生效。','Language will change for this tab only.'));
  }
  function write(list){
    if(fault)return false;
    try{
      if(localStorage.getItem(key)!==raw)return false;
      // Preserve the preference of a 2.3.1 user who has never used the new switch.
      const next=JSON.stringify({records:list,lang:legacyLanguage});
      localStorage.setItem(key,next);
      raw=next;records=list;pending=[];
      return true;
    }catch{return false;}
  }
  // Web Locks serializes read-modify-write across tabs. Older/file browsers
  // without it still re-read immediately and compare before writing.
  async function exclusive(fn){
    busy++;
    try{
      let entered=false;
      try{
        if(navigator.locks)return await navigator.locks.request(key,()=>{entered=true;return fn();});
      }catch(error){if(entered)throw error;}
      return fn();
    }finally{busy--;}
  }
  function append(record){
    return exclusive(()=>{
      refresh();
      pending=apply(pending,record);
      records=apply(records,record);
      return write(records);
    });
  }
  function replace(expected,list){
    return exclusive(()=>{
      refresh();
      if(expected!==records)return 'changed';
      return write(list)?'ok':'failed';
    });
  }
  function warning(){
    if(fault==='damaged')return tr('部分档案无法读取，原始数据已保留。请下载原始数据，并导出能读取的记录。','Some records could not be read. The original data is intact. Download it and export any readable records.');
    if(fault==='blocked')return tr('浏览器无法访问网站存储。请在离开前导出本页记录。','Browser storage is unavailable. Export your records before leaving.');
    if(pending.length)return tr('有记录尚未保存。请先导出 JSON，刷新或关闭页面会丢失这些记录。','Some records are unsaved. Export JSON before refreshing or closing this page.');
    return '';
  }
  return {start,refresh,language,append,replace,warning,
    get damaged(){return fault==='damaged';},
    get retryable(){return !fault&&pending.length>0;},
    get inFlight(){return busy>0||pending.length>0;},
    downloadRaw(){if(fault==='damaged')download('-original.txt',raw,'text/plain;charset=utf-8');}
  };
})();

function download(name,content,type){
  const url=URL.createObjectURL(new Blob([content],{type}));
  const a=document.createElement('a');a.href=url;a.download='cognitive-lab-'+Date.now()+name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
}
function exportCSV(){
  const rows=[t(['日期|实验|模式|结果|用时秒|旧规则错误占比%|平均适应秒|平均反应毫秒|切换次数|误点|从首次有效分歧到连对三张的平均秒数|有效段数','Date|Experiment|Mode|Result|Seconds|Old rule errors %|Adaptation s|Response ms|Switches|Misses|Seconds to three hits from first unaltered disagreement|Segments used']).split('|')];
  for(const r of records){
    const s=r.extra?.session,a=s?Sorting.review(s):null,v=r.extra?.legacy;
    rows.push([new Date(r.date).toLocaleString(),t(byId(r.id).title),modeName(r),r.display,v?'':round(r.duration/1000,2),
      a?.oldRate!=null?round(a.oldRate,1):v?.perRate,a?.avg!=null?round(a.avg/1000,2):v?.time,a?.rt!=null?round(a.rt):v?.rt,s?.changes.length??v?.switchCount,r.extra?.errors,
      a?.evidenceMs!=null?round(a.evidenceMs/1000,2):'',a?.evidenceCount]);
  }
  const quote=x=>'"'+String(x??'').replace(/^\s*[=+@-]/,"'$&").replace(/"/g,'""')+'"';
  download('.csv','\ufeff'+rows.map(r=>r.map(quote).join(',')).join('\r\n'),'text/csv;charset=utf-8');
}
function normalizeRecord(r){
  if(!r||typeof r!=='object')throw Error();
  if(!r.id&&r.acc!=null&&r.time!=null&&r.rt!=null){
    const date=new Date(r.date).getTime(),value=Number(r.acc);
    const legacy={time:Number(r.time),rt:Number(r.rt)};
    for(const k of ['perRate','switchCount'])if(r[k]!=null)legacy[k]=Number(r[k]);
    if(!Number.isFinite(date)||![value,...Object.values(legacy)].every(n=>Number.isFinite(n)&&n>=0)||value>100)throw Error();
    return {id:'cards',mode:'v12',date,duration:0,value,display:value+'%',extra:{legacy}};
  }
  if(!byId(r.id)||typeof r.mode!=='string'||typeof r.display!=='string'||![r.value,r.duration,r.date].every(v=>Number.isFinite(v)&&v>=0)||!Number.isFinite(new Date(r.date).getTime())||!r.extra)throw Error();
  const x=r.extra;
  if(r.meta!=null){
    const m=r.meta;
    if(typeof m!=='object'||Array.isArray(m)||typeof m.appVersion!=='string'||!(m.seed===null||typeof m.seed==='string')||!Array.isArray(m.visibility)||m.visibility.some(v=>!v||typeof v!=='object'||!Number.isFinite(v.hiddenAt)||v.hiddenAt<0||!(v.visibleAt===null||Number.isFinite(v.visibleAt)&&v.visibleAt>=v.hiddenAt)))throw Error();
  }
  if((x.session||x.legacy)&&r.id!=='cards')throw Error();
  if(r.id==='cards'){
    if(x.session){
      const s=x.session;
      if(!s.cfg||!Array.isArray(s.rows)||!s.rows.length||!Array.isArray(s.changes)||!Sorting.rules.has(s.rule)||s.uid!==r.uid||
        s.changes.some(c=>!Number.isInteger(c.turn)||!Sorting.rules.has(c.from)||!Sorting.rules.has(c.to)||!(c.adapt==null||Number.isFinite(c.adapt)))||
        s.rows.some(row=>!Number.isInteger(row.turn)||!deck.some(c=>row.card.rank===c.rank&&row.card.suit===c.suit)||!Sorting.rules.has(row.rule)||!Number.isFinite(row.rt)||typeof row.correct!=='boolean'||typeof row.isLeft!=='boolean'||!Number.isInteger(row.segment)))throw Error();
      cardReport(s);
    }else if(x.legacy){
      if(!Object.values(x.legacy).every(v=>Number.isFinite(v)))throw Error();
    }else{
      if(!Array.isArray(x.rows)||x.rows.some(r=>!Number.isInteger(r.actual)||!LAB_DATA.rules[r.actual]||!deck.some(c=>c.rank===r.c.rank&&c.suit===r.c.suit)))throw Error();
      cardLog(x.rows);
    }
  }
  if(r.id==='schulte'&&x.config){
    if(!Number.isInteger(x.errors)||!x.splits.every(s=>Number.isInteger(s.errors)&&Number.isFinite(s.ms)))throw Error();
    tableResult(x,r.duration);
  }
  if(r.id==='story'){
    if(!Array.isArray(x.prompts)||x.prompts.some(w=>typeof w!=='string')||typeof x.story!=='string')throw Error();
    if(x.format===2||/^story-[357](?:-[12])?$/.test(r.mode)){
      if(x.format!==2||![3,5,7].includes(x.prompts.length)||new Set(x.prompts).size!==x.prompts.length||
        !x.story.trim()||x.story.length>6000||![undefined,0,1,2].includes(x.level)||r.mode!==storyMode(x)||r.value!==0)throw Error();
    }else if(!Array.isArray(x.senses)||!x.senses.every(i=>Number.isInteger(i)&&LAB_DATA.senses[i]))throw Error();
  }
  if(r.id==='cards'&&!x.session&&!x.legacy&&x.route!=null&&(!Array.isArray(x.route)||x.route.some(i=>!Number.isInteger(i)||!LAB_DATA.rules[i])))throw Error();
  if(r.id==='logic'&&x.puzzle!=null){
    const puzzle=LAB_DATA.puzzles.find(p=>p.id===x.puzzle);
    if(typeof x.puzzle!=='string'||!Number.isInteger(x.selected)||typeof x.correct!=='boolean'||!Array.isArray(x.tests))throw Error();
    if(puzzle&&(!puzzle.options[x.selected]||x.correct!==(x.selected===puzzle.answer)))throw Error();
    if(x.tests.some(t=>!Array.isArray(t?.ns)||t.ns.length!==3||!t.ns.every(Number.isInteger)||typeof t.valid!=='boolean'||puzzle&&t.valid!==puzzle.ok(...t.ns)))throw Error();
  }
  if(r.id==='recall'&&(x.study!=null||x.format===2||/^(zh|en)-\d+$/.test(r.mode))){
    if(![x.study,x.test,x.selected].every(Array.isArray)||[...x.study,...x.test,...x.selected].some(v=>typeof v!=='string'))throw Error();
    if(x.format===2||/^(zh|en)-\d+$/.test(r.mode)){
      const n=x.study.length,groups=Math.ceil(n/12),hits=x.selected.filter(w=>x.study.includes(w)).length;
      if(x.format!==2||![6,12,24,48].includes(n)||!['zh-'+n,'en-'+n].includes(r.mode)||x.test.length!==n||
         !Array.isArray(x.packIds)||x.packIds.length!==groups||!Array.isArray(x.lureWords)||x.lureWords.length!==groups||
         typeof x.repeat!=='boolean'||[x.study,x.test,x.selected,x.packIds].some(a=>new Set(a).size!==a.length)||
         !x.selected.every(w=>x.test.includes(w))||x.hits!==hits||x.wrong!==x.selected.length-hits||
         r.value!==pct(hits+(n===6?3:groups*5)-x.wrong,n))throw Error();
      const word=pair=>pair[r.mode.startsWith('zh')?0:1];
      x.packIds.forEach((id,j)=>{
        const pack=LAB_DATA.lexicons[id];
        if(!Number.isInteger(id)||!pack||x.lureWords[j]!==word(pack.lure)||!x.test.includes(word(pack.lure))||
          !x.study.slice(j*12,j*12+12).every(w=>pack.words.map(word).includes(w))||
          x.test.filter(w=>pack.foils.map(word).includes(w)).length!==(n===6?2:4)||
          x.test.filter(w=>pack.words.map(word).includes(w)&&x.study.includes(w)).length!==(n===6?3:7))throw Error();
      });
    }else if(x.packId!=null){
      const list=LAB_DATA.lexicons[x.packId],hits=x.selected.filter(w=>x.study.includes(w)).length;
      if(!Number.isInteger(x.packId)||!list||typeof x.repeat!=='boolean'||!list.lure.includes(x.lureWord)||!x.test.includes(x.lureWord)||
        x.study.length!==12||x.test.length!==12||!list.words.every(pair=>pair.some(w=>x.study.includes(w)))||
        x.test.filter(w=>x.study.includes(w)).length!==7||!x.selected.every(w=>x.test.includes(w))||
        [x.test,x.selected].some(words=>new Set(words).size!==words.length)||x.hits!==hits||x.wrong!==x.selected.length-hits||
        x.lure!==x.selected.includes(x.lureWord)||r.value!==pct(hits+5-x.wrong,12))throw Error();
    }
  }
  if(r.id==='stroop'&&!validStroop(r))throw Error();
  if(r.id==='nback'&&!NBack.valid(r))throw Error();
  modeName(r);
  return r;
}
function backupRecords(input){
  if(Array.isArray(input))return input;
  if(input&&typeof input==='object'&&input.schemaVersion===BACKUP_SCHEMA_VERSION&&Array.isArray(input.records))return input.records;
  throw Error();
}
async function mergeArchive(input,expected=records){
  const list=backupRecords(input);
  const occurrences=new Map();
  const incoming=list.map(normalizeRecord).map(r=>{
    // Imported summaries stay readable but are not local comparison samples.
    if(r.localTable){r={...r};delete r.localTable;}
    if(!r.extra.legacy||r.uid)return r;
    // v12 had day precision and no ID. Preserve repeated rows within a backup.
    const row=JSON.stringify([r.date,r.value,r.extra.legacy]);
    const copy=(occurrences.get(row)||0)+1;
    occurrences.set(row,copy);
    return {...r,uid:'v12-'+row+'-'+copy};
  });
  const items=records.slice();
  const fingerprint=r=>r.uid||JSON.stringify([r.id,r.mode,r.date,r.duration,r.value,r.extra]);
  const seen=new Map(items.map((r,i)=>[fingerprint(r),i]));
  let added=0,updated=0;
  for(const r of incoming){
    const k=fingerprint(r);
    if(!seen.has(k)){seen.set(k,items.length);items.push(r);added++;}
    else if(r.uid&&r.date>items[seen.get(k)].date){items[seen.get(k)]=r;updated++;}
  }
  const status=await ArchiveStore.replace(expected,items.sort((a,b)=>b.date-a.date));
  if(status==='changed')return archiveChanged();
  if(status!=='ok')throw Error();
  return tr('新增 ','Added ')+added+tr(' 条，更新 ','. Updated ')+updated+tr(' 条，跳过重复 ','. Skipped duplicates ')+(list.length-added-updated);
}
function metaInfo(r){
  if(!r.meta)return '';
  const m=r.meta,hidden=m.visibility||[],total=hidden.reduce((sum,v)=>sum+(v.visibleAt==null?0:v.visibleAt-v.hiddenAt),0);
  return '<p class="session-meta"><code>'+esc(m.appVersion)+'</code> · '+tr('种子','Seed')+' <code>'+esc(m.seed??'—')+'</code>'+
    (hidden.length?'<br>'+tr('后台中断 ','Background interruptions ')+hidden.length+' · '+msText(total):'')+'</p>';
}
function detail(r,prefix=''){
  const x=r.extra;
  if(r.id==='cards'){
    if(x?.session)return cardReport(x.session,prefix);
    if(x?.rows)return cardLog(x.rows);
    if(x?.legacy){
      const v=x.legacy;
      return numbers([v.time>0?v.time+' s':'—',tr('适应时间','Adaptation')],[v.rt+' ms',tr('平均用时','Mean response')],[cardRate(v.perRate),tr('旧规则错误占比','Old-rule share')],[v.switchCount??'—',tr('切换','Changes')]);
    }
  }
  if(r.id==='nback'&&x)return nbackReview(x);
  if(r.id==='recall'&&x?.study)return recallSummary(x);
  if(r.id==='logic'&&x?.puzzle)return logicSummary(x);
  if(r.id==='story'&&x.format===2)return storyView(x);
  if(r.id==='stroop'&&[2,3].includes(x.format))return stroopResult(x);
  if(r.id==='stroop'&&Array.isArray(x?.answers)&&x.answers.every(a=>a.target!=null))return stroopSummary(x.answers,r.mode);
  if(r.id==='schulte'&&x?.config)return tableResult(x,r.duration);
  if(r.id==='story')return '<p>'+x.prompts.map(esc).join(' · ')+' / '+x.senses.map(j=>t(LAB_DATA.senses[j])).join(' · ')+'</p><blockquote>'+esc(x.story)+'</blockquote>';
  return '';
}
function briefMode(r){
  const x=r.extra,c=x?.config;
  if(r.id==='schulte'&&c){
    const label=(k)=>tableOptions()[k].find(v=>v[0]===c[k])?.[1];
    return [c.n+'×'+c.n,c.kind!=='numbers'&&label('kind'),c.order!=='up'&&label('order'),c.shuffle&&tr('洗牌','Shuffle'),c.dot&&tr('中心点','Dot')].filter(Boolean).join(' ');
  }
  if(r.id==='nback'&&x?.protocol===2)return x.n+'-back '+nbackLabel(x.cue)+' '+(x.pace||(x.adaptive?3:2.5))+'s';
  if(r.id==='stroop'&&[2,3].includes(x?.format))return [x.rule==='word'?tr('读字','Word'):tr('辨色','Ink'),x.size+tr('色',' colors'),fixedStroop(x)?x.count+tr('题',' trials'):x.seconds+'s'+(x.format===2?tr(' 旧版',' legacy'):'')].join(' ');
  if(x?.session)return [playTitle(x.session.cfg),cardStage(x.session.cfg)].join(' ');
  return modeName(r);
}
function trendPicker(unique){
  const used=new Map();
  return '<select id="mode" aria-label="'+tr('选择实验和设置','Select task and settings')+'">'+unique.map((key,i)=>{
    const r=records.find(row=>row.id+'/'+row.mode===key);
    const title=t(byId(r.id).title),long=title+' · '+modeName(r);
    let name=title+' · '+briefMode(r);
    const limit=lang==='zh'?18:34;
    if(name.length>limit)name=name.slice(0,limit-1)+'…';
    const n=(used.get(name)||0)+1;used.set(name,n);
    return '<option value="'+i+'" title="'+esc(long)+'">'+esc(name)+(n>1?' ('+n+')':'')+'</option>';
  }).join('')+'</select>';
}
function archiveChanged(){
  return tr('档案已在其他页面更新，本次操作已取消。请核对后重试。','The archive changed in another tab. Review it and try again.');
}
function historyPage(focusRecord){
  ArchiveStore.refresh();
  const expected=records,warning=ArchiveStore.warning();
  async function replace(list){
    const status=await ArchiveStore.replace(expected,list);
    if(page!=='history')return;
    historyPage();
    if(status!=='ok')$('notice').textContent=status==='changed'?archiveChanged():
      tr('操作失败，原档案未改动。请先备份。','Could not save changes. Back up your records first.');
  }
  stopNBackReview();
  const unique=[...new Set(records.map(r=>r.id+'/'+r.mode))];
  if(!unique.includes(archiveFilter))archiveFilter=unique[0];
  // A different tab may have added or removed records since the result was shown.
  const index=focusRecord?records.findIndex(r=>r===focusRecord||(
    r.id===focusRecord.id&&r.mode===focusRecord.mode&&r.date===focusRecord.date&&
    r.uid===focusRecord.uid&&r.meta?.seed===focusRecord.meta?.seed)):-1;
  if(focusRecord){
    archiveQuery='';
    archivePage=index<0?0:Math.floor(index/50);
  }
  const query=archiveQuery.trim().toLowerCase();
  const filtered=query?records.filter(r=>[t(byId(r.id).title),modeName(r),r.display,new Date(r.date).toLocaleString(),r.extra?.story||'',r.meta?.seed||''].join(' ').toLowerCase().includes(query)):records;
  const pageCount=Math.max(1,Math.ceil(filtered.length/50));archivePage=Math.min(archivePage,pageCount-1);
  const start=archivePage*50,shown=filtered.slice(start,start+50).map(r=>[records.indexOf(r),r]);
  const empty=warning?'':`<div class="empty">${brand}<h2>${tr('还没有完成的实验','No experiments completed yet')}</h2>${link('home',tr('挑一个试试','Explore experiments')+icon('arrow'),'button primary')}</div>`;
  $('main').innerHTML=`<section class="document archive"><div class="archive-title"><h1>${tr('我的档案','My archive')}</h1>
    <span>${tr('仅保存在当前浏览器 · 请勿使用无痕模式','Saved in this browser only. Avoid private browsing to keep your records.')}</span></div>
    ${warning?'<div class="archive-warning" role="alert">'+warning+
      (ArchiveStore.damaged?btn(tr('下载原始数据','Download original data'),'raw','quiet'):'')+
      (ArchiveStore.retryable?btn(tr('重新保存','Retry save'),'retry-save','quiet'):'')+'</div>':''}
    <div class="strip archive-tools">${btn(tr('导入 JSON','Import JSON'),'import')}<input type="file" accept=".json,application/json" hidden id="import-file">
    ${records.length?btn(icon('export')+tr('导出 JSON','Export JSON'),'export')+btn(tr('导出 CSV','Export CSV'),'csv')+btn(tr('清空档案','Clear archive'),'erase','link'):''}</div>
    <details class="backup-info"><summary>${tr('什么时候会丢失记录？','When can records disappear?')}</summary>
      <p>${tr('关闭所有无痕窗口后，记录通常会被清除。清除「Cookie 及其他网站数据」或卸载浏览器也可能删除记录。仅清除浏览历史或缓存通常不影响档案。','Closing all private windows usually clears your records. Clearing cookies and site data or uninstalling the browser can also remove them. Clearing only browsing history or cached files usually leaves them intact.')}</p></details>
    <details class="backup-info"><summary>${tr('怎么备份？','How to back up')}</summary>
      <p>${tr('换设备、换浏览器或清理网站数据前，点击「导出 JSON」。在无痕窗口里也能导出。退出无痕模式后，重新打开本站，点击「导入 JSON」恢复记录。','Export JSON before switching devices or browsers or clearing site data. In a private window, export before closing it, then import the JSON outside private browsing.')}</p>
      <p>${tr('JSON 保留已完成的实验和故事原文，不含草稿、未完成的牌局和个人设置。CSV 只有成绩摘要。','JSON includes completed rounds and saved stories, but not drafts, unfinished games or preferences. CSV contains summaries only.')}</p></details>
    <div id="notice" role="status"></div>
    ${records.length?numbers([records.length,tr('已完成','Sessions')],[new Set(records.map(r=>r.id)).size+' / 7',tr('已体验','Explored')],[round(records.reduce((n,r)=>n+r.duration,0)/60000,1)+' min',tr('已记录时长','Recorded time')])+`<div class="trend"><div class="row"><h2>${tr('最近趋势','Recent trend')}</h2>${trendPicker(unique)}</div><div id="chart"></div></div>`:''}
    <div class="archive-heading"><h2>${tr('实验记录','Sessions')}</h2>
    ${records.length?`<search><form id="archive-search-form"><label class="search-label" for="archive-search">${tr('搜索档案','Search archive')}</label><input id="archive-search" placeholder="${tr('搜索实验、日期或故事','Search games, dates, stories')}" type="search" value="${esc(archiveQuery)}" enterkeyhint="search" autocorrect="off" autocapitalize="none" spellcheck="false"><button class="button quiet" type="submit">${tr('搜索','Search')}</button>${query?btn(tr('清除','Clear'),'archive-clear','link'):''}</form></search>`:''}</div>
    ${records.length?`<p id="record-range" role="status">${filtered.length?tr('显示 ','Showing ')+(start+1)+'–'+Math.min(start+50,filtered.length)+tr(' 条，共 ',' of ')+filtered.length+tr(' 条',' records'):tr('没有匹配记录','No matching records')}</p>
    <nav class="archive-pages" ${pageCount===1?'hidden':''} aria-label="${tr('档案分页','Archive pages')}">${btn(tr('上一页','Previous'),'record-prev','quiet',archivePage===0?'disabled':'')}${btn(tr('下一页','Next'),'record-next','quiet',archivePage>=pageCount-1?'disabled':'')}<span id="record-page">${archivePage+1} / ${pageCount}</span></nav>`:''}
    <div id="record-list">${shown.length?'':empty}</div></section>`;
  const action=k=>document.querySelector('[data-do="'+k+'"]');
  if(ArchiveStore.retryable)action('retry-save').onclick=()=>replace(expected);
  if(ArchiveStore.damaged)action('raw').onclick=ArchiveStore.downloadRaw;
  action('import').onclick=()=>$('import-file').click();
  $('import-file').onchange=async e=>{
    const file=e.target.files[0];if(!file)return;
    try{
      const result=await mergeArchive(JSON.parse(await file.text()),expected);
      if(page==='history'){historyPage();$('notice').textContent=result;}
    }catch{if($('notice'))$('notice').textContent=tr('导入失败。请检查文件格式和剩余空间，原档案未改动。','Import failed. Check format and available space. Your archive is unchanged.');}
    e.target.value='';
  };
  if(focusRecord&&index<0)$('notice').textContent=tr('这条记录已不在当前档案中。','This record is no longer in your archive.');
  if(!records.length)return;
  $('archive-search-form').onsubmit=e=>{e.preventDefault();archiveQuery=$('archive-search').value.trim();archivePage=0;historyPage();};
  if(query)action('archive-clear').onclick=()=>{archiveQuery='';archivePage=0;historyPage();};
  action('record-prev').onclick=()=>{if(archivePage>0){archivePage--;historyPage();}};
  action('record-next').onclick=()=>{if(archivePage<pageCount-1){archivePage++;historyPage();}};
  $('mode').value=unique.indexOf(archiveFilter);
  function chart(){
    $('mode').title=$('mode').selectedOptions[0].title;
    const rows=records.filter(r=>r.id+'/'+r.mode===archiveFilter).slice(0,10).reverse();
    if(rows[0].extra?.session||rows[0].extra?.legacy){
      $('chart').innerHTML=cardTrends(rows);
      return;
    }
    $('chart').innerHTML=recentTrend(rows);
  }
  $('mode').onchange=()=>{archiveFilter=unique[+$('mode').value];chart();};chart();
  $('record-list').innerHTML=shown.map(([i,r])=>`<details><summary><b>${t(byId(r.id).title)}</b><span title="${esc(modeName(r))}">${esc(briefMode(r))}</span><time>${new Date(r.date).toLocaleString(tr('zh-CN','en-GB'),{year:'numeric',month:'short',day:'numeric',...(!r.extra?.legacy?{hour:'2-digit',minute:'2-digit'}:{})})}</time><strong>${r.id==='story'?tr('已保存','Saved'):esc(r.display)}</strong></summary>
    <div class="row"><span>${tr('用时','Duration')} ${r.extra?.legacy?'—':fsec(r.duration)}</span>${btn(tr('删除此条','Delete entry'),'remove-'+i,'link')}</div></details>`).join('');
  let target;
  $('record-list').querySelectorAll('details').forEach((d,j)=>{
    const [i,r]=shown[j];
    const expand=()=>{if(d.open){d.querySelector('summary').insertAdjacentHTML('afterend','<p class="mode-name">'+esc(modeName(r))+'</p>'+detail(r,'record-'+i+'-')+metaInfo(r));if(r.id==='story'&&r.extra.format===2)bindStoryCopy(d,r.extra);d.ontoggle=null;}};
    if(i===index){d.open=true;expand();target=d;}
    else d.ontoggle=expand;
    d.querySelector('[data-do^="remove-"]').onclick=()=>{
      if(confirm(tr('永久删除这条记录？','Delete this record permanently?')))replace(expected.filter((_,index)=>index!==i));
    };
  });
  action('export').onclick=()=>download('.json',JSON.stringify({
    schemaVersion:BACKUP_SCHEMA_VERSION,appVersion:APP_VERSION,exportedAt:new Date().toISOString(),records
  },null,2),'application/json');
  action('csv').onclick=exportCSV;
  action('erase').onclick=()=>{if(confirm(tr('永久删除全部已完成的记录和故事？请先导出 JSON 备份。','Delete all records and stories permanently? Export JSON first.')))replace([]);};
  return target;
}

function recentTrend(rows){
  const last=rows[rows.length-1],id=last.id;
  if(id==='story')return '<p>'+tr('展开下方的作品，重读或复制原文。','Open a story below to read or copy it.')+'</p>';
  const seconds=id==='schulte',count=id==='stroop'&&[2,3].includes(last.extra?.format);
  const title=seconds?tr('用时 · 越短越快','Time · lower is faster'):count?tr('答对题数','Correct answers'):
    id==='logic'?tr('猜中 / 未猜中','Correct / incorrect'):id==='nback'&&last.extra?.protocol===2?tr('平衡正确率','Balanced accuracy'):tr('正确率','Accuracy');
  const max=seconds||count?Math.max(1,...rows.map(r=>r.value)):100;
  const pts=rows.map((r,i)=>[rows.length===1?240:32+i*416/(rows.length-1),112-80*r.value/max]);
  const labels=rows.map(r=>id==='logic'?(r.value?'✓':'×'):r.value+(seconds?' s':count?'':'%'));
  if(rows.length===1)return '<div class="first-round"><span>'+title+'</span><b>'+labels[0]+'</b><small>'+tr('同样设置再玩一局，就能看到变化。','Play again with these settings to see a trend.')+'</small></div>';
  return '<div class="recent-plot"><div class="row"><b>'+title+'</b><b>'+labels[labels.length-1]+'</b></div>'+
    '<svg viewBox="0 0 480 130" role="img" aria-label="'+esc(labels.join(' → '))+'"><path d="M20 112H460 M20 72H460 M20 32H460" fill="none" stroke="var(--line)"/>'+
    '<polyline points="'+pts.join(' ')+'" stroke="var(--accent)" stroke-width="3" fill="none"/>'+
    pts.map(([x,y],i)=>'<circle cx="'+x+'" cy="'+y+'" r="4.5" fill="var(--accent)"><title>'+esc(new Date(rows[i].date).toLocaleString())+' · '+labels[i]+'</title></circle>'+
      (rows.length<=5||i===0||i===rows.length-1?'<text text-anchor="middle" x="'+x+'" y="'+(y-12)+'" fill="currentColor" font-size="15">'+labels[i]+'</text>':'')).join('')+
    '</svg><small>'+tr('同设置最近 '+rows.length+' 局，由早到晚。','Last '+rows.length+' rounds with these settings, oldest first.')+'</small></div>';
}
function cardTrends(rows){
  const names=t(['正确率|旧规则错误占比|平均适应|平均每张','Accuracy|Old-rule share|Adaptation|Response']).split('|');
  const colors=['var(--accent)','var(--coral,#fa9b90)','var(--blue,#86caff)','var(--amber,#efbc64)'];
  const data=rows.map(r=>{
    const s=r.extra.session,a=s?Sorting.review(s):null,v=r.extra.legacy;
    return {date:new Date(r.date).toLocaleDateString(),switches:s?s.changes.length:v.switchCount??'—',
      evidence:msText(a?.evidenceMs),samples:a?.evidenceCount??'—',
      values:s?[a.rate,a.oldRate,a.avg,a.rt]:[r.value,v.perRate,v.time>0?v.time*1000:null,v.rt]};
  });
  const format=(n,j)=>j<2?cardRate(n):msText(n);
  const plots=names.map((name,j)=>{
    const vals=data.map(d=>d.values[j]),max=j<2?100:Math.max(1,...vals.filter(Number.isFinite));
    let prev;
    const dots=vals.map((v,i)=>{
      if(v==null){prev=null;return '';}
      const x=vals.length===1?140:10+260*i/(vals.length-1),y=72-62*v/max;
      const line=prev?`<line x1="${prev.x}" y1="${prev.y}" x2="${x}" y2="${y}" stroke="currentColor" stroke-width="2"/>`:'';
      prev={x,y};
      return line+`<circle cx="${x}" cy="${y}" r="4" fill="currentColor"><title>${esc(data[i].date)} · ${format(v,j)}</title></circle>`;
    }).join('');
    return `<div style="color:${colors[j]}"><div class="row">${name}<b>${format(vals[vals.length-1],j)}</b></div>
      ${dots?`<svg viewBox="0 0 280 80" role="img" aria-label="${name}"><path d="M10 10H270 M10 41H270 M10 72H270" stroke="#354548"/>${dots}</svg>`:'<small>'+tr('暂无样本','No samples')+'</small>'}</div>`;
  }).join('');
  return `<div class="options plots">${plots}</div><small>${tr('同设置最近 10 次，从左到右由早到晚。右上角为最新值，缺少样本时留空。','Latest 10 in this mode, oldest first. Top right shows the latest value. Gaps mean no samples.')}</small>`+
    section(tr('趋势数据表','Trend data'),gridTable([tr('日期','Date'),...names,tr('切换','Changes'),tr('从首次有效分歧到连对 3 张','Three hits from first unaltered disagreement'),tr('有效段数','Segments used')],data.map(d=>[esc(d.date),...d.values.map(format),d.switches,d.evidence,d.samples])));
}
