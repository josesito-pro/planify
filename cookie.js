/* Planify · la sesión se guarda en una cookie de sesión, no en localStorage */
(function(){
  const ruta=location.pathname.replace(/[^/]*$/,''),base=';path='+ruta+';Secure;SameSite=Strict';
  const leer=n=>{const c=document.cookie.split('; ').find(x=>x.startsWith(n+'='));return c?c.slice(n.length+1):null};
  const borrar=k=>{for(let i=0;i<8;i++)document.cookie=k+'.'+i+'=;max-age=0'+base};
  const storage={
    getItem:k=>{let v='';for(let i=0;i<8;i++){const p=leer(k+'.'+i);if(p===null)break;v+=p}return v?decodeURIComponent(v):null},
    setItem:(k,v)=>{try{const o=JSON.parse(v);if(o&&o.user){delete o.user.identities;v=JSON.stringify(o)}}catch(e){}
      borrar(k);const s=encodeURIComponent(v);for(let i=0;i*3000<s.length;i++)document.cookie=k+'.'+i+'='+s.slice(i*3000,(i+1)*3000)+base},
    removeItem:borrar
  };
  try{Object.keys(localStorage).filter(k=>k.startsWith('sb-')).forEach(k=>localStorage.removeItem(k))}catch(e){}
  const lib=window.supabase;
  window.supabase={...lib,createClient:(u,k,o={})=>lib.createClient(u,k,{...o,auth:{...o.auth,storage}})};
})();
