// Receipt reader. Raw OCR text is kept in memory only.
const scans = new WeakMap()
let pdfEngine, runningScan
function unpack(name) {
  const raw=atob($('bundle-'+name).textContent)
  const bytes=new Uint8Array(raw.length)
  for(let i=0;i<bytes.length;i++)bytes[i]=raw.charCodeAt(i)
  return fflate.gunzipSync(bytes)
}
function scriptURL(name){
  return URL.createObjectURL(new Blob([unpack(name)],{type:'text/javascript'}))
}
async function importPacked(name){
  const url=scriptURL(name)
  try{return await import(url)}finally{URL.revokeObjectURL(url)}
}
function runModel(image,signal){
  return new Promise((resolve,reject)=>{
    const url=scriptURL('worker')
    const worker=new Worker(url)
    function stop(){
      worker.terminate()
      URL.revokeObjectURL(url)
      signal.removeEventListener('abort',cancel)
    }
    function cancel(){stop();reject(Error('Stoppet'))}
    worker.onerror=cancel
    worker.onmessage=({data})=>{
      stop()
      if(data.error)reject(Error())
      else resolve(data)
    }
    signal.addEventListener('abort',cancel,{once:true})
    const binary=unpack('binary'),model=unpack('nor')
    worker.postMessage({model,binary,image},[model.buffer,binary.buffer,image.buffer])
  })
}
async function pdfPage(file,canvas){
  if(!pdfEngine){
    globalThis.pdfjsWorker=await importPacked('pdfworker')
    pdfEngine=await importPacked('pdf')
  }
  const task=pdfEngine.getDocument({data:await file.arrayBuffer(),isEvalSupported:false,
    useWasm:false,useWorkerFetch:false,maxImageSize:18000000,enableXfa:false})
  try{
    const doc=await task.promise
    const page=await doc.getPage(1)
    const {items}=await page.getTextContent()
    let text='',y=null
    for(const item of items){
      if(typeof item.str!=='string')continue
      if(y!==null && Math.abs(y-item.transform[5])>3)text+='\n'
      text+=item.str+(item.hasEOL?'\n':' ')
      y=item.transform[5]
      if(text.length>30000)break
    }
    if(text.trim().length>30 && /\d[.,]\d{2}\b/.test(text))return {text,pages:doc.numPages}
    const base=page.getViewport({scale:1})
    const viewport=page.getViewport({scale:Math.min(3,2100/Math.max(base.width,base.height))})
    canvas.width=Math.ceil(viewport.width)
    canvas.height=Math.ceil(viewport.height)
    await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise
    return {pages:doc.numPages}
  }finally{await task.destroy()}
}
async function readReceipt(file,signal){
  const canvas=document.createElement('canvas')
  let pages=1
  if(file.type==='application/pdf'){
    const page=await pdfPage(file,canvas)
    if(page.text)return {...page,source:'PDF-tekst'}
    pages=page.pages
  }else{
    const img=new Image()
    const url=URL.createObjectURL(file)
    try{
      img.src=url
      await img.decode()
      const w=img.naturalWidth,h=img.naturalHeight
      if(!w||!h||w*h>50000000)throw Error()
      const scale=Math.min(2200/Math.max(w,h),Math.max(1,Math.min(2,1050/w)))
      canvas.width=Math.round(w*scale)
      canvas.height=Math.round(h*scale)
      const ctx=canvas.getContext('2d')
      ctx.fillStyle='#fff'
      ctx.fillRect(0,0,canvas.width,canvas.height)
      ctx.drawImage(img,0,0,canvas.width,canvas.height)
    }finally{URL.revokeObjectURL(url)}
  }
  const png=await new Promise(r=>canvas.toBlob(r,'image/png'))
  canvas.width=canvas.height=0
  const image=new Uint8Array(await png.arrayBuffer())
  if(signal.aborted)throw Error()
  return {...await runModel(image,signal),source:'Norsk AI-leser',pages}
}

function receiptDate(line){
  const m=line.match(/\b(?:(20\d\d)[.\/-](\d{1,2})[.\/-](\d{1,2})|(\d{1,2})[.\/-](\d{1,2})[.\/-](20\d\d|\d\d))\b/)
  if(!m)return ''
  const year=Number(m[1]||m[6]),month=Number(m[2]||m[5]),day=Number(m[3]||m[4])
  const d=new Date(Date.UTC(year<100?2000+year:year,month-1,day))
  return d.getUTCMonth()===month-1&&d.getUTCDate()===day?d.toISOString().slice(0,10):''
}
function parseReceipt({text,confidence,pages=1,source}){
  const lines=text.slice(0,30000).split(/\r?\n/).map(s=>s.replace(/\s+/g,' ').trim().slice(0,400)).filter(Boolean)
  const warnings=[], fields={}
  const amountPattern=/(?:^|[^\d.,-])(\d{1,3}(?:[ .]\d{3})+|\d{1,9})[,.](\d\d)(?!\d|\s*%)/g
  const moneyIn=s=>[...s.matchAll(amountPattern)].map(m=>Number(m[1].replace(/[ .]/g,'')+m[2]))
  const labelled=lines.filter(s=>/^(?:total(?:t|beløp|sum)?|sum(?: inkl\.?| å betale)?|beløp å betale|grand total|til betaling|å betale|belastet)\b/i.test(s)&&!/uten mva|ekskl|netto|rabatt|til gode|^sum mva|^total\w* (?:mva|vat)/i.test(s))
  const candidates=(labelled.some(s=>moneyIn(s).length)?labelled:lines.filter(s=>/^(?:betalt|kortbetaling|bankkort|visa|bankaxept|beløp\b|cash paid)/i.test(s)))
  const totals=[...new Set(candidates.map(s=>moneyIn(s).at(-1)).filter(Boolean))]
  const currencies=[...new Set(lines.join(' ').toUpperCase().match(/\b(?:EUR|USD|GBP|DKK|SEK|CHF|JPY|ISK|PLN|AUD|CAD|CNY|NOK)\b/g)||[])]
  const foreign=currencies.some(s=>s!=='NOK')||/[€£$]/.test(text)
  const refund=/kreditnota|returbeløp|refusjon|refund|til gode/i.test(text)||[...labelled,...candidates].some(s=>/[-−]\s*\d/.test(s))
  const total=totals.length===1&&totals[0]<1e12?totals[0]:null
  if(foreign)warnings.push('Utenlandsk valuta. Kontroller valutakurs og før faktisk beløp i NOK.')
  if(refund)warnings.push('Mulig retur eller kreditnota. Avklar føring med regnskapsfører.')
  if(!total&&!refund)warnings.push('Kontroller totalbeløpet. Leseren fant ingen entydig sum.')
  if(total&&!foreign&&!refund&&pages===1)fields.amount=(total/100).toFixed(2).replace('.',',')
  const dates=[...new Set(lines.filter(s=>!/forfall|utløp|gyldig til|leveringsdato|best før/i.test(s)).map(receiptDate).filter(Boolean))]
  if(dates.length===1)fields.date=dates[0]
  else warnings.push('Kontroller kjøpsdatoen.')
  const vendor=lines.slice(0,5).map(s=>s.replace(/^(?:selger|butikk|leverandør)\s*:\s*/i,'')).find(s=>/[a-zæøå]{3}/i.test(s)&&!receiptDate(s)&&!/(?:kvittering|receipt|faktura|org\.?\s*(?:nr|nummer)|mva|tel[ef.: ]|www\.|https?:|\d{5}|^velkommen|^sum |^total|^betalt)/i.test(s))
  if(vendor)fields.party=(/^[A-ZÆØÅ]{4,}$/.test(vendor)?vendor[0]+vendor.slice(1).toLowerCase():vendor).slice(0,120)
  const reference=lines.map(s=>s.match(/(?:kvitterings?(?:nr\.?|nummer|\s*#)|bilags?(?:nr\.?|nummer)|faktura(?:nr\.?|nummer)|referanse|receipt\s*(?:no\.?|#))\s*[:#-]?\s*([\w/-]*\d[\w/-]*)\b/i)?.[1]||s.match(/\b([A-Z]{1,4}-\d{2,12})\b/)?.[1]).find(Boolean)
  if(reference)fields.reference=reference.slice(0,120)
  const orgs=[...new Set(lines.filter(s=>/org\.?\s*(nr|nummer)|mva|^NO\s*\d/i.test(s)).flatMap(s=>[...s.matchAll(/(?:^|\D)(\d{3} ?\d{3} ?\d{3})(?!\d)/g)].map(m=>m[1].replace(/ /g,'')).filter(orgValid)))]
  if(orgs.length===1)fields.supplierOrg=orgs[0]
  if(orgs.length>1)warnings.push('Flere organisasjonsnumre. Kontroller hvem som er selger.')
  const vatLines=lines.filter(s=>/mva|m\.v\.a|merverdi|vat|moms/i.test(s)||/^\s*\d{1,2}(?:[.,]0+)?\s*%/.test(s))
  const rates=[...new Set(vatLines.flatMap(s=>[...s.matchAll(/\b(\d{1,2})(?:[.,]0+)?\s*%/g)].map(m=>m[1])))]
  const vatTotal=vatLines.filter(s=>!/(?:inkl|grunnlag|netto|totalt)/i.test(s)).map(s=>moneyIn(s.replace(/\d+(?:[,.]\d+)?\s*%/g,''))).find(a=>a.length===1)?.[0]
  let block=foreign||refund||rates.length>1||pages>1
  if(rates.length>1)warnings.push('Flere MVA-satser. Be om fordeling per sats.')
  if(pages>1)warnings.push('Bare side 1 er lest. Kontroller alle sidene.')
  if(rates.length===1&&!['25','15','12','0'].includes(rates[0])){
    block=true
    warnings.push('Ukjent avgiftssats. Kontroller om bilaget er norsk.')
  }
  if(!block&&rates.length===1&&['25','15','12'].includes(rates[0])){
    const rate=Number(rates[0])
    if(total&&vatTotal!=null&&Math.abs(Math.round(total*rate/(100+rate))-vatTotal)>2){
      warnings.push('Oppgitt MVA stemmer ikke med beregnet MVA. Kontroller grunnlaget.')
      block=true
    }else fields.rate=rates[0]
  }
  const item=lines.find(s=>s!==vendor&&moneyIn(s).length&&/[A-Za-zÆØÅæøå]{3}/.test(s)&&!receiptDate(s)&&!/(mva|netto|brutto|moms|vat|sum|total|betal|beløp|rabatt|avrund|kort|visa|bank|mastercard|kontant|veksel|tilbake|endring|tender|saldo|orgnr|kreditt|^nok\b)/i.test(s))
  if(item)fields.note=item.replace(/\s+(?:NOK\s*)?[\d .]+[.,]\d{2}.*$/i,'').trim().slice(0,140)
  if(confidence!=null&&confidence<55){
    warnings.push('Utydelig bilde. Les av manuelt eller prøv et tydeligere bilde.')
    for(const k of Object.keys(fields))delete fields[k]
    block=true
  }
  const splitRates=rates.length>1&&!foreign&&!refund&&pages===1&&(confidence==null||confidence>=55)&&rates.every(t=>['0','12','15','25'].includes(t))?rates:[]
  return {source,fields,warnings,block,splitRates,total,currency:foreign&&currencies.length===1&&currencies[0]!=='NOK'?currencies[0]:null}
}

function scanView(){
  const scan=attachment&&scans.get(attachment)
  $('scanPanel').hidden=!scan||sales
  $('scanText').textContent=scan?.message||''
  $('scanExtra').textContent=scan?.hint||''
  $('scanRaw').hidden=!scan?.raw
  $('scanRaw').querySelector('pre').textContent=scan?.raw||''
  $('scanAction').textContent=scan?.pending?'Avbryt lesing':'Les på nytt'
  $('scanAction').hidden=!scan
  $('scanPanel').classList.toggle('working',!!scan?.pending)
  $('exchange').hidden=!scan?.currency||!scan?.total
  $('fxNote').textContent=scan?.fxNote||''
  if(scan?.currency)$('exchange').textContent='Sjekk '+scan.currency+' hos Norges Bank'
}
function stopReading(){
  if(!runningScan)return
  runningScan.abort()
  runningScan=null
}
async function processFile(file,demo=false){
  stopReading()
  const controller=new AbortController()
  runningScan=controller
  const previous=scans.get(file)
  const scan={...previous,message:'Leser kvitteringen på enheten …',pending:true,applied:scans.get(file)?.applied||{}}
  scans.set(file,scan)
  const owner=current.org
  if(!demo&&!previous&&!paymentEdited&&v.pay.selectedIndex===0){
    v.pay.value=''
    scan.applied.pay=''
  }
  const original=Object.fromEntries(new FormData(f))
  const touched=new Set()
  const onEdit=e=>touched.add(e.target.name)
  f.addEventListener('input',onEdit)
  const active=()=>attachment===file&&owner===current.org&&!sales&&scans.get(file)===scan
  const timer=setTimeout(()=>controller.abort(),45000)
  function cancel(){
    if(scans.get(file)!==scan)return
    scan.pending=false
    scan.message='Lesingen ble stoppet. Fyll ut manuelt eller prøv igjen.'
    if(active())draw()
  }
  controller.signal.addEventListener('abort',cancel,{once:true})
  draw()
  try{
    const result=await readReceipt(file,controller.signal)
    if(!active()||controller.signal.aborted)return
    const parsed=parseReceipt(result)
    Object.assign(scan,parsed,{raw:result.text.slice(0,6000)})
    const set=[]
    for(const [key,value] of Object.entries(parsed.fields)){
      const el=v[key]
      if(!value||touched.has(key)||el.value!==original[key])continue
      if(el.value&&!(key==='date'&&el.value===today()&&!editedDate)&&el.value!==scan.applied[key])continue
      el.value=value
      if(el.value===value){scan.applied[key]=value;set.push(key)}
    }
    if(set.includes('supplierOrg'))clearBrreg()
    if(parsed.fields.date&&v.date.value!==parsed.fields.date)scan.warnings.push('Datoen på bilaget ser ut til å avvike fra feltet. Kontroller registreringen.')
    if(!parsed.fields.date&&!editedDate&&!touched.has('date')&&v.date.value===today())v.date.value=''
    scan.message=set.length?parsed.source+' · '+set.length+' felt fylt ut':'Ingen nye felt fylt ut'
    scan.hint=demo?'Eksempel med firmakort. Kontroller originalen, legg til formålet og vurder MVA.':'Sjekk tallene mot originalen, velg betalingsmåte og beskriv formålet. MVA må vurderes separat.'
    if(parsed.currency&&parsed.total)scan.hint+=' Lest beløp: '+(parsed.total/100).toFixed(2).replace('.',',')+' '+parsed.currency+'.'
    v.confirmed.checked=false
  }catch{
    if(!controller.signal.aborted)scan.message='Kunne ikke lese vedlegget. Fyll ut manuelt eller prøv en annen fil.'
  }finally{
    clearTimeout(timer)
    f.removeEventListener('input',onEdit)
    if(runningScan===controller)runningScan=null
    scan.pending=false
    if(active())draw()
  }
}
let editedDate=false,paymentEdited=false
v.pay.addEventListener('input',()=>{paymentEdited=true})
v.date.addEventListener('input',()=>{editedDate=true})
$('scanAction').onclick=()=>{if(runningScan)stopReading();else if(attachment)processFile(attachment)}
function detachSuggestions(){
  stopReading()
  const previous=attachment&&scans.get(attachment)
  for(const [key,value] of Object.entries(previous?.applied||{})){
    if(v[key].value===value)v[key].value=key==='date'?today():key==='pay'?v.pay.options[0].value:''
  }
  clearBrreg()
  $('scanRaw').open=false
}
const codes=/^[A-Z]{3}$/
function bankRate(csv,code,date){
  const [columns,...rows]=csv.trim().split(/\r?\n/).map(s=>s.split(';'))
  const get=(r,k)=>r[columns.indexOf(k)]
  const r=rows.find(r=>get(r,'BASE_CUR')===code&&get(r,'QUOTE_CUR')==='NOK'&&get(r,'TIME_PERIOD')===date)
  if(!r||!get(r,'UNIT_MULT'))throw Error()
  const price=Number(get(r,'OBS_VALUE').replace(',','.'))/10**Number(get(r,'UNIT_MULT'))
  if(!Number.isFinite(price)||price<=0)throw Error()
  return price
}
$('exchange').onclick=async()=>{
  const file=attachment,scan=scans.get(file),date=v.date.value
  if(!scan||!codes.test(scan.currency)||!scan.total)return
  if(!date){scan.fxNote='Velg kjøpsdato først.';scanView();return}
  scan.fxNote='Henter kurs …';scanView()
  try{
    const csv=await lookup('fx',scan.currency+'/'+date)
    const rate=bankRate(csv,scan.currency,date)
    scan.fxNote='Norges Bank · '+date+' · 1 '+scan.currency+' = '+rate.toLocaleString('nb-NO',{maximumFractionDigits:6})+' NOK. Omtrent '+money(Math.round(rate*scan.total))+'. Sjekk faktisk belastning i banken.'
  }catch{scan.fxNote='Fant ingen kurs for valgt dato. Kontroller bankutskriften.'}
  if(file===attachment&&date===v.date.value)scanView()
  else scan.fxNote=''
}
v.date.addEventListener('input',()=>{const scan=scans.get(attachment);if(scan)scan.fxNote=''})
let registryJob=0, registryInfo=null
function clearBrreg(){
  registryJob++
  registryInfo=null
  $('counterpartyResult').textContent=''
  $('useBrName').hidden=true
}
v.supplierOrg.oninput=v.customer.oninput=()=>{clearBrreg();draw()}
$('checkParty').onclick=async()=>{
  const input=sales?v.customer:v.supplierOrg
  const id=input.value.replace(/\s/g,'')
  clearBrreg()
  const result=$('counterpartyResult'),job=registryJob
  if(!orgValid(id)){result.textContent='Oppgi et gyldig organisasjonsnummer med ni sifre.';return}
  result.textContent='Sjekker Enhetsregisteret …'
  try{
    const data=await lookup('br',id)
    if(job!==registryJob||input.value.replace(/\s/g,'')!==id)return
    if(data.organisasjonsnummer!==id||!data.navn)throw Error()
    const flags=[data.konkurs&&'Konkurs',data.underAvvikling&&'Under avvikling',data.underTvangsavviklingEllerTvangsopplosning&&'Under tvangsavvikling',data.slettedato&&'Slettet'].filter(Boolean)
    registryInfo={id,checkedAt:new Date().toISOString(),name:data.navn,vat:data.registrertIMvaregisteret,flags}
    const status=registryInfo.vat===true?'MVA-registrert':registryInfo.vat===false?'Ikke MVA-registrert':'MVA-status ukjent'
    result.textContent=[data.navn,status,...flags].join(' · ')+'. Dagens status. Kontroller forholdene på bilagsdatoen.'
    $('useBrName').hidden=false
    draw()
  }catch{if(job===registryJob)result.textContent='Ingen bekreftet match. Kontroller nummeret eller prøv igjen senere.'}
}
$('useBrName').onclick=()=>{
  if(!registryInfo)return
  if(v.party.value&&v.party.value.toLowerCase()!==registryInfo.name.toLowerCase()&&!confirm('Erstatte navnet i skjemaet med registrert navn?'))return
  v.party.value=registryInfo.name.slice(0,120)
  v.confirmed.checked=false
  draw()
}
function restoreRegistry(data){
  clearBrreg()
  if(!data)return
  registryInfo=data
  $('counterpartyResult').textContent=data.name+' · '+data.id+' · Tidligere oppslag. Sjekk på nytt for fersk status.'
  $('useBrName').hidden=false
}
