'use strict';
// Keep only navigation information in browser history. Never restore a running timer.
const Navigation=(()=>{
  let current=null,returning=false,goingHome=false,homeY=0,hideTimer,hovering=false;
  const sidebar=document.getElementById('sidebar'),handle=document.getElementById('menu-handle');
  const root=document.documentElement;
  if('scrollRestoration' in history)history.scrollRestoration='manual';
  const write=(method,state)=>{
    current=state;
    try{history[method](state,'',location.href.split('#')[0]);}catch{history[method](state,'');}
  };
  function visit(to){
    if(returning)return;
    if(!current){write('replaceState',{lab:true,page:to,index:0,y:0});return;}
    if(current.page==='home')homeY=scrollY;
    if(current.page===to){
      if(current.round)write('replaceState',{...current,round:false,reusable:true,y:0});
      return;
    }
    write('replaceState',{...current,y:scrollY,filter});
    write('pushState',{lab:true,page:to,index:current.index+1,y:to==='home'?homeY:0,filter});
  }
  function round(){
    stopScroll();closeMenu();
    deep=false;topButton.inert=true;topButton.classList.remove('shown');
    if(current.round||returning)return;
    // Replays share one history entry, even across a long practice session.
    if(current.reusable){
      write('replaceState',{...current,round:true,y:0});
      return;
    }
    write('replaceState',{...current,y:scrollY});
    write('pushState',{...current,index:current.index+1,round:true,y:0});
  }
  function backAction(){
    const dialog=document.querySelector('dialog[open]');
    if(dialog)return dialog.querySelector('[data-do="close"],[data-do="stay"]');
    if(active)return document.querySelector('#stage [data-do="exit-round"],.sorting [data-do="end"],.vision [data-do="leave"],[data-do="nb-leave"],[data-do="stop-stroop"],.nb-demo [data-do="return"]');
    return document.querySelector('[data-do="lesson-back"]')||
      (document.getElementById('card-level')&&document.querySelector('#main>.back'));
  }
  window.addEventListener('popstate',e=>{
    const target=e.state;
    if(!target?.lab||!current)return;
    const back=target.index<current.index;
    // A chosen main tab opens at its top. Native back still restores the old offset.
    const homeTab=goingHome==='top'&&target.page==='home';
    const action=back&&!goingHome&&backAction();
    goingHome=false;
    if(action){
      returning=true;
      try{action.click();}finally{returning=false;}
      if(active||current.page!==target.page||document.querySelector('#card-level,.lesson')){
        write('pushState',{...current,index:target.index+1});
      }else current=target;
      return;
    }
    if(back&&target.page===page&&!current.round&&!target.round&&target.index>0){
      current=target;history.back();return;
    }
    if(active&&!exitOK()){write('pushState',{...current,index:target.index+1});return;}
    current=homeTab?{...target,y:0}:target;
    if(target.filter)filter=target.filter;
    returning=true;
    try{navigate(target.page,true);}finally{returning=false;}
  });
  function go(to,fromMenu=false){
    if(to==='home'&&page!=='home'&&current.index>0){
      if(active&&!exitOK())return;
      // Explicit home skips any intervening result or settings screens.
      if(active){navigate(to,true);return;}
      goingHome=fromMenu?'top':'restore';history.go(-current.index);
    }else navigate(to,false,null,fromMenu?to:null);
  }
  const topButton=document.getElementById('back-top');
  let scrolling=0,deep=false;
  function stopScroll(){
    cancelAnimationFrame(scrolling);
    scrolling=0;
  }
  function syncTop(){
    if(!current)return;
    const h=innerHeight;
    // Separate show/hide thresholds avoid flicker near the first screen.
    deep=page!=='home'&&!active&&root.scrollHeight>2.5*h&&scrollY>=(deep ? .5 : 1)*h;
    const visible=deep&&!open();
    if(topButton.classList.contains('shown')!==visible){
      topButton.inert=!visible;
      topButton.classList.toggle('shown',visible);
    }
  }
  function backToTop(){
    stopScroll();
    const y=scrollY,start=performance.now();
    const duration=y<2*innerHeight?350:y<5*innerHeight?450:550;
    function frame(now){
      const t=Math.min(1,Math.max(0,(now-start)/duration));
      window.scrollTo(0,Math.round(y*(1-t*t*(3-2*t))));
      if(t<1)scrolling=requestAnimationFrame(frame);
      else{
        scrolling=0;
        if(root.dataset.keyboard)document.getElementById('main').focus({preventScroll:true});
      }
    }
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)frame(start+duration);
    else scrolling=requestAnimationFrame(frame);
  }
  topButton.onclick=backToTop;
  for(const type of ['pointerdown','touchstart','wheel','keydown']){
    addEventListener(type,stopScroll,{capture:true,passive:true});
  }
  addEventListener('resize',syncTop);
  addEventListener('scroll',syncTop,{passive:true});
  if(window.ResizeObserver)new ResizeObserver(syncTop).observe(document.getElementById('content'));
  const idle=6000,afterChoice=3000,afterLeave=1200;
  let edgeArmed=true,swipeY=null,deadline=0;
  const open=()=>sidebar.classList.contains('revealed');
  // Main pages keep the header's space, even when it becomes a floating menu.
  // Don't move the tap target between contact and release as scroll settles.
  let held=null,tap=null;
  // Some mobile engines suppress click immediately after a swipe. Handle a
  // small, completed tap once, leaving scroll, cancellation and zoom native.
  handle.addEventListener('touchstart',e=>{
    tap=e.touches.length===1?e.touches[0]:null;
  },{passive:true});
  handle.addEventListener('touchmove',e=>{
    const t=e.touches[0];
    if(tap&&(e.touches.length!==1||Math.hypot(t.clientX-tap.clientX,t.clientY-tap.clientY)>12))tap=null;
  },{passive:true});
  handle.addEventListener('touchcancel',()=>{tap=null;});
  handle.addEventListener('touchend',e=>{
    const start=tap,t=e.changedTouches[0];
    tap=null;
    if(!start||e.touches.length||!e.cancelable||start.identifier!==t.identifier||
       Math.hypot(t.clientX-start.clientX,t.clientY-start.clientY)>12)return;
    e.preventDefault();
    handle.click();
  },{passive:false});
  handle.addEventListener('pointerdown',e=>{
    if(e.isPrimary&&e.pointerType!=='mouse')held=e.pointerId;
  });
  function releaseHandle(e){
    if(held!==e.pointerId)return;
    held=null;
    requestAnimationFrame(syncHandle);
  }
  for(const event of ['pointerup','pointercancel'])addEventListener(event,releaseHandle,true);
  function syncHandle(){
    if(!current||held!==null)return;
    const main=document.body.classList.contains('main-page');
    const y=Math.max(0,scrollY),height=sidebar.offsetHeight;
    const floating=!main||y>=height;
    handle.classList.toggle('floating',y>12);
    if(main)sidebar.style.setProperty('--fade',String(Math.min(1,y/Math.max(1,height))));
    if(document.body.classList.contains('inner-page')!==floating){
      handle.hidden=!floating;
      document.body.classList.toggle('inner-page',floating);
      sidebar.classList.remove('animated');
      closeMenu();
      edgeArmed=true;
    }
  }
  function expanded(on){
    handle.setAttribute('aria-expanded',String(on));
    handle.setAttribute('aria-label',on?tr('收起导航菜单','Close navigation'):tr('显示导航菜单','Show navigation'));
    handle.firstElementChild.textContent=on?'×':'☰';
  }
  function reset(control,previousY){
    held=null;stopScroll();deep=false;
    topButton.title=tr('回到顶部','Back to top');
    topButton.setAttribute('aria-label',topButton.title);
    const language=control==='language',main=!byId(page);
    const keep=language&&open();
    if(!keep){
      sidebar.classList.remove('animated');
      closeMenu();
    }
    document.body.classList.toggle('main-page',main);
    window.scrollTo(0,language?previousY:returning?current.y:page==='home'&&control!=='home'?homeY:0);
    syncHandle();
    if(keep&&!handle.hidden){
      expanded(true);delay(afterChoice);
    }else closeMenu();
    if(control&&root.dataset.keyboard){
      const next=language?document.getElementById('language'):handle.hidden?sidebar.querySelector('nav [data-page="'+control+'"]'):document.getElementById('main');
      next?.focus({preventScroll:true});
    }
  }
  function closeMenu(){
    clearTimeout(hideTimer);
    hovering=false;swipeY=null;
    sidebar.classList.remove('revealed');
    sidebar.inert=!handle.hidden;
    expanded(false);syncTop();
  }
  function delay(ms=idle){
    clearTimeout(hideTimer);
    if(!open())return;
    deadline=performance.now()+ms;
    hideTimer=setTimeout(()=>{
      if(hovering||root.dataset.keyboard&&(sidebar.contains(document.activeElement)||document.activeElement===handle))return;
      if(sidebar.matches(':active')||(CSS.supports('selector(:open)')&&sidebar.querySelector('select:open'))){delay(afterChoice);return;}
      closeMenu();
    },ms);
  }
  function reveal(edge=false){
    if(handle.hidden||!handle.getClientRects().length||active)return;
    sidebar.inert=false;
    sidebar.classList.add('animated');
    sidebar.classList.add('revealed');
    expanded(true);syncTop();delay(edge?afterLeave:idle);
  }
  addEventListener('pointermove',e=>{
    if(e.pointerType!=='mouse')return;
    if(root.dataset.touch)delete root.dataset.touch;
    if(e.clientY>8)edgeArmed=true;
    else if(edgeArmed&&!open())reveal(true);
    if(open())hovering=sidebar.contains(e.target)||handle.contains(e.target);
  },{passive:true});
  handle.onclick=()=>{
    if(open()){edgeArmed=false;closeMenu();return;}
    reveal();
    if(root.dataset.keyboard)sidebar.querySelector('button').focus({preventScroll:true});
  };
  for(const el of [sidebar,handle]){
    // WebKit may send a mouse entry when a panel slides under a stationary pointer.
    el.onpointerenter=e=>{if(e.pointerType==='mouse'&&!root.dataset.touch)hovering=true;};
    el.onpointerleave=e=>{
      if(e.pointerType!=='mouse'||sidebar.contains(e.relatedTarget)||handle.contains(e.relatedTarget))return;
      hovering=false;
      delay(Math.max(afterLeave,deadline-performance.now()));
    };
  }
  sidebar.onfocusin=()=>{if(root.dataset.keyboard&&!open())reveal();};
  sidebar.onfocusout=()=>{if(root.dataset.keyboard)delay(afterLeave);};
  sidebar.onchange=()=>delay(afterChoice);
  sidebar.addEventListener('touchstart',e=>{
    swipeY=e.touches.length===1?e.touches[0].clientY:null;
  },{passive:true});
  sidebar.addEventListener('touchmove',e=>{
    if(open()&&swipeY!==null&&e.touches.length===1&&swipeY-e.touches[0].clientY>24)closeMenu();
  },{passive:true});
  addEventListener('scroll',syncHandle,{passive:true});
  if(window.ResizeObserver)new ResizeObserver(syncHandle).observe(sidebar);
  else addEventListener('resize',syncHandle);
  addEventListener('wheel',e=>{if(open()&&e.deltaY&&!e.ctrlKey&&!e.target.closest('select'))closeMenu();},{passive:true});
  document.addEventListener('pointerdown',e=>{
    delete root.dataset.keyboard;
    if(e.pointerType==='touch'||e.pointerType==='pen'){
      root.dataset.touch='1';
      hovering=false;
    }
    else delete root.dataset.touch;
    if(!open())return;
    if(!sidebar.contains(e.target)&&!handle.contains(e.target))closeMenu();
    else delay(e.pointerType==='mouse'?afterLeave:idle);
  },true);
  document.addEventListener('keydown',e=>{
    delete root.dataset.touch;
    if(e.key==='Tab')root.dataset.keyboard='1';
    if(open()&&['PageDown','PageUp','Home','End','ArrowDown','ArrowUp'].includes(e.key)&&!sidebar.contains(e.target))closeMenu();
    if(e.key==='Escape'&&open()){
      closeMenu();handle.focus({preventScroll:true});
    }
  },true);
  document.addEventListener('click',e=>{
    const anchor=e.target.closest('.report-nav a,.skip');
    if(!anchor)return;
    const dest=document.getElementById(anchor.hash.slice(1));if(!dest)return;
    e.preventDefault();history.replaceState(current,'',anchor.hash);
    dest.scrollIntoView();if(anchor.classList.contains('skip'))dest.focus();
  });
  return {visit,round,go,reset};
})();
