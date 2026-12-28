'use strict';
// Apply the saved palette before painting the first frame.
const Theme=(()=>{
  const key='lab-theme-v1',system=window.matchMedia('(prefers-color-scheme: light)');
  let mode='dark';
  try{const stored=localStorage.getItem(key);if(['dark','light','system'].includes(stored))mode=stored;}catch{}
  function apply(){
    const light=mode==='light'||mode==='system'&&system.matches;
    document.documentElement.dataset.theme=light?'light':'dark';
    document.querySelector('meta[name="theme-color"]').content=light?'#f2f6f7':'#101416';
  }
  apply();system.addEventListener('change',apply);
  return {mount(){
    const picker=document.getElementById('theme');
    picker.value=mode;
    picker.onchange=()=>{
      mode=picker.value;apply();
      if(!document.documentElement.dataset.keyboard)picker.blur();
      try{localStorage.setItem(key,mode);}catch{}
    };
  }};
})();
