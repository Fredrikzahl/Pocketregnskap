// WebAuthn sends a public key or a signed response. Biometrics stay on the device.
function asBytes(value){
 const raw=value.replace(/-/g,'+').replace(/_/g,'/')
 return Uint8Array.from(atob(raw),s=>s.charCodeAt(0))
}
function asText(value){
 if(!value)return null
 let text=''
 for(const byte of new Uint8Array(value))text+=String.fromCharCode(byte)
 return btoa(text).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')
}
function supportsKeys(){
 return window.isSecureContext&&window.PublicKeyCredential&&navigator.credentials&&location.hostname==='localhost'
}
async function useKey({ticket,options},create=false){
 if(!supportsKeys())throw Error('Åpne Pocket i en oppdatert nettleser på localhost.')
 options.challenge=asBytes(options.challenge)
 if(create)options.user.id=asBytes(options.user.id)
 for(const item of [...(options.allowCredentials||[]),...(options.excludeCredentials||[])])item.id=asBytes(item.id)
 try{
   const credential=await navigator.credentials[create?'create':'get']({publicKey:options})
   const response=credential.response
   const data={clientDataJSON:asText(response.clientDataJSON)}
   if(create)data.attestationObject=asText(response.attestationObject)
   else Object.assign(data,{authenticatorData:asText(response.authenticatorData),signature:asText(response.signature),userHandle:asText(response.userHandle)})
   return {ticket,credential:{id:credential.id,type:credential.type,rawId:asText(credential.rawId),response:data}}
 }catch{
   throw Error('Passnøkkelen ble ikke bekreftet. Prøv igjen med enheten din.')
 }
}
function presentCodes(codes,after){
 const dialog=$('reserveDialog')
 const body=$('reserveList')
 body.replaceChildren(...codes.map(s=>{const el=document.createElement('code');el.textContent=s;return el}))
 $('kept').checked=false
 $('doneCodes').disabled=true
 $('kept').onchange=()=>$('doneCodes').disabled=!$('kept').checked
 $('doneCodes').onclick=()=>{body.replaceChildren();dialog.close()}
 dialog.oncancel=e=>e.preventDefault()
 dialog.onclose=()=>{body.replaceChildren();after()}
 dialog.showModal()
}
function keySettings(container){
 const active=identity.hasKey
 const area=document.createElement('div')
 area.className='card keySettings'
 area.innerHTML='<h3>@[fingerprint] Passnøkkel'+(active?' aktiv':'')+'</h3><p>'+
   (active?'Du bruker passnøkkel for innlogging, godkjenninger, bankkonto, tilganger og sikkerhetskopier. Nye reservekoder erstatter alle gamle koder.':
    'Logg inn med Touch ID, Face ID eller skjermlåsen på enheten. Gjelder din konto i alle selskaper. Du trenger passordet og en reservekode hvis du mister nøkkelen.')+'</p>'+
   (supportsKeys()?'<form autocomplete=off id=enrollForm>'+(active?'':'<label>Bekreft med passordet ditt<input id=keyPassword type=password minlength=12 maxlength=200 required autocomplete=current-password></label>')+
    '<button id=enableKey class=mint>'+(active?'Lag nye reservekoder':'Aktiver passnøkkel')+'</button><p role=status id=enrollError></p></form>':'<p>Bruk en oppdatert nettleser med støtte for passnøkler på localhost.</p>')
 container.append(area)
 if(!$('enrollForm'))return
 $('enrollForm').onsubmit=async e=>{
   e.preventDefault()
   const button=$('enableKey'),status=$('enrollError')
   button.disabled=true;status.textContent=''
   try{
     let result
     if(active)result=await api({op:'codes'})
     else{
       const password=$('keyPassword').value
       $('keyPassword').value=''
       const start=await api({op:'passkeyStart',password})
       result=await api({op:'passkeyFinish',proof:await useKey(start,true)})
       identity.hasKey=true
     }
     presentCodes(result.codes,settings)
   }catch(err){status.textContent=err.message}
   finally{button.disabled=false}
 }
}
function showKeyLogin(setup){
 if(setup)return
 $('keyLogin').hidden=$('lostKey').hidden=!supportsKeys()
 $('lostKey').onclick=()=>{
   const active=$('recoveryRow').hidden
   $('recoveryRow').hidden=!active;$('recovery').required=active
   $('lostKey').textContent=active?'Tilbake til innlogging':'Mistet passnøkkel'
   $('makeProfile').textContent=active?'Registrer ny passnøkkel':'Godta og logg inn'
   $('keyLogin').hidden=$('invite').parentElement.hidden=active
   $('loginError').hidden=true
   $('recovery').value=''
 }
 $('keyLogin').onclick=async ()=>{
   $('keyLogin').disabled=true
   $('loginError').hidden=true
   try{
     const proof=await useKey(await api({op:'passkeyOptions'}))
     enterAccount(await api({op:'passkeyLogin',proof,version:termsVersion}))
   }catch(e){loginMessage(e.message)}
   finally{$('keyLogin').disabled=false}
 }
}
async function replaceKey(){
 const start=await api({op:'recover',user:$('username').value,password:$('password').value,recovery:$('recovery').value})
 const r=await api({op:'passkeyFinish',proof:await useKey(start,true)})
 $('agreement').reset()
 presentCodes(r.codes,()=>location.reload())
}
function loginMessage(message){
 $('loginError').textContent=message
 $('loginError').hidden=false
 $('loginError').scrollIntoView({block:'center'})
}
function enterAccount(account){
 identity=account
 $('agreement').reset()
 openBooks({name:account.user,accepted:true,acceptedAt:account.acceptedAt,terms:termsBody,declaration:statement,version:termsVersion})
}
