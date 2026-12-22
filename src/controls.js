// Static files stay in demo mode. Server mode never opens the browser's demo database.
const protectedMode=!!document.documentElement.dataset.server
const roleNames={eier:'Eier',registrer:'Registrerer',regnskap:'Regnskapsfører',lonn:'Lønnsansvarlig'}
let identity=null,books=Object.create(null),leaving=false,lastActivity=Date.now(),pending=Promise.resolve()
const isOwner=()=>!protectedMode||!!identity?.owner
const canPayroll=()=>!protectedMode||['eier','lonn'].includes(books[current.org]?.role)
const inBook=()=>protectedMode&&current.org!=='demo'
const approved=a=>a.review?.approved===true
const fmtTime=t=>new Date(t).toLocaleString('nb-NO',{dateStyle:'short',timeStyle:'short'})
function reviewLabel(a){
 if(!protectedMode)return 'Demo · utkast'
 const r=a.review
 return 'Av '+a.author+' · '+(r?(approved(a)?'Godkjent':'Returnert')+' av '+r.by+' · '+fmtTime(r.at)+(r.comment?' · '+r.comment:''):'Venter på kontroll')
}
function historyText(a){
 return (a.history||[]).map(h=>[
   fmtTime(h.at)+' · '+h.by+' · '+(h.approved?'Godkjent':'Returnert'),
   h.party+' · '+money(h.cents),h.note,h.question,h.comment,
   h.expenseAccount?'Uten MVA-fradrag på '+h.expenseAccount:'',
   ...(h.allocation?.lines||[]).map(([d,k,n])=>d+' '+k+' '+money(n))
 ].filter(Boolean).join('\n')).join('\n\n')
}
function manualAllocation(a){
 return approved(a)&&a.review.allocation
}
function allocationForm(item,initialBlocked){
 const privatePay=item.pay==='Privat utlegg'
 const mandatory=privatePay||item.reader?.block
 const box=document.createElement('div')
 box.className='allocation'
 box.innerHTML='<label class=row><input type=checkbox id=split>Fordel kjøp og vurder MVA</label><div id=splitFields><p>Bruk beløp inkl. MVA fra originalen. Før bare dokumentert, fradragsberettiget MVA. Ved delvis fradrag oppgir du fradragsbeløpet i kroner.</p>'+
 (privatePay?'<label>Motkonto for utlegg · '+esc(item.payer)+'<input id=credit maxlength=4 inputmode=numeric placeholder="Kontonummer"></label>':'')+
 '<div id=parts></div><button id=another>Legg til linje</button><p id=remaining role=status></p></div>'
 $('reviewNote').parentNode.before(box)
 const split=$('split'), fields=$('splitFields'),button=$('approve'),defaultLabel=button.textContent
 split.checked=split.disabled=!!mandatory
 function cents(val){
   return /^\d{1,10}([.,]\d{1,2})?$/.test(val)?Math.round(Number(val.replace(',','.'))*100):-1
 }
 function values(){
   return [...$('parts').children].map(row=>{
     const [cost,rate,amount,deduction,vat]=[...row.querySelectorAll('input,select')].map(el=>el.value.trim())
     return {cost,rate,amount:cents(amount),deduction:cents(deduction),vat}
   })
 }
 function refresh(){
   fields.hidden=!split.checked
   const expense=$('expenseAccount')
   if(expense){
     expense.parentNode.hidden=expense.parentNode.nextElementSibling.hidden=split.checked
   }
   if(!split.checked){
     button.disabled=expense?!/^[4-7]\d{3}$/.test(expense.value):initialBlocked
     button.textContent=defaultLabel
     return
   }
   const parts=values()
   const left=item.cents-parts.reduce((sum,t)=>sum+Math.max(t.amount,0),0)
   $('remaining').textContent=left?'Gjenstår å fordele · '+money(left):'Hele kjøpet er fordelt · '+money(item.cents)
   button.disabled=!!left||!parts.length
   button.textContent='Godkjenn fordeling'
   $('another').disabled=parts.length>=20
 }
 function add(rate,amount){
   const row=document.createElement('fieldset')
   row.innerHTML='<legend>Kostnadslinje</legend><div class=pair><label>Kostnadskonto<input inputmode=numeric maxlength=4></label><label>MVA-sats<select><option value="">Velg</option><option value=25>25 %</option><option value=15>15 %</option><option value=12>12 %</option><option value=0>0 %</option></select></label><label>Brutto i kr<input inputmode=decimal></label><label>Fradrag i kr<input inputmode=decimal value="0"></label></div><label>MVA-konto ved fradrag<input inputmode=numeric maxlength=4 placeholder="271x"></label><button>Fjern linje</button>'
   row.querySelector('select').value=rate||''
   row.querySelectorAll('input')[1].value=amount||''
   row.querySelector('button').onclick=()=>{row.remove();refresh()}
   $('parts').append(row)
 }
 const rates=item.reader?.splitRates
 if(rates?.length)rates.forEach(rate=>add(rate))
 else add(item.rate,(item.cents/100).toFixed(2).replace('.',','))
 $('another').onclick=()=>{add(item.rate);refresh()}
 box.oninput=refresh
 refresh()
 return ()=>split.checked?{parts:values(),credit:privatePay?$('credit').value:''}:{}
}
function grossReview(a){
 return approved(a)&&a.review.expenseAccount
}
function canGross(a){
 return !a.sales&&!a.confirmed&&!a.reconfirm&&a.attachment&&!a.reader?.block&&
 ['1920 Bank / firmakort (debet)','2400 Leverandørgjeld (ubetalt)','1900 Kontanter'].includes(a.pay)
}
function exportLines(a){
 if(manualAllocation(a))return a.review.allocation.lines
 return grossReview(a)?[['Debet',a.review.expenseAccount+' Kostnad uten MVA-fradrag',a.cents],['Kredit',a.pay,a.cents]]:a.lines
}
function entryBlock(a,c,review=true){
 if(a.reconfirm)return 'MVA-status er endret. Åpne posten og bekreft på nytt.'
 if(!a.sales&&!a.attachment)return 'Bilag mangler. Postering holdes tilbake.'
 if(manualAllocation(a))return ''
 if(a.pay==='Privat utlegg'&&!a.sales)return a.payer?'Regnskapsfører må kontrollere utlegget.':'Oppgi hvem som la ut.'
 if(grossReview(a))return canGross(a)?'':'Kontroller bilaget på nytt.'
 if(a.reader?.block||matchBook(a.note,c).some(t=>t[6]==='!'))return 'Avklar vilkårene før kontering.'
 if(a.confirmed&&(c.registered!=='Ja'||c.org!=='demo'&&!c.since||c.since&&a.date<c.since))return 'MVA må vurderes på nytt for bilagsdatoen.'
 if(a.rate!=='0'&&!a.confirmed)return 'Avklar MVA før kontering.'
 if(!a.lines.length||a.lines.some(l=>!/^\d{4} /.test(l[1])))return 'Regnskapsfører må velge konto.'
 if(review&&protectedMode&&!approved(a))return 'Krever godkjenning fra en annen bruker.'
 return ''
}
const payBasis=c=>['unit','zone','aga','holiday','pension','legal','industry','municipality'].map(k=>c[k]||'')
function payRules(a,c){
 const zone=(c.zone||'').toUpperCase().trim().replace(/^(SONE)?\s*/,'')
 const expected={I:1410,IA:1410,II:1060,III:640,IV:510,IVA:790,V:0,1:1410,'1A':1410,2:1060,3:640,4:510,'4A':790,5:0}[zone]
 const msgs=[]
 if((expected===undefined||cash(a.aga)!==expected||['IA','1A'].includes(zone)||/landbruk|fiske|jordbruk/i.test(c.industry||''))&&(a.exception||'').trim().length<12)
   msgs.push('Sjekk sone og næring. '+(expected!==undefined?'Ordinær sats i sone '+zone+' er '+expected/100+' %. ':'')+'Rett satsen eller oppgi dokumentert særregel med minst 12 tegn. Kontroller fribeløp i Ia.')
 if(cash(c.aga)!==cash(a.aga)||cash(c.holiday)!==cash(a.holiday)||!c.holiday||!c.aga)msgs.push('Bekreft avgiftssats og feriepengesats i firmakortet og bruk de samme satsene her.')
 return msgs
}
function payBlocks(x,review=true){
 const list=[...x.issues,...payRules(x.a,current)]
 if(JSON.stringify(x.basis)!==JSON.stringify(payBasis(current)))list.push('Firmagrunnlaget er endret eller mangler. Kontroller utkastet på nytt.')
 if(protectedMode&&review&&!approved(x))list.push('Krever godkjenning fra en annen bruker.')
 return [...new Set(list)]
}
function restoreWage(a){
 W.reset()
 for(const [k,t] of Object.entries(a))if(w[k])w[k][w[k].type==='checkbox'?'checked':'value']=t
}
async function api(data){
 const response=await fetch('/api',{method:'POST',cache:'no-store',credentials:'omit',redirect:'error',
   headers:{'Content-Type':'application/json','X-Pocket':identity?.token||''},body:JSON.stringify(data)})
 const r=await response.json()
 if(!response.ok){
   if(identity&&r.error==='Logg inn på nytt.')logout()
   throw Error(r.error||'Handlingen mislyktes.')
 }
 if(r.challenge){
   if(data.passkeyProof)throw Error('Start bekreftelsen på nytt.')
   return api({...data,passkeyProof:await useKey(r.challenge)})
 }
 return r
}
function change(org,request){
 if(org==='demo'){alert('Velg et selskap under Firma først.');return Promise.reject(Error('Velg selskap'))}
 const task=pending.then(async()=>{
   const r=await api({...request,org,revision:books[org]?.revision||0})
   if(books[org]&&r.revision)books[org].revision=r.revision
   return r
 })
 pending=task.catch(()=>{})
 return task.catch(e=>{alert(e.message);throw e})
}
async function verifyCurrent(){
 if(!protectedMode)return true
 const org=current.org
 try{await change(org,{op:'verify'});return org===current.org}catch{return false}
}
function logout(){
 if(leaving)return
 leaving=true
 document.body.hidden=true
 fetch('/api',{method:'POST',headers:{'Content-Type':'application/json','X-Pocket':identity?.token||''},body:'{"op":"logout"}',keepalive:true}).catch(()=>{})
 location.reload()
}
function loginScreen(){
 const setup=document.documentElement.dataset.server==='setup'
 showKeyLogin(setup)
 $('profileTitle').textContent=setup?'Opprett eierkonto':'Logg inn i Pocket'
 $('introTerms').textContent=setup?'Velg brukernavn og passord. Engangskoden står i terminalen der du startet Pocket.':'Bruk passnøkkelen din hvis du har aktivert den. Nye brukere får en engangskode fra eieren.'
 $('agreement').querySelector(':scope > small:last-child').textContent='Brukernavn, tidspunkt og vilkårsversjon lagres ved første godkjenning. Bruk én konto per person.'
 $('storageInfo').textContent='Den lokale serveren lagrer brukernavn, aksept, tilgangslogg og selskapsdata i krypterte filer, med nøkkel på samme maskin. Eier har full tilgang. Andre får tilgang etter rolle. Ved aktivering av passnøkkel lagres offentlig nøkkel, identifikator, teller og kontrollverdier for reservekodene. Biometriske opplysninger blir på enheten. Økten låses etter 15 minutter. Arkiv, logg og nedlastede kopier beholdes til de slettes. Daglige kopier roteres ved nye endringer.'
 $('credentials').hidden=false;$('aliasLabel').hidden=true
 $('username').required=$('password').required=true
 $('invite').required=setup
 $('makeProfile').textContent=setup?'Godta og opprett eierkonto':'Godta og logg inn'
 $('agreement').onsubmit=async e=>{
   e.preventDefault()
   if(!$('acceptTerms').checked)return
   $('makeProfile').disabled=true
   try{
     if(!$('recoveryRow').hidden)return await replaceKey()
     enterAccount(await api({op:'login',user:$('username').value,password:$('password').value,code:$('invite').value,accepted:true,version:termsVersion}))
   }catch(err){loginMessage(err.message)}
   finally{$('makeProfile').disabled=!$('acceptTerms').checked}
 }
 showAgreement()
}
function loadSecure(){
 for(const b of identity.books){
   const c=b.firm
   books[c.org]=b
   deals.push(...(b.orders||[]))
   companies.push(c)
   for(const a of b.entries){
     const f=a.attachment
     if(f)a.attachment=new File([Uint8Array.from(atob(f.data),c=>c.charCodeAt(0))],f.name,{type:f.type})
     rows.push(a)
   }
   wages.push(...b.wages)
   delete b.entries;delete b.wages
 }
 delete identity.books
 $('profileName').textContent=identity.user+' · Lokal server'
 $('logout').hidden=false;$('logout').onclick=logout
 document.querySelectorAll('form').forEach(f=>f.autocomplete='off')
 $('storageFooter').textContent='Kryptert på lokal server · Ta separat kopi under Firma. Ingen automatisk innsending.'
 $('onboarding').hidden=true;$('workspace').hidden=false
 ready=true;newPay();switchFirm(companies.at(-1))
 if(!inBook())page(3)
 lastActivity=Date.now()
 for(const type of ['pointerdown','keydown','touchstart'])window.addEventListener(type,()=>{if(Date.now()-lastActivity>=900000)logout();else lastActivity=Date.now()})
 setInterval(()=>{if(Date.now()-lastActivity>=900000)logout()},15000)
 window.addEventListener('pageshow',e=>{if(e.persisted)logout()})
 async function heartbeat(){
   if(leaving||document.hidden)return
   try{
     const org=current.org,book=books[org]
     const latest=await api({op:'ping',org,revision:book?.revision,active:Date.now()-lastActivity<60000})
     if(book&&latest.deadlines&&latest.revision>book.revision){
       book.deadlines=latest.deadlines
       if(current.org===org&&!$('deadlines').hidden)renderCalendar()
     }
   }catch{if(!leaving)logout()}
 }
 setInterval(heartbeat,60000)
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&Date.now()-lastActivity>=900000)logout();else heartbeat()})
}
function syncRole(){
 if(!protectedMode)return
 const active=inBook(),role=books[current.org]?.role
 $('sessionStatus').textContent=identity.user+' · '+(active?roleNames[role]:'Velg firma')+' · Lokal server'
 nav[4].hidden=!canPayroll()
 nav[0].hidden=nav[1].hidden=role==='lonn'||!active
 nav[2].hidden=!active||!['eier','regnskap'].includes(role)
 nav[5].hidden=!active||role==='registrer'
 $('example').hidden=true
 $('company').querySelector('[value=demo]').disabled=active
 $('add').querySelector('.privacy').textContent='Lokal server. Hold BankID, passord og andre hemmeligheter utenfor.'
}
function savePlan(key,value){
 if(!['eier','regnskap'].includes(books[current.org]?.role)){toast('Kun eier og regnskapsfører kan endre felles plan.');return}
 const plan=myPlan()
 plan[key]=value
 change(current.org,{op:'plan',item:{...plan}}).catch(()=>toast('Endringen ble ikke lagret. Last inn på nytt.'))
}
async function updateFirm(c){
 const result=await change(c.org,{op:'firm',item:c})
 if(!books[c.org])books[c.org]={role:'eier',revision:result.revision,plan:{},forms:[],members:{},log:[]}
 const old=books[c.org].firm
 if(old&&(old.registered!==c.registered||old.since!==c.since)){
   for(const item of rows)if(item.org===c.org&&item.confirmed)item.reconfirm=true
 }
 books[c.org].firm=c
 for(const item of [...rows,...wages,...books[c.org].forms])if(item.org===c.org){
   if(item.review&&rows.includes(item))item.history=[...(item.history||[]),{...item.review,note:item.note,party:item.party,question:item.question,cents:item.cents}]
   delete item.review
 }
}
async function saveItem(store,item){
 let body=item
 if(item.attachment){
   const f=item.attachment
   const data=await new Promise((resolve,reject)=>{
     const fr=new FileReader()
     fr.onload=()=>resolve(fr.result.split(',')[1]);fr.onerror=reject;fr.readAsDataURL(f)
   })
   body={...item,attachment:{data,name:f.name,type:f.type}}
 }
 const result=await change(item.org,{op:'save',store,id:item.id,item:body})
 delete item.review
 if(result.history)item.history=result.history
 Object.assign(item,{author:result.author,changed:result.changed,contributors:result.contributors})
}
async function serverStore(store,fn){
 return fn({put:item=>store==='firms'?updateFirm(item):saveItem(store,item),
   delete:id=>change(current.org,{op:'delete',store,id})})
}
function addReview(el,store,item,blocks){
 const pay=store==='wages'||store==='forms'&&['amelding','inntekt'].includes(item.kind)
 const role=books[item.org]?.role
 const message=document.createElement('div')
 message.className='checkpoint'
 if(blocks.length||protectedMode)el.append(message)
 if(blocks.length){
   const reason=document.createElement('p');reason.textContent=blocks.join(' ');message.append(reason)
 }
 if(!protectedMode)return
 const label=document.createElement('b');label.textContent=reviewLabel(item)+(!item.review?' · '+(pay?'Eier eller lønnsansvarlig':blocks.length?'Regnskapsfører må vurdere eller returnere':'Eier eller regnskapsfører'):'');message.append(label)
 if(store==='entries'&&approved(item)&&!blocks.length)return
 if(item.contributors.includes(identity.user)||!(role==='eier'||role===(pay?'lonn':'regnskap')))return
 const open=document.createElement('button');open.textContent='Kontroller utkast';open.className='mint';message.append(open)
 open.onclick=()=>{
   const data=store==='forms'?formText(item):store==='wages'?
    [item.a.emp,item.a.day,item.a.memo,item.a.kind,'Sone og pensjon '+item.profile,'AGA '+item.a.aga+' % · Feriepenger '+item.a.holiday+' %',item.a.exception,...Object.entries(item.values).map(([k,n])=>k+' '+money(n))].join('\n'):
    [item.party,item.date,item.reference,item.note,item.question,item.payer,item.supplierOrg,item.customer,item.delivery,item.place,item.due,item.pay,money(item.cents),'MVA '+item.rate+' %',...item.lines.map(([d,k,n])=>d+' '+k+' '+money(n)),...checks(item,mine(),current)].join('\n')
   modal('Kontroller utkast','<b>'+esc(current.firm)+'</b><pre>'+esc(data)+'</pre><p>'+esc(blocks.join(' '))+'</p><label>Merknad<textarea id=reviewNote maxlength=500></textarea></label><label class=row><input type=checkbox id=verified>Jeg har kontrollert grunnlag og dokumentasjon.</label><div class=row><button class=mint id=approve>Godkjenn</button><button id=reject>Send tilbake</button></div>')
   const allowGross=store==='entries'&&role==='regnskap'&&canGross(item)&&!!blocks.length
   $('approve').disabled=!!blocks.length
   if(allowGross){
     $('reviewNote').parentNode.insertAdjacentHTML('beforebegin','<label>Kostnadskonto uten MVA-fradrag<input id=expenseAccount maxlength=4 inputmode=numeric placeholder="Fire sifre"></label><small>Hele beløpet føres mot valgt kostnadskonto. Begrunn vurderingen i merknaden.</small>')
     $('expenseAccount').oninput=()=>{$('approve').disabled=!/^[4-7][0-9]{3}$/.test($('expenseAccount').value)}
     $('approve').textContent='Godkjenn uten MVA-fradrag'
   }
   const canSplit=store==='entries'&&role==='regnskap'&&!item.sales&&item.attachment&&!item.reconfirm&&
     (!item.reader?.block||item.reader.splitRates?.length>1)&&
     (/^(1920|2400|1900) /.test(item.pay)||item.pay==='Privat utlegg'&&item.payer)
   const getAllocation=canSplit?allocationForm(item,!!blocks.length):()=>({})
   const decide=async decision=>{
     if(!$('verified').checked)return alert('Bekreft kontrollen først.')
     const comment=$('reviewNote').value.trim()
     const allocation=decision==='approved'?getAllocation():{}
     const expenseAccount=!allocation.parts&&allowGross&&decision==='approved'?$('expenseAccount').value:''
     if((allocation.parts||expenseAccount||item.question?.trim())&&!comment)return alert('Skriv en begrunnelse eller svar på spørsmålet.')
     if(decision==='returned'&&!comment)return alert('Skriv hva som må rettes.')
     try{
       const r=await change(item.org,{op:'review',id:item.id,store,decision,comment,expenseAccount,...allocation,confirm:true})
       if(r.history)item.history=r.history
       item.review=r.review;panel.close()
       if(store==='forms')hub();else if(pay)wagePage();else archive()
     }catch{}
   }
   $('approve').onclick=()=>decide('approved');$('reject').onclick=()=>decide('returned')
 }
}
function settings(){
 const el=$('security'),b=books[current.org],org=current.org
 const privacy='<details><summary>Personvern og lagring</summary>'+$('privacyText').innerHTML+'</details>'
 if(!protectedMode){
   el.innerHTML='<div class=card><h3>Du bruker demoen</h3><p>Roller, kontroll fra en annen bruker og kryptert sikkerhetskopi krever innlogging via den lokale serveren. Bruk bare testdata her.</p>'+privacy+'</div>'
   goSettings(el,null)
   return
 }
 el.innerHTML='<div class=card><h2>'+esc(b?current.firm:'Tilgang')+'</h2><p>'+esc(b?roleNames[b.role]+' · '+org:isOwner()?'Registrer et selskap eller gjenopprett en sikkerhetskopi.':'Eieren må gi deg tilgang til et selskap.')+'</p>'+privacy+'</div>'
 goSettings(el,b)
 keySettings(el)
 if(b){
   const queue=[['entries','Bilag',mine(),1],['wages','Lønn',ownPay(),4],['forms','Maler',b.forms,5]]
   const links=document.createElement('div');links.className='row'
   for(const [key,title,list,index] of queue){
     const waiting=list.filter(item=>!item.review&&!item.contributors.includes(identity.user)&&b.role!=='registrer').length
     const returned=list.filter(item=>item.review&&!approved(item)).length
     if(waiting||returned){
       const button=document.createElement('button');button.className='mint'
       button.textContent=title+' · '+waiting+' til kontroll · '+returned+' returnert'
       button.onclick=()=>page(index);links.append(button)
     }
   }
   el.firstElementChild.append(links)
 }
 if(!isOwner())return
 if(b){
   el.insertAdjacentHTML('beforeend','<details class=card id=permissions><summary>Brukere og roller</summary><p>Eier administrerer og kontrollerer alt. Registrerer kan føre utkast til bilag og salg. Regnskapsfører kan også kontrollere disse og ordinære maler. Lønnsansvarlig håndterer lønn, a-melding og inntektsmelding. Bruk én konto per person. Egne utkast må godkjennes av en annen.</p><div id=memberList></div><form id=inviteForm><label>Brukernavn<input required name=member maxlength=40 autocomplete=off autocapitalize=none></label><label>Rolle<select name=grant><option value=registrer>Registrerer</option><option value=regnskap>Regnskapsfører</option><option value=lonn>Lønnsansvarlig</option></select></label><button class=mint>Gi eller endre tilgang</button><p id=codeResult role=status></p></form></details>')
   const grant=async(user,role)=>{
     if(!confirm('Endre tilgang til '+current.firm+' for '+user+'? Bekreft identiteten til brukeren først.'))return
     try{
       const r=await change(org,{op:'access',user,role})
       if(role==='fjern')delete b.members[user];else b.members[user]=role
       if(current.org!==org)return
       members()
       $('codeResult').textContent=r.code?'Engangskode for '+user+' · '+r.code+' · Gyldig i 24 timer. Del personlig gjennom en sikker kanal.':'Tilgangen er oppdatert.'
     }catch{}
   }
   function members(){
     $('memberList').replaceChildren()
     for(const [name,role] of Object.entries(b.members)){
       const row=document.createElement('div');row.className='between';row.textContent=name+' · '+roleNames[role]
       const btn=document.createElement('button');btn.textContent='Fjern tilgang';btn.onclick=()=>grant(name,'fjern')
       row.append(btn);$('memberList').append(row)
     }
   }
   members()
   $('inviteForm').onsubmit=e=>{e.preventDefault();const v=e.target.elements;grant(v.member.value.trim().toLowerCase(),v.grant.value)}
 }
 el.insertAdjacentHTML('beforeend','<details class=card id=copies><summary>Sikkerhetskopi og gjenoppretting</summary><p>Serveren tar en lokal kopi før dagens første endring. Last ned en egen kryptert kopi per selskap og lagre den separat. Den inneholder også lønn og vedlegg. Tilganger og passord følger ikke med.</p><p id=lastCopy></p><label>Eget passord for kopien<input id=copyPass type=password autocomplete=new-password placeholder="Minst 12 tegn"></label><label>Gjenta passord ved ny kopi<input type=password id=repeatPass autocomplete=new-password></label>'+(b?'<button id=makeCopy class=mint>Last ned kryptert kopi</button>':'')+'<h3>Gjenopprett selskap</h3><p>Gjenoppretting erstatter lagrede utkast i valgt selskap. Interne godkjenninger må gjøres på nytt. Last ned dagens kopi først. Du logges ut.</p><label>Velg .pocket-fil<input type=file id=copyFile accept=".pocket"></label><label>Bekreft organisasjonsnummer<input id=confirmOrg inputmode=numeric maxlength=9></label><button id=restoreCopy>Gjenopprett</button></details>')
 if(b){
   $('lastCopy').textContent=b.backup?'Sist opprettet '+fmtTime(b.backup):'Ingen separat kopi registrert.'
   $('makeCopy').onclick=async()=>{
     const password=$('copyPass').value
     if(password!==$('repeatPass').value)return alert('Ulike passord.')
     try{
       const r=await change(org,{op:'backup',password})
       b.backup=r.backup;downloadText('Pocket-'+org+'-'+today()+'.pocket',r.file)
       if(org===current.org){$('lastCopy').textContent='Sist opprettet '+fmtTime(r.backup);$('copyPass').value=$('repeatPass').value=''}
     }catch{}
   }
   el.insertAdjacentHTML('beforeend','<details class=card><summary>Hendelser ved siste innlogging</summary>'+b.log.slice().reverse().map(x=>'<p>'+esc(fmtTime(x.at)+' · '+x.user+' · '+x.action+' '+(x.store||'')+' '+(x.id||''))+'</p>').join('')+'</details>')
 }
 $('restoreCopy').onclick=async()=>{
   const file=$('copyFile').files[0],confirmOrg=$('confirmOrg').value,password=$('copyPass').value
   if(!file||!orgValid(confirmOrg)||(b&&confirmOrg!==org))return alert('Velg kopi og bekreft riktig organisasjonsnummer.')
   if(!confirm('Gjenopprette '+confirmOrg+' fra denne kopien? Ulagrede felt går tapt.'))return
   try{
     await change(confirmOrg,{op:'restore',file:await file.text(),password,confirm:confirmOrg})
     logout()
   }catch{}
 }
}
