# Pocketregnskap • Veien til 9 av 10

**Beslutning**  
Prioriter én sammenhengende oppgave. Eieren skal kunne forklare et kjøp på mobilen, og regnskapsføreren skal kunne ferdigbehandle det i riktig selskap med minst mulig etterarbeid.

## Status etter andre utviklingsrunde

Serverversjonen har fått returhistorikk, navngitt utlegger, linjefordeling og manuelt vurdert MVA-fradrag. Første Fiken-test lager lokale eksempler på kjøpsutkast. Det gjenstår å verifisere kontoplan, betalingsmapping, mottak, vedlegg og beskyttelse mot gjentatt overføring i et testforetak. Fortsatt bare fiktive data.

## Slik måler vi kvalitet

Utgangstallene er faglige anslag fra markedsanalysen. Nye karakterer gis først etter pilot. Bruk skala 1–10 og rapporter median, spredning og feil per område. Hvert område må få minst 9 i median fra relevant brukergruppe og oppfylle kravene under. En alvorlig feil i tilgang, beløp eller MVA stopper lansering uansett gjennomsnitt.

### 1. Visuelt design • fra 8
Designansvarlig gjennomgår registrering, oppfølging, tips, lønn og maler med lange firmanavn, tomme lister, feil og store beløp. Ingen avkuttede handlinger, lesbar tekst ved 200 % zoom og kontrast på minst 4,5 til 1 for vanlig tekst. Ni av ti skal se hvilket firma de jobber i uten hjelp.

### 2. Kvitteringer • fra 8
Utvikler tester 100 varierte testbilag med fasit, blant annet svake bilder, kreditnotaer, flere satser og valuta. Minst 95 % riktige beløp og datoer på leselige standardbilag. Mål feil og blanke felt separat. Uklare bilag skal alltid til kontroll.

### 3. Mobil • fra 7
Testansvarlig prøver kamera, PDF fra Filer, meny, tastatur, skjermleser og avbrutt opplasting på fysisk iPhone og Android. Minst ni av ti eiere leverer riktig bilag uten hjelp på under ett minutt etter innlogging. Ingen tap av utkast ved selskapsbytte.

### 4. Uten regnskapskunnskap • fra 6
Produktansvarlig følger ti eiere uten å veilede. Ni skal klare kjøp, privat utlegg og fakturagrunnlag uten å velge konto. Ingen skal måtte gjette på fradragsrett. Prøv den nye faglige vurderingen for fullt og delvis fradrag, også når eieren er usikker.

### 5. Tips • fra 7
Regnskapsfører vurderer 30 norske eksempler med årstall, vilkår, dokumentasjonskrav og primærkilde. Minst 27 relevante førstetips, ingen feilaktige fradragsløfter. Vis ett konkret spørsmål først. Registrer dato for fagkontroll og sett utløpte råd på vent. Bokstoff må verifiseres mot gjeldende regler før bruk.

### 6. Samarbeid • fra 6
To byråer tester kontroll, retur, nytt svar, endring og ny godkjenning. Alle spørsmål, vedlegg og svar skal kunne spores til riktig bilag. Bevar historikken når kunden endrer utkast. Minst 30 % færre oppfølgingsspørsmål per 100 bilag uten mer tidsbruk for eieren.

### 7. Automatisering • fra 6
Utvikler avklarer API-pris og tilgang med Fiken. Test først med et isolert testforetak. Send godkjent grunnlag som kjøpsutkast med original, formål og intern ID. Les tilbake mottaks-ID. Ved nettbrudd må forrige forsøk avstemmes før nytt forsøk. Prøv samme bilag to ganger, feil firma, avbrudd og utløpt tilgang. Krav om null dubletter, feil selskap eller automatisk bokføring. Vurder bankmatching og neste integrasjon etter piloten.

### 8. Lanseringsklar • fra 5
Driftsansvarlig og fagansvarlig godkjenner sikker nettilgang, tilganger per firma, gjenoppretting, personvern, databehandleravtaler, oppbevaring og hendelseshåndtering. Test lønn, bonus, maler, frister og MVA særskilt. Ingen åpne kritiske feil. Begge byråer må kunne fullføre en måned, og minst ett må ville fortsette med en betalt pilot.

## Gjennomføring og beslutninger

1. **I gang nå.** Kort mobilmeny, synlig mottaker, relevante spørsmål, fire statuser og dokumentert behandling uten MVA-fradrag. Kontroller testpakken ved hver endring.
2. **Neste utviklingsrunde.** Fullfør returhistorikk, private utlegg, splittede kjøp og flere MVA-satser. Gjennomfør regelkontroll og tilgjengelighetstest. Bruk bare fiktive data.
3. **Integrasjon og drift.** Start med [Fikens API](https://api.fiken.no/api/v2/docs/). Avklar pris per selskap, teknisk tilgang og sikker drift før reelle kundedata. Avtal hvor endelig godkjenning skjer.
4. **Pilot.** To byråer og ti eiere med ett til fem selskaper prøver 30 sammenlignbare bilag per metode. Halvparten starter i dagens løsning. Bytt rekkefølge for resten. Mål aktiv tid for begge roller, antall avklaringer, feil, første gangs godkjenning og betalingsvilje inklusive API-kostnader. Evaluer etter en måned.
5. **Beslutning.** Ved under 9 på ett område skal ansvarlig dokumentere feil, rette og gjenta testen. Ved alvorlig feil stanses piloten til årsaken er verifisert rettet.

## Pilotlogg

Én rad per oppgave og metode. Bruk deltakerkode og fiktiv bilags-ID. Før tid i sekunder, antall spørsmål, om oppgaven ble løst uten hjelp og hva som stoppet deltakeren. Samle karakterer separat for hvert område. Unngå navn, personnummer og originalbilag i måleloggen.
