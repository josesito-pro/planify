/* ============================================================================
   PLANIFY · app.js
   Todo el código está ordenado por secciones. Para buscar algo, busca el número
   de la sección (por ejemplo "7." para inicio de sesión).

  1. CONFIGURACIÓN Y HORAS DE CLASE
  2. GENERADOR DE HORARIOS
  3. ESTADO DE LA APLICACIÓN Y UTILIDADES
  4. RELOJ Y HORA DE LA CIUDAD DE MÉXICO
  5. COBERTURA EN VIVO
  6. CONEXIÓN CON SUPABASE Y CARGA DE DATOS
  7. INICIO DE SESIÓN, REGISTRO Y SEGURIDAD
  8. PANTALLA DEL MAESTRO: MI DÍA
  9. PANTALLA: EN VIVO
 10. PANTALLA: HORARIOS
 11. PANTALLA: CONFIGURAR (PASOS 1 A 6)
 12. ASIGNACIÓN DE MAESTROS
 13. PANTALLA GENERAL, TARJETAS Y NAVEGACIÓN
 14. BUSCADOR
 15. ACCIONES: BOTONES Y CAMPOS
 16. ARRANQUE
   ============================================================================ */

/* ============================================================================
   1. CONFIGURACIÓN Y HORAS DE CLASE
   Días, zona horaria, jornada (matutino/vespertino), receso y cálculo de la hora de cada clase.
   ============================================================================ */
const DAYS=['Lun','Mar','Mié','Jue','Vie'],DAYS_FULL=['Lunes','Martes','Miércoles','Jueves','Viernes'];
let TZ='America/Mexico_City';
function todayStr(){return new Intl.DateTimeFormat('en-CA',{timeZone:TZ,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())}
const PER=10,TIMES=new Array(20).fill(''),ENDS=new Array(20).fill(''),REC={M:'',V:''},P=20;
let CFG={M:{ini:'07:00',dur:50,n:8,rec:3,recDur:30},V:{ini:'14:10',dur:50,n:0,rec:3,recDur:30},periodo:'',perI:'',perP:''};
const hm=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0'),mmn=t=>{const [h,m]=t.split(':').map(Number);return h*60+m};
function buildTimes(){for(const sh of ['M','V']){const c=CFG[sh];let t=mmn(c.ini);REC[sh]='';
  for(let k=0;k<PER;k++){const p=(sh==='V'?PER:0)+k;if(k>=c.n){TIMES[p]='';ENDS[p]='';continue}
    if(c.rec>0&&c.recDur>0&&k===c.rec){REC[sh]=hm(t)+'–'+hm(t+c.recDur);t+=c.recDur}
    TIMES[p]=hm(t);t+=c.dur;ENDS[p]=hm(t)}}}
const shiftOf=p=>p<PER?'M':'V',valid=p=>p%PER<CFG[shiftOf(p)].n;
buildTimes();
const RC=p=>REC[shiftOf(p)],isRecAfter=p=>{const c=CFG[shiftOf(p)];return c.rec>0&&c.recDur>0&&c.rec<c.n&&p%PER===c.rec-1},turnoP=p=>p<PER?'Matutino':'Vespertino',covers=(t,p)=>!t.turno||t.turno==='Ambos'||t.turno===turnoP(p);

/* ============================================================================
   2. GENERADOR DE HORARIOS
   Reparte materias entre maestros (equitativo, sin choques, respetando el tope de horas) y las coloca en el calendario.
   ============================================================================ */
function seeded(s){return()=>(s=(s*1664525+1013904223)%4294967296)/4294967296}
function generate(st){st._err='';st._am=null;if(st.assign){st._am={};st.assign.forEach(a=>{st._am[a.g+'|'+a.s]=a})}for(let s=1;s<500;s++){const r=gen1(st,s);if(r)return r}return null}
const capOf=t=>{const b=t.maxf||t.base;return b?b+(t.exa||0):null};
const nombLabel=t=>({medio:'Medio tiempo · 20 h',tres:'Tres cuartos de tiempo · 30 h',tc:'Tiempo completo · 40 h',asig:'Por horas de asignatura'})[t.nomb]||'Nombramiento sin definir';
const baseFor=(st,g)=>{const cat=(st.catalog||[]).filter(x=>x.sem===(st.gsem||{})[g]&&(!x.sp||x.sp===(st.gspec||{})[g]));return [...(cat.length?cat.map(x=>({n:x.n,h:x.h})):st.subjects),...(st.sm||[]).filter(x=>x.spec&&x.spec===(st.gspec||{})[g]&&x.sem===(st.gsem||{})[g]).map(x=>({n:x.n,h:x.h}))]};
const rankSubs=(st,g,L)=>{const r=x=>x.n==='Tutoría'?1:((st.sm||[]).some(m=>m.n===x.n&&m.spec&&m.spec===(st.gspec||{})[g])?2:0);return L.map((x,i)=>[x,i]).sort((a,b)=>r(a[0])-r(b[0])||a[1]-b[1]).map(x=>x[0])};
const subsFor=(st,g)=>{const own=(st.gsub||{})[g],L=own&&own.length?own.map(x=>({n:x.n,h:x.h})):baseFor(st,g);if((st.gtutor||{})[g]&&!L.some(x=>x.n==='Tutoría'))L.push({n:'Tutoría',h:1});return rankSubs(st,g,L)};
function gen1(st,seed){const GT=st.gt||{};st._w=[];
  const rnd=seeded(seed*7919),load={};st.teachers.forEach(t=>load[t.id]=0);const jobs=[];
  const auto=[];st._miss={};const admG={},admOk=(t,g)=>(!t.adm||!admG[t.id]||admG[t.id]===g),admSet=(id,g)=>{const t=st.teachers.find(x=>x.id===id);if(t&&t.adm&&!admG[id])admG[id]=g};
  for(const g of st.groups)for(const s of subsFor(st,g)){
    if(!(s.h>0))continue;
    if(s.n==='Tutoría'){const tt=(st.gtutor||{})[g];if(!tt||!(tt in load))continue;admSet(tt,g);load[tt]+=s.h;jobs.push({g,s:s.n,t:tt,h:s.h});continue}
    const a=st._am&&st._am[g+'|'+s.n];
    if(a&&a.t in load){admSet(a.t,g);load[a.t]+=s.h;jobs.push({g,s:s.n,t:a.t,h:s.h});continue}
    auto.push({g,n:s.n,h:s.h});
  }
  auto.sort((a,b)=>((st._esp&&st._esp(b.g,b.n))?1:0)-((st._esp&&st._esp(a.g,a.n))?1:0)||b.h-a.h||rnd()-.5);
  const need={};for(const x of auto){const e0=st._elig?st._elig(x.g,x.n):null;if(e0&&e0.length&&!e0.some(t=>!t.adm))need[x.g]=e0.filter(t=>t.adm)}
  for(const g of Object.keys(need)){const c=need[g].filter(t=>!admG[t.id]||admG[t.id]===g).sort((a,b)=>load[a.id]-load[b.id])[0];if(c)admSet(c.id,g)}
  for(const x of auto){
    const g=x.g,sn=x.n,h=x.h;
    let el=st._elig?st._elig(g,sn):null;
    if(el)el=el.filter(t=>admOk(t,g));
    if(!el||!el.length)el=st.teachers.filter(t=>(t.subjects||[]).includes(sn)&&(!GT[g]||!t.turno||t.turno==='Ambos'||t.turno===GT[g])&&admOk(t,g));
    if(!el.length){(st._miss[sn]=st._miss[sn]||[]).push(g);jobs.push({g,s:sn,t:null,h});continue}
    const cp=t=>capOf(t)||40,ok=el.filter(t=>!capOf(t)||load[t.id]+h<=capOf(t));
    if(!ok.length)st._w.push(g+' · '+sn);
    let pool=ok.length?ok:el;const so=pool.filter(t=>st._solo?st._solo(t,g,sn):true);if(so.length)pool=so;
    pool.sort((a,b)=>load[a.id]/cp(a)-load[b.id]/cp(b)||rnd()-.5);
    const mn=load[pool[0].id]/cp(pool[0]),pf=pool.find(t=>(t.prefs||[]).includes(g)&&load[t.id]/cp(t)<=mn+.12),ch=pf||pool[0];
    admSet(ch.id,g);load[ch.id]+=h;jobs.push({g,s:sn,t:ch.id,h});
  }
  st.teachers.forEach(t=>{if(capOf(t)&&load[t.id]>capOf(t))st._w.push(t.name+' rebasa su tope')});
  jobs.sort((a,b)=>(load[b.t]||0)-(load[a.t]||0)||rnd()-.5);
  /* Colocar: cada grupo entra a la PRIMERA hora de su turno todos los días y sus clases van
     SEGUIDAS, sin horas libres en medio. Primero se decide cuántas horas tiene el grupo cada
     día (parejo) y luego se llena hora por hora: primero la 1ª hora de todos los grupos, luego
     la 2ª, etc. En cada hora se atiende primero al grupo con menos opciones. */
  const tb=new Set,sd={},td={},out=[],byG={},cells=[];
  for(const j of jobs)(byG[j.g]=byG[j.g]||[]).push({s:j.s,t:j.t,left:j.h});
  for(const g of st.groups){
    const U=byG[g]||[],H=U.reduce((n,u)=>n+u.left,0);if(!H)continue;
    const sh=GT[g]==='Vespertino'?'V':'M',n=CFG[sh].n,base=sh==='V'?PER:0;
    if(H>5*n){st._err='El grupo '+g+' tiene '+H+' horas por semana, pero su turno solo tiene '+(5*n)+' horas disponibles. Quita horas a sus asignaturas o agrega horas en Jornada y receso.';return null}
    const days=[0,1,2,3,4].sort(()=>rnd()-.5),cnt=[0,0,0,0,0],b=Math.floor(H/5),r=H%5;
    days.forEach((d,i)=>{cnt[d]=b+(i<r?1:0)});
    for(let d=0;d<5;d++)for(let k=0;k<cnt[d];k++)cells.push({g,d,k,p:base+k});
  }
  const order=[...new Set(cells.map(c=>c.k+'|'+c.d))].sort((a,b)=>{const [ka,da]=a.split('|').map(Number),[kb,db]=b.split('|').map(Number);return ka-kb||da-db});
  const rem={};for(const g in byG)for(const u of byG[g])if(u.t)rem[u.t]=(rem[u.t]||0)+u.left;
  for(let oi=0;oi<order.length;oi++){
    const key=order[oi],horasQueQuedan=order.length-oi,[k,d]=key.split('|').map(Number);let todo=cells.filter(c=>c.k===k&&c.d===d);
    while(todo.length){
      const opts=c=>(byG[c.g]||[]).filter(u=>u.left>0&&(!u.t||!tb.has(u.t+'|'+d+'|'+c.p)));
      todo.sort((a,b)=>opts(a).length-opts(b).length||rnd()-.5);
      const c=todo.shift(),cand=opts(c);
      if(!cand.length){st._err='No se pudieron acomodar todas las clases seguidas sin que un maestro quede en dos salones a la vez. Casi siempre significa que un maestro tiene demasiadas horas en el mismo turno: reparte sus materias entre más maestros o reduce horas.';return null}
      let best=null,bs=1e9;
      for(const u of cand){const sc=(sd[c.g+'|'+u.s+'|'+d]||0)*100+(u.t?(td[u.t+'|'+d]||0):0)*3-u.left*2-(u.t?rem[u.t]/horasQueQuedan*60:0)+rnd()*6;if(sc<bs){bs=sc;best=u}}
      best.left--;if(best.t){rem[best.t]--;tb.add(best.t+'|'+d+'|'+c.p);td[best.t+'|'+d]=(td[best.t+'|'+d]||0)+1}
      sd[c.g+'|'+best.s+'|'+d]=(sd[c.g+'|'+best.s+'|'+d]||0)+1;
      out.push({g:c.g,s:best.s,t:best.t,d,p:c.p});
    }
  }
  return out;
}
function regen(){
  const dm={};demandsFor().forEach(d=>{dm[d.g+'|'+d.s]=d});
  S._elig=(g,n)=>{const d=dm[g+'|'+n];return d?S.teachers.filter(t=>eligibleTurno(t,g)&&givesKind(t,d)):null};
  S._solo=(t,g,n)=>{const d=dm[g+'|'+n];return d?(d.kind==='esp'?!tKind(t,false).length:!tKind(t,true).length):true};
  S._esp=(g,n)=>{const d=dm[g+'|'+n];return !!d&&d.kind==='esp'};
  const r=generate(S);
  if(r){S.schedule=r;S.makeup=[];S.status={};S.declined={};const h=S.teachers.map(t=>hoursOf(t.id));
    ui.msg={ok:1,t:'Horario generado sin choques. Carga por maestro: de '+Math.min(...h)+' a '+Math.max(...h)+' horas a la semana.'+(S._w&&S._w.length?' Ojo: '+S._w.length+' asignación(es) superan el límite de horas de algún maestro; revisa Maestros › Horas.':'')};
    const ms=Object.entries(S._miss||{});if(ms.length)ui.msg={ok:0,t:'Horario generado, pero sin maestro disponible para: '+ms.map(([n,gs])=>n+' ('+gs.join(', ')+')').join('; ')+'. Esas materias aparecen en el horario con el nombre del maestro en blanco. Agrega o aprueba maestros con esa disciplina y turno, o fija uno en Configurar › 5 · Asignar.'}}
  else ui.msg={ok:0,t:(S._err||'No se pudo repartir sin choques.')+' Además revisa que las horas no pasen de '+(DAYS.length*CFG.M.n)+' por grupo y que cada turno tenga horas en Jornada y receso.'};
  save();return !!r;
}

/* ============================================================================
   3. ESTADO DE LA APLICACIÓN Y UTILIDADES
   Datos en memoria (S), estado de pantalla (ui) y funciones pequeñas que usa todo el código.
   ============================================================================ */
function save(){try{localStorage.setItem('planify.v1',JSON.stringify({school:S.school,logo:S.logo,subjects:S.subjects}))}catch(e){}}
let S=(function(){let l={};try{l=JSON.parse(localStorage.getItem('planify.v1'))||{}}catch(e){}const wd=new Date().getDay();return{school:l.school||'',logo:l.logo||'',real:true,subjects:[],teachers:[],groups:[],schedule:[],status:{},declined:{},makeup:[],users:[],sess:null,prof:null,clock:{d:Math.min(Math.max(wd-1,0),4),p:2},me:''}})();
let ui={tab:'me',kind:'g',sel:'',msg:null,confirm:null,off:false,reg:false};
S.gt={};
S.gsem={};
S.gspec={};
S.gtutor={};
S.catalog=[];
S.gsub={};
S.admins=[];
S.specs=[];
S.sm=[];
S.ciclo='impar';
S.allowed=[];
S.requests=[];
S.mfa=[];
ui.form={};
S.elec={ini:0,fin:0,gen:0};
let seen=new Set(),toastTimer;
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const tname=id=>id?(S.teachers.find(t=>t.id===id)||{name:''}).name:'';
const at=(g,d,p)=>S.schedule.find(e=>e.g===g&&e.d===d&&e.p===p);
const tat=(t,d,p)=>t?S.schedule.find(e=>e.t===t&&e.d===d&&e.p===p):undefined;
const stat=t=>S.status[S.clock.d+'|'+S.clock.p+'|'+t]||'ok';
const hoursOf=t=>S.schedule.filter(e=>e.t===t).length;
const U=()=>S.sess&&S.prof?{name:S.prof.name,role:S.prof.rol,tid:S.prof.rol==='admin'?null:S.prof.id}:null;
const isAdmin=()=>{const u=U();return !!u&&u.role==='admin'};
const meId=()=>{const u=U();return u&&u.tid?u.tid:(u&&u.role==='admin'?'':S.me)};
const chip=(k,t)=>`<span class="chip ${k}">${esc(t)}</span>`;
const hourLabel=p=>`${p%PER+1}ª hora · ${TIMES[p]}`;
const logoImg=()=>S.logo?`<img src="${S.logo}" alt="Logo de ${esc(S.school)}">`:'';
function toast(t){const el=$('#toast');el.textContent=t;el.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.hidden=true,4500)}
function fieldErrors(list){
  document.querySelectorAll('.ferr').forEach(e=>e.remove());
  document.querySelectorAll('[aria-invalid]').forEach(e=>{e.removeAttribute('aria-invalid');e.classList.remove('bad')});
  (list||[]).forEach(([id,msg],i)=>{const el=document.getElementById(id);if(!el)return;el.setAttribute('aria-invalid','true');el.classList.add('bad');el.insertAdjacentHTML('afterend',`<small class="ferr" role="alert">${esc(msg)}</small>`);if(i===0)el.focus()});
}

/* ============================================================================
   4. RELOJ Y HORA DE LA CIUDAD DE MÉXICO
   Día y hora reales, y en qué hora de clase estamos.
   ============================================================================ */
function nowParts(){
  const f=new Intl.DateTimeFormat('es-MX',{timeZone:TZ,weekday:'long',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date()),g=k=>(f.find(x=>x.type===k)||{}).value||'';
  const w=g('weekday'),hh=+g('hour')%24;return{day:w.charAt(0).toUpperCase()+w.slice(1),hm:((hh%12)||12)+':'+g('minute')+' '+(hh<12?'AM':'PM')};
}
function vClock(){
  const {p}=S.clock,n=nowParts();
  return `<div class="clock"><div class="clock-main">
    <div class="clock-now"><span class="mono" id="clk">${n.day} ${n.hm}</span><small>${ui.off?'Fuera de horario de clases':(p%PER+1)+'ª hora · '+turnoP(p)} · hora de la Ciudad de México</small></div></div>
    ${ui.off?'<div class="off">Fuera de horario de clases. Se muestra la última hora de clase.</div>':''}</div>`;
}
setInterval(()=>{const el=document.getElementById('clk');if(el){const n=nowParts();el.textContent=n.day+' '+n.hm}},5000);
function nowLocal(){
  const f=new Intl.DateTimeFormat('en-US',{timeZone:TZ,weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date()),g=k=>(f.find(x=>x.type===k)||{}).value;
  return{wd:['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].indexOf(g('weekday'))-1,m:(+g('hour')%24)*60+(+g('minute'))};
}
function realSlot(){
  const {wd,m}=nowLocal();if(wd<0||wd>4)return null;
  for(let p=0;p<P;p++){if(!valid(p)||!TIMES[p])continue;const st=mmn(TIMES[p]);if(m>=st&&m<st+CFG[shiftOf(p)].dur)return{d:wd,p}}return null;
}
function tick(force){if(S.sess&&S.today&&S.today!==todayStr()){S.today=todayStr();load()}
  const r=realSlot(),was=ui.off;ui.off=!r;const changed=r&&(r.d!==S.clock.d||r.p!==S.clock.p);if(changed)S.clock=r;
  const ph=elecPhase(),phc=ph!==ui.phase;ui.phase=ph;
  if(changed||was!==ui.off||force||phc){save();render()}
}
function step(dir){let {d,p}=S.clock;for(let i=0;i<P*2;i++){p+=dir;if(p>=P){p=0;d=(d+1)%5}if(p<0){p=P-1;d=(d+4)%5}if(valid(p))break}S.clock={d,p}};

/* ============================================================================
   5. COBERTURA EN VIVO
   Grupos sin maestro, avisos a maestros libres y alerta de "Adelantar clase".
   ============================================================================ */
function groupState(g){const {d,p}=S.clock,e=at(g,d,p);if(S.gt[g]&&S.gt[g]!==turnoP(p))return{k:'off'};if(!e)return{k:'free'};if(!e.t)return{k:'nt',e};const s=stat(e.t);return{k:s==='ok'?'ok':s,e}}
function offers(){
  const {d,p}=S.clock,out=[];
  for(const g of S.groups){
    if(['ok','off'].includes(groupState(g).k))continue;
    for(const t of S.teachers){
      if(tat(t.id,d,p)||stat(t.id)!=='ok'||!covers(t,p))continue;
      const fut=S.schedule.filter(e=>e.t===t.id&&e.g===g&&(e.d>d||(e.d===d&&e.p>p))).sort((a,b)=>a.d-b.d||a.p-b.p)[0];
      const key=d+'|'+p+'|'+g+'|'+t.id;
      if(fut&&!S.declined[key])out.push({g,t:t.id,e:fut,key});
    }
  }
  return out;
}
function notifyNew(){
  const mine=offers().filter(o=>o.t===meId()),fresh=mine.filter(o=>!seen.has(o.key));seen=new Set(mine.map(o=>o.key));
  if(fresh.length){toast(fresh[0].g+' no tiene maestro. ¿Adelantar tu clase de '+fresh[0].e.s+'?');try{navigator.vibrate&&navigator.vibrate([150,80,150])}catch(e){}}
}
function vAlert(){return plazoAlert()+vAlertCover()}
function vAlertCover(){
  const t=meId(),mine=offers().filter(o=>o.t===t);if(!mine.length)return '';
  const o=mine[0];
  return `<div class="card alert" role="alert"><div class="row"><h3>Alerta de cobertura${mine.length>1?' ('+mine.length+')':''}</h3>${chip('bad','Urgente')}</div>
    <div><b>${esc(o.g)} se quedó sin maestro ahora</b><br><small>¿Adelantar tu clase de ${esc(o.e.s)} (${DAYS[o.e.d]} ${TIMES[o.e.p]}) a esta hora? Tu hora original quedará libre.</small></div>
    <div class="row"><button class="btn primary" data-act="acc" data-key="${esc(o.key)}">Adelantar clase</button><button class="btn" data-act="dec" data-key="${esc(o.key)}">No puedo</button></div></div>`;
}

/* ============================================================================
   6. CONEXIÓN CON SUPABASE Y CARGA DE DATOS
   Cliente de Supabase, descarga de todas las tablas y avisos en tiempo real.
   ============================================================================ */
const SB_URL='https://rscorenutlyzflzgsbhm.supabase.co',SB_KEY='sb_publishable_7Og4mvxWwdrNz3KujOa9cQ__Ws5gK9p';
const sb=supabase.createClient(SB_URL,SB_KEY);
async function load(){
  const adm=S.prof&&S.prof.rol==='admin';
  const [t,g,s,st,al,sp,sm,cat,gs,dis,asg,mk,sch]=await Promise.all([sb.from('teachers').select('*'),sb.from('groups').select('*'),sb.from('schedule').select('*'),sb.from('status').select('*').eq('fecha',todayStr()),adm?sb.from('access_requests').select('*').order('created_at'):null,sb.from('specialties').select('*'),sb.from('submodules').select('*'),sb.from('semester_subjects').select('*'),sb.from('group_subjects').select('*'),sb.from('disciplines').select('*').order('nombre'),sb.from('assignments').select('*'),sb.from('makeups').select('*').order('created_at'),sb.from('schools').select('id,eleccion_inicio,eleccion_fin,horario_generado_en').maybeSingle()]);
  S.teachers=(t.data||[]).filter(x=>x.rol!=='admin').map(x=>({id:x.id,name:x.nombre,subjects:x.materias||[],turno:x.turno,prefs:x.prefs||[],nomb:x.nombramiento,base:x.horas_base,maxf:x.max_frente,exs:x.extra_solicitadas||0,exa:x.extra_autorizadas||0,disc:x.discipline_id,esp:x.esp_discipline_id,extra:x.disciplinas_extra||[],adm:x.tipo==='administrativo'}));
  S.teachers.forEach(t=>{if(t.adm)t.turno='Ambos'});
  S.users=S.teachers;S.admins=(t.data||[]).filter(x=>x.rol==='admin').map(x=>({id:x.id,name:x.nombre,uid:x.user_id}));S.gt={};S.gsem={};S.gspec={};S.gtutor={};(g.data||[]).forEach(x=>{S.gt[x.nombre]=x.turno;S.gsem[x.nombre]=x.semestre;S.gspec[x.nombre]=x.specialty_id;S.gtutor[x.nombre]=x.tutor_id});S.specs=(sp&&sp.data||[]).map(x=>({id:x.id,n:x.nombre}));S.sm=(sm&&sm.data||[]).map(x=>({id:x.id,spec:x.specialty_id,sem:x.semestre,n:x.nombre,h:x.horas,disc:x.discipline_id}));S.catalog=(cat&&cat.data||[]).map(x=>({id:x.id,sem:x.semestre,n:x.nombre,h:x.horas,disc:x.discipline_id,sp:x.specialty_id}));S.disc=(dis&&dis.data||[]).map(x=>({id:x.id,n:x.nombre,esp:!!x.usa_especialidad}));S.gsub={};(gs&&gs.data||[]).forEach(x=>(S.gsub[x.grupo]=S.gsub[x.grupo]||[]).push({id:x.id,n:x.nombre,h:x.horas}));S.groups=Object.keys(S.gt).sort();S.requests=al&&al.data||[];S.allowed=[];
  {const r=sch&&sch.data,ms=v=>v?+new Date(v):0;S.elec={ini:r?ms(r.eleccion_inicio):0,fin:r?ms(r.eleccion_fin):0,gen:r?ms(r.horario_generado_en):0}}
  S.makeup=(mk&&mk.data||[]).map(x=>({id:x.id,g:x.grupo,s:x.materia,t:x.teacher_id}));
  S.assign=(asg&&asg.data||[]).map(x=>({id:x.id,g:x.grupo,s:x.materia,t:x.teacher_id,h:x.horas,by:!!x.by_teacher}));
  S.schedule=(s.data||[]).map(x=>({id:x.id,g:x.grupo,s:x.materia,t:x.teacher_id,d:x.dia,p:x.hora}));
  S.status={};(st.data||[]).forEach(x=>S.status[x.dia+'|'+x.hora+'|'+x.teacher_id]=x.estado);
  if(!S.teachers.some(x=>x.id===S.me))S.me=S.teachers[0]?S.teachers[0].id:'';
  render();
}
let ch;
function subscribe(){
  if(ch)return;let tm;const f=()=>{clearTimeout(tm);tm=setTimeout(load,300)};
  ch=sb.channel('planify').on('postgres_changes',{event:'*',schema:'public',table:'status'},f).on('postgres_changes',{event:'*',schema:'public',table:'schedule'},f).on('postgres_changes',{event:'*',schema:'public',table:'assignments'},f).subscribe();
}
const getP=async uid=>await sb.from('teachers').select('*').eq('user_id',uid).maybeSingle();

/* ============================================================================
   7. INICIO DE SESIÓN, REGISTRO Y SEGURIDAD
   Pantalla de acceso, crear cuenta, contraseña, verificación en dos pasos, bloqueo, inactividad y mensajes de error en español.
   ============================================================================ */
const LOCK={n:0,u:0};
try{if(window.top!==window.self)window.top.location=window.self.location}catch(e){document.documentElement.innerHTML=''}
let regDisc=[];
const PWRULES=[['8 o más caracteres',p=>p.length>=8],['una letra mayúscula (A-Z)',p=>/[A-Z]/.test(p)],['una letra minúscula (a-z)',p=>/[a-z]/.test(p)],['un número (0-9)',p=>/[0-9]/.test(p)],['un carácter especial (! @ # $ % & * ?)',p=>/[!@#$%^&*()_+\-=\[\]{};':"\\|<>?,.\/`~]/.test(p)]];
const pwMissing=p=>PWRULES.filter(r=>!r[1](p||'')).map(r=>r[0]);
const pwList=(id,p)=>`<ul class="pwl" id="${id}" aria-live="polite">${PWRULES.map(r=>{const ok=r[1](p||'');return `<li class="${ok?'okk':''}"><span class="pk" aria-hidden="true"></span><span>${r[0]}</span><span class="sr">${ok?' (cumplido)':' (falta)'}</span></li>`}).join('')}</ul>`;
async function fetchDisc(cct){const c=String(cct||'').trim().toUpperCase();if(c.length<4)return [];try{const r=await sb.rpc('school_disciplines',{p_cct:c});return r.data||[]}catch(e){return []}}
const AUTHF=['lc','lu','lp','rc','rn','rt','ru','rp','rtipo','np','ec','ee','ez','ea','eu','ep'];
function es(m){m=String(m==null?'':m);
  const R=[[/Invalid login credentials/i,'El correo o la contraseña no coinciden.'],
  [/Email not confirmed/i,'Aún no confirmas tu correo. Revisa tu bandeja de entrada y la carpeta de Spam.'],
  [/User already registered|already been registered/i,'Ese correo ya tiene una cuenta. Inicia sesión o usa "Olvidé mi contraseña".'],
  [/different from the old/i,'La contraseña nueva debe ser distinta a la anterior.'],
  [/Password should contain|weak_password|known to be weak|weak password/i,'La contraseña no cumple los requisitos: 8 o más caracteres, mayúscula, minúscula, número y un carácter especial.'],
  [/Password should be at least|at least \d+ characters/i,'La contraseña es muy corta. Usa 8 o más caracteres.'],
  [/rate limit|too many requests|For security purposes/i,'Se hicieron demasiados intentos. Espera unos minutos y vuelve a probar.'],
  [/Auth session missing|not authenticated/i,'Tu sesión venció. Abre de nuevo el enlace de tu correo o inicia sesión.'],
  [/otp_expired|token has expired|expired|invalid.*(token|otp|link)/i,'El enlace o código ya venció o ya se usó. Pide uno nuevo.'],
  [/permission denied|row-level security|not authorized/i,'No tienes permiso para hacer esto.'],
  [/violates check constraint/i,'Uno de los valores está fuera del rango permitido. Revísalo.'],
  [/duplicate key|already exists/i,'Eso ya existe.'],
  [/violates foreign key/i,'No se puede por su relación con otros datos. Revisa e inténtalo de nuevo.'],
  [/Failed to fetch|NetworkError|Load failed/i,'No hay conexión con el servidor. Revisa tu internet.'],
  [/JWT/i,'Tu sesión venció. Inicia sesión de nuevo.']];
  for(const [re,t] of R)if(re.test(m))return t;return m}
function friendly(m){
  if(/different from the old/i.test(m))return{f:'np',t:es(m)};
  if(/Invalid login/i.test(m))return{f:'lp',t:'El correo o la contraseña no coinciden. Revisa mayúsculas y espacios, o toca "¿Olvidaste tu contraseña?".'};
  if(/not confirmed/i.test(m))return{f:'lu',t:'Aún no confirmas tu correo. Abre el mensaje que te enviamos y toca el enlace. Si no lo ves, revisa la carpeta de Spam o Correo no deseado.'};
  if(/already registered/i.test(m))return{f:'ru',t:'Ese correo ya tiene una cuenta. Toca "Ya tengo cuenta" e inicia sesión.'};
  if(/rate limit|too many|seconds/i.test(m))return{f:'',t:'Se hicieron demasiados intentos. Espera unos minutos y vuelve a probar.'};
  if(/password/i.test(m))return{f:'rp',t:es(m)};
  return{f:'',t:es(m)};
}
function discHTML(){
  const dM=regDisc.filter(d=>!d.usa_especialidad),dE=regDisc.filter(d=>d.usa_especialidad);
  if(!regDisc.length)return '<small class="need">Escribe la clave del plantel en el paso 1 y aquí aparecerán las opciones de tu escuela.</small>';
  const max=Math.min(6,dM.length),n=Math.min(+ui.regCnt||0,max),vals=ui.regVals||[];
  const cnt=dM.length?`<div class="field"><label for="rcnt">¿Cuántas disciplinas de materias das?</label><select id="rcnt" class="f"><option value="0"${n===0?' selected':''}>Ninguna, no doy materias</option>${Array.from({length:max},(_,i)=>i+1).map(k=>`<option value="${k}"${n===k?' selected':''}>${k}</option>`).join('')}</select><small>Cuenta solo materias. La especialidad se elige abajo.</small></div>`:'<small>Tu escuela aún no creó disciplinas de materias.</small>';
  const sels=Array.from({length:n},(_,i)=>`<div class="field"><label for="rd${i+1}">Disciplina ${i+1} de ${n}</label><select id="rd${i+1}" class="f rdsel" data-i="${i}"><option value="">Elige una</option>${dM.map(d=>`<option value="${d.id}"${vals[i]===d.id?' selected':''}>${esc(d.nombre)}</option>`).join('')}</select></div>`).join('');
  const esp=dE.length?`<div class="field"><label for="re">Tu <b class="k">especialidad</b> (módulos)</label><select id="re" class="f"><option value="">No doy especialidad, o elige una</option>${dE.map(d=>`<option value="${d.id}"${ui.regEsp===d.id?' selected':''}>${esc(d.nombre)}</option>`).join('')}</select></div>`:'<small>Tu escuela aún no creó especialidades.</small>';
  return cnt+sels+esp}
function vLoginForm(){
  const m=ui.msg?`<div class="msg${ui.msg.ok?'':' bad'}">${esc(ui.msg.t)}</div>`:'';
  const logo='<img class="biglogo" src="planify-logo.png" alt="Planify">';
  const adm=((ui.form||{}).rtipo==='administrativo');
  if(ui.reg)return `<div class="card hero login"><div class="logo">${logo}<b>Crear mi cuenta</b><small>Son 3 pasos sencillos. Al final Dirección aprobará tu acceso y te asignará tus materias.</small></div>${m}
    <div class="stepbox"><h4><span class="num">1</span> Tu plantel</h4>
    <div class="field"><label for="rc">Clave del plantel (CCT)</label><input type="text" id="rc" autocapitalize="characters" autocomplete="off"><small>Te la da Dirección. Al escribirla aparecen las disciplinas de tu escuela.</small><div id="rcs" class="rcs" aria-live="polite">${ui.pub&&ui.pub.nombre?'Plantel encontrado: '+esc(ui.pub.nombre):''}</div></div></div>
    <div class="stepbox"><h4><span class="num">2</span> Tus datos</h4>
    <div class="field"><label for="rn">Nombre y apellido</label><input type="text" id="rn" autocomplete="name"></div>
    <div class="field"><label for="rtipo">¿Qué eres en la escuela?</label><select id="rtipo" class="f"><option value="docente">Docente</option><option value="administrativo"${adm?' selected':''}>Docente administrativo</option></select><small id="rtn">${adm?'Un docente administrativo solo puede tener un grupo durante todo el semestre, de cualquier turno.':'Un docente puede tener varios grupos.'}</small></div>
    <div class="field"><label for="rt">¿En qué turno das clase?</label><select id="rt" class="f"${adm?' disabled':''}><option>Matutino</option><option>Vespertino</option><option${adm?' selected':''}>Ambos</option></select></div></div>
    <div class="stepbox"><h4><span class="num">3</span> Tu acceso</h4>
    <div class="field"><label for="ru">Correo institucional</label><input type="text" id="ru" autocapitalize="none" autocomplete="email" inputmode="email"></div>
    <div class="field"><label for="rp">Crea una contraseña</label><input type="password" id="rp" autocomplete="new-password"><small>Tu contraseña debe tener:</small>${pwList('pwl-rp','')}</div></div>
    <small>Tu <b class="k">tope de horas</b> (20, 30 o 40 h según tu nombramiento, normativa DGETI) lo fija Dirección.</small>
    <button class="btn primary big" data-act="reg">Enviar mi solicitud</button><button class="btn ghost" data-act="toreg">Ya tengo cuenta, iniciar sesión</button></div>`;
  return `<div class="card hero login"><div class="logo">${logo}<small>Bienvenido. Escribe tus datos para entrar.</small></div>${m}
    <div class="field"><label for="lc">1. Clave del plantel (CCT)</label><input type="text" id="lc" autocapitalize="characters" autocomplete="off"></div>
    <div class="field"><label for="lu">2. Tu correo</label><input type="text" id="lu" autocapitalize="none" autocomplete="email" inputmode="email"></div>
    <div class="field"><label for="lp">3. Tu contraseña</label><input type="password" id="lp" autocomplete="current-password"></div>
    <button class="btn primary big" data-act="login">Entrar</button><div class="or">o</div><button class="btn" data-act="toreg">Soy nuevo: pedir mi acceso</button><button class="btn ghost" data-act="toregesc">Mi escuela aún no usa Planify: registrarla</button><button class="btn ghost" data-act="forgot">Olvidé mi contraseña</button></div>`;
}
const ZONAS=[['America/Mexico_City','Centro (la mayor parte del país)'],['America/Cancun','Sureste (Quintana Roo)'],['America/Mazatlan','Pacífico (Baja California Sur, Sinaloa, Nayarit)'],['America/Hermosillo','Sonora'],['America/Tijuana','Noroeste (Baja California)']];
function vRegEsc(){
  const m=ui.msg?`<div class="msg${ui.msg.ok?'':' bad'}">${esc(ui.msg.t)}</div>`:'';
  return `<div class="card hero login"><div class="logo"><img class="biglogo" src="planify-logo.png" alt="Planify"><b>Registrar mi escuela</b><small>Para Dirección o quien administrará Planify en el plantel. El equipo de Planify revisa cada solicitud antes de activarla.</small></div>${m}
  <div class="stepbox"><h4><span class="num">1</span> Tu plantel</h4>
  <div class="field"><label for="ec">Clave del plantel (CCT)</label><input type="text" id="ec" autocapitalize="characters" autocomplete="off" maxlength="10"><small>Son 10 caracteres: 2 números, 3 letras, 4 números y 1 letra.</small></div>
  <div class="field"><label for="ee">Nombre de la escuela</label><input type="text" id="ee" autocomplete="organization"></div>
  <div class="field"><label for="ez">Zona horaria</label><select id="ez" class="f">${ZONAS.map(z=>`<option value="${z[0]}">${esc(z[1])}</option>`).join('')}</select><small>Sirve para que las horas de clase y los avisos salgan a tiempo. Si dudas, deja Centro.</small></div></div>
  <div class="stepbox"><h4><span class="num">2</span> Administrador del plantel</h4>
  <div class="field"><label for="ea">Nombre y apellido</label><input type="text" id="ea" autocomplete="name"></div>
  <div class="field"><label for="eu">Correo institucional</label><input type="text" id="eu" autocapitalize="none" autocomplete="email" inputmode="email"></div>
  <div class="field"><label for="ep">Crea una contraseña</label><input type="password" id="ep" autocomplete="new-password"><small>Tu contraseña debe tener:</small>${pwList('pwl-ep','')}</div></div>
  <button class="btn primary big" data-act="regesc">Enviar solicitud de mi escuela</button><button class="btn ghost" data-act="toregesc">Ya tengo cuenta, iniciar sesión</button></div>`}
function vLogin(){return ui.mfaLogin?MFAFORM():ui.regEsc?vRegEsc():ui.rec?`<div class="card hero login"><div class="logo"><img class="biglogo" src="planify-logo.png" alt="Planify"><b>Nueva contraseña</b></div>${ui.msg?`<div class="msg${ui.msg.ok?'':' bad'}">${esc(ui.msg.t)}</div>`:''}<div class="field"><label for="np">Escribe tu nueva contraseña</label><input type="password" id="np" autocomplete="new-password"><small>Tu contraseña debe tener:</small>${pwList('pwl-np','')}</div><button class="btn primary" data-act="setpw">Guardar contraseña</button></div>`:vLoginForm()};
function MFAFORM(){return `<div class="card hero login"><div class="logo"><img class="biglogo" src="planify-logo.png" alt="Planify"><b>Verificación en dos pasos</b></div>${ui.msg?`<div class="msg${ui.msg.ok?'':' bad'}">${esc(ui.msg.t)}</div>`:''}<small>Abre tu app autenticadora y escribe el código de 6 dígitos de Planify.</small><div class="field"><label for="mfal">Código de 6 dígitos</label><input type="text" id="mfal" inputmode="numeric" maxlength="6" autocomplete="one-time-code"></div><button class="btn primary" data-act="mfalogin">Verificar y entrar</button><button class="btn ghost" data-act="logout">Cancelar</button></div>`}
function mfaCard(){
  if((S.mfa||[]).length)return `<div class="card" id="mfa-card"><h3>Verificación en dos pasos</h3><small>Activada. Al iniciar sesión te pediremos el código de tu app autenticadora.</small><button class="btn small ghost${ui.confirm==='mfaoff'?' confirm':''}" data-act="mfaoff">${ui.confirm==='mfaoff'?'¿Seguro? Toca otra vez para desactivar':'Desactivar'}</button></div>`;
  if(ui.enr)return `<div class="card" id="mfa-card"><h3>Activa la verificación en dos pasos</h3><small>1. Abre Google Authenticator, Microsoft Authenticator o similar. 2. Escanea este código. 3. Escribe el número de 6 dígitos que muestra.</small><div style="text-align:center"><img src="${ui.enr.qr}" alt="Código QR para tu app autenticadora" width="180" height="180"></div><small>¿No puedes escanear? Escribe esta clave: <b class="mono">${esc(ui.enr.secret)}</b></small><div class="field"><label for="mfac">Código de 6 dígitos</label><input type="text" id="mfac" inputmode="numeric" maxlength="6" autocomplete="one-time-code"></div><button class="btn primary" data-act="mfaverify">Confirmar y activar</button></div>`;
  return `<div class="card" id="mfa-card"><h3>Verificación en dos pasos</h3><small>Protege tu cuenta con un código temporal de tu celular. Muy recomendado para Dirección.</small><button class="btn primary" data-act="mfaon">Activar ahora</button></div>`;
}
async function afterAuth(cct){if(ui.rec||location.hash.includes('type=recovery')){ui.rec=true;S.sess=null;render();return}
  const {data:{session}}=await sb.auth.getSession();
  if(!session){S.sess=null;S.prof=null;render();return}
  const {data:aal}=await sb.auth.mfa.getAuthenticatorAssuranceLevel();
  if(aal&&aal.nextLevel==='aal2'&&aal.currentLevel!=='aal2'){const {data:fl}=await sb.auth.mfa.listFactors();const f=((fl&&fl.totp)||[])[0];if(f){ui.mfaLogin=f.id;S.sess=null;S.prof=null;render();return}}
  let {data:p,error:pe}=await getP(session.user.id);
  if(!p){
    const em0=(session.user.email||'').toLowerCase(),um0=session.user.user_metadata||{};let pendE=null;try{pendE=JSON.parse(localStorage.getItem('planify.pendEsc'))}catch(e){}
    if(!pendE&&um0.esc_cct)pendE={email:em0,cct:um0.esc_cct,esc:um0.esc_nombre,name:um0.nombre,zona:um0.esc_zona};
    let rs=await sb.from('school_requests').select('estado').eq('user_id',session.user.id).maybeSingle(),pe4=null;
    if(!rs.data&&pendE&&pendE.email===em0){const r0=await sb.rpc('request_school',{p_cct:pendE.cct,p_escuela:pendE.esc,p_nombre:pendE.name,p_zona:pendE.zona||'America/Mexico_City'});
      if(r0.error||r0.data!=='ok')pe4=r0.error?es(r0.error.message):r0.data;else{localStorage.removeItem('planify.pendEsc');rs=await sb.from('school_requests').select('estado').eq('user_id',session.user.id).maybeSingle()}}
    if(rs.data||pe4){S.sess=null;S.prof=null;const e0=rs.data&&rs.data.estado;
      ui.msg=!e0?{ok:0,t:pe4}:e0==='rechazada'?{ok:0,t:'Tu solicitud de escuela no fue aprobada. Revisa los datos o comunícate con el equipo de Planify.'}:{ok:1,t:'Tu escuela está en revisión. El equipo de Planify la revisa y cuando la apruebe podrás entrar con la clave del plantel, tu correo y tu contraseña.'};
      await sb.auth.signOut();render();return}
    let pend=null,pe2=null;try{pend=JSON.parse(localStorage.getItem('planify.pend'))}catch(e){}
    const um=session.user.user_metadata||{};if(!pend&&um.cct)pend={email:(session.user.email||'').toLowerCase(),cct:um.cct,name:um.nombre,turno:um.turno,tipo:um.tipo,disc:um.disc,esp:um.esp,extra:um.extra};
    if(pend&&pend.email===(session.user.email||'').toLowerCase()){
      const r=await sb.rpc('request_access',{p_cct:pend.cct,p_nombre:pend.name,p_turno:pend.turno,p_discipline:pend.disc||null,p_esp:pend.esp||null,p_extra:pend.extra||[],p_tipo:pend.tipo||'docente'});
      if(r.error||r.data!=='ok')pe2=r.error?es(r.error.message):r.data;else localStorage.removeItem('planify.pend');
    }
    const rq=await sb.from('access_requests').select('id').eq('user_id',session.user.id).maybeSingle();
    S.sess=null;S.prof=null;
    ui.msg=rq.data?{ok:1,t:'Tu solicitud ya está enviada. Falta que Dirección la apruebe; vuelve a intentar más tarde.'}:{ok:0,t:pe2||(pe&&es(pe.message))||'Esta cuenta no tiene acceso a ninguna escuela. Toca "Crear cuenta" para enviar tu solicitud.'};
    await sb.auth.signOut();render();return
  }
  const {data:sc}=await sb.from('schools').select('*').eq('id',p.school_id).maybeSingle();
  if(cct&&(!sc||sc.cct!==cct)){S.sess=null;S.prof=null;ui.errs=[['lc','Esta cuenta no pertenece a ese plantel. Revisa la clave (CCT).']];ui.msg={ok:0,t:'La clave del plantel (CCT) no corresponde a tu cuenta. Revisa el campo marcado; tus datos siguen ahí.'};await sb.auth.signOut();render();return}
  if(sc){TZ=sc.zona_horaria||'America/Mexico_City';S.today=todayStr();S.school=sc.nombre;if(sc.logo)S.logo=sc.logo;S.logoUrl=sc.logo_url||'';S.ciclo=sc.ciclo||'impar';S.cct=sc.cct;S.hasHor=!!sc.horario;if(sc.horario){CFG.M={...CFG.M,...(sc.horario.M||{})};CFG.V={...CFG.V,...(sc.horario.V||{})};CFG.periodo=sc.horario.periodo||'';CFG.perI=sc.horario.perI||'';CFG.perP=sc.horario.perP||''}buildTimes()}
  S.sess=session.user.id;S.prof={id:p.id,name:p.nombre,rol:p.rol,school_id:p.school_id};if(p.rol!=='admin')S.me=p.id;
  setTimeout(()=>{syncMeta();if(p.rol==='admin'&&S.logo&&!S.logoUrl)uploadLogo(S.logo)},800);
  try{const {data:fl}=await sb.auth.mfa.listFactors();S.mfa=((fl&&fl.totp)||[]).filter(f=>f.status==='verified')}catch(e){S.mfa=[]}
  ui.msg=null;ui.tab='me';seen=new Set();subscribe();await load();
}
let idle;
const bump=()=>{clearTimeout(idle);idle=setTimeout(async()=>{if(S.sess){await sb.auth.signOut();S.sess=null;S.prof=null;ui.msg={ok:0,t:'Sesión cerrada por inactividad.'};render()}},15*60*1000)};
['click','keydown','touchstart'].forEach(e=>document.addEventListener(e,bump));
bump();
sb.auth.onAuthStateChange(ev=>{if(ev==='PASSWORD_RECOVERY'){ui.rec=true;S.sess=null;render()}});
let rcT,pubT;
function setDiscBox(){const b=document.getElementById('discbox');if(b)b.innerHTML=discHTML()}
function pubLookup(v){clearTimeout(pubT);const c=String(v||'').trim().toUpperCase();ui.pubQ=c.length>=4;
  if(!ui.pubQ){ui.pub=null;drawFoot();return}
  pubT=setTimeout(async()=>{let row=null;try{const r=await sb.rpc('school_public',{p_cct:c});row=Array.isArray(r.data)?r.data[0]:r.data}catch(e){}
    const cur=String((document.getElementById('rc')||document.getElementById('lc')||{}).value||'').trim().toUpperCase();if(cur!==c)return;
    ui.pub=row&&row.nombre?{cct:c,nombre:row.nombre,logo_url:row.logo_url||''}:null;
    const st=document.getElementById('rcs');if(st)st.textContent=ui.pub?'Plantel encontrado: '+ui.pub.nombre:(c.length>=8?'No encontramos ese plantel. Revisa que la clave esté bien escrita o pídela a Dirección.':'');
    drawFoot()},350)}
function refreshDisc(v){pubLookup(v)}
function syncTipo(){const t=document.getElementById('rtipo'),r=document.getElementById('rt'),n=document.getElementById('rtn');if(!t||!r)return;const adm=t.value==='administrativo';
  if(adm){if(!r.dataset.forced){r.dataset.prev=r.value;r.dataset.forced='1'}r.value='Ambos';r.disabled=true}
  else{r.disabled=false;if(r.dataset.forced){r.value=r.dataset.prev&&r.dataset.prev!=='Ambos'?r.dataset.prev:'Matutino';r.dataset.forced=''}}
  if(n)n.textContent=adm?'Un docente administrativo solo puede tener un grupo durante todo el semestre, de cualquier turno.':'Un docente puede tener varios grupos.'}
function enhance(){
  document.querySelectorAll('input[type=password]').forEach(i=>{if(i.parentElement.classList.contains('pwwrap'))return;const f=document.activeElement===i,w=document.createElement('div');w.className='pwwrap';i.parentNode.insertBefore(w,i);w.appendChild(i);
    const b=document.createElement('button');b.type='button';b.className='pwtog';b.setAttribute('aria-label','Mostrar contraseña');b.setAttribute('aria-pressed','false');b.textContent='Ver';w.appendChild(b);if(f)i.focus()});
  [['rp','pwl-rp'],['np','pwl-np'],['ep','pwl-ep']].forEach(([i,l])=>{const e=document.getElementById(i),o=document.getElementById(l);if(e&&o)o.outerHTML=pwList(l,e.value)});
  syncTipo()}
document.addEventListener('click',ev=>{const b=ev.target.closest('.pwtog');if(!b)return;ev.preventDefault();const i=b.parentElement.querySelector('input'),show=i.type==='password';i.type=show?'text':'password';b.textContent=show?'Ocultar':'Ver';b.setAttribute('aria-pressed',show?'true':'false');b.setAttribute('aria-label',show?'Ocultar contraseña':'Mostrar contraseña')});
document.addEventListener('input',ev=>{const t=ev.target;
  if(t.id==='rc')refreshDisc(t.value);else if(t.id==='lc')pubLookup(t.value);
  else if(t.id==='rp'||t.id==='np'||t.id==='ep'){const o=document.getElementById('pwl-'+t.id);if(o)o.outerHTML=pwList(o.id,t.value)}});
document.addEventListener('change',ev=>{const t=ev.target;
  if(t.id==='rcnt'){ui.regCnt=+t.value||0;setDiscBox()}
  else if(t.classList&&t.classList.contains('rdsel')){(ui.regVals=ui.regVals||[])[+t.dataset.i]=t.value}
  else if(t.id==='re')ui.regEsp=t.value;
  else if(t.id==='rtipo')syncTipo()});
/* logo de la escuela: se guarda también como archivo para poder usarlo en correos y en la pantalla de inicio */
async function uploadLogo(dataUrl){try{if(!S.prof||!S.prof.school_id||!dataUrl||dataUrl.indexOf('base64,')<0)return;
  const bin=atob(dataUrl.split('base64,')[1]),u8=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u8[i]=bin.charCodeAt(i);
  const path=S.prof.school_id+'/logo.png',up=await sb.storage.from('logos').upload(path,new Blob([u8],{type:'image/png'}),{upsert:true,contentType:'image/png',cacheControl:'3600'});
  if(up.error)return;
  const url=sb.storage.from('logos').getPublicUrl(path).data.publicUrl+'?v='+Date.now();
  const r=await sb.from('schools').update({logo_url:url}).eq('id',S.prof.school_id);if(r.error)return;
  S.logoUrl=url;render();syncMeta()}catch(e){}}
async function syncMeta(){try{const u=(await sb.auth.getUser()).data.user;if(!u)return;const m=u.user_metadata||{},w={escuela:S.school||'',escuela_logo:S.logoUrl||''};
  if((m.escuela||'')===w.escuela&&(m.escuela_logo||'')===w.escuela_logo)return;await sb.auth.updateUser({data:w})}catch(e){}}

/* ============================================================================
   8. PANTALLA DEL MAESTRO: MI DÍA
   Lo que ve un maestro: su clase de ahora, la siguiente, su día, su carga, su tutoría y sus horas.
   ============================================================================ */
function vMe(){
  const {d,p}=S.clock,id=meId(),t=S.teachers.find(x=>x.id===id)||S.teachers[0]||{id:'',name:'—',subjects:[]};
  const e=tat(t.id,d,p),s=stat(t.id);
  const seg=items=>`<div class="seg">${items.map(([v,l,c])=>`<button class="btn${s===v?' on '+c:''}" data-act="set" data-v="${v}" data-t="${t.id}">${l}</button>`).join('')}</div>`;
  let now;
  if(e){
    const note=s==='ok'?'Confirmado. Se avisa a dirección que entras.':s==='meeting'?'Marcaste junta. Tu grupo queda sin maestro.':'Marcaste que no asistirás. Tu grupo queda sin maestro.';
    const near=offers().filter(o=>o.g===e.g).length;
    now=`<div class="card hero"><div class="row"><small class="mono">${hourLabel(p)}</small>${chip(s==='ok'?'ok':s==='meeting'?'warn':'bad',s==='ok'?'Entras':s==='meeting'?'En junta':'Ausente')}</div>
      <div><div class="big">${esc(e.g)} · ${esc(e.s)}</div><small>${note}${s!=='ok'?` Se avisó a ${near} maestro(s) en sala de maestros.`:''}</small></div>
      ${seg([['ok','Voy a entrar',''],['meeting','Tengo junta','warn'],['absent','No asistiré','bad']])}</div>`;
  }else{
    now=`<div class="card hero"><div class="row"><small class="mono">${hourLabel(p)}</small>${chip(s==='ok'?'info':'warn',s==='ok'?'Descanso':'No disponible')}</div>
      <div><div class="big">Hora libre · descanso</div><small>${s==='ok'?'Si algún grupo se queda sin maestro, te llegará una alerta para adelantar tu clase.':'No recibirás alertas de cobertura esta hora.'}</small></div>
      ${seg([['ok','Estoy disponible',''],['meeting','Tengo junta / ocupado','warn']])}</div>`;
  }
  let nx;
  if(!valid(p+1)||p+1>=P)nx='Fin de la jornada de hoy.';
  else{const x=tat(t.id,d,p+1);nx=`<b>${hourLabel(p+1)}</b> › ${x?`<b>${esc(x.g)}</b> · ${esc(x.s)}`:'<b>Hora libre</b> (descanso en sala de maestros)'}`;}
  const next=`<div class="card"><div class="row"><h3>Sigue</h3>${isRecAfter(p)?chip('warn','Receso '+RC(p)):''}</div><p>${nx}</p></div>`;
  const agenda=`<div class="card" id="mi-dia"><h3>Mi día · ${DAYS_FULL[d]}</h3><div class="list">${visFor(t).map(i=>[TIMES[i],i]).map(([tm,i])=>{
    const x=tat(t.id,d,i);
    return `<div class="li day-row${i===p?' now':''}"><span class="t mono">${tm}</span><div style="flex:1">${x?`<b>${esc(x.g)}</b> · ${esc(x.s)}`:'<span class="muted">Libre · descanso</span>'}</div>${i===p?chip('info','Ahora'):''}</div>`
      +(isRecAfter(i)?`<div class="li day-row rec"><span class="t mono">${RC(i).slice(0,5)}</span><div style="flex:1"><b>Receso</b> · ${RC(i)}</div>${chip('warn','Descanso')}</div>`:'');}).join('')}</div>
    </div>`;
  const pick=isAdmin()?`<div class="card"><div class="field"><label for="me">Ver como maestro / maestra</label><select id="me" class="f">${S.teachers.map(x=>`<option value="${x.id}"${x.id===t.id?' selected':''}>${esc(x.name)} · ${esc(x.subjects.join(', '))}</option>`).join('')}</select></div></div>`:'';
  return `<div class="hello"><h1>Buen día, ${esc(((U()||{}).name||'').split(' ')[0])}</h1><small>Este es tu panorama de hoy, ${DAYS_FULL[d]}.</small></div>`+emptyMe()+pick+now+next+agenda+miHorarioCard(t)+miTutoriaCard(t)+misMat()+misElegir()+misHoras()+mfaCard();
}
function emptyMe(){if(isAdmin()||S.schedule.some(e=>e.t===(S.prof&&S.prof.id)))return '';return card('Aún no tienes clases asignadas','Dirección aún no te asigna materias o no ha generado el horario. En Mi carga verás tus materias, grupos y horas.','<button class="btn primary" data-act="goto" data-tab="me" data-scroll="mi-carga">Ver mi carga</button>')}
function misMat(){
  const t=S.teachers.find(x=>x.id===(S.prof&&S.prof.id));if(isAdmin()||!t)return '';
  const mine=effA().filter(a=>a.t===t.id).sort((a,b)=>(S.gsem[a.g]||0)-(S.gsem[b.g]||0)||a.g.localeCompare(b.g)||a.s.localeCompare(b.s));
  const tut=S.groups.filter(g=>S.gtutor[g]===t.id),l=loadOf(t.id),c=capOf(t);
  const sems=[...new Set(mine.map(a=>S.gsem[a.g]||0))];
  const body=sems.map(n=>`<b>${n?n+'° semestre':'Sin semestre'}</b><div class="list">${mine.filter(a=>(S.gsem[a.g]||0)===n).map(a=>`<div class="li"><div><b>${esc(a.s)}</b><br><small>Grupo ${esc(a.g)} · ${esc(S.gt[a.g]||'Matutino')}</small></div><span class="mono">${a.h} h</span></div>`).join('')}</div>`).join('');
  return `<div class="card hero" id="mi-carga"><h3>Mi carga</h3><small>Dirección te asigna tus <b class="k">materias</b>, <b class="k">módulos</b> y <b class="k">grupos</b>. ${discChips(t)}</small>
  ${body||'<small>Dirección aún no te asigna materias ni grupos. Cuando lo haga aparecerán aquí.</small>'}
  ${tut.length?`<small>Eres tutor de: <b>${tut.map(esc).join(', ')}</b> (1 h por grupo).</small>`:''}
  <div><div class="row"><b>${l}${c?' / '+c:''} h</b><small>${nombLabel(t)}</small></div>${c?`<div class="bar"><i style="width:${Math.min(100,l/c*100)}%"></i></div>`:''}</div>
  <small>Tu tope de horas lo fija Dirección según tu nombramiento (20, 30 o 40 h). Si necesitas más, pide horas extra abajo.</small></div>`;
}
/* Elegir grupos: el maestro escoge los grupos donde quiere dar SUS materias o módulos.
   Quien elige primero se queda con ellos; a los demás les aparece "Ocupado". Lo que se elige
   se guarda como asignación fija (assignments.by_teacher) y el generador la respeta. */
function claimMsg(g,x){
  x=x||{};const bad=x.failed||[];
  if(x.ok){return 'Listo: elegiste '+x.claimed+' materia(s) o módulo(s) en '+g+'.'+((x.taken||[]).length?' Ya estaban ocupadas: '+x.taken.join(', ')+'.':'')+(bad.length?' No se pudo: '+bad.map(f=>f.materia+' ('+es(f.error)+')').join('; ')+'.':'')}
  return x.msg||(bad[0]?es(bad[0].error):'No se pudo elegir ese grupo.')}
function misElegir(){
  const t=S.teachers.find(x=>x.id===(S.prof&&S.prof.id));if(isAdmin()||!t||!S.groups.length)return '';
  if(elecPhase()!=='open')return '';
  const dem=demandsFor(),A=S.assign||[],l=loadOf(t.id),c=capOf(t);
  const rows=[...S.groups].sort().map(g=>{
    const items=dem.filter(d=>d.g===g&&eligibleTurno(t,g)&&givesKind(t,d));if(!items.length)return null;
    const st=items.map(d=>{const a=A.find(x=>x.g===g&&x.s===d.s);return{d,k:!a?'libre':a.t===t.id?'mio':'ocupado'}});
    return{g,st,libre:st.filter(x=>x.k==='libre').length,mio:st.filter(x=>x.k==='mio').length}}).filter(Boolean);
  const open=elecPhase()==='open',lab={libre:['info','libre'],mio:['ok','tuyo'],ocupado:['bad','ocupado']};
  const body=rows.map(r=>{
    const all=r.mio===r.st.length,none=!r.libre&&!r.mio;
    const note=none?'Ya está ocupado: otro maestro eligió lo que tú das en este grupo.':all?'Elegido por ti.':r.mio?'Ya tienes una parte. Puedes elegir lo que sigue libre.':'';
    return `<div class="li" style="flex-wrap:wrap"><div style="flex:1 1 240px"><b>Grupo ${esc(r.g)}</b> · ${S.gsem[r.g]||1}° · ${esc(S.gt[r.g]||'Matutino')}
      <div class="chips">${r.st.map(x=>chip(lab[x.k][0],x.d.s+' · '+x.d.h+' h · '+lab[x.k][1])).join('')}</div>${note?'<small>'+note+'</small>':''}</div>
      <div class="row">${open&&r.libre?`<button class="btn small primary" data-act="claimG" data-g="${esc(r.g)}">Elegir este grupo</button>`:''}${open&&r.mio?`<button class="btn small ghost" data-act="relG" data-g="${esc(r.g)}">Dejar este grupo</button>`:''}${none?chip('bad','Ocupado'):''}</div></div>`}).join('');
  const msg=open?`<div class="msg">Puedes elegir grupo hasta el <b>${fmtFecha(S.elec.fin)}</b>. Te quedan ${elecLeft()}.</div>`:elecPhase()==='ended'?`<div class="msg bad">El plazo terminó el <b>${fmtFecha(S.elec.fin)}</b>. Ya no puedes cambiar tu elección. Si necesitas un cambio, habla con Dirección.</div>`:'<div class="msg bad">Dirección todavía no abre el periodo para elegir grupo. Aquí te avisará cuando empiece.</div>';
  return `<div class="card" id="mis-elegir"><h3>Elegir mis grupos</h3>
  <small>Elige los grupos donde quieres dar tus <b class="k">materias</b> y <b class="k">módulos</b>. Quien elige primero se queda con ellos y a los demás les aparece como ocupado. El generador de horarios respeta tu elección y Dirección no la cambia.</small>${msg}
  <div><div class="row"><b>Tu carga: ${l}${c?' / '+c:''} h</b><small>${nombLabel(t)}</small></div>${c?`<div class="bar"><i style="width:${Math.min(100,l/c*100)}%"></i></div>`:''}</div>
  <div class="list">${body||'<small>'+(tIds(t).length?'No hay grupos de tu turno con materias o módulos de tu disciplina.':'Dirección aún no te asigna una disciplina. Cuando lo haga, aquí aparecerán los grupos que puedes elegir.')+'</small>'}</div></div>`;
}
/* Horario semanal en tabla (lo usan el horario del maestro y el de su grupo tutorado) */
function weekTable(ps,cell){
  const ds=ui.day!=null?ui.day:S.clock.d;
  return `<div class="dayseg">${DAYS.map((x,i)=>`<button class="btn${ds===i?' on':''}" data-act="tday" data-v="${i}">${x}</button>`).join('')}</div><div class="scroll"><table class="dv${ds}"><thead><tr><th>Hora</th>${DAYS.map((x,i)=>`<th data-d="${i}">${x}</th>`).join('')}</tr></thead><tbody>
  ${ps.map(p=>`<tr><th class="mono">${TIMES[p]}</th>${DAYS.map((_,d)=>cell(d,p)).join('')}</tr>`+(isRecAfter(p)?`<tr><th class="mono">Receso</th><td colspan="5"><span>${RC(p)}</span></td></tr>`:'')).join('')}</tbody></table></div>`}
function miHorarioCard(t){
  if(isAdmin()||!t||!t.id)return '';
  const cell=(d,p)=>{const e=tat(t.id,d,p),now=S.clock.d===d&&S.clock.p===p;
    return `<td data-d="${d}" class="${now?'now':''}">${e?`<b>${esc(e.s)}</b><span>Grupo ${esc(e.g)}</span>`:'<span>·</span>'}</td>`};
  return `<div class="card" id="mi-horario"><h3>Mi horario</h3><small>Cada recuadro muestra tu <b class="k">materia</b> y el <b class="k">grupo</b>. Un punto significa hora libre. La celda resaltada es la hora actual.</small>${weekTable(visFor(t),cell)}
  <div class="row"><small>${hoursOf(t.id)} horas a la semana asignadas.</small><button class="btn small" data-act="pdfT" data-id="${t.id}">Imprimir mi horario (PDF)</button></div></div>`}
/* Tutoría: elegir el grupo que tutoreas y ver su horario (botón aparte en "Mi día") */
function miTutoriaCard(t){
  if(isAdmin()||!t||!t.id||!S.groups.length)return '';
  const mine=S.groups.find(g=>S.gtutor[g]===t.id)||'',gs=S.groups.filter(g=>S.gtutor[g]===t.id);
  const blocks=gs.map(g=>{
    const cell=(d,p)=>{const e=at(g,d,p),now=S.clock.d===d&&S.clock.p===p;
      return `<td data-d="${d}" class="${now?'now':''}">${e?`<b>${esc(e.s)}</b><span>${esc(tname(e.t).split(' ').slice(-1)[0])}</span>`:'<span>·</span>'}</td>`};
    return `<div class="subsec" id="mi-grupo-tutor${gs.length>1?'-'+esc(g):''}"><h4>Horario de mi grupo tutorado · ${esc(g)} · ${S.gsem[g]||1}° · ${esc(S.gt[g]||'Matutino')}</h4><small>Cada recuadro muestra la materia y el maestro.</small>${weekTable(shiftIdx(S.gt[g]==='Vespertino'?'V':'M'),cell)}<div class="row"><span></span><button class="btn small" data-act="pdfG" data-g="${esc(g)}">Imprimir horario del grupo (PDF)</button></div></div>`}).join('');
  return `<div class="card" id="mi-tutoria"><h3>Mi tutoría <small>(opcional)</small></h3><small>Si eres tutor de un grupo, elígelo aquí. Su horario aparecerá abajo.</small>
  <div class="field"><label for="tu">Soy tutor del grupo <small>(opcional)</small></label><select id="tu" class="f"><option value="">Ninguno</option>${S.groups.filter(g=>!S.gtutor[g]||S.gtutor[g]===t.id).map(g=>`<option${g===mine?' selected':''}>${esc(g)}</option>`).join('')}</select></div><button class="btn" data-act="saveTu">Guardar tutoría</button><small>La Tutoría de ese grupo siempre aparece con tu nombre en su horario.</small>${blocks}</div>`}
function misHoras(){
  const t=S.teachers.find(x=>x.id===(S.prof&&S.prof.id));if(isAdmin()||!t)return '';
  const hh=hoursOf(t.id),cap=capOf(t);
  return `<div class="card" id="mis-horas"><h3>Mis horas</h3>
  <small>${esc(nombLabel(t))}${t.base?' · '+t.base+' h por semana':''}. Este horario te asigna <b>${hh}</b> h${cap?' de un máximo de <b>'+cap+'</b>':''}.</small>
  <div class="field"><label for="xh">¿Quieres más horas de lo habitual? <small>(opcional)</small></label><select id="xh" class="f">${[0,2,4,6,8,10].map(n=>`<option value="${n}"${(t.exs||0)===n?' selected':''}>${n?'+ '+n+' horas':'No, con mis horas habituales'}</option>`).join('')}</select></div>
  <button class="btn" data-act="askx">Enviar mi solicitud</button>
  <small>${t.exs?(t.exa>=t.exs?'Dirección ya autorizó +'+t.exa+' h.':'Solicitaste +'+t.exs+' h. Dirección decide según las necesidades del plantel y el presupuesto disponible.'):'Dirección decide si hay horas disponibles según las necesidades del plantel y el presupuesto.'}</small></div>`;
}

/* ============================================================================
   9. PANTALLA: EN VIVO
   Qué grupos tienen maestro ahora, sala de maestros y primeros pasos del administrador.
   ============================================================================ */
function vSchool(){
  const {d,p}=S.clock,rows=S.groups.map(g=>({g,st:groupState(g)})).filter(r=>r.st.k!=='off'),bad=rows.filter(r=>r.st.k!=='ok').length,free=S.teachers.filter(t=>!tat(t.id,d,p)&&covers(t,p));
  const line=r=>{const st=r.st,n=offers().filter(o=>o.g===r.g).length;
    if(st.k==='ok')return `<div class="li"><div><b>${esc(r.g)}</b> · ${esc(st.e.s)}<br><small>${esc(tname(st.e.t))}</small></div>${chip('ok','En clase')}</div>`;
    if(st.k==='nt')return `<div class="li"><div><b>${esc(r.g)}</b> · ${esc(st.e.s)}<br><small>Materia sin maestro asignado · ${n} maestro(s) con aviso de cobertura</small></div>${chip('bad','Sin maestro')}</div>`;
    if(st.k==='free')return `<div class="li"><div><b>${esc(r.g)}</b> · sin clase asignada<br><small>${n} maestro(s) con aviso de cobertura</small></div>${chip('bad','Sin maestro')}</div>`;
    return `<div class="li"><div><b>${esc(r.g)}</b> · ${esc(st.e.s)}<br><small>${esc(tname(st.e.t))} ${st.k==='meeting'?'está en junta':'no asistirá'} · ${n} maestro(s) avisados</small></div>${chip('bad','Sin maestro')}</div>`};
  return `${pasos()}${emptyLive()}<div class="card"><div class="row"><div><h2>En vivo</h2><small>Grupos con o sin maestro en este momento.</small></div><small class="mono">${DAYS[d]} ${TIMES[p]}</small></div>
    <div class="row"><div><div class="big">${rows.length-bad} de ${rows.length}</div><small>grupos con maestro</small></div>${bad?chip('bad',bad+' sin cubrir'):chip('ok','Todo cubierto')}</div></div>
    <div class="card"><div class="list">${rows.map(line).join('')}</div></div>
    <div class="card"><h3>Sala de maestros (${free.length})</h3><div class="subs">${free.length?free.map(t=>`<span class="chip ${stat(t.id)==='ok'?'info':'warn'}">${esc(t.name)}${stat(t.id)==='ok'?'':' · junta'}</span>`).join(''):'<small>Nadie libre esta hora.</small>'}</div></div>
    ${S.makeup.length?`<div class="card"><h3>Clases por reponer</h3><div class="list">${S.makeup.map(m=>`<div class="li"><div><b>${esc(m.g)}</b> · ${esc(m.s)}<br><small>${esc(tname(m.t))}</small></div><div class="row">${chip('warn','Pendiente')}${isAdmin()&&m.id?`<button class="btn small" data-act="mkdone" data-id="${m.id}">Ya se repuso</button>`:''}</div></div>`).join('')}</div></div>`:''}`;
}
function emptyLive(){if(S.groups.length)return '';return isAdmin()?card('Aún no hay grupos','Crea tu primer grupo para empezar a armar horarios.','<button class="btn primary" data-act="goto" data-tab="setup" data-sub="g" data-focus="ng">+ Crear mi primer grupo</button>'):card('Aún no hay horario','Dirección todavía no lo publica. Cuando lo haga lo verás aquí.','<button class="btn primary" data-act="goto" data-tab="me" data-scroll="mi-carga">Ver mi carga</button>')}
function pasos(){
  if(!isAdmin())return '';
  const rq=S.requests.length?`<div class="card alert"><b>${S.requests.length} solicitud(es) de acceso por aprobar</b><small>Configurar › 4 · Maestros</small></div>`:'';
  const st=[[S.hasHor,'Configura la jornada y el receso','Configurar › 1 · Escuela'],[S.catalog.length>0,'Agrega las asignaturas de cada semestre','Configurar › 2 · Asignaturas'],[S.groups.length>0,'Crea tus grupos','Configurar › 3 · Grupos'],[S.teachers.length>0||S.requests.length>0,'Pasa el enlace y la clave del plantel a tus maestros','Configurar › 4 · Maestros'],[S.teachers.length>0,'Aprueba sus solicitudes','Configurar › 4 · Maestros'],[S.elec&&S.elec.fin>0,'Define el plazo para que los maestros elijan grupo','Configurar › 5 · Asignar'],[S.schedule.length>0,'Genera el horario equitativo','Configurar › 6 · Generar']];
  if(st.every(x=>x[0]))return rq;
  return rq+`<div class="card hero" data-inline="1"><h3>Primeros pasos</h3><div class="list">${st.map(x=>`<div class="li"><div><span class="pk${x[0]?' okk':''}" aria-hidden="true"></span> ${x[1]}${x[2]?` <small>· ${x[2]}</small>`:''}</div></div>`).join('')}</div></div>`;
}

/* ============================================================================
   10. PANTALLA: HORARIOS
   Tabla por grupo o por maestro, edición de una celda y horarios en PDF.
   ============================================================================ */
function vTable(){
  const kind=ui.kind,opts=kind==='g'?S.groups.map(g=>[g,'Grupo '+g]):S.teachers.map(t=>[t.id,t.name]);
  if(!opts.find(o=>o[0]===ui.sel))ui.sel=opts[0]?opts[0][0]:'';
  const cell=(d,p)=>{const e=kind==='g'?at(ui.sel,d,p):tat(ui.sel,d,p),now=S.clock.d===d&&S.clock.p===p;
    return `<td data-d="${d}" class="${now?'now':''}${isAdmin()&&kind==='g'?' ed':''}"${isAdmin()&&kind==='g'?` data-act="cell" data-d="${d}" data-p="${p}"`:''}>${e?`<b>${esc(e.s)}</b><span>${esc(kind==='g'?tname(e.t).split(' ').slice(-1)[0]:e.g)}</span>`:'<span>·</span>'}</td>`};
  return `${emptyTable()}<div class="card"><div><h2>Horarios</h2><small>${isAdmin()&&ui.kind==='g'?'Toca una celda para cambiarla o dejarla libre.':'Consulta el horario de un grupo o de un maestro.'}</small></div><div class="row">
    <div class="field" style="flex:1;min-width:130px"><label for="kind">Ver por</label><select id="kind" class="f"><option value="g"${kind==='g'?' selected':''}>Grupo</option><option value="t"${kind==='t'?' selected':''}>Maestro</option></select></div>
    <div class="field" style="flex:2;min-width:160px"><label for="sel">Elegir</label><select id="sel" class="f">${opts.map(o=>`<option value="${esc(o[0])}"${o[0]===ui.sel?' selected':''}>${esc(o[1])}</option>`).join('')}</select></div></div>
    <div class="dayseg">${DAYS.map((x,i)=>`<button class="btn${(ui.day!=null?ui.day:S.clock.d)===i?' on':''}" data-act="tday" data-v="${i}">${x}</button>`).join('')}</div><div class="scroll"><table class="dv${ui.day!=null?ui.day:S.clock.d}"><thead><tr><th>Hora</th>${DAYS.map((x,i)=>`<th data-d="${i}">${x}</th>`).join('')}</tr></thead><tbody>
    ${visTable().map(p=>[TIMES[p],p]).map(([tm,p])=>`<tr><th class="mono">${tm}</th>${DAYS.map((_,d)=>cell(d,p)).join('')}</tr>`+(isRecAfter(p)?`<tr><th class="mono">Receso</th><td colspan="5"><span>${RC(p)}</span></td></tr>`:'')).join('')}</tbody></table></div>
    <small>La celda resaltada es la hora actual. Un punto significa hora libre.</small>${ui.kind==='g'&&S.groups.length?`<div class="row"><button class="btn small" data-act="pdf1">Imprimir horario del salón (PDF)</button>${isAdmin()?`<button class="btn small" data-act="gedit" data-g="${esc(ui.sel)}">Materias y tutor del grupo</button><button class="btn small" data-act="pdfall">Imprimir horarios de todos los grupos</button>`:''}</div>`:''}</div>${cellEditor()}`;
}
function emptyTable(){if(S.schedule.length)return '';return isAdmin()?card('Todavía no hay horario generado','Cuando tengas grupos, asignaturas y maestros, genéralo con un clic.','<button class="btn primary" data-act="goto" data-tab="setup" data-sub="x">Ir a generar el horario</button>'):card('Todavía no hay horario','Aparecerá aquí cuando Dirección lo genere.','')}
const shiftIdx=sh=>[...Array(PER).keys()].map(k=>(sh==='V'?PER:0)+k).filter(valid);
function visFor(t){const o=[];if(covers(t,0))o.push(...shiftIdx('M'));if(covers(t,PER))o.push(...shiftIdx('V'));return o}
function visTable(){if(ui.kind==='g')return shiftIdx(S.gt[ui.sel]==='Vespertino'?'V':'M');return visFor(S.teachers.find(x=>x.id===ui.sel)||{})}
function cellEditor(){
  const c=ui.cell;if(!c||!isAdmin()||ui.kind!=='g')return '';
  const g=ui.sel,e=at(g,c.d,c.p),subs=subsFor(S,g).map(x=>x.n),sub=ui.csel||(e&&e.s)||subs[0];
  const asg=(S.assign||[]).find(a=>a.g===g&&a.s===sub),opts=S.teachers.filter(t=>covers(t,c.p)).sort((a,b)=>(b.id===(asg&&asg.t))-(a.id===(asg&&asg.t)));
  return `<div class="card hero ed"><h3>${esc(g)} · ${DAYS_FULL[c.d]} ${TIMES[c.p]}</h3><small>${e?'Ahora: '+esc(e.s)+' con '+esc(tname(e.t)):'Hora libre'}</small>
  <div class="field"><label for="cs">Materia o submódulo</label><select id="cs" class="f">${subs.map(n=>`<option${n===sub?' selected':''}>${esc(n)}</option>`).join('')}</select></div>
  <div class="field"><label for="ct">Maestro</label><select id="ct" class="f">${opts.length?opts.map(t=>`<option value="${t.id}"${e&&e.t===t.id?' selected':''}>${esc(t.name)}</option>`).join(''):'<option value="">Ningún maestro tiene libre esa hora</option>'}</select></div>
  <div class="row"><button class="btn primary" data-act="saveC">Guardar cambio</button>${e?'<button class="btn" data-act="clrC">Dejar libre</button>':''}<button class="btn ghost" data-act="noC">Cerrar</button></div></div>`;
}
function printSheets(list){
  const y=new Date().getFullYear(),per=(perSaved()||perAuto()).toUpperCase();
  const sem=['','PRIMERO','SEGUNDO','TERCERO','CUARTO','QUINTO','SEXTO'];
  const pages=list.map(g=>{
    const sh=S.gt[g]==='Vespertino'?'V':'M',sub={},rows=[];
    S.schedule.filter(e=>e.g===g).forEach(e=>{const o=sub[e.s]||(sub[e.s]={h:0,t:new Set()});o.h++;o.t.add(tname(e.t))});
    const rk=n=>n==='Tutoría'?1:(S.sm.some(m=>m.n===n&&m.spec&&m.spec===S.gspec[g])?2:0);
    const sum=Object.entries(sub).map(([n,o])=>[n,o.h,[...o.t].filter(Boolean).join(' / ')]).sort((a,b)=>rk(a[0])-rk(b[0]));
    shiftIdx(sh).forEach(p=>{rows.push({p});if(isRecAfter(p))rows.push({rec:RC(p)})});
    const sc=r=>r?`<td class="a">${esc(r[0])}</td><td>${r[1]}</td><td class="a">${esc(r[2])}</td>`:'<td></td><td></td><td></td>';
    let body='';
    for(let i=0;i<Math.max(rows.length,sum.length);i++){
      const r=rows[i];
      if(!r)body+=`<tr><td></td><td></td><td></td><td></td><td></td><td></td>${sc(sum[i])}</tr>`;
      else if(r.rec)body+=`<tr><td class="h">${esc(r.rec).replace('–','<br>')}</td><td colspan="5" class="rc">R E C E S O</td>${sc(sum[i])}</tr>`;
      else body+=`<tr><td class="h">${TIMES[r.p]}<br>${ENDS[r.p]}</td>${DAYS.map((_,d)=>{const e=at(g,d,r.p);return `<td>${e?esc(e.s):''}</td>`}).join('')}${sc(sum[i])}</tr>`;
    }
    return `<section><div class="hd">${S.logo?`<img src="${S.logo}">`:''}<div><b>${esc(S.school)}</b><br>${esc(S.cct||'')}</div></div><h1>SEMESTRE ${esc(per)}</h1><h2>ESPECIALIDAD: ${esc(specName(S.gspec[g])||'Tronco común').toUpperCase()}</h2><p>SEMESTRE: <b>${sem[S.gsem[g]]||''}</b> &nbsp;&nbsp; GRUPO: <b>${esc(g)}</b> &nbsp;&nbsp; TURNO: <b>${sh==='V'?'VESPERTINO':'MATUTINO'}</b>${S.gtutor[g]?`<br>TUTOR(A): <b>${esc(tname(S.gtutor[g]))}</b>`:''}</p><table><tr><th>HORA</th>${DAYS_FULL.map(x=>`<th>${x.toUpperCase()}</th>`).join('')}<th>ASIGNATURA</th><th>HR</th><th>MAESTRO</th></tr>${body}</table><div class="sg"><div>Jefatura de Servicios Docentes</div><div>Subdirección Académica</div><div>Dirección del Plantel</div></div></section>`;
  }).join('');
  openPrint('Horarios '+S.school,pages);
}


/* ============================================================================
   11. PANTALLA: CONFIGURAR (PASOS 1 A 6)
   Asistente de seis pasos: escuela, asignaturas, grupos, maestros, asignar y generar.
   ============================================================================ */
function vSetupAll(){
  const hs=S.teachers.map(t=>hoursOf(t.id)),mx=Math.max(1,...hs);
  return `<div class="card"><h2>Generar horario</h2>
    ${ui.msg?`<div class="msg${ui.msg.ok?'':' bad'}">${esc(ui.msg.t)}</div>`:''}
    <button class="btn primary" data-act="gen">Generar horario equitativo</button>
    <small>Reparte las horas de cada materia entre los maestros que la imparten, al de menor carga, sin que nadie esté en dos salones a la vez.</small></div>
  <!--@e--><div class="card"><h3>Escuela y logo</h3><div class="field"><label for="sn">Nombre que aparece arriba</label><input type="text" id="sn" value="${esc(S.school||'')}"></div>
    <div class="row">${logoImg()}<div class="field"><label for="logo">Insertar logo (imagen)</label><input type="file" id="logo" accept="image/*"></div>${S.logo?'<button class="btn small ghost" data-act="rmlogo">Quitar logo</button>':''}</div></div>
  <!--@e--><div class="card"><h3>Jornada y receso</h3><small>Cada escuela define sus horas. Pon 0 horas para apagar un turno.</small>
  ${['M','V'].map(sh=>{const c=CFG[sh],a=sh==='M'?0:PER;return `<div class="stack"><b>${sh==='M'?'Matutino':'Vespertino'}${c.n?` · ${TIMES[a]}–${ENDS[a+c.n-1]}${REC[sh]?' · receso '+REC[sh]:''}`:' · apagado'}</b>
  <div class="row"><label>Entrada <input type="text" id="hi-${sh}" value="${c.ini}" style="width:80px"></label><label>Min por hora <input type="number" id="hd-${sh}" value="${c.dur}" min="30" max="90"></label><label>Horas <input type="number" id="hn-${sh}" value="${c.n}" min="0" max="10"></label></div>
  <div class="row"><label>Receso después de la hora n.º <input type="number" id="hr-${sh}" value="${c.rec}" min="0" max="9"></label><label>Duración (min) <input type="number" id="hc-${sh}" value="${c.recDur}" min="0" max="60"></label></div></div>`}).join('')}
  <div class="field"><label for="hp">Periodo en el encabezado del PDF · ciclo de <b class="k">${S.ciclo==='par'?'febrero':'agosto'}</b> (opcional)</label><input type="text" id="hp" value="${esc(perSaved()||perAuto())}"><small>Si no lo cambias, se usa el periodo automático del ciclo. Pulsa <b class="k">Guardar jornada</b> para aplicarlo. Cada ciclo guarda su propio periodo.</small></div>
  <button class="btn primary" data-act="saveH">Guardar jornada y receso</button><small>Después de guardar, toca "Generar horario equitativo".</small></div>
  <!--@p-->${hoursEditor()}<!--@p-->${normasCard()}<!--@p--><div class="card"><h3>Maestros (${S.teachers.length}) · cuentas: ${S.users.length}</h3><div class="list">${S.teachers.map(t=>`
    <div class="li" style="flex-wrap:wrap"><div style="flex:1 1 100%"><b>${esc(t.name)}</b><div class="chips">${discChips(t)}${!tIds(t).length?'<small>Sin materias ni especialidad</small>':''}</div><small>${esc(nombLabel(t))}</small>${t.exs>t.exa?' '+chip('warn','Pide +'+t.exs+' h')+' <button class="btn small" data-act="hok" data-id="'+t.id+'" data-n="'+t.exs+'">Autorizar</button>':''}<div class="bar"><i style="width:${hoursOf(t.id)/mx*100}%"></i></div></div>
    <div class="row" style="width:100%"><span class="mono">${hoursOf(t.id)}${capOf(t)?' / '+capOf(t):''} h</span><div class="row"><button class="btn small ghost" data-act="hedit" data-id="${t.id}">Editar</button><button class="btn small ghost${ui.confirm===t.id?' confirm':''}" data-act="delT" data-t="${t.id}" aria-label="Quitar a ${esc(t.name)}">${ui.confirm===t.id?'¿Seguro?':'Quitar'}</button></div></div></div>`).join('')}</div>
    <small>Cada maestro crea su propia cuenta desde la pantalla de inicio (sin límite de usuarios).</small></div>
  <!--@e-->${mfaCard()}<!--@e--><div class="card"><h3>Ciclo escolar</h3><div class="seg"><button class="btn${S.ciclo==='par'?'':' on'}" data-act="ciclo" data-v="impar">Agosto: semestres 1, 3, 5</button><button class="btn${S.ciclo==='par'?' on':''}" data-act="ciclo" data-v="par">Febrero: semestres 2, 4, 6</button></div></div>
  <!--@a--><div class="card"><h3>Disciplinas</h3><small>Agrupa tus asignaturas por disciplina. Los maestros elegirán su disciplina al crear su cuenta. Si una disciplina es de una especialidad, marca "Es de especialidad": solo tendrá módulos, no asignaturas. Esos módulos se crean más abajo, en Especialidades y módulos, eligiendo la especialidad y su disciplina.</small>
  <div class="list">${(S.disc||[]).map(d=>`<div class="li"><div>${esc(d.n)} ${d.esp?chip('info','Módulos de especialidad'):''}</div><button class="btn small ghost${ui.confirm==='d:'+d.id?' confirm':''}" data-act="delD" data-id="${d.id}">${ui.confirm==='d:'+d.id?'¿Seguro?':'Quitar'}</button></div>`).join('')}</div>
  <div class="row"><div class="field" style="flex:1"><label for="dn">Nombre de la nueva disciplina</label><input type="text" id="dn"></div><label><input type="checkbox" id="de"> Es de especialidad (módulos)</label><button class="btn" data-act="addD">+ Agregar disciplina</button></div></div>
  <!--@a--><div class="card"><h3>Asignaturas por semestre</h3><small>Escribe la asignatura y elige en qué semestre se imparte. Los grupos de ese semestre la toman solos; después puedes quitar o agregar materias por grupo con el botón <b class="k">Materias</b> de cada grupo.</small>
  ${semsCiclo().map(n=>{const L=S.catalog.filter(x=>x.sem===n);return L.length?`<div class="stack"><b>${n}° semestre</b><div class="list">${L.map(x=>`<div class="li"><div>${esc(x.n)} <small>${x.h} h</small></div><select class="f cdis" data-id="${x.id}" aria-label="Disciplina de ${esc(x.n)}" style="width:auto;max-width:190px"><option value="">Sin disciplina</option>${discOpts(x.disc,false)}</select><button class="btn small ghost" data-act="cdel" data-id="${x.id}">Quitar</button></div>`).join('')}</div></div>`:''}).join('')}
  ${(()=>{const o=S.catalog.filter(x=>!semsCiclo().includes(x.sem)).length;return o?`<small>Hay ${o} asignatura(s) de semestres del otro ciclo. Se mostrarán cuando cambies el ciclo escolar.</small>`:''})()}
  <div class="row"><div class="field"><label for="cs2">Semestre</label><select id="cs2" class="f" style="width:110px">${semOpts()}</select></div><div class="field" style="flex:1"><label for="cn">Nombre de la asignatura</label><input type="text" id="cn"></div><div class="field"><label for="cx">Horas por semana</label><input type="number" id="cx" value="3" min="1" max="10"></div></div>
  <div class="row"><select id="cd" class="f" style="flex:1" aria-label="Disciplina"><option value="">Sin disciplina</option>${(S.disc||[]).filter(d=>!d.esp).map(d=>`<option value="${d.id}">${esc(d.n)}</option>`).join('')}</select></div>
  <button class="btn" data-act="cadd">+ Agregar asignatura</button></div>
  <!--@a--><div class="card"><h3>Especialidades y módulos</h3><small>Solo Dirección puede agregarlos o quitarlos.</small>
  ${S.specs.map(x=>`<div class="stack"><div class="row"><b>${esc(x.n)}</b><button class="btn small ghost" data-act="delE" data-id="${x.id}">Quitar</button></div><div class="list">${S.sm.filter(m=>m.spec===x.id).sort((a,b)=>a.sem-b.sem).map(m=>`<div class="li"><div>${m.sem}° · ${esc(m.n)} <small>${m.h} h</small></div><select class="f mdis" data-id="${m.id}" aria-label="Disciplina de ${esc(m.n)}" style="width:auto;max-width:190px"><option value="">Sin disciplina</option>${discOpts(m.disc,true)}</select><button class="btn small ghost" data-act="delM" data-id="${m.id}">Quitar</button></div>`).join('')}</div></div>`).join('')}
  <div class="row"><div class="field" style="flex:1"><label for="en">Nombre de la nueva especialidad</label><input type="text" id="en"></div><button class="btn" data-act="addE">+ Crear especialidad</button></div>
  <div class="field"><b>Agregar módulo o submódulo</b><small>Elige la especialidad, el semestre, las horas y su disciplina de especialidad.</small><div class="row"><select id="me2" class="f" style="flex:1" aria-label="Especialidad">${S.specs.map(x=>`<option value="${x.id}">${esc(x.n)}</option>`).join('')}</select><select id="ms" class="f" style="width:110px" aria-label="Semestre">${semOpts()}</select><input type="number" id="mh" value="4" min="1" max="20" aria-label="Horas por semana"></div><select id="md" class="f" aria-label="Disciplina de especialidad"><option value="">Elige la disciplina de especialidad</option>${(S.disc||[]).filter(d=>d.esp).map(d=>`<option value="${d.id}">${esc(d.n)}</option>`).join('')}</select><div class="field"><label for="mn">Nombre del módulo o submódulo</label><input type="text" id="mn"></div><button class="btn" data-act="addM">+ Agregar submódulo</button></div></div>
  <!--@p--><div class="card"><h3>Administradores (${S.admins.length})</h3><small>Pueden cambiar todo en tu escuela. Para agregar otro, aprueba su solicitud como administrador.</small><div class="list">${S.admins.map(a=>`<div class="li"><div><b>${esc(a.name)}</b>${a.uid===S.sess?' '+chip('info','Tú'):''}</div>${a.uid===S.sess?'':`<button class="btn small ghost${ui.confirm===a.id?' confirm':''}" data-act="delT" data-t="${a.id}">${ui.confirm===a.id?'¿Seguro?':'Quitar'}</button>`}</div>`).join('')}</div></div>
  <!--@p--><div class="card"><h3>Solicitudes de acceso (${S.requests.length})</h3><small>Cuando alguien crea su cuenta con la clave de tu plantel, aparece aquí. Aprueba solo a personas que conozcas: revisa su nombre y su correo.</small>
  ${S.requests.length?`<div class="list">${S.requests.map(q=>`<div class="li" style="flex-wrap:wrap"><div><b>${esc(q.nombre)}</b><br><small>${esc(q.email)} · ${q.tipo==='administrativo'?'Docente administrativo (ambos turnos)':esc(q.turno)}${q.discipline_id?' · '+esc(discName(q.discipline_id)):''}${q.esp_discipline_id?' · Esp.: '+esc(discName(q.esp_discipline_id)):''}${(q.disciplinas_extra||[]).length?' · +'+q.disciplinas_extra.length+' disciplina(s) más':''}</small></div><div class="row"><button class="btn small primary" data-act="apT" data-id="${q.id}" data-t="${esc(q.turno)}">Aprobar como maestro</button><button class="btn small" data-act="apA" data-id="${q.id}" data-t="${esc(q.turno)}">Aprobar como administrador</button><button class="btn small ghost" data-act="rej" data-id="${q.id}">Rechazar</button></div></div>`).join('')}</div>`:'<small>No hay solicitudes pendientes.</small>'}</div>
  ${asignarHTML()}
  <!--@g-->${groupEditor()}<!--@g--><div class="card"><h3>Grupos (${S.groups.length})</h3><div class="subs">${S.groups.map(g=>`<span class="chip info">${esc(g)} · ${(S.gt[g]||'M')[0]} · ${S.gsem[g]||1}° ${esc(specName(S.gspec[g]))} <button class="btn small ghost" style="min-height:0;padding:0 4px;border:0" data-act="gedit" data-g="${esc(g)}" aria-label="Materias de ${esc(g)}">Materias</button><button class="btn small ghost${ui.confirm==='g:'+g?' confirm':''}" style="min-height:0;padding:0 4px;border:0" data-act="delG" data-g="${esc(g)}" aria-label="Quitar grupo ${esc(g)}">${ui.confirm==='g:'+g?'¿Seguro?':'×'}</button></span>`).join('')}</div>
    <div class="stack"><b>Nuevo grupo</b>
    <div class="field"><label for="ng">Nombre del grupo</label><input type="text" id="ng"></div>
    <div class="row"><div class="field" style="flex:1"><label for="gt">Turno</label><select id="gt" class="f"><option>Matutino</option><option>Vespertino</option></select></div><div class="field" style="flex:1"><label for="gs">Semestre</label><select id="gs" class="f">${semOpts()}</select></div></div>
    <div class="field"><label for="gp">Especialidad</label><select id="gp" class="f"><option value="">Sin especialidad (tronco común)</option>${S.specs.map(x=>`<option value="${x.id}">${esc(x.n)}</option>`).join('')}</select></div>
    <div class="field"><label for="gtt">Tutor (opcional)</label><select id="gtt" class="f"><option value="">Sin tutor</option>${S.teachers.map(t=>`<option value="${t.id}">${esc(t.name)}</option>`).join('')}</select><small>El tutor se elige una sola vez y se queda con el grupo hasta 6° semestre: su hora de Tutoría aparece en cada horario.</small></div>
    <button class="btn primary" data-act="addG">+ Crear este grupo</button></div>
    <div class="stack"><b>Cambio de ciclo escolar</b><small>Sube todos los grupos un semestre (los tutores se quedan con su grupo) y los de 6° se dan de baja. Se borran los horarios y las listas propias para volver a generarlos.</small>
    <button class="btn${ui.confirm==='adv'?' confirm':''}" data-act="advance">${ui.confirm==='adv'?'¿Seguro? Toca otra vez para confirmar':'Avanzar al siguiente ciclo'}</button></div></div>
  `;
}
function vSetup(){const html=vSetupAll(),sub=ui.sub||'e',parts=html.split('<!--@'),head=parts.shift();
  const T=[['e','1 · Escuela','Nombre, <b class="k">logo</b>, <b class="k">ciclo escolar</b> y <b class="k">horas</b> de entrada y receso.'],['a','2 · Asignaturas','Crea las <b class="k">disciplinas</b>, las <b class="k">asignaturas</b> de cada semestre y las <b class="k">especialidades</b> con sus <b class="k">módulos</b>.'],['g','3 · Grupos','Crea los <b class="k">grupos</b>, elige su <b class="k">tutor</b> y ajusta sus asignaturas con el botón <b class="k">Materias y tutor del grupo</b>.'],['p','4 · Maestros','<b class="k">Aprueba</b> las solicitudes, indica qué da cada maestro y fija sus <b class="k">horas</b>.'],['n','5 · Asignar','<b class="k">Opcional:</b> fija a quién quieres en ciertas materias o módulos. Lo que no fijes lo reparte la app solo.'],['x','6 · Generar','Cuando todo esté listo, <b class="k">genera</b> el horario equitativo.']];
  const cur=T.find(x=>x[0]===sub)||T[0];
  const IC={e:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 21h18M5 21V9l7-5 7 5v12M9 21v-6h6v6"/></svg>',a:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h5v16H4zM9 4h5v16H9zM15 6l4.5-1 3 14-4.5 1z"/></svg>',g:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M3 20c0-3.5 2.5-6 6-6s6 2.5 6 6M15 14.5c3 0 6 2 6 5.5"/></svg>',p:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="7" r="3.5"/><path d="M5 21c0-4 3-7 7-7s7 3 7 7"/></svg>',n:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>',x:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>'},idx=T.findIndex(x=>x[0]===cur[0]);
  return `<div class="wizhead"><b>Configurar tu escuela</b><small>Sigue los pasos en orden, del 1 al 6. Toca un paso para abrirlo.</small><div class="wizbar"><i style="width:${(idx+1)/T.length*100}%"></i></div></div><div class="seg wiz">${T.map(x=>`<button class="btn${sub===x[0]?' on':''}" data-act="sub" data-v="${x[0]}"><span class="wi">${IC[x[0]]}</span><span>${x[1]}</span></button>`).join('')}</div><div class="card here"><b>Paso ${idx+1} de ${T.length}: ${cur[1].replace(/^\d · /,'')}</b><small>${cur[2]}</small></div>`+(sub==='x'?head:(ui.msg?`<div class="msg${ui.msg.ok?'':' bad'}">${esc(ui.msg.t)}</div>`:'')+parts.filter(x=>x[0]===sub).map(x=>x.slice(4)).join(''))};
const PRINT_CSS='@page{size:letter;margin:12mm}body{font:11px Arial,sans-serif;margin:0}section{page-break-after:always;text-align:center}section:last-child{page-break-after:auto}.hd{display:flex;align-items:center;gap:10px;text-align:left}.hd img{height:50px}h1{font-size:15px;margin:8px 0 2px}h2{font-size:14px;margin:2px 0}table{width:100%;border-collapse:collapse;margin-top:8px}tr{height:34px}th,td{border:1px solid #000;padding:4px;font-size:9px}td.h{white-space:nowrap}td.rc{font-weight:700;letter-spacing:6px;font-size:12px}td.a{text-align:center}.sg{display:flex;justify-content:space-around;margin-top:60px}.sg div{border-top:1px solid #000;padding-top:4px;width:30%}';
function openPrint(title,pages){
  const w=window.open('','_blank');if(!w){toast('Permite las ventanas emergentes para generar el PDF.');return}
  w.document.write(`<!doctype html><meta charset="utf-8"><title>${esc(title)}</title><style>${PRINT_CSS}</style>${pages}`);
  w.document.close();setTimeout(()=>w.print(),500)}
/* Horario del docente en PDF: materia y grupo en cada hora */
function printTeacher(id){
  const t=S.teachers.find(x=>x.id===id);if(!t)return;
  const per=(perSaved()||perAuto()).toUpperCase(),ps=visFor(t),sum={},rows=[];
  S.schedule.filter(e=>e.t===id).forEach(e=>{const k=e.s+'|'+e.g;(sum[k]=sum[k]||{s:e.s,g:e.g,h:0}).h++});
  const L=Object.values(sum).sort((a,b)=>a.g.localeCompare(b.g)||a.s.localeCompare(b.s));
  ps.forEach(p=>{rows.push({p});if(isRecAfter(p))rows.push({rec:RC(p)})});
  let body='';
  for(let i=0;i<Math.max(rows.length,L.length);i++){
    const r=rows[i],x=L[i],sc=x?`<td class="a">${esc(x.s)}</td><td>${esc(x.g)}</td><td>${x.h}</td>`:'<td></td><td></td><td></td>';
    if(!r)body+=`<tr><td></td><td></td><td></td><td></td><td></td><td></td>${sc}</tr>`;
    else if(r.rec)body+=`<tr><td class="h">${esc(r.rec).replace('–','<br>')}</td><td colspan="5" class="rc">R E C E S O</td>${sc}</tr>`;
    else body+=`<tr><td class="h">${TIMES[r.p]}<br>${ENDS[r.p]}</td>${DAYS.map((_,d)=>{const e=tat(id,d,r.p);return `<td>${e?esc(e.s)+'<br><b>'+esc(e.g)+'</b>':''}</td>`}).join('')}${sc}</tr>`}
  const tut=S.groups.filter(g=>S.gtutor[g]===id);
  openPrint('Horario de '+t.name,`<section><div class="hd">${S.logo?`<img src="${S.logo}">`:''}<div><b>${esc(S.school)}</b><br>${esc(S.cct||'')}</div></div><h1>HORARIO DEL DOCENTE</h1><h2>${esc(t.name).toUpperCase()}</h2><p>PERIODO: <b>${esc(per)}</b> &nbsp;&nbsp; HORAS A LA SEMANA: <b>${L.reduce((n,x)=>n+x.h,0)}</b>${tut.length?`<br>TUTOR(A) DEL GRUPO: <b>${tut.map(esc).join(', ')}</b>`:''}</p><table><tr><th>HORA</th>${DAYS_FULL.map(x=>`<th>${x.toUpperCase()}</th>`).join('')}<th>ASIGNATURA</th><th>GRUPO</th><th>HR</th></tr>${body}</table><div class="sg"><div>Firma del docente</div><div>Dirección del Plantel</div></div></section>`)}
const semsCiclo=()=>S.ciclo==='par'?[2,4,6]:[1,3,5];
const semOpts=()=>(S.ciclo==='par'?[2,4,6]:[1,3,5]).map(n=>`<option value="${n}">${n}°</option>`).join('');
function perAuto(){const d=new Date(),y=d.getFullYear(),m=d.getMonth();
  if(S.ciclo==='par'){const a=m>=7?y+1:y;return 'Febrero '+a+' - Junio '+a}
  const a=m===0?y-1:y;return 'Agosto '+a+' - Enero '+(a+1)}
const perSaved=()=>S.ciclo==='par'?(CFG.perP||''):(CFG.perI||CFG.periodo||'');
function groupEditor(){
  const g=ui.gedit;if(!g||!S.groups.includes(g))return '';
  const own=S.gsub[g]||[],L=rankSubs(S,g,own.length?own:baseFor(S,g)),tut=S.gtutor[g];
  return `<div class="card hero ed"><div class="row"><h3>Materias y tutor de ${esc(g)}</h3><button class="btn small ghost" data-act="gclose">Cerrar</button></div>
  <small>${own.length?'Este grupo tiene su propia lista.':'Ahora usa la lista base de su semestre. Agrega una asignatura o toca "Personalizar" para editarla.'}</small>
  <div class="field"><label for="gtu">Tutor del grupo (opcional)</label><select id="gtu" class="f"><option value="">Sin tutor</option>${S.teachers.map(t=>`<option value="${t.id}"${tut===t.id?' selected':''}>${esc(t.name)}</option>`).join('')}</select><small>Con tutor, la hora de Tutoría (1 h) se agrega sola con su nombre.</small></div>
  <div class="list">${L.map(x=>`<div class="li"><div>${esc(x.n)} <small>${x.h} h</small></div>${x.id?`<button class="btn small ghost" data-act="gsdel" data-id="${x.id}">Quitar</button>`:''}</div>`).join('')}</div>
  ${own.length?'':'<button class="btn" data-act="gcust">Personalizar esta lista</button>'}
  <div class="row"><div class="field" style="flex:1"><label for="gsn">Nombre de la nueva asignatura</label><input type="text" id="gsn"></div><div class="field"><label for="gsh">Horas</label><input type="number" id="gsh" value="3" min="1" max="10"></div><button class="btn" data-act="gsadd">+ Agregar a este grupo</button></div>
  ${own.length?'<button class="btn small ghost" data-act="grst">Volver a la lista base</button>':''}</div>`;
}
async function ensureOwn(g){if((S.gsub[g]||[]).length)return;const rows=baseFor(S,g).map(x=>({school_id:S.prof.school_id,grupo:g,nombre:x.n,horas:x.h})).filter((r,i,a)=>a.findIndex(y=>y.nombre===r.nombre)===i);if(rows.length)await sb.from('group_subjects').insert(rows)}
function hoursEditor(){
  const t=S.teachers.find(x=>x.id===ui.hedit);if(!t)return '';
  return `<div class="card hero ed"><div class="row"><h3>Datos de ${esc(t.name)}</h3><button class="btn small ghost" data-act="hclose">Cerrar</button></div>
  <small>Elige qué da este maestro (<b class="k">materias</b>, <b class="k">especialidad</b> o ambas) y fija su <b class="k">nombramiento</b> y máximo de horas. Planify no pasará de ese límite al generar el horario (suma las horas extra que autorices).</small>
  <div class="stepbox" id="hdw"><small class="need">Marca <b>todas</b> las disciplinas que da este maestro. Es <b>obligatorio</b> elegir al menos una asignatura o una especialidad.</small>
  <div class="field"><label>Disciplinas de <b class="k">materias</b></label><div class="checks">${(S.disc||[]).filter(d=>!d.esp).map(d=>`<label class="chk"><input type="checkbox" class="hdc" data-esp="0" value="${d.id}"${tKind(t,false).includes(d.id)?' checked':''}> ${esc(d.n)}</label>`).join('')||'<small>Aún no hay disciplinas de materias. Créalas en el paso 2.</small>'}</div></div>
  <div class="field"><label><b class="k">Especialidades</b> (módulos)</label><div class="checks">${(S.disc||[]).filter(d=>d.esp).map(d=>`<label class="chk"><input type="checkbox" class="hdc" data-esp="1" value="${d.id}"${tKind(t,true).includes(d.id)?' checked':''}> ${esc(d.n)}</label>`).join('')||'<small>Aún no hay disciplinas de especialidad. Créalas en el paso 2.</small>'}</div></div></div>
  <div class="field"><label for="htp">Tipo de maestro</label><select id="htp" class="f"><option value="docente"${t.adm?'':' selected'}>Docente (varios grupos)</option><option value="administrativo"${t.adm?' selected':''}>Docente administrativo (un solo grupo, ambos turnos)</option></select></div>
  <details class="card"><summary>Normativa DGETI (consulta)</summary><ul><li>Medio tiempo: <b>20 h</b> por semana.</li><li>Tres cuartos de tiempo: <b>30 h</b>.</li><li>Tiempo completo: <b>40 h</b>.</li><li>Por horas de asignatura: las horas dependen de las asignaturas que tenga el maestro.</li><li>Más horas: se dan a juicio de la Dirección, con presupuesto y necesidad académica. En Planify son las <b>horas extra</b> que autorizas.</li></ul><small>Resumen de lo que pude consultar de las Normas de la DGETI. No es asesoría legal.</small></details>
  <div class="field"><label for="hn">Nombramiento</label><select id="hn" class="f"><option value="">Sin definir (sin límite)</option>${[['medio','Medio tiempo · 20 h'],['tres','Tres cuartos de tiempo · 30 h'],['tc','Tiempo completo · 40 h'],['asig','Por horas de asignatura']].map(([v,l])=>`<option value="${v}"${t.nomb===v?' selected':''}>${l}</option>`).join('')}</select></div>
  <div class="row"><div class="field" style="flex:1"><label for="hb">Horas semanales de nombramiento</label><input type="number" id="hb" min="1" max="60" value="${t.base||''}"></div><div class="field" style="flex:1"><label for="hm">Máximo frente a grupo (opcional)</label><input type="number" id="hm" min="1" max="60" value="${t.maxf||''}"></div></div>
  <div class="field"><label for="he">Horas extra autorizadas</label><input type="number" id="he" min="0" max="20" value="${t.exa||0}"><small>${t.exs?'El maestro solicitó +'+t.exs+' h.':'El maestro no ha solicitado horas extra.'}</small></div>
  <button class="btn primary" data-act="hsave">Guardar</button></div>`;
}
document.addEventListener('change',ev=>{if(ev.target.id==='hn'){const m={medio:20,tres:30,tc:40}[ev.target.value],hb=document.getElementById('hb');if(m&&hb)hb.value=m}});
function normasCard(){return `<details class="card"><summary>Normas DGETI sobre horas del personal docente (consulta)</summary>
<small>Resumen informativo de las <i>Normas que regulan las condiciones específicas de trabajo del personal docente de la DGETI</i> (1984), solo en lo que se relaciona con horas. No es asesoría legal: confirma siempre el texto vigente con Recursos Humanos o tu representación sindical.</small>
<ul>
<li><b>Profesores de carrera</b> (art. 14): nombramientos de <b>20, 30 o 40 horas semana-mes</b>. Medio tiempo 20 h, tres cuartos de tiempo 30 h y tiempo completo 40 h.</li>
<li><b>Jornada</b> (art. 85): se fija de acuerdo con las necesidades del plantel.</li>
<li><b>Más horas</b> (art. 76 de las Normas y art. 69 del Reglamento de Promoción): el incremento de horas de carrera, de medio tiempo a tres cuartos o de tres cuartos a tiempo completo dentro de la misma categoría, se hace a juicio de la Dirección del plantel, con partida presupuestal y necesidad académica. Por eso en Planify el maestro <b>solicita</b> horas extra y Dirección las <b>autoriza</b>.</li>
<li><b>Límites de docencia frente a grupo:</b> en los textos consultados aparecen límites distintos según categoría y nivel. Por eso Planify no impone un número: Dirección fija el <b>máximo frente a grupo</b> de cada maestro.</li>
<li><b>Horas de asignatura</b> (art. 86): revisa el texto oficial. En Planify captura sus horas semanales con el nombramiento "Por horas de asignatura".</li>
</ul>
<small>Fuentes: <a href="http://cbtis174.edu.mx/img/doc/Normas_que_Regulan_las_Condiciones_Especficas_del_Personal_Docente_de_la_DGETI.pdf" target="_blank" rel="noopener noreferrer">texto de las Normas (PDF)</a> · <a href="http://uemstis.sep.gob.mx/index.php/normateca/104-categoria-leyesreglamentos/148-recursos-humanos" target="_blank" rel="noopener noreferrer">Normateca de la UEMSTIS</a>.</small></details>`}

/* ============================================================================
   12. ASIGNACIÓN DE MAESTROS
   Disciplinas, quién puede dar qué, plazo para que los maestros elijan grupo, sugerencias, horas por cubrir y carga de cada maestro.
   ============================================================================ */
const eligibleTurno=(t,g)=>{const gt=S.gt[g];return (!gt||!t.turno||t.turno==='Ambos'||t.turno===gt)};
function effA(){const m={};S.schedule.forEach(e=>{if(e.s==='Tutoría')return;const k=e.g+'|'+e.s;(m[k]=m[k]||{g:e.g,s:e.s,t:e.t,h:0}).h++});const o=Object.values(m);(S.assign||[]).forEach(a=>{if(!m[a.g+'|'+a.s])o.push(a)});return o}
const loadOf=tid=>effA().filter(a=>a.t===tid).reduce((n,a)=>n+a.h,0)+S.groups.filter(g=>S.gtutor[g]===tid).length;
const tIds=t=>[...new Set([t.disc,t.esp,...(t.extra||[])].filter(Boolean))];
const tKind=(t,esp)=>tIds(t).filter(id=>{const d=(S.disc||[]).find(x=>x.id===id);return d?!!d.esp===esp:(esp?id===t.esp:id!==t.esp)});
const givesKind=(t,d)=>{const L=tKind(t,d.kind==='esp');return d.disc?L.includes(d.disc):L.length>0};
const admChip=t=>(t.adm?chip('warn','Administrativo: 1 grupo')+' ':'');
const discChips=t=>admChip(t)+tKind(t,false).map(i=>chip('info',discName(i))).join(' ')+' '+tKind(t,true).map(i=>chip('ok','Esp.: '+discName(i))).join(' ');
function demandsFor(){const out=[];
  for(const g of S.groups){const sem=S.gsem[g],sp=S.gspec[g];
    for(const x of subsFor(S,g)){if(x.n==='Tutoría'||!(x.h>0))continue;
      const m=S.sm.find(q=>q.n===x.n&&q.sem===sem&&q.spec&&q.spec===sp)||S.sm.find(q=>q.n===x.n&&q.spec&&q.spec===sp);
      if(m){out.push({g,s:x.n,h:x.h,kind:'esp',disc:m.disc||null,sem});continue}
      const c=S.catalog.find(q=>q.n===x.n&&q.sem===sem)||S.catalog.find(q=>q.n===x.n);
      out.push({g,s:x.n,h:x.h,kind:'mat',disc:c&&c.disc||null,sem})}}
  return out}
/* Regla: 1) maestros que dan SOLO esa disciplina; 2) maestros que dan materias y especialidad
   (los módulos se reparten primero, así su otra materia solo recibe lo que sobre);
   3) si nadie cabe dentro de su tope, queda "por cubrir" y Dirección decide. */
function suggestAssign(){
  const have=new Set((S.assign||[]).map(a=>a.g+'|'+a.s)),load={};
  S.teachers.forEach(t=>{load[t.id]=loadOf(t.id)});
  const todo=demandsFor().filter(d=>!have.has(d.g+'|'+d.s)).sort((a,b)=>(a.kind==='esp'?0:1)-(b.kind==='esp'?0:1)||b.h-a.h);
  const rows=[],missing=[];
  for(const d of todo){
    const fits=t=>!capOf(t)||load[t.id]+d.h<=capOf(t),solo=t=>d.kind==='esp'?!tKind(t,false).length:!tKind(t,true).length;
    const el=S.teachers.filter(t=>eligibleTurno(t,d.g)&&givesKind(t,d)&&fits(t));
    let pool=el.filter(solo);if(!pool.length)pool=el;
    if(!pool.length){missing.push(d);continue}
    pool.sort((a,b)=>load[a.id]/(capOf(a)||40)-load[b.id]/(capOf(b)||40));
    const ch=pool[0];load[ch.id]+=d.h;rows.push({g:d.g,s:d.s,t:ch.id,h:d.h})}
  return {rows,missing}}
function porCubrir(){const have=new Set((S.assign||[]).map(a=>a.g+'|'+a.s)),res={};
  for(const d of demandsFor()){if(have.has(d.g+'|'+d.s))continue;const k=d.kind+':'+(d.disc||'');const r=res[k]=res[k]||{kind:d.kind,disc:d.disc,h:0,n:0};r.h+=d.h;r.n++}
  return Object.values(res).map(r=>{let free=0,nocap=false,any=false;S.teachers.forEach(t=>{if(!givesKind(t,r))return;any=true;const c=capOf(t);if(!c)nocap=true;else free+=Math.max(0,c-loadOf(t.id))});return {...r,any,free:nocap?null:free}})}
const discOpts=(sel,esp)=>(S.disc||[]).filter(d=>!!d.esp===esp).map(d=>`<option value="${d.id}"${sel===d.id?' selected':''}>${esc(d.n)}</option>`).join('');
function teacherOptions(d,cur){
  const el=S.teachers.filter(t=>(eligibleTurno(t,d.g)||t.id===cur));
  const lab=t=>{const c=capOf(t),l=loadOf(t.id),over=c&&l+(cur===t.id?0:d.h)>c;return esc(t.name)+' ('+l+'/'+(c||'sin tope')+' h)'+(over?' · rebasa tope':'')};
  const lock=t=>t.adm&&(S.assign||[]).some(a=>a.t===t.id&&a.g!==d.g);
  const opt=t=>`<option value="${t.id}"${cur===t.id?' selected':''}${lock(t)?' disabled':''}>${lab(t)}${t.adm?lock(t)?' · administrativo, ya tiene su grupo':' · administrativo (1 solo grupo)':''}</option>`;
  const a=el.filter(t=>givesKind(t,d)),b=el.filter(t=>!givesKind(t,d));
  return '<option value="">— Automático —</option>'+(a.length?`<optgroup label="Misma disciplina">${a.map(opt).join('')}</optgroup>`:'')+(b.length?`<optgroup label="Otra disciplina (decide Dirección)">${b.map(opt).join('')}</optgroup>`:'')}
/* Plazo para elegir grupos: Dirección define cuántos DÍAS tienen los maestros. Al terminar ya no
   pueden cambiar su elección (también lo exige la base de datos) y a Dirección le sale una
   alerta para que genere los horarios. */
function elecPhase(){const e=S.elec||{},n=Date.now();if(!e.ini||!e.fin||n<e.ini)return 'none';return n>=e.fin?'ended':'open'}
function genPendiente(){const e=S.elec||{};return elecPhase()==='ended'&&(!e.gen||e.gen<e.fin)}
function elecLeft(){const ms=Math.max(0,S.elec.fin-Date.now()),d=Math.floor(ms/864e5),h=Math.floor(ms%864e5/36e5),m=Math.floor(ms%36e5/6e4);return d?d+' día(s) y '+h+' h':(h?h+' h y '+m+' min':m+' min')}
const fmtFecha=ts=>new Intl.DateTimeFormat('es-MX',{timeZone:TZ,day:'numeric',month:'long',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(ts));
const plzDias=()=>{const e=S.elec||{};return e.ini&&e.fin?Math.max(1,Math.round((e.fin-e.ini)/864e5)):5};
function plazoAlert(){
  if(!isAdmin()||!genPendiente())return '';
  return `<div class="card alert" role="alert"><div class="row"><h3>Terminó el plazo para elegir grupos</h3>${chip('bad','Genera el horario')}</div>
    <small>Los maestros ya no pueden cambiar su elección. Genera los horarios ahora para que se respeten sus grupos.</small>
    <div class="row"><button class="btn primary" data-act="goto" data-tab="setup" data-sub="x">Ir a generar el horario</button></div></div>`}
function plazoCard(){
  const ph=elecPhase(),e=S.elec,tot=S.teachers.length,done=new Set((S.assign||[]).filter(a=>a.by).map(a=>a.t)).size;
  const est=ph==='open'?`<div class="msg">Plazo abierto hasta el <b>${fmtFecha(e.fin)}</b>. Quedan ${elecLeft()}.</div>`:ph==='ended'?`<div class="msg bad">El plazo terminó el <b>${fmtFecha(e.fin)}</b>. Los maestros ya no pueden cambiar su elección.${genPendiente()?' Genera el horario.':''}</div>`:'<div class="msg bad">El plazo está cerrado: los maestros todavía no pueden elegir grupo.</div>';
  return `<div class="card" id="plazo"><h3>Plazo para que los maestros elijan grupo</h3>
  <small>Escribe cuántos <b class="k">días</b> tendrán los maestros para elegir los grupos donde quieren dar clase. Al terminar el plazo ya no podrán cambiar su elección y te avisaremos para que generes los horarios.</small>${est}
  <div class="field"><label for="plz">Días de plazo</label><input type="number" id="plz" min="1" max="60" value="${plzDias()}"></div>
  <div class="row"><button class="btn primary" data-act="plzOpen">${ph==='open'?'Reiniciar el plazo desde hoy':'Abrir el plazo ahora'}</button>${ph==='open'?'<button class="btn" data-act="plzClose">Cerrar el plazo ya</button>':''}</div>
  <small>Han elegido grupo ${done} de ${tot} maestro(s). Lo que elige cada maestro lo respeta el generador y no se cambia desde Asignar.</small></div>`}
function asignarHTML(){
  const dem=demandsFor(),cub=porCubrir(),cnt=dem.filter(d=>!(S.assign||[]).some(a=>a.g===d.g&&a.s===d.s)).length;
  const cubHTML=cub.length?cub.map(r=>{const nm=r.disc?discName(r.disc):(r.kind==='esp'?'Módulos sin disciplina':'Asignaturas sin disciplina'),falta=r.free!==null&&r.free<r.h;
    return `<div class="li"><div><b>${esc(nm)}</b><br><small>${r.n} materia(s) · <b class="k">${r.h} h</b> en automático · capacidad libre de sus maestros: ${r.free===null?'sin tope':r.free+' h'}${r.any?'':' · <b class="k">ningún maestro la da</b>'}</small></div>${falta||!r.any?chip('bad','Faltan '+(r.free===null?r.h:Math.max(0,r.h-r.free))+' h'):chip('ok','Alcanza')}</div>`}).join(''):'<small>Todas las materias y módulos tienen maestro fijo.</small>';
  const maest=S.teachers.map(t=>{const l=loadOf(t.id),c=capOf(t);return `<div class="li" style="flex-wrap:wrap"><div style="flex:1 1 100%"><b>${esc(t.name)}</b><div class="chips">${discChips(t)}</div><div class="bar"><i style="width:${c?Math.min(100,l/c*100):Math.min(100,l/40*100)}%"></i></div></div><div class="row" style="width:100%"><span class="mono">${l}${c?' / '+c:''} h</span><button class="btn small" data-act="hedit" data-id="${t.id}">Modificar horas</button></div></div>`}).join('')||'<small>Aún no hay maestros aprobados.</small>';
  const grp=[...S.groups].sort().map(g=>{const L=dem.filter(d=>d.g===g),pend=L.filter(d=>!(S.assign||[]).some(a=>a.g===g&&a.s===d.s)).length;
    return `<details class="card"${ui.asgG===g?' open':''}><summary><b>${esc(g)}</b> · ${S.gsem[g]}° · ${esc(S.gt[g]||'Matutino')} ${pend?chip('info',pend+' en automático'):chip('ok','Todo fijo')}</summary>
    <div class="list">${L.map(d=>{const a=(S.assign||[]).find(x=>x.g===g&&x.s===d.s);return `<div class="li" style="flex-wrap:wrap"><div style="flex:1;min-width:150px"><b>${esc(d.s)}</b><br><small>${d.h} h · ${d.disc?esc(discName(d.disc)):'sin disciplina'}${d.kind==='esp'?' · módulo':''}</small>${a&&a.by?'<br><small><b class="k">Elegido por el maestro</b></small>':''}</div><select class="f asg" data-g="${esc(g)}" data-s="${esc(d.s)}" data-h="${d.h}" aria-label="Maestro de ${esc(d.s)} en ${esc(g)}" style="max-width:260px"${a&&a.by?' disabled':''}>${teacherOptions(d,a&&a.t)}</select></div>`}).join('')||'<small>Este grupo no tiene asignaturas.</small>'}</div></details>`}).join('');
  return `${ui.hedit?'<!--@n-->'+hoursEditor():''}<!--@n-->${plazoCard()}<!--@n--><div class="card"><h3>Asignar maestros (opcional)</h3><small>Al generar el horario, la app reparte <b class="k">sola</b> cada materia y módulo según la <b class="k">disciplina</b> de cada maestro, su <b class="k">turno</b> y sus <b class="k">horas de servicio</b>. Aquí solo fijas a mano a quién quieres en algunas materias; lo demás queda en automático.</small>
  <button class="btn primary" data-act="asgSuggest">Fijar sugerencias (${cnt} en automático)</button>
  <button class="btn ghost${ui.confirm==='asgClear'?' confirm':''}" data-act="asgClear">${ui.confirm==='asgClear'?'¿Seguro? Se quitan todas':'Quitar todas las asignaciones'}</button></div>
  <!--@n--><div class="card"><h3>Horas sin maestro fijo (las reparte la app)</h3><div class="list">${cubHTML}</div></div>
  <!--@n--><div class="card"><h3>Carga de cada maestro</h3><small>Horas asignadas + 1 h de Tutoría por grupo que tutorea, contra su tope.</small><div class="list">${maest}</div></div>
  <!--@n--><div class="card"><h3>Materias y módulos por grupo</h3><small>Opcional: abre un grupo y <b class="k">elige el maestro</b> de las materias que quieras fijar; las demás las reparte la app. Si pasa de su tope, autoriza horas extra en Maestros › Editar.</small>${grp||'<small>Primero crea los grupos (paso 3).</small>'}</div>`}
const discName=id=>((S.disc||[]).find(d=>d.id===id)||{}).n||'';
const specName=id=>(S.specs.find(x=>x.id===id)||{n:''}).n;
const allNames=()=>[...S.subjects.map(x=>x.n),...S.catalog.map(x=>x.n),...S.sm.map(m=>m.n),...Object.values(S.gsub).flat().map(x=>x.n)].filter((v,i,a)=>v!=='Tutoría'&&a.indexOf(v)===i);

/* ============================================================================
   13. PANTALLA GENERAL, TARJETAS Y NAVEGACIÓN
   Dibujo de la pantalla, botones de palabras clave con pantalla completa, pestañas de abajo y logos de arriba.
   ============================================================================ */
const ICONS={me:'<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/></svg>',
 school:'<svg viewBox="0 0 24 24"><path d="M3 10l9-6 9 6"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/></svg>',
 table:'<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 4v16"/></svg>',
 setup:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/></svg>'};
function vTop(){
  const u=U();
  return `<div class="row userbar">${u?`<small>${esc(u.name)}</small><button class="btn small ghost" data-act="logout">Cerrar sesión</button>`:''}</div>`;
}
function renderMain(){
  $('#top').innerHTML=vTop();
  const u=U();
  if(!u){$('#clock').innerHTML='';$('#alert').innerHTML='';$('#nav').innerHTML='';$('#nav').style.display='none';$('#main').innerHTML=vLogin();return}
  $('#nav').style.display='';
  const tabs=isAdmin()?[['school','En vivo'],['table','Horarios'],['setup','Configurar']]:[['me','Mi día']];
  if(!tabs.find(x=>x[0]===ui.tab))ui.tab=tabs[0][0];
  $('#clock').innerHTML=vClock();$('#alert').innerHTML=vAlert();
  $('#main').innerHTML={me:vMe,school:vSchool,table:vTable,setup:vSetup}[ui.tab]();
  const n=offers().filter(o=>o.t===meId()).length;
  $('#nav').style.gridTemplateColumns=`repeat(${tabs.length},1fr)`;
  $('#nav').innerHTML=tabs.map(([k,l])=>`<button class="${ui.tab===k?'on':''}" data-tab="${k}">${ICONS[k]}<span>${l}</span>${k==='me'&&n?`<i class="badge">${n}</i>`:''}${k==='setup'&&S.requests.length?`<i class="badge">${S.requests.length}</i>`:''}</button>`).join('');
  notifyNew();
}
/* Dibuja la pantalla completa. El orden importa:
   1) guarda lo escrito en el acceso, 2) arma la vista de la pestaña, 3) restaura lo escrito,
   4) marca errores, 5) convierte las tarjetas en botones (o muestra una en grande),
   6) mejora contraseñas y 7) dibuja los logos. */
function render(){
  if(!U())AUTHF.forEach(id=>{const e=document.getElementById(id);if(e)ui.form[id]=e.value});
  renderMain();
  if(U())ui.form={};else AUTHF.forEach(id=>{const e=document.getElementById(id);if(e&&ui.form[id]!=null)e.value=ui.form[id]});
  const sr=document.getElementById('search');if(sr)sr.hidden=!U();
  if(ui.errs){fieldErrors(ui.errs);ui.errs=null}
  layoutCards();enhance();drawFoot();
}
/* Cada tarjeta con título se muestra como un BOTÓN (palabra clave). Al tocarlo se abre una
   pantalla que ocupa todo el ancho con TODO lo de ese tema, y un botón "Salir" regresa a la
   misma pestaña y paso donde estabas. Los botones de abajo siempre quedan visibles. */
const tabSub=()=>ui.tab==='setup'?(ui.sub||'e'):'';
const normTitle=t=>String(t).toLowerCase().replace(/\([^)]*\)/g,'').replace(/\s*[·:].*$/,'').replace(/\s+/g,' ').trim();
const isTileCard=c=>c.classList.contains('card')&&c.tagName!=='DETAILS'&&!c.matches('.alert,.here,.login,.ed,[data-inline]')&&!!c.firstElementChild&&/^H[23]$/.test(c.firstElementChild.tagName);
const cardKey=c=>ui.tab+'|'+tabSub()+'|'+(c.id||normTitle(c.firstElementChild.textContent));
function mkTile(key,title,hint){
  const b=document.createElement('button');b.type='button';b.className='tile';b.dataset.tile=key;
  b.innerHTML='<span class="tile-t">'+title+'</span>'+(hint?'<small class="tile-d">'+esc(hint)+'</small>':'')+'<span class="tile-go" aria-hidden="true">Abrir<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></span>';
  return b}
function layoutCards(){
  const main=document.getElementById('main');if(!main)return;
  const cards=[...main.children].filter(isTileCard);
  if(ui.detail){
    const c=cards.find(x=>cardKey(x)===ui.detail);
    if(c){
      const h=c.firstElementChild,title=h.innerHTML;h.remove();
      const bar=document.createElement('div');bar.className='detailbar';
      bar.innerHTML='<button type="button" class="btn" data-act="detailexit"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>Salir</button><h2>'+title+'</h2>';
      const keep=[...main.children].filter(x=>x.matches('.ed,.msg'));
      c.classList.add('detail');
      main.replaceChildren(bar,...keep,c);
      return}
    ui.detail=null}
  ui.stash={};
  if(cards.length<2)return;
  cards.forEach(c=>{
    const k=cardKey(c),sm=c.querySelector(':scope > small'),t=sm?sm.textContent.replace(/\s+/g,' ').trim():'';
    ui.stash[k]=c;
    c.replaceWith(mkTile(k,c.firstElementChild.innerHTML,t.length>150?t.slice(0,147)+'…':t))})}
function closeDetail(){if(!ui.detail)return;ui.detail=null;render();window.scrollTo(0,ui.back||0)}
function openFor(id){for(const k in (ui.stash||{})){const c=ui.stash[k];if(c.id===id||c.querySelector('[id="'+id+'"]')){ui.detail=k;return true}}return false}
document.addEventListener('click',ev=>{
  const t=ev.target.closest('[data-tile]');
  if(t){ev.stopPropagation();ui.back=window.scrollY;ui.detail=t.dataset.tile;render();window.scrollTo(0,0);return}
  if(ev.target.closest('[data-act="detailexit"]')){ev.stopPropagation();closeDetail()}
},true);
document.addEventListener('keydown',ev=>{if(ev.key==='Escape'&&ui.detail&&!/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName))closeDetail()});
/* Ir a una pestaña, paso, campo o tarjeta (lo usan el buscador y los botones de ayuda) */
function go(d){
  ui.tab=d.tab;if(d.sub)ui.sub=d.sub;ui.msg=null;ui.detail=null;render();window.scrollTo(0,0);
  setTimeout(()=>{
    const id=d.focus||d.scroll;if(!id)return;
    if(!document.getElementById(id)&&openFor(id)){render();window.scrollTo(0,0)}
    const f=d.focus&&document.getElementById(d.focus);if(f)f.focus();
    const sc=d.scroll&&document.getElementById(d.scroll);if(sc)sc.scrollIntoView({behavior:'smooth'})},60)}
const card=(h,t,btn)=>`<div class="card" data-inline="1"><h3>${h}</h3><small>${t}</small>${btn}</div>`;
function drawFoot(){const f=document.getElementById('brandbar');if(!f)return;
  const out=!U(),pub=ui.pub,typed=!!ui.pubQ;
  const nm=out&&typed?(pub?pub.nombre:''):(S.school||'');
  const lg=out&&typed?(pub?pub.logo_url:''):(S.logoUrl||S.logo||'');
  f.innerHTML='<div class="bb-l"><img src="planify-logo.png" alt="Planify"></div>'+((nm||lg)?'<div class="bb-r">'+(lg?'<img src="'+esc(lg)+'" alt="Logo de '+esc(nm||'la escuela')+'">':'')+(nm?'<span>'+esc(nm)+'</span>':'')+'</div>':'')}

/* ============================================================================
   14. BUSCADOR
   Buscador de la parte de arriba: lleva directo a cada opción.
   ============================================================================ */
const norm=t=>String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
function entries(){return (isAdmin()?[
 ['','Generar horario equitativo','generar horario reparto crear armar','setup','x'],
 ['','Crear un grupo','grupo nuevo agregar salon crear','setup','g','ng'],
 ['','Elegir o cambiar el tutor de un grupo','tutor tutoria grupo cambiar','setup','g'],
 ['','Agregar asignaturas por semestre','asignatura materia semestre agregar','setup','a','cn'],
 ['','Crear una especialidad o submódulo','especialidad submodulo modulo carrera','setup','a','en'],
 ['','Cambiar hora de entrada, duración o receso','receso hora entrada jornada descanso duracion','setup','e','hi-M'],
 ['','Definir el plazo para que los maestros elijan grupo','plazo dias elegir grupo abrir cerrar maestros periodo','setup','n','plz'],
 ['','Subir el logo de la escuela','logo imagen escuela nombre','setup','e'],
 ['','Avanzar al siguiente ciclo escolar','ciclo semestre avanzar siguiente agosto febrero','setup','g'],
 ['','Aprobar solicitudes de acceso','solicitud aprobar acceso maestros nuevos autorizar','setup','p'],
 ['','Agregar o quitar administradores','administrador admin quitar agregar','setup','p'],
 ['','Editar nombramiento y horas de un maestro','horas nombramiento 20 30 40 tiempo completo medio extra maestro','setup','p'],
 ['','Imprimir horarios en PDF','pdf imprimir horario salon descargar','table'],
 ['','Ver el horario de un grupo o maestro','horario grupo maestro consultar ver','table'],
 ['','Ver qué grupos tienen maestro ahora','ahora en vivo sin maestro cobertura','school'],
 ['','Activar verificación en dos pasos','seguridad dos pasos 2fa contrasena autenticacion','setup','e','mfa-card']
 ]:[
 ['','Ver mi día y qué sigue','mi dia siguiente clase hoy','me'],
 ['','Ver mis materias y grupos asignados','materias grupos asignadas carga horas','me','','','mi-carga'],
 ['','Marcar que soy tutor de un grupo','tutor tutoria','me','','tu'],
 ['','Avisar que no asistiré o tengo junta','falta ausente junta asistire avisar','me'],
 ['','Elegir los grupos donde quiero dar clase','elegir escoger grupo grupos preferencia ocupado','me','','','mis-elegir'],
 ['','Pedir más horas de lo habitual (opcional)','horas extra mas solicitar nombramiento','me','','','mis-horas'],
 ['','Ver mi horario de la semana','mi horario semana materias grupos','me','','','mi-horario'],
 ['','Ver el horario de mi grupo tutorado','horario grupo tutorado tutor','me','','','mi-grupo-tutor'],
 ['','Seguridad de mi cuenta (dos pasos)','seguridad dos pasos 2fa','me','','','mfa-card']
 ]).concat([['','Cerrar sesión','salir cerrar sesion','logout']]).filter(e=>e[6]!=='mis-elegir'||isAdmin()||elecPhase()==='open')}
(function(){
  const box=document.getElementById('search');
  box.innerHTML='<div class="sbox"><span aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg></span><input id="q" type="search" autocomplete="off" role="combobox" aria-expanded="false" aria-controls="qres" aria-label="Buscar en Planify" placeholder="Buscar en Planify…"></div><div class="sres" id="qres" role="listbox" hidden></div>';
  const q=document.getElementById('q'),res=document.getElementById('qres');let list=[],idx=-1,ph=0;
  const show=()=>{
    const t=norm(q.value).split(/\s+/).filter(Boolean),all=entries();
    list=t.length?all.filter(e=>t.every(w=>norm(e[1]+' '+e[2]).includes(w))).slice(0,7):all.slice(0,6);idx=list.length?0:-1;
    res.innerHTML=(t.length?'':'<h4>Prueba buscar…</h4>')+(list.length?list.map((e,i)=>`<button role="option" data-i="${i}" class="${i===idx?'act':''}"><span>${esc(e[1])}</span></button>`).join(''):`<small>No encontré “${esc(q.value)}”. Prueba con: horario, grupo, receso, maestros o PDF.</small>`);
    res.hidden=false;q.setAttribute('aria-expanded','true');
  };
  const hide=()=>{res.hidden=true;q.setAttribute('aria-expanded','false')};
  const pick=i=>{const e=list[i];if(!e)return;q.value='';hide();q.blur();
    if(e[3]==='logout'){const b=document.querySelector('[data-act="logout"]');if(b)b.click();return}
    go({tab:e[3],sub:e[4],focus:e[5],scroll:e[6]})};
  q.addEventListener('focus',show);q.addEventListener('input',show);q.addEventListener('blur',()=>setTimeout(hide,150));
  res.addEventListener('mousedown',ev=>{const b=ev.target.closest('button[data-i]');if(b){ev.preventDefault();pick(+b.dataset.i)}});
  q.addEventListener('keydown',ev=>{
    if(ev.key==='Escape'){hide();q.blur()}
    else if(ev.key==='ArrowDown'||ev.key==='ArrowUp'){ev.preventDefault();if(!list.length)return;idx=(idx+(ev.key==='ArrowDown'?1:-1)+list.length)%list.length;[...res.querySelectorAll('button')].forEach((b,i)=>b.classList.toggle('act',i===idx))}
    else if(ev.key==='Enter'){ev.preventDefault();pick(Math.max(idx,0))}
  });
  document.addEventListener('keydown',ev=>{if(ev.key==='/'&&!/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)&&!box.hidden){ev.preventDefault();q.focus()}});
  setInterval(()=>{if(document.activeElement!==q){const p=entries();q.placeholder='Prueba: '+p[ph++%Math.min(p.length,6)][1].toLowerCase()+'…'}},3500);
})();

/* ============================================================================
   15. ACCIONES: BOTONES Y CAMPOS
   Todo lo que ocurre al tocar un botón o cambiar un campo y guarda en la base de datos.
   ============================================================================ */
const DBACTS=['asgSuggest','asgClear','addD','delD','login','reg','logout','set','acc','gen','delT','delG','addG','addA','delA','ciclo','addE','delE','addM','delM','saveM','forgot','setpw','sub','cell','noC','clrC','saveC','saveH','pdf1','pdfall','gedit','gclose','gcust','gsadd','gsdel','grst','cadd','cdel','savePg','saveTu','advance','newcode','apT','apA','rej','goto','mfaon','mfaverify','mfaoff','mfalogin','tday','hedit','hclose','hsave','hok','askx','regesc','mkdone','claimG','relG','plzOpen','plzClose','pdfT','pdfG'];
document.addEventListener('click',async ev=>{
  const b=ev.target.closest('[data-act]');if(!b)return;const a=b.dataset.act;if(!DBACTS.includes(a))return;
  ev.stopPropagation();if(a!=='delT'&&a!=='delG'&&a!=='advance'&&a!=='delD'&&a!=='asgClear')ui.confirm=null;
  try{
    if(a==='login'){
      const cct=$('#lc').value.trim().toUpperCase(),email=$('#lu').value.trim(),pw=$('#lp').value,errs=[];
      if(!cct)errs.push(['lc','Escribe la clave de tu plantel (CCT).']);
      if(!email)errs.push(['lu','Escribe tu correo.']);else if(!/^\S+@\S+\.\S+$/.test(email))errs.push(['lu','Revisa tu correo: debe tener la forma nombre@dominio.com']);
      if(!pw)errs.push(['lp','Escribe tu contraseña.']);
      if(errs.length){ui.errs=errs;ui.msg={ok:0,t:'Faltan datos para entrar. Revisa los campos marcados; lo que escribiste se conserva.'};render();return}
      if(Date.now()<LOCK.u){ui.msg={ok:0,t:'Demasiados intentos fallidos. Espera 1 minuto y vuelve a intentarlo.'};render();return}
      const {error}=await sb.auth.signInWithPassword({email,password:pw});
      if(error){if(++LOCK.n>=5){LOCK.u=Date.now()+60000;LOCK.n=0}const m=friendly(error.message);ui.errs=m.f?[[m.f,m.t]]:[];ui.msg={ok:0,t:m.f?'No se pudo entrar. Revisa el campo marcado; tus datos siguen ahí.':m.t};render()}
      else await afterAuth(cct);
    }else if(a==='reg'){
      const name=$('#rn').value.trim(),email=$('#ru').value.trim(),pw=$('#rp').value,cct=$('#rc').value.trim().toUpperCase(),tipo=$('#rtipo').value==='administrativo'?'administrativo':'docente',turno=tipo==='administrativo'?'Ambos':$('#rt').value,errs=[];
      if(!cct)errs.push(['rc','Escribe la clave de tu plantel (CCT). Pídela a Dirección si no la tienes.']);
      if(name.length<3)errs.push(['rn','Escribe tu nombre completo (nombre y apellido).']);
      if(!email)errs.push(['ru','Escribe tu correo institucional.']);else if(!/^\S+@\S+\.\S+$/.test(email))errs.push(['ru','Revisa tu correo: debe tener la forma nombre@dominio.com']);
      const miss=pwMissing(pw);
      if(miss.length)errs.push(['rp','Tu contraseña necesita '+miss.join(', ')+'.']);
      if(!errs.length){const ex=await sb.rpc('school_exists',{p_cct:cct});if(!ex.data)errs.push(['rc','No encontramos esa clave de plantel. Revisa que esté bien escrita o pídela a Dirección.'])}
      const discs=[],esp=null;
      if(errs.length){ui.errs=errs;ui.msg={ok:0,t:'Revisa los campos marcados en rojo. Lo que ya escribiste se conserva.'};render();return}
      const pub=ui.pub||{},meta={nombre:name,cct,turno,tipo,disc:discs[0]||null,esp,extra:discs.slice(1),escuela:pub.nombre||'',escuela_logo:pub.logo_url||''};
      const {data,error}=await sb.auth.signUp({email,password:pw,options:{emailRedirectTo:location.origin+location.pathname,data:meta}});
      if(error){const m=friendly(error.message);ui.errs=m.f?[[m.f,m.t]]:[];ui.msg={ok:0,t:m.f?'Revisa el campo marcado en rojo.':m.t};render();return}
      localStorage.setItem('planify.pend',JSON.stringify({email:email.toLowerCase(),cct,name,turno,tipo,disc:meta.disc,esp,extra:meta.extra}));
      ui.reg=false;ui.form={};regDisc=[];ui.regCnt=0;ui.regVals=[];ui.regEsp='';ui.pub=null;ui.pubQ=false;
      if(data.session){
        const r=await sb.rpc('request_access',{p_cct:cct,p_nombre:name,p_turno:turno,p_discipline:meta.disc,p_esp:esp,p_extra:meta.extra,p_tipo:tipo});
        await sb.auth.signOut();S.sess=null;S.prof=null;
        if(r.data==='ok'){localStorage.removeItem('planify.pend');ui.msg={ok:1,t:'Solicitud enviada. Cuando Dirección la apruebe, entra con tu correo y tu contraseña.'}}
        else ui.msg={ok:0,t:r.error?es(r.error.message):r.data};
      }else ui.msg={ok:1,t:'Cuenta creada. Te enviamos un correo de confirmación a tu correo institucional. Si no lo ves en la bandeja de entrada, revisa la carpeta de Spam o Correo no deseado. Abre el mensaje, toca el enlace y luego inicia sesión aquí para enviar tu solicitud. Sin confirmar el correo no puedes continuar.'};
      render();
    }else if(a==='regesc'){
      const cct=$('#ec').value.trim().toUpperCase(),escu=$('#ee').value.trim(),zona=$('#ez').value,name=$('#ea').value.trim(),email=$('#eu').value.trim(),pw=$('#ep').value,errs=[];
      if(!/^\d{2}[A-Z]{3}\d{4}[A-Z]$/.test(cct))errs.push(['ec','La clave debe tener 10 caracteres: 2 números, 3 letras, 4 números y 1 letra.']);
      if(escu.length<3)errs.push(['ee','Escribe el nombre de la escuela.']);
      if(name.length<3)errs.push(['ea','Escribe tu nombre completo (nombre y apellido).']);
      if(!email)errs.push(['eu','Escribe tu correo.']);else if(!/^\S+@\S+\.\S+$/.test(email))errs.push(['eu','Revisa tu correo: debe tener la forma nombre@dominio.com']);
      const miss=pwMissing(pw);if(miss.length)errs.push(['ep','Tu contraseña necesita '+miss.join(', ')+'.']);
      if(!errs.length){const ex=await sb.rpc('school_exists',{p_cct:cct});if(ex.data)errs.push(['ec','Esa escuela ya está en Planify. Regresa y toca "Soy nuevo: pedir mi acceso" para pedir tu cuenta.'])}
      if(errs.length){ui.errs=errs;ui.msg={ok:0,t:'Revisa los campos marcados en rojo. Lo que ya escribiste se conserva.'};render();return}
      const {data,error}=await sb.auth.signUp({email,password:pw,options:{emailRedirectTo:location.origin+location.pathname,data:{nombre:name,esc_cct:cct,esc_nombre:escu,esc_zona:zona}}});
      if(error){const m=friendly(error.message),mp={ru:'eu',rp:'ep'};ui.errs=m.f?[[mp[m.f]||m.f,m.t]]:[];ui.msg={ok:0,t:m.f?'Revisa el campo marcado en rojo.':m.t};render();return}
      localStorage.setItem('planify.pendEsc',JSON.stringify({email:email.toLowerCase(),cct,esc:escu,name,zona}));
      ui.regEsc=false;ui.form={};
      if(data.session){
        const r=await sb.rpc('request_school',{p_cct:cct,p_escuela:escu,p_nombre:name,p_zona:zona});
        await sb.auth.signOut();S.sess=null;S.prof=null;
        if(r.data==='ok'){localStorage.removeItem('planify.pendEsc');ui.msg={ok:1,t:'Solicitud enviada. El equipo de Planify revisará tu escuela y, cuando la apruebe, entra con la clave del plantel, tu correo y tu contraseña.'}}
        else ui.msg={ok:0,t:r.error?es(r.error.message):r.data};
      }else ui.msg={ok:1,t:'Cuenta creada. Te enviamos un correo de confirmación. Si no lo ves, revisa Spam o Correo no deseado. Abre el mensaje, toca el enlace y luego inicia sesión aquí para enviar la solicitud de tu escuela.'};
      render();
    }else if(a==='logout'){ui.mfaLogin=null;await sb.auth.signOut();S.sess=null;S.prof=null;ui.msg=null;render()}
    else if(a==='set'){
      S.status[S.clock.d+'|'+S.clock.p+'|'+b.dataset.t]=b.dataset.v;render();
      const sx=await sb.from('status').upsert({teacher_id:b.dataset.t,fecha:todayStr(),dia:S.clock.d,hora:S.clock.p,estado:b.dataset.v},{onConflict:'teacher_id,fecha,hora'});if(sx.error)toast(es(sx.error.message));
    }else if(a==='acc'){
      const o=offers().find(x=>x.key===b.dataset.key);if(!o)return;
      const r=await sb.rpc('accept_cover',{p_grupo:o.g,p_dia:S.clock.d,p_hora:S.clock.p,p_de_dia:o.e.d,p_de_hora:o.e.p});
      toast(r.error?es(r.error.message):(r.data==='ok'?'Listo: adelantaste '+o.e.s+' con '+o.g+'. Esa hora queda libre en tu horario.':r.data));
      await load();
    }else if(a==='gen'){
      if(!regen()){render();return}
      const rows=S.schedule.map(x=>({grupo:x.g,materia:x.s,teacher_id:x.t,dia:x.d,hora:x.p,school_id:S.prof.school_id}));
      await sb.from('schedule').delete().not('id','is',null);await sb.from('makeups').delete().not('id','is',null);
      if(rows.length){const r=await sb.from('schedule').insert(rows);if(r.error)ui.msg={ok:0,t:'Error al guardar: '+es(r.error.message)};else await sb.from('schools').update({horario_generado_en:new Date().toISOString()}).eq('id',S.prof.school_id)}
      await load();
    }else if(a==='delT'){
      const id=b.dataset.t;if(ui.confirm!==id){ui.confirm=id;render();return}
      ui.confirm=null;const r=await sb.rpc('delete_account',{p_id:id});toast(r.error?es(r.error.message):(r.data==='ok'?'Cuenta eliminada por completo. Para volver a entrar tendrá que crear su cuenta de nuevo.':r.data));await load();
    }else if(a==='delG'){
      const g=b.dataset.g,k='g:'+g;if(ui.confirm!==k){ui.confirm=k;render();return}
      ui.confirm=null;await sb.from('schedule').delete().eq('grupo',g);await sb.from('group_subjects').delete().eq('grupo',g);await sb.from('groups').delete().eq('nombre',g);await load();
    }else if(a==='addG'){
      const v=$('#ng').value.trim().toUpperCase();
      if(!v){fieldErrors([['ng','Escribe el nombre del grupo.']]);return}
      if(S.groups.includes(v)){fieldErrors([['ng','Ya existe un grupo con ese nombre. Usa otro.']]);return}
      await sb.from('groups').insert({nombre:v,turno:$('#gt').value,semestre:+$('#gs').value,specialty_id:$('#gp').value||null,tutor_id:$('#gtt').value||null,school_id:S.prof.school_id});await load()
    }else if(a==='addA'){
      const e=$('#ae').value.trim().toLowerCase();if($('#ar').value==='admin'&&!confirm('Un administrador puede cambiar todo en tu escuela. ¿Seguro que quieres autorizarlo?'))return;
      if(e){const r=await sb.rpc('invite',{p_email:e,p_turno:$('#at').value,p_rol:$('#ar').value});if(r.error)toast(r.error.message);else ui.invite={e,c:r.data};await load()}
    }else if(a==='delA'){await sb.from('allowed_teachers').delete().eq('id',b.dataset.id);await load()
    }else if(a==='ciclo'){S.ciclo=b.dataset.v;await sb.from('schools').update({ciclo:S.ciclo}).eq('id',S.prof.school_id);render()
    }else if(a==='addE'){const v=$('#en').value.trim();if(!v){fieldErrors([['en','Escribe el nombre de la especialidad.']]);return}if(v){const r=await sb.from('specialties').insert({school_id:S.prof.school_id,nombre:v});if(r.error)ui.msg={ok:0,t:es(r.error.message)};await load()}
    }else if(a==='asgSuggest'){
      const r=suggestAssign();if(!r.rows.length&&!r.missing.length){toast('Todo ya está asignado.');return}
      if(r.rows.length){const x=await sb.from('assignments').insert(r.rows.map(q=>({school_id:S.prof.school_id,teacher_id:q.t,grupo:q.g,materia:q.s,horas:q.h})));if(x.error){ui.msg={ok:0,t:es(x.error.message)};await load();return}}
      ui.msg={ok:r.missing.length?0:1,t:'Se asignaron '+r.rows.length+' materia(s) o módulo(s). '+(r.missing.length?'Quedan '+r.missing.length+' sin maestro con horas disponibles: mira "Horas por cubrir" y elígelos tú abajo.':'Revisa abajo y cambia lo que quieras.')};await load()
    }else if(a==='asgClear'){if(ui.confirm!=='asgClear'){ui.confirm='asgClear';render();return}
      ui.confirm=null;const x=await sb.from('assignments').delete().eq('school_id',S.prof.school_id).eq('by_teacher',false);toast(x.error?es(x.error.message):'Asignaciones quitadas.');await load()
    }else if(a==='addD'){const v=$('#dn').value.trim();if(!v){fieldErrors([['dn','Escribe el nombre de la disciplina.']]);return}
      const r=await sb.from('disciplines').insert({school_id:S.prof.school_id,nombre:v,usa_especialidad:$('#de').checked});
      if(r.error)toast(/duplicate|unique/i.test(r.error.message)?'Esa disciplina ya existe.':es(r.error.message));await load()
    }else if(a==='delD'){const k='d:'+b.dataset.id;if(ui.confirm!==k){ui.confirm=k;render();return}
      ui.confirm=null;await sb.from('disciplines').delete().eq('id',b.dataset.id);toast('Disciplina quitada. Sus asignaturas y maestros quedan sin disciplina.');await load()
    }else if(a==='delE'){await sb.from('specialties').delete().eq('id',b.dataset.id);await load()
    }else if(a==='delM'){await sb.from('submodules').delete().eq('id',b.dataset.id);await load()
    }else if(a==='addM'){const n=$('#mn').value.trim(),sp=$('#me2').value;if(!sp){toast('Primero crea una especialidad.');return}if(!n){fieldErrors([['mn','Escribe el nombre del submódulo.']]);return}const mh=+$('#mh').value;if(!(mh>=1&&mh<=20)){fieldErrors([['mh','Las horas de un módulo van de 1 a 20 por semana.']]);return}const dm=$('#md').value;if(!dm){fieldErrors([['md',(S.disc||[]).some(d=>d.esp)?'Elige la disciplina de especialidad de este módulo.':'Primero crea una disciplina de especialidad (con la casilla "Es de especialidad") en la tarjeta Disciplinas.']]);return}if(n&&sp){const r=await sb.from('submodules').insert({school_id:S.prof.school_id,specialty_id:sp,semestre:+$('#ms').value,nombre:n,horas:mh,discipline_id:dm});if(r.error)toast(r.error.message);await load()}
    }else if(a==='saveM'){const r=await sb.rpc('set_my_subjects',{p_materias:[...new Set([...document.querySelectorAll('.mm:checked')].map(x=>x.value))]});toast(r.error?es(r.error.message):'Materias guardadas.');await load()
    }else if(a==='forgot'){const em=$('#lu').value.trim();
      if(!em)ui.msg={ok:0,t:'Escribe tu correo en el campo de arriba y toca de nuevo "Olvidé mi contraseña".'};
      else{await sb.auth.resetPasswordForEmail(em,{redirectTo:location.origin+location.pathname});ui.msg={ok:1,t:'Si el correo está registrado, te enviamos un enlace para crear una contraseña nueva.'}}
      render()
    }else if(a==='setpw'){const pw=$('#np').value;
      const miss=pwMissing(pw);
      if(miss.length){ui.errs=[['np','Tu contraseña necesita '+miss.join(', ')+'.']];ui.msg={ok:0,t:'Revisa el campo marcado en rojo.'};render();return}
      const {error}=await sb.auth.updateUser({password:pw});
      if(error){ui.msg={ok:0,t:es(error.message)};render();return}
      ui.rec=false;history.replaceState(null,'',location.pathname);await sb.auth.signOut();S.sess=null;S.prof=null;ui.msg={ok:1,t:'Contraseña actualizada. Inicia sesión.'};render()
    }else if(a==='sub'){ui.sub=b.dataset.v;ui.msg=null;render()
    }else if(a==='cell'){ui.cell={d:+b.dataset.d,p:+b.dataset.p};ui.csel=null;render()
    }else if(a==='noC'){ui.cell=null;render()
    }else if(a==='clrC'){const o=at(ui.sel,ui.cell.d,ui.cell.p);if(o)await sb.from('schedule').delete().eq('id',o.id);ui.cell=null;await load()
    }else if(a==='saveC'){
      const c=ui.cell,g=ui.sel,sub=$('#cs').value,tid=$('#ct').value;
      if(!tid){toast('No hay maestros disponibles para esa materia en ese turno.');return}
      const busy=tat(tid,c.d,c.p);
      if(busy&&busy.g!==g){toast(tname(tid)+' ya tiene clase con '+busy.g+' a esa hora.');return}
      const old=at(g,c.d,c.p);if(old)await sb.from('schedule').delete().eq('id',old.id);
      const r=await sb.from('schedule').insert({grupo:g,materia:sub,teacher_id:tid,dia:c.d,hora:c.p,school_id:S.prof.school_id});
      if(r.error)toast(r.error.message);ui.cell=null;await load()
    }else if(a==='saveH'){
      const nh={periodo:'',perI:CFG.perI||CFG.periodo||'',perP:CFG.perP||''};{const pv=$('#hp').value.trim();nh[S.ciclo==='par'?'perP':'perI']=(pv===perAuto()?'':pv)}let bad=false;
      for(const sh of ['M','V']){const c={ini:$('#hi-'+sh).value.trim(),dur:+$('#hd-'+sh).value,n:+$('#hn-'+sh).value,rec:+$('#hr-'+sh).value,recDur:+$('#hc-'+sh).value};
        if(!/^\d{1,2}:\d{2}$/.test(c.ini)||!(c.dur>=30&&c.dur<=90)||!(c.n>=0&&c.n<=10)||!(c.rec>=0)||!(c.recDur>=0))bad=true;nh[sh]=c}
      if(bad){toast('Revisa los datos: entrada tipo 07:00, de 30 a 90 min por hora y máximo 10 horas.');return}
      CFG=nh;buildTimes();if(!valid(S.clock.p))step(1);
      const r=await sb.from('schools').update({horario:CFG}).eq('id',S.prof.school_id);
      toast(r.error?es(r.error.message):'Jornada guardada. Genera el horario de nuevo para aplicarla.');render()
    }else if(a==='pdf1'){printSheets([ui.sel])
    }else if(a==='pdfall'){printSheets(S.groups)
    }else if(a==='gedit'){ui.gedit=b.dataset.g;ui.tab='setup';ui.sub='g';render();window.scrollTo(0,0)
    }else if(a==='gclose'){ui.gedit=null;render()
    }else if(a==='gcust'){await ensureOwn(ui.gedit);await load()
    }else if(a==='gsadd'){const n=$('#gsn').value.trim(),h=+$('#gsh').value||3;
      if(!n){fieldErrors([['gsn','Escribe el nombre de la asignatura.']]);return}if(n){await ensureOwn(ui.gedit);const r=await sb.from('group_subjects').insert({school_id:S.prof.school_id,grupo:ui.gedit,nombre:n,horas:h});if(r.error)toast(r.error.code==='23505'?'Esa asignatura ya está en la lista.':es(r.error.message));await load()}
    }else if(a==='gsdel'){await sb.from('group_subjects').delete().eq('id',b.dataset.id);await load()
    }else if(a==='grst'){await sb.from('group_subjects').delete().eq('grupo',ui.gedit);await load()
    }else if(a==='cadd'){const n=$('#cn').value.trim();
      if(!n){fieldErrors([['cn','Escribe el nombre de la asignatura.']]);return}if(n){const cx=+$('#cx').value;if(!(cx>=1&&cx<=10)){fieldErrors([['cx','Las horas por semana de una asignatura van de 1 a 10.']]);return}const r=await sb.from('semester_subjects').insert({school_id:S.prof.school_id,semestre:+$('#cs2').value,nombre:n,horas:cx,discipline_id:$('#cd').value||null});if(r.error)toast(r.error.message);await load()}
    }else if(a==='cdel'){await sb.from('semester_subjects').delete().eq('id',b.dataset.id);await load()
    }else if(a==='savePg'){const r=await sb.rpc('set_my_prefs',{p_prefs:[...document.querySelectorAll('.pg:checked')].map(x=>x.value)});toast(r.error?es(r.error.message):'Listo, tus grupos se tomarán en cuenta al generar el horario.');await load()
    }else if(a==='saveTu'){const r=await sb.rpc('set_my_tutor',{p_group:$('#tu').value||null});toast(r.error?es(r.error.message):'Tutoría guardada.');await load()
    }else if(a==='hedit'){ui.hedit=b.dataset.id;ui.tab='setup';ui.sub=(ui.sub==='n'?'n':'p');render();window.scrollTo(0,0)
    }else if(a==='hclose'){ui.hedit=null;render()
    }else if(a==='hsave'){
      const base=+$('#hb').value||null,maxf=+$('#hm').value||null,ex=+$('#he').value||0,errs=[];
      if(base&&(base<1||base>60))errs.push(['hb','Escribe entre 1 y 60 horas.']);
      if(maxf&&(maxf<1||maxf>60))errs.push(['hm','Escribe entre 1 y 60 horas.']);
      if(base&&maxf&&maxf>base)errs.push(['hm','El máximo frente a grupo no puede ser mayor que las horas de nombramiento.']);
      const nm=$('#hn').value,std={medio:20,tres:30,tc:40}[nm];if(std&&base&&base!==std)errs.push(['hb','Según la normativa DGETI este nombramiento es de '+std+' horas por semana. Para otra cantidad elige "Por horas de asignatura".']);
      if(std&&!base)errs.push(['hb','Escribe las horas del nombramiento ('+std+' h).']);
      if(ex<0||ex>20)errs.push(['he','Las horas extra van de 0 a 20.']);
      const cm=[...document.querySelectorAll('.hdc[data-esp="0"]:checked')].map(x=>x.value),ce=[...document.querySelectorAll('.hdc[data-esp="1"]:checked')].map(x=>x.value);
      if(!cm.length&&!ce.length)errs.push(['hdw','Elige al menos una disciplina de materias o una especialidad.']);
      if(errs.length){fieldErrors(errs);return}
      const r=await sb.from('teachers').update({tipo:$('#htp').value==='administrativo'?'administrativo':'docente',turno:$('#htp').value==='administrativo'?'Ambos':undefined,discipline_id:cm[0]||null,esp_discipline_id:ce[0]||null,disciplinas_extra:[...cm.slice(1),...ce.slice(1)],nombramiento:$('#hn').value||null,horas_base:base,max_frente:maxf,extra_autorizadas:ex}).eq('id',ui.hedit);
      toast(r.error?es(r.error.message):'Datos guardados. Genera el horario de nuevo para aplicarlos.');if(!r.error)ui.hedit=null;await load()
    }else if(a==='hok'){const r=await sb.from('teachers').update({extra_autorizadas:+b.dataset.n}).eq('id',b.dataset.id);toast(r.error?es(r.error.message):'Horas extra autorizadas. Genera el horario de nuevo para aplicarlas.');await load()
    }else if(a==='askx'){const r=await sb.rpc('request_extra_hours',{p_n:+$('#xh').value||0});toast(r.error?es(r.error.message):'Solicitud enviada a Dirección.');await load()
    }else if(a==='mkdone'){await sb.from('makeups').delete().eq('id',b.dataset.id);await load()
    }else if(a==='claimG'){const g=b.dataset.g,r=await sb.rpc('claim_group',{p_grupo:g});toast(r.error?es(r.error.message):claimMsg(g,r.data));await load()
    }else if(a==='relG'){const r=await sb.rpc('release_group',{p_grupo:b.dataset.g});toast(r.error?es(r.error.message):(r.data&&r.data.ok===false?r.data.msg:'Dejaste el grupo '+b.dataset.g+'. Quedó libre para otros maestros.'));await load()
    }else if(a==='pdfT'){printTeacher(b.dataset.id)
    }else if(a==='pdfG'){printSheets([b.dataset.g])
    }else if(a==='plzOpen'){const n=Math.round(+$('#plz').value);if(!(n>=1&&n<=60)){fieldErrors([['plz','Escribe de 1 a 60 días.']]);return}
      const r=await sb.from('schools').update({eleccion_inicio:new Date().toISOString(),eleccion_fin:new Date(Date.now()+n*864e5).toISOString()}).eq('id',S.prof.school_id);
      toast(r.error?es(r.error.message):'Plazo abierto: los maestros pueden elegir grupo durante '+n+' día(s).');await load()
    }else if(a==='plzClose'){const r=await sb.from('schools').update({eleccion_fin:new Date().toISOString()}).eq('id',S.prof.school_id);
      toast(r.error?es(r.error.message):'Plazo cerrado. Genera el horario para que se respeten las elecciones.');await load()
    }else if(a==='tday'){ui.day=+b.dataset.v;render()
    }else if(a==='goto'){go(b.dataset)
    }else if(a==='mfaon'){
      const {data:fl}=await sb.auth.mfa.listFactors();for(const f of ((fl&&fl.all)||[]))if(f.status==='unverified')await sb.auth.mfa.unenroll({factorId:f.id});
      const {data,error}=await sb.auth.mfa.enroll({factorType:'totp',friendlyName:'Planify '+Date.now()});
      if(error)toast(error.message);else ui.enr={id:data.id,qr:data.totp.qr_code,secret:data.totp.secret};render()
    }else if(a==='mfaverify'){
      const code=$('#mfac').value.trim();
      if(!/^\d{6}$/.test(code)){fieldErrors([['mfac','Escribe los 6 números que muestra tu app autenticadora.']]);return}
      const {error}=await sb.auth.mfa.challengeAndVerify({factorId:ui.enr.id,code});
      if(error){fieldErrors([['mfac','Ese código no es correcto o ya venció. Escribe el que aparece ahora en tu app.']]);return}
      ui.enr=null;const {data:fl}=await sb.auth.mfa.listFactors();S.mfa=((fl&&fl.totp)||[]).filter(f=>f.status==='verified');toast('Verificación en dos pasos activada.');render()
    }else if(a==='mfaoff'){
      if(ui.confirm!=='mfaoff'){ui.confirm='mfaoff';render();return}
      ui.confirm=null;const f=(S.mfa||[])[0];if(f){const {error}=await sb.auth.mfa.unenroll({factorId:f.id});if(error){toast(error.message);return}S.mfa=[]}toast('Verificación en dos pasos desactivada.');render()
    }else if(a==='mfalogin'){
      const code=$('#mfal').value.trim();
      if(!/^\d{6}$/.test(code)){ui.errs=[['mfal','Escribe los 6 números que muestra tu app autenticadora.']];render();return}
      const {error}=await sb.auth.mfa.challengeAndVerify({factorId:ui.mfaLogin,code});
      if(error){ui.errs=[['mfal','Código incorrecto o vencido. Escribe el que muestra tu app ahora.']];render();return}
      ui.mfaLogin=null;await afterAuth()
    }else if(a==='apT'||a==='apA'){
      const adm=a==='apA';if(adm&&!confirm('Un administrador puede cambiar todo en tu escuela. ¿Seguro?'))return;
      const r=await sb.rpc('approve_request',{p_id:b.dataset.id,p_rol:adm?'admin':'teacher',p_turno:b.dataset.t});
      toast(r.error?es(r.error.message):(r.data==='ok'?'Listo: ya tiene acceso.':r.data));await load()
    }else if(a==='rej'){const r=await sb.rpc('reject_request',{p_id:b.dataset.id});toast(r.error?es(r.error.message):(r.data==='ok'?'Solicitud rechazada y cuenta eliminada.':r.data));await load()
    }else if(a==='newcode'){const r=await sb.rpc('invite',{p_email:b.dataset.e,p_turno:b.dataset.t,p_rol:b.dataset.r});if(r.error)toast(r.error.message);else ui.invite={e:b.dataset.e,c:r.data};await load()
    }else if(a==='advance'){
      if(ui.confirm!=='adv'){ui.confirm='adv';render();return}
      ui.confirm=null;const sid=S.prof.school_id;
      for(const g of S.groups){const old=S.gsem[g]||1,ns=old+1;
        if(ns>6){await sb.from('schedule').delete().eq('grupo',g);await sb.from('group_subjects').delete().eq('grupo',g);await sb.from('groups').delete().eq('school_id',sid).eq('nombre',g)}
        else await sb.from('groups').update({semestre:ns,nombre:(/^\d/.test(g)&&+g[0]===old)?String(ns)+g.slice(1):g}).eq('school_id',sid).eq('nombre',g)}
      await sb.from('schedule').delete().eq('school_id',sid);await sb.from('group_subjects').delete().eq('school_id',sid);
      S.ciclo=S.ciclo==='par'?'impar':'par';await sb.from('schools').update({ciclo:S.ciclo}).eq('id',sid);
      toast('Ciclo avanzado. Agrega los grupos nuevos de 1.er semestre y genera el horario.');await load()}
  }catch(e){ui.msg={ok:0,t:'Error de conexión: '+es(e.message)};render()}
},true);
document.addEventListener('change',async ev=>{const t=ev.target;if(t.classList.contains('asg')){ui.asgG=t.dataset.g;const sid=S.prof.school_id;
    if(!t.value){const x=await sb.from('assignments').delete().eq('school_id',sid).eq('grupo',t.dataset.g).eq('materia',t.dataset.s);if(x.error)toast(x.error.message)}
    else{const x=await sb.from('assignments').upsert({school_id:sid,teacher_id:t.value,grupo:t.dataset.g,materia:t.dataset.s,horas:+t.dataset.h},{onConflict:'school_id,grupo,materia'});if(x.error)toast(x.error.message)}
    await load()
  }else if(t.classList.contains('cdis')||t.classList.contains('mdis')){const x=await sb.from(t.classList.contains('cdis')?'semester_subjects':'submodules').update({discipline_id:t.value||null}).eq('id',t.dataset.id);if(x.error)toast(x.error.message);await load()
  }else if(t.id==='cs'){ui.csel=t.value;render()}else if(t.id==='me2'){const nm=specName(t.value).toLowerCase(),d=(S.disc||[]).find(x=>x.esp&&x.n.toLowerCase()===nm),m=$('#md');if(m&&d&&!m.value)m.value=d.id}else if(t.id==='gtu'){await sb.from('groups').update({tutor_id:t.value||null}).eq('school_id',S.prof.school_id).eq('nombre',ui.gedit);await load()}});
/* Acciones locales (no tocan la base de datos) y cambios de campos que se ven al instante */
function boot(){
  document.addEventListener('click',ev=>{
    const tb=ev.target.closest('[data-tab]');
    if(tb){ui.tab=tb.dataset.tab;ui.detail=null;render();window.scrollTo(0,0);return}
    const b=ev.target.closest('[data-act]');if(!b)return;const a=b.dataset.act;
    if(a!=='delT'&&a!=='delG'&&a!=='delD'&&a!=='asgClear')ui.confirm=null;
    if(a==='dec')S.declined[b.dataset.key]=1;
    else if(a==='toreg'){ui.reg=!ui.reg;ui.regEsc=false;ui.msg=null}
    else if(a==='toregesc'){ui.regEsc=!ui.regEsc;ui.reg=false;ui.msg=null}
    else if(a==='rmlogo'){S.logo='';S.logoUrl='';if(S.prof&&S.prof.school_id){sb.from('schools').update({logo:null,logo_url:null}).eq('id',S.prof.school_id);sb.storage.from('logos').remove([S.prof.school_id+'/logo.png']);syncMeta()}}
    save();render();
  });
  document.addEventListener('change',ev=>{
    const t=ev.target;
    if(t.id==='me'){S.me=t.value;seen=new Set()}
    else if(t.id==='sn'){S.school=t.value.trim();if(S.prof&&S.prof.school_id)sb.from('schools').update({nombre:S.school}).eq('id',S.prof.school_id)}
    else if(t.id==='kind'){ui.kind=t.value;ui.sel=''}
    else if(t.id==='sel')ui.sel=t.value;
    else if(t.id==='logo'){const f=t.files[0];if(!f)return;const r=new FileReader();
      r.onload=()=>{const im=new Image();im.onload=()=>{const k=Math.min(1,240/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=im.width*k;c.height=im.height*k;c.getContext('2d').drawImage(im,0,0,c.width,c.height);S.logo=c.toDataURL('image/png');save();render();if(S.prof&&S.prof.school_id){sb.from('schools').update({logo:S.logo}).eq('id',S.prof.school_id);uploadLogo(S.logo)}};im.src=r.result};r.readAsDataURL(f);return}
    else return;
    save();render();
  });
  setInterval(tick,30000);tick();render();
}

/* ============================================================================
   16. ARRANQUE
   Se enciende la aplicación.
   ============================================================================ */
if(location.hash==='#registrar-escuela')ui.regEsc=true;
boot();
afterAuth();
