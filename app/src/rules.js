'use strict';
// Persist rule keys and their parameters. The same definition scores live play,
// restored sessions, the reference manual and the post-game audit.
const Sorting = (() => {
  const red = c => c.suit % 2 === 0;
  const odd = c => c.rank % 2 === 1;
  const prime = c => [2,3,5,7,11,13].includes(c.rank);
  const fixed = [
    ['奇左偶右','Odd left',odd],
    ['奇右偶左','Even left',c=>!odd(c)],
    ['红左黑右','Red left',red],
    ['红右黑左','Black left',c=>!red(c)],
    ['小左大右','Low left (1–6)',c=>c.rank<=6],
    ['小右大左','High left (7–K)',c=>c.rank>=7],
    ['A 或质数放左','Ace or prime left',c=>c.rank===1||prime(c)],
    ['红奇或黑偶放左','Red odd or black even left',c=>red(c)===odd(c)],
    ['红偶或黑奇放左','Red even or black odd left',c=>red(c)!==odd(c)],
    ['比上一张大放左','Higher than last', (c,p)=>p&&c.rank>p.rank],
    ['同花色放左','Same suit',(c,p)=>p&&c.suit===p.suit],
    ['点数是 3 的倍数放左','Multiple of 3',c=>c.rank%3===0],
    ['同色放左','Same color',(c,p)=>p&&red(c)===red(p)],
    ['比上一张小放左','Lower than last',(c,p)=>p&&c.rank<p.rank],
    ['与上一张点数相同放左','Same rank',(c,p)=>p&&c.rank===p.rank]
  ];
  const rules = new Map(fixed.map(([zh,en,test],i)=>[i+1,{name:[zh,en],test}]));
  const ids = [...rules.keys()];
  const phases = [[1,3,5],ids.slice(0,6),ids.slice(0,7),ids.slice(0,9)];
  const templates = [];
  function variants(params,build){
    const group=params.map(v=>{
      const [zh,en,test,alias]=build(v);
      const id='d'+(templates.length+1)+'-'+v;
      rules.set(id,{name:[zh,en],test,alias});
      return id;
    });
    templates.push(group);
  }
  variants([2,3,4,5],n=>[`点数是 ${n} 的倍数放左`,`Multiple of ${n}`,c=>c.rank%n===0,({2:2,3:12})[n]]);
  variants([3,4,5,6,7,8],n=>[`点数 ≤ ${n} 放左`,`Rank ≤ ${n}`,c=>c.rank<=n,n===6?5:null]);
  variants([5,6,7,8,9,10],n=>[`点数 ≥ ${n} 放左`,`Rank ≥ ${n}`,c=>c.rank>=n,n===7?6:null]);
  variants(['01','02','03','12','13','23'],pair=>{
    const [a,b]=[...pair].map(i=>LAB_DATA.suits[+i]);
    return [a+' 或 '+b+' 放左',a+' or '+b+' left',c=>pair.includes(String(c.suit)),({'02':3,'13':4})[pair]];
  });
  variants([0],()=>['红色且奇数放左','Red AND odd',c=>red(c)&&odd(c)]);
  variants([0],()=>['黑色且偶数放左','Black AND even',c=>!red(c)&&!odd(c)]);
  variants([0],()=>['点数是质数放左','Prime only',prime]);
  variants([1,2,3],n=>[`比上一张大至少 ${n} 放左`,`Higher by at least ${n}`,(c,p)=>p&&c.rank-p.rank>=n,n===1?10:null]);
  variants([1,2,3],n=>[`比上一张小至少 ${n} 放左`,`Lower by at least ${n}`,(c,p)=>p&&p.rank-c.rank>=n,n===1?14:null]);
  variants([1,2,3],n=>[`与上一张差 ≤ ${n} 放左`,`Difference ≤ ${n}`,(c,p)=>p&&Math.abs(c.rank-p.rank)<=n]);
  variants([0],()=>['两张点数之和为奇放左','Odd sum with last',(c,p)=>p&&(p.rank+c.rank)%2===1]);
  variants([4,5,6],n=>[`红色或点数 ≤ ${n} 放左`,`Red OR rank ≤ ${n}`,c=>red(c)||c.rank<=n]);

  const name=id=>rules.has(id)?t(rules.get(id).name):'—';
  const left=(id,c,prev)=>Boolean(rules.get(id).test(c,prev));
  const canonical=id=>rules.get(id)?.alias||id;
  const matches=(guess,rule)=>guess!=null&&canonical(guess)===canonical(rule);
  const norm=str=>str.toLowerCase().replace(/\s|[()（）]/g,'').replace(/<=/g,'≤').replace(/>=/g,'≥').replace(/放左$/,'');
  const lookup=new Map();
  for(const [id,r] of rules)for(const s of r.name)lookup.set(norm(s),canonical(id));
  for(const [phrase,id] of Object.entries({'质左合右':7,'红奇黑偶左':8,'红偶黑奇左':9,'同色放左(红跟红/黑跟黑)':13,'点数和上一张相同':15,'点数相同':15,'比上一张大':10,'比上一张小':14,'质数': 'd7-0','红奇或黑偶左':8,'红偶或黑奇左':9}))lookup.set(norm(phrase),id);
  function parse(str){
    const s=norm(str);
    if(lookup.has(s))return lookup.get(s);
    const multiple=s.match(/^(?:点数)?(?:是|为)?([2-5])的?倍数$/);
    if(multiple)return canonical('d1-'+multiple[1]);
    if(/红.*奇.*或.*黑.*偶/.test(s))return 8;
    if(/红.*偶.*或.*黑.*奇/.test(s))return 9;
    if(/红.*且.*奇/.test(s))return 'd5-0';
    if(/黑.*且.*偶/.test(s))return 'd6-0';
    if(/质.*左.*合.*右|左.*质.*右.*合/.test(s))return 7;
    if(/质.*左|左.*质/.test(s))return 'd7-0';
    if(/同.*花|花.*同/.test(s))return 11;
    if(/同.*色|色.*同/.test(s))return 13;
    if(/同.*点|点数.*相同/.test(s))return 15;
    if(/上一.*和.*奇/.test(s))return 'd11-0';
    const diff=s.match(/上一.*([大小])([1-3])以上/);
    if(diff)return canonical('d'+(diff[1]==='大'?8:9)+'-'+diff[2]);
    if(/比.*大|大.*上一/.test(s))return 10;
    if(/比.*小|小.*上一/.test(s))return 14;
    if(/^左[^右]*奇/.test(s))return 1;
    if(/^左[^右]*偶/.test(s))return 2;
    if(/^左[^右]*红/.test(s))return 3;
    if(/^左[^右]*黑/.test(s))return 4;
    if(/^左[^右]*小/.test(s))return 5;
    if(/^左[^右]*大/.test(s))return 6;
    if(/奇.*左|偶.*右/.test(s))return 1;
    if(/奇.*右|偶.*左/.test(s))return 2;
    if(/红.*左|黑.*右/.test(s))return 3;
    if(/红.*右|黑.*左/.test(s))return 4;
    if(/小.*左|大.*右/.test(s))return 5;
    if(/小.*右|大.*左/.test(s))return 6;
    return null;
  }
  const next=s=>s.seed==null?Math.random():Random.next(s);
  const pick=(s,items)=>s.seed==null?random(items):Random.pick(s,items);
  const mix=(s,items)=>s.seed==null?shuffled(items):Random.shuffle(s,items);
  function draw(s){
    const cfg=s.cfg;
    if(s.rule!=null && cfg.dynamic && next(s)<.3){
      const groups=templates.map(g=>g.filter(k=>!matches(k,s.rule))).filter(g=>g.length);
      return pick(s,pick(s,groups));
    }
    if(!s.pool.length)s.pool=mix(s,cfg.ids);
    const pos=s.pool.findIndex(k=>!matches(k,s.rule));
    // A dynamic rule may equal the final remaining fixed rule.
    if(pos<0)s.pool=mix(s,cfg.ids);
    return s.pool.splice(s.pool.findIndex(k=>!matches(k,s.rule)),1)[0];
  }
  const minThreshold=cfg=>cfg.play!=='experiment'&&cfg.probe==='streak'?4:3;
  const threshold=s=>Math.max(minThreshold(s.cfg),s.base+pick(s,[-1,0,1]));
  function canProbe(s){
    if(s.cfg.play==='experiment')return false;
    return s.cfg.probe==='budget'?s.credits>0:s.streak>=3;
  }
  function create(cfg){
    cfg={...cfg,play:cfg.play||'practice',probe:cfg.probe||'budget'};
    if(cfg.play==='experiment')cfg.auto=true;
    const seed=cfg.seed==null?null:String(cfg.seed);
    const s={cfg,seed,rngState:seed==null?null:Number.isInteger(cfg.rngState)?cfg.rngState:Random.hash(seed),pool:[],rows:[],changes:[],base:5,
      streak:0,consecutive:0,auto:cfg.auto,verify:false,previous:null,prior:null,rule:null,elapsed:0,
      credits:2,scoredElapsed:0,card:null,manual:{suit:0,rank:1},guess:'',typed:'',explored:!cfg.auto,assisted:false};
    s.uid=Date.now()+'-'+next(s).toString(36).slice(2);s.card=pick(s,deck);
    s.rule=draw(s);s.threshold=threshold(s);
    return s;
  }
  // Rebuild the active clock of a resumed 2.1 session from the recorded response
  // times. Its completed adaptations keep their original values for continuity.
  function upgrade(s){
    // A 2.1 save may have armed a probe while still showing an automatic card.
    if(s.verify&&!s.hold){
      s.hold={auto:s.auto,manual:s.manual,pending:s.pending||0};
      s.manual={...(s.auto?s.card:s.manual)};
      s.auto=false;s.pending=0;
    }
    if(s.cfg.play==null)s.cfg.play='practice';
    if(s.cfg.probe==null)s.cfg.probe='streak';
    if(s.credits==null)s.credits=2;
    s.threshold=Math.max(minThreshold(s.cfg),s.threshold);
    if(s.scoredElapsed==null){
      s.scoredElapsed=0;
      for(const row of s.rows){
        if(row.verify)continue;
        s.scoredElapsed+=row.rt;
        if(row.switch&&s.changes[row.segment])s.changes[row.segment].start=s.scoredElapsed;
      }
    }
    return s;
  }
  function submit(s,isLeft,ms){
    if(s.scoredElapsed==null)upgrade(s);
    if(s.verify&&!canProbe(s))return null;
    const card=s.auto?s.card:s.manual;
    const correct=left(s.rule,card,s.previous)===isLeft;
    const verify=s.verify;
    const flipped=!verify&&s.cfg.noise&&next(s)<.1;
    const old=!verify&&!correct&&s.prior!=null&&left(s.prior,card,s.previous)===isLeft;
    const typed=s.typed.trim();
    const parsed=typed?parse(typed):s.guess?Number(s.guess):null;
    const row={card,correct,verify,flipped,old,isLeft,rule:s.rule,rt:Math.round(ms),at:Date.now(),auto:s.auto,
      text:typed,parsed,mode:s.cfg.noiseMode,segment:s.changes.length,turn:(s.rows[s.rows.length-1]?.turn||0)+Number(!verify)};
    s.rows.push(row);
    s.elapsed+=ms;
    s.previous=card;
    s.verify=false;
    if(verify){
      if(s.cfg.probe==='budget')s.credits--;
    }else{
      s.scoredElapsed+=ms;
      if(s.cfg.probe==='budget'&&row.turn%5===0)s.credits=Math.min(2,s.credits+1);
      s.streak=correct?s.streak+1:0;
      s.consecutive=old?s.consecutive+1:0;
      const change=s.changes[s.changes.length-1];
      if(change&&s.streak===3&&change.adapt==null){
        change.adapt=s.scoredElapsed-change.start;
        s.base=Math.max(3,Math.min(6,s.base+(change.adapt<2000?-1:change.adapt>6000?1:0)));
      }
      if(s.streak>=s.threshold){
        const next=draw(s);
        s.changes.push({turn:row.turn,from:s.rule,to:next,start:s.scoredElapsed,adapt:null});
        s.prior=s.rule;s.rule=next;s.streak=0;
        s.threshold=threshold(s);
        row.switch=true;
      }
      if(s.auto)s.card=pick(s,deck);
    }
    return row;
  }
  // Compare the two rules using the actual reference card, including probes.
  // A reversal can hide a conflict. Start the second clock only on a clean
  // conflicting scored trial, then count elapsed time through three true hits.
  function evidence(s){
    const segments=s.changes.map(({turn,from,to})=>({
      turn,from,to,total:0,firstConflict:null,indistinguishable:0,conflicts:0,
      oldErrors:0,noisyConflicts:0,firstEvidence:null,adaptMs:null,adaptTurn:null,
      guessChanges:[],firstCorrectGuess:null,probes:0
    }));
    let guess=null,elapsed=0,streak=0;
    for(let i=0;i<s.rows.length;i++){
      const r=s.rows[i],part=segments[r.segment-1];
      if(r.verify){
        if(part)part.probes++;
        continue;
      }
      if(r.parsed!=null&&!matches(r.parsed,guess)){
        if(part)part.guessChanges.push({turn:r.turn,from:guess,to:r.parsed});
        guess=r.parsed;
      }
      if(!part)continue;
      part.total++;
      if(matches(r.parsed,part.to)&&part.firstCorrectGuess==null)part.firstCorrectGuess=r.turn;
      const ref=s.rows[i-1]?.card;
      if(left(part.from,r.card,ref)!==left(part.to,r.card,ref)){
        if(part.firstConflict==null)part.firstConflict=r.turn;
        part.conflicts++;
        if(!r.correct)part.oldErrors++;
        if(r.flipped)part.noisyConflicts++;
        else if(part.firstEvidence==null){
          part.firstEvidence=r.turn;
          elapsed=0;
          streak=0;
        }
      }else if(part.firstConflict==null)part.indistinguishable++;
      if(part.firstEvidence!=null&&part.adaptTurn==null){
        elapsed+=r.rt;
        streak=r.correct?streak+1:0;
        if(streak===3){
          part.adaptMs=elapsed;
          part.adaptTurn=r.turn;
        }
      }
    }
    return segments;
  }
  function stats(s){
    const rows=s.rows.filter(r=>!r.verify);
    const total=rows.length,errors=rows.filter(r=>!r.correct).length,old=rows.filter(r=>r.old).length;
    const times=s.changes.map(c=>c.adapt).filter(v=>v!=null);
    const quick=n=>times.slice(-n).filter(v=>v<2000).length;
    const rate=total?(total-errors)*100/total:null;
    const met={free:false,switch:s.changes.length>=5,accuracy:total>=20&&rate>=80,adapt:quick(3)===3||times.length>=5&&quick(5)>=4};
    return {total,errors,old,rate,oldRate:errors?old*100/errors:null,avg:mean(times),rt:mean(rows.map(r=>r.rt)),met:met[s.cfg.goal],quick:quick(3),lastFive:quick(5),samples:times.length};
  }
  // Reports, archive tables and downloads must agree on missing samples.
  function review(s){
    const a=stats(s),changes=evidence(s);
    const samples=changes.map(c=>c.adaptMs).filter(Number.isFinite);
    return {...a,changes,oldRate:changes.some(c=>c.conflicts)?a.oldRate:null,
      evidenceMs:mean(samples),evidenceCount:samples.length};
  }
  return {ids,phases,templates,rules,name,left,parse,matches,create,upgrade,canProbe,submit,evidence,stats,review};
})();
