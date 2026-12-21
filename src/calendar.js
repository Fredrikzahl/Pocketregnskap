// Calendar dates are Oslo civil days. UTC arithmetic avoids DST off-by-one errors.
const osloDate=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Oslo'})
const civil=(y,m,d)=>new Date(Date.UTC(y,m-1,d)).toISOString().slice(0,10)
const dayLabel=(day,options)=>new Date(day+'T12:00Z').toLocaleDateString('nb-NO',{timeZone:'UTC',...options})
const officialCalendar='https://www.skatteetaten.no/bedrift-og-organisasjon/starte-og-drive/frister-gebyrer-og-tilleggsskatt/frister-og-oppgaver/'
const schedule={
 2026:{am:[5,5,5,7,5,5,6,5,7,5,5,7],vat:[10,10,10,31,12,10],tax:'06-01',shares:'01-31'},
 2027:{am:[5,5,5,6,5,7,5,5,6,5,5,6],vat:[10,12,10,31,11,10],tax:'05-31',shares:'01-31'}
}
function canTrack(kind,role){
 return role==='eier'||role===(['amelding','inntekt'].includes(kind)?'lonn':'regnskap')
}
function calendarRows(c,role,saved,today){
 const demo=c.org==='demo', legal=demo?'AS':c.legal, term=demo?'Annenhver måned':c.term
 const from=c.calendarStart||'2026-01-01'
 const items=new Map()
 function add(kind,day,period,key){
   if(day>=from&&canTrack(kind,role))items.set(kind+'/'+key,{kind,day,period,automatic:true})
 }
 for(const [year,dates] of Object.entries(schedule)){
   const y=Number(year),prior=String(y-1)
   if(demo||c.monthlyReport==='Ja'){
     dates.am.forEach((d,i)=>{
       const period=civil(y,i,1).slice(0,7)
       add('amelding',civil(y,i+1,d),period,period)
     })
   }
   if(c.registered==='Ja'){
     if(term==='Annenhver måned')dates.vat.forEach((d,i)=>{
       const month=[2,4,6,8,10,12][i],end=civil(y,month-1,0)
       if(c.since&&c.since>end)return
       const period=end.slice(0,4)+' / '+(i||6)
       add('mva',civil(y,month,d),period,end.slice(0,7))
     })
     if(term==='Årlig'&&(!c.since||c.since<=prior+'-12-31'))add('mva',year+'-03-10',prior,prior)
   }
   if(legal==='AS'){
     add('aksjer',year+'-'+dates.shares,prior,prior)
     add('ars',year+'-07-31',prior,prior)
     add('skattas',year+'-'+dates.tax,prior,prior)
   }
   if(legal==='ENK')add('skattenk',year+'-'+dates.tax,prior,prior)
 }
 for(const [key,row] of Object.entries(saved)){
   if(!definition(row.kind)||!canTrack(row.kind,role))continue
   if(items.has(key)||key.includes('/egen-'))items.set(key,{...items.get(key),...row})
 }
 return [...items].map(([key,row])=>{
   const days=(Date.parse(row.day)-Date.parse(today))/86400000
   const state=row.done?'green':days<=3?'red':'yellow'
   const status=row.done?'Utført':days<0?'Forfalt':days===0?'I dag':days===1?'I morgen':days<=3?'Om '+days+' dager':'Åpen'
   return {...row,key,state,status,days}
 }).sort((a,b)=>a.day.localeCompare(b.day))
}
const calendarStore=org=>'pocket-deadlines-v1-'+org
function readCalendar(org){
 return protectedMode?books[org]?.deadlines||{}:JSON.parse(localStorage.getItem(calendarStore(org))||'{}')
}
let calendarMonth='',calendarOrg='',calendarDay='',calendarPage=-1,expanded=false,calendarFilter=''
function renderCalendar(pageIndex=calendarPage){
 calendarPage=pageIndex
 const el=$('deadlines'),org=current.org,role=protectedMode?books[org]?.role:'eier',day=osloDate()
 el.hidden=!role||role==='registrer'||pageIndex!==(role==='lonn'?4:0)
 if(el.hidden)return
 if(org!==calendarOrg||calendarDay!==day){
   calendarMonth=day.slice(0,7);calendarOrg=org;calendarDay=day;calendarFilter='';expanded=false
 }
 let saved
 try{saved=readCalendar(org)}catch{el.textContent='Kunne ikke lese frister. Sjekk lokal lagring.';return}
 const rows=calendarRows(current,role,saved,day)
 const [y,m]=calendarMonth.split('-').map(Number)
 const month=rows.filter(a=>a.day.startsWith(calendarMonth))
 const overdue=rows.filter(a=>!a.done&&a.days<0).reverse()
 const future=rows.filter(a=>!a.done&&a.days>=0)
 const upcoming=[...overdue.slice(0,1),...future,...overdue.slice(1)].slice(0,3)
 const visible=calendarFilter==='past'?overdue:expanded?month.filter(a=>!calendarFilter||a.day===calendarFilter):upcoming
 const count=state=>month.filter(a=>a.state===state).length
 const label=dayLabel(calendarMonth+'-01',{month:'long',year:'numeric'})
 const dots=state=>'<i class="calDot '+state+'"></i>'
 const past=overdue
 el.innerHTML='<div class="calTop"><h2>Frister <small>· '+esc(current.firm)+'</small></h2><button id=calToggle aria-expanded="'+expanded+'">'+(expanded?'Vis neste':'Vis kalender')+'</button><button id=calAdd>+ Frist</button></div>'+
 '<div class=calLegend><b>'+label+'</b>'+dots('red')+count('red')+' haster '+dots('yellow')+count('yellow')+' åpne '+dots('green')+count('green')+' utført'+(past.length?'<button id=calPast>Alle forfalte ('+past.length+')</button>':'')+'</div>'+
 (expanded?'<div class=calLayout><div><div class=calTop><button id=calPrev aria-label="Forrige måned">‹</button><b>'+label+'</b><button id=calNow>I dag</button><button id=calNext aria-label="Neste måned">›</button></div><div id=calGrid></div></div><div id=calList></div></div>':'<div id=calList class=calStrip></div>')+
 (expanded?'<small>Rødt fra tre dager før fristen. Grønt krever manuell bekreftelse. Ingen synkronisering med Altinn. Standardfrister 2026–2027 for kalenderår, med forbehold om unntak. '+(y in schedule?'':'Dette året har bare egne frister. ')+'Kontroller <a target="_blank" rel="noopener" href="'+officialCalendar+'">Skatteetatens frister ↗</a>. Tilpass under Firma.</small>':'')
 const toggle=()=>{expanded=!expanded;calendarFilter='';renderCalendar()}
 $('calToggle').onclick=toggle
 $('calAdd').onclick=()=>deadlineDialog(null,role,calendarFilter&&calendarFilter!=='past'?calendarFilter:calendarMonth===day.slice(0,7)?day:calendarMonth+'-01')
 if(past.length)$('calPast').onclick=()=>{expanded=true;calendarFilter=calendarFilter==='past'?'':'past';renderCalendar()}
 if(expanded){
   const jump=d=>{calendarMonth=d.slice(0,7);calendarFilter='';renderCalendar()}
   $('calNow').onclick=()=>jump(day)
   $('calPrev').onclick=()=>jump(civil(y,m-1,1))
   $('calNext').onclick=()=>jump(civil(y,m+1,1))
   const grid=$('calGrid')
   grid.innerHTML=['Ma','Ti','On','To','Fr','Lø','Sø'].map(d=>'<small>'+d+'</small>').join('')
   for(let d=1;d<=Number(civil(y,m+1,0).slice(-2));d++){
     const date=civil(y,m,d),tasks=month.filter(a=>a.day===date)
     const b=document.createElement('button')
     if(d===1)b.style.gridColumn=(new Date(date).getUTCDay()||7)
     b.innerHTML=d+'<span>'+[...new Set(tasks.map(a=>a.state))].map(dots).join('')+'</span>'
     b.setAttribute('aria-label',[dayLabel(date,{day:'numeric',month:'long'}),...tasks.map(a=>definition(a.kind).title+' '+a.status)].join(' '))
     if(date===day)b.setAttribute('aria-current','date')
     b.setAttribute('aria-pressed',date===calendarFilter)
     b.onclick=()=>{calendarFilter=calendarFilter===date?'':date;renderCalendar();$('calGrid').querySelectorAll('button')[d-1].focus({preventScroll:true})}
     grid.append(b)
   }
 }
 if(calendarFilter==='past')$('calList').innerHTML='<b>Alle forfalte oppgaver</b>'
 for(const a of visible){
   const b=document.createElement('button')
   b.className='calTask '+a.state
   b.innerHTML='<span>'+dayLabel(a.day,{day:'numeric',month:'short',year:'numeric'})+' · '+a.status+'</span><b>'+definition(a.kind).title+'</b><small>'+esc(a.period)+'</small>'
   b.onclick=()=>deadlineDialog(a,role)
   $('calList').append(b)
 }
 if(!visible.length)$('calList').textContent=expanded?'Ingen registrerte frister her.':'Ingen åpne frister. Sjekk firmakortet eller legg til en frist.'
}
function deadlineDialog(row,role,date){
 const org=current.org,t=row&&definition(row.kind)
 const form=row&&filings().find(a=>a.kind===row.kind&&a.period.trim()===row.period)
 const options=formsCatalog.filter(f=>canTrack(f.id,role)).map(f=>'<option value="'+f.id+'">'+f.title+'</option>').join('')
 modal(t?t.title:'Ny frist','<p>'+esc(current.firm)+'</p>'+
 (t?'<b>'+esc(row.period)+' · '+row.status+'</b><p>'+esc(t.when)+'</p><button id=calOpen>'+(form?'Åpne grunnlag':'Opprett grunnlag')+'</button><p>Et godkjent grunnlag er ikke en innlevering. Bekreft først når du har levert eksternt og kontrollert kvitteringen. Betaling må følges opp separat.</p>':'')+
 '<form id=calForm>'+(row?'':'<label>Oppgave<select name=kind>'+options+'</select></label><label>Periode eller referanse<input required maxlength=60 name=period placeholder="F.eks. 2026 / 6"></label>')+
 '<label>Frist<input type=date required name=day value="'+(row?.day||date)+'"></label>'+
 (row?'<label class=row><input name=done type=checkbox '+(row.done?'checked':'')+'>Jeg bekrefter at oppgaven er utført</label>'+(row.at?'<small>Sist endret av '+esc(row.by)+' · '+fmtTime(row.at)+'</small>':''):'')+
 '<button class=primary>Lagre frist</button></form>'+
 (row&&(!row.automatic||row.at)?'<button id=calReset>'+(row.automatic?'Tilbakestill til standardfrist':'Slett egen frist')+'</button>':''))
 if(row)$('calOpen').onclick=()=>{panel.close();page(5);editFiling(t,form,row.period)}
 const editor=$('calForm')
 async function persist(reset){
   const data=new FormData(editor),kind=row?.kind||data.get('kind')
   const period=row?.period||data.get('period').trim()
   if(!period)return alert('Oppgi periode eller referanse.')
   const key=row?.key||kind+'/egen-'+crypto.randomUUID()
   const day=reset?row.day:data.get('day'),done=data.has('done')
   const payload={kind,period,day,done}
   editor.querySelector('button').disabled=true
   try{
     if(protectedMode){
       const result=await change(org,{op:'deadline',key,reset,...payload})
       books[org].deadlines=result.deadlines
     }else{
       const store=readCalendar(org)
       if(reset)delete store[key]
       else store[key]={...payload,at:new Date().toISOString(),by:'Lokal profil'}
       localStorage.setItem(calendarStore(org),JSON.stringify(store))
     }
     if(current.org!==org||!editor.isConnected)return
     panel.close();calendarMonth=day.slice(0,7);expanded=true;calendarFilter=''
     renderCalendar();toast(reset?'Frist oppdatert':done?'Merket utført':'Frist lagret')
   }catch{if(!protectedMode)alert('Fristen ble ikke lagret. Sjekk nettleserens lagring.')}
   finally{editor.querySelector('button').disabled=false}
 }
 editor.onsubmit=e=>{e.preventDefault();persist(false)}
 if($('calReset'))$('calReset').onclick=()=>{if(confirm('Fjerne lagret dato og status?'))persist(true)}
}
function refreshCalendar(){
 if(ready&&!$('deadlines').hidden&&calendarDay!==osloDate())renderCalendar()
}
setInterval(refreshCalendar,30000)
window.addEventListener('focus',refreshCalendar)
window.addEventListener('storage',e=>{if(!protectedMode&&e.key===calendarStore(current.org))renderCalendar()})
