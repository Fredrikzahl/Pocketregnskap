const {chromium}=require('playwright'),assert=require('node:assert')
;(async()=>{let b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});try{
let p=await b.newPage();p.on('pageerror',console.error);p.setDefaultTimeout(3000)
await p.goto(process.env.POCKET_TEST_URL)
await p.check('#acceptTerms');await p.click('#makeProfile');await p.waitForSelector('#save:enabled')
let put=(k,t)=>p.fill('[name='+k+']',t)
const org=i=>String([0,123456785,123456793,123456807,123456815,123456823][i])
for(let i=1;i<=5;i++){
await p.selectOption('#company','new');await put('firm','Firma '+i);await put('org',org(i));await p.click('#add .primary');await p.waitForSelector('#dialog',{state:'hidden'})
await put('party','Vendor'+i);await put('amount',String(i*110));await put('note','Papir');await p.selectOption('[name=pay]',{index:1})
await p.setInputFiles('#file',{name:i+'.png',mimeType:'image/png',buffer:Buffer.from('test'+i)})
}
assert.equal(await p.locator('#company option[value=new]').count(),0)
for(let i=1;i<=5;i++){
await p.selectOption('#company',org(i));await p.click('nav button:first-child');assert.equal(await p.innerText('#filename'),i+'.png');await p.click('#save');await p.waitForSelector('#list .item')
let dl=p.waitForEvent('download');await p.click('#exportBtn');await p.click('#confirmExport');let z=require('fflate').unzipSync(require('fs').readFileSync(await (await dl).path()))
assert.deepEqual(Buffer.from(z['Les meg.txt']).toString().match(/Vendor\d/g),['Vendor'+i])
assert.equal(Buffer.from(z[Object.keys(z).find(x=>x.startsWith('bilag/'))]).toString(),'test'+i)
}
await p.reload();await p.waitForSelector('#save:enabled');await p.setViewportSize({width:360,height:780});if(await p.isVisible('#moreNav'))await p.click('#moreNav');await p.click('nav button:nth-child(4)');assert.equal(await p.locator('article').count(),5);assert.equal(await p.evaluate(()=>document.body.scrollWidth),360);console.log(await p.innerText('#slots'))
}finally{await b.close()}})()
