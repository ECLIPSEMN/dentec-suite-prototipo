# Guida di sviluppo e contratti tra moduli

Documento interno del prototipo. Descrive le fondamenta già pronte e i contratti (rotte, query string, store) che ogni modulo funzionale deve rispettare.

## 1. Fondamenta già pronte (NON riscriverle, importale)

| Cosa | Dove |
|---|---|
| Palette stati unica (`TONE`) | `src/domain/status.ts` |
| Macchine a stati (ordine, appuntamento, piano) + transizioni per ruolo | `src/domain/machines.ts` (`ORDER_STATES`, `ORDER_FLOW`, `allowedOrderTransitions(stato, ruolo)`, `APPT_STATES`, `APPT_TRANSITIONS`, `PLAN_STATES`, `PLAN_TRANSITIONS`, `KANBAN_COLUMNS`) |
| Ruoli, aree, permessi | `src/domain/roles.ts` (`can(role, perm)`, `ROLE_HOME`) |
| Regole di sincronizzazione (pure) | `src/domain/sync.ts` (`apptLabWarning`, `isLate`, `isOverdue`, `protesiDaPrescrivere`, `apptConflicts`, `isLabAppt`) |
| Tipi di dominio | `src/domain/types.ts` |
| Store Zustand persistito (dati + azioni) | `src/store/index.ts` → `useStore()`; UI effimera `src/store/ui.ts` → `useUI()`, `toast(testo, tono)` |
| Dati demo deterministici | `src/mocks/seed.ts`, `src/mocks/base.ts` (`STAFF`, `DOCTORS`, `TECHS`, `CLIENTS`, `CATALOG`, `PRESTAZIONI`, `POLTRONE`, `MACHINES`, `APPT_KIND_LABEL`, `ORDER_TYPE_LABEL`) |
| Date/valuta | `src/lib/dates.ts` (`fmtDate`, `fmtTime`, `fmtDateTime`, `fmtLong`, `fmtShort`, `ago`, `eur`, `age`, `rel`, `sameDay`, `WEEK`) |
| Helper | `src/lib/helpers.ts` (`pName`, `staffName`, `clientName`, `useCan`, `useRole`, `useStudioId`, `usePatient`, `useOrder`), `src/lib/utils.ts` (`cn`, `uid`, `initials`, `sortBy`) |
| UI base | `src/components/ui/base.tsx`: Button, IconButton, **FutureButton**, Tooltip, Field, Input, Textarea, Select, DatePicker, TimePicker, Checkbox, Radio, Switch, Combobox, Card, Tabs, Modal, Drawer, ConfirmDialog, Badge, StatusPill, Avatar, StatCard, EmptyState, Skeleton, Timeline, StatusStepper, KV, Spinner |
| DataTable | `src/components/ui/DataTable.tsx` (ricerca, filtri, viste salvate, colonne, selezione multipla, azioni di massa, paginazione, righe compatte) |
| Badge di dominio | `src/components/domain/badges.tsx`: `OrderStatusPill`, `ApptStatusPill`, `PlanStatusPill`, `LateBadge`, **`OriginBadge`** (provenienza), **`ClinicalAlerts`** (alert in rosso) |
| Odontogramma | `src/components/domain/Odontogram.tsx` (`Odontogram`, `OdontoLegend`, `ToothPicker`, `COND_META`) |
| Viewer 3D | `StlViewer.tsx` (`sources=[{id,name,url:sampleUrl('arcata-sup')}]`, `highlight=[fdi]`), `StlThumb.tsx` (`sample="arcata-sup"`) |
| Misc | `src/components/domain/misc.tsx`: `PageHeader`, `SignaturePad`, `FileDropzone`, `Qr`, `PrintSheet`, `PrintHeader`, `QrLabel`, `Kanban` (dnd-kit) |
| Fogli A4 | `src/components/domain/docs.tsx`: `DdtSheet`, `ConformitaSheet`, `LabelSheet`, `InvoiceSheet`, `QuoteSheet`, `ConsentSheet` (da mettere dentro `<Modal wide><PrintSheet>…`) |
| Drawer di anteprima globale | `useUI().openDrawer({kind:'paziente'|'ordine'|'appuntamento'|'studio'|'fattura', id})` — già montato nella shell |
| Router/shell/nav | `src/app/App.tsx` (rotte già cablate sui file stub), `src/app/nav.ts`, `src/app/Shell.tsx` |

Sample STL disponibili: `arcata-sup`, `arcata-inf`, `edentula-sup`, `scanbody-inf`, `morso` (vedi `sampleUrl` in StlViewer).

## 2. Regole di prodotto (tutte obbligatorie)

1. **Italiano ovunque.** Date `gg/mm/aaaa`, ore 24h, valuta con `eur()`, settimana da lunedì.
2. **Nessun pulsante morto.** Ogni azione o cambia stato dello store + `toast(...)`, oppure usa `<FutureButton tip="cosa farà">` (etichetta «Integr. futura» + tooltip).
3. **Azioni non permesse = nascoste**, non disabilitate (`useCan('perm')`, `can(role, perm)`, `allowedOrderTransitions`).
4. **Ogni lista** ha ricerca, filtri, stato vuoto (EmptyState) e apre il **drawer** al clic su riga (`openDrawer`), con «Apri scheda» verso la pagina completa. Usa `DataTable` salvo viste speciali (calendario/kanban).
5. **Ogni entità** ha una pagina di dettaglio con **cronologia** (`Timeline`).
6. **Colori di stato**: sempre `StatusPill`/`Badge` con `tone` presi dalle macchine a stati (mai colori ad hoc per stati). Provenienza: sempre `OriginBadge`. Alert clinici: sempre `ClinicalAlerts` (rosso) in intestazione paziente, slot agenda, modalità seduta e prescrizione lab.
7. **Stati e transizioni** solo da `src/domain/machines.ts` e dalle azioni dello store (`setOrderStatus`, `setApptStatus`, `setQuoteStatus`, …). Non scrivere logica di stato sparsa nei componenti.
8. **Privacy**: per gli studi esterni il paziente è sempre `pazienteCodice`; per ordini interni, nome solo ai ruoli clinici/laboratorio interni (nel portale esterno mai il nome).
9. **Tablet 1024 px**: bersagli ≥ 40 px nelle viste «alla poltrona» (Seduta, Sala d’attesa). Il portale esterno è responsive anche su smartphone (mobile-first, niente tabelle larghe: card).
10. **Accessibilità**: `aria-label` su icone/IconButton, focus visibile (già globale), tutto usabile da tastiera, contrasto AA.
11. **Stampa**: preventivi, consensi, DDT, conformità, fatture, etichette usano `PrintSheet` + fogli di `docs.tsx`.
12. **Dati**: niente `fetch` reali; tutto da `useStore()`. Per modifiche usa le azioni dello store; se manca un'azione necessaria, usa `useStore.setState(...)` localmente nel tuo modulo con una piccola funzione helper nel tuo file (non modificare `src/store/index.ts`).
13. **Aspetto**: gestionale pulito (stile Linear/Stripe/Notion): `Card`, bordi sottili, `text-sm`, spazi generosi, tabelle con righe da 40px (già nel DataTable). Usa le classi Tailwind del tema (`bg-surface`, `bg-muted`, `border-line`, `text-sub`, `text-ink`, `bg-accent`, `text-accent`, `bg-accent-soft`). Supporto tema scuro automatico se usi solo questi token.
14. Il portale NON usa la `Shell`: ha un proprio layout.

## 3. Contratti di rotta e query string

| Rotta | Contratto |
|---|---|
| `/clinica/agenda` | `?nuovo=1` apre il modale di nuovo appuntamento; `&paziente=ID` precompila il paziente; `&slot=ISO` precompila data/ora; `?appt=ID` apre/evidenzia l’appuntamento (e salta alla sua data); `?data=yyyy-MM-dd` mostra quel giorno |
| `/clinica/pazienti` | `?nuovo=1` apre «Nuovo paziente» |
| `/clinica/pazienti/:id[/anagrafica|anamnesi|odontogramma|parodontale|diario|piani|imaging|lavori|documenti|pagamenti|richiami]` | tab della scheda paziente (la panoramica è l’index) |
| `/clinica/seduta/:apptId` | modalità seduta guidata |
| `/clinica/prescrizione-lab` | `?paziente=ID` `&appt=ID` (appuntamento da collegare) `&quote=ID&voce=ID` (voce di piano da cui parte: alla creazione imposta `labOrderId` sulla voce) `&ordine=ID` (riprende una bozza) |
| `/clinica/preventivi` | `?nuovo=1[&paziente=ID]` apre la creazione |
| `/clinica/preventivi/:id` | dettaglio preventivo (confronto alternative, versioni, firma, stampa) |
| `/clinica/cassa` | `?incasso=1[&paziente=ID]` apre «Nuovo incasso» |
| `/laboratorio/posta` | `?nuovo=1` apre l’inserimento manuale (cedolino cartaceo) |
| `/laboratorio/lavori` | `?filtro=ritardo|miei|spedire|prova|cliente:ID` applica una vista |
| `/laboratorio/lavori/:id` | `?tab=prescrizione|viewer|file|fasi|materiali|design|prove|messaggi|documenti|cronologia` |
| `/laboratorio/clienti/:id` | scheda cliente (interno `dentec` o esterno `c1..c6`) |
| `/portale`, `/portale/nuovo-ordine`, `/portale/ordini`, `/portale/ordini/:id`, `/portale/documenti` | portale studio esterno (studio corrente = `useStudioId()`; ripeti ordine: `?ripeti=ORDER_ID`) |

## 4. Sincronizzazione clinica ↔ laboratorio (§9) — dove vive

| # | Regola | Implementazione |
|---|---|---|
| 1 | Appuntamento prova/consegna/cementazione collegato a un lavoro; avviso se la stima supera l’appuntamento | `apptLabWarning()` in `domain/sync.ts` → mostrarlo in **agenda**, **fascicolo (tab Lavori)** e **scheda lavoro**, con pulsante «Riprogramma» (usa `moveAppt`) |
| 2 | Spostare un appuntamento collegato: conferma, aggiorna scadenza lavoro, notifica lab | `moveAppt()` nello store (chiedere conferma con `ConfirmDialog` prima di chiamarlo) |
| 3 | Cambio fase lab → cronologia paziente + notifica al prescrittore/studio | `setOrderStatus()` nello store |
| 4 | Preventivo accettato con voci protesiche → proponi prescrizioni precompilate | `protesiDaPrescrivere(quote)` + `/clinica/prescrizione-lab?quote=&voce=&paziente=` |
| 5 | Consegnato + cementazione registrata → voce eseguita e fatturabile | `completeCementation(apptId)` (chiamata automaticamente quando l’appuntamento «cementazione» passa a `completato`) |
| 6 | Materiali con lotto scaricano il magazzino e restano tracciati | `useMaterial({...})` |
| 7 | Sotto scorta minima → alert | automatico in `useMaterial`; i magazzini mostrano comunque gli alert |
| 8 | Registro attività | `log()` è chiamata dalle azioni dello store; per azioni locali chiama `useStore.getState().log(azione, entita, link)` |

## 5. Come verificare

- Typecheck del progetto: `npx tsc -p tsconfig.app.json --noEmit`. Altri moduli vengono scritti in parallelo: ignora errori in file che non sono tuoi.
- NON eseguire `npm run build`, `npm install` né modificare `package.json`, `src/store/*`, `src/domain/*`, `src/components/ui/*`, `src/app/*`, `src/mocks/*`. Se serve una modifica a uno di questi, segnalala nel report finale (non farla).
- Puoi aggiungere componenti riusabili nella tua cartella `src/features/<area>/` (o `src/features/<area>/_shared/`).
