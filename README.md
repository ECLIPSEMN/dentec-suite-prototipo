# Dentec Suite — prototipo front-end

Prototipo navigabile e cliccabile (dati fittizi, nessun backend) del gestionale per **Dentec Ginosa**: clinica odontoiatrica + laboratorio odontotecnico + portale studi esterni. Serve a validare organizzazione visiva, navigazione e processi **prima** di sviluppare il back-end.

## Avvio
```bash
npm install
npm run dev        # sviluppo → http://localhost:5173
npm run build      # build statica in dist/ (tsc strict + vite)
npm run preview    # anteprima della build
npm run samples    # rigenera gli STL di esempio in public/samples/
```
Stack: Vite · React 18 · TypeScript strict · Tailwind 3 · React Router (hash) · Zustand (persist) · Recharts · dnd-kit · three.js / @react-three/fiber · date-fns (it) · lucide-react.

## Come fare la demo
1. Apri `/#/demo`: **cinque percorsi guidati** (dal paziente al lavoro finito, ordine da studio esterno, conflitto agenda-laboratorio, giornata della segreteria, giornata del tecnico). Un banner «Passo X di Y» con «Avanti» accompagna da una schermata all'altra e cambia da solo l'utente giusto.
2. Il **selettore DEMO** in alto a destra cambia utente/ruolo (menu, area, dashboard e azioni cambiano davvero). Scegliendo un *Studio esterno* si entra nel portale.
3. **Ctrl/⌘ + K**: ricerca globale e azioni rapide («nuovo appuntamento per Rossi»). **?**: scorciatoie.
4. **Viewer 3D**: trascina un vero file `.stl` sulla finestra del viewer (scheda lavoro → Viewer 3D, o portale → nuovo ordine) per vederlo in locale (non viene inviato da nessuna parte).
5. `/#/design-system`: catalogo di componenti e palette degli stati.
6. **Ripristina dati demo**: Impostazioni → «Ripristina dati demo». I dati sono sempre relativi a «oggi».

## Struttura
```
src/app/            shell, router, design system, demo
src/components/ui/  componenti del design system
src/components/domain/  odontogramma, viewer STL, badge, fogli A4, kanban…
src/features/{clinica,laboratorio,amministrazione,portale}/
src/domain/         tipi, macchine a stati, ruoli, regole di sincronizzazione
src/mocks/          seed deterministico
src/store/          Zustand (dati) + UI
docs/               sitemap, processi (Mermaid), ruoli, decisioni, per-il-backend, guida-sviluppo
scripts/generate-stl.ts
```

## Documentazione
[sitemap](docs/sitemap.md) · [processi](docs/processi.md) · [ruoli](docs/ruoli.md) · [decisioni](docs/decisioni.md) · [per il backend](docs/per-il-backend.md) · [guida di sviluppo](docs/guida-sviluppo.md)

## Sincronizzazione clinica ↔ laboratorio
Le 8 regole del §9 sono implementate in `src/domain/sync.ts` e nelle azioni dello store (`src/store/index.ts`) e visibili nei percorsi demo.
