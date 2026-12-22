
const $=id=>document.getElementById(id), f=$('entry'),v=f.elements, company=$('company'),tabs=[...document.querySelectorAll('.tabs button')],nav=[...document.querySelectorAll('nav button:not(#moreNav)')],money=n=>(n/100).toLocaleString('nb-NO',{minimumFractionDigits:2,maximumFractionDigits:2})+' kr',esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'),today=()=>new Date().toLocaleDateString('sv-SE')
const guide=[
['Dokumenter formålet','Skriv hva kjøpet gjelder og hvordan det brukes i virksomheten. Ved blandet bruk må fradraget vurderes særskilt.','8-1'],
['Sjekk MVA-satsen','Vanlig sats er 25 %. Næringsmidler har normalt 15 %, persontransport og overnatting normalt 12 %. Be om oppdeling ved flere satser.','satser'],
['Betal via bank','Ved samlet betaling på 10 000 kr eller mer kreves normalt betaling via bank eller godkjent betalingsformidler for MVA-fradrag. Delbetalinger på samme kontrakt vurderes samlet.','8-8'],
['Servering og representasjon','Det er som hovedregel ikke fradrag for inngående MVA på servering og representasjon. Oppgi deltakere og formål ved kundemøter.','8-3'],
['Kjøp før MVA-registrering','Ta vare på bilagene. Ved registrering kan enkelte kjøp inntil tre år tilbake gi fradrag hvis de har direkte sammenheng med den registrerte virksomheten. Vilkår og unntak gjelder.','8-6'],
['Lag et komplett fakturagrunnlag','Beskriv omfang, pris og levering. Bruk fakturasystemet til å utstede faktura med korrekt nummer, selgerinformasjon og MVA-spesifikasjon.','faktura']]
function tip(i,warning=false){
let [title,msg,src]=typeof i==='number'?guide[i]:i,url=src==='satser'?'https://www.skatteetaten.no/satser/merverdiavgift/':src==='faktura'?'https://info.altinn.no/starte-og-drive/regnskap-og-revisjon/regnskap/faktura-salgsdokumentasjon/':'https://www.skatteetaten.no/rettskilder/type/handboker/merverdiavgiftshandboken/gjeldende/M-8/M-'+src+'/'
return '<div class="tip '+(warning?'warn':'')+'"><h3>'+(warning?'@[triangle-alert]':'@[lightbulb]')+esc(title)+'</h3>'+esc(msg)+(src?'<a target="_blank" rel="noopener noreferrer" href="'+url+'">'+(src==='faktura'?'Altinn · Faktura':'Skatteetaten · '+(src==='satser'?'MVA-satser':'§ '+src))+' ↗</a>':'')+'</div>'}
$('rules').innerHTML=guide.map((_,i)=>tip(i)).join('')
let db,companies=[{firm:'Demofirma AS',org:'demo',registered:'Ja',calendarStart:new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Oslo'}).slice(0,7)+'-01'}],current=companies[0],rows=[],editing='',sales=false,attachment=null,ready=false
function dbop(store,fn){if(protectedMode)return serverStore(store,fn);return new Promise((resolve,reject)=>{let tx=db.transaction(store,'readwrite'),r=fn(tx.objectStore(store));tx.oncomplete=()=>resolve(r.result);tx.onabort=()=>reject(tx.error)})}
// A single browser-local profile. This is a UI acceptance record, not authentication.
const profileKey='pocket-local-profile-v1'
const termsVersion=$('version').textContent
const termsBody=[...$('termsCopy').querySelectorAll('p')].map(el=>el.textContent).join('\n\n')
const statement=$('declaration').textContent
let opening=false
function accepted(user){
 return user?.version===termsVersion && user.terms===termsBody && user.declaration===statement &&
   user.accepted===true && typeof user.name==='string' && !!user.name.trim() &&
   typeof user.acceptedAt==='string' && Number.isFinite(Date.parse(user.acceptedAt))
}
function readProfile(){
 const raw=localStorage.getItem(profileKey)
 try{return raw?JSON.parse(raw):null}catch{return null}
}
function profileError(msg){
 $('pending').hidden=$('agreement').hidden=true
 $('storageError').textContent=msg
 $('storageError').hidden=$('retryProfile').hidden=false
}
$('retryProfile').onclick=()=>location.reload()
function showAgreement(){
 $('acceptTerms').checked=false
 $('makeProfile').disabled=true
 $('stopped').hidden=$('pending').hidden=true
 $('agreement').hidden=false
 window.scrollTo(0,0)
}
$('decline').onclick=()=>{
 $('agreement').reset()
 $('makeProfile').disabled=true
 $('agreement').hidden=true
 $('stopped').hidden=false
 $('stopTitle').focus()
}
$('reconsider').onclick=()=>{showAgreement();$('acceptTerms').focus({preventScroll:true})}
$('acceptTerms').onchange=()=>{$('makeProfile').disabled=!$('acceptTerms').checked}
$('agreement').onsubmit=e=>{
 e.preventDefault()
 if(opening||$('agreement').hidden||!$('acceptTerms').checked)return
 const record={name:$('alias').value.trim()||'Min profil',accepted:true,acceptedAt:new Date().toISOString(),version:termsVersion,terms:termsBody,declaration:statement}
 try{
   localStorage.setItem(profileKey,JSON.stringify(record))
   const saved=readProfile()
   if(!accepted(saved)||saved.acceptedAt!==record.acceptedAt)throw Error()
   openBooks(saved)
 }catch{
   profileError('Godkjenningen kunne ikke lagres. Kontroller at nettleseren tillater lokal lagring, og prøv igjen.')
 }
}
function openBooks(user){
 if(opening||!accepted(user))return
 opening=true
 $('agreement').hidden=true
 $('pending').hidden=false
 $('pending').textContent='Åpner regnskapet …'
 const when=new Date(user.acceptedAt).toLocaleString('nb-NO',{dateStyle:'medium',timeStyle:'short'})
 $('profileName').textContent=user.name+' · Lokal profil'
 $('approvalDate').textContent='Vilkår '+user.version+' godkjent '+when
 const receipt=['Pocket-regnskap · Ansvar og bruk','Profilnavn: '+user.name,'Versjon: '+user.version,'Godkjent: '+user.acceptedAt,user.terms,user.declaration].join('\n\n')
 $('showTerms').onclick=()=>{
   modal('Ansvar og bruk','<div class="readTerms"><strong>'+esc($('profileName').textContent)+'</strong><p>'+esc($('approvalDate').textContent)+'</p>'+user.terms.split('\n\n').map(t=>'<p>'+esc(t)+'</p>').join('')+'<p><strong>'+esc(user.declaration)+'</strong></p></div><button class=mint id=receiptCopy>@[download]Last ned kopi</button>')
   $('receiptCopy').onclick=()=>downloadText('Pocket-vilkaar-'+user.version+'.txt',receipt)
 }
 if(protectedMode)return loadSecure()
 let req
 const failed=()=>profileError('Regnskapet kunne ikke åpnes. Kontroller at nettleseren tillater lokal lagring, og prøv igjen.')
 try{req=indexedDB.open('pocket-no',3)}catch{return failed()}
 req.onupgradeneeded=()=>{for(let k of ['firms','entries','wages','orders'])if(!req.result.objectStoreNames.contains(k))req.result.createObjectStore(k,{keyPath:'id'})}
 req.onerror=failed
 req.onsuccess=async()=>{
  try{
   db=req.result
   companies.push(...await dbop('firms',s=>s.getAll()))
   deals=await dbop('orders',s=>s.getAll())
   rows=await readEntries()
   wages=await dbop('wages',s=>s.getAll())
   newPay();ready=true;switchFirm(companies.at(-1))
   $('onboarding').hidden=true
   $('workspace').hidden=false
   window.scrollTo(0,0)
  }catch{ready=false;failed()}
 }
}
function beginProfile(){
 if(protectedMode)return loginScreen()
 try{
   const previous=readProfile()
   if(accepted(previous))return openBooks(previous)
   if(previous?.accepted===true && typeof previous.name==='string'){
     $('profileTitle').textContent='Godkjenn oppdaterte vilkår'
     $('introTerms').textContent='Les og godta vilkårene på nytt for å fortsette med din lokale profil. Bruk bare testdata.'
     $('alias').value=previous.name
     $('alias').readOnly=true
     $('aliasLabel').firstChild.textContent='Profilnavn'
     $('makeProfile').textContent='Godta og fortsett'
   }
   showAgreement()
 }catch{profileError('Profilen krever lokal lagring. Tillat lagring i nettleseren og prøv igjen.')}
}

async function readEntries(){
 const saved=await dbop('entries',s=>s.getAll())
 return saved.map(a=>{
 const data=a.attachment
 if(data?.bytes instanceof ArrayBuffer)a.attachment=new File([data.bytes],data.name,{type:data.type,lastModified:data.lastModified})
 return a
 })
}
async function writeEntry(a){
 if(protectedMode)return saveItem("entries",a)
 const file=a.attachment
 if(!file)return dbop('entries',s=>s.put(a))
 const stored={...a,attachment:{bytes:await file.arrayBuffer(),name:file.name,type:file.type,lastModified:file.lastModified}}
 return dbop('entries',s=>s.put(stored))
}
function mine(){return rows.filter(x=>x.org===current.org)}

const drafts=new Map()
function portfolio(){
 const own=companies.slice(1)
 $('slots').textContent=own.length+' av 5 selskaper registrert'
 $('createFirm').hidden=own.length>=5||!isOwner()
 $('portfolio').replaceChildren()
if(!own.length&&protectedMode){return}
if(!own.length){
 $('createFirm').hidden=!isOwner()
 $('portfolio').innerHTML='<div class="card empty">@[building-2]<h2>Legg til ditt første selskap</h2><p>Bruk et organisasjonsnummer for å hente firmaopplysninger, eller fyll ut selv. Hvert selskap har eget arkiv.</p><button id=beginFirm class=mint>Prøv demofirmaet</button></div>'
 $('beginFirm').hidden=protectedMode
 $('beginFirm').onclick=()=>switchFirm(companies[0])
}
 for(const c of own){
 const items=rows.filter(a=>a.org===c.org)
 const sum=flag=>money(items.filter(a=>a.sales===flag).reduce((n,a)=>n+a.cents,0))
 const el=document.createElement('article')
 el.className='card'+(current.org===c.org?' chosen':'')
 el.innerHTML='<h3>'+esc(c.firm)+'</h3><p>Org.nr. '+c.org+' · MVA-registrert '+c.registered+'</p><div class=between>Kjøp inkl. MVA<b>'+sum(false)+'</b></div><div class=between>Salg ekskl. MVA<b>'+sum(true)+'</b></div><div class=between>'+items.length+' registreringer · '+items.filter(a=>a.advice.length).length+' med merknader</div><div class=row><button class=mint>Registrer</button><button>Arkiv</button><button>Firmakort</button></div>'
 if(!isOwner())el.querySelectorAll('button')[2].hidden=true
 el.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{if(i===2)return openFirm(c);switchFirm(c);page(i)})
 $('portfolio').append(el)
 }
}
function menu(){
 company.innerHTML=companies.map(a=>'<option value="'+a.org+'">'+esc(a.firm)+'</option>').join('')+(companies.length<=5&&isOwner()?'<option value="new">+ Nytt selskap</option>':'')
 company.value=current.org
 $('initials').textContent=current.firm.trim().split(/\s+/).slice(0,2).map(t=>t[0]).join('').toUpperCase()
}
function switchFirm(c){
 if(current.org!==c.org){
 clearAdvice();drafts.set(current.org,{sales,attachment,editing,editedDate,paymentEdited,registryInfo,fields:Array.from(f.querySelectorAll('input:not([type=file]),textarea,select'),a=>[a.name,a.type==='checkbox'?a.checked:a.value])})
 changeWage(c);current=c
 const d=drafts.get(c.org);drafts.delete(c.org)
 reset(d?.sales||false)
 if(d){
 editing=d.editing;attachment=d.attachment;editedDate=!!d.editedDate;paymentEdited=!!d.paymentEdited;restoreRegistry(d.registryInfo)
 for(const [k,value] of d.fields)v[k][typeof value==='boolean'?'checked':'value']=value
 }
 }
 menu();clearSearch();$('toast').hidden=true;draw();page(0)
 syncRole()
 $('activeName').textContent=c.firm+(c.org==='demo'?'':' · Org.nr. '+c.org);$('testmode').textContent=c.org==='demo'?'Demomodus':protectedMode?roleNames[books[c.org].role]:'Kun testdata'
}
company.onchange=()=>{
 if(company.value==='new'){company.value=current.org;openFirm();return}
 const i=nav.findIndex(b=>b.classList.contains('active'))
 switchFirm(companies.find(a=>a.org===company.value));page(i)
}
$('createFirm').onclick=()=>openFirm()
function insertFirm(c){
 if(protectedMode)return updateFirm(c)
 return new Promise((resolve,reject)=>{
 const tx=db.transaction('firms','readwrite'),store=tx.objectStore('firms'),count=store.count()
 count.onsuccess=()=>{if(count.result>=5)tx.abort();else store.add(c)}
 tx.oncomplete=resolve;tx.onabort=reject
 })
}
const profile=$('add'),P=profile.elements,W=$('wage'),w=W.elements
let wages=[],payId='',oldOrg='',loadingOrg=0
const asNum=t=>String(t??'').trim().replace(/\s/g,'').replace(',','.')
function cash(t){let z=asNum(t);return /^-?\d{1,10}(\.\d{1,2})?$/.test(z)?Math.round(+z*100):null}
const orgValid=n=>/^\d{9}$/.test(n)&&n!=='000000000'&&[3,2,7,6,5,4,3,2,1].reduce((t,k,i)=>t+k*Number(n[i]),0)%11===0
function openFirm(c){
 profile.reset();P.calendarStart.value=osloDate();oldOrg=c?.org||'';loadingOrg++;$('brmsg').textContent=''
 if(c)for(let el of profile.querySelectorAll('[name]'))if(c[el.name]!=null)el.value=c[el.name]
 P.org.readOnly=!!c;$('dialog').showModal();$('dialog').scrollTop=0
}
/* reader */
const publicRoutes={br:'https://data.brreg.no/enhetsregisteret/api/enheter/',alt:'https://platform.altinn.no/resourceregistry/api/v1/resource/app_skd_mva-melding-innsending-v1'}
async function lookup(k,id=''){
 const [code,date]=id.split('/')
 const targets=[k==='fx'?'https://data.norges-bank.no/api/data/EXR/B.'+code+'.NOK.SP?format=csv&startPeriod='+date+'&endPeriod='+date+'&locale=no':publicRoutes[k]+id]
 if(['localhost','127.0.0.1'].includes(location.hostname))targets.unshift('/oppslag/'+k+'/'+id)
 for(const url of targets)try{
 const res=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(8000)})
 if(res.ok){
   if(k==='fx'){const body=await res.text();if(body.includes('OBS_VALUE'))return body}
   else return await res.json()
 }
 }catch{}
 throw Error()
}
$('brbtn').onclick=async()=>{
 let n=P.org.value.replace(/\s/g,''),key=++loadingOrg;P.org.value=n
 if(!orgValid(n))return $('brmsg').textContent='Sjekk organisasjonsnummeret og kontrollsifferet.'
 $('brmsg').textContent='Henter offentlige opplysninger …'
 try{
 const a=await lookup('br',n)
 if(key!==loadingOrg||P.org.value!==n)return
 if(a.organisasjonsnummer!==n||!a.navn)throw Error()
 const adr=a.forretningsadresse||{}
 if(P.firm.value&&!confirm('Erstatte offentlige firmaopplysninger med registerdata?'))return $('brmsg').textContent='Ingen endring.'
 Object.entries({firm:a.navn,legal:a.organisasjonsform?.kode,industry:a.naeringskode1?.beskrivelse,municipality:adr.kommune,addr:[...(adr.adresse||[]),adr.postnummer,adr.poststed].filter(Boolean).join(' '),registered:a.registrertIMvaregisteret===true?'Ja':a.registrertIMvaregisteret===false?'Nei':'Uavklart'}).forEach(([k,v])=>P[k].value=v||'')
 $('brmsg').textContent='Hentet fra Enhetsregisteret. Kontroller før lagring.'
 }catch{$('brmsg').textContent='Ingen data hentet. Sjekk nummeret eller bruk den lokale serveren. Du kan fylle ut manuelt.'}
}
$('checkApi').onclick=async()=>{
 $('apiLog').textContent='Henter tjenestebeskrivelse …'
 try{let r=await lookup('alt');$('apiLog').textContent=r.title.nb+' · '+r.hasCompetentAuthority.name.nb+' · '+r.identifier}
 catch{$('apiLog').textContent='Direkte oppslag er utilgjengelig. Åpne tjenestebeskrivelsen hos Altinn eller bruk den lokale serveren.'}
}
profile.onsubmit=async e=>{
 e.preventDefault()
 let c=Object.fromEntries(new FormData(profile));c.id=c.org;c.firm=c.firm.trim();c.legal=c.legal.trim().toUpperCase()
 if(!c.firm||(!oldOrg&&(!orgValid(c.org)||companies.some(a=>a.org===c.org))))return alert('Kontroller firmanavn, organisasjonsnummer og eventuelt duplikat.')
 if(c.unit&&!orgValid(c.unit))return alert('Kontroller virksomhetsnummeret.')
 for(let k of ['profit','loss','prepaid','aga','holiday'])if(c[k]&&(cash(c[k])===null||k!=='profit'&&cash(c[k])<0||['aga','holiday'].includes(k)&&cash(c[k])>10000))return alert('Kontroller feltet '+P[k].parentElement.innerText)
 try{if(oldOrg)await dbop('firms',s=>s.put(c));else await insertFirm(c)}catch{return alert('Kontroller duplikat og grensen på fem selskaper.')}
 if(oldOrg){
   const prev=companies.find(firm=>firm.org===oldOrg)
   if(prev.since!==c.since||prev.registered!==c.registered){
     for(const snapshot of [drafts.get(oldOrg),parked.get(oldOrg+'/true'),parked.get(oldOrg+'/false')]){
       const check=snapshot?.fields.find(([name])=>name==='confirmed')
       if(check)check[1]=false
     }
   }
 }
 if(oldOrg)companies=companies.map(a=>a.org===oldOrg?c:a);else companies.push(c)
 $('dialog').close()
 if(oldOrg){if(current.org===oldOrg){current=c;v.confirmed.checked=false;switchFirm(c);if(!w.emp.value&&!w.memo.value)newPay()}menu();portfolio();page(3)}else switchFirm(c)
}
const links={fr:'https://www.skatteetaten.no/bedrift-og-organisasjon/arbeidsgiver/a-meldingen/frister-og-betaling-i-a-meldingen/',as:'https://info.altinn.no/starte-og-drive/skatt-og-avgift/skatt/skatt-for-aksjeselskap/',bil:'https://www.skatteetaten.no/satser/bilgodtgjorelse-kilometergodtgjorelse/',mva:'https://www.skatteetaten.no/bedrift-og-organisasjon/avgifter/mva/registrere-endre-slette/',ferie:'https://www.arbeidstilsynet.no/arbeidstid-og-organisering/ferie/feriepenger/',otp:'https://info.altinn.no/starte-og-drive/arbeidsforhold/ansettelse/obligatorisk-tjenestepensjon/',aga:'https://www.skatteetaten.no/satser/arbeidsgiveravgift/'}
const extra=[
 ['Bilag','Før kjørebok ved jobbreiser','For ansatte som bruker egen bil i yrket er 2026-satsen for skattefri godtgjørelse normalt 3,50 kr/km. Eksempelvis gir 200 km 700 kr. Dokumenter dato, formål, strekning og kilometer. Skill ut reise til fast arbeidssted.','bil',/kjøring|kjørebok|kilometer|privatbil/],
 ['Skatt','Sjekk kostnader fra oppstarten','Gå gjennom private utlegg fra etableringen. Finn originalbilag og dokumenter tilknytning og riktig kjøper. Avklar om selskapet kan dekke beløpet før refusjon.',null,/oppstart|utlegg|etabler/],
 ['Skatt','Hjemmekontor eller privat rom?','Beskriv om rommet brukes utelukkende i virksomheten. Samle areal, avtale og kostnader. Be om en vurdering for din selskapsform før fradrag eller utleie til eget AS.',null,/hjemmekontor|hjemmekontoret/],
 ['Lønn','Gave eller betaling for arbeid?','Før en oversikt over mottaker, anledning, verdi og tidligere gaver. Sjekk vilkårene før kjøp. Ikke gjør en avtalt bonus om til en skattefri gave.',null,/gave|bonus/],
 ['Bilag','Dokumenter styremøtet','Legg ved møteagenda, deltakere og virksomhetens formål. Skill private kostnader og servering fra andre møtekostnader.','8-3',/styremøte|styresamling/],
 ['Lønn','Kontroller pensjonsavtalen','Sjekk når OTP-plikt inntrer, hvem som skal meldes inn og om bonus inngår i grunnlaget. Sammenlign avtale og faktura med lønnsrapporten.','otp',/pensjon|\botp\b/],
 ['Lønn','Ta høyde for feriepenger','Bonus for personlig arbeidsinnsats inngår i feriepengegrunnlaget. Sjekk avtalt sats og særregler over 60 år.','ferie',/bonus|feriepeng/],
 ['Lønn','Sett av trekket før lønnsdagen','Fra 2026 skal forskuddstrekk som hovedregel betales senest første virkedag etter utbetaling. A-meldingen har normalt frist den 5. i neste måned, flyttet til neste virkedag ved behov.','fr',/lønn/],
 ['Skatt','Bruk bekreftet fremførbart underskudd','Sammenhold forrige skatteoppgjør med årets skattemessige resultat. Ved ordinær AS-skatt kan 10 000 kr i anvendbart underskudd gi 2 200 kr lavere skatt i år. Kontroller vilkår og unngå dobbelt fradrag.','as'],
 ['Skatt','Planlegg forskuddsskatten i AS','Ordinær sats for 2026 er 22 %. Sjekk terminene 15. februar og 15. april året etter. Sammenlign innbetalt skatt med forventet skatt.','as'],
 ['MVA','Følg omsetningen over 12 måneder','For de fleste virksomheter er grensen over 50 000 kr i omsetning som teller med i løpet av 12 måneder. Sjekk alle salg, også utenfor appen. Ved store investeringer kan forhåndsregistrering være aktuelt.','mva'],
 ['Lønn','Kontroller avgiftssone','Kontroller kommune, virksomhet, næring og eventuelt fribeløp. Satsen for sone I i ordinære næringer er 14,1 % i 2026.','aga'],
 ['Skatt','Eieruttak i ENK','Den næringsdrivendes egne uttak er ikke lønn. Hold uttak adskilt fra lønn til ansatte. Avklar forskuddsskatt ut fra samlet inntekt.'],
 ['Skatt','Sammenlign lønn og utbytte i AS','Be om to beregninger med samme totale kostnad. Ta med arbeidsgiveravgift, personskatt, pensjon, trygderettigheter og utdelingsgrunnlag før vedtak.'],
 ['Bilag','Skill bolig og utleie','Oppgi eier, utleieperiode, privat bruk og leieverdi. Avklar om inntekten tilhører personen eller foretaket før kostnader fordeles.',null,/utleie|bolig/]]
function card(t){return tip([t[1],t[2],links[t[3]]?null:t[3]]).replace('</div>',(links[t[3]]?'<a href="'+links[t[3]]+'" target=_blank rel=noopener>Se offentlig veiledning ↗</a>':t[3]?'':'<small style="display:block">Avklar med regnskapsfører</small>')+'</div>')}
const knowledge=[["Bilag", "Skille mellom privat og næring", "Kartlegg hvem som bruker kjøpet og hvordan det skaper eller sikrer inntekt. Skill ut privat bruk og forklar fordelingsnøkkelen. Betaling med firmakort gjør ikke kjøpet fradragsberettiget.", "sklov", "5:5–7,18–21", "privatbruk,privat kjøp,privat andel", "!"], ["Bilag", "Utlegg som ble glemt", "Sjekk private kort, Vipps og abonnementer mot arkivet. Lever originalbilag, betalingsbevis, navn på den som la ut og formål. Trekk fra eventuell refusjon som allerede er mottatt.", "kost", "2:2–3;5:11–13", "vipps,utlegg,refusjon,privat kort", ""], ["Bilag", "Små beløp over et helt år", "Finn de faste trekkene i bankutskriften. 300 kr per måned gir 3 600 kr i årsutgift. Undersøk hvem som er riktig kjøper og få fakturaen rettet ved behov. Utgiften er ikke det samme som skattebesparelsen.", "kost", "5:11–13;2:10", "abonnement,fast trekk,månedspris", ""], ["Bilag", "Når et kjøp blir en eiendel", "Ved kostpris fra 30 000 kr og forventet brukstid på minst tre år skal et verdiforringende driftsmiddel normalt avskrives skattemessig. Ta med anskaffelseskostnader og MVA som ikke er fradragsberettiget. Oppgi saldogruppe til kontroll.", "bedrif", "5:1–4;4:10–11", "avskriv,driftsmiddel,anleggsmiddel,varebil,bilkjøp,kjøp av bil", "!"], ["Bilag", "Utstyr kjøpt som et sett", "Vurder om kamera, objektiv og annet utstyr fungerer selvstendig. Et samlet driftsmiddel blir ikke flere småkjøp fordi fakturaen har flere linjer. Oppgi hva som hører sammen.", "bedrif", "4:8–11", "kamerautstyr,kamerahus,objektiv,utstyrspakke,komponenter", "!"], ["Bilag", "Selge privat utstyr til eget AS", "Lag en liste over utstyr, tilstand, kjøpsdato og sammenlignbare bruktpriser. Dokumenter reell overføring og markedspris med avtale. Avklar gevinst, nærståenderegler og tidligere fradrag. Privat selger gir normalt ingen inngående MVA.", "bedrif", "3:4–6", "brukt utstyr,privat utstyr,eget utstyr,eget verktøy,finn.no,bruktpris", "!"], ["Bilag", "Kjøp betalt før oppstart", "Sjekk kvitteringer fra etableringen og om utstyret allerede er brukt privat. Avklar riktig år, verdi og om det gjelder et kjøp, et innskudd eller en refusjon. ENK og eier er samme rettssubjekt.", "enk", "3:5–6;2:3", "etablering,oppstart,innskudd", ""], ["Bilag", "Dato, deltakere og formål", "Legg ved kvittering, agenda og navn på deltakere. Skill kunder fra kolleger og private gjester. Inntektsfradrag, skattepliktig fordel og MVA må vurderes hver for seg.", "repres", "2:2–3;3:5", "restaurant,representasjon,kundemiddag,servering", "!"], ["Bolig", "Eget rom som hjemmekontor", "Noter areal, bruk og arbeidstid. Et rom som også er gjesterom eller stue oppfyller normalt ikke kravet om eksklusiv bruk. Sammenlign aktuelle standardsatser og dokumenterte kostnader uten dobbeltføring.", "bruke-", "3:15–18;5:6,20", "hjemmekontor,kontor hjemme,gjesterom", "!"], ["Bolig", "Boligkostnader i ENK", "Du kan ikke leie av deg selv. Skill ut kostnader som gjelder næringsdelen. Undersøk strøm, forsikring, vedlikehold, felleskostnader og eiendomsskatt. Dokumenter beregningen og unngå samme kostnad i både standardfradrag og faktiske utgifter.", "bruke-", "5:20;3:16–18", "strømregning,eiendomsskatt,felleskostnad,boligforsikring,vedlikehold av bolig", "!"], ["Bolig", "Verksted eller hybel til eget AS", "Dokumenter selskapets behov, faktisk disposisjonsrett, standard, adkomst, skriftlig leiekontrakt og sammenlignbar markedsleie. Overpris eller et uekte leieforhold kan bli lønn eller utbytte. Vurder skatt for utleier og senere boligsalg separat.", "bruke-", "3:2–5", "hybel,utleiedel,leie til eget,leie av eier,verksted hjemme", "!"], ["Bolig", "Når du selv leier boligen", "Sjekk retten til fremleie og hva selskapet faktisk disponerer. Arealandelen alene avgjør ikke skattefrihet. Avklar om dette er leie, kostnadsdekning eller lønn før betaling.", "bruke-", "3:15–18", "fremleie,husleie,leilighet,leier bolig", "!"], ["Bilag", "Kjørebok for privatbil i ENK", "Ved under 6 000 km næringskjøring med privatbil kan fradraget normalt regnes med 3,50 kr per km. 4 800 km gir 16 800 kr i kostnad. Før dato, fra–til, formål og distanse. Dette er et fradrag i ENK.", "privbil", "3:8–12", "kjørebok,privatbil,kjøregodtgjørelse,kilometer,yrkeskjøring", "ENK"], ["Bilag", "Sjekk om bilen er næringsbil", "Ved 6 000 km eller mer i næring må klassifiseringen vurderes på nytt. Sjekk også samlet bruk, flere års kjøremønster, private fordeler og faktiske kostnader før du velger metode.", "mixbil", "3:10", "næringsbil,yrkesbil,6000 km,6 000 km,firmabil", "!"], ["Lønn", "Privatbil brukt som ansatt", "Dokumenter yrkeskjøringen med dato, reiserute, formål og kilometer. Skill pendling fra kundebesøk. Eksempel ved 3,50 kr per km er 700 kr for 200 km. Skill eventuell skattepliktig del i lønnssystemet.", "trekk", "3:8–12;1:5", "kjørebok,kjøregodtgjørelse,privatbil,kilometer", "AS"], ["Lønn", "Mobil og bredbånd samlet", "Sjekk hvilke EK-tjenester som brukes i arbeidet. Privat tilgang kan utløse fordelsbeskatning med samlet tak på 4 392 kr per år etter ordinære regler. Avklar abonnementseier, måneder, refusjon og privatandel. MVA følger faktisk bruk.", "telefo", "4:12–14", "internett,bredbånd,telefoni,mobilabonnement,fiber,ek-tjeneste", "!"], ["MVA", "Rådgivning, kurs eller nettilgang?", "Vurder hver leveranse. Konsulentarbeid er normalt avgiftspliktig. Undervisning kan være unntatt. For innspilte kurs må du vurdere selvstudium, oppfølging og interaksjon. Splitt ulike ytelser og dokumenter vurderingen.", "kurs", "4:12–14", "undervisning,nettkurs,kursavgift,opplæring,webinar,selvstudium,innspilt kurs", "!"], ["MVA", "Fordeling ved delt virksomhet", "Henfør direkte kostnader først. Fordel fellesanskaffelser etter antatt bruk i registrert virksomhet med dokumentert nøkkel. En 50/50-fordeling av inntekter er ikke nødvendigvis riktig for telefon eller programvare.", "delt", "4:12–14", "delt virksomhet,felleskostnad,fellesanskaffelse,blandet,avgiftsunntatt,unntatt mva", "!"], ["MVA", "To selskaper og felles innkjøp", "Avklar hvem som kjøper, benytter og betaler. Dokumenter eventuell viderefakturering og avtale mellom selskapene. Å flytte fakturaen til en MVA-registrert enhet gir ikke i seg selv fullt fradrag.", "delt", "4:13–14", "søsterselskap,internt salg,konsernintern,viderefakturering,to selskaper", "!"], ["Lønn", "Overtidsmat utenfor hjemmet", "Ved minst 10 timers sammenhengende arbeid utenfor hjemmet kan arbeidsgiver normalt dekke ett dokumentert måltid inntil 200 kr i 2026. Noter start, slutt og arbeidssted. Udokumenterte matpenger behandles som lønn. Avklar overskytende beløp. Normalt ingen fradragsrett for inngående MVA på kost til ansatte.", "overtid", "3:20–22", "overtidsmat,overtidsmiddag,mat ved overtid,kveldsmat,takeaway", "!"], ["Lønn", "Gaver og gavekort", "Før årsoversikt per mottaker, inkludert relevante tredjepartsgaver. Ordinære gaver i arbeidsforhold kan være skattefrie opptil 5 000 kr per år. Unngå kontanter og gavekort som kan innløses i penger. Avklar verdi over grensen i lønnssystemet.", "gaver-", "3:4,22;2:8", "gavekort,julegave,bursdagsgave,ansattgave,skattefri gave", "!"], ["Lønn", "Personalrabatt og ubrukt gavegrense", "Sjekk at varer eller tjenester omsettes i virksomheten eller konsernet. Bruk markedspris i sluttbrukermarkedet. Ordinær rabattgrense er 10 000 kr i året. Med ubrukt gavegrense kan det være rom for totalt 15 000 kr. Dokumenter begge deler én gang.", "gaver-", "3:22–23", "personalrabatt,ansattrabatt,uttak fra lager", "!"], ["Lønn", "Videresalg etter personalrabatt", "Avklar vilkårene før uttak med sikte på videresalg. Salg av private bruksting og planlagt videresalg kan behandles forskjellig. Dokumenter bruk, inngangsverdi og salgspris. Ikke legg til grunn at gevinsten automatisk er skattefri.", "sklov", "3:23", "videresalg,selge videre,privat salg", "!"], ["Lønn", "Styreverv og gaver til nærstående", "Velg styremedlemmer for reelle oppgaver. Dokumenter valg, ansvar og arbeid. Sjekk gavevilkårene for hvert styremedlem, også for eier, og samle ytelser fra samme selskap. Et verv er ikke en fullmakt til å dekke private gaver.", "gaver-", "1:8;3:4–5,22", "styremedlem,styregave,partner i styret,styreverv", "!"], ["Bilag", "Styremiddag eller privat middag?", "Lagre innkalling, protokoll, deltakere og kostnad per person. Vurder møtets formål og rimelighet. Et måltid med partner blir ikke automatisk fradragsberettiget ved å omtale det som et styremøte. Unngå fradrag for inngående MVA på servering.", "repres", "3:5;2:10", "styremøte,styremiddag,styresamling,styrelunsj", "!"], ["Bilag", "Fagreise med venner eller nettverk", "Dokumenter det faglige hovedformålet før avreise, med program, arbeidstid, deltakere og leveranser. Fordel felleskostnader. Hold private dager, ledsagere og fritidsaktiviteter utenfor. Et møterom alene dokumenterer ikke næringsformål.", "sklov", "4:19–21", "mastermind,studietur,konferanse,fagreise,jobbreise,vennetur,nettverkstur,seminar", "!"], ["Lønn", "Lønn til barn og ungdom", "Kontroller alder, lovlige oppgaver, arbeidstid, sikkerhet og nødvendig samtykke. Dokumenter arbeid, timer, rimelig sats og betaling til barnet. Kontroller skattekort og rapportering. Førerkort, bil og konfirmasjonsgaver er normalt private kostnader.", "aml", "5:5–6;4:5–6", "barn,ungdom,førerkort,konfirmasjon,sommerjobb,lommepenger", "!"], ["Lønn", "Frikort gjelder samlet inntekt", "Sjekk alle arbeidsgivere, feriepenger og andre inntekter. Fordel frikortet og bestill skattekort ved forventet overskridelse. Frikort fritar ikke arbeidsgiver fra ordinære rapporteringsplikter. Vurder særregler for barn.", "frikort", "4:5–6;5:6", "frikort,sommerjobb,lønn til barn", ""], ["Lønn", "Arbeid utført av partner i AS", "Avtal reelle oppgaver, forsvarlig lønn og arbeidstid. Dokumenter arbeidsavtale, timelister og bankbetaling. Sammenlign samlet kostnad med arbeidsgiveravgift, feriepenger og pensjon. Lønn kan ikke flyttes fritt for å utnytte minstefradrag eller trinn.", "trinn", "4:2–4", "ektefelle,samboer,partnerlønn,familielønn", "AS"], ["Skatt", "Ektefelles innsats i ENK", "Før arbeidslogg med oppgaver, timer, kompetanse og ansvar. Vurder fordeling av næringsinntekt etter faktisk innsats. Ektefelle behandles normalt ikke som ansatt i ENK. En fast 50/50-fordeling krever reelt grunnlag.", "enk", "3:10–12;4:16–18", "ektefelle,fordele næringsinntekt,ektepar,medhjelpende", "ENK"], ["Lønn", "Samboer i ENK", "Ikke overfør ektefellereglene automatisk til samboer. Ved ordinært ansettelsesforhold må du håndtere lønn, trekk, avgift og rapportering. Avklar særtilfeller og eventuelt felles eierskap.", "enk", "1:6;2:9", "samboer,partnerlønn", "ENK"], ["Skatt", "Pensjonsordning for selvstendig næringsdrivende", "Undersøk frivillig innskuddspensjon. Etter ordinære regler kan beregnet personinntekt før pensjonsfradraget gi grunnlag for sparing på inntil 7 % av inntekt opp til 12 G. Sjekk innbetalingsfrist, binding og virkning på trygderettigheter. Vanlig privat sparing behandles annerledes.", "utgi", "3:8–13", "egen pensjon,innskuddspensjon,pensjonssparing", "ENK"], ["Skatt", "Velg selskapsform ut fra helheten", "Sammenlign ansvar, administrasjon, andre inntekter, lønn, pensjon og hvor mye kapital som kan bli stående i virksomheten. Inkluder omdanningskostnader. Undersøk vilkårene for skattefri omdanning før overføring av eiendeler.", "form", "1:4–5,8;3:15–18;5:13", "omdanning,selskapsform,starte as", ""], ["Skatt", "Sykepenger og dagpenger", "Sjekk rettigheter hos NAV før du bytter organisasjonsform. Reell ansettelse og innrapportert lønn i eget AS kan ha betydning. Eierskap alene gir ingen garanti for dagpenger. For ENK kan særskilt sykepengeforsikring være aktuelt.", "nav", "3:17–18", "dagpenger,sykepenger,nav,permittering", ""], ["Skatt", "Holdingselskap og reinvestering", "Beregn nytten av å beholde kapital i selskapsstrukturen mot kostnader. For kvalifiserende utbytte er normalt 3 % skattepliktig under fritaksmetoden, med unntak. Tap kan være uten fradrag. Privat uttak vurderes separat. Kontroller om reorganiseringen utløser skatt.", "fritak", "1:8", "holding,fritaksmetoden,konsernutbytte", "!"], ["Skatt", "Eieruttak er forskjellig i AS og ENK", "I ENK skattlegges resultatet uavhengig av privatuttaket. I AS må hvert uttak ha dokumentert grunnlag, for eksempel lønn, utbytte eller refusjon. Avstem mellomregning. Unngå å betale private regninger fra firmaets konto.", "enk", "1:6;4:16;5:15–19", "privatuttak,eieruttak,mellomregning", "!"], ["Skatt", "Lønn, utbytte eller kapital til drift?", "Sammenlign med lik kostnadsramme. Ta med selskapsskatt, arbeidsgiverkostnader, personskatt, skjerming, pensjon og likviditet. Ved utbytte må vedtak, utdelingsgrunnlag og forsvarlig egenkapital og likviditet være på plass.", "salg", "1:1–3;2:3;5:15–17,22–24", "utbytte,eierlønn,skjerming", "AS"], ["Lønn", "Trinnskatt og bonus", "Bare inntekten i hvert trinn får satsen for det trinnet. Sammenlign årets samlede personinntekt med oppdaterte grenser. En lønnsgrense på 7,1 G er ingen generell skattefasit. Sjekk pensjonsopptjening og andre ytelser separat.", "trinn", "1:2–3;2:3,9;4:3–4,17", "bonus,trinnskatt,7,1 g,lønnsøkning", ""], ["Lønn", "Bonus innenfor en kostnadsramme", "Start med beløpet firmaet tåler. Trekk inn feriepenger på arbeidsrelatert bonus, arbeidsgiveravgift, avgift av feriepengene og eventuell pensjon før du fastsetter brutto. Avklar opptjening og vedtak før årsskiftet.", "ferie", "3:23–24;4:6", "bonus,resultatlønn,provisjon", ""], ["Lønn", "Styrehonorar er normalt trekkpliktig", "Dokumenter vedtak og hvem som faktisk utførte vervet. Avklar rapportering, trekk og arbeidsgiveravgift med lønnsansvarlig før betaling. Hold refusjon av dokumenterte utlegg separat.", "sklov", "2:9", "styrehonorar,styregodtgjørelse", "!"], ["Plan", "Levering og faktura på hver sin side av nyttår", "Dokumenter faktisk levering og når ubetinget rett til betaling oppstår. Vurder fakturafrist, inntektsår og MVA-periode separat. Et nytt år på fakturaen flytter ikke automatisk inntekten. Ikke tilbakedater eller endre beskrivelsen.", "bokfor", "1:6–7;4:8–10", "årsskifte,nyttår,periodisering,forskuddsfaktura,desember", ""], ["Plan", "Kjøp før årsslutt", "Vurder behov, levering, avskrivning og kontantreserve før du bestiller. Et fullt fradragsberettiget kjøp på 10 000 kr gir normalt 2 200 kr lavere skatt for et AS med tilstrekkelig skattepliktig overskudd. Nettokostnaden er fortsatt 7 800 kr.", "salg", "1:6–7;4:10–11;2:9", "årsoppgjør,årsslutt,nyttår,desember", ""], ["Plan", "Penger på konto er ikke overskudd", "Sett opp en betalingsplan med MVA, forskuddsskatt, lønn, trekk, avgifter og investeringer. Hele bilkjøpet kan være betalt selv om bare årets avskrivning gir fradrag. Vurder skattereserven før uttak.", "bedrif", "5:1–4;4:10", "likviditet,bilkjøp,skattereserve,restskatt", ""], ["Plan", "Søk støtte før prosjektstart", "Søk etter kommunale næringsfond, regionale ordninger og fylkets støtte til bedriftsintern opplæring (BIO). Sjekk geografi, søknadsfrist og krav til egenfinansiering før du bestiller. Lagre tilsagn og rapporteringsfrister.", "reg", "1:7–8", "næringsfond,tilskudd,bedriftsintern opplæring", ""], ["Plan", "Innovasjon Norge og andre tilskudd", "Lag prosjektbudsjett, milepæler og dokumentasjon av støtteberettigede kostnader. Kontroller om arbeidet kan starte før søknad eller tilsagn, hvordan annen støtte skal oppgis og hvordan beløpet skal skattlegges.", "innov", "1:7", "innovasjon norge,tilskudd,prosjektstøtte", ""], ["Plan", "Få en konkret vurdering før disposisjonen", "Avklar hvem som håndterer bokføring, lønn og skatteråd. Send spørsmål, alternative beløp og relevante avtaler før signering. Be om en skriftlig vurdering ved nærståendehandel eller uklare vilkår.", "kost", "2:1–4;5:12–13", "skatteråd,skatterådgiver,regnskapsfører", ""], ["Plan", "Skill faktisk gevinst fra utsatt skatt", "Sammenlign bankbeholdningen i firmaet og privat før og etter tiltaket. Ta med arbeidsgiverkostnader, MVA, skatt og fremtidig skatt ved uttak. Skill sparing fra refusjon, utsatt betaling og bundet pensjon. Unngå å telle samme effekt to ganger.", "salg", "1:1,4;3:12–14;5:18–24", "skattebesparelse,utsatt skatt,refusjon", ""], ["Plan", "Følg opp sparingen", "Sammenlign årlig besparelse med hva som faktisk ble satt av til buffer, pensjon eller investering. Test lav, middels og høy avkastning etter kostnader og skatt. Historiske eksempler er ingen garanti.", "utgi", "3:12–14;2:10–12", "avkastning,langsiktig sparing,spareplan", ""]],sourceMap={"sklov": "https://lovdata.no/dokument/NL/lov/1999-03-26-14", "kost": "https://www.skatteetaten.no/bedrift-og-organisasjon/skatt/skattemelding-naringsdrivende/fradrag/", "bedrif": "https://www.skatteetaten.no/bedrift-og-organisasjon/skatt/skattemelding-naringsdrivende/fradrag/eiendeler-utstyr-eiendom/bedriftens-eiendeler/", "enk": "https://info.altinn.no/starte-og-drive/skatt-og-avgift/skatt/skatt-for-enkeltpersonforetak/", "repres": "https://www.skatteetaten.no/bedrift-og-organisasjon/skatt/skattemelding-naringsdrivende/fradrag/representasjon-velferdstiltak-reklame-og-gaver/representasjon/", "bruke-": "https://www.skatteetaten.no/bedrift-og-organisasjon/skatt/skattemelding-naringsdrivende/fradrag/eiendeler-utstyr-eiendom/bruke-egen-bolig-i-naring/", "privbil": "https://www.skatteetaten.no/bedrift-og-organisasjon/skatt/skattemelding-naringsdrivende/fradrag/eiendeler-utstyr-eiendom/bil/bade-privat-og-i-naring/privatbil/", "mixbil": "https://www.skatteetaten.no/bedrift-og-organisasjon/skatt/skattemelding-naringsdrivende/fradrag/eiendeler-utstyr-eiendom/bil/bade-privat-og-i-naring/", "trekk": "https://www.skatteetaten.no/satser/bilgodtgjorelse-kilometergodtgjorelse/", "telefo": "https://www.skatteetaten.no/bedrift-og-organisasjon/skatt/skattemelding-naringsdrivende/fradrag/eiendeler-utstyr-eiendom/telefon-og-internett/", "kurs": "https://www.skatteetaten.no/rettskilder/type/handboker/merverdiavgiftshandboken/gjeldende/M-3/M-3-5/", "delt": "https://www.skatteetaten.no/rettskilder/type/handboker/merverdiavgiftshandboken/gjeldende/M-8/M-8-2/", "overtid": "https://www.skatteetaten.no/satser/overtidsmat/", "gaver-": "https://www.skatteetaten.no/bedrift-og-organisasjon/skatt/skattemelding-naringsdrivende/fradrag/representasjon-velferdstiltak-reklame-og-gaver/gaver-til-ansatte/", "aml": "https://lovdata.no/dokument/NL/lov/2005-06-17-62", "frikort": "https://www.skatteetaten.no/person/skatt/skattekort/frikort/", "trinn": "https://www.skatteetaten.no/satser/trinnskatt/", "utgi": "https://www.skatteetaten.no/bedrift-og-organisasjon/skatt/skattemelding-naringsdrivende/fradrag/utgifter-til-pensjon-sykepenger-og-forsikring/", "form": "https://info.altinn.no/starte-og-drive/starte/valg-av-organisasjonsform/", "nav": "https://www.nav.no/dagpenger", "fritak": "https://www.skatteetaten.no/bedrift-og-organisasjon/skatt/skattemelding-naringsdrivende/fradrag/aksjer/fritaksmetoden/", "salg": "https://info.altinn.no/starte-og-drive/skatt-og-avgift/skatt/skatt-for-aksjeselskap/", "ferie": "https://www.arbeidstilsynet.no/arbeidstid-og-organisering/ferie/feriepenger/", "bokfor": "https://info.altinn.no/starte-og-drive/regnskap-og-revisjon/regnskap/faktura-salgsdokumentasjon/", "reg": "https://www.regionalforvaltning.no/", "innov": "https://www.innovasjonnorge.no/"}
const parts=['','Utbytteskatten var 15 000 kr.','Bør du ha regnskapsfører','Case 1','Case 5','Konfirmasjonsgaver og førerkort']
const refText=r=>r.split(';').map(s=>{const [n,p]=s.split(':');return '«'+parts[n]+'» · PDF-side '+p}).join(' / ')
const weekPlan=['Kartlegg arbeid, bolig, bil, familie og private utlegg. Velg to relevante tips.','Finn bilag for én utgift og avklar ett mulig gode. Sjekk om beløpet er refundert tidligere.','Sammenlign eieruttak, arbeid i familien og planlagte innkjøp. Kontroller leveringsdatoer.','Avstem kontoutskriften. Noter faktisk effekt og neste tiltak. Sett av tid til ny gjennomgang om seks måneder.']
const keyPlan=c=>'pocket-plan-v1-'+c.org
function myPlan(c=current){
 if(protectedMode)return books[c.org]?.plan||{}
 try{return JSON.parse(localStorage.getItem(keyPlan(c)))||{}}catch{return {}}
}
function remember(key,value){
 if(protectedMode)return savePlan(key,value)
 let plan=myPlan();plan[key]=value
 try{localStorage.setItem(keyPlan(current),JSON.stringify(plan))}catch{alert('Kunne ikke lagre tipset lokalt.')}
}
const chosen=(c=current)=>{const p=myPlan(c);return knowledge.filter(t=>p[t[1]])}
function matchBook(note,c=current){
 const str=note.toLowerCase().replace(/\s+/g,' ')
 return knowledge.filter(t=>(!['AS','ENK'].includes(t[6])||!['AS','ENK'].includes(c.legal)||t[6]===c.legal)&&t[5].split(',').some(k=>k.length<5?str.split(/[^a-zæøå0-9]+/).includes(k):str.includes(k)))
}
function bookCard(t,compact=false){
 const [cat,title,msg,src,pages,terms,flag]=t
 let url=sourceMap[src],domain=new URL(url).hostname.replace('www.','')
 return '<div class="tip bookTip"><small>'+cat+(flag==='!'?' · Kontroller vilkår':flag?' · '+flag:'')+'</small><h3>@[lightbulb]'+title+'</h3><p>'+msg+'</p><a target="_blank" rel="noopener noreferrer" href="'+url+'">Veiledning · '+domain+' ↗</a><small>'+refText(pages)+'</small>'+('<label class=row><input type=checkbox data-save="'+knowledge.indexOf(t)+'" '+(myPlan()[title]?'checked':'')+'>Ta opp med regnskapsfører</label>')+'</div>'
}
function related(str){
 let found=matchBook(str)
 if(!found.length)return ''
 return bookCard(found[0],true)+(found.length>1?'<details><summary>Flere treff ('+(found.length-1)+')</summary>'+found.slice(1).map(t=>bookCard(t,true)).join('')+'</details>':'')
}
function updatePlan(){
 const p=myPlan()
 $('steps').innerHTML=weekPlan.map((msg,i)=>'<label class=row><input type=checkbox data-step="'+i+'" '+(p['week'+i]?'checked':'')+'><span>Uke '+(i+1)+' · '+msg+'</span></label>').join('')
 $('nextCheck').value=p.date||''
 $('nextMove').value=p.action||''
 $('planTitle').textContent='Min fireukersplan · '+weekPlan.filter((_,i)=>p['week'+i]).length+' av 4'
 $('planList').textContent=chosen().map(t=>t[1]).join(' · ')||'Merk rådene du vil ta opp med regnskapsføreren.'
 $('reviewCount').textContent='Spørsmål til regnskapsfører ('+chosen().length+')';$('consult').disabled=!chosen().length
 $('consult').textContent='Last ned sjekkliste ('+chosen().length+')'
}
function consultText(c){
 return ['SPØRSMÅL TIL REGNSKAPSFØRER · '+c.firm+' · '+c.org,'Valgt av bruker. Vurder faktiske forhold og inntektsår før eventuell føring.',...chosen(c).map(t=>'\r\n'+t[1]+'\r\n'+t[2]+'\r\n'+sourceMap[t[3]]+'\r\n'+refText(t[4]))].join('\r\n')
}
$('steps').onchange=e=>{remember('week'+e.target.dataset.step,e.target.checked);updatePlan()}
$('nextCheck').onchange=e=>remember('date',e.target.value)
$('nextMove').oninput=e=>remember('action',e.target.value)
$('consult').onclick=()=>downloadText('Sjekkliste-'+current.org+'.txt',consultText(current))
for(const id of ['tips','paytips','answer'])$(id).onchange=e=>{
 const index=e.target.dataset.save
 if(index===undefined)return
 const title=knowledge[index][1]
 remember(title,e.target.checked);updatePlan()
 const saved=!!myPlan()[title]
 e.target.checked=saved
 toast(saved?'Lagt til i spørsmålene til regnskapsfører':'Fjernet fra spørsmålene til regnskapsfører')
}
$('rules').onchange=e=>{let i=e.target.dataset.save;if(i!==undefined){remember(knowledge[i][1],e.target.checked);updatePlan();if($('topic').value==='Mine spørsmål')tipsPage()}}
$('partSelect').onchange=tipsPage
let limit=6,filterKey=''
$('more').onclick=()=>{limit+=6;tipsPage()}
function drawBook(q,cat,other){
 const scope=$('partSelect').value,p=myPlan()
 const textMatch=x=>q.trim().split(/\s+/).every(w=>x.toLowerCase().includes(w))
 const found=knowledge.filter(t=>(!scope||t[4].split(';').some(s=>s.startsWith(scope+':')))&&(cat==='Alle'||cat===t[0]||cat==='Mine spørsmål'&&p[t[1]])&&textMatch([t[0],t[1],t[2],t[5],refText(t[4]),t[6]].join(' ')))
 const more=scope?[]:other.filter(t=>(cat==='Alle'||cat===t[0])&&textMatch(t.slice(0,3).join(' ')))
 $('found').textContent=found.length+' boktips · '+more.length+' andre råd'
 const key=JSON.stringify([q,cat,scope,current.org])
 if(filterKey!==key){limit=6;filterKey=key}
 const total=found.length+more.length
 $('more').hidden=limit>=total
 $('more').textContent='Vis flere tips ('+(total-limit)+' igjen)'
 $('rules').innerHTML=found.slice(0,limit).map(t=>bookCard(t)).join('')+more.slice(0,Math.max(0,limit-found.length)).map(card).join('')||'Ingen treff. Prøv et annet ord eller vis alle kategorier.'
}
const lastCompany=()=>{if($('steps').dataset.org!==current.org){$('steps').dataset.org=current.org;$('partSelect').value='';$('topic').value='Alle';$('searchTips').value='';$('mySteps').open=false}}

function tipsPage(){
 lastCompany();updatePlan();
 const c=current,all=mine(),p=cash(c.profit),l=cash(c.loss),paid=cash(c.prepaid)
 $('context').textContent=c.firm+' · '+(c.year||2026)+' · Estimater fra utkast og firmakort'
 let delta=0,unknown=0
 for(let a of all.filter(a=>a.date.startsWith(c.year||'2026'))){
 if(manualAllocation(a)&&!entryBlock(a,c))delta-=a.review.allocation.tax
 else if(grossReview(a)&&!entryBlock(a,c))continue
 else if(a.confirmed&&!entryBlock(a,c))delta+=(a.sales?1:-1)*a.tax
 else if(a.rate!=='0')unknown++
 }
 let info='Oppgi forventet skattemessig resultat, underskudd og betalt skatt i firmakortet for et AS-estimat. Bruk 0 der det er relevant.'
 if(c.legal==='ENK')info='ENK beskattes hos eieren. Avklar forskuddsskatt ut fra samlet personlig inntekt.'
 else if(c.legal==='AS'&&c.year==='2026'&&[p,l,paid].every(a=>a!==null)){
 let tax=Math.round(Math.max(0,p-l)*.22)
 info='Beregnet ordinær AS-skatt '+money(tax)+' · Etter innbetalinger '+money(tax-paid)+' · Forutsetter fullt anvendbart underskudd og ingen andre justeringer.'
 }
 $('finance').innerHTML='<p>Utgående minus inngående MVA · bekreftede utkast for året</p><strong>'+money(delta)+'</strong><p>'+unknown+' utkast med uavklart MVA. Avstem mot hovedboken per termin.</p><div class=between>'+info+'</div>'
 let recommendations=[]
 if(c.org==='demo')recommendations.push(['Start med eget firmakort','Velg Firma og registrer et selskap med testdata. Tipsene tilpasses selskapsform, MVA-status og utkast.'])
 if(c.legal==='AS'&&l>0&&p>0&&c.year==='2026')recommendations.push(['Sjekk en mulig skattevirkning på '+money(Math.round(p*.22)-Math.round(Math.max(0,p-l)*.22)),'Dette er forskjellen i beregnet skatt med og uten fremført underskudd. Beløpet er allerede med i estimatet ovenfor. Kontroller skattemeldingen fra i fjor.'])
 if(c.registered!=='Ja')recommendations.push(['Følg MVA-grensen','Sammenlign samlet relevant omsetning de siste 12 månedene med registreringsgrensen. Ta med salg fra andre systemer.'])
 const missing=all.filter(a=>!a.sales&&!a.attachment)
 if(missing.length)recommendations.push(['Finn '+missing.length+' manglende bilag','Be om kopi for kjøp på totalt '+money(missing.reduce((n,a)=>n+a.cents,0))+'. Beløpet er kjøpssum, ikke beregnet fradrag.'])
 if(ownPay().some(a=>cash(a.a.bonus)>0))recommendations.push(['Kontroller bonus','Bekreft grunnlaget for feriepenger, trekk og pensjon i lønnssystemet før utbetaling.'])
 if(myPlan().date&&myPlan().date<=today())recommendations.push(['Tid for gjennomgang','Gå gjennom planen og oppdater kontrollpunkt og dato.'])
 if(c.legal==='ENK')recommendations.push(extra[12].slice(1,3))
 $('priorities').innerHTML=recommendations.map(t=>tip(t)).join('')
 let q=$('searchTips').value.toLowerCase(),cat=$('topic').value
 let tips=[...extra.filter((_,i)=>![0,1,2,3,4,9+4,14].includes(i)),...guide.map(([t,b,s],i)=>[[5,0].includes(i)?'Bilag':'MVA',t,b,s])]
 drawBook(q,cat,tips)
}
$('topic').onchange=$('searchTips').oninput=tipsPage
function newPay(){
 W.reset();payId='';w.day.value=today();w.aga.value=current.aga||'';w.holiday.value=current.holiday||'';payView()
}
const ownPay=()=>wages.filter(x=>x.org===current.org)
function payroll(){
 const a=Object.fromEntries(new FormData(W)),[base,bonus,ded,h,r,o]=['base','bonus','ded','holiday','aga','otp'].map(k=>cash(a[k]))
 const gross=base+bonus,issues=[],calcOk=[base,bonus,ded,h,r].every(n=>n!==null&&n>=0)&&gross>0&&ded<=gross&&h<=10000&&r<=10000&&(!a.otp||o!==null&&o>=0)
 if(!calcOk)issues.push('Fyll ut gyldige beløp og satser. Oppgi null når det er riktig. Trekket kan ikke overstige brutto.')
 if(bonus>0&&a.kind!=='Personlig arbeidsinnsats')issues.push('Feriepengegrunnlaget for bonus må avklares. Beregningen inkluderer bare fastlønn i dette grunnlaget.')
 if(!a.otp)issues.push('Pensjon og tilhørende avgift mangler i estimatet.')
 issues.push(...payRules(a,current))
 if(!current.unit||!current.zone)issues.push('Oppgi virksomhetsnummer og avgiftssone på firmakortet.')
 if(![1020,1200,1250,1430].includes(h)||![0,510,640,790,1060,1410].includes(r))issues.push('Kontroller satsene og særregler med lønnsansvarlig.')
 if(!a.day.startsWith('2026'))issues.push('Kontroller regler for valgt år.')
 if(current.legal==='ENK'&&!a.employee)issues.push('Bekreft at dette gjelder en ansatt og ikke eiers eget uttak.')
 const holiday=Math.round((base+(a.kind==='Personlig arbeidsinnsats'?bonus:0))*h/10000),aga=Math.round(gross*r/10000),reserve=Math.round(holiday*r/10000),pens=Math.round(o*r/10000)
 
 const values={'Brutto':gross,'Forskuddstrekk':ded,'Etter trekk':gross-ded,'Feriepenger avsatt':holiday,'Arbeidsgiveravgift':aga,'Avgift på feriepenger':reserve,'Pensjon inkl. avgift':o+pens,'Anslått kostnad':gross+holiday+aga+reserve+o+pens}
 const post=[['5000 Lønn og bonus',gross],['2600 Forskuddstrekk',-ded],['2930 Skyldig lønn',ded-gross],['5020 Feriepenger',holiday],['2940 Skyldige feriepenger',-holiday],['5400 Arbeidsgiveravgift',aga],['2770 Skyldig avgift',-aga],['5405 Avgift av feriepenger',reserve],['2780 Påløpt avgift',-reserve]]
 return {a,values,issues,calcOk,post}
}
function deadlines(day){
 const off=['2026-01-01','2026-04-02','2026-04-03','2026-04-06','2026-05-01','2026-05-14','2026-05-17','2026-05-25','2026-12-25','2026-12-26','2027-01-01']
 function workday(d){while([0,6].includes(d.getUTCDay())||off.includes(d.toISOString().slice(0,10)))d.setUTCDate(d.getUTCDate()+1);return d.toLocaleDateString('nb-NO',{timeZone:'UTC'})}
 if(!day.startsWith('2026'))return 'Kontroller frister for aktuelt år.'
 let t=new Date(day+'T00:00Z'),next=new Date(Date.UTC(2026,t.getUTCMonth()+1,5))
 const employer=new Date(Date.UTC(2026,2*(1+Math.floor(t.getUTCMonth()/2)),15))
 t.setUTCDate(t.getUTCDate()+1)
 return 'Forskuddstrekk normalt innen '+workday(t)+'. A-melding normalt innen '+workday(next)+'. Arbeidsgiveravgift normalt innen '+workday(employer)+'. Kontroller bankens betalingsfrist.'
}
function payView(){
 $('employeeRow').hidden=current.legal!=='ENK'
 $('paySave').textContent=payId?'Lagre endringer':'Lagre lønnsutkast'
 let {a,values,issues,calcOk}=payroll()
 $('bonusRow').hidden=!cash(a.bonus)
 $('netpay').textContent=calcOk?money(values['Etter trekk']):'–'
 $('cost').innerHTML=calcOk?Object.entries(values).filter(([k])=>k!=='Etter trekk').map(([k,n])=>'<div class=between>'+k+'<b>'+money(n)+'</b></div>').join(''):'<p>Fyll inn beløpene for å se kostnaden.</p>'
 const d=w.day.value
 const deadline=d.startsWith('2026')&&d.length===10?deadlines(d):''
 $('paytips').innerHTML=(deadline?tip(['Frister for lønn',deadline]):'')+(a.emp||cash(a.base)||cash(a.bonus)?issues:[]).map(m=>tip(['Til kontroll',m],true)).join('')+related(a.memo+(cash(a.bonus)>0?' bonus':''))+card(extra[6])+card(extra[7])
}
function wagePage(){
 $('pfirm').textContent=current.firm+' · Ordinær kontantlønn. Andre trekk, naturalytelser og ferieoppgjør håndteres i lønnssystemet.'
 payView();$('payList').replaceChildren();$('payExport').disabled=!ownPay().length
 for(let x of ownPay()){
 let el=document.createElement('div');el.className='card item';el.innerHTML='<b>'+esc(x.a.emp)+' · '+esc(x.a.day)+' · '+money(x.values.Brutto)+'</b><p>'+payBlocks(x).length+(payBlocks(x).length===1?' merknad':' merknader')+'</p><div class=row><button>Rediger</button><button>Slett</button></div>'
 el.firstElementChild.nextElementSibling.nextElementSibling.children[0].onclick=()=>{if(!discardWage())return;payId=x.id;restoreWage(x.a);payView();window.scrollTo(0,0)}
 el.querySelector('button:last-child').hidden=protectedMode&&!isOwner()&&(approved(x)||x.author!==identity.user)
 el.querySelector('button:last-child').onclick=async()=>{if(confirm('Slette dette lønnsutkastet?')){await dbop('wages',s=>s.delete(x.id));wages=wages.filter(y=>y.id!==x.id);if(payId===x.id)newPay();wagePage()}}
 addReview(el,'wages',x,payBlocks(x,false))
 $('payList').append(el)
 }
}
function wageDirty(){return !!(payId||w.emp.value||w.memo.value||cash(w.bonus)||cash(w.base)||w.ded.value||w.otp.value)}
function discardWage(){return !wageDirty()||confirm('Erstatte lønnsutkastet? Ulagrede endringer går tapt.')}
W.oninput=payView;$('payReset').onclick=()=>{if(discardWage())newPay()}
W.onsubmit=async e=>{
 e.preventDefault()
 const x=payroll()
 if(!x.calcOk||!x.a.emp.trim()||!x.a.memo.trim())return alert('Kontroller beløp, ansattnummer og periode.')
 x.basis=payBasis(current);x.org=current.org;x.id=payId||crypto.randomUUID();x.profile=[current.unit,current.zone,current.pension].join(' / ')
 if(ownPay().some(y=>y.id!==x.id&&y.a.day===x.a.day&&y.a.emp.trim()===x.a.emp.trim()))return alert('En lønnspost finnes allerede for samme person og dato. Rediger den eksisterende posten.')
 try{await dbop('wages',s=>s.put(x))}catch{return alert('Lagring feilet.')}
 wages=[x,...wages.filter(y=>y.id!==x.id)];if(x.org===current.org){newPay();wagePage();toast('Lønnsutkast lagret · '+current.firm)}else payDrafts.delete(x.org)
}
function downloadText(name,txt){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\uFEFF'+txt],{type:'text/plain;charset=utf-8'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
$('payExport').onclick=async()=>{
 if(!await verifyCurrent())return
 let out=['LØNNSUTKAST · '+current.firm+' · '+current.org,'Kun til kontroll i lønnssystemet. Ingen innsending eller betaling. Kontroller skattekort, arbeidsforhold, ytelser, OTP og avgiftsgrunnlag. Pensjon og avgift på pensjon er kun kostnadsestimat og må avstemmes med leverandørfaktura.','Trekk betales normalt første virkedag etter lønn i 2026. A-melding normalt den 5. i neste måned.']
 for(let x of ownPay()){
 let a=x.a
 const blocks=payBlocks(x)
 if(blocks.length){out.push('',a.emp+' / '+a.day+' · HOLDT TILBAKE',...blocks);continue}
 out.push(reviewLabel(x),a.exception?'Dokumentert særregel · '+a.exception:'')
 out.push('','=== '+a.emp+' / '+a.day+' ===',deadlines(a.day),a.memo,'Virksomhet / sone / pensjon: '+x.profile,'Lønn '+a.base+' · Bonus '+a.bonus+' '+(cash(a.bonus)?a.kind:''),'Feriepenger '+a.holiday+' % · AGA '+a.aga+' % · Pensjon '+(a.otp||'ukjent'),...Object.entries(x.values).map(([k,n])=>k+' '+money(n)),...x.issues,...matchBook(a.memo+(cash(a.bonus)>0?' bonus':'')).map(t=>'Til vurdering · '+t[1]+' – '+t[2]),...x.post.filter(t=>t[1]).map(([k,n])=>(n>0?'Debet ':'Kredit ')+k+' '+money(Math.abs(n))))
 }
 downloadText('Lonn-'+current.org+'.txt',out.join('\r\n'))
}
const payDrafts=new Map()
function changeWage(c){
 if(current.org===c.org)return
 payDrafts.set(current.org,[payId,Object.fromEntries(new FormData(W))])
 const d=payDrafts.get(c.org);payDrafts.delete(c.org);W.reset();payId=d?.[0]||'';w.day.value=today();w.aga.value=c.aga||'';w.holiday.value=c.holiday||''
 if(d)restoreWage(d[1])
}
function checks(a,all,c){
 if(manualAllocation(a)||grossReview(a)&&canGross(a))return all.some(b=>b.id!==a.id&&b.sales===a.sales&&b.party===a.party&&a.date===b.date&&b.cents===a.cents)?['Mulig duplikat']:[]
 const out=a.advice.map(i=>(typeof i==='number'?guide[i]:i).slice(0,2).join(' – ')).filter(t=>!t.startsWith('Mulig duplikat'))
 if(all.some(b=>b.id!==a.id&&b.sales===a.sales&&b.party.trim().toLowerCase()===a.party.trim().toLowerCase()&&a.date===b.date&&b.cents===a.cents))out.push('Mulig duplikat')
 if(a.sales&&(!c.bank||!c.addr||!c.legal))out.push('Kontroller bank, adresse og organisasjonsform i firmakortet.')
 if(a.confirmed&&(c.registered!=='Ja'||c.since&&a.date<c.since))out.push('MVA-status eller dato avviker. Oppdater utkastet.')
 if(!a.lines.length||a.lines.some(l=>!/^\d{4} /.test(l[1])))out.push('Kontering ufullstendig.')
 if(a.rate==='0'&&!out.some(t=>t.includes('Uten MVA')))out.push('Kontroller grunnlag for behandling uten MVA.');if(a.confirmed&&matchBook(a.note,c).some(t=>t[6]==='!'))out.push('Åpne og kontroller tidligere bekreftet MVA på nytt.');if(entryBlock(a,c,false))out.push(entryBlock(a,c,false));if(!a.sales&&!a.reference)out.push('Kontroller bilagsreferanse.')
 for(const t of matchBook(a.note,c))if(t[6]==='!')out.push(t[1]+' – '+t[2])
 return out
}
function expandMenu(open){
 $('moreNav').parentNode.classList.toggle('expanded',open)
 $('moreNav').setAttribute('aria-expanded',String(open))
 $('moreNav').lastChild.textContent=open?'Lukk':'Mer'
}
$('moreNav').onclick=()=>expandMenu($('moreNav').getAttribute('aria-expanded')!=='true')
document.addEventListener('keydown',e=>{if(e.key==='Escape')expandMenu(false)})
function page(i){expandMenu(false);if(protectedMode&&!inBook())i=3;else if(protectedMode&&i===2&&!['eier','regnskap'].includes(books[current.org].role))i=3;else if(protectedMode&&i===5&&books[current.org].role==='registrer')i=1;else if(protectedMode&&books[current.org].role==='lonn'&&[0,1].includes(i))i=4;if(i===4&&!canPayroll())i=5;renderOrders(i);renderCalendar(i);if(i===5)hub();if(!i)draw();nav.forEach((b,j)=>b.setAttribute('aria-current',i===j?'page':'false'));document.querySelectorAll('section').forEach((s,j)=>s.hidden=j!==i);nav.forEach((b,j)=>b.classList.toggle('active',i===j));if(i===1)archive();if(i===3){portfolio();settings()}if(i===4)wagePage();if(i===2){renderAdvice();tipsPage()}window.scrollTo(0,0)}
nav.forEach((b,i)=>b.onclick=()=>page(i))
function reset(s){stopReading();clearBrreg();editedDate=false;paymentEdited=false;$('brDetails').open=false;$('scanRaw').open=false;sales=s;editing='';attachment=null;f.reset();v.orderId.value='';v.date.value=today();tabs.forEach((b,i)=>(b.classList.toggle('active',!!i===s),b.setAttribute('aria-pressed',!!i===s)));$('buy').hidden=$('payment').hidden=s;$('sale').hidden=!s;$('sale').querySelectorAll('input').forEach(a=>a.required=s);$('partyLabel').textContent=s?'Kunde':'Leverandør';v.party.placeholder=s?'Kundens navn':'F.eks. Elkjøp';$('amountLabel').textContent=s?'Beløp ekskl. MVA (kr)':'Beløp inkl. MVA (kr)';v.note.placeholder=s?'Hva leverte du? Oppgi antall eller timer og pris.':'Hva kjøpte du, og hva skal det brukes til?';$('notice').textContent='';draw()}
const parked=new Map(),draftKey=type=>current.org+'/'+type
function snapshot(){
 return {editing,attachment,editedDate,paymentEdited,registryInfo,fields:[...f.querySelectorAll('input:not([type=file]),textarea,select')].map(el=>[el.name,el.type==='checkbox'?el.checked:el.value])}
}
function dirty(d){
 return !!(d&&(d.attachment||d.editing||d.fields.some(([k,x])=>k==='date'?x!==today():k==='pay'?x!==v.pay.options[0].value:!!x)))
}
function mayReplace(type){
 return !dirty(type===sales?snapshot():parked.get(draftKey(type)))||confirm('Erstatte det åpne utkastet? Ulagrede endringer i dette skjemaet vil gå tapt.')
}
function swap(type){
 if(sales===type)return
 const prev=snapshot()
 if(dirty(prev))parked.set(draftKey(sales),prev)
 const d=parked.get(draftKey(type))
 parked.delete(draftKey(type))
 reset(type)
 if(!d)return
 editing=d.editing;attachment=d.attachment;editedDate=!!d.editedDate;paymentEdited=!!d.paymentEdited;restoreRegistry(d.registryInfo)
 for(const [k,x] of d.fields)v[k][typeof x==='boolean'?'checked':'value']=x
 draw()
}
tabs.forEach((b,i)=>b.onclick=()=>swap(!!i))
function attach(a,demo=false){if(a&&(!['image/jpeg','image/png','application/pdf'].includes(a.type)||a.size>10000000||!a.size))return alert('Velg en gyldig JPG, PNG eller PDF inntil 10 MB.');detachSuggestions();attachment=a;v.confirmed.checked=false;$('file').value='';if(a)processFile(a,demo);else draw()}
$('file').onchange=e=>{if(e.target.files.length)attach(e.target.files[0])};$('drop').ondragover=e=>e.preventDefault();$('drop').ondrop=e=>{e.preventDefault();attach(e.dataTransfer.files[0])};$('removeFile').onclick=()=>attach(null)
const panel=$('panel'),content=$('panelBody')
let previewURL='',lastFile=null,thumbURL='',toastTime
function toast(msg){
 clearTimeout(toastTime)
 $('toast').textContent=msg;$('toast').hidden=false
 toastTime=setTimeout(()=>$('toast').hidden=true,3200)
}
function modal(title,html){
 $('panelTitle').textContent=title;content.innerHTML=html;panel.showModal();panel.scrollTop=0
}
$('closePanel').onclick=()=>panel.close()
panel.onclose=()=>{content.replaceChildren();if(previewURL)URL.revokeObjectURL(previewURL);previewURL=''}
function showFile(a){
 if(!a)return
 const pdf=a.type==='application/pdf'
 modal('Vedlegg','<p>'+esc(a.name)+'</p><a id="getFile">@[download]Last ned original</a>'+(pdf?'<p>Hvis PDF-en ikke vises her, kan du laste den ned.</p><iframe title="Forhåndsvisning av PDF"></iframe>':'<img alt="Forhåndsvisning av vedlegg">'))
 previewURL=URL.createObjectURL(new Blob([a],{type:pdf?'application/pdf':a.type==='image/jpeg'?'image/jpeg':'image/png'}))
 $('getFile').href=previewURL;$('getFile').download=a.name
 content.querySelector('img,iframe').src=previewURL
}
$('view').onclick=()=>showFile(attachment)
$('clearDraft').onclick=()=>{
 if(!confirm(editing?'Avslutte redigeringen? Ulagrede endringer går tapt.':'Tømme feltene og fjerne eventuelt vedlegg fra dette utkastet?'))return
 reset(sales);tabs[+sales].focus()
}
function drawState(a){
 scanView()
 v.pay.required=!sales&&!!attachment
 $('payerRow').hidden=sales||a.pay!=='Privat utlegg'
 v.payer.required=!$('payerRow').hidden
 $('destination').textContent='Lagrer i '+current.firm
 orderContext(a)
 const prompt=!sales&&(/restaurant|servering|lunsj|middag|representasjon/.test(a.note.toLowerCase())?'Hvem deltok og hva var formålet? Oppgi navn og firma i beskrivelsen.':/verktøy|inventar|laptop|maskin/i.test(a.note)?'Hva skal utstyret brukes til, og hvor lenge forventer du å bruke det?':/hotell|flybillett|taxi/i.test(a.note)?'Hvem reiste, hvor og i hvilket oppdrag?':'')
 $('contextPrompt').hidden=!prompt
 $('contextPrompt').textContent=prompt||''
 $('vatHelp').textContent=!sales&&a.rate!=='0'&&!a.confirmed?'Usikker på MVA? Lagre uten å bekrefte fradrag. Beløpet holdes tilbake til faglig vurdering.':''
 $('brTitle').textContent=sales?'Kontroller kunde i Brreg':v.supplierOrg.value?'Sjekk org.nr. '+v.supplierOrg.value+' i Brreg':'Kontroller leverandør i Brreg'
 $('supplierLabel').hidden=sales
 $('brPrivacy').textContent=(sales?'Bruk ni sifre i kundefeltet ovenfor. ':'')+'Ved oppslag sendes bare organisasjonsnummeret til Brønnøysundregistrene.'
 $('total').classList.toggle('long',a.gross>=10000000);const modified=dirty(snapshot())
 $('clearDraft').hidden=!modified
 $('clearDraft').lastChild.textContent=editing?'Avbryt':'Tøm skjema'

 $('heading').textContent=editing?'Rediger utkast':'Ny registrering'
 $('example').hidden=current.org!=='demo'||sales||editing||!ready||modified
 $('drop').classList.toggle('loaded',!!attachment)
 if(lastFile!==attachment){
  lastFile=attachment
  if(thumbURL)URL.revokeObjectURL(thumbURL)
  $('thumb').hidden=!attachment?.type.startsWith('image/')
  if(!$('thumb').hidden)$('thumb').src=thumbURL=URL.createObjectURL(attachment)
  else $('thumb').removeAttribute('src')
 }
 $('drop').querySelector('small').textContent=attachment?'Velg en annen fil':'Leses på enheten · JPG, PNG eller PDF · maks 10 MB'
 tabs.forEach((b,i)=>b.classList.toggle('hasDraft',parked.has(draftKey(!!i))))
 $('vat').previousElementSibling.textContent=a.rate===''?'MVA ikke valgt':+a.rate&&!a.confirmed?'MVA før bekreftelse':'Beregnet MVA'
}
$('example').onclick=()=>{
 if(sales||current.org!=='demo'||dirty(snapshot()))return
 attach(new File([Uint8Array.from(atob('{{DEMO_RECEIPT}}'),c=>c.charCodeAt(0))],'K-142.png',{type:'image/png'}),true)

}
const categories=[[/programvare|lisens|adobe|microsoft|software|chatgpt/,'6420 Leie av datasystemer'],[/papir|blekk|kontorrekvisita|penn|toner/,'6800 Kontorrekvisita'],[/markedsføring|annonse|reklame/,'7320 Reklame'],[/regnskapsfør|regnskapstjen/,'6700 Revisjon og regnskap'],[/internett|bredbånd|mobilabonnement|telefoni/,'6900 Telefon og internett'],[/porto|frimerke/,'6940 Porto'],[/verktøy|drill/,'6500 Verktøy'],[/skjerm|datamaskin|laptop|\bpc\b|tastatur|stol|skrivebord/,'6540 Inventar'],[/hotell|flybillett|togbillett|taxi|reise/,'7140 Reisekostnad'],[/husleie|kontorleie/,'6300 Leie av lokaler']]
function calc(){
let x=Object.fromEntries(new FormData(f));delete x.file;if(!x.orderId)delete x.orderId;if(sales||x.pay!=='Privat utlegg')delete x.payer;else x.payer=x.payer.trim()
let raw=x.amount.replace(/\s/g,'').replace(',','.'),amount=/^\d{1,10}(\.\d{1,2})?$/.test(raw)?Math.round(Number(raw)*100):0
v.amount.setCustomValidity(amount?'':'Oppgi et positivt beløp med maks to desimaler.')
v.due.setCustomValidity(sales&&x.due<x.date?'Fristen må være etter eller lik datoen.':'')
let n=x.note.toLowerCase(),r=Number(x.rate),registered=current.registered==='Ja',meal=!sales&&/restaurant|servering|lunsj|middag|representasjon|kundemåltid/.test(n),mixed=/privat|blandet|delvis/.test(n),foreign=/utland|utenland|import|eksport|chatgpt|google ads/.test(n),cash=!sales&&x.pay.startsWith('1900'),asset=!sales&&/maskin|utstyr|inventar|verktøy|drill|skjerm|\bpc\b|laptop|møbel/.test(n),risk=matchBook(n).some(t=>t[6]==='!')||(!sales&&((/matvare|dagligvare/.test(n)&&r===25)||(/overnatting|hotell/.test(n)&&r&&r!==12)))||!!(current.since&&x.date<current.since)||/frokost|blandede satser/.test(n)||meal||mixed||foreign||cash&&amount>=1000000||/personbil|gave|flere satser/.test(n)
const scan=!sales&&attachment?scans.get(attachment):null
const conflict=!sales&&registryInfo?.vat===false&&r>0
const amountChanged=scan?.total&&scan.total!==amount&&!scan.currency&&!scan.block
let advice=[],warn=(a,b)=>advice.push([a,b]),ok=r&&registered&&(current.org==='demo'||!!current.since)&&(sales||!!attachment)&&!risk&&!scan?.block&&!conflict
for(const msg of scan?.warnings||[])warn('Kontroller bilaget',msg)
if(amountChanged)warn('Avvik fra avlest beløp','Leseren fant '+money(scan.total)+'. Sjekk beløpet på originalen.')
if(conflict)warn('Kontroller leverandørens MVA-status','Brreg viser ingen registrering i dag. Avklar status på kjøpstidspunktet før fradrag.')
if(registryInfo&&x.party.trim().toLowerCase()!==registryInfo.name.trim().toLowerCase())warn('Navn avviker fra Brreg','Kontroller at '+registryInfo.name+' er riktig motpart.')
if(registryInfo?.flags.length)warn('Kontroller motparten',registryInfo.flags.join(' · '))
if(!sales&&x.supplierOrg&&!orgValid(x.supplierOrg.replace(/\s/g,'')))warn('Kontroller org.nr.','Leverandørens organisasjonsnummer er ugyldig.')
$('confirmRow').hidden=!ok;$('confirmText').textContent=sales?'Salget er avgiftspliktig med valgt sats':'MVA er dokumentert og kjøpet gir fullt fradrag'
if(!ok)v.confirmed.checked=false
let use=ok&&v.confirmed.checked,tax=Math.round(amount*r/(sales?100:100+r)),gross=sales?amount+tax:amount,net=gross-(use?tax:0)
if(mine().some(a=>a.id!==editing&&a.sales===sales&&a.date===x.date&&a.party.trim().toLowerCase()===x.party.trim().toLowerCase()&&amount===a.cents&&amount))warn('Mulig duplikat','Samme dato, motpart og beløp finnes allerede i arkivet.')
if(current.since&&x.date<current.since)advice.push(4);if(!meal&&matchBook(n).some(t=>t[6]==='!'))warn('Kontroller vilkår','Automatisk MVA-forslag er satt på vent. Se relevante råd nedenfor.')
if(sales&&(!x.customer.trim()||(/^\d+$/.test(x.customer.trim())?!orgValid(x.customer.trim()):x.customer.trim().length<6)))warn('Sjekk kunden','Oppgi gyldig organisasjonsnummer eller full adresse.')
if(sales&&x.delivery&&x.date){
 const dt=new Date(x.delivery+'T00:00Z'),end=new Date(Date.UTC(dt.getUTCFullYear(),dt.getUTCMonth()+2,0))
 end.setUTCDate(Math.min(end.getUTCDate(),dt.getUTCDate()))
 if(x.date>end.toISOString().slice(0,10))warn('Kontroller fakturafrist','Normalt skal faktura utstedes snarest og senest én måned etter levering. Avklar unntak.')
}
if(sales&&x.delivery&&x.delivery.slice(0,4)!==x.date.slice(0,4))warn('Levering og faktura gjelder ulike år','Avklar inntektsår, faktureringsfrist og MVA-periode med regnskapsfører.')
if(meal)advice.push(3)
if(cash||(!sales&&amount>=1000000))advice.push(2)
if(mixed||foreign||risk&&!meal&&!cash)warn('Særskilt vurdering','Avklar privatandel, fradragsbegrensninger eller utenlandsk avgiftsbehandling. Skill ulike satser.')
if(x.date&&!x.date.startsWith('2026'))warn('Sjekk regelåret','Regelhjelpen gjelder 2026. Sjekk satsene for valgt år.')
if(asset)warn('Utstyr eller driftsmiddel?','Oppgi forventet levetid og om kjøpet er del av et større anlegg. Avklar direkte kostnadsføring mot avskrivning.')
if(registered&&current.org!=='demo'&&!current.since&&r)warn('Registreringsdato mangler','Oppgi MVA fra dato på firmakortet før bekreftelse.')
if(!registered){if(!sales)advice.push(4);if(r||sales)warn('Kontroller MVA-status','Selskapet er ikke bekreftet MVA-registrert. Avklar registrering før fakturering med MVA.')}
if(!sales&&!attachment&&amount)warn('Vedlegg mangler','Legg ved originalbilaget før overlevering.')
if(x.rate===''&&amount)warn('MVA uavklart','Sjekk satsen og eventuelle separate avgiftslinjer.')
if(ok&&!use)warn(sales?'Bekreft MVA':'MVA til vurdering',sales?'Kontroller avgiftsplikten før du bekrefter i skjemaet.':'Du kan lagre uten å ta stilling til fradraget.')
if(!sales&&!x.pay)warn('Velg betalingsmåte','Kontroller hvem som betalte. Appen kan ikke fastslå hvilket kort som ble brukt.')
else if(!sales&&!/^\d/.test(x.pay))warn('Avklar motkonto','Oppgi hvem som betalte og legg ved betalingsdokumentasjon.')
if(sales&&current.registered!=='Ja'){
 let start=new Date(x.date+'T00:00Z')
 if(!isNaN(start)){start.setUTCFullYear(start.getUTCFullYear()-1)
 let rolling=amount+mine().filter(a=>a.sales&&a.date>start.toISOString().slice(0,10)&&a.date<=x.date&&a.id!==editing).reduce((t,a)=>t+a.cents,0)
 if(rolling>=4000000)warn('Kontroller MVA-grensen',money(rolling)+' i registrerte salgsutkast på 12 måneder. Tell bare relevant omsetning, og inkluder salg utenfor appen. Se Tips.')}
}
if(sales&&!x.reference.trim())warn('Sjekk kundereferanse','Kontroller bestillingsnummer og eventuell EHF-referanse.');if(x.rate==='0')warn('Uten MVA','Dokumenter grunnlaget og skill mellom fritatt og unntatt omsetning.')
if(!sales&&/hotell|overnatting/.test(n))warn('Spesifiser fakturaen','Skill ut frokost og andre tjenester med andre satser.')

if(!sales&&/matvare|dagligvare/.test(n)&&r===25)warn('Sjekk satsen','Matvarer har vanligvis 15 %. Skill ut servering og andre varer.')
if(!sales&&/overnatting|hotell/.test(n)&&r&&r!==12)warn('Sjekk satsen','Overnatting har normalt 12 %. Sjekk oppdelingen på bilaget.')
let acct=sales?(r===25?'3000 Salgsinntekt':r===15?'Avklar salg med middels sats':r===12?'Avklar salg med lav sats':'Avklar fritatt eller unntatt salg'):categories.find(([re])=>re.test(n))?.[1]||'Avklar kostnadskonto'
if(scan?.block||risk||asset&&amount>=3000000||sales&&r&&!use)acct='Avklar konto'
let lines=[],push=(d,a,c)=>lines.push([d,a,c])
if(sales){if(x.rate!==''&&(!r||use)){push('Debet','1500 Kundefordringer',gross);push('Kredit',acct,net);if(use)push('Kredit',r===25?'2700 Utgående MVA':'Avklar utgående MVA-konto',tax)}}
else{push('Debet',acct,net);if(use)push('Debet',r===25?'2710 Inngående MVA':'Avklar inngående MVA-konto',tax);push('Kredit',/^\d/.test(x.pay)?x.pay:'Avklar motkonto',gross)}
if(amount&&!meal&&lines.some(l=>l[1].startsWith('Avklar')))warn('Konto må vurderes','Oppgi formål og type vare eller tjeneste til regnskapsfører.')
if(!sales&&!meal&&r&&!use&&!ok)warn('Bruttobeløp','Ingen MVA er trukket fra i forslaget.')
return {...x,reader:scan?{source:scan.source,warnings:scan.warnings,block:scan.block,splitRates:scan.splitRates}:null,registryInfo,confirmed:!!use,org:current.org,firm:current.firm,sales,attachment,cents:amount,gross,tax,lines,advice}}
function draw(){let a=calc();drawState(a);$('filename').textContent=attachment?.name||'Last opp kvittering';$('files').hidden=!attachment;$('total').textContent=sales&&(a.rate===''||+a.rate&&!a.confirmed)?'Uavklart':money(a.gross);$('vat').textContent=a.rate===''?'–':money(a.tax);$('lines').innerHTML=!a.cents?'<p class="guide">Fyll inn beløp og beskrivelse for å se forslag til debet og kredit.</p>':a.lines.length?a.lines.map(([d,k,c])=>'<div class=line><span>'+esc(k.replace('Bank / firmakort (debet)','Bank / debetkort'))+'</span><span class=side>'+d+'</span><b>'+money(c)+'</b></div>').join(''):'<p>Avklar MVA før kontering.</p>';$('alerts').innerHTML=a.advice.map(t=>tip(t,true)).join('');$('tips').innerHTML=related(a.note)+(matchBook(a.note).length?'':extra.filter(t=>t[4]?.test(a.note.toLowerCase())).map(card).join('')+tip(sales?5:0));$('save').disabled=!ready||!!scans.get(attachment)?.pending;$('save').childNodes[1].textContent=editing?'Lagre endringer':'Legg i arkivet'}
f.oninput=e=>{if(['rate','pay','note','amount','date','party','supplierOrg','customer'].includes(e.target.name))v.confirmed.checked=false;draw()}
f.onsubmit=async e=>{e.preventDefault();let a=calc();if(a.lines.reduce((z,[d,k,n])=>z+(d==='Debet'?n:-n),0)!==0)return alert('Ubalansert forslag.');if(scans.get(attachment)?.pending)return;if(a.orderId&&!validOrderEntry(a))return;if(!a.party.trim()||!a.note.trim())return alert('Fyll ut navn og beskrivelse.');a.id=editing||(crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-'));a.updated=Date.now();if($('save').disabled)return
$('save').disabled=true
try{await writeEntry(a)}catch{return alert('Kunne ikke lagre. Sjekk vedlegget og ledig lagringsplass.')}finally{$('save').disabled=false}
rows=[a,...rows.filter(x=>x.id!==a.id)];if(current.org===a.org){reset(false);clearSearch();page(1);toast('Lagret i arkivet · '+a.party)}else drafts.delete(a.org)}
const stages={ready:'Til kontroll',expert:'Faglig vurdering',waiting:'Venter på svar',done:'Godkjent'}
function stage(a){
 if((a.review&&!approved(a))||(!a.sales&&!a.attachment))return 'waiting'
 if(entryBlock(a,current,false))return 'expert'
 if(approved(a))return 'done'
 return a.question?.trim()||checks(a,mine(),current).length?'expert':'ready'
}
function archive(){
let all=mine().sort((a,b)=>b.updated-a.updated);const shown=filterRows(all)
$('count').textContent=current.firm+' · '+all.length+(all.length===1?' registrering':' registreringer')+' · '+all.filter(a=>stage(a)!=='done').length+' åpne'
$('exportBtn').hidden=$('exportBtn').disabled=!all.length
$('list').replaceChildren()
if(!all.length){
 $('list').innerHTML='<div class="card empty">@[archive]<h2>Arkivet er tomt</h2><p>Her samles lagrede kjøp og fakturagrunnlag for dette selskapet.</p><button class=mint>Gå til registrering</button></div>'
 $('list').querySelector('button').onclick=()=>page(0)
}
for(let a of shown){
let item=document.createElement('div');item.className='card item';item.innerHTML='<div class=between><b>'+esc(a.party)+'</b><b>'+money(a.cents)+(a.sales?' ekskl. MVA':' inkl. MVA')+'</b></div><p class=meta>'+esc(a.date.split('-').reverse().join('.'))+' · '+(a.sales?'Fakturagrunnlag':'Kjøp')+' '+'<span class="stage '+stage(a)+'">'+stages[stage(a)]+'</span>'+'</p><p>'+esc(a.note)+'</p><div class=row><button>Åpne og rediger</button><button>Slett</button></div>'
for(const [title,value] of [['Spørsmål',a.question],['Uten MVA-fradrag',grossReview(a)?'Konto '+a.review.expenseAccount:''],[approved(a)?'Vurdering':'Tilbakemelding',a.review?.comment]]){
 if(value){const el=document.createElement('p');el.className='reply';el.textContent=title+' · '+value;item.append(el)}
}
if(a.payer){const el=document.createElement('p');el.textContent='Utlegg · '+a.payer;item.append(el)}
if(manualAllocation(a)){
 const el=document.createElement('p');el.className='reply'
 el.textContent=exportLines(a).map(([d,k,n])=>d+' '+k+' · '+money(n)).join('\n')
 item.append(el)
}
if(a.history?.length){
 const el=document.createElement('details')
 el.innerHTML='<summary>Tidligere vurderinger ('+a.history.length+')</summary><p class=reply>'+esc(historyText(a))+'</p>'
 item.append(el)
}
const notes=checks(a,all,current)
 if(notes.length){
 let box=document.createElement('details')
 box.innerHTML='<summary>Vis avklaringer ('+notes.length+')</summary>'+notes.map(t=>'<p>'+esc(t)+'</p>').join('')
 item.append(box)
 }
 let [edit,del]=item.querySelectorAll('button')
 if(a.attachment){let see=document.createElement('button');see.textContent='Vis vedlegg';see.onclick=()=>showFile(a.attachment);del.before(see)}
 del.className='danger'
 del.hidden=protectedMode&&!isOwner()&&(approved(a)||a.author!==identity.user)
 edit.hidden=protectedMode&&books[a.org]?.role==='registrer'&&a.author!==identity.user
edit.onclick=()=>{if(!mayReplace(a.sales))return;swap(a.sales);reset(a.sales);editing=a.id;attachment=a.attachment;editedDate=true;paymentEdited=true;restoreRegistry(a.registryInfo)
if(attachment&&a.reader)scans.set(attachment,{...a.reader,message:'Lagret bilag · kontroller feltene mot originalen'})
for(let k of ['orderId','supplierOrg','party','date','amount','rate','pay','note','customer','delivery','place','due','reference','question','payer'])v[k].value=a[k]??"";v.confirmed.checked=a.confirmed&&!a.reconfirm;draw();page(0)}
del.onclick=async()=>{if(confirm('Slette registreringen og eventuelt vedlegg fra arkivet?')){await dbop('entries',s=>s.delete(a.id));rows=rows.filter(x=>x.id!==a.id);if(editing===a.id)reset(false);for(const [k,d] of parked)if(d.editing===a.id)parked.delete(k);archive()}}
orderArchive(item,a,edit,del)
goEntry(item,a,edit,del)
addReview(item,'entries',a,entryBlock(a,current,false)?[entryBlock(a,current,false)]:[])
$('list').append(item)}
}
function clearSearch(){
 $('findEntry').value=$('filterState').value=$('period').value=''
}
function monthName(m){
 return m?new Date(m+'-01T12:00:00').toLocaleDateString('nb-NO',{month:'long',year:'numeric'}):'Alle måneder'
}
function filterRows(all){
 $('searchrow').hidden=!all.length
 const select=$('period'),prev=select.value,months=[...new Set(all.map(a=>a.date.slice(0,7)))].sort().reverse()
 select.replaceChildren(...['',...months].map(m=>new Option(monthName(m),m)))
 select.value=months.includes(prev)?prev:''
 const search=$('findEntry').value.toLowerCase().trim(),mode=$('filterState').value
 const shown=all.filter(a=>(!mode||(mode==='review'?checks(a,all,current).length:mode==='sale'?a.sales:mode==='buy'?!a.sales:stage(a)===mode))&&a.date.startsWith(select.value)&&[a.id,orderSearch(a),a.note,a.party,a.reference,a.payer,a.question,a.review?.comment].join(' ').toLowerCase().includes(search))
 $('matches').textContent=all.length&&all.length!==shown.length?(shown.length?'Viser '+shown.length+' av '+all.length:'Ingen treff. Prøv et annet søk eller filter.'):''
 return shown
}
$('findEntry').oninput=$('filterState').onchange=$('period').onchange=archive
// Local preview of draftRequest in Fiken API v2. No credentials or external writes.
function fikenPreview(a,c,full){
 if(books[c.org]?.go?.[a.id]||!protectedMode||a.sales||a.org!==c.org||!approved(a)||entryBlock(a,c))return null
 if(!['eier','regnskap'].includes(books[c.org]?.role))return null
 if(a.reader?.block||a.registryInfo?.vat===false||manualAllocation(a)||grossReview(a))return null
 if(!a.confirmed||a.rate!=='25'||!a.attachment||a.lines.length!==3)return null
 if(!['1920 Bank / firmakort (debet)','1900 Kontanter'].includes(a.pay))return null
 if(full.some(b=>b.org===a.org&&b.id!==a.id&&!b.sales&&b.date===a.date&&b.cents===a.cents&&b.party.trim().toLowerCase()===a.party.trim().toLowerCase()))return null
 const [[side,cost,net],[vatSide,vat,tax],[paySide,credit,gross]]=a.lines
 if(side!=='Debet'||vatSide!=='Debet'||paySide!=='Kredit'||credit!==a.pay||!/^2710 /.test(vat)||! /^[4-7]\d{3} /.test(cost))return null
 if(gross!==a.cents||net+tax!==gross||tax!==Math.round(gross/5)||tax!==a.tax||tax<=0)return null
 return {invoiceIssueDate:a.date,cash:true,paid:true,currency:'NOK',
   lines:[{text:('Pocket '+a.id+' · '+a.party+' · '+a.note).slice(0,200),vatType:'HIGH',incomeAccount:cost.slice(0,4),net,gross}]}
}
function previewSummary(all,c,full){
 if(!protectedMode||!['eier','regnskap'].includes(books[c.org]?.role))return ''
 const purchases=all.filter(a=>!a.sales)
 if(!purchases.length)return ''
 const matches=purchases.filter(a=>fikenPreview(a,c,full))
 return '<details><summary>Fiken · lokal test ('+matches.length+' av '+purchases.length+' kjøp)</summary><p>Kun godkjente, enkle kontant- og debetkjøp med 25 % MVA og fullt fradrag. ZIP-filen inneholder testdata for API-et i øre. Ingen overføring til Fiken. Sjekk betaling og konto før videre bruk.</p>'+
 matches.map(a=>'<p>'+esc(a.party)+' · '+esc(a.date)+' · '+money(a.cents)+' · konto '+fikenPreview(a,c,full).lines[0].incomeAccount+'</p>').join('')+'</details>'
}
$('exportBtn').onclick=()=>{
 const c=current,full=mine(),month=$('period').value,all=full.filter(a=>a.date.startsWith(month))
 const warnings=all.map(a=>[a,[...new Set([...checks(a,full,c),entryBlock(a,c)].filter(Boolean))]]).filter(pair=>pair[1].length)
 const countSales=all.filter(a=>a.sales).length
 modal('Til regnskapsfører','<p class="recipient">'+esc(c.firm)+' · '+esc(c.org==='demo'?'Demomodus':c.org)+'</p><p>'+esc(monthName(month))+' · Alle lagrede poster i perioden. Søk og statusfilter påvirker bare arkivvisningen.</p>'+
 [['Kjøp',all.length-countSales],['Fakturagrunnlag',countSales],['Vedlegg',all.filter(a=>a.attachment).length],['Valgte spørsmål for selskapet',chosen(c).length]].map(([label,n])=>'<div class="between stat">'+label+'<b>'+n+'</b></div>').join('')+
 (warnings.length?'<details><summary>Poster som må avklares ('+warnings.length+')</summary>'+warnings.map(([a,w])=>'<h4>'+esc(a.party)+' · '+esc(a.date)+'</h4>'+w.map(txt=>'<p>• '+esc(txt)+'</p>').join('')).join('')+'</details>':'<p>Ingen registrerte merknader. Forslagene må fortsatt kontrolleres.</p>')+
 previewSummary(all,c,full)+
 '<p>ZIP-filen inneholder konteringsforslag, bilagsoversikt og avklaringer. Lønn hentes separat. Ingenting sendes automatisk.</p><button class=primary id=confirmExport>@[download]Last ned ZIP ('+all.length+(all.length===1?' post':' poster')+')</button>')
 $('confirmExport').onclick=async()=>{const button=$('confirmExport');button.disabled=true;try{if(await downloadPackage(c,all,full,month)&&button.isConnected)panel.close()}finally{button.disabled=false}}
}
async function downloadPackage(c,all,full,month){
if(!await verifyCurrent()||c.org!==current.org)return false
let files={},report=['POCKET-REGNSKAP  /  '+c.firm+'  /  '+c.org,'MVA-registrert: '+c.registered,'Utkast for manuell kontroll. Ingen fakturaer er sendt eller bokført. Beløp i NOK.'],csv=[['ID','Firma','Org.nr','Dato','Type','Motpart','Leverandør org.nr.','Beskrivelse','MVA-sats','Konto','Debet','Kredit','Vedlegg','Merknader','Kontroll']]
let review=['AVKLARINGER · '+c.firm+' · '+c.org,'Kontroller alle forslag mot kontoplan, dokumentasjon og avgiftskoder.']
report.push('Adresse: '+(c.addr||'mangler'),'Organisasjonsform: '+(c.legal||'ukjent'),'Bank: '+(c.bank||'mangler'),'Kontakt: '+[c.contact,c.email,c.phone].join(' '),'Regnskapsfører: '+[c.accountant,c.to,c.system].join(' '),'MVA-termin: '+(c.term||'ukjent')+' · Registrert fra '+(c.since||'ukjent'))
try{for(let a of all){
let name=a.attachment?'bilag/'+a.id+'.'+({'image/jpeg':'jpg','image/png':'png','application/pdf':'pdf'}[a.attachment.type]):''
if(name)files[name]=new Uint8Array(await a.attachment.arrayBuffer())
const draft=fikenPreview(a,c,full)
if(draft)files['Fiken-test/'+a.id+'.json']=fflate.strToU8(JSON.stringify({previewOnly:true,org:c.org,attachment:name,draft},null,2))
let hold=entryBlock(a,c),posting=exportLines(a)
let warnings=[...new Set([...checks(a,full,c),hold].filter(Boolean))].join(' | '),type=a.sales?'Fakturagrunnlag':'Kjøp'
const receipt=books[c.org]?.go?.[a.id]
if(receipt)report.push('PowerOffice Demo · '+a.id+' · '+goLabel(receipt)+' · '+(receipt.uid||'ukjent ID')+' · Sjekk Go før eventuell ny registrering.')
if(warnings)review.push(a.date+' · '+a.party+' · '+a.id+' – '+warnings)
report.push('','---------------------------------',reviewLabel(a),a.payer?'Utlegg · '+a.payer:'',a.question||'',a.review?.comment||'',type+' · '+a.date+' · '+a.id,a.party+' '+a.customer, a.supplierOrg?'Leverandørens org.nr.: '+a.supplierOrg:'',a.registryInfo?'Brreg ved kontroll: '+a.registryInfo.name+' · '+a.registryInfo.id+' · '+(a.registryInfo.checkedAt||'')+' · MVA-registrert: '+(a.registryInfo.vat===true?'Ja':a.registryInfo.vat===false?'Nei':'Uavklart'):'',a.reader?.source?'Avlest med '+a.reader.source+' · kontroller originalen':'','Referanse: '+(a.reference||'ikke oppgitt'),a.note,(hold?'Avventer avklaring':manualAllocation(a)?'Godkjent MVA-fradrag '+money(a.review.allocation.tax):a.confirmed?'Netto '+money(a.gross-a.tax)+' · MVA '+money(a.tax)+' · Totalt '+money(a.gross):'MVA ikke skilt ut'),a.sales?'Levering: '+a.delivery+' '+a.place+' · Frist: '+a.due:'Betaling: '+a.pay,money(a.cents)+(a.sales?' ekskl.':' inkl.')+' MVA · Sats: '+(manualAllocation(a)?'se fordeling i CSV':a.rate?a.rate+' %':'uavklart')+' · MVA bekreftet: '+(!hold&&(manualAllocation(a)||a.confirmed)?'ja':'nei'),name,...(hold?[]:posting).map(([d,k,n])=>d+' '+k+' '+money(n)),warnings)
if(a.orderId)report.push(orderSearch(a))
if(a.history?.length)files['historikk/'+a.id+'.txt']=fflate.strToU8(historyText(a))
for(let [d,k,n,rate] of posting.length&&!hold?posting:[['','Avventer avklaring',0]])csv.push([a.id,c.firm,c.org,a.date,type,a.party,a.supplierOrg||'',a.note,hold||grossReview(a)?'':(rate??a.rate),k,d==='Debet'?decimal(n):'',d==='Kredit'?decimal(n):'',name,warnings,reviewLabel(a)])
}
function decimal(n){return(n/100).toFixed(2).replace('.',',')}
const questions=all.flatMap(a=>{
 const selected=matchBook(a.note,c).filter(t=>chosen(c).includes(t)).map(t=>t[1])
 if(!a.question&&!selected.length&&!a.review?.comment)return []
 return ['',a.date+' · '+a.party+' · '+a.id,a.question||'',...selected,a.review?.comment||'']
})
orderExport(files,c,all)
if(chosen(c).length||questions.length)files['Sjekkliste.txt']=fflate.strToU8([consultText(c),'','BILAG I VALGT PERIODE',...questions].join('\r\n'))
files['Avklaringer.txt']=fflate.strToU8(review.join('\r\n'));files['Les meg.txt']=fflate.strToU8(report.join('\r\n'))
files['Forslag.csv']=fflate.strToU8('\uFEFF'+csv.map(row=>row.map(s=>'"'+(/^\s*[=+@-]/.test(s)?"'":'')+String(s).replaceAll('"','""')+'"').join(';')).join('\r\n'))
let link=document.createElement('a');link.href=URL.createObjectURL(new Blob([fflate.zipSync(files,{level:0})],{type:'application/zip'}));link.download='Pocket-'+c.org+'-'+(month?month+'-':'')+today()+'.zip';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),60000);return true
}catch{alert('Eksporten mislyktes. Kontroller tilgjengelig minne.')}}
$('review').onclick=()=>{$('preview').focus({preventScroll:true});$('preview').scrollIntoView({block:'start'})}
const narrow=matchMedia('(max-width:820px)')
function moveSave(){if(narrow.matches)$('tips').before($('save'));else f.insertBefore($('save'),$('notice'))}
narrow.addEventListener('change',moveSave);moveSave()
window.addEventListener('focus',async()=>{
 if(!ready||protectedMode)return
 const firms=await dbop('firms',s=>s.getAll())
 companies=[companies[0],...firms];menu()
 rows=await readEntries()
 deals=await dbop('orders',s=>s.getAll())
 renderOrders(nav.findIndex(b=>b.classList.contains('active')))
 wages=await dbop('wages',s=>s.getAll());if(nav[4].classList.contains('active'))wagePage();if(nav[3].classList.contains('active'))portfolio()
 if(nav[1].classList.contains('active'))archive()
 draw()
})
window.addEventListener('beforeunload',e=>{if(leaving)return;if(orderDirty||dirty(snapshot())||[...parked.values()].some(dirty)||wageDirty()||[...drafts.values()].some(d=>d.attachment||d.fields.some(([k,a])=>['party','amount','note','reference','customer','delivery','place','due','rate'].includes(k)&&a))||[...payDrafts.values()].some(d=>d[1].emp)){e.preventDefault();e.returnValue=true}})
profile.addEventListener('invalid',e=>{let box=e.target.closest('details');if(box)box.open=true},true)
/* tools */
reset(false)
beginProfile()
