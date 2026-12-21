const {chromium}=require('playwright')
const {spawn}=require('node:child_process')
const fs=require('node:fs'),os=require('node:os'),assert=require('node:assert/strict')
;(async()=>{
 const dir=fs.mkdtempSync(os.tmpdir()+'/pocket-keys-')
 const server=spawn('python3',['server.py'],{env:{...process.env,POCKET_DATA:dir,POCKET_PORT:'0'}})
 let browser
 try{
   server.stderr.pipe(process.stderr)
   let output=''
   for await(const buf of server.stdout){
     output+=buf
     if(output.includes('Engangskode'))break
   }
   const code=output.trim().split(' ').pop(),url=output.match(/http:\/\/localhost:\d+/)[0]
   browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
   const p=await browser.newPage({locale:'nb-NO',viewport:{width:390,height:844}})
   p.setDefaultTimeout(9000)
   const errors=[]
   p.on('pageerror',e=>errors.push(e.message))
   p.on('dialog',d=>{if(d.type()==='alert')errors.push(d.message());d.accept()})
   const cdp=await p.context().newCDPSession(p)
   await cdp.send('WebAuthn.enable')
   const add=()=>cdp.send('WebAuthn.addVirtualAuthenticator',{options:{
      protocol:'ctap2',transport:'internal',hasResidentKey:true,hasUserVerification:true,
      isUserVerified:true,automaticPresenceSimulation:true
   }})
   const first=await add()
   const password='test-passphrase-2026'
   const signIn=async(invite='',reserve='')=>{
      await p.fill('#username','eier');await p.fill('#password',password)
      if(invite)await p.fill('#invite',invite)
      if(reserve){await p.click('#lostKey');await p.fill('#recovery',reserve)}
      await p.check('#acceptTerms');await p.click('#makeProfile')
   }
   const keys=async()=>{
      await p.waitForSelector('#reserveDialog')
      const codes=await p.locator('#reserveList code').allTextContents()
      assert.equal(new Set(codes).size,6)
      assert(await p.isDisabled('#doneCodes'))
      await p.check('#kept');await p.click('#doneCodes')
      return codes
   }
   await p.goto(url.replace('localhost','127.0.0.1'))
   assert(p.url().startsWith(url))
   await signIn(code)
   await p.fill('#keyPassword',password)
   await p.click('#enableKey')
   const codes=await keys()
   assert.equal(await p.locator('#reserveList code').count(),0)
   await p.click('#createFirm')
   await p.fill('[name=org]','123456785');await p.fill('[name=firm]','Eksempel AS')
   await p.click('#add .primary');await p.waitForSelector('#dialog',{state:'hidden'})
   if(await p.isVisible('#moreNav'))await p.click('#moreNav');await p.click('nav button:nth-child(4)')
   await p.click('#permissions summary')
   await p.fill('[name=member]','regnskap');await p.click('#inviteForm button')
   await p.waitForFunction(()=>document.getElementById('codeResult').innerText.includes('Engangskode'))
   const counter=await cdp.send('WebAuthn.getCredentials',first)
   assert(counter.credentials[0].signCount>0)
   const guarded=await p.evaluate(async()=>{
     const org=current.org,revision=books[org].revision
     const probes=[
       {op:'review',store:'wages',decision:'approved'},
       {op:'firm',item:{...current,bank:'12345678901'}},
       {op:'restore'},{op:'backup'}
     ]
     return Promise.all(probes.map(async req=>{
        const response=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json','X-Pocket':identity.token},body:JSON.stringify({...req,org,revision})})
        return !!(await response.json()).challenge
     }))
   })
   assert(guarded.every(Boolean))
   await p.click('#logout');await p.waitForSelector('#keyLogin')
   fs.mkdirSync('test-results',{recursive:true})
   await p.screenshot({path:'test-results/passkey.png'})
   await signIn();await p.waitForSelector('#loginError')
   assert.match(await p.innerText('#loginError'),/passnøkkel/)
   await p.click('#keyLogin');await p.waitForSelector('#logout')
   if(await p.isVisible('#moreNav'))await p.click('#moreNav');await p.click('nav button:nth-child(4)')
   await p.click('#enableKey');const secondCodes=await keys()
   assert.notEqual(secondCodes[0],codes[0])
   await p.click('#logout');await p.waitForSelector('#keyLogin')
   await cdp.send('WebAuthn.removeVirtualAuthenticator',first)
   await add()
   await signIn('',secondCodes[0])
   await keys()
   await p.waitForSelector('#keyLogin')
   await signIn('',secondCodes[1])
   await p.waitForSelector('#loginError')
   assert.match(await p.innerText('#loginError'),/reservekode/)
   await p.click('#lostKey');await p.click('#keyLogin');await p.waitForSelector('#logout')
   assert.equal(await p.inputValue('#company'),'123456785')
   assert.deepEqual(errors,[])
   console.log('OK · WebAuthn activation, access confirmation, login, renewal, recovery on new device')
 }finally{
   if(browser)await browser.close()
   server.kill()
   fs.rmSync(dir,{recursive:true,force:true})
 }
})().catch(e=>{console.error(e);process.exitCode=1})
