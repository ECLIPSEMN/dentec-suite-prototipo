# Processi e macchine a stati

Unica fonte di verità nel codice: `src/domain/machines.ts` (stati, colori, transizioni e ruolo abilitato). La UI (badge, pulsanti, stepper, kanban) legge da lì.

## Ordine di laboratorio
```mermaid
stateDiagram-v2
  [*] --> Bozza
  Bozza --> Inviato: invia
  Inviato --> InVerifica: prende in carico
  InVerifica --> Sospeso: richiede chiarimenti
  Sospeso --> InVerifica: chiarimenti ricevuti
  InVerifica --> Accettato: accetta (tecnico + data promessa)
  Accettato --> CAD
  CAD --> DesignInApprovazione: invia design
  DesignInApprovazione --> CAD: richiede modifiche
  DesignInApprovazione --> Produzione: approva
  CAD --> Produzione
  Produzione --> Rifinitura
  Rifinitura --> ControlloQualita
  ControlloQualita --> Rifinitura: respinto
  ControlloQualita --> Pronto
  Pronto --> InConsegna
  InConsegna --> InProva: consegna per prova
  InProva --> Rientrato: prova con modifiche
  Rientrato --> CAD
  Rientrato --> Produzione
  Rientrato --> Rifinitura
  InProva --> Consegnato: prova OK
  InConsegna --> Consegnato
  Consegnato --> Completato: cementato / applicato
  Inviato --> Annullato
  InVerifica --> Annullato: rifiuto con motivo
  Completato --> [*]
```
Trasversali: **Annullato** (con motivo), **Rifacimento** (nuovo ordine collegato all'originale + non conformità), **In ritardo** (calcolato: stimata > promessa, `isLate`).

## Appuntamento
```mermaid
stateDiagram-v2
  [*] --> Prenotato
  Prenotato --> Confermato
  Confermato --> Arrivato: check-in
  Arrivato --> InSalaAttesa
  InSalaAttesa --> InPoltrona
  InPoltrona --> Completato
  Confermato --> NonPresentato
  Prenotato --> Annullato
  Confermato --> Annullato
  Prenotato --> DaRiprogrammare
  Confermato --> DaRiprogrammare
  NonPresentato --> DaRiprogrammare
  Annullato --> DaRiprogrammare
  DaRiprogrammare --> Prenotato
```

## Piano di cura e preventivo
```mermaid
stateDiagram-v2
  [*] --> Bozza
  Bozza --> Presentato
  Presentato --> Accettato
  Presentato --> AccettatoParziale: per fasi
  Presentato --> Rifiutato: con motivo
  Presentato --> Scaduto
  Accettato --> InCorso
  AccettatoParziale --> InCorso
  InCorso --> Completato
  Rifiutato --> Bozza
  Scaduto --> Bozza
```

## Flusso integrato clinica ↔ laboratorio
```mermaid
sequenceDiagram
  participant M as Medico
  participant C as Clinica (agenda/fascicolo)
  participant S as Store (regole §9)
  participant L as Laboratorio
  M->>C: Preventivo accettato (voci protesiche)
  C->>S: protesiDaPrescrivere() → propone prescrizioni (R4)
  M->>C: Prescrizione digitale (checklist + fattibilità)
  C->>L: Ordine "Inviato" nella posta in arrivo
  L->>S: Accetta / chiarimenti / rifiuta
  S-->>C: Cronologia paziente + notifica al medico (R3)
  L->>S: Cambio fase (CAD → produzione → qualità → pronto)
  S-->>C: Notifica e aggiornamento stima
  C->>S: Sposta appuntamento collegato (R2)
  S-->>L: Scadenza aggiornata + notifica
  Note over C,S: R1: se stimata > appuntamento → avviso in agenda, fascicolo e scheda lavoro
  L->>C: Consegna / prova in clinica
  M->>S: Esito prova (ok / modifiche)
  M->>C: Seduta di cementazione completata
  S->>C: Voce di piano eseguita e fatturabile (R5)
  S->>S: Materiali con lotto scaricano il magazzino (R6), alert sotto scorta (R7), registro attività (R8)
```
