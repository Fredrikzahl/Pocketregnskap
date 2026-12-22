// Amounts always come from the current company's records, never from the language model.
function reviewQueue(items,c){
 const seen=new Map(),queue=[]
 for(const a of items){
   if(a.org!==c.org||a.sales)continue
   const key=JSON.stringify([a.party.toLowerCase().trim(),a.date,a.cents])
   if(!seen.has(key))seen.set(key,[])
   seen.get(key).push(a)
 }
 for(const group of seen.values()){
   if(group.length>1)queue.push({rank:1,title:'Mulig dobbeltføring',why:'Samme leverandør, beløp og dato. Sammenlign referansene før bokføring.',items:group})
   for(const a of group){
     const add=(rank,title,why)=>queue.push({rank,title,why,items:[a]})
     if(a.review&&!approved(a))add(0,'Sendt tilbake',a.review.comment)
     else if(!a.attachment)add(2,'Kvittering mangler','Be om kopi og legg den ved kjøpet. Ta med betalingsbevis ved utlegg.')
     else if(approved(a)&&!entryBlock(a,c))continue
     else if(a.reader?.block)add(3,'Sjekk originalen','Kontroller alle sider, valuta og MVA-satser. Be regnskapsfører vurdere fordelingen.')
     else if(/kundemiddag|restaurant|servering|representasjon/i.test(a.note))add(4,'Dokumenter måltidet','Er deltakere, firma og formål oppgitt? Be regnskapsfører vurdere skatt og MVA hver for seg.')
     else if(a.pay==='Privat utlegg')add(5,'Privat utlegg','Sjekk hvem som betalte og om beløpet allerede er refundert.')
     else if(entryBlock(a,c,false))add(6,'Avklar konteringen',entryBlock(a,c,false))
     else if(a.question&&!approved(a))add(7,'Spørsmål venter på svar',a.question)
   }
 }
 return queue.sort((a,b)=>a.rank-b.rank||b.items[0].cents-a.items[0].cents)
}
function renderAdvice(){
 salesAdvice()
 showScenario()
 const issues=reviewQueue(mine(),current)
 const list=$('adviceList')
 list.replaceChildren()
 $('adviceCount').textContent=issues.length?issues.length+' kontrollpunkt'+(issues.length===1?'':'er'):'Ingen treff i lagrede kjøp'
 $('adviceMore').hidden=issues.length<=3
 $('adviceMore').textContent='Vis alle ('+issues.length+')'
 function show(n){
  list.replaceChildren()
  for(const issue of issues.slice(0,n)){
   const box=document.createElement('div')
   box.className='adviceItem'
   box.innerHTML='<b>'+esc(issue.title)+'</b><p>'+esc(issue.why)+'</p>'
   for(const a of issue.items){
     const button=document.createElement('button')
     button.textContent=a.party+' · '+dayLabel(a.date,{day:'numeric',month:'short',year:'numeric'})+' · '+money(a.cents)+(a.reference?' · '+a.reference:'')+' ›'
     button.onclick=()=>{clearSearch();$('findEntry').value=a.id;page(1)}
     box.append(button)
   }
   list.append(box)
  }
 }
 show(3)
 $('adviceMore').onclick=()=>{show(issues.length);$('adviceMore').hidden=true}
}
function tipMatches(question,firm){
 const terms=[...new Set(question.toLowerCase().match(/[a-zæøå]{3,}/g)||[])]
  .filter(w=>!['kan','jeg','det','med','som','skal','har','hva','for','hvordan','ved','får','mitt','til','min','må','når','fra','vil','deg','den','der','noe','bedriften','firmaet','selskaper','gjelder','meg','eller','ikke','måtte','hvilke','hvor','mitt','gir','dette','eget','koster','kostet','betale','kjøpe','kjøpt','kjøpte'].includes(w))
 const matches=matchBook(question,firm)
 return knowledge.filter(t=>!['AS','ENK'].includes(t[6])||t[6]===firm.legal||firm.org==='demo')
  .map(t=>{
   const words=(t[1]+' '+t[5]).toLowerCase().split(/[^a-zæøå]+/)
   const score=terms.reduce((s,w)=>s+(words.includes(w)?5:words.some(x=>x.length>=5&&w.length>=5&&(w.startsWith(x)||x.startsWith(w)))?3:t[2].toLowerCase().includes(w)?1:0),matches.includes(t)?6:0)
   return {t,score}
  }).filter(x=>x.score>=3).sort((a,b)=>b.score-a.score).map(x=>x.t)
}
if(protectedMode&&document.documentElement.dataset.advisor==='yes'){
 $('adviceMode').textContent='Spørsmålet og temalisten behandles av Ollama på denne maskinen. Unngå personopplysninger. Kontroller kildene.'
}
let adviceRequest=0
function clearAdvice(){
 adviceRequest++
 $('taxScenario').removeAttribute('data-org')
 $('askTopic').value=''
 $('answer').replaceChildren()
 $('askButton').disabled=false
}
$('askPocket').onsubmit=async e=>{
 e.preventDefault()
 const question=$('askTopic').value.trim()
 if(!question)return
 const org=current.org,id=++adviceRequest
 let matches=tipMatches(question,current),label='Lokale treff'
 const output=$('answer')
 if(protectedMode&&document.documentElement.dataset.advisor==='yes'){
   output.textContent='Lokal språkmodell vurderer temaet …'
   $('askButton').disabled=true
   const candidates=knowledge.filter(t=>!['AS','ENK'].includes(t[6])||t[6]===current.legal)
   try{
     const result=await api({op:'advisor',org,revision:books[org].revision,question,topics:candidates.map(t=>t[1]+' · '+t[5])})
     if(org!==current.org||id!==adviceRequest)return
     const selected=result.indices.map(i=>candidates[i]).filter(Boolean)
     if(selected.length){matches=selected;label='Valgt av lokal språkmodell'}
   }catch{label='Språkmodellen svarte ikke. Lokale treff'}
   finally{if(id===adviceRequest)$('askButton').disabled=false}
 }
 if(org!==current.org||id!==adviceRequest)return
 const advice=salesAnswer(question)
 output.innerHTML='<p>'+label+' · '+esc(current.firm)+'</p>'+advice+(matches.length?
   matches.slice(0,3).map(t=>bookCard(t)).join(''):
   advice?'':'<p>Jeg fant ingen sikre treff. Prøv et konkret tema, eller legg spørsmålet på bilaget til regnskapsføreren.</p>')
}
for(const b of $('askPocket').querySelectorAll('[data-prompt]'))b.onclick=()=>{
 $('askTopic').value=b.dataset.prompt
 $('askPocket').requestSubmit()
}
function taxScenario(profit,expense){
 return Math.round(Math.max(profit,0)*22/100)-Math.round(Math.max(profit-expense,0)*22/100)
}
function showScenario(){
 const demo=current.org==='demo'
 const calcBox=$('taxScenario')
 calcBox.hidden=!demo&&(current.legal!=='AS'||current.year!=='2026')
 if(calcBox.dataset.org!==current.org){
   calcBox.dataset.org=current.org
   calcBox.open=false
   const profit=cash(current.profit),loss=cash(current.loss)
   $('incomeBase').value=demo?'100000':profit!==null&&loss!==null?String((profit-loss)/100).replace('.',','):''
   $('extraExpense').value=demo?'1000':''
 }
 const update=()=>{
   const profit=cash($('incomeBase').value),expense=cash($('extraExpense').value)
   $('scenarioOutput').textContent=profit===null||expense===null||expense<=0?'Oppgi resultat og en positiv kostnad.':
     'Mulig reduksjon i ordinær AS-skatt i 2026 · '+money(taxScenario(profit,expense))
 }
 $('incomeBase').oninput=$('extraExpense').oninput=update
 update()
}
