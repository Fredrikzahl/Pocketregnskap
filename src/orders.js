// The order book contains commercial estimates, never journal entries.
let deals=[],orderDirty=false,deskOrg='',deskMode='open',deskQuery='',deskLimit=5
const orderKinds={
 new:'Ny maskin',used:'Brukt maskin',tools:'Redskap',rent:'Utleie',parts:'Deler og dekk',
 care:'Vask og vedlikehold',consult:'KI og rådgivning',web:'Nettside',finance:'Finans og forsikring',other:'Annet'
}
const orderStates={lead:'Forespørsel',quote:'Tilbud',confirmed:'Bekreftet',preparing:'Klargjøring',transit:'På vei',delivered:'Levert',lost:'Avsluttet uten salg'}
const orderAdvice={
 new:'Oppgi serienummer, redskap, frakt og hva som følger med. Dokumenter overlevering og hvem som skal faktureres ved leasing.',
 used:'Legg ved kjøpsavtale, timer og serienummer. Hold innbytte adskilt fra salget. Avklar MVA og eventuell avansemetode før fakturering.',
 tools:'Noter maskinmodell, feste og hydraulikk. Spesifiser redskap og montering i leveransen.',
 rent:'Klargjør hvem som er utleier. Dokumenter leieperioden, avtalt antall døgn, levering, retur og eventuelle tillegg.',
 parts:'Noter delenummer eller dekkdimensjon og maskinmodell. Kontroller hvem som fakturerer og hvem som dekker frakt.',
 care:'Angi mengde, enhet og frakt. Kontroller om leverandøren fakturerer kunden direkte.',
 consult:'Legg ved timeliste, avtalt sats og godkjent leveranse. Skill timer og viderefakturerte utlegg.',
 web:'Avklar milepæler, godkjent levering og eventuell løpende drift. Skill engangspris fra abonnement.',
 finance:'Få regnskapsfører til å skille eventuell unntatt formidling fra avgiftspliktig rådgivning. Ikke legg inn kundens finansielle opplysninger.',
 other:'Dokumenter hva som er levert, prisen, avtalen og hvem som er fakturamottaker.'
}
function orderAccess(org=current.org){return !protectedMode||['eier','regnskap'].includes(books[org]?.role)}
function hasDesk(c=current){return orderAccess(c.org)&&(c.desk==='sales'||(!c.desk&&/^prosale\b/i.test(c.firm.trim())))}
function accountOrders(org=current.org){return deals.filter(d=>d.org===org)}
function linkedOrder(a){return a.orderId&&deals.find(d=>d.org===a.org&&d.id===a.orderId)}
function orderSale(d){return rows.find(a=>a.org===d.org&&a.orderId===d.id&&a.sales)}
function netOrder(d){
 const basis=d.unit*d.qty
 if(d.model==='direct')return basis+d.freight
 if(d.model==='fixed')return d.fee
 // Whole øre, with rates in hundredths of a percent. Round only once.
 return Number((BigInt(basis)*BigInt(d.fee)+5000n)/10000n)
}
function kroner(n){return (n/100).toLocaleString('nb-NO',{maximumFractionDigits:2})+' kr'}
function orderDecimal(n){return String(n/100).replace('.',',')}
function orderDescription(d){
 const base=orderKinds[d.kind]+' · '+d.product+(d.serial?' · '+d.serial:'')
 if(d.model==='fixed')return 'Avtalt provisjon · '+base+' · '+d.ref
 const price=kroner(d.unit*d.qty)
 if(d.model==='percent')return 'Provisjon '+orderDecimal(d.fee)+' % av '+price+' · '+base+' · '+d.ref
 return base+' · '+d.qty+' × '+kroner(d.unit)+(d.freight?' · Frakt '+kroner(d.freight):'')
}
function orderSearch(a){
 const d=linkedOrder(a)
 return d?[d.ref,d.client,orderDescription(d),d.partner,d.invoice].filter(Boolean).join(' · '):''
}
function nextOrderRef(){
 const refs=new Set(accountOrders().map(d=>d.ref))
 let n=1001
 while(refs.has('PS-'+n))n++
 return 'PS-'+n
}
function orderState(d){
 const sale=orderSale(d)
 if(d.paid||d.status==='lost')return ['closed',d.paid?'Betalt':'Avsluttet',d.paid,'green']
 if(d.invoice)return ['unpaid',sale?.due<osloDate()?'Forfalt':'Fakturert',sale?.due,'amber']
 if(sale)return ['draft',stages[stage(sale)],'','blue']
 if(d.status==='delivered')return ['ready','Til fakturering','','green']
 return ['active',orderStates[d.status],d.follow||d.day,'blue']
}
const orderIcons={new:'@[truck]',used:'@[truck]',rent:'@[calendar-range]',parts:'@[settings]',tools:'@[wrench]',care:'@[droplets]',web:'@[monitor]',consult:'@[briefcase]',finance:'@[landmark]',other:'@[package]'}
function renderOrders(i){
 const box=$('orders')
 box.hidden=i!==0||!hasDesk()
 if(box.hidden){box.replaceChildren();return}
 if(current.org!==deskOrg){deskOrg=current.org;deskMode='open';deskQuery='';deskLimit=5}
 const list=accountOrders()
 const ready=list.filter(d=>orderState(d)[0]==='ready'),unpaid=list.filter(d=>orderState(d)[0]==='unpaid')
 box.innerHTML='<div class=deskHero><div><div class=deskBrand>'+esc(current.firm)+' / SALG</div><h1>Ordrekontor</h1><div class=deskActions><button id=newOrder>@[plus]Ny ordre</button><button id=readLead>@[file-up]Les forespørsel</button></div></div>'+
   '{{MACHINE}}'+'</div>'+
   '<div class=deskStats><button data-view=open>Åpne oppdrag<b>'+list.filter(d=>orderState(d)[0]!=='closed').length+'</b></button>'+
   '<button data-view=ready>Til fakturering <small>ekskl. MVA</small><b>'+kroner(ready.reduce((t,d)=>t+netOrder(d),0))+'</b></button>'+
   '<button data-view=unpaid>Utestående <small>inkl. MVA</small><b>'+kroner(unpaid.reduce((t,d)=>t+(orderSale(d)?.gross||0),0))+'</b></button></div>'+
   '<div class=deskTools><select aria-label="Vis ordre" id=orderFilter><option value=open>Åpne oppdrag</option><option value=ready>Til fakturering</option><option value=draft>Fakturagrunnlag</option><option value=unpaid>Utestående</option><option value=closed>Avsluttet</option><option value=all>Alle ordre</option></select><input aria-label="Søk i ordre" type=search id=orderFind placeholder="Søk i ordre"></div>'+
   '<div id=orderList></div><div class=deskFoot><button id=deskEntry>@[receipt-text]Registrer kjøp</button><button id=deskCalendar>@[calendar-days]Se frister</button></div>'
 $('newOrder').onclick=()=>orderForm()
 $('readLead').onclick=readLead
 $('deskEntry').onclick=()=>{swap(false);jumpToEntry()}
 $('deskCalendar').onclick=()=>$('deadlines').scrollIntoView({block:'start'})
 $('orderFilter').value=deskMode
 $('orderFind').value=deskQuery
 $('orderFilter').onchange=e=>{deskMode=e.target.value;deskLimit=5;orderList()}
 $('orderFind').oninput=e=>{deskQuery=e.target.value;deskLimit=5;orderList()}
 for(const button of box.querySelectorAll('[data-view]'))button.onclick=()=>{
   $('orderFind').value=deskQuery='';$('orderFilter').value=button.dataset.view;$('orderFilter').onchange({target:$('orderFilter')})
 }
 orderList()
}
function orderList(){
 const list=accountOrders().map(d=>[d,...orderState(d)]).filter(([d,state])=>
   (deskMode==='all'||(deskMode==='open'?state!=='closed':state===deskMode))&&
   [d.ref,d.product,d.serial,d.client,d.partner,d.invoice,orderKinds[d.kind]].join(' ').toLowerCase().includes(deskQuery.trim().toLowerCase()))
 list.sort((a,b)=>(a[3]||'9999').localeCompare(b[3]||'9999')||b[0].changed.localeCompare(a[0].changed))
 const target=$('orderList')
 target.replaceChildren()
 if(!list.length)target.innerHTML='<p>'+(!accountOrders().length?'Opprett en ordre eller les en forespørsel fra PROSALE. Ordren blir liggende her til du lager fakturagrunnlaget.':'Ingen ordre passer til utvalget.')+'</p>'
 for(const [d,state,label,date,color] of list.slice(0,deskLimit)){
   const b=document.createElement('button'),late=state!=='closed'&&date&&date<osloDate()
   const detail=date?((state==='closed'?'Betalt ':state==='unpaid'?'Forfall ':d.follow?'Følg opp ':'Levering ')+dayLabel(date,{day:'numeric',month:'short'})):''
   b.className='orderRow'
   b.innerHTML='<span class=orderIcon>'+orderIcons[d.kind]+'</span><span class=orderTitle><b>'+esc(d.product)+'</b><small>'+esc(d.ref+' · '+d.client)+'</small></span>'+
    '<span class=orderStage><span class="orderChip '+(late?'late':color)+'">'+label+'</span>'+(detail?'<small>'+detail+'</small>':'')+'</span>'+
    '<span class=orderValue><b>'+(netOrder(d)?kroner(netOrder(d)):'Pris mangler')+'</b><small>'+(d.model!=='direct'?'Provisjon':'Salg')+' ekskl. MVA</small></span>@[chevron-right]'
   b.onclick=()=>orderDetails(d);target.append(b)
 }
 if(list.length>deskLimit){const more=document.createElement('button');more.textContent='Vis flere ('+(list.length-deskLimit)+')';more.onclick=()=>{deskLimit+=10;orderList()};target.append(more)}
}
function readLead(){
 modal('Les forespørsel','<p>Velg et .txt-utkast fra PROSALE eller lim inn teksten. Bruk kun fiktive data. Kontroller innhold og kunde før lagring.</p><label>Tekstfil<input id=leadFile type=file accept=".txt,text/plain"></label><label>Navn, e-post, tema og melding på hver sin linje<textarea id=leadText rows=7 maxlength=2500></textarea></label><p id=leadError role=alert></p><button class=primary id=toOrder>Se ordreutkast</button>')
 const input=$('leadText'),msg=$('leadError')
 $('leadFile').onchange=async e=>{
  const file=e.target.files[0];if(!file)return
  input.value='';msg.textContent=''
  if(file.size>10000)return msg.textContent='Filen er for stor. Velg et utkast fra kontaktskjemaet.'
  try{input.value=await file.text()}catch{msg.textContent='Kunne ikke lese filen.'}
 }
 $('toOrder').onclick=()=>{
   const [name,email,topic,...lines]=input.value.trim().split(/\r?\n/).map(s=>s.trim())
   const body=lines.join('\n').trim()
   if(!name||name.length>90||!/^\S+@\S+\.\S+$/.test(email)||email.length>180||!topic||topic.length>100||!body||body.length>2000)
    return msg.textContent='Sjekk at navn, e-post, tema og melding er med.'
   const kind=[[/brukt/i,'used'],[/ny maskin/i,'new'],[/redskap/i,'tools'],[/arctic parts|dekk|maskindeler/i,'parts'],[/utleie/i,'rent'],[/nettsid/i,'web'],[/vask/i,'care'],[/rådgivning|konsulent/i,'consult'],[/finansiering/i,'finance']].find(([r])=>r.test(topic))?.[1]||'other'
   orderForm(null,{kind,client:name,product:lines[0].slice(0,150)||topic,memo:[email,topic,body].join('\n').slice(0,2300)})
 }
}
function orderOptions(options){return Object.entries(options).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')}
function orderForm(original,lead={}){
 const d=original||{ref:nextOrderRef(),status:'lead',kind:'new',model:'direct',qty:1,...lead}
 const org=current.org
 modal(original?'Rediger ordre':'Ny ordre',
 '<form id=dealForm autocomplete=off><div class=pair><label>Ordrenummer<input name=ref required maxlength=32 pattern="[A-Za-z0-9][A-Za-z0-9._\\/\\-]{0,31}"></label><label>Status<select name=status>'+orderOptions(orderStates)+'</select></label></div>'+
 '<label>Kunde / oppdragsgiver<input name=client maxlength=120 required placeholder="Firmanavn"></label>'+
 '<label>Leveranse<select name=kind>'+orderOptions(orderKinds)+'</select></label>'+
 '<label>Produkt eller tjeneste<input name=product maxlength=150 required placeholder="F.eks. beltegraver 14 tonn"></label>'+
 '<label id=serialField>Serienummer / utstyrs-ID<input name=serial maxlength=80></label>'+
 '<label>Hva fakturerer vi?<select name=model><option value=direct>Eget salg · hele beløpet</option><option value=percent>Formidling · provisjon i prosent</option><option value=fixed>Formidling · fast honorar</option></select></label>'+
 '<label id=partnerField>Partner som betaler provisjon<input name=partner maxlength=120 list=dealPartners><datalist id=dealPartners><option>Workinn Rental</option><option>Arctic Parts AS</option><option>NOR Solution</option></datalist></label>'+
 '<div class=pair><label><span id=qtyLabel>Antall</span><input name=qty type=number min=1 max=99999 step=1 required></label><label>Enhetspris ekskl. MVA<input name=unit inputmode=decimal placeholder="Ikke avtalt"></label></div>'+
 '<div class=pair><label id=freightField>Frakt til kunden (kr)<input name=freight inputmode=decimal placeholder="0"></label>'+
 '<label id=feeField><span id=feeLabel></span><input name=fee inputmode=decimal></label>'+
 '<label>Egne direkte kostnader (kr)<input name=cost inputmode=decimal placeholder="Anslag"></label></div>'+
 '<div id=dealTotal aria-live=polite></div><small>Alle priser i NOK ekskl. MVA. Kostnadsanslaget brukes bare i kalkylen.</small>'+
 '<div class=pair><label><span id=deliveryText>Leveringsdato</span><input name=day type=date></label><label>Sted<input name=site maxlength=100></label></div>'+
 '<label>Fakturamottakers org.nr. eller adresse<input name=address maxlength=160></label>'+
 '<label>Neste oppfølging<input name=follow type=date></label><label>Internt notat<textarea name=memo rows=3 maxlength=2300 placeholder="Avtale, leieperiode, kontaktperson eller transport"></textarea></label>'+
 '<p id=dealAdvice class=dealAdvice></p><p id=orderError role=alert></p><button class=primary type=submit>Lagre ordre</button></form>')
 const form=$('dealForm'),e=form.elements
 orderDirty=!!lead.product
 for(const k of Object.keys(d))if(e.namedItem(k))e.namedItem(k).value=['unit','fee','cost','freight'].includes(k)?orderDecimal(d[k]):d[k]
 function read(){
   const x=Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,v.trim()]))
   x.org=org;x.ref=x.ref.toUpperCase();x.qty=Number(x.qty)
   if(x.model==='direct'){x.fee='';x.partner=''}else x.freight=''
   for(const key of ['unit','cost','freight','fee'])x[key]=cash(x[key]||'0')
   return x
 }
 function calculate(){
   const x=read(),direct=x.model==='direct',pct=x.model==='percent',delivered=x.status==='delivered'
   $('feeField').hidden=$('partnerField').hidden=direct
   $('freightField').hidden=!direct
   e.partner.required=!direct;e.site.required=e.day.required=delivered
   e.day.max=delivered?osloDate():'9999-12-31'
   $('deliveryText').textContent=delivered?'Faktisk levering':'Planlagt levering'
   $('feeLabel').textContent=pct?'Avtalt provisjon (%)':'Fast honorar (kr)'
   $('qtyLabel').textContent=x.kind==='rent'?'Antall leiedøgn':'Antall'
   $('dealAdvice').textContent=orderAdvice[x.kind]+(direct?'':' Kontroller hvem som er avtalepart. Bare provisjonen går til fakturagrunnlaget.')
   const valid=Number.isInteger(x.qty)&&x.qty>0&&x.qty<=99999&&['unit','cost','freight','fee'].every(k=>x[k]!==null&&x[k]>=0)&&x.qty*x.unit<1e12&&(!pct||x.fee<=10000)&&netOrder(x)<1e12
   const net=valid?netOrder(x):0
   $('dealTotal').innerHTML=valid?
     (direct?'':'Ordreverdi hos partner · '+kroner(x.qty*x.unit)+'<br>')+
     '<b>'+(direct?'Eget salg':'Vår provisjon')+' · '+kroner(net)+'</b>'+
     (e.cost.value.trim()?'Anslått dekningsbidrag · '+kroner(net-x.cost):''):'Kontroller priser, antall og eventuell prosentsats.'
   const recipient=x.address.replace(/\s/g,'')
   const problem=recipient&&(/^\d+$/.test(recipient)?!orgValid(recipient):x.address.length<6)?'Kontroller organisasjonsnummer eller adresse.':!valid?'Kontroller beløp og antall.':!x.product||!x.client||!direct&&!x.partner?'Fyll ut navn på kunde, leveranse og eventuell partner.':
    delivered&&(!net||!x.site||!x.day||x.day>osloDate())?'Bekreft gjennomført levering med sted, dato og avtalt beløp.':''
   if(/^\d+$/.test(recipient))x.address=recipient
   return {x,problem}
 }
 form.oninput=ev=>{
   orderDirty=true
   if(ev.target===e.model){e.fee.value='';e.address.value=''}
   if(ev.target===e.partner||ev.target===e.client&&e.model.value==='direct')e.address.value=''
   calculate()
 }
 calculate()
 form.onsubmit=async ev=>{
   ev.preventDefault()
   const {x,problem}=calculate()
   if(problem)return $('orderError').textContent=problem
   if(accountOrders(org).some(a=>a.id!==original?.id&&a.ref===x.ref))return $('orderError').textContent='Ordrenummeret er i bruk.'
   x.id=original?.id||crypto.randomUUID()
   await commitOrder(x,{op:'order',item:x},form.querySelector('button[type=submit]'))
 }
}
function discardOrder(){
 return !orderDirty||confirm('Forkaste endringene i ordren?')
}
panel.addEventListener('cancel',ev=>{if(!discardOrder())ev.preventDefault()})
$('closePanel').onclick=()=>{if(discardOrder())panel.close()}
panel.addEventListener('close',()=>{orderDirty=false})
async function commitOrder(d,action,button){
 if(button.disabled||current.org!==d.org)return
 button.disabled=true
 try{
   let saved
   if(protectedMode)saved=(await change(d.org,{...action,id:d.id})).order
   else{
     saved={...d,changed:new Date().toISOString()}
     await dbop('orders',s=>s.put(saved))
   }
   deals=[saved,...deals.filter(a=>a.org!==d.org||a.id!==d.id)]
   orderDirty=false
   if(current.org!==d.org)return
   deskMode=saved.paid||saved.status==='lost'?'closed':'open'
   deskQuery='';deskLimit=5
   const i=nav.findIndex(b=>b.classList.contains('active'))
   renderOrders(i)
   if(i===1)archive()
   if(i===2)salesAdvice()
   if(button.isConnected&&panel.open)orderDetails(saved)
 }catch{if(!protectedMode)alert('Ordren ble ikke lagret. Sjekk lokal lagring.')}
 finally{button.disabled=false}
}
function orderDetails(d){
 const linked=orderSale(d),net=netOrder(d),direct=d.model==='direct',state=orderState(d)
 const label=(key,val)=>val?'<div class=orderFact><span>'+key+'</span><b>'+esc(val)+'</b></div>':''
 const costs=mine().filter(a=>a.orderId===d.id&&!a.sales)
 const canBill=!linked&&d.status==='delivered'
 const canIssue=linked&&!d.invoice&&(!protectedMode||approved(linked))&&!entryBlock(linked,current,false)
 modal('Ordre '+esc(d.ref),'<div class=orderInfo><b>'+esc(d.product)+'</b><p>'+esc(d.client)+' · '+state[1]+'</p></div>'+
   label('Type',orderKinds[d.kind])+label('Utstyrs-ID',d.serial)+label('Levering',[d.day,d.site].filter(Boolean).join(' · '))+
   label('Følges opp',!linked&&d.follow)+label('Partner',d.partner)+label('Ordreverdi',!direct&&kroner(d.unit*d.qty))+
   label(direct?'Salg ekskl. MVA':'Vår provisjon ekskl. MVA',kroner(net))+label('Anslått dekningsbidrag',d.cost?kroner(net-d.cost):'')+
   label('Kjøp inkl. MVA',costs.length?costs.length+' bilag · '+kroner(costs.reduce((n,a)=>n+a.cents,0)):'')+
   label('Faktura',d.invoice&&d.invoice+' · '+d.issued)+label('Forfall',linked&&!d.paid&&linked.due)+label('Betalt',d.paid)+
   '<div class=row>'+
   (canBill?'<button class=primary id=draftSale>Lag fakturagrunnlag</button>':'')+
   (!linked?'<button class=mint id=editOrder>Rediger ordre</button>':'')+
   (canIssue?'<button id=issueOrder>Registrer fakturanummer</button>':'')+
   (d.invoice&&!d.paid?'<button id=payOrder>Registrer innbetaling</button>':'')+
   (linked||costs.length?'<button id=seeEntries>Vis i arkivet</button>':'')+
   (d.status!=='lost'?'<button id=buyOrder>Legg til bilag</button>':'')+'</div>'+
   (linked?'<p>Grunnlaget låser ordren. '+(d.invoice?'Kontroller mot fakturasystemet.':'Faktura utstedes separat i fakturasystemet.')+'</p>':'')+
   '<p class=dealAdvice>'+esc(orderAdvice[d.kind])+'</p>'+
   (d.memo?'<details><summary>Internt notat</summary><p class=orderMemo>'+esc(d.memo)+'</p></details>':''))
 if($('editOrder'))$('editOrder').onclick=()=>orderForm(d)
 if($('draftSale'))$('draftSale').onclick=()=>fillOrder(d,true)
 if($('buyOrder'))$('buyOrder').onclick=()=>fillOrder(d,false)
 if($('seeEntries'))$('seeEntries').onclick=()=>{panel.close();clearSearch();$('findEntry').value=d.ref;page(1)}
 if($('issueOrder'))$('issueOrder').onclick=()=>paymentDialog(d,linked,false)
 if($('payOrder'))$('payOrder').onclick=()=>paymentDialog(d,linked,true)
}
function paymentDialog(d,a,paid){
 const title=paid?'Registrer innbetaling':'Ekstern faktura'
 modal(title,'<form id=externalBill><p>'+esc(d.ref)+' · '+esc(a.party)+' · '+money(a.gross)+' inkl. MVA</p>'+
  (paid?'<b>Faktura '+esc(d.invoice)+'</b>':'<label>Fakturanummer i regnskapssystemet<input name=number maxlength=40 required></label>')+
  '<label>'+(paid?'Betalingsdato':'Fakturadato')+'<input name=day type=date min="'+esc(d.issued||a.date)+'" max="'+osloDate()+'" required></label>'+
  '<label class=row><input type=checkbox required>Jeg har kontrollert at '+(paid?'hele fakturabeløpet er mottatt.':'fakturaen er sendt med riktig beløp og forfall.')+'</label>'+
  '<p>Kun manuell status. Ingen utsending eller bokføring. Statusen låses ved bekreftelse.</p><button class=primary>Bekreft</button></form>')
 const form=$('externalBill')
 form.onsubmit=async ev=>{
  ev.preventDefault()
  const day=form.elements.day.value,number=form.elements.number?.value.trim().toUpperCase()
  if(!paid&&(!/^[A-Z0-9][A-Z0-9./_-]{0,39}$/.test(number)||accountOrders().some(x=>x.invoice===number)))return alert('Sjekk fakturanummeret. Det må være unikt.')
  await commitOrder(paid?{...d,paid:day}:{...d,issued:day,invoice:number},
    {op:paid?'paid':'issued',number,day,confirm:true},form.querySelector('button'))
 }
}
function jumpToEntry(){
 $('heading').scrollIntoView({block:'start'})
}
function fillOrder(d,isSale){
 if(!mayReplace(isSale))return
 panel.close();swap(isSale);reset(isSale)
 v.orderId.value=d.id
 if(isSale){
   v.party.value=d.partner||d.client;v.customer.value=d.address;v.reference.value=d.ref
   v.delivery.value=d.day;v.place.value=d.site;v.amount.value=orderDecimal(netOrder(d))
   v.note.value=orderDescription(d);v.date.value=osloDate()
 }
 page(0);jumpToEntry()
}
function orderContext(a){
 const d=linkedOrder(a),locked=!!d&&sales
 for(const k of ['party','delivery','place','amount','reference'])v[k].readOnly=locked
 v.customer.readOnly=locked&&!!d.address
 if(locked)$('useBrName').hidden=true
 const el=$('orderContext')
 el.hidden=!d
 if(!d){el.textContent='';return}
 el.innerHTML='<b>'+esc(d.ref+' · '+d.product)+'</b><p>'+esc(sales?
  (d.model==='direct'?'Eget salg':'Kun provisjon til '+d.partner)+'. Sjekk mottaker, forfall og MVA.':
  'Bilaget knyttes til ordren. Kontroller om kostnaden gjelder varelager, utstyr eller løpende drift.')+'</p>'
 if(sales)el.innerHTML+='<details><summary>Ordretips</summary>'+esc(orderAdvice[d.kind])+'</details>'
}
function validOrderEntry(a){
 const d=linkedOrder(a)
 if(!d||a.sales&&d.status==='lost'){alert('Oppdraget er ikke aktivt.');return false}
 if(!a.sales)return true
 if((/^\d+$/.test(a.customer.trim())?!orgValid(a.customer.trim()):a.customer.trim().length<6)||
    d.address&&a.customer.trim()!==d.address){
   alert('Kontroller fakturamottakerens organisasjonsnummer eller fulle adresse mot ordren.');return false
 }
 const existing=orderSale(d)
 if(d.status!=='delivered'||d.invoice||existing&&existing.id!==editing||a.party!==(d.partner||d.client)||
    a.reference!==d.ref||a.cents!==netOrder(d)||a.delivery!==d.day||a.place!==d.site||a.date<d.day){
   alert('Kontroller ordren og datoen. Det kan bare være ett fakturagrunnlag per levert ordre.')
   return false
 }
 return true
}
function orderArchive(item,a,edit,del){
 const d=linkedOrder(a)
 if(!d)return
 const button=document.createElement('button')
 button.className='mint'
 button.textContent=d.ref+' · '+(d.paid?'Betalt':d.invoice?'Faktura '+d.invoice:d.product)
 button.onclick=()=>orderDetails(d)
 item.append(button)
 if(a.sales&&d.invoice)edit.hidden=del.hidden=true
}
function orderExport(files,c,all){
 const data=all.filter(a=>a.org===c.org&&linkedOrder(a))
 if(!data.length)return
 const table=[['Ordre','Post-ID','Type','Kunde','Leveranse','Beskrivelse','Utstyrs-ID','Fakturamottaker','Avtale','Beløp i NOK','Faktura','Fakturert','Betalt','Kontroll']]
 for(const a of data){
  const d=linkedOrder(a)
  table.push([d.ref,a.id,a.sales?'Salg ekskl. MVA':'Kjøp inkl. MVA',d.client,orderKinds[d.kind],d.product,d.serial,
    a.sales?a.party:'',a.sales?orderDescription(d):'',orderDecimal(a.cents),a.sales?d.invoice||'':'',
    a.sales?d.issued||'':'',a.sales?d.paid||'':'',reviewLabel(a)])
 }
 const cell=value=>'"'+(/^\s*[=+@-]/.test(value)?"'":'')+String(value).replaceAll('"','""')+'"'
 files['Ordre.csv']=fflate.strToU8('\uFEFF'+table.map(r=>r.map(cell).join(';')).join('\r\n'))
}

// Show concrete sales checks alongside, but separately from, the tax library.
const salesGuides=[
 [/provisjon|formidl|honorar|partner/i,'Hvem utsteder fakturaen?',
 'Les avtalen før du velger eget salg eller formidling. Når partneren selger til sluttkunden og bare skylder dere et honorar, bruk partneren som mottaker. Avstem prosentsats, beregningsgrunnlag og eventuell selvfakturering.'],
 [/innbytte|brukt|gravemaskin|hjullaster|beltegraver/i,'Innbytte og brukt utstyr',orderAdvice.used],
 [/workinn|leie|utleie|leiedøgn/i,'Utleie og retur',orderAdvice.rent],
 [/kjøp av maskin|varelager|avskriv|videresalg|driftsmiddel/i,'Varelager eller eget utstyr?',
 'Registrer hva maskinen skal brukes til. Hold maskiner kjøpt for videresalg adskilt fra eget utstyr. Be regnskapsfører vurdere lagerverdi, levetid og eventuell avskrivning.'],
 [/arctic|deler|dekk|svinggir/i,'Deler og frakt',orderAdvice.parts],
 [/finans|forsikring|leasing/i,'Finansiering og forsikring',orderAdvice.finance],
 [/timeliste|nettside|konsulent/i,'Tjenester og avtalt leveranse',orderAdvice.consult]
]
function salesAnswer(query){
 if(!hasDesk())return ''
 return salesGuides.filter(([pattern])=>pattern.test(query)).slice(0,2).map(([,title,detail])=>
   '<div class="tip deskAdvice"><small>Sjekkliste for salg</small><h3>@[lightbulb]'+esc(title)+'</h3>'+esc(detail)+'</div>').join('')
}
function salesAdvice(){
 $('salesPrompts').hidden=!hasDesk()
 const box=$('saleChecks')
 box.replaceChildren()
 if(!hasDesk())return
 const actions=[]
 for(const d of accountOrders()){
   const [state,label,day]=orderState(d)
   let message=''
   if(state==='unpaid'&&day<osloDate())message='Forfalt '+day+' · Sjekk om betalingen har kommet inn.'
   if(state==='active'&&day&&day<=osloDate())message=d.follow?'Følg opp avtalen med kunden.':'Kontroller om leveransen er gjennomført.'
   if(state==='ready')message='Levert · '+kroner(netOrder(d))+' ekskl. MVA. '+(d.model==='direct'?'Sjekk levering og faktureringsfrist.':'Avstem provisjonen med '+d.partner+'.')
   if(state==='draft'&&label===stages.done)message='Godkjent · Avstem mot fakturasystemet før du fakturerer.'
   if(message)actions.push([d,message])
 }
 if(actions.length){
   const head=document.createElement('h3')
   head.textContent='Fra ordrekontoret ('+actions.length+')'
   box.append(head)
   for(const [d,message] of actions){
     const button=document.createElement('button')
     button.textContent=d.ref+' · '+d.product+' — '+message
     button.onclick=()=>orderDetails(d)
     box.append(button)
   }
 }
}
