# Per il backend: entità e campi emersi dal front-end

I tipi TypeScript in `src/domain/types.ts` sono la bozza del modello dati; le macchine a stati in `src/domain/machines.ts` sono la bozza delle regole di workflow. Qui sintesi e note per database/API.

## Entità principali
| Entità | Campi chiave | Note |
|---|---|---|
| `Staff` / utenti | id, nome, ruolo, area, studioId (per utenti portale) | Autenticazione, RBAC (matrice in `ruoli.md`) |
| `Patient` | anagrafica, CF, contatti, medicoId, curante, tutore, consensi (data, firma), preferenza contatto, alerts[], profilo | Duplicati: stesso nome+nascita o CF |
| `AnamnesiVersion` | pazienteId, data, firmataDa, risposte{} | Versionata e firmata; alert derivati |
| `ToothMark` | pazienteId, fdi, level (esistente/piano/eseguito), cond, surfaces[M,O,D,V,L], data | Odontogramma a 3 livelli, storico per dente |
| `PerioExam` / `PerioTooth` | data, per dente: pd[6], bop[6], placca[6], rec[6], mobilità, forcazione | Confronto tra rilevazioni |
| `SessionNote` | pazienteId, apptId, medico, poltrona, testo, firmata, aggiunte[], materiali[] | Firmata = immutabile, solo addendum |
| `Quote` → `PlanAlt` → `PlanItem` | stato, versione, scelta, scadenza, firmato; alternative con fasi, sconto+motivo, acconto, rate; voci con codice, denti, operatore, fase, accettata, eseguita, labOrderId | Versioning e firma (immagine/hash) |
| `Appointment` | paziente, medico, poltrona, inizio, durata, tipo, stato, labOrderId, reminder{canale, stato} | Vincolo: prova/consegna/cementazione → lavoro collegato |
| `Absence`, `WaitlistEntry` | operatore, intervallo, tipo; paziente, durata, dal | |
| `LabClient` | interno/esterno, P.IVA, SDI/PEC, indirizzi[], medici[], listino, sconto, pagamento, fido, preferenze (design, consegna), accessi portale | |
| `CatalogItem`, `PriceList` | tipo lavoro, giorni per fase, prove, materiali, prezzi per listino | Stima fattibilità = somma fasi + prove + carico |
| `LabOrder` | cliente, origine (clinica/portale/manuale), paziente o codice, medico, tipo, elementi, pilastri, materiale, colore, margine, ritenzione, implantare{}, impronta, prove[], urgenza, stato, creato/promessa/stimata, apptId, note, annotazioni, alertClinici[], tecnico, files[], eventi[], fasi[], materiali[], esiti[], rifacimentoDi, prezzo, costoInterno, ddtId, fatturaId | Cuore del sistema; cronologia = event log |
| `OrderFile` | nome, tipo (STL/PLY/FOTO/CAD/PDF), versione, data | Storage oggetti + versioning; viewer 3D legge STL |
| `OrderPhase` | fase, tecnico, minuti (start/stop), checklist, note | |
| `Message`, `Notification`, `ActivityLog` | contesto/refId; destinatari per ruolo; registro attività | Websocket/push per le notifiche |
| `Doc` | tipo (DDT, FATTURA, FATTURA_LAB, RICEVUTA, NOTA_CREDITO), numero, cliente/paziente, ordini[], importo, stato, scadenza, tsInviato | Integrazione SDI (lab) e Sistema TS (clinica) |
| `Payment`, `Installment` | importo, metodo, causale, quoteId; rate con scadenza/pagata/sollecitata | |
| `Recall` | tipo, scadenza, esito, nota | Regole automatiche (6/12 mesi, post-devitalizzazione) |
| `StockItem`, `StockMove` | area, scorta minima, lotti[{lotto, scadenza, qta}], impianto? ; movimenti con paziente/dente/ordine | Tracciabilità lotto→paziente→dente (passaporto implantare) |
| `SterCycle` | numero, data, autoclave, esito, operatore, test BD, kit[]→paziente/appuntamento | |
| `Machine` | tipo, stato, coda[], nesting[{disco, ordini[]}] | |
| `Nonconformity` | ordine, causa, costo, responsabile, azione, stato | Statistiche rifacimenti |

## Eventi di dominio (regole §9) da implementare lato server
1. `appointment.moved` → aggiorna `LabOrder.promessa`, notifica laboratorio (R2).
2. `order.status_changed` → evento in cronologia ordine e paziente, notifica a prescrittore/studio (R3).
3. `quote.accepted` → proposta di prescrizioni dalle voci con codice `PRO*` (R4).
4. `appointment.completed` (cementazione) + `order.consegnato` → `order.completato`, voce di piano eseguita, fattura in bozza (R5).
5. `stock.used` → decremento lotto, movimento tracciato, alert sotto scorta (R6–R7).
6. Ogni mutazione rilevante → `ActivityLog` (R8).

## API indicative
REST/GraphQL per risorse sopra; endpoint di *feasibility* (`POST /lab/feasibility` → data stimata dato tipo, prove, urgenza, carico); upload firmati per STL/immagini; webhook SDI/STS; SSE/WebSocket per sala d'attesa e notifiche.

## Punti di integrazione già segnalati in UI («Integr. futura»)
Software CAD (exocad / 3Shape), software RX/CBCT, Sistema Tessera Sanitaria, SDI, PEC, provider SMS/WhatsApp, POS/pagamenti, esportazioni report.
