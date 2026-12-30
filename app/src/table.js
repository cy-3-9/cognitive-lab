'use strict';
function tableOptions(){
  return {
    kind:[['numbers',tr('数字','Numbers')],['letters',tr('字母','Letters')],['dual',tr('红黑交替','Red / black')]],
    order:[['up',tr('升序','Ascending')],['down',tr('倒序','Descending')],['random',tr('随机目标','Random targets')]],
    look:[['classic',tr('经典','Classic')],['circle',tr('圆形','Circles')],['color',tr('彩色文字','Colored text')],['tiles',tr('彩色方块','Colored tiles')],['blocks',tr('红黑底色','Red / black tiles')]]
  };
}
function tableName(c){
  return [c.n+' × '+c.n,...Object.entries(tableOptions()).map(([k,arr])=>arr.find(v=>v[0]===c[k])?.[1]),c.shuffle?tr('洗牌','Shuffle'):tr('固定','Fixed'),c.dot?tr('中心点','Dot'):''].filter(Boolean).join(' · ');
}
function letterName(n){
  let out='';
  while(n>0){n--;out=String.fromCharCode(65+n%26)+out;n=Math.floor(n/26);}
  return out;
}
function tableValues(c,rng=null){
  const count=c.n*c.n,black=Math.ceil(count/2);
  const entries=Array.from({length:count},(_,i)=>{
    const red=c.kind==='dual'&&i%2===1;
    const value=c.kind==='dual'?(red?count-black-Math.floor(i/2):1+Math.floor(i/2)):i+1;
    const label=c.kind==='letters'?letterName(value):String(value);
    const color=c.kind==='dual'?red?'red':'black':'';
    const name=(color?red?tr('红 ','Red '):tr('黑 ','Black '):'')+label;
    return {v:i+1,label,name,color};
  });
  if(c.order==='random')return rng?Random.shuffle(rng,entries):shuffled(entries);
  if(c.order==='down')return entries.reverse();
  return entries;
}
function recentTable(mode,input){
  const previous=records.filter(r=>r.id==='schulte'&&r.mode===mode&&r.localTable&&
    r.extra.input===input&&!r.meta?.visibility?.length).slice(0,5);
  if(!previous.length)return null;
  const median=values=>{
    values.sort((a,b)=>a-b);
    const mid=Math.floor(values.length/2);
    return values.length%2?values[mid]:(values[mid-1]+values[mid])/2;
  };
  return {count:previous.length,time:median(previous.map(r=>r.duration)),misses:median(previous.map(r=>r.extra.errors))};
}
function tableComparison(extra,elapsed){
  const ref=extra.recent;
  if(!ref||!Number.isInteger(ref.count)||ref.count<1||ref.count>5||!Number.isFinite(ref.time)||!Number.isFinite(ref.misses))return '';
  const delta=round((elapsed-ref.time)/1000,2),miss=extra.errors-ref.misses;
  const timing=delta===0?tr('用时相同','Same time'):tr((delta<0?'快了 ':'慢了 ')+Math.abs(delta)+' 秒',Math.abs(delta)+' s '+(delta<0?'faster':'slower'));
  const errors=miss===0?tr('误点相同','Same misses'):tr('误点'+(miss<0?'少 ':'多 ')+Math.abs(miss)+' 次',Math.abs(miss)+(miss<0?' fewer':' more')+' misses');
  const label=ref.count===1?tr('上次','Last round'):tr('前 '+ref.count+' 局中位数','Median of previous '+ref.count);
  return '<div class="table-comparison"><strong>'+timing+' · '+errors+'</strong><small>'+
    tr('本机同设置、同操作方式 · ','Same local settings and input · ')+label+' '+msText(ref.time)+' / '+ref.misses+tr(' 次误点',' misses')+'</small></div>';
}
function tableResult(extra,elapsed){
  const c=extra.config;
  const rows=extra.splits;
  const old=extra.best;
  const headers=[tr('顺序','Step'),tr('目标','Target'),tr('用时','Time'),tr('误点','Misses')];
  const entries=rows.map((r,i)=>[i+1,esc((r.color?r.color==='red'?tr('红 ','Red '):tr('黑 ','Black '):'')+r.label),msText(r.ms),r.errors]);
  const groups=[];
  for(let i=0;i<entries.length;i+=20){
    const group=entries.slice(i,i+20),table=gridTable(headers,group);
    groups.push(entries.length<=20?table:section(tr('第 ','Targets ')+(i+1)+'–'+(i+group.length)+tr(' 项',''),table,i===0));
  }
  return `<p>${esc(tableName(c))}</p>${numbers([msText(elapsed),tr('完成时间','Time')],[extra.errors,tr('误点','Misses')],[msText(Math.min(elapsed,old??Infinity)),tr('同设置最佳','Best with settings')])}
    ${tableComparison(extra,elapsed)}
    ${old!=null?'<p>'+tr('此前最佳 ','Previous best ')+msText(old)+' · '+(elapsed<old?tr('快了 ','Faster by '):tr('相差 ','Difference '))+msText(Math.abs(elapsed-old))+'</p>':''}
    ${section(tr('每个目标的用时与误点','Time and misses per target'),'<div class="split-groups">'+groups.join('')+'</div>') }`;
}
GAME.schulte=function(ctx){
  const rng=ctx.rng;
  const initial={n:5,kind:'numbers',order:'up',look:'classic',shuffle:false,dot:false};
  const stored=loadLocal('lab-table-v2')||initial;
  const options=tableOptions();
  const saved=Number.isInteger(stored.n)&&stored.n>=3&&stored.n<=10&&
    Object.entries(options).every(([k,values])=>values.some(([v])=>v===stored[k]))&&
    (stored.kind==='dual'?!['tiles','color'].includes(stored.look):stored.look!=='blocks')&&
    typeof stored.dot==='boolean'&&typeof stored.shuffle==='boolean'?stored:initial;
  ctx.stage(`<div class="config">
    <h1>${tr('依次找到每个目标','Find each target in turn')}</h1>
    <p id="schulte-instruction"></p>
    <div class="options table-options">
    ${field(tr('网格','Grid'),select('schulte-size',Array.from({length:8},(_,i)=>[i+3,(i+3)+' × '+(i+3)])))}
    ${field(tr('内容','Content'),select('kind',options.kind))}
    ${field(tr('顺序','Order'),select('order',options.order))}
    ${field(tr('外观','Style'),select('look',options.look))}
    ${check('shuffle',tr('每次正确后洗牌','Reshuffle after each hit'))}
    ${check('dot',tr('显示中心点','Show center dot'))}</div>
    <div id="sequence" class="mini-note"></div><small id="table-tip" hidden>${tr('小屏上格子较密，可试试全屏或较小的网格。','On small screens try full screen or a smaller grid.')}</small><div class="strip main-start">${btn(tr('开始实验','Start')+icon('arrow'),'start','primary')}${btn(tr('恢复默认','Defaults'),'defaults','link')}</div>${tableGuide()}</div>`);
  function config(){
    return {n:+$('schulte-size').value,kind:$('kind').value,look:$('look').value,order:$('order').value,shuffle:$('shuffle').checked,dot:$('dot').checked};
  }
  function preview(){
    const c=config(),values=tableValues({...c,order:c.order==='random'?'up':c.order}),count=c.n*c.n;
    const goal=c.order==='random'?tr('按屏幕给出的随机目标依次点击','Follow the random targets on screen'):
      tr('先找 '+values[0].name+'，再找 '+values[1].name+'，最后找 '+values[values.length-1].name,'Find '+values[0].name+', then '+values[1].name+' and finish at '+values[values.length-1].name);
    $('schulte-instruction').textContent=goal+tr('，共 '+count+' 个目标。',' · '+count+' targets. ')+
      (c.shuffle?tr('每点对一次就全盘洗牌。','Each hit reshuffles the board. '):tr('所有格子的位置保持不变。','Positions stay fixed. '))+
      tr('点过的格子仍会保留，点错只记误点。','All cells stay visible. Mistakes only count as misses.');
    $('sequence').textContent=(c.order==='random'?tr('随机顺序，跟随屏幕目标。','Random order. Follow the target.'):values.slice(0,4).map(x=>x.name).join(' → ')+' … '+values[values.length-1].name)
      +' · '+(c.shuffle?tr('每次重排','Shuffled'):tr('位置固定','Fixed positions'));
    for(const v of ['color','tiles'])$('look').querySelector('[value="'+v+'"]').disabled=c.kind==='dual';
    $('look').querySelector('[value="blocks"]').disabled=c.kind!=='dual';
    $('table-tip').hidden=c.n<8;
  }
  function apply(c){
    $('schulte-size').value=c.n;
    for(const k of ['kind','look','order'])$(k).value=c[k];
    for(const k of ['dot','shuffle'])$(k).checked=c[k];
    preview();
  }
  ctx.el.querySelector('.config').onchange=e=>{
    if(e.target===$('kind')){
      if($('kind').value==='dual')$('look').value='blocks';
      else if($('look').value==='blocks')$('look').value='classic';
    }
    preview();
  };
  apply(saved);
  ctx.bind({defaults:()=>apply(initial),start(){run(config());}});
  function run(c){
    saveLocal('lab-table-v2',c);
    ctx.begin();
    const mode=JSON.stringify(c);
    const best=records.filter(r=>r.id==='schulte'&&r.mode===mode).reduce((m,r)=>Math.min(m,r.duration),Infinity);
    const order=tableValues(c,rng);
    let cells=Random.shuffle(rng,order),errors=0,i=0,wrong=0;
    const splits=[];
    ctx.stage(`<div class="live vision">
      <aside class="table-side"><div class="find-label">${tr('找','Find')}<strong id="target" aria-live="polite"></strong></div>
        <div class="table-stats"><b id="clock">0.0 s</b><span id="progress"></span></div>
        <div class="table-controls">${btn(tr('全屏','Full screen'),'fullscreen')+btn(tr('重来','Restart'),'restart')+btn(tr('退出','Exit'),'leave','link')}</div>
      </aside>
      <div id="table-board" class="schulte board-size ${c.look} ${c.dot?'dot':''} ${c.n%2?'odd':''}" style="--cols:${c.n}"></div></div>`);
    const root=ctx.el.querySelector('.vision'),board=$('table-board');
    const square=CSS.supports('aspect-ratio','1');
    if(!square||!CSS.supports('width','1cqw')||!CSS.supports('container-type','inline-size')){
      // Size from the actual grid, including after rotation and fullscreen changes.
      let lastWidth=0;
      const fit=()=>{
        const width=board.getBoundingClientRect().width;
        if(!width||width===lastWidth)return;
        lastWidth=width;
        board.style.setProperty('--unit',width/100+'px');
        if(!square)board.style.height=width+'px';
      };
      fit();
      if(typeof ResizeObserver==='function'){
        let frame;
        const observer=new ResizeObserver(([entry])=>{
          if(entry.contentRect.width===lastWidth)return;
          cancelAnimationFrame(frame);
          frame=requestAnimationFrame(fit);
        });
        observer.observe(board);
        ctx.cleanup(()=>{observer.disconnect();cancelAnimationFrame(frame);});
      }else{
        window.addEventListener('resize',fit);
        ctx.cleanup(()=>window.removeEventListener('resize',fit));
      }
    }
    function leaveFull(){if(document.fullscreenElement===root)document.exitFullscreen().catch(()=>{});}
    ctx.cleanup(leaveFull);
    function fullLabel(){ctx.el.querySelector('[data-do="fullscreen"]').textContent=document.fullscreenElement||root.classList.contains('expanded')?tr('退出全屏','Exit full screen'):tr('全屏','Full screen');}
    document.addEventListener('fullscreenchange',fullLabel);
    ctx.cleanup(()=>document.removeEventListener('fullscreenchange',fullLabel));
    // One game clock drives the display, per-target splits and saved duration.
    let pausedAt=null,pausedMs=0;
    const gameTime=()=>(pausedAt??performance.now())-pausedMs;
    function confirmAction(restart){
      if(pausedAt!==null)return;
      pausedAt=performance.now();
      $('clock').textContent=fsec(gameTime()-start);
      board.style.visibility='hidden';
      const question=restart?tr('重新开始这一局？','Restart this round?'):tr('退出本局，返回设置？','Exit to settings?');
      const warning=tr('本局进度不会保存。','Progress in this round will be lost.');
      const dialog=document.createElement('dialog');
      function resume(){
        pausedMs+=performance.now()-pausedAt;
        pausedAt=null;board.style.visibility='';
        dialog.remove();
      }
      function proceed(){
        navigate('schulte',true);
        if(restart)$('stage').querySelector('[data-do=start]').click();
      }
      if(!dialog.showModal){
        if(confirm(question+' '+warning))proceed();else resume();
        return;
      }
      dialog.className='table-confirm';
      dialog.setAttribute('aria-labelledby','table-question');
      dialog.innerHTML='<h2 id="table-question">'+question+'</h2><p>'+warning+'</p><div class="choice-row">'+
        btn(tr('继续本局','Continue'),'stay','primary')+
        btn(restart?tr('重新开始','Restart'):tr('退出本局','Exit round'),'confirm-table','quiet')+'</div>';
      root.append(dialog);
      dialog.onclose=resume;
      dialog.querySelector('[data-do=stay]').onclick=()=>dialog.close();
      dialog.querySelector('[data-do=confirm-table]').onclick=proceed;
      dialog.showModal();
    }
    ctx.bind({
      async fullscreen(){
        if(document.fullscreenElement)leaveFull();
        else if(root.classList.contains('expanded'))root.classList.remove('expanded');
        else try{await root.requestFullscreen();}catch{root.classList.add('expanded');}
        fullLabel();
      },
      restart:()=>confirmAction(true),
      leave:()=>confirmAction(false)
    });
    function prompt(){
      $('target').textContent=order[i].name;
      $('target').className=order[i].color;
      $('progress').textContent=(i+1)+' / '+order.length;
    }
    const tones=['#ff7872','#66bafa','#6be198','#ffdf59','#c6a1ff','#ff92ce','#ffaf60','#58e6e6'];
    const inks=['#bb2022','#085fb7','#06743f','#926000','#7126b6','#bd2176','#be4f05','#007780'];
    function paint(){
      board.innerHTML=cells.map(x=>`<button data-v="${x.v}" aria-label="${x.name}" class="${x.color}" style="--tone:${tones[(x.v-1)%8]};--ink:${inks[(x.v-1)%8]}">${x.label}</button>`).join('');
    }
    prompt();paint();window.scrollTo(0,0);
    const start=gameTime();
    let prev=start;
    ctx.repeat(()=>{if(pausedAt===null)$('clock').textContent=fsec(gameTime()-start);},100);
    let input='',pointer='';
    board.onpointerdown=e=>{pointer=e.pointerType;};
    board.onclick=async e=>{
      if(pausedAt!==null)return;
      const b=e.target.closest('button[data-v]');if(!b)return;
      const method=e.detail?(e.pointerType||pointer||'mouse'):'keyboard';
      input=!input||method===input?method:'mixed';
      if(e.detail)b.blur();
      const now=gameTime(),target=order[i];
      if(+b.dataset.v!==target.v){
        errors++;wrong++;
        return;
      }
      splits.push({label:target.label,color:target.color,ms:now-prev,errors:wrong});
      wrong=0;prev=now;i++;
      if(i===order.length){
        const duration=now-start,extra={errors,config:c,splits,input,best:Number.isFinite(best)?best:null};
        const result=await ctx.finish({localTable:true,mode,display:msText(duration),value:round(duration/1000,2),duration,extra},()=>tableResult(extra,duration),btn(tr('同设置重来','Repeat settings'),'repeat-table','primary'));
        if(!result)return;
        ctx.el.querySelector('[data-do="repeat-table"]').onclick=()=>{navigate('schulte');$('stage').querySelector('[data-do="start"]').click();};
        return;
      }
      if(c.shuffle){cells=Random.shuffle(rng,cells);paint();}
      prompt();
    };
  }
};
