# Pocket-regnskap

Norsk testapp for å samle bilag, fakturagrunnlag og spørsmål til regnskapsfører. Demofirmaet har et innebygd kvitteringseksempel. Du kan også opprette inntil fem selskaper med separate arkiver.

![Registrering og kontroll på PC og mobil](docs/Pocket-visning.png)

## Prøv appen

1. Last ned prosjektet og pakk det ut. Kjør `python3 server.py` fra prosjektmappen. På Windows kan du bruke `py server.py`.
2. Åpne [Pocket-regnskap lokalt](http://127.0.0.1:8151/). Les [vilkårene](docs/Ansvar-og-bruk.txt) og opprett en lokal profil hvis du godtar dem.
3. Velg **Demofirma AS → Registrer → Prøv eksempel**. Kontroller kvittering, MVA og konteringsforslag. Lagre utkastet og åpne regnskapspakken i Arkiv.

Du kan også åpne den ferdige filen [Pocket-regnskap.html](Pocket-regnskap.html) lokalt i en nettleser. Enkelte nettlesere begrenser lagring og oppslag ved direkte filåpning. Bruk samme adresse og nettleser hver gang for å finne igjen dataene.

## Hva testversjonen gjør

- Lager utkast til kontering og viser mulige feil før overlevering.
- Samler kjøp, fakturagrunnlag, vedlegg, CSV og avklaringer i en ZIP per selskap og valgt periode. Lønn og bonus eksporteres separat.
- Viser regelbaserte tips og lar brukeren velge spørsmål til regnskapsfører.
- Henter offentlige opplysninger fra Enhetsregisteret og tjenestebeskrivelsen for MVA-melding fra Altinn ved valgte oppslag.

**Bruk bare fiktive data.** Profilen og godkjenningen lagres i nettleseren. Personer som deler nettleserprofil har tilgang til de samme dataene. Appen har ingen identitetskontroll, sikkerhetskopiering eller synkronisering. Den utfører ingen automatisk bokføring, betaling, fakturautsendelse eller innsending til myndigheter. Kontroller regler, satser og utkast med regnskapsfører.

## Dokumentasjon

[Brukerveiledning](docs/Brukerveiledning.txt) · [Profil på mobil](docs/Profil-mobil.png) · [Mobilflyt](docs/Pocket-mobil.png) · [Presentasjonsfilm](docs/Film.mp4) · [Demofilm](docs/Pocket-regnskap-demo.mp4)

Filmene viser en tidligere utgave av appen.

## Utvikling

Bruk Python 3 og Node.js med npm. HTML, CSS og JavaScript ligger i `src/`. Byggeskriptet setter inn demokvittering, Manrope, Lucide-ikoner og fflate sammen med lisensene. Legg ved oppdatert `Pocket-regnskap.html` når du gjør endringer i kildekoden.

```sh
npm ci
npm run build
npx playwright install chromium webkit
npm test
npm run test:webkit
```

Testene starter en midlertidig lokal server med den ferdige HTML-filen. De kontrollerer blant annet vilkår, lagring, bilag, tips, lønn, eksport og skillet mellom selskaper. Bruk `CHROMIUM_PATH` eller `WEBKIT_PATH` for å velge en lokal nettleser som støttes av Playwright.
