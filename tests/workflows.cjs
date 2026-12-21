const {chromium,webkit}=require('playwright'),assert=require('node:assert'),fs=require('fs'),{unzipSync}=require('fflate')
;(async()=>{
let wk=process.argv.includes('wk'),b=await(wk?webkit.launch({executablePath:process.env.WEBKIT_PATH}):chromium.launch({executablePath:process.env.CHROMIUM_PATH}))
try{let p=await b.newPage({locale:'nb-NO',viewport:{width:390,height:844}});let errors=[]
p.setDefaultTimeout(7500);p.on('pageerror',e=>{errors.push(e);console.log('ERROR',e)});p.on('dialog',d=>{console.log(d.message());d.type()==='beforeunload'?d.accept():d.dismiss()})
let click=s=>p.click(s),fill=(k,t)=>p.fill('#entry [name='+k+']',t),nav=async i=>{if(i>2&&await p.isVisible('#moreNav'))await click('#moreNav');await click('nav button:nth-child('+i+')')}
await p.goto(process.env.POCKET_TEST_URL)
await p.check('#acceptTerms');await p.click('#makeProfile');await p.waitForSelector('#save:enabled')
await click('#example');await p.waitForFunction(()=>!runningScan,null,{timeout:45000});await click('#view');await p.waitForFunction(()=>document.querySelector('#panel img')?.naturalWidth>0);await click('#closePanel')
await click('.tabs button:last-child');await fill('party','Kunde');await click('.tabs button:first-child')
assert.equal(await p.inputValue('[name=party]'),'Papirhuset')
await p.check('[name=confirmed]');assert.equal(await p.evaluate(()=>calc().tax),25000)
await click('#save');await p.waitForSelector('#list .item')
await nav(1);await click('.tabs button:last-child');assert.equal(await p.inputValue('[name=party]'),'Kunde')
await click('.tabs button:first-child');await fill('note','Overtidsmat');await fill('amount','500');await fill('date','2026-02-12');await fill('party','Annet')
await p.locator('#tips input').first().check();await click('#save');await p.waitForSelector('#list .item:nth-child(2)')
await p.fill('#findEntry','papirhuset');assert.equal(await p.locator('#list .item').count(),1);await p.fill('#findEntry','')
await p.selectOption('#filterState','review');assert.equal(await p.locator('#list .item').count(),1)
await p.selectOption('#period','2026-03');assert.equal(await p.locator('#list .item').count(),0)
await p.selectOption('#filterState','');assert.equal(await p.locator('#list .item').count(),1)
await click('#exportBtn');assert.match(await p.innerText('#panelBody'),/1 post\)/)
if(!wk){
const dl=p.waitForEvent('download');await click('#confirmExport')
const zip=unzipSync(fs.readFileSync(await (await dl).path()));console.log(Object.keys(zip))
assert(zip['Sjekkliste.txt']);assert(Buffer.from(zip['Les meg.txt']).toString().includes('Papirhuset'));assert(!Buffer.from(zip['Les meg.txt']).toString().includes('Annet'));assert.deepEqual(Buffer.from(zip[Object.keys(zip).find(a=>a.startsWith('bilag/'))]),fs.readFileSync('src/K-142.png'));assert.match(Buffer.from(zip['Forslag.csv']).toString(),/2710 Inngående MVA/)
}else await click('#closePanel')
await nav(5)
for(let [k,t] of Object.entries({emp:'Ansatt-9',base:'40000',bonus:'5000',ded:'12000',holiday:'12',aga:'14,1',otp:'900',memo:'Mars 2026',day:'2026-03-30'}))await p.fill('#wage [name='+k+']',t)
await p.selectOption('[name=kind]',{index:1})
assert.equal(await p.evaluate(()=>payroll().post.reduce((s,t)=>s+t[1],0)),0);assert.equal(await p.evaluate(()=>payroll().values['Etter trekk']),3300000)
await click('#paySave');await p.waitForSelector('#payList .item')
for(let width of [320,375,390,768,821,1024,1440]){
await p.setViewportSize({width,height:844});for(let i=1;i<=5;i++){await nav(i);const actual=await p.evaluate(()=>document.body.scrollWidth);if(width<actual)console.log('overflow',i,width,actual)}
}
await p.reload();await p.waitForSelector('#save:enabled');await nav(5);assert.equal(await p.locator('#payList .item').count(),1)
assert.deepEqual(errors,[]);console.log('VERIFIED')
}finally{await b.close()}})()
