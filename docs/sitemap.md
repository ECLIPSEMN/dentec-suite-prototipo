# Sitemap

Le rotte usano `HashRouter` (build statica pubblicabile ovunque): l'URL condivisibile è `https://host/#/clinica/pazienti/p3/odontogramma`.

## Trasversali
| Rotta | Schermata |
|---|---|
| `/` | Reindirizza alla home del ruolo attivo (`ROLE_HOME`) |
| `/demo` | Percorsi guidati (5 scenari) |
| `/design-system` | Catalogo dei componenti, palette degli stati, viewer 3D, odontogramma, stampa |
| `/impostazioni` | Impostazioni: CAD (exocad/3Shape), tema, compatto, **Ripristina dati demo**, integrazioni future |
| `/impostazioni/registro` | Registro attività (regola 8) |

## Clinica (accento teal)
| Rotta | Schermata | Ruoli |
|---|---|---|
| `/clinica` | Dashboard per ruolo (odontoiatra / segreteria / titolare / igienista / ASO) | tutti i ruoli clinici |
| `/clinica/agenda` | Agenda giorno/settimana/mese, per poltrona o operatore, drag & drop, lista d'attesa, stampa | tutti (ASO sola lettura) |
| `/clinica/sala-attesa` | Board accettazione + check-in | tutti |
| `/clinica/pazienti` | Elenco pazienti (filtri, viste, duplicati) | tutti |
| `/clinica/pazienti/:id` | Scheda paziente → Panoramica | |
| `…/anagrafica` `…/anamnesi` `…/odontogramma` `…/parodontale` `…/diario` `…/piani` `…/imaging` `…/lavori` `…/documenti` `…/pagamenti` `…/richiami` | Tab della scheda | |
| `/clinica/seduta/:apptId` | Modalità seduta (8 passi, tablet) | odontoiatra, igienista, ASO, titolare |
| `/clinica/prescrizione-lab` | Prescrizione digitale al laboratorio | odontoiatra, titolare |
| `/clinica/preventivi` | Pipeline preventivi | titolare, odontoiatra, segreteria |
| `/clinica/preventivi/:id` | Dettaglio preventivo (alternative, versioni, firma, stampa) | |
| `/clinica/lavori-lab` | Lavori di laboratorio interni (vista clinica) | titolare, odontoiatra, segreteria |
| `/clinica/cassa` | Cassa, fatture, rate, insoluti, chiusura di cassa, STS | titolare, segreteria |
| `/clinica/richiami` | Richiami e campagne | titolare, igienista, segreteria |
| `/clinica/magazzino` | Magazzino clinica + passaporto implantare | titolare, ASO |
| `/clinica/sterilizzazione` | Cicli di autoclave | titolare, ASO |
| `/clinica/report` | Report clinica | titolare |

## Laboratorio (accento indaco)
| Rotta | Schermata | Ruoli |
|---|---|---|
| `/laboratorio` | Dashboard (carico, consegne, ritardi, interno vs esterno) | titolare, resp. lab |
| `/laboratorio/posta` | Posta in arrivo ordini (+ inserimento manuale) | titolare, resp. lab |
| `/laboratorio/lavori` | Elenco lavori (filtri, viste) | titolare, resp. lab, odontoiatra, tecnico |
| `/laboratorio/lavori/:id` | Scheda lavoro (`?tab=` prescrizione, viewer, file, fasi, materiali, design, prove, messaggi, documenti, cronologia) | |
| `/laboratorio/produzione` | Kanban per fase con WIP | titolare, resp. lab |
| `/laboratorio/produzione/tecnici` | La mia coda | tecnico, resp. lab, titolare |
| `/laboratorio/produzione/calendario` | Calendario consegne (Gantt) | |
| `/laboratorio/produzione/macchinari` | Macchinari e nesting | |
| `/laboratorio/clienti`, `/laboratorio/clienti/:id` | Clienti (interno ed esterni) | |
| `/laboratorio/listini` | Listini e catalogo | |
| `/laboratorio/consegne` | Consegne, DDT, firma di ricevuta | |
| `/laboratorio/fatturazione` | Fatturazione lab (esterni mensile / interni) | |
| `/laboratorio/magazzino` | Magazzino laboratorio | |
| `/laboratorio/qualita` | Rifacimenti, non conformità | |
| `/laboratorio/report` | Report laboratorio | |

## Amministrazione (accento ardesia)
| Rotta | Schermata |
|---|---|
| `/amministrazione` | Dashboard economica |
| `/amministrazione/fatture` | Tutti i documenti fiscali e DDT |
| `/amministrazione/incassi` | Incassi, rate, insoluti |
| `/amministrazione/report` | Report economici |

## Portale studi esterni (layout proprio, responsive)
| Rotta | Schermata |
|---|---|
| `/portale` | Dashboard dello studio |
| `/portale/nuovo-ordine` | Procedura guidata (`?ripeti=ORDER_ID`) |
| `/portale/ordini`, `/portale/ordini/:id` | Elenco e tracciamento |
| `/portale/documenti` | DDT, conformità, fatture, estratto conto |

## Query string (contratti)
Vedi [guida-sviluppo.md](guida-sviluppo.md) §3.
