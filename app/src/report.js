'use strict';

// All views use the stored play order. A probe changes the previous card even
// though it does not advance the turn counter or enter the scoring denominator.
function cardReport(s,prefix=''){
  const a=Sorting.review(s),changes=a.changes;
  const byTurn=new Map(),previous=new Map(),byRule=new Map(),bySegment=new Map();
  const scored=s.rows.filter(r=>!r.verify);
  const guessed=scored.filter(r=>r.parsed!=null);
  let last=null;
  for(const row of s.rows){
    previous.set(row,last);
    last=row.card;
    if(row.verify)continue;
    byTurn.set(row.turn,row);
    if(!byRule.has(row.rule))byRule.set(row.rule,{rows:[],times:[]});
    byRule.get(row.rule).rows.push(row);
    if(!bySegment.has(row.segment))bySegment.set(row.segment,[]);
    bySegment.get(row.segment).push(row);
  }
  for(const change of s.changes){
    if(change.adapt!=null)byRule.get(change.to)?.times.push(change.adapt);
  }
  const rule=id=>(typeof id==='string'&&Sorting.rules.has(id)?tr('动态 · ','Dynamic · '):'')+Sorting.name(id);
  const side=left=>left?tr('← 左','← Left'):tr('右 →','Right →');
  const turn=n=>tr('第 '+n+' 张','Card #'+n);
  const card=r=>turn(r.turn)+' '+cardText(r.card);
  const title=(ch,i)=>tr('第 '+(i+1)+' 次切换','Switch '+(i+1))+' · '+rule(ch.from)+' → '+rule(ch.to);
  const parsedHits=rows=>rows.filter(r=>Sorting.matches(r.parsed,r.rule)).length;
  const tally=rows=>rows.filter(r=>r.correct).length+' / '+rows.length;
  const hits=rows=>rows.length?parsedHits(rows)+' / '+rows.length+' · '+cardRate(100*parsedHits(rows)/rows.length):'—';
  const reversed=scored.filter(r=>r.flipped).length;
  const inspections=s.rows.filter(r=>r.asked).length;
  const probes=s.rows.filter(r=>r.verify);
  const hasComparableError=a.oldRate!=null;
  const previousShare=hasComparableError?cardRate(a.oldRate):'—';

  // Use the same previous card so comparisons with contextual rules stay valid.
  function practiceTip(r,from,to,fallback){
    if(from==null)return fallback;
    const ref=previous.get(r);
    const example=deck.find(c=>cardText(c)!==cardText(r.card)&&Sorting.left(from,c,ref)!==Sorting.left(to,c,ref));
    if(!example)return fallback;
    const oldDir=side(Sorting.left(from,example,ref)),newDir=side(Sorting.left(to,example,ref));
    const context=ref?tr(`上一张仍是 ${cardText(ref)}，`,`Keep ${cardText(ref)} as the previous card. `):'';
    return context+tr(`试着把这张换成 ${cardText(example)}。按「${rule(from)}」选 ${oldDir}，按「${rule(to)}」选 ${newDir}。`,
      `Try ${cardText(example)} instead. “${rule(from)}” predicts ${oldDir}, and “${rule(to)}” predicts ${newDir}.`);
  }
  // Pick the first switch with an unflipped old-rule error, otherwise use
  // the first usable comparison. Never treat matching predictions as proof.
  function highlight(){
    const error=scored.find(r=>r.old&&!r.flipped);
    const index=error?error.segment-1:changes.findIndex(c=>c.firstEvidence!=null);
    const e=changes[index];
    if(e){
      const r=byTurn.get(e.firstEvidence);
      const tied=e.indistinguishable;
      const lead=tied?tr(`换规则后，前 ${tied} 张计分牌按两条规则都该放在同一边。`,
        `Both rules predicted the same side for the first ${tied} scored ${tied===1?'card':'cards'}. `):'';
      const hidden=e.firstConflict!==e.firstEvidence?tr('更早出现过不同答案，但反馈受了干扰。','Earlier disagreements had noisy feedback. '):'';
      const explanation=tr(`${card(r)} 是第一张能区分两条规则、反馈也没有被干扰的计分牌。`,
        `${card(r)} was the first scored card with different predictions and unaltered feedback.`);
      const advice=error?tr('下次遇到意外的反馈，先想一想哪张牌能区分两种猜法，再用它检验。','After an unexpected result, look for a card that separates two possible rules and test it.')
        :tr('下次尝试在提交前记下猜测，看看猜对规则和放对牌是否发生在同一张。','Next time, record a guess before you play. Compare when you first guessed the rule and when you first sorted correctly.');
      return spotlight(title(e,index),lead+hidden+explanation,r,e.from,e.to,advice);
    }
    const noisy=changes.find(c=>c.firstConflict!=null);
    if(noisy){
      const r=byTurn.get(noisy.firstConflict);
      return spotlight(title(noisy,changes.indexOf(noisy)),
        tr(`${card(r)} 是这段第一张能区分规则的计分牌，但反馈有干扰。这局所有能区分两条规则的计分牌都遇到了干扰。`,
          `${card(r)} was the first disagreement in this segment. All scored disagreements in this round had noisy feedback.`),
        r,noisy.from,noisy.to,tr('先关掉干扰练一局，比较同一张牌按两条规则各该放哪边。','Try a round with noise off and compare the two directions on each card.'));
    }
    const same=changes.find(c=>c.total);
    if(same){
      const r=bySegment.get(changes.indexOf(same)+1)[0];
      return spotlight(title(same,changes.indexOf(same)),
        tr('切换后的计分牌上，新旧规则始终给出相同方向。仅凭这些牌，无法判断何时察觉了变化。','Both rules agreed on every scored card after switching. These plays cannot show when the change was noticed.'),
        r,same.from,same.to,tr('下次在训练模式下，试着选一张能让新旧规则给出相反答案的牌来验证。','In training, try probing a card where the two rules predict opposite directions.'));
    }
    if(!scored.length)return '<div class="report-example">'+tr('还没有计分牌。验证牌单独记录。','No scored cards yet. Probes are recorded separately.')+'</div>';
    const row=scored.find(r=>!r.correct&&!r.flipped)||scored[0];
    const lastChange=changes[changes.length-1];
    const lead=lastChange?tr(`第 ${lastChange.turn} 张后发生切换。此前的出牌属于原规则阶段，此后才按新规则计分；本局在新阶段还没有计分牌。`,
      `The rule switched after card #${lastChange.turn}. Earlier plays belonged to the previous-rule phase; the new-rule phase began afterward, and this round ended before any scored card in that phase. `)
      :tr('本局还没有切换。','There were no rule changes. ');
    const compare=row.parsed!=null&&!Sorting.matches(row.parsed,row.rule)?row.parsed:null;
    const info=row.flipped?tr('这张牌的反馈受到干扰。','This feedback was altered. ')
      :row.correct?tr('这张牌放对了。','You sorted this card correctly. '):tr('看一看这张牌应该放哪边。','Check where this card belongs. ');
    const tip=compare!=null?tr('对比你的猜测与实际规则。下一次可以找一张能区分这两条规则的牌。','Compare your recorded guess and the actual rule. Try finding a card that separates them.')
      :tr('想练习发现变化，先在同一局完成一次切换，再多打几张看看新规则。','To practice detecting changes, keep playing for a few cards after the first switch.');
    return spotlight(card(row),lead+info,row,compare,row.rule,tip,true);
  }
  function spotlight(heading,body,r,oldRule,newRule,tip,single=false){
    const prev=previous.get(r);
    const box=(label,value)=>`<div><small>${label}</small><b>${value}</b></div>`;
    const oldLabel=single?tr('你当时猜的规则','Guess'):tr('原规则','Previous');
    const newLabel=single?tr('实际规则','Rule'):tr('新规则','New');
    return `<section class="report-example">
      <h3>${heading}</h3><div class="report-note">${body}</div>
      <div class="report-sides">
        ${oldRule==null?'':box(oldLabel+(single?' · '+rule(oldRule):''),side(Sorting.left(oldRule,r.card,prev)))}
        ${box(newLabel+(single?' · '+rule(newRule):''),side(Sorting.left(newRule,r.card,prev)))}
        ${box(tr('你选了','You chose'),side(r.isLeft)+' <span class="'+(r.correct?'good':'wrong')+'">'+(r.correct?'✓':'×')+'</span>')}
      </div>
      <small>${tr('参照牌 ','Previous card ')}${cardText(prev)}　${tr('当时显示 ','Feedback ')}${observed(r)}　${tr('用时 ','Time ')}${msText(r.rt)}</small>
      <div class="report-tip">${practiceTip(r,oldRule,newRule,tip)}</div>
    </section>`;
  }

  function changeDetail(e,i){
    const rows=bySegment.get(i+1)||[];
    const lines=[];
    if(!e.total)lines.push(tr('此段还没有计分牌，暂时无法判断。','No scored plays in this segment yet.'));
    else if(e.firstConflict==null){
      lines.push(tr(`这 ${e.total} 张计分牌上，两条规则给出的方向完全相同。`,
        `The rules agreed on ${e.total} out of ${e.total} scored cards.`));
    }else{
      const first=byTurn.get(e.firstConflict);
      const prefix=e.indistinguishable?tr(`前 ${e.indistinguishable} 张计分牌给出的答案相同。`,`The rules agreed on the first ${e.indistinguishable} scored card(s). `):'';
      lines.push(prefix+tr(`从 ${card(first)} 开始，两条规则首次给出不同方向。`,`The first disagreement was on ${card(first)}.`));
      if(e.noisyConflicts){
        lines.push(tr(`有 ${e.noisyConflicts} 张能区分规则的牌受到了干扰。`,`Altered feedback on disagreements · ${e.noisyConflicts}. `)+
          (e.firstEvidence==null?tr('本段缺少可靠的对照。','No unaltered comparison was available.'):
            tr(`第一次能靠正常反馈区分规则是在 ${card(byTurn.get(e.firstEvidence))}。`,`The first unaltered disagreement was on ${card(byTurn.get(e.firstEvidence))}.`)));
      }
      lines.push(tr(`共有 ${e.conflicts} 张计分牌能区分两条规则，其中 ${e.oldErrors} 张选了原规则指向的一边。`,
        `You chose the previous direction on ${e.oldErrors} of the ${e.conflicts} scored ${e.conflicts===1?'card':'cards'} where the rules disagreed.`));
      if(e.firstEvidence!=null){
        lines.push(e.adaptMs==null?
          tr(`从第 ${e.firstEvidence} 张重新计算，还没连对 3 张。`,'No three-hit streak from the first unaltered disagreement onward.'):
          tr(`从第 ${e.firstEvidence} 张开始重新计算，到第 ${e.adaptTurn} 张连对 3 张，用时 ${msText(e.adaptMs)}。`,
            `Counting from the first unaltered disagreement, you reached three consecutive hits on #${e.adaptTurn} in ${msText(e.adaptMs)}.`));
      }
    }
    if(e.probes)lines.push(tr(`另有 ${e.probes} 次验证。验证牌可作为下一张的参照，不计入上述张数和用时。`,
      `Probes (${e.probes}) can serve as previous cards. Their count and time are excluded above.`));
    const guesses=e.guessChanges.map(g=>`<li>${turn(g.turn)} · ${g.from==null?tr('记录猜测 ','Recorded '):rule(g.from)+' → '}${rule(g.to)}</li>`).join('');
    if(e.firstCorrectGuess!=null)lines.push(tr(`第 ${e.firstCorrectGuess} 张的猜测首次与本段规则一致。`,`The first recorded correct guess in this segment was on #${e.firstCorrectGuess}.`));
    const diffRows=rows.filter(r=>Sorting.left(e.from,r.card,previous.get(r))!==Sorting.left(e.to,r.card,previous.get(r)));
    const table=diffRows.length?gridTable(t(['牌序|参照牌|原规则|新规则|选择|显示|备注','Card|Previous|Old|New|Choice|Shown|Notes']).split('|'),diffRows.map(r=>{
      const sideOld=Sorting.left(e.from,r.card,previous.get(r));
      return [card(r),cardText(previous.get(r)),side(sideOld),side(!sideOld),side(r.isLeft),observed(r),r.flipped?tr('干扰','Noise'):r.turn===e.firstEvidence?tr('首次正常反馈','First unaltered'):''];
    })):'';
    return section(title(e,i),`<div class="report-segment">
        <small>${tr('切换发生在第 ','Switched after #')}${e.turn}${tr(' 张之后 · 切换到首次连对 3 张 ',' · First streak from switch ')}${msText(s.changes[i].adapt)}</small>
        <ul>${lines.map(l=>'<li>'+l+'</li>').join('')}</ul>
        ${guesses?'<b>'+tr('可识别的猜测变化','Recorded guess changes')+'</b><ul>'+guesses+'</ul>':''}
        ${table}
      </div>`);
  }

  function performanceTables(){
    const weak=[];
    const scores=Array.from(byRule,([id,m])=>{
      const ratio=m.rows.filter(r=>r.correct).length/m.rows.length;
      if(m.rows.length>=3&&ratio<.5)weak.push(rule(id));
      const color=ratio>=.75?'good':ratio<.5?'wrong':'';
      return [rule(id),tally(m.rows),'<b class="'+color+'">'+cardRate(ratio*100)+'</b>',msText(mean(m.rows.map(r=>r.rt))),msText(mean(m.times)),m.rows.filter(r=>r.old).length];
    });
    const reviews=Array.from(bySegment,([i,rows])=>{
      const g=rows.filter(r=>r.parsed!=null),first=g.find(r=>Sorting.matches(r.parsed,r.rule));
      const rate=rows.filter(r=>r.correct).length/rows.length;
      const gap=rate>=.7&&g.length&&parsedHits(g)/g.length<.5;
      return [rows[0].turn+'–'+rows[rows.length-1].turn,rule(rows[0].rule),tally(rows)+' · '+cardRate(rate*100),hits(g),first?'#'+first.turn:'—',msText(s.changes[i-1]?.adapt),gap?tr('出牌较准，可回看猜测','Review guesses'):''];
    });
    const instruction=tr('猜测命中按有可识别猜测的计分牌计算。沿用同一猜测也会逐张记录。','Guess accuracy counts each scored play with a recognized guess, including repeated guesses.');
    return (weak.length?`<div class="report-weak">${tr('可重点练习 ','Try practicing ')}${weak.join(' · ')}<br><small>${tr('本局至少出现 3 张，正确率低于 50%。可以搭配一条熟悉的规则做自定义练习。','At least 3 plays with accuracy below 50%. Pair a rule with one you know in Custom.')}</small></div>`:'')+
      section(tr('分段表现与猜测','Segments & guesses'),'<small>'+instruction+'</small>'+gridTable(t(['牌序|规则|正确|猜测命中|首次猜中|切换后连对用时|回看','Cards|Rule|Correct|Guesses|First hit|Streak from switch|Review']).split('|'),reviews))+
      section(tr('规则矩阵','Performance by rule'),gridTable(t(['规则|正确|正确率|平均每张|平均适应|符合原规则的错误','Rule|Correct|Accuracy|Time|Adaptation|Old-rule errors']).split('|'),scores));
  }

  function playLog(){
    const line=r=>[r.verify?'V · '+r.turn:'#'+r.turn,cardText(r.card)+(r.auto?'':' ✎'),cardText(previous.get(r)),r.isLeft?'←':'→',r.correct===r.isLeft?'←':'→',rule(r.rule),r.correct?'✓':'×',observed(r),msText(r.rt),guessLabel(r),[
      r.old?tr('符合原规则','Old rule'):'',r.flipped?tr('干扰','Noise'):'',r.switch?tr('此后切换','Switch after'):'',r.asked?tr('质询','Inspected'):'',r.flag?'⚑':''].filter(Boolean).join(' · ')];
    const label=tr('✎ 手选　V 验证　⚑ 问题标记　表格可左右滑动。','✎ manual　V probe　⚑ flagged　Scroll sideways for details.');
    const fields=t(['序号|牌面|参照牌|选择|应放|当时规则|真实|显示|用时|猜测|标记','Turn|Card|Previous|Choice|Expected|Rule|Actual|Shown|Time|Guess|Notes']).split('|');
    return section(tr('逐张核对 · 含验证和问题标记','All cards · including probes and flags'),'<small>'+label+'</small><div class="audit-log">'+gridTable(fields,s.rows.map(line))+'</div>');
  }
  const timeline=s.rows.map(r=>{
    const label=(r.verify?'V · ':'#')+r.turn+' '+cardText(r.card)+' '+rule(r.rule)+' '+msText(r.rt);
    return `<span class="${r.correct?'good':'wrong'} ${r.switch?'sw':''} ${r.flipped?'noise':''}" title="${esc(label)}">${r.verify?'V':r.old?'◆':r.correct?'●':'×'}</span>`;
  }).join('');
  const intro=tr('第一条规则是 ','Initial rule · ')+rule(s.rows[0]?.rule??s.rule);
  const noChange=tr('本局还没有切换。','No changes yet.');
  const timing=tr('平均适应时间从换规则时算起。这里从两条规则给出不同方向、反馈又没有被干扰的第一张计分牌算起。两项都要连续答对 3 张才有用时。','Adaptation starts at the switch. The second measure restarts on the first scored disagreement with unaltered feedback. Each requires three consecutive hits.');
  const oldRows=scored.filter(r=>r.old),adaptation=a.changes.map((c,i)=>({index:i,ms:s.changes[i].adapt??c.adaptMs})).filter(c=>Number.isFinite(c.ms));
  const hardest=adaptation.length?adaptation.reduce((m,c)=>c.ms>m.ms?c:m):null;
  const summary=`<section class="report-summary" aria-label="${tr('本局摘要','Session summary')}"><h2>${tr('本局摘要','Session summary')}</h2><ul>
    <li>${tr(`本局共 ${scored.length} 张计分牌，真实正确率 ${cardRate(a.rate)}。`,`${scored.length} scored cards · accuracy ${cardRate(a.rate)}.`)}</li>
    <li>${hardest?tr(`第 ${hardest.index+1} 次切换的适应用时最长，为 ${msText(hardest.ms)}。`,`Switch ${hardest.index+1} took the longest to adapt: ${msText(hardest.ms)}.`):tr('暂时没有足够样本计算适应时间。','Not enough data to calculate adaptation time yet.')}</li>
    <li>${oldRows.length?tr(`有 ${oldRows.length} 次选择符合旧规则，最早出现在第 ${oldRows[0].turn} 张。`,`${oldRows.length} old-rule choices, first on card ${oldRows[0].turn}.`):tr('没有明确的旧规则错误。','No clear old-rule errors.')}</li>
  </ul></section>`;
  return `<div class="audit" id="${prefix}report-overview">
    <div class="report-label"><b>${esc(cardName(s))}</b><span>${cardGoal(s,a)}</span></div>
    <nav class="report-nav" aria-label="${tr('报告章节','Report sections')}"><a href="#${prefix}report-overview">${tr('概览','Overview')}</a><a href="#${prefix}report-changes">${tr('切换','Changes')}</a><a href="#${prefix}report-performance">${tr('表现','Performance')}</a><a href="#${prefix}report-log">${tr('逐张','Cards')}</a></nav>
    ${summary}
    ${highlight()}
    ${!s.cfg.play&&probes.length?'<small>'+tr('旧档案的平均适应时间可能包含验证用时。重新计算的项目已排除验证牌。','Adaptation times saved in older reports may include probes. Recalculated times exclude them.')+'</small>':''}
    ${numbers([cardRate(a.rate),tr('真实正确率','Accuracy')],[tally(scored),tr('正确 / 计分牌','Correct / scored')],[s.changes.length,tr('规则切换','Changes')],[msText(a.avg),tr('平均适应时间','Mean adaptation')],[msText(a.rt),tr('计分牌平均用时','Mean time per card')],[hasComparableError?a.old+' / '+a.errors:'—',tr('符合原规则 / 全部错误','Old rule / errors')])}
    <div class="strip">${chip(tr('猜测命中 ','Guesses ')+hits(guessed))}${chip(tr('验证 ','Probes ')+probes.length)}${chip(tr('质询 ','Inspected ')+inspections)}${chip(tr('干扰 ','Reversed ')+reversed)}${chip(tr('符合原规则的错误占比 ','Old-rule share ')+previousShare)}</div>
    <div class="report-line"><b>${tr('从能区分规则的牌到连对 3 张的平均用时','Mean time to three hits from first unaltered disagreement')}</b> <strong>${msText(a.evidenceMs)}</strong></div>
    <small>${timing} ${tr(`共有 ${a.evidenceCount} 段可计算。没有样本时显示 —。`,`Segments used for this measure · ${a.evidenceCount}. Dashes indicate no sample.`)}</small>
    <div class="timeline">${timeline}</div>
    <small>${tr('● 正确　× 错误　◆ 错误且符合原规则　V 验证　橙框为干扰　竖线后切换','● correct　× wrong　◆ old-rule error　V probe　orange for noise　line before switch')}</small>
    <div class="report-changes" id="${prefix}report-changes">
      <h3>${tr('逐次回看规则切换','Review each rule change')}</h3>
      <small>${intro}${changes.length?'':' · '+noChange}</small>
      ${changes.map(changeDetail).join('')}
    </div>
    <div id="${prefix}report-performance">${performanceTables()}</div>
    <div id="${prefix}report-log">${playLog()}</div>
  </div>`;
}
