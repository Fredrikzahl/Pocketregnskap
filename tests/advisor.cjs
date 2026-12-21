const {chromium,webkit}=require('playwright'),assert=require('node:assert/strict')
;(async()=>{
 const wk=process.argv.includes('wk')
 const b=await(wk?webkit.launch({executablePath:process.env.WEBKIT_PATH}):chromium.launch({executablePath:process.env.CHROMIUM_PATH}))
 try{
  const p=await b.newPage({locale:'nb-NO',viewport:{width:390,height:844}})
  p.setDefaultTimeout(16000)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.goto(process.env.POCKET_TEST_URL)
  await p.check('#acceptTerms');await p.click('#makeProfile')
  await p.click('#moreNav');await p.click('nav button:nth-child(3)')
  await p.click('#taxScenario summary')
  assert.match(await p.innerText('#scenarioOutput'),/220,00/)
  await p.fill('#incomeBase','500')
  assert.match(await p.innerText('#scenarioOutput'),/110,00/)
  await p.fill('#incomeBase','-10')
  assert.match(await p.innerText('#scenarioOutput'),/ 0,00/)
  await p.click('[data-prompt*="kundemiddag"]')
  assert.match(await p.innerText('#answer'),/Dato, deltakere og formål/)
  await p.locator('#answer input').first().check()
  assert.match(await p.innerText('#reviewCount'),/1/)
  await p.fill('#askTopic','xyzxyz');await p.click('#askButton')
  assert.match(await p.innerText('#answer'),/ingen sikre treff/)
  assert.equal(await p.evaluate(()=>document.body.scrollWidth),390)
  assert.deepEqual(await p.evaluate(()=>{
   const a={id:'a',org:'demo',party:'Butikk',date:'2026-12-01',cents:100}
   return reviewQueue([a,{...a,id:'b'},{...a,org:'annen'}],current).map(x=>x.items.length)
  }),[2,1,1])
  assert.deepEqual(errors,[])
  console.log('OK · advice',wk?'WebKit':'Chromium')
 }finally{await b.close()}
})()
