/* Planify · etapa 2: asistencia y cobertura calculadas en el servidor. Cargar después de app.js */
S.asis=[];S.cob=[];
const loadBase=load;
load=async function(){
  if(!S.sess)return;
  const [a,c]=await Promise.all([sb.from('asistencia').select('*').eq('fecha',todayStr()).order('hora'),sb.from('coberturas').select('*').eq('fecha',todayStr())]);
  S.asis=a.data||[];S.cob=c.data||[];
  await loadBase();
};
offers=()=>S.cob.filter(c=>c.estado==='pendiente'&&Date.parse(c.vence_en)>Date.now())
  .map(c=>({g:c.grupo,t:c.cand_id,key:c.id,e:{d:S.clock.d,p:c.de_hora,s:c.materia}}));

/* se escucha en window para atender antes que app.js */
window.addEventListener('click',async ev=>{
  const b=ev.target.closest('[data-act="acc"],[data-act="dec"],[data-act="tarde"]');if(!b)return;
  ev.stopPropagation();bump();b.disabled=true;
  const a=b.dataset.act;
  const r=a==='tarde'?await sb.rpc('llegue_tarde'):await sb.rpc('responder_cobertura',{p_id:b.dataset.key,p_acepta:a==='acc'});
  toast(r.error?es(r.error.message):r.data!=='ok'?r.data:a==='tarde'?'Llegada tarde registrada.':a==='acc'?'Listo: adelantas tu clase solo por hoy.':'Respuesta enviada.');
  await load();
},true);

const NOMBRE={sin_confirmar:['warn','Sin confirmar'],confirmado:['ok','Confirmado'],tarde:['warn','Llegó tarde'],falta:['bad','Falta'],avisado:['bad','Avisó que no entra']};
const fila=(a,quien)=>`<div class="li"><div><b>${esc(a.grupo)}</b> · ${esc(a.materia)}<br><small>${TIMES[a.hora]}${quien?' · '+esc(tname(a.teacher_id)):''}</small></div>${chip(...NOMBRE[a.estado])}</div>`;
function puedeTarde(a){const i=mmn(TIMES[a.hora]||'00:00'),m=nowLocal().m;return a.estado==='sin_confirmar'&&m>=i+5&&m<i+10}

const meBase=vMe;
vMe=function(){
  const id=meId(),{d,p}=S.clock;let h=meBase();
  h=h.replace(/Se avisó a \d+ maestro\(s\) en sala de maestros\./,'Planify pedirá la cobertura.');
  if(!S.status[d+'|'+p+'|'+id])h=h.replace('Confirmado. Se avisa a dirección que entras.','Sin confirmar. Toca "Voy a entrar".').replace('>Entras<','>Sin confirmar<');
  const mia=S.asis.find(a=>a.teacher_id===id&&a.hora===p&&!ui.off);
  const cambios=S.cob.filter(c=>c.cand_id===id&&c.estado==='aceptada');
  if(!mia&&!cambios.length)return h;
  return `<div class="card" data-inline="1"><h3>Hoy</h3><div class="list">${mia?fila(mia):''}${cambios.map(c=>`<div class="li"><div><b>${esc(c.grupo)}</b> · ${esc(c.materia)}<br><small>Adelantada de ${TIMES[c.de_hora]} a ${TIMES[c.hora]}</small></div>${chip('info','Solo hoy')}</div>`).join('')}</div>${mia&&puedeTarde(mia)?'<button class="btn primary big" data-act="tarde">Llegó tarde</button>':''}</div>`+h;
};
const schoolBase=vSchool;
vSchool=function(){
  const L=S.asis.filter(a=>a.estado!=='confirmado'),C=S.cob.filter(c=>c.estado==='aceptada');
  return schoolBase()+`<div class="card" data-inline="1"><h3>Asistencia de hoy</h3><div class="list">${L.map(a=>fila(a,true)).join('')||'<small>Sin incidencias.</small>'}${C.map(c=>`<div class="li"><div><b>${esc(c.grupo)}</b> · ${esc(c.materia)}<br><small>${esc(tname(c.cand_id))}: de ${TIMES[c.de_hora]} a ${TIMES[c.hora]}</small></div>${chip('info','Adelantada')}</div>`).join('')}</div></div>`;
};
setInterval(async()=>{if(S.sess&&!/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)){await load()}},30000);
sb.channel('planify-cob').on('postgres_changes',{event:'*',schema:'public',table:'coberturas'},()=>load()).subscribe();

/* En vivo refleja lo que pasa hoy (no cambia el horario semanal) */
const estadoBase=groupState;
groupState=function(g){
  const p=S.clock.p;
  if(!ui.off){
    const c=S.cob.find(x=>x.estado==='aceptada'&&x.grupo===g&&x.hora===p);
    if(c)return{k:'ok',e:{g,s:c.materia,t:c.cand_id}};
    if(S.cob.some(x=>x.estado==='aceptada'&&x.grupo===g&&x.de_hora===p))return{k:'off'};
    const a=S.asis.find(x=>x.grupo===g&&x.hora===p);
    if(a&&a.estado==='falta')return{k:'absent',e:{g,s:a.materia,t:a.teacher_id}};
  }
  return estadoBase(g);
};
const vivoBase=vSchool;
vSchool=function(){
  let h=vivoBase();
  if(ui.off)return h;
  const marca=(g,c)=>{h=h.replace(new RegExp('(<b>'+esc(g).replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'</b> · (?:(?!class="li")[\\s\\S])*?)<span class="chip ok">En clase</span>'),(m,x)=>x+c)};
  S.asis.filter(a=>a.hora===S.clock.p).forEach(a=>{if(a.estado==='sin_confirmar')marca(a.grupo,chip('warn','Sin confirmar'));else if(a.estado==='tarde')marca(a.grupo,chip('warn','Llegó tarde'))});
  S.cob.filter(c=>c.estado==='aceptada'&&c.hora===S.clock.p).forEach(c=>marca(c.grupo,chip('info','Adelantada')));
  return h;
};
sb.channel('planify-asis').on('postgres_changes',{event:'*',schema:'public',table:'asistencia'},()=>load()).subscribe();
