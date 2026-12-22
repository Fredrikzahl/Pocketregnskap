# Pocket-regnskap

Norsk testapp for å samle bilag, fakturagrunnlag og spørsmål til regnskapsfører. Demofirmaet har et innebygd kvitteringseksempel. Du kan også opprette inntil fem selskaper med separate arkiver.

![Registrering og kontroll på PC og mobil](docs/Pocket-visning.png)

[Arbeidsplan og mål for pilot](docs/Arbeidsplan.md)

## Lokal versjon med innlogging

På Mac kan du kjøre `bash Start-Pocket.command` i prosjektmappen. Alternativt bruker du Python 3.10 eller nyere med et eget miljø.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python server.py
```

Åpne [Pocket lokalt](http://localhost:8151/). Første engangskode vises i terminalen. Les [Start her](docs/Start-her.txt) om oppsett, roller, sikkerhet og gjenoppretting. Bruk testdata.

- **Firma** gir eieren tilgang til brukere, roller per selskap, hendelser og krypterte kopier. De andre rollene er registrerer, regnskapsfører og lønnsansvarlig.
- **Oppfølging og Lønn** skiller mellom utkast, returnerte og godkjente poster. En annen bruker kontrollerer før beløp frigis i forslagene. Endringer krever ny kontroll.
- **Maler** har ti arbeidsark for innlevering via Altinn og andre fagsystemer. MVA-melding, a-melding, skattemelding for AS og ENK, årsregnskap, aksjonærregisteroppgave, Samordnet registermelding, reelle rettighetshavere, registrering i MVA-registeret og inntektsmelding. Du må levere og signere eksternt.

## Ordrekontor

For bedrifter som PROSALE kan du lese utkast fra kontaktskjemaet, følge opp maskinsalg, tjenester og utleie, skille eget salg fra provisjon og samle bilag per ordre. En levert ordre kan gi ett fakturagrunnlag. Utstedelse og betaling registreres manuelt etter kontroll i fagsystemet. [Slik bruker du ordrekontoret](docs/Ordrekontor.md).

## PowerOffice Go Demo

Velg **Firma → PowerOffice Go → Vis eksempel** for en lokal demonstrasjon. Med [demonøkler](https://developer.poweroffice.net/gettingstarted/2) på serveren kan eier eller regnskapsfører kontrollere klienten, hente fire kontosaldoer og sende et godkjent testkjøp med originalvedlegg som bilagsutkast. Se [oppsett og begrensninger](docs/Start-her.txt).

Koblingen bruker kun Go sitt demomiljø. Kontroller bilaget og vedlegget i Go. Etter et sendeforsøk låses bilaget i Pocket, også ved uklart svar. Bruk **Sjekk mottak** før videre behandling. Tester med simulerte API-svar kjøres med `python3 -m unittest discover -s tests -p 'test_poweroffice.py'`. Verifisering med demoklient gjenstår.

## Passnøkler på lokal server

Logg inn, åpne **Firma → Passnøkkel** og bekreft med passordet. Lagre de seks reservekodene adskilt fra passordet. Én aktiv passnøkkel per konto gjelder alle selskaper. På kontoer med passnøkkel er passord alene sperret. Passord og reservekode kan bare brukes til å registrere en erstatning. Ved nytt sett med reservekoder blir alle tidligere koder ugyldige. Kontoer uten passnøkkel beholder passordinnlogging.

Bruk en nettleser som støtter WebAuthn på localhost. Serveren verifiserer brukeren via biblioteket webauthn, binder engangsforespørsler til økt og handling og krever ny bekreftelse for godkjenninger, tilganger, endret bankkonto, sikkerhetskopier og nye reservekoder. Dette gir ingen offentlig identitetsbekreftelse. En eventuell fremtidig BankID-integrasjon vil trenge egen avtale og kobling av verifiserte identiteter til lokale kontoer før felles økt- og rollehåndtering.

## Frittstående demo uten tilgangskontroll

Åpne [Pocket-regnskap.html](Pocket-regnskap.html) for lokal testing uten server. Godta [vilkårene](docs/Ansvar-og-bruk.txt), velg Demofirma AS → Registrer → Prøv AI-leser og kontroller utkastet. Den delte nettleserlagringen i demoen er separat fra serveren. Tidligere demodata flyttes ikke automatisk. Innlogging, godkjenning fra en annen bruker og serverkopier krever den lokale serverversjonen.

## Hva testversjonen gjør

- Lager utkast til kontering og viser mulige feil før overlevering.
- Samler kjøp, fakturagrunnlag, vedlegg, CSV og avklaringer i en ZIP per selskap og valgt periode. Lønn og bonus eksporteres separat.
- Viser regelbaserte tips og lar brukeren velge spørsmål til regnskapsfører.
- Leser bilder og PDF-er lokalt. Foreslår feltverdier og merker forhold du bør avklare før lagring.
- Slår opp selskaper, kunder og leverandører i [Enhetsregisteret](https://data.brreg.no/enhetsregisteret/api/docs/index.html). [Norges Bank](https://data.norges-bank.no/) gir veiledende valutakurser. [Altinns ressursregister](https://platform.altinn.no/resourceregistry/api/v1/resource/app_skd_mva-melding-innsending-v1) beskriver tjenesten for MVA-melding.

### Hvordan kvitteringen leses

Bilder behandles i en egen nettlesertråd med Tesseract og den norske LSTM-modellen. PDF.js henter tekst fra første side, eller lager et bilde for OCR hvis tekstlaget ikke kan brukes. Feltforslag og kontering følger egne regler. Det kreves ingen skynøkkel. Modellen følger med HTML-filen, så førstegangsinnlastingen er rundt 5,4 MB. Bilag sendes ingen steder under lesing.

Velg **Vis avlest tekst** for å sammenligne med originalen. Avklar betalingsmåte, formål og MVA. Eksempelet forutsetter firmakort. Beløp, prosent, dato og navn kan bli lest feil. Flere satser, retur, utenlandsk valuta og flersidige dokumenter krever særskilt kontroll. En varsling om slike forhold holder automatisk MVA-forslag tilbake. Ta vare på originalen.

Oppslag startes av brukeren. Brreg mottar organisasjonsnummeret, Norges Bank mottar valutakode og dato, og Altinn mottar en fast tjeneste-ID. Lokalt går oppslag via server.py med direkte oppslag som reserve. I den statiske mobiltesten brukes direkte forespørsler som enkelte tjenester og nettlesere kan blokkere. Altinn-funksjonen verifiserer ingen fullmakter og sender ingen meldinger.

**Bruk bare fiktive data.** I demoen lagres profilen og godkjenningen i nettleseren. Personer som deler nettleserprofil har tilgang til de samme dataene. Demoen har ingen identitetskontroll, sikkerhetskopiering eller synkronisering. Den utfører ingen automatisk bokføring, betaling, fakturautsendelse eller innsending til myndigheter. Kontroller regler, satser og utkast med regnskapsfører.

## Dokumentasjon

[Brukerveiledning](docs/Brukerveiledning.txt) · [Profil på mobil](docs/Profil-mobil.png) · [Mobilflyt](docs/Pocket-mobil.png) · [Presentasjonsfilm](docs/Film.mp4) · [Demofilm](docs/Pocket-regnskap-demo.mp4)

Filmene viser en tidligere utgave av appen.

## Utvikling

Aktiver Python-miljøet med `source .venv/bin/activate`. Bruk Node.js med npm. HTML, CSS og JavaScript ligger i `src/`. Byggeskriptet setter inn demokvittering, Manrope, Lucide-ikoner, fflate, PDF.js, Tesseract og norsk språkmodell sammen med lisensene. Legg ved oppdatert `Pocket-regnskap.html` når du gjør endringer i kildekoden.

```sh
npm ci
npm run build
npx playwright install chromium webkit
npm test
npm run test:webkit
python3 -m unittest discover -s tests
npm run test:secure
npm run test:passkeys
node tests/secure.cjs wk
```

Testene starter en midlertidig lokal server med den ferdige HTML-filen. De kontrollerer blant annet bilde- og PDF-lesing uten nettverk, vilkår, lagring, bilag, tips, lønn, eksport og skillet mellom selskaper. Bruk `CHROMIUM_PATH` eller `WEBKIT_PATH` for å velge en lokal nettleser som støttes av Playwright.

## Spør Pocket

Under Tips kan eier og regnskapsfører åpne kontrollpunkter på lagrede kjøp, finne råd med kilder og beregne et skatteeksempel for ordinære AS (2026). Lokalt søk er standard. Serveren kan bruke en valgfri Ollama-modell på samme maskin til valg av temaer. Se [Start her](docs/Start-her.txt) for databehandling og oppsett. Ingen modellvekter følger med.
