'use strict';

// Each step keeps all earlier rules. The example uses just one pair from the pool.
function cardSteps(){
  const range=n=>Sorting.ids.slice(0,n);
  return [
    {title:tr('三条基础规则','Three starting rules'),ids:[1,3,5],pair:[1,3],
      example:tr('先练奇偶、红黑和大小。♥3 是红牌，也是奇数和小牌，放左答对了，三种解释都说得通。','Start with parity, color and size. The ♥3 is red, odd and low. All three rules send it left.')},
    {title:tr('奇偶反过来','Reverse parity'),ids:[1,2,3,5],pair:[2,3],
      example:tr('加入“偶数放左”。♥8 放左既可能因为它是偶数，也可能因为它是红牌。','Now even numbers can go left. A ♥8 might go left because it is even or because it is red.')},
    {title:tr('红黑反过来','Reverse color'),ids:range(5),pair:[4,1],
      example:tr('加入“黑牌放左”。♠7 是黑牌，也是奇数。想想换一种花色后，这两条规则还会同意吗？','Black can now go left. A ♠7 is black and odd. Would a different suit change the answer?')},
    {title:tr('大小反过来','Reverse size'),ids:range(6),pair:[6,2],
      example:tr('现在有第二阶段的全部六条规则。A 到 6 是小牌，7 到 K 是大牌。8 既是大牌又是偶数。','Level 2 now has all six rules. Low is A–6, high is 7–K. An 8 is both high and even.')},
    {title:tr('加入 A 和质数','Ace and primes'),ids:range(7),pair:[7,1],
      example:tr('新规则把 A、2、3、5、7、J、K 放左。A 是特例。J 算 11，Q 算 12，K 算 13。','Send A, 2, 3, 5, 7, J and K left. The ace is a special case. J, Q and K count as 11, 12 and 13.')},
    {title:tr('同时看颜色和奇偶','Color and parity'),ids:range(9),pair:[8,3],
      example:tr('加入两条组合规则。例如红色奇数和黑色偶数都放左时，♥3 和 ♣8 虽然颜色不同，却要放到同一边。','Add two combined rules. If red odds and black evens go left, ♥3 and ♣8 belong together despite their colors.')},
    {title:tr('跟上一张比较','Use the previous card'),ids:range(15),pair:[11,13],previous:{suit:0,rank:7},
      example:tr('加入六条外卡。用 ♥7 当上一张牌，同花色要求都是红桃，同色则红桃、方块都可以。','Add six wildcards. With ♥7 as the previous card, same suit requires hearts. Same color allows hearts or diamonds.')},
    {title:tr('尝试动态外卡','Dynamic wildcards'),ids:range(15),dynamic:true,pair:[5,'d2-4'],
      example:tr('换规则时可能抽到带参数的新条件。例如“小牌放左”的分界是 6，而动态规则可能要求点数不超过 4 才放左。','A switch may introduce a new condition. Low normally means up to 6, while a dynamic rule might only send ranks up to 4 left.')}
  ].map(step=>({dynamic:false,...step}));
}

function lessonCards(step,lastAnswer,rng){
  // One diagnostic card and two controls. Score each against the live rule engine.
  const [first,second]=step.pair;
  const groups={left:[],right:[],split:[]};
  for(const card of deck){
    const a=Sorting.left(first,card,step.previous),b=Sorting.left(second,card,step.previous);
    const key=a!==b?'split':a?'left':'right';
    if(key!=='split'||card!==lastAnswer)groups[key].push({card,a,b});
  }
  return Random.shuffle(rng,[groups.left,groups.right,groups.split].map(list=>Random.pick(rng,list)));
}

function cardLessons(ctx,launch,back,index=0){
  const steps=cardSteps(),rng=Random.create(ctx.rng.seed+'-lesson');
  const current=steps[index]?index:0;
  const action=(key,label)=>btn(label,'lesson-'+key,'link');
  const poolLabel=s=>s.ids.length+tr(' 条规则',' rules')+(s.dynamic?tr(' + 动态',' + dynamic'):'');
  ctx.stage(`<div class="lesson">
    <header><h1>${tr('渐进训练','Guided practice')}</h1>${action('back',tr('返回设置','Back to settings'))}</header>
    <div class="lesson-body">
      <div class="lesson-path" role="group" aria-label="${tr('选择训练步骤','Select a step')}">
        ${steps.map((step,i)=>`<button data-do="lesson-step-${i}"><span>${i+1}</span>${step.title}</button>`).join('')}
      </div>
      <label class="lesson-picker">${tr('选一步','Step')}${select('lesson-index',steps.map((step,i)=>[i,(i+1)+' · '+step.title]))}</label>
      <div class="lesson-focus"></div>
    </div>
  </div>`);
  const panel=ctx.el.querySelector('.lesson-focus'), picker=ctx.el.querySelector('#lesson-index');
  const tabs=[...ctx.el.querySelectorAll('.lesson-path button')];
  tabs.forEach((tab,i)=>tab.onclick=()=>openStep(i));
  picker.onchange=()=>openStep(Number(picker.value));
  ctx.el.querySelector('[data-do="lesson-back"]').onclick=back;

  function openStep(i){
    const step=steps[i],labels=step.pair.map(Sorting.name);
    const names=tr(['甲','乙'],['A','B']);
    picker.value=String(i);
    tabs.forEach((tab,n)=>tab.setAttribute('aria-pressed',String(i===n)));
    const pool=step.ids.map(id=>`<li>${id} · ${Sorting.name(id)}</li>`).join('');
    panel.innerHTML=`
      <h2>${step.title}</h2>
      <p>${step.example}</p>
      <div class="lesson-task">
        <header><small>${tr('试一试 · 不计分','Try it · unscored')}</small>${action('shuffle',tr('换一组','New cards'))}</header>
        <h3>${tr('哪张牌会让这两条规则选不同方向？','Which card goes in different directions under these rules?')}</h3>
        <div class="lesson-pair">${labels.map((label,k)=>`<div><b>${names[k]}</b> ${label}</div>`).join('')}</div>
        <div class="lesson-cards"></div>
        <div class="lesson-note" role="status" aria-atomic="true"></div>
      </div>
      <div class="lesson-actions">
        ${btn(tr('开始第 '+(i+1)+' 步训练','Practice step '+(i+1)),'lesson-start','primary')}
        ${i+1<steps.length?action('next',tr('看下一步 →','Next example →')):''}
      </div>
      <details><summary>${tr('本步训练范围','Rules in this step')} · ${poolLabel(step)}</summary>
        <p>${tr('A 算 1，J、Q、K 分别是 11、12、13。A 到 6 是小牌，7 到 K 是大牌。满足条件放左，其余放右。','A counts as 1. J, Q and K are 11, 12 and 13. Low is A–6, high is 7–K. Match the left condition or go right.')}</p>
        <ul>${pool}</ul>
        ${step.dynamic?tr('另有 12 种动态模板，详见玩法说明。','Includes 12 dynamic templates in How to play.'):''}
      </details>`;
    panel.querySelector('[data-do="lesson-start"]').onclick=()=>launch(i);
    const next=panel.querySelector('[data-do="lesson-next"]');
    if(next)next.onclick=()=>{
      openStep(i+1);
      const focus=picker.offsetWidth?picker:tabs[i+1];
      focus.focus({preventScroll:true});
      if(panel.getBoundingClientRect().top<0)ctx.el.scrollIntoView({block:'start'});
    };
    const cards=panel.querySelector('.lesson-cards'),note=panel.querySelector('.lesson-note');
    let lastAnswer;
    function deal(){
      const choices=lessonCards(step,lastAnswer,rng);
      lastAnswer=choices.find(x=>x.a!==x.b).card;
      cards.innerHTML=choices.map(({card},n)=>{
        const rank=LAB_DATA.ranks[card.rank-1],suit=LAB_DATA.suits[card.suit];
        const name=tr(['红桃','黑桃','方块','梅花'][card.suit]+rank,rank+' of '+['hearts','spades','diamonds','clubs'][card.suit]);
        const rankText=card.rank===1||card.rank>10?`<small>= ${card.rank}</small>`:'';
        return `<button data-do="lesson-card-${n}" aria-label="${name}" class="${card.suit%2?'':'lesson-red'}"><span>${suit}</span>${rank}${rankText}</button>`;
      }).join('');
      const reference=step.previous?tr('上一张是 ♥7。','Previous card is ♥7. '):'';
      note.textContent=reference+tr('点任意一张，看两条规则各自会怎么选。','Pick a card to see both predictions.');
      const side=v=>v?tr('放左','left'):tr('放右','right');
      const buttons=[...cards.children];
      buttons.forEach((button,n)=>button.onclick=()=>{
        const {card,a,b}=choices[n],split=a!==b;
        buttons.forEach(x=>x.removeAttribute('data-answer'));
        button.dataset.answer=split?'split':'same';
        const name=LAB_DATA.suits[card.suit]+LAB_DATA.ranks[card.rank-1];
        const directions=tr(name+' 按甲放'+(a?'左':'右')+'，按乙放'+(b?'左':'右')+'。',name+' goes '+side(a)+' under A and '+side(b)+' under B. ');
        const message=split?tr('选对了！','Good choice! '):tr('再试试。','Try again. ');
        const reason=split?tr('只要规则没变、反馈可靠，这张牌就能排除一个猜测。','With a stable rule and reliable feedback, this card rules out one guess.'):tr('两种猜测都说得通。','Both guesses predict the same side.');
        note.innerHTML=`<b class="${split?'good':''}">${message}</b>${directions}${reason}`;
      });
    }
    panel.querySelector('[data-do="lesson-shuffle"]').onclick=deal;
    deal();
  }
  openStep(current);
  ctx.focus();
  ctx.el.scrollIntoView({block:'start'});
}
