// Internal working papers, not schemas for filing.
const taxSite='https://www.skatteetaten.no/bedrift-og-organisasjon/'
const formsCatalog=[
 ['mva','MVA-melding','Skatteetaten','Følg selskapets termin og kontroller frist for både levering og betaling.',taxSite+'avgifter/mva/mva-melding/',['Omsetning fordelt på satser, fritak og unntak','Utgående og inngående MVA i kroner','Import, omvendt avgiftsplikt og justeringer','Avstemt saldo og referanse til MVA-spesifikasjon']],
 ['amelding','A-melding','Lønnssystem','Normalt den 5. neste måned. Rapporter også aktive arbeidsforhold uten utbetaling når det kreves.',taxSite+'arbeidsgiver/a-meldingen/',['Underenhet og aktive arbeidsforhold','Lønnsarter, bonus og ytelser','Utbetalingsdatoer og forskuddstrekk','Avgiftssoner, grunnlag og avstemming']],
 ['skattas','Skattemelding for AS','Årsoppgjørssystem','Normalt 31. mai. Lever gjennom regnskaps- eller årsoppgjørssystem.',taxSite+'skatt/skattemelding-naringsdrivende/selskap/',['Regnskapsresultat og saldooversikt','Permanente og midlertidige forskjeller','Fremførbart underskudd og skattemessig resultat','Avstemt balanse og næringsspesifikasjon'],'AS'],
 ['skattenk','Skattemelding for ENK','Skatteetaten','Normalt 31. mai. Kontroller næringsopplysninger sammen med eierens skattemelding.',taxSite+'skatt/skattemelding-naringsdrivende/enk/',['Næringsinntekter og kostnader','Privat bruk og eieruttak','Avskrivninger og næringsformue','Personinntekt og avstemt resultat'],'ENK'],
 ['ars','Årsregnskap','Regnskapsregisteret · Altinn','Normalt innen én måned etter godkjenning og senest 31. juli ved kalenderår. Sjekk regnskapsplikt.','https://www.brreg.no/innsending-av-arsregnskap/',['Regnskapsperiode og godkjenningsdato','Resultat, balanse og noter','Signaturer, eventuell årsberetning og revisjonsberetning','Protokoll og referanse til komplett årsregnskap']],
 ['aksjer','Aksjonærregisteroppgave','Sluttbrukersystem','Normalt 31. januar. Fra juni 2026 brukes sluttbrukersystem, også ved korrigering.',taxSite+'rapportering-og-bransjer/aksjonarregisteroppgaven/',['Aksjeklasser og inngående beholdning','Overdragelser, emisjoner og kapitalendringer','Utbytte og vedtaksdatoer','Avstemming mot aksjeeierbok og utgående beholdning'],'AS'],
 ['samordnet','Samordnet registermelding','Brønnøysundregistrene · Altinn','Ved registrering eller endring. Kontroller hvilken registreringstjeneste som gjelder selskapsformen.','https://www.brreg.no/bedrift/samordnet-registermelding/',['Endringstype og virkningsdato','Nye opplysninger om adresse eller aktivitet','Roller, signatur og prokura','Vedtak, nødvendige vedlegg og signatarer']],
 ['eiere','Reelle rettighetshavere','Brønnøysundregistrene · Altinn','For registreringspliktige normalt innen 14 dager etter registrering eller endring.','https://www.brreg.no/reelle-rettighetshavere/',['Dato og årsak til oppdatering','Eierkjede og direkte eller indirekte kontroll','Vurderte kontrollgrunnlag og eierandeler','Dokumentasjon av resultat, også ved ingen identifiserte'],'AS'],
 ['registrering','Registrering i MVA-registeret','Skatteetaten','Kontroller relevant omsetning over tolv måneder. Vanlig grense er mer enn 50 000 kr.',taxSite+'avgifter/mva/registrere-endre-slette/',['Aktivitet og type registrering','Tellende omsetning siste tolv måneder','Dato og bilag for passering eller vilkår for forhåndsregistrering','Dokumentasjon og plan for fakturakorrigering']],
 ['inntekt','Inntektsmelding','NAV · arbeidsgiver','Ved aktuell ytelse. Sjekk varsel, periode og kanal hos NAV. Bruk kun intern referanse her.','https://www.nav.no/arbeidsgiver/inntektsmelding',['Underenhet og intern saksreferanse','Første fraværsdag og arbeidsgiverperiode der relevant','Beregnet månedsinntekt og varige endringer','Refusjon, naturalytelser og relevante datoer']]
].map(([id,title,channel,when,url,labels,legal])=>({id,title,channel,when,url,labels,legal}))
const definition=id=>formsCatalog.find(f=>f.id===id)
function formText(a){
 const t=definition(a.kind)
 return ['ARBEIDSGRUNNLAG · IKKE INNSENDT',t.title,current.firm+' · '+current.org,'Periode eller dato · '+a.period,'Ansvarlig · '+a.responsible,reviewLabel(a),t.channel,t.when,'',...t.labels.flatMap((label,i)=>[label,a.fields[i]||'Mangler','']),a.checked?'Grunnlag bekreftet av utfyller':'Ikke bekreftet av utfyller','Kontroller fullmakt, signer i mottakerens løsning og arkiver kvittering.',t.url].join('\r\n')
}
const demoForms=org=>'pocket-forms-v1-'+org
function filings(){
 return protectedMode?books[current.org]?.forms||[]:JSON.parse(localStorage.getItem(demoForms(current.org))||'[]')
}
const complete=a=>a.checked&&a.period.trim()&&a.responsible.trim()&&a.fields.every(t=>t.trim())
function hub(){
 $('filingCompany').textContent=current.firm+' · '+(current.org==='demo'?'Testdata':current.org)
 $('filingWork').replaceChildren()
 $('templates').replaceChildren()
 const role=books[current.org]?.role
 for(const t of formsCatalog){
   const pay=['amelding','inntekt'].includes(t.id)
   if(protectedMode&&role!=='eier'&&role!==(pay?'lonn':'regnskap'))continue
   const el=document.createElement('button')
   el.innerHTML='<span><b>'+t.title+'</b><small>'+t.channel+'</small></span><span aria-hidden=true>›</span>'
   el.onclick=()=>editFiling(t)
   $('templates').append(el)
 }
 $('templateIntro').hidden=!$('templates').children.length
 const list=$('filingList');list.innerHTML='<h2>Lagrede grunnlag</h2>'
 if(!filings().length)list.insertAdjacentHTML('beforeend','<p>Ingen lagrede grunnlag for selskapet.</p>')
 for(const a of filings()){
   const t=definition(a.kind),el=document.createElement('div')
   el.className='card item'
   el.innerHTML='<h3>'+t.title+' · '+esc(a.period||'Utkast')+'</h3><p>Ansvarlig · '+esc(a.responsible||'Ikke valgt')+'</p><div class=row><button>Åpne</button><button>Last ned grunnlag</button><button>Slett</button></div>'
   const [edit,download,remove]=el.querySelectorAll('button')
   edit.onclick=()=>editFiling(t,a)
   download.disabled=!complete(a)||protectedMode&&!approved(a)
   download.onclick=async()=>{if(await verifyCurrent()&&current.org===a.org)downloadText('Pocket-'+a.org+'-'+a.kind+'-'+a.id.slice(0,8)+'.txt',formText(a))}
   remove.hidden=protectedMode&&!isOwner()&&(approved(a)||identity.user!==a.author)
   remove.onclick=async()=>{
     if(!confirm('Slette grunnlaget?'))return
     if(protectedMode){
       try{await change(a.org,{op:'delete',store:'forms',id:a.id})}catch{return}
       books[a.org].forms=books[a.org].forms.filter(x=>x.id!==a.id)
     }else localStorage.setItem(demoForms(a.org),JSON.stringify(filings().filter(x=>x.id!==a.id)))
     hub()
   }
   addReview(el,'forms',a,complete(a)?[]:['Fyll ut alle felt og bekreft grunnlaget.'])
   list.append(el)
 }
}
function editFiling(t,old,period=''){
 const org=current.org
 const data=old||{period,responsible:identity?.user||'',fields:[]}
 const mismatch=t.legal&&['AS','ENK'].includes(current.legal)&&current.legal!==t.legal
 const form=document.createElement('form')
 form.id='filing';form.className='card'
 form.innerHTML='<div class=between><h2>'+t.title+'</h2><button type=button id=closeForm>Lukk</button></div><p>'+esc(current.firm)+' · '+org+'</p><p>'+t.when+'</p><a href="'+t.url+'" target=_blank rel="noopener noreferrer">'+t.channel+' ↗</a>'+
   (mismatch?'<p class=checkpoint>Gjelder normalt '+t.legal+'. Kontroller selskapsformen.</p>':'')+
   '<div class=pair><label>Periode eller dato<input name=period maxlength=60 value="'+esc(data.period)+'"></label><label>Ansvarlig for levering<input name=responsible maxlength=90 value="'+esc(data.responsible)+'"></label></div><p>Oppgi summer og dokumentreferanser. Unngå fødselsnummer og helseopplysninger.</p>'+
   t.labels.map((s,i)=>'<label>'+s+'<textarea name=field maxlength=900>'+esc(data.fields[i]||'')+'</textarea></label>').join('')+
   '<label class=row><input type=checkbox name=checked>Jeg har avstemt alle feltene og kontrollert fullmakt og vedlegg.</label><button class=primary>Lagre grunnlag</button><small>Endringer krever ny godkjenning. Ingen opplysninger sendes til myndighetene.</small>'
 $('filingWork').replaceChildren(form)
 form.scrollIntoView({block:'start'})
 $('closeForm').onclick=()=>form.remove()
 form.onsubmit=async e=>{
   e.preventDefault()
   const d=new FormData(form)
   const a={id:old?.id||crypto.randomUUID(),org,kind:t.id,period:d.get('period'),responsible:d.get('responsible'),fields:d.getAll('field'),checked:d.has('checked')}
   if(a.checked&&(mismatch||!complete(a)))return alert('Kontroller selskapsform og fyll ut alle felt før bekreftelse.')
   form.querySelector('.primary').disabled=true
   try{
     if(protectedMode)await saveItem('forms',a)
     const list=[a,...(protectedMode?books[org].forms:filings()).filter(x=>x.id!==a.id)]
     if(protectedMode)books[org].forms=list
     else localStorage.setItem(demoForms(org),JSON.stringify(list))
     if(current.org===org){hub();$('filingList').scrollIntoView();toast('Lagret · '+t.title)}
   }catch{form.querySelector('.primary').disabled=false}
 }
}
