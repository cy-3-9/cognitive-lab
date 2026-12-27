'use strict';
const Random=(()=>{
  let fallbackCounter=0;
  function hash(seed){
    let h=2166136261;
    for(const ch of String(seed)){h^=ch.codePointAt(0);h=Math.imul(h,16777619);}
    return h>>>0;
  }
  function next(holder){
    holder.rngState=(holder.rngState+0x6D2B79F5)>>>0;
    let t=holder.rngState;
    t=Math.imul(t^(t>>>15),t|1);
    t^=t+Math.imul(t^(t>>>7),t|61);
    return ((t^(t>>>14))>>>0)/4294967296;
  }
  const pick=(holder,items)=>items[Math.floor(next(holder)*items.length)];
  function shuffle(holder,items){
    const out=items.slice();
    for(let i=out.length-1;i>0;i--){const j=Math.floor(next(holder)*(i+1));[out[i],out[j]]=[out[j],out[i]];}
    return out;
  }
  function newSeed(){
    try{
      const values=new Uint32Array(4);globalThis.crypto.getRandomValues(values);
      return [...values].map(v=>v.toString(16).padStart(8,'0')).join('-');
    }catch{return [Date.now(),Math.random(),++fallbackCounter].join('-');}
  }
  return {create:seed=>({seed:String(seed),rngState:hash(seed)}),hash,next,pick,shuffle,newSeed};
})();
