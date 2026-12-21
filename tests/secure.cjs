const {chromium,webkit}=require('playwright')
const fs=require('node:fs'),os=require('node:os'),assert=require('node:assert/strict')
const {spawn}=require('node:child_process'),{once}=require('node:events'),{unzipSync}=require('fflate')
;(async()=>{
const wk=process.argv.includes('wk')
fs.mkdirSync('test-results',{recursive:true})
const dir=fs.mkdtempSync(os.tmpdir()+'/pocket-test-')
const proc=spawn('python3',['server.py'],{env:{...process.env,POCKET_DATA:dir,POCKET_PORT:'0'}})
proc.stderr.pipe(process.stderr)
let stdout=''
for await(const buf of proc.stdout){
 stdout+=buf
 if(stdout.includes('Engangskode'))break
}
const code=stdout.trim().split(' ').pop(),url=stdout.match(/http:\/\/localhost:\d+/)[0]
const b=await(wk?webkit.launch({executablePath:process.env.WEBKIT_PATH}):chromium.launch({executablePath:process.env.CHROMIUM_PATH}))
let errors=[]
try{
const login=async(name,invite='')=>{
 const p=await b.newPage({locale:'nb-NO',viewport:{width:390,height:844}})
 p.setDefaultTimeout(8000)
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
 p.on('dialog',d=>{if(d.type()==='alert')console.log('alert',d.message());d.accept()})
 await p.goto(url)
 await p.fill('#username',name);await p.fill('#password','test-passphrase-2026');await p.fill('#invite',invite)
 await p.check('#acceptTerms');await p.click('#makeProfile');await p.waitForSelector('#logout')
 return p
}
const p=await login('owner',code)
const nav=(p,i)=>p.click('nav button:nth-child('+i+')')
const fill=async (p,form,data)=>{for(const [k,v] of Object.entries(data))await p.fill('#'+form+' [name='+k+']',v)}
const download=async(p,selector)=>{const ev=p.waitForEvent('download');await p.click(selector);return fs.readFileSync(await(await ev).path())}
await p.click('#createFirm')
await p.evaluate(()=>document.querySelectorAll('#add details').forEach(e=>e.open=true))
await fill(p,'add',{org:'123456785',firm:'Eksempelfirma AS',legal:'AS',addr:'Testveien 1',unit:'123456793',zone:'V',aga:'0',holiday:'12',since:'2025-01-01',bank:'12345678901'})
await p.selectOption('#add [name=registered]','Ja');await p.click('#add .primary')
await p.waitForSelector('#dialog',{state:'hidden'})
await nav(p,1)
await fill(p,'entry',{party:'Butikk',note:'Papir',amount:'1250',date:'2026-03-12'})
await p.selectOption('#entry [name=rate]','25')
assert(await p.isHidden('[name=confirmed]'))
await p.setInputFiles('#file','src/K-142.png');await p.waitForFunction(()=>!runningScan,null,{timeout:60000})
await p.selectOption('#entry [name=pay]',{index:0});await p.check('[name=confirmed]')
await p.click('#save');await p.waitForSelector('#list .item')
assert.equal(await p.locator('#list .checkpoint button').count(),0)
const self=await p.evaluate(async()=>{try{await api({op:'review',store:'entries',id:rows[0].id,org:current.org,revision:books[current.org].revision,decision:'approved',confirm:true});return false}catch{return true}})
assert(self)
await nav(p,5)
await fill(p,'wage',{emp:'ANS-1',base:'45000',ded:'12000',day:'2026-04-01',aga:'14,1',otp:'900',memo:'April'})
assert.match(await p.innerText('#paytips'),/Sjekk sone/)
await p.click('#paySave');await p.waitForSelector('#payList .item')
assert.match(await p.innerText('#payList'),/Sjekk sone/)
if(!wk)assert.doesNotMatch((await download(p,'#payExport')).toString(),/Debet 5000/)
await nav(p,6)
await p.evaluate(()=>document.getElementById('toast').hidden=true)
assert.equal(await p.locator('#templates button').count(),10)
for(const width of [320,390,821,1280]){
 await p.setViewportSize({width,height:844})
 if([390,1280].includes(width))await p.screenshot({path:'test-results/maler-'+width+'.png'})
 assert.equal(await p.evaluate(()=>document.body.scrollWidth),width)
}
await p.click('#templates button:first-child')
await p.fill('#filing [name=period]','2026 / 1')
for(let i=0;i<4;i++)await p.locator('#filing textarea').nth(i).fill('Avstemt '+i)
await p.check('#filing input[type=checkbox]');await p.click('#filing .primary')
await p.waitForSelector('#filingList .item')
assert(await p.isDisabled('#filingList .item button:nth-child(2)'))
await nav(p,4)
await p.click('#permissions summary')
await p.fill('[name=member]','kontroll');await p.selectOption('[name=grant]','regnskap');await p.click('#inviteForm button')
await p.waitForFunction(()=>document.getElementById('codeResult').innerText.includes('Engangskode'))
const invite=(await p.innerText('#codeResult')).split(' · ')[1]
const q=await login('kontroll',invite)
assert(await q.isHidden('nav button:nth-child(5)'));assert.equal(await q.evaluate(()=>wages.length),0)
await nav(q,2);await q.click('#list .checkpoint button');await q.check('#verified');await q.click('#approve');await q.waitForSelector('#panel',{state:'hidden'})
if(!wk){
 await q.click('#exportBtn');let pkg=unzipSync(await download(q,'#confirmExport'))
 assert.match(Buffer.from(pkg['Forslag.csv']).toString(),/2710 Inngående/)
}
await nav(q,6);assert.equal(await q.locator('#templates button').count(),8)
await q.click('#filingList .checkpoint button');await q.check('#verified');await q.click('#approve');await q.waitForSelector('#panel',{state:'hidden'})
assert(await q.isEnabled('#filingList .item button:nth-child(2)'))
const r=await login('owner')
await nav(r,4);await r.click('#copies summary')
const pass='separat-sikkerhetskopi'
if(!wk){
 await r.fill('#copyPass',pass);await r.fill('#repeatPass',pass)
 const bytes=await download(r,'#makeCopy')
 assert(!bytes.toString().includes('Eksempelfirma'))
 await r.click('#portfolio article button:last-child')
 await r.selectOption('[name=registered]','Nei');await r.click('#add .primary');await r.waitForSelector('#dialog',{state:'hidden'})
 await nav(r,2);await r.click('#exportBtn')
 const pkg=unzipSync(await download(r,'#confirmExport'))
 for(const key of ['Forslag.csv','Les meg.txt'])assert.doesNotMatch(Buffer.from(pkg[key]).toString(),/2710 Inngående/)
 await nav(r,4);await r.click('#copies summary')
 await r.setInputFiles('#copyFile',{name:'restore.pocket',mimeType:'application/octet-stream',buffer:bytes})
 await r.fill('#confirmOrg','123456785');await r.fill('#copyPass',pass);await r.click('#restoreCopy')
 await r.waitForSelector('#username')
 const restored=await login('owner')
 assert.deepEqual(await restored.evaluate(()=>[current.registered,rows.length,wages.length,filings().length,!!rows[0].review,rows[0].attachment.size]),['Ja',1,1,1,false,fs.statSync('src/K-142.png').size])
}
assert.deepEqual(errors,[])
console.log('OK · login, payroll, separation of duties, templates, review'+(wk?'':' and encrypted recovery'))
}finally{await b.close();proc.kill();fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1})
