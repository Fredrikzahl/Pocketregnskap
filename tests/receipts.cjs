const assert = require('node:assert/strict')
const {chromium, webkit} = require('playwright')

// A small synthetic PDF with an embedded text layer.
function pdf(lines) {
  const text = 'BT /F1 14 Tf 16 TL 40 700 Td ' +
    lines.map(s => '(' + s + ") Tj T*").join(' ') + ' ET'
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length ' + text.length + ' >>\nstream\n' + text + '\nendstream'
  ]
  let file = '%PDF-1.4\n', xref = 'xref\n0 6\n0000000000 65535 f \n'
  objects.forEach((body, i) => {
    xref += String(file.length).padStart(10,'0') + ' 00000 n \n'
    file += (i+1)+' 0 obj\n'+body+'\nendobj\n'
  })
  return {name:'test.pdf',mimeType:'application/pdf',buffer:Buffer.from(
    file+xref+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+file.length+'\n%%EOF')}
}

;(async()=>{
  const wk=process.argv.includes('wk')
  const b=await (wk?webkit.launch({executablePath:process.env.WEBKIT_PATH}):chromium.launch({executablePath:process.env.CHROMIUM_PATH}))
  try{
    const p=await b.newPage({locale:'nb-NO',viewport:{width:390,height:844}})
    const errors=[],network=[]
    p.on('pageerror',e=>errors.push(e.message))
    p.setDefaultTimeout(15000)
    await p.goto(process.env.POCKET_TEST_URL)
    await p.check('#acceptTerms')
    await p.click('#makeProfile')
    await p.waitForSelector('#save:enabled')
    p.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url())})
    const wait=()=>p.waitForFunction(()=>!runningScan,null,{timeout:48000})
    const val=k=>p.inputValue('#entry [name='+k+']')
    await p.setInputFiles('#file','src/K-142.png')
    await wait()
    assert.equal(await val('party'),'Papirhuset')
    assert.equal(await val('pay'),'')
    assert.equal(await val('amount'),'1250,00')
    assert.equal(await val('date'),'2026-03-12')
    assert.equal(await val('reference'),'K-142')
    assert.equal(await val('rate'),'25')
    assert.match(await val('note'),/kopipapir/i)
    assert.equal(await p.isChecked('[name=confirmed]'),false)
    await p.click('#removeFile')
    assert.equal(await val('party'),'')
    await p.fill('#entry [name=note]','Behold min beskrivelse')
    await p.setInputFiles('#file',pdf(['PAPIR OG PENN AS','Org.nr. 123 456 785 MVA','Kvitteringsnr. 47011','04.03.2026','Kulepenn 250,00','MVA 25 % 50,00','Totalt 250,00']))
    await wait()
    assert.equal(await val('party'),'PAPIR OG PENN AS')
    assert.equal(await val('supplierOrg'),'123456785')
    assert.equal(await val('amount'),'250,00')
    assert.equal(await val('note'),'Behold min beskrivelse')
    assert.deepEqual(network,[])
    await p.route('**/oppslag/br/123456785',route=>route.fulfill({json:{organisasjonsnummer:'123456785',navn:'Papir og penn AS',registrertIMvaregisteret:false}}))
    await p.click('#brTitle')
    await p.click('#checkParty')
    await p.waitForSelector('#useBrName')
    assert.equal(await p.isVisible('#confirmRow'),false)
    assert.equal(await val('party'),'PAPIR OG PENN AS')
    await p.click('#useBrName')
    assert.equal(await val('party'),'Papir og penn AS')
    await p.click('#removeFile')
    await p.setInputFiles('#file','src/K-142.png')
    await p.click('#removeFile')
    assert.equal(await val('amount'),'')
    const parse=text=>p.evaluate(text=>parseReceipt({text}),text)
    for (const source of [
      'Totalt 115,00\nMVA 15% 15,00\nMVA 25% 25,00',
      'Sum 125,00\nMVA 25 % 20,00',
      'Total EUR 99,00\nVAT 25 % 19,80',
      'Kreditnota\nSum 100,00'
    ]) {
      const a=await parse(source)
      assert(a.block)
      assert(!a.fields.rate)
      if(a.currency||source.includes('Kreditnota'))assert(!a.fields.amount)
    }
    assert(!(await parse('31.02.2026\nTotalt 75,50\nTotalt 77,00')).fields.amount)
    assert.equal(await p.evaluate(()=>bankRate('BASE_CUR;QUOTE_CUR;UNIT_MULT;TIME_PERIOD;OBS_VALUE\nSEK;NOK;2;2026-03-12;106,5','SEK','2026-03-12')),1.065)
    assert.deepEqual(errors,[])
    console.log('Verified offline image OCR, PDF, editing, VAT, currency and registry handling')
  } finally { await b.close() }
})()
