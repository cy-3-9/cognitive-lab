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
    closeMenu();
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
    return document.querySelector('[data-do="lesson-back"],#main:has(#card-level)>.back');
  }
  window.addEventListener('popstate',e=>{
    const target=e.state;
    if(!target?.lab||!current)return;
    const back=target.index<current.index;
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
    current=target;
    if(target.filter)filter=target.filter;
    returning=true;
    try{navigate(target.page,true);}finally{returning=false;}
  });
  function go(to,fromMenu=false){
    if(to==='home'&&page!=='home'&&current.index>0){
      if(active&&!exitOK())return;
      // Explicit home skips any intervening result or settings screens.
      if(active){navigate(to,true);return;}
      goingHome=true;history.go(-current.index);
    }else navigate(to,false,null,fromMenu?to:null);
  }
  function reset(control){
    clearTimeout(hideTimer);
    const inner=page!=='home';
    document.body.classList.toggle('inner-page',inner);
    handle.setAttribute('aria-label',tr('显示导航菜单','Show navigation'));
    handle.hidden=!inner;
    // Keep the menu open across its own actions. Entering a lab still starts collapsed.
    if(inner&&control)reveal();
    else closeMenu();
    window.scrollTo(0,returning?current.y:page==='home'?homeY:0);
    if(control&&root.dataset.keyboard){
      const next=control==='language'?document.getElementById('language'):sidebar.querySelector('nav [data-page="'+control+'"]');
      next?.focus({preventScroll:true});
    }
  }
  function closeMenu(){
    hovering=false;
    sidebar.classList.remove('revealed');
    handle.setAttribute('aria-expanded','false');
  }
  function delay(){
    clearTimeout(hideTimer);
    hideTimer=setTimeout(()=>{
      if(hovering||sidebar.contains(document.activeElement)&&root.dataset.keyboard)return;
      if(sidebar.matches(':active')){delay();return;}
      closeMenu();
    },1800);
  }
  function reveal(){
    if(handle.hidden||!handle.getClientRects().length)return;
    sidebar.classList.add('revealed');
    handle.setAttribute('aria-expanded','true');
    delay();
  }
  addEventListener('pointermove',e=>{
    if(e.pointerType==='mouse'&&e.clientY<=8)reveal();
  },{passive:true});
  handle.onclick=()=>{reveal();if(root.dataset.keyboard)sidebar.querySelector('button').focus({preventScroll:true});};
  sidebar.onpointerenter=e=>{hovering=e.pointerType==='mouse';};
  sidebar.onpointerleave=()=>{hovering=false;delay();};
  sidebar.onpointerup=delay;
  sidebar.onfocusin=reveal;sidebar.onfocusout=delay;
  sidebar.onchange=delay;
  document.addEventListener('pointerdown',e=>{
    delete root.dataset.keyboard;
    if(e.pointerType==='touch'||e.pointerType==='pen')root.dataset.touch='1';
    else delete root.dataset.touch;
    if(!sidebar.contains(e.target)&&!handle.contains(e.target))closeMenu();
    else if(sidebar.contains(e.target))delay();
  },true);
  document.addEventListener('keydown',e=>{
    delete root.dataset.touch;
    if(e.key==='Tab')root.dataset.keyboard='1';
    if(e.key==='Escape'&&sidebar.classList.contains('revealed')){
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
