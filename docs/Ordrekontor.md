# Ordrekontor for salg og formidling

Bruk kun testdata. Ordrekontoret vises øverst under **Registrer** for selskaper med navn som begynner med PROSALE. Andre kan velge **Firma → Firmakort → Arbeidsflyt → Ordrekontor · salg og formidling**. Velg **Standard regnskap** for å skjule panelet. Som ellers krever endring av firmakortet ny kontroll av utkast. Hvert av de fem selskapene har sin egen ordreliste.

På den lokale serveren har eier og regnskapsfører tilgang til ordrekontoret. Registrerere ser fortsatt vanlige bilag og fakturagrunnlag i sitt selskap. De får ikke opp det interne ordrenotatet eller kostnadsanslaget. Lønnsansvarlig får ingen ordretilgang. Nettleserdemoen er uten innlogging og uavhengig godkjenning.

## Fra forespørsel til levering

1. Velg **Ny ordre** eller **Les forespørsel**. Sistnevnte leser en tekstfil fra PROSALE-skjemaet med navn, e-post, tema og melding på hver sin linje. Kontroller at kundens juridiske navn erstatter kontaktpersonens navn, og at beskrivelsen er egnet for faktura. Ikke importer sensitive opplysninger. Teksten legges i et internt notat som holdes utenfor regnskapspakken.
2. Velg type, ordrenummer og status. Bruk serienummer eller utstyrs-ID, dato, sted og neste oppfølging der det er relevant. Skriv leieperiode og avtalevilkår i notatet. Angi fakturerbare leiedøgn manuelt. Ved utleie gjennom en partner må dere sjekke hvem som er avtalepart.
3. Registrer alle priser i kroner uten MVA. **Eget salg** bruker antall ganger enhetspris pluss eventuell frakt til kunden. **Formidling** bruker avtalt honorar eller prosentsats av antall ganger enhetspris. Bare provisjonen foreslås til partneren. Det er ingen forhåndsvalgte provisjonssatser. Et eksempel er ti døgn à 4 000 kr. Med en tenkt sats på 7,5 % blir forslaget 3 000 kr ekskl. MVA til partneren. Kontroller avtale og avgiftsbehandling. Ved selvfakturering må samme beløp ikke faktureres igjen.
4. Kostnadsanslaget er din kalkyle for dekningsbidrag. Registrerte kjøp vises separat inkl. MVA og trekkes ikke fra anslaget en gang til. Bruk **Legg til bilag** for å knytte et kjøp til ordren. Et kjøp til lager kan kreve annen behandling enn eget driftsmiddel.
5. Oppdater ordren ved tilbud, bekreftelse, klargjøring og transport. Ved levering velger du **Levert** og bekrefter dato og sted. Ved avbrutt salg velger du **Avsluttet uten salg**. Under **Tips** finner du sjekkpunkter for salget og snarveier til forespørsler som skal følges opp.

## Kontroll og fakturering

Velg **Lag fakturagrunnlag** på levert ordre. Kontroller kunde, beløp, levering, forfall og MVA. Sjekk org.nr. i Brreg der det er relevant. Fyll ut beskrivelsen og lagre. Én ordre kan ha ett aktivt salgsgrunnlag. Ordren låses når grunnlaget lagres. Rett eventuelle feil i ordredata før lagring. Dersom en ordre må korrigeres etter lagring av et utkast, må det ufakturerte utkastet fjernes før ordren kan endres. Ta vare på nødvendig dokumentasjon og historikk.

På lokal server må en annen bruker med godkjenningsrett kontrollere grunnlaget i **Oppfølging**. Ordre.csv i regnskapspakken viser koblingen mellom ordre og bilag i valgt periode. Utkastene er til kontroll. Åpne ordre uten bilag eller fakturagrunnlag er ikke med i ZIP-filen.

Utsted fakturaen i fakturasystemet. Kontroller beløp og forfall mot utkastet, og registrer deretter det eksterne fakturanummeret og datoen. Kontroller banken før du markerer fakturaen som fullt betalt. Disse statusene låses og gjelder kun oppfølging. De avstemmes ikke automatisk. Håndter delbetalinger, kreditnotaer, flere delleveranser, avvikende MVA-satser og rettinger i fagsystemet med regnskapsfører.

Ingen ordre sendes automatisk til PROSALE, Mio, kunder, partnere eller PowerOffice. Integrasjonen med PowerOffice Go Demo gjelder kun utvalgte kjøpsbilag.
