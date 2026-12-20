# Decisioni prese (dove la specifica era ambigua)

1. **Router a hash.** `HashRouter` invece di `BrowserRouter`: la build è statica e funziona su qualsiasi hosting (anche aprendo `dist/` da file server) senza regole di rewrite. Gli URL restano condivisibili (`#/clinica/pazienti/p3/odontogramma`).
2. **Dati relativi a «oggi».** Il seed (`src/mocks/seed.ts`) genera tutte le date come offset da oggi con un RNG deterministico (mulberry32, seed fisso). Lo stato persistito in localStorage porta `seedDay`: se il giorno cambia, i dati demo vengono rigenerati (così la demo sembra sempre attuale); ruolo e tema restano.
3. **Persistenza.** Tutto lo store (dati + azioni utente) è in `localStorage` (`dentec-suite-v1`). «Ripristina dati demo» in `/impostazioni` ricostruisce il seed.
4. **Tailwind 3 + componenti scritti a mano** (niente shadcn/Radix): meno dipendenze, tema chiaro/scuro con variabili CSS (`rgb(var(--accent))`), accento per area tramite `data-area` sulla radice.
5. **Poltrone.** 3 poltrone (P1–P3) abbinate ai 3 odontoiatri come default, più la «Sala igiene» per l'igienista (4 colonne di agenda). Il titolare Ferrante è uno dei 3 odontoiatri.
6. **Studi esterni = 6** (Castellaneta, Laterza, Mottola, Palagiano, Massafra, Taranto). Matera e le altre località citate compaiono nelle anagrafiche dei pazienti. Il portale usa utenti demo `ext_c1…ext_c6`.
7. **Colonne «Al pagamento» e «Uscito»** della sala d'attesa non esistono nella macchina a stati dell'appuntamento (che termina in «Completato»): sono un'informazione di workflow di cassa mantenuta a parte.
8. **«In ritardo»** è calcolato (`isLate`: data stimata oltre la promessa; `isOverdue`: promessa già passata e lavoro non pronto) e non è uno stato memorizzato.
9. **Date di scadenza degli appuntamenti collegati.** Spostare un appuntamento di prova/consegna/cementazione imposta la *promessa* del lavoro alla nuova data dell'appuntamento (regola 2) e notifica il laboratorio.
10. **Viewer 3D.** Gli elementi «evidenziati» sono marcatori posizionati sulla geometria procedurale delle arcate di esempio (`src/lib/arch.ts`): sui file STL reali dell'utente sono indicativi (non c'è segmentazione dei denti).
11. **STL di esempio** generati da `scripts/generate-stl.ts` (`npm run samples`) e già inclusi in `public/samples/`.
12. **Miniature 3D** nelle liste: un solo renderer WebGL condiviso produce immagini cache (evita di esaurire i contesti WebGL).
13. **Privacy per esterni.** Gli ordini esterni hanno solo `pazienteCodice`; nel portale non compare mai un nome di paziente.
14. **Integrazioni.** STS, SDI, CAD, RX/CBCT, PEC, SMS/WhatsApp, POS non sono simulate in profondità: i pulsanti usano `FutureButton` («Integr. futura» + tooltip) oppure cambiano stato locale con toast e dicitura «simulato».
15. **Codice fiscale e P.IVA** sono fittizi.
16. **Anamnesi → alert.** Gli alert clinici derivano dalle risposte dell'anamnesi firmata (mappa risposta → tipo di alert).
17. **Code-splitting.** Bundle unico per semplicità del prototipo (avviso di dimensione in build ignorabile).
18. **Orari di apertura demo**: lun–ven 9–13 e 15–19, sabato 9–13 (usati per buchi in agenda e ricerca slot). Se «oggi» è domenica, la clinica lavora comunque in demo, così le dashboard non sono mai vuote.
19. **Assenze valide per tutta la clinica** usano `operatoreId: 'all'`.
20. **Override locali** (pagine di gestione laboratorio, listini, preferenze clienti, regole richiami, ordini d'acquisto in bozza, storico comunicazioni) sono salvati in `localStorage` con prefissi `dentec-g-*`, `dentec-client-overrides`, `dentec-comms-v1`, `dentec-cassa-oggi`: «Ripristina dati demo» in Impostazioni azzera quelli della gestione laboratorio; gli altri sono dati di contorno non critici.
21. **Esito prova per ruoli non tecnici**: l'odontoiatra o lo studio registra l'esito (`trialOutcome`); il rientro alla fase di ritorno è poi avviato dal laboratorio (la macchina a stati consente `rientrato → fase` solo ai tecnici).
22. **File STL caricati dall'utente** si visualizzano in locale (FileReader) ma non vengono persistiti nello store (solo metadati).
