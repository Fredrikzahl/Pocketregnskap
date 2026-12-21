const {chromium,webkit}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const wk=process.argv.includes('wk')
 const b=await(wk?webkit.launch({executablePath:process.env.WEBKIT_PATH}):chromium.launch({executablePath:process.env.CHROMIUM_PATH}))
 try{
  const p=await b.newPage({locale:'nb-NO',viewport:{width:360,height:800}})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.setDefaultTimeout(12000)
  await p.goto(process.env.POCKET_TEST_URL)
  await p.check('#acceptTerms');await p.click('#makeProfile')
  await p.waitForSelector('#calAdd')
  assert.deepEqual(await p.evaluate(()=>{
   const c={org:'x',legal:'AS',monthlyReport:'Ja',registered:'Ja',term:'Annenhver måned',calendarStart:'2026-12-01'}
   const at=d=>calendarRows(c,'eier',{},d).find(a=>a.key==='mva/2026-10')
   return [at('2026-12-06').state,at('2026-12-07').state,at('2026-12-11').status,
    calendarRows(c,'lonn',{},osloDate()).every(a=>a.kind==='amelding')]
  }),['yellow','red','Forfalt',true])
  await p.click('#calAdd')
  await p.selectOption('#calForm select','samordnet')
  await p.fill('#calForm [name=period]','Flytting')
  await p.click('#calForm button')
  const task=p.locator('.calTask').filter({hasText:'Flytting'})
  assert.match(await task.innerText(),/I dag/)
  await task.click()
  await p.check('#calForm [name=done]')
  await p.click('#calForm button')
  await p.waitForSelector('.calTask.green')
  await p.reload();await p.click('#calToggle')
  assert.match(await task.innerText(),/Utført/)
  await p.click('#calNext');assert.equal(await task.count(),0)
  await p.click('#calPrev')
  for(const width of [320,390,820,1360]){
   await p.setViewportSize({width,height:850})
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width)
  }
  await task.click();await p.uncheck('#calForm [name=done]');await p.click('#calForm button')
  assert.match(await task.innerText(),/I dag/)
  await task.click();await p.click('#calOpen')
  assert.equal(await p.inputValue('#filing [name=period]'),'Flytting')
  assert.deepEqual(errors,[])
  console.log('OK calendar',wk?'WebKit':'Chromium')
 }finally{await b.close()}
})()
