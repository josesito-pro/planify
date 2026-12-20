/* Planify · etapa 3: prefectos. Cargar después de push.js */
S.pref=[];S.pg=[];S.ver=[];S.todos=[];S.hoyP=null;
const ENV={asistio:['ok','Asistió'],no_asistio:['bad','No asistió'],tarde:['warn','Llegó tarde']};
const yoP=()=>S.pref.find(p=>p.user_id===S.sess);
const cola=()=>{try{return JSON.parse(localStorage.getItem('planify.cola'))||[]}catch(e){return[]}};
const guardaCola=q=>{try{localStorage.setItem('planify.cola',JSON.stringify(q))}catch(e){}};
async function vaciar(){const q=cola();if(!q.length||!S.sess)return;const rest=[];
  for(const m of q){const r=await sb.rpc('marcar_clase',{p_hora:m.h,p_grupo:m.g,p_estado:m.e,p_cuando:m.t});if(r.error&&/fetch|network/i.test(r.error.message))rest.push(m)}
  guardaCola(rest);if(rest.length<q.length)await load()}
window.addEventListener('online',vaciar);setInterval(vaciar,30000);

const loadP=load;
load=async function(){
  if(!S.sess)return loadP();
  const [a,b,c,d]=await Promise.all([sb.from('prefectos').select('*'),sb.from('prefecto_grupos').select('*'),
    sb.from('verificaciones').select('*').eq('fecha',todayStr()),sb.from('teachers').select('id,nombre,rol,user_id')]);
  S.pref=a.data||[];S.pg=b.data||[];S.ver=c.data||[];S.todos=d.data||[];
  S.hoyP=yoP()?(await sb.rpc('prefecto_hoy')).data:null;
  await loadP();
  const ids=new Set(S.pref.map(p=>p.teacher_id));
  if(ids.size){S.teachers=S.teachers.filter(t=>!ids.has(t.id));S.users=S.teachers;render()}
};

const meP=vMe,schP=vSchool;
vMe=function(){
  if(!yoP())return meP();
  const h=S.hoyP,L=(h&&h.grupos)||[],pend=cola().length;
  const bt=(g,e)=>{const k=h.hora+'|'+g+'|'+e,c=ui.pc===k;return `<button class="btn small${c?' confirm':''}" data-act="pm" data-g="${esc(g)}" data-e="${e}">${c?'¿Seguro? Toca otra vez':ENV[e][1]}</button>`};
  return `<div class="hello"><h1>Buen día, ${esc(((U()||{}).name||'').split(' ')[0])}</h1><small>Tus grupos ahora${h&&h.hora!=null?' · '+TIMES[h.hora]:''}.</small></div>`+tarjetaPush()+
   `<div class="card" data-inline="1"><h3>Pasar lista</h3>${pend?`<div class="msg bad">${pend} marca(s) esperan señal para enviarse.</div>`:''}
   <div class="list">${L.map(x=>`<div class="li" style="flex-wrap:wrap"><div style="flex:1 1 220px"><b>${esc(x.grupo)}</b> · ${esc(x.materia||'Sin clase')}<br><small>${x.docente?esc(x.docente)+' · '+esc(x.ubic):'Sin docente asignado'}</small></div>
    ${x.marca?chip(...ENV[x.marca]):chip('info','Sin verificar')}
    ${x.materia&&!x.enviado?`<div class="row" style="width:100%">${['asistio','no_asistio','tarde'].map(e=>bt(x.grupo,e)).join('')}</div>`:''}</div>`).join('')||'<small>No tienes grupos ahora. Dirección debe repartirlos.</small>'}</div>
   <button class="btn primary" data-act="penv">Enviar mi registro del día</button><small>Después de enviarlo ya no se puede cambiar. Es un apoyo, no el registro oficial.</small></div>`+mfaCard();
};
vSchool=function(){
  let h=schP();
  const ps=S.pref,gs=S.groups,cargas=ps.map(p=>S.pg.filter(x=>x.prefecto_id===p.id).length),prom=cargas.length?cargas.reduce((a,b)=>a+b,0)/cargas.length:0;
  const mias=S.todos.filter(t=>t.rol!=='admin'&&!ps.some(p=>p.teacher_id===t.id));
  const hoy=S.ver.map(v=>{const a=S.asis.find(x=>x.hora===v.hora&&x.grupo===v.grupo),dif=a&&a.estado_docente&&a.estado_docente!==a.estado;
    return `<div class="li"><div><b>${esc(v.grupo)}</b> · ${TIMES[v.hora]}<br><small>Docente: ${esc(a&&a.estado_docente||'sin marca')}${dif?' · el prefecto corrigió':''}</small></div>${chip(...ENV[v.estado])}</div>`}).join('');
  const sin=S.asis.filter(a=>!S.ver.some(v=>v.hora===a.hora&&v.grupo===a.grupo)&&a.hora<=S.clock.p).length;
  return h+`<div class="card" data-inline="1"><h3>Prefectos</h3><small>Cada grupo lo revisa un solo prefecto, por zona. El servicio social vence en la fecha indicada.</small>
  <div class="list">${ps.map((p,i)=>`<div class="li" style="flex-wrap:wrap"><div style="flex:1 1 200px"><b>${esc(p.nombre)}</b><br><small>${cargas[i]} grupo(s)${p.servicio_hasta?' · hasta '+esc(p.servicio_hasta):''}</small>${cargas[i]>prom*1.5+1?' '+chip('warn','Muchos grupos'):''}</div>
   <input type="text" id="pz-${p.id}" value="${esc(p.zona||'')}" aria-label="Zona de ${esc(p.nombre)}" style="max-width:150px"><input type="date" id="ph-${p.id}" value="${esc(p.servicio_hasta||'')}" aria-label="Vence">
   <button class="btn small" data-act="pset" data-id="${p.teacher_id}">Guardar</button><button class="btn small ghost" data-act="pquit" data-id="${p.teacher_id}">Quitar</button></div>`).join('')||'<small>Aún no hay prefectos.</small>'}</div>
  <div class="field"><label for="pnew">Convertir una cuenta aprobada en prefecto</label><select id="pnew" class="f">${mias.map(t=>`<option value="${t.id}">${esc(t.nombre)}</option>`).join('')}</select></div>
  <button class="btn" data-act="padd">Hacer prefecto</button>
  <div class="list">${gs.map(g=>`<div class="li"><div><b>${esc(g)}</b><br><small>${esc(((S.pref.find(p=>p.id===(S.pg.find(x=>x.grupo===g)||{}).prefecto_id))||{}).nombre||'Sin prefecto')}</small></div><input type="text" id="gz-${esc(g)}" value="${esc(S.zonas&&S.zonas[g]||'')}" placeholder="Zona" style="max-width:130px" aria-label="Zona de ${esc(g)}"><button class="btn small" data-act="gzona" data-g="${esc(g)}">Zona</button></div>`).join('')}</div>
  <button class="btn primary" data-act="prep">Repartir grupos entre prefectos</button></div>
  <div class="card" data-inline="1"><h3>Verificación de prefectos hoy</h3><small>${sin} clase(s) sin verificar. Una clase sin verificar no cuenta como asistida.</small><div class="list">${hoy||'<small>Aún no hay marcas.</small>'}</div></div>`;
};
window.addEventListener('click',async ev=>{
  const b=ev.target.closest('[data-act^="p"],[data-act="gzona"]');if(!b)return;const a=b.dataset.act;
  if(!['pm','penv','pset','pquit','padd','gzona','prep'].includes(a))return;
  ev.stopPropagation();let r;const v=id=>(document.getElementById(id)||{}).value||'';
  try{
    if(a==='pm'){const k=S.hoyP.hora+'|'+b.dataset.g+'|'+b.dataset.e;if(ui.pc!==k){ui.pc=k;render();return}ui.pc=null;
      const m={h:S.hoyP.hora,g:b.dataset.g,e:b.dataset.e,t:new Date().toISOString()};
      r=await sb.rpc('marcar_clase',{p_hora:m.h,p_grupo:m.g,p_estado:m.e,p_cuando:m.t});
      if(r.error&&/fetch|network/i.test(r.error.message)){guardaCola([...cola(),m]);toast('Sin señal: se enviará solo cuando regrese.');render();return}}
    else if(a==='penv')r=await sb.rpc('enviar_registro');
    else if(a==='pset'){const id=b.dataset.id,p=S.pref.find(x=>x.teacher_id===id);r=await sb.rpc('set_prefecto',{p_teacher:id,p_on:true,p_zona:v('pz-'+p.id),p_hasta:v('ph-'+p.id)||null})}
    else if(a==='pquit')r=await sb.rpc('set_prefecto',{p_teacher:b.dataset.id,p_on:false});
    else if(a==='padd')r=await sb.rpc('set_prefecto',{p_teacher:v('pnew'),p_on:true});
    else if(a==='gzona'){r=await sb.rpc('set_zona_grupo',{p_grupo:b.dataset.g,p_zona:v('gz-'+b.dataset.g)});S.zonas=S.zonas||{};S.zonas[b.dataset.g]=v('gz-'+b.dataset.g)}
    else if(a==='prep')r=await sb.rpc('repartir_prefectos');
    toast(r.error?es(r.error.message):r.data==='ok'||typeof r.data==='number'?'Listo.':r.data);
  }catch(e){toast(es(e.message))}
  await load();
},true);
sb.channel('planify-ver').on('postgres_changes',{event:'*',schema:'public',table:'verificaciones'},()=>load()).subscribe();
