# Matrice dei ruoli e permessi (simulata)

Il selettore **DEMO** in topbar cambia utente e ruolo senza login. Cambiando ruolo cambiano menu, area, dashboard iniziale e azioni; le azioni non permesse sono **nascoste**, non disabilitate. Fonte: `src/domain/roles.ts` (permessi) e `src/app/nav.ts` (menu).

| Ruolo | Area/e | Home | Cosa vede e fa |
|---|---|---|---|
| Titolare / Direttore sanitario | Clinica, Laboratorio, Amministrazione | `/clinica` | Tutto, report inclusi |
| Odontoiatra | Clinica, Laboratorio (solo lavori) | `/clinica` | Agenda, pazienti, cartella, piani, preventivi, prescrizioni lab, approvazione design, esiti prova, seduta |
| Igienista | Clinica | `/clinica/agenda` | Agenda, cartella parodontale, diario igiene, richiami, seduta |
| ASO | Clinica | `/clinica/sala-attesa` | Sala d'attesa, preparazione seduta, sterilizzazione, magazzino clinica (agenda in sola lettura) |
| Segreteria / Reception | Clinica | `/clinica` | Agenda, anagrafiche, accettazione, cassa, presentazione e firma preventivi, richiami, comunicazioni |
| Responsabile laboratorio | Laboratorio | `/laboratorio` | Tutto il laboratorio: posta, pianificazione, clienti, listini, consegne, fatturazione lab, qualità, report |
| Odontotecnico | Laboratorio | `/laboratorio/produzione/tecnici` | La propria coda, schede lavoro, viewer, fasi, materiali e lotti, tempi, macchinari, magazzino lab |
| Amministrazione | Amministrazione | `/amministrazione` | Fatturazione clinica e lab, incassi, insoluti, report economici, impostazioni |
| Studio esterno | Portale | `/portale` | Solo il portale: i propri ordini, paziente solo come codice interno |

## Permessi granulari (`Perm`)
`agenda.edit`, `paziente.view|edit`, `clinica.note`, `piano.edit`, `preventivo.present|sign`, `lab.prescrivi`, `lab.design.approva`, `lab.prova.esito`, `cassa`, `richiami`, `seduta`, `sterilizzazione`, `magazzino.clinica`, `report.clinica`, `lab.accetta|pianifica|fase|clienti|listini|consegne|fatture|magazzino|qualita|report|manuale|prova.invia`, `amm.fatture|report`.

## Transizioni per ruolo
Le transizioni di stato (ordine, appuntamento, piano) dichiarano i ruoli abilitati in `machines.ts`; `allowedOrderTransitions(stato, ruolo)` restituisce solo quelle disponibili.
