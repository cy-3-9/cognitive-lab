'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const sandbox={assert,console,structuredClone,tr:zh=>zh,t:a=>a[0]};
const source=['data','random','games','nback','rules','cards','table'].map(x=>fs.readFileSync('src/'+x+'.js','utf8')).join('\n');
const suite=()=>{
  const truth=(id,c,p)=>{
    const r=c.rank,d=r-p?.rank,odd=r%2,red=[0,2].includes(c.suit),prime=[2,3,5,7,11,13].includes(r);
    if(typeof id==='number')return !![null,odd,!odd,red,!red,r<7,r>6,r===1||prime,red?odd:!odd,red?!odd:odd,d>0,c.suit===p?.suit,r%3===0,p&&c.suit%2===p.suit%2,d<0,d===0][id];
    const [code,n]=id.slice(1).split('-');
    return !![null,r%n===0,r<=+n,r>=+n,n.includes(String(c.suit)),red&&odd,!red&&!odd,prime,d>=+n,-d>=+n,Math.abs(d)<=+n,Math.abs(d)%2===1,red||r<=+n][+code];
  };
  let cases=0;
  for(const [id,rule] of Sorting.rules){
    for(const label of rule.name)assert.ok(Sorting.matches(Sorting.parse(label),id),label);
    for(const c of deck)for(const p of [null,...deck]){
      assert.equal(Sorting.left(id,c,p),truth(id,c,p),id+' '+JSON.stringify([c,p]));cases++;
    }
  }
  assert.equal(Sorting.ids.length,15);assert.equal(Sorting.templates.length,12);
  assert.deepEqual([0,1,2,3].map(i=>preset(i).ids.length),[3,6,7,15]);
  assert.deepEqual(preset(3).ids,Sorting.ids);
  assert.equal(preset(3).dynamic,true);
  assert.equal(Sorting.parse('3的倍数放左'),12);assert.equal(Sorting.parse('同花色'),11);
  assert.equal(Sorting.parse('这是一条笔记'),null);
  assert.equal(Sorting.parse('红色放左，黑色放右'),3);
  assert.equal(Sorting.parse('左奇右偶'),1);
  assert.equal(Sorting.parse('奇数放右，偶数放左'),2);
  const cfg={...preset(0),play:'practice',probe:'budget',ids:[1,2],auto:false,noise:true,goal:'adapt'};
  let s=Sorting.create(cfg);
  s.rule=1;s.threshold=4;
  assert.equal(Sorting.stats(s).avg,null);
  const rng=Math.random;Math.random=()=>0;
  for(let i=0;i<3;i++)assert.ok(Sorting.submit(s,true,120).flipped);
  s.verify=true;
  const row=Sorting.submit(s,false,700);
  assert.equal(row.verify,true);assert.equal(row.flipped,false);assert.equal(s.streak,3);assert.equal(Sorting.stats(s).total,3);
  Sorting.submit(s,true,120);assert.equal(s.rule,2);assert.equal(s.changes.length,1);
  assert.ok(Sorting.submit(s,true,500).old);
  for(let i=0;i<3;i++)Sorting.submit(s,false,300);
  assert.equal(s.changes[0].adapt,1400);assert.equal(s.base,4);assert.equal(Sorting.stats(s).oldRate,100);
  Math.random=rng;
  s.changes=[1000,1500,2500,1900,1900].map(adapt=>({adapt}));
  assert.ok(Sorting.stats(s).met);s.changes[3].adapt=2000;assert.ok(!Sorting.stats(s).met);
  s.changes=[1800,1300,1900].map(adapt=>({adapt}));assert.ok(Sorting.stats(s).met);
  // Probes use credits independently of the hidden switch. A probe never
  // consumes the pending automatic card, the scored clock, or a scored turn.
  const testConfig={...cfg,auto:true,noise:false,goal:'accuracy'};
  const play=(state,correct=true,ms=100)=>{
    const action=Sorting.left(state.rule,state.auto?state.card:state.manual,state.previous);
    return Sorting.submit(state,action===correct,ms);
  };
  const spend=state=>{state.verify=true;return play(state,true,9000);};
  const budget=Sorting.create(testConfig);
  const waiting=budget.card;
  assert.ok(Sorting.canProbe(budget));assert.equal(budget.credits,2);
  assert.ok(spend(budget).verify);assert.equal(budget.card,waiting);
  assert.ok(spend(budget).verify);assert.equal(budget.credits,0);
  assert.ok(!Sorting.canProbe(budget));assert.equal(spend(budget),null);
  assert.equal(budget.elapsed,18000);assert.equal(budget.scoredElapsed,0);assert.equal(budget.rows.length,2);
  budget.verify=false;
  for(let i=1;i<=19;i++){
    play(budget,i>4);
    assert.equal(budget.credits,Math.min(2,Math.floor(i/5)));
    assert.equal(Sorting.stats(budget).met,false);
  }
  play(budget);assert.equal(Sorting.stats(budget).rate,80);assert.equal(Sorting.stats(budget).met,true);
  play(budget,false);assert.equal(Sorting.stats(budget).met,false);
  const perfect=Sorting.create(testConfig);
  for(let i=1;i<=20;i++){
    play(perfect);
    assert.equal(Sorting.stats(perfect).met,i===20);
  }
  for(const probe of ['budget','streak']){
    const experiment=Sorting.create({...testConfig,auto:false,play:'experiment',probe});
    assert.equal(experiment.auto,true);
    for(let i=0;i<3;i++)play(experiment);
    assert.ok(!Sorting.canProbe(experiment));assert.equal(spend(experiment),null);
    assert.equal(experiment.rows.length,3);
  }
  Math.random=()=>0;
  const locked=Sorting.create({...testConfig,probe:'streak'});
  for(let i=0;i<6;i++){
    for(let j=0;j<3;j++){assert.ok(!Sorting.canProbe(locked));play(locked);}
    assert.ok(Sorting.canProbe(locked));assert.ok(spend(locked).verify);
    assert.ok(play(locked).switch);assert.equal(locked.threshold,4);
    assert.equal(locked.streak,0);
  }
  Math.random=rng;
  assert.ok(locked.changes.slice(0,-1).every(change=>change.adapt===300));
  // Two initially identical predictions. The first conflict is reversed, the
  // next one starts a new clock. An intervening probe changes the reference.
  const story=Sorting.create({...testConfig,ids:[1,3],auto:false});
  story.rule=1;story.threshold=4;story.pool=[3];story.guess='1';
  for(let i=0;i<4;i++)play(story);
  assert.equal(story.rule,3);story.threshold=5;
  const deal=(suit,rank,ms,ok=true)=>{
    story.manual={suit,rank};
    return play(story,ok,ms);
  };
  deal(0,3,200);deal(1,4,300);
  story.cfg.noise=true;Math.random=()=>0;
  assert.ok(deal(0,2,400,false).flipped);story.cfg.noise=false;Math.random=rng;
  assert.equal(Sorting.evidence(story)[0].firstEvidence,null);
  deal(1,3,500,false);
  story.guess='3';deal(1,7,600);
  story.verify=true;story.guess='2';deal(1,6,9800);
  story.guess='3';deal(0,9,700);
  const halfway=Sorting.evidence(story)[0];
  assert.equal(halfway.adaptMs,null);assert.equal(halfway.adaptTurn,null);
  deal(1,9,800);
  const audit=Sorting.evidence(story)[0];
  assert.equal(audit.firstConflict,7);assert.equal(audit.firstEvidence,8);
  assert.equal(audit.total,7);assert.equal(audit.indistinguishable,2);
  assert.equal(audit.conflicts,4);assert.equal(audit.oldErrors,2);assert.equal(audit.noisyConflicts,1);
  assert.equal(audit.adaptMs,2600);assert.equal(audit.adaptTurn,11);assert.equal(audit.probes,1);
  assert.equal(audit.firstCorrectGuess,9);
  assert.deepEqual(audit.guessChanges,[{turn:9,from:1,to:3}]);
  assert.equal(story.changes[0].adapt,3500);
  assert.equal(Sorting.review(story).evidenceMs,2600);
  assert.equal(Sorting.review(story).evidenceCount,1);
  assert.equal(Sorting.review(story).oldRate,100);
  const early=Sorting.create(testConfig);
  play(early,false);
  assert.equal(Sorting.review(early).oldRate,null);
  assert.equal(Sorting.review(early).evidenceMs,null);
  assert.equal(story.scoredElapsed,3900);assert.equal(story.elapsed,13700);
  assert.deepEqual(Sorting.evidence(JSON.parse(JSON.stringify(story)))[0],audit);
  // The first three hits can arrive before any diagnostic card.
  const late=Sorting.create({...testConfig,ids:[1,3],auto:false});
  late.rule=1;late.threshold=4;late.pool=[3];
  for(let i=0;i<4;i++)play(late);
  assert.equal(Sorting.evidence(late)[0].total,0);
  late.threshold=4;
  for(let i=0;i<3;i++)play(late);
  assert.equal(late.changes[0].adapt,300);
  assert.equal(Sorting.evidence(late)[0].indistinguishable,3);
  assert.equal(Sorting.evidence(late)[0].firstConflict,null);
  late.manual={rank:2,suit:0};play(late);
  assert.equal(Sorting.evidence(late)[0].firstEvidence,8);
  assert.equal(Sorting.evidence(late)[0].adaptMs,null);
  // Legacy snapshots have elapsed clock values including earlier probes.
  const legacy=JSON.parse(JSON.stringify(locked));
  delete legacy.scoredElapsed;delete legacy.credits;delete legacy.cfg.play;delete legacy.cfg.probe;
  legacy.threshold=3;legacy.changes.at(-1).start=legacy.elapsed;
  Sorting.upgrade(legacy);
  assert.equal(legacy.scoredElapsed,2400);assert.equal(legacy.threshold,4);
  assert.equal(legacy.cfg.probe,'streak');
  for(let i=0;i<3;i++)play(legacy);
  assert.equal(legacy.changes.at(-1).adapt,300);
  // A context-dependent rule compares with the preceding probe. Ignoring it
  // here would turn a real conflict into a false agreement.
  const compare=Sorting.create({...testConfig,ids:[10,14],auto:false});
  compare.rule=10;compare.pool=[14];compare.threshold=4;
  compare.manual={suit:0,rank:5};
  for(let i=0;i<4;i++)play(compare);
  compare.manual={suit:1,rank:7};spend(compare);
  compare.manual={suit:0,rank:5};assert.ok(play(compare).isLeft);
  assert.equal(Sorting.evidence(compare)[0].firstConflict,5);
  const seededA=Sorting.create({...preset(0),seed:'same-session'});
  const seededB=Sorting.create({...preset(0),seed:'same-session'});
  assert.deepEqual(seededA.card,seededB.card);assert.equal(seededA.rule,seededB.rule);
  assert.equal(seededA.threshold,seededB.threshold);assert.ok(Number.isInteger(seededA.rngState));
  for(let i=0;i<20;i++){
    const leftA=Sorting.left(seededA.rule,seededA.card,seededA.previous);
    const leftB=Sorting.left(seededB.rule,seededB.card,seededB.previous);
    assert.equal(leftA,leftB);
    const rowA=Sorting.submit(seededA,leftA,100+i%5),rowB=Sorting.submit(seededB,leftB,100+i%5);
    assert.equal(rowA.correct,rowB.correct);assert.deepEqual(seededA.card,seededB.card);
    assert.equal(seededA.rule,seededB.rule);assert.equal(seededA.rngState,seededB.rngState);
    assert.deepEqual(seededA.changes,seededB.changes);
  }
  const restored=JSON.parse(JSON.stringify(seededA));
  const nextLeft=Sorting.left(seededA.rule,seededA.card,seededA.previous);
  const expected=Sorting.submit(seededA,nextLeft,200),actual=Sorting.submit(restored,nextLeft,200);
  assert.deepEqual({...actual,at:0},{...expected,at:0});
  assert.deepEqual(restored.card,seededA.card);assert.equal(restored.rngState,seededA.rngState);
  console.log('PASS credits, experiment, streak, accuracy floor, noise, probe timing, evidence, context and resume');
  let seed=917;
  Math.random=()=>((seed=seed*16807%2147483647)-1)/2147483646;
  s=Sorting.create({...preset(3),ids:[1,2],dynamic:true});
  for(let step=0;step<1000;step++){
    const before=s.rule;
    const answer=truth(s.rule,s.card,s.previous);
    const r=Sorting.submit(s,answer,step%10<5?100:2500);
    assert.ok(r.correct);
    if(r.switch){assert.ok(!Sorting.matches(before,s.rule));s=JSON.parse(JSON.stringify(s));}
    assert.ok(s.threshold>=3&&s.threshold<=7);
  }
  assert.ok(s.changes.some(r=>typeof r.to==='string'));
  assert.equal(Sorting.stats(s).rate,100);
  const randomTable={n:5,kind:'numbers',order:'random'};
  assert.deepEqual(tableValues(randomTable,Random.create('table')),tableValues(randomTable,Random.create('table')));
  let boards=0;
  for(let n=3;n<=10;n++)for(const kind of ['numbers','letters','dual'])for(const order of ['up','down','random']){
    const v=tableValues({n,kind,order});
    assert.equal(new Set(v.map(x=>x.name)).size,n*n);
    assert.equal(new Set(v.map(x=>x.v)).size,n*n);boards++;
  }
  assert.equal(letterName(27),'AA');assert.equal(letterName(100),'CV');
  const score=(x,y)=>[x,y].map(balanced=>({balanced,hits:1,falseAlarms:0}));
  assert.equal(nextN(1,score(80,93)),2);
  assert.equal(nextN(3,score(91,95)),4);
  assert.equal(nextN(4,score(90,90)),5);
  assert.equal(nextN(7,score(90,90)),7);
  assert.equal(nextN(2,score(49,75)),1);
  assert.equal(nextN(1,score(10,50)),1);
  assert.equal(nextN(2,score(51,75)),2);
  assert.equal(nextN(2,[{hits:0,falseAlarms:0},{hits:0,falseAlarms:0}]),1);
  for(const n of [1,2,3,4,5,6,7])for(const adaptive of [true,false])for(let k=0;k<100;k++){
    const seed=String(k),sequence=NBack.generate(Random.create(seed),n,adaptive);
    assert.deepEqual(sequence,NBack.generate(Random.create(seed),n,adaptive));
    assert.equal(sequence.length,n+(adaptive?20:18));
    const trials=sequence.slice(n).map((_,j)=>{
      const t=NBack.trial(sequence,n,j+n,false,false);
      return {...t,mp:t.p,ml:t.l};
    });
    const stats=NBack.score(trials);
    assert.equal(NBack.value(stats),100);
    if(adaptive){
      assert.ok(sequence.every(t=>t.p!==4));
      assert.deepEqual(stats.map(s=>s.targets),[6,6]);
      assert.equal(trials.filter(t=>t.p&&t.l).length,2);
    }
    const record={extra:{protocol:2,n,adaptive,sequence,trials,stats},value:100,mode:NBack.mode(n,adaptive,stats)};
    assert.ok(NBack.valid(record));
    const skip=NBack.score(trials.map(t=>({...t,mp:false,ml:false})));
    assert.equal(NBack.value(skip),0);assert.equal(nextN(n,skip),Math.max(1,n-1));
    if(adaptive){
      const all=NBack.score(trials.map(t=>({...t,mp:true,ml:true})));
      assert.equal(NBack.value(all),50);assert.equal(nextN(n,all),n);
      for(const mask of [1,2,3]){
        const idx=trials.findIndex(t=>Number(t.p)+Number(t.l)*2===mask);
        const once=NBack.score(trials.map((t,j)=>({...t,mp:j===idx&&t.p,ml:j===idx&&t.l})));
        assert.deepEqual(once.map(s=>s.hits),[mask&1,mask>>1]);assert.ok(once.every(s=>!s.falseAlarms));
        assert.equal(NBack.value(once),mask===3?58:54);
      }
    }
    assert.ok(!NBack.valid({...record,extra:{...record.extra,trials:trials.slice(1)}}));
  }
  console.log('PASS 1400 reproducible N-back rounds, exact matches, grades and strict backup validation');
  assert.equal(LAB_DATA.lexicons.length,8);assert.equal(LAB_DATA.puzzles.length,5);
  for(const language of [0,1]){
    const words=LAB_DATA.lexicons.flatMap(pack=>[...pack.words,...pack.foils,pack.lure].map(w=>w[language]));
    assert.equal(new Set(words).size,words.length);
  }
  for(const pack of LAB_DATA.lexicons){
    assert.equal(pack.words.length,12);assert.equal(pack.foils.length,4);assert.ok(pack.lure);
    assert.equal(new Set([...pack.words,pack.lure,...pack.foils].map(t)).size,17);
  }
  for(const puzzle of LAB_DATA.puzzles){
    assert.ok(puzzle.ok(2,4,6));assert.ok(puzzle.ok(...puzzle.counter));
    assert.equal(puzzle.candidates[puzzle.answer],puzzle.id);
    let candidates=logicCandidates(puzzle,[]),tests=[];
    while(candidates.length>1){
      const ns=distinguish(candidates);assert.ok(ns);
      tests.push({ns,valid:puzzle.ok(...ns)});
      const next=logicCandidates(puzzle,tests);assert.ok(next.length>0&&next.length<candidates.length);candidates=next;
    }
    assert.equal(puzzle.options.length,3);assert.equal(t(puzzle.options[puzzle.answer]),t(puzzle.name));
  }
  console.log('PASS',cases,'card comparisons, 1000 plays,',s.changes.length,'switches and',boards,'table sequences');
};
vm.runInNewContext(source+'\n('+suite.toString()+')()',sandbox);
