// Credentials and all external writes stay on the local Python server.
function goLabel(record){
 return {
   creating:'Ukjent mottak · sjekk Go',
   created:'Utkast funnet · vedlegg mangler',
   upload:'Vedlegg må kontrolleres',
   verified:'Utkast og vedlegg bekreftet'
 }[record.phase]||'Kontroller i Go'
}

function goSettings(el,book){
 if(protectedMode&&!['eier','regnskap'].includes(book?.role))return
 const box=document.createElement('div'),org=current.org
 box.className='card goBox'
 box.innerHTML='<div class=between><h3>PowerOffice Go</h3><span class=goTag>Demo</span></div>'+
   '<p>Velg et godkjent kjøp under Oppfølging for å kontrollere bilaget før overføring. Regnskapsføreren bokfører i Go.</p>'+
   '<p class=goStatus role=status></p><div class=row><button class=mint>Vis eksempel</button></div>'
 const status=box.querySelector('.goStatus')
 box.querySelector('button').onclick=goExample
 if(book?.goReady){
   const check=document.createElement('button')
   status.textContent='Nøkler konfigurert · klienten må kontrolleres'
   check.textContent='Sjekk tilkobling'
   check.onclick=async()=>{
     check.disabled=true;status.textContent='Sjekker demoselskap …'
     try{
       const result=await change(org,{op:'goCheck'})
       status.textContent='Selskapet er bekreftet · '+result.name+' · '+org
     }catch{status.textContent='Tilkoblingen kunne ikke bekreftes.'}
     finally{check.disabled=false}
   }
   const balance=document.createElement('button')
   balance.textContent='Vis saldobalanse'
   balance.onclick=()=>goBalances(org)
   box.querySelector('.row').append(check,balance)
 }else{
   status.textContent=protectedMode?'Ikke tilkoblet. Se Start-her.txt for oppsett av testnøkler på serveren.':'Hurtigvisningen er lokal. Tilkobling krever Pocket-server og testnøkler.'
 }
 el.prepend(box)
}

function goBalances(org){
 modal('Saldoer fra Go Demo','<div class=goBox><b>'+esc(current.firm)+' · '+esc(org)+'</b><form id=goBalanceForm><label>Saldo til og med<input name=day type=date required value="'+osloDate()+'"></label><button class=mint>Hent kontoer fra Go</button></form><div id=goNumbers role=status></div><small>Utvalgte bokførte saldoer i NOK. Minus viser kredit. Bankkontoen viser regnskapsført saldo og kan avvike fra disponibelt beløp. Ingen data lagres i Pocket.</small></div>')
 const form=$('goBalanceForm'),output=$('goNumbers'),button=form.querySelector('button')
 form.onsubmit=async e=>{
   e.preventDefault()
   button.disabled=true
   output.textContent='Henter saldoer …'
   try{
     const r=await change(org,{op:'goBalances',day:form.elements.day.value})
     if(!form.isConnected||org!==current.org)return
     output.innerHTML='<p>'+esc(r.name)+' · '+esc(r.day)+'</p>'+r.accounts.map(a=>
       '<div class="between goLine"><span>'+a.no+' '+esc(a.name)+'</span><b>'+(a.cents===null?'Ikke funnet':money(a.cents))+'</b></div>').join('')
   }catch{output.textContent='Ingen saldoer hentet.'}
   finally{button.disabled=false}
 }
}

function goExample(){
 goSummary({name:'Eksempelfirma AS',org:'Testdata',info:{
   day:'2026-03-12',text:'Papirhuset · K-142 · Kopipapir til kontoret',
   gross:125000,tax:25000,debit:6800,credit:1920,ext:'png'
 }},null)
}

function goSummary(result,item){
 const {info,org,name,connected}=result
 const line=(label,value)=>'<div class="between goLine"><span>'+label+'</span><b>'+esc(value)+'</b></div>'
 modal('PowerOffice Go','<div class=goBox><span class=goTag>'+(connected?'Testklient bekreftet':item?'Lokal kontroll · ikke tilkoblet':'Eksempel · ingen overføring')+'</span>'+
   '<h3>'+esc(name)+'</h3><small>'+esc(org)+' · '+esc(info.day)+'</small><p>'+esc(info.text)+'</p>'+
   line('Debet '+info.debit,money(info.gross-info.tax))+
   line(info.tax?'Inngående MVA · 25 %':'Uten MVA-fradrag',money(info.tax))+
   line('Kredit '+info.credit,money(info.gross))+
   line('Originalbilag',info.ext.toUpperCase())+
   '<p>Go mottar én bruttolinje med MVA-kode og originalbilaget. Endelig kontroll og bokføring skjer i Go.</p>'+
   (connected?'<label class=row><input type=checkbox id=goConfirm>Dette er testdata, og jeg har kontrollert mottaker og beløp.</label><button class=primary id=goSend disabled>Send utkast til Go Demo</button>':
    '<small>Ingenting er sendt. For å prøve mot PowerOffice trenger du testtilgang for selskapet.</small>')+'</div>')
 if(!connected)return
 $('goConfirm').onchange=()=>$('goSend').disabled=!$('goConfirm').checked
 $('goSend').onclick=()=>goAction(item,'goSend',{stamp:result.stamp},$('goSend'))
}

function goReceipt(item,record,warning=''){
 const canAttach=record.phase==='created'
 const done=record.phase==='verified'
 modal('PowerOffice Go','<div class=goBox><span class=goTag>Demo</span><h3>'+goLabel(record)+'</h3><p>'+esc(record.name)+' · '+esc(item.org)+'</p>'+
   (warning?'<p class=goWarn>'+esc(warning)+'</p>':'')+
   '<p>Referanse · Pocket-'+esc(item.id)+'</p>'+
   (record.uid?'<p>Go-ID · '+esc(record.uid)+'</p>':'<label>Ukjent svar. Finn utkastet i Go og oppgi Go-ID for kontroll.<input id=goUid maxlength=36 placeholder="Bilagets UUID"></label>')+
   (done?'<p>Vedlegg registrert · side-ID '+esc(record.page)+'. Kontroller i Go før bokføring.</p>':
     '<p>Sjekk alltid i Go før videre behandling. Statuskontroll oppretter aldri et nytt bilag.</p><button id=goVerify>Sjekk mottak</button>')+
   (canAttach?'<button id=goAttach class=mint>Send kun originalbilaget</button>':'')+
   '<small>'+esc(record.by)+' · '+esc(fmtTime(record.at))+'</small></div>')
 if(!done)$('goVerify').onclick=()=>goAction(item,'goVerify',{uid:$('goUid')?.value.trim()},$('goVerify'))
 if(canAttach)$('goAttach').onclick=()=>{
   if(confirm('Legg originalbilaget til det eksisterende utkastet i Go Demo?'))goAction(item,'goAttach',{},$('goAttach'))
 }
}

async function goAction(item,op,extra,button){
 const org=item.org,book=books[org]
 if(button.disabled||current.org!==org||!book)return
 button.disabled=true
 const label=button.textContent
 button.textContent='Kontrollerer …'
 try{
   const result=await change(org,{op,id:item.id,target:org,confirm:op==='goSend'||op==='goAttach',...extra})
   if(result.receipt){
     book.go??={}
     book.go[item.id]=result.receipt
     const show=current.org===org&&button.isConnected&&panel.open
     if(nav[1].classList.contains('active')&&current.org===org)archive()
     if(show)goReceipt(item,result.receipt,result.warning)
   }else if(button.isConnected&&current.org===org){
     goSummary({...result,org,name:result.name||current.firm},item)
   }
 }catch{
   if(op==='goSend'||op==='goAttach')toast('Kontroller PowerOffice og last inn på nytt ved usikkert svar.')
 }finally{button.disabled=false;button.textContent=label}
}

function goEntry(el,item,edit,del){
 const book=books[item.org]
 if(item.sales||!protectedMode||!['eier','regnskap'].includes(book?.role))return
 const receipt=book.go?.[item.id]
 if(!receipt&&!approved(item))return
 const button=document.createElement('button')
 button.className='mint goEntry'
 if(receipt){
   edit.hidden=del.hidden=true
   button.textContent='Go Demo · '+goLabel(receipt)
   button.onclick=()=>goReceipt(item,receipt)
 }else{
   button.textContent='PowerOffice Go · kontroller'
   button.onclick=()=>goAction(item,'goPreview',{},button)
 }
 el.append(button)
}
