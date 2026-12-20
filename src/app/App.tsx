import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Shell } from './Shell'
import { useStore } from '@/store'
import { ROLE_AREAS, ROLE_HOME } from '@/domain/roles'
import { areaOf } from './nav'
import { Toaster } from '@/components/ui/base'
import { ClinicaDashboard } from '@/features/clinica/Dashboard'
import { Agenda } from '@/features/clinica/Agenda'
import { SalaAttesa } from '@/features/clinica/SalaAttesa'
import { PazientiList } from '@/features/clinica/Pazienti'
import { PazienteLayout } from '@/features/clinica/paziente/PazienteLayout'
import { PazPanoramica } from '@/features/clinica/paziente/Panoramica'
import { PazAnagrafica } from '@/features/clinica/paziente/Anagrafica'
import { PazAnamnesi } from '@/features/clinica/paziente/Anamnesi'
import { PazOdontogramma } from '@/features/clinica/paziente/Odontogramma'
import { PazParodontale } from '@/features/clinica/paziente/Parodontale'
import { PazDiario } from '@/features/clinica/paziente/Diario'
import { PazPiani } from '@/features/clinica/paziente/Piani'
import { PazImaging } from '@/features/clinica/paziente/Imaging'
import { PazLavoriLab } from '@/features/clinica/paziente/LavoriLab'
import { PazDocumenti } from '@/features/clinica/paziente/Documenti'
import { PazPagamenti } from '@/features/clinica/paziente/Pagamenti'
import { PazRichiami } from '@/features/clinica/paziente/RichiamiTab'
import { Seduta } from '@/features/clinica/Seduta'
import { PrescrizioneLab } from '@/features/clinica/PrescrizioneLab'
import { PreventiviPage } from '@/features/clinica/Preventivi'
import { PreventivoDetail } from '@/features/clinica/PreventivoDetail'
import { LavoriLabClinica } from '@/features/clinica/LavoriLab'
import { Cassa } from '@/features/clinica/Cassa'
import { RichiamiPage } from '@/features/clinica/Richiami'
import { MagazzinoClinica } from '@/features/clinica/MagazzinoClinica'
import { Sterilizzazione } from '@/features/clinica/Sterilizzazione'
import { ReportClinica } from '@/features/clinica/ReportClinica'
import { LabDashboard } from '@/features/laboratorio/Dashboard'
import { Posta } from '@/features/laboratorio/Posta'
import { LavoriList } from '@/features/laboratorio/Lavori'
import { LavoroDetail } from '@/features/laboratorio/LavoroDetail'
import { Produzione } from '@/features/laboratorio/Produzione'
import { CodaTecnico } from '@/features/laboratorio/CodaTecnico'
import { CalendarioConsegne } from '@/features/laboratorio/Calendario'
import { Macchinari } from '@/features/laboratorio/Macchinari'
import { ClientiList } from '@/features/laboratorio/Clienti'
import { ClienteDetail } from '@/features/laboratorio/ClienteDetail'
import { Listini } from '@/features/laboratorio/Listini'
import { Consegne } from '@/features/laboratorio/Consegne'
import { FatturazioneLab } from '@/features/laboratorio/Fatturazione'
import { MagazzinoLab } from '@/features/laboratorio/MagazzinoLab'
import { Qualita } from '@/features/laboratorio/Qualita'
import { ReportLab } from '@/features/laboratorio/ReportLab'
import { AmmDashboard } from '@/features/amministrazione/Dashboard'
import { FattureAmm } from '@/features/amministrazione/Fatture'
import { IncassiAmm } from '@/features/amministrazione/Incassi'
import { ReportAmm } from '@/features/amministrazione/Report'
import { Impostazioni } from '@/features/amministrazione/Impostazioni'
import { Registro } from '@/features/amministrazione/Registro'
import { PortaleLayout } from '@/features/portale/PortaleLayout'
import { PortaleDashboard } from '@/features/portale/PortaleDashboard'
import { NuovoOrdine } from '@/features/portale/NuovoOrdine'
import { PortaleOrdini } from '@/features/portale/Ordini'
import { PortaleOrdineDetail } from '@/features/portale/OrdineDetail'
import { PortaleDocumenti } from '@/features/portale/PortaleDocumenti'
import { DesignSystem } from './DesignSystem'
import { DemoPage, DemoBanner } from './Demo'
import { PageHeader } from '@/components/domain/misc'
import { EmptyState } from '@/components/ui/base'

function Guard({ children }: { children: JSX.Element }) {
  const role = useStore((s) => s.role); const { pathname } = useLocation()
  if (role === 'esterno') return <Navigate to="/portale" replace />
  const a = areaOf(pathname)
  if ((a === 'clinica' || a === 'laboratorio' || a === 'amministrazione') && !ROLE_AREAS[role].includes(a)) return <Navigate to={ROLE_HOME[role]} replace />
  return children
}
function Home() { const role = useStore((s) => s.role); return <Navigate to={ROLE_HOME[role]} replace /> }
function NotFound() { return <><PageHeader title="Pagina non trovata" /><EmptyState title="Questo indirizzo non esiste" text="Usa il menu o la ricerca (Ctrl+K) per tornare in un’area." /></> }

export default function App() {
  return (
    <HashRouter>
      <DemoBanner />
      <Routes>
        <Route path="/portale" element={<PortaleLayout />}>
          <Route index element={<PortaleDashboard />} />
          <Route path="nuovo-ordine" element={<NuovoOrdine />} />
          <Route path="ordini" element={<PortaleOrdini />} />
          <Route path="ordini/:id" element={<PortaleOrdineDetail />} />
          <Route path="documenti" element={<PortaleDocumenti />} />
        </Route>
        <Route element={<Shell />}>
          <Route index element={<Home />} />
          <Route path="clinica" element={<Guard><ClinicaDashboard /></Guard>} />
          <Route path="clinica/agenda" element={<Guard><Agenda /></Guard>} />
          <Route path="clinica/sala-attesa" element={<Guard><SalaAttesa /></Guard>} />
          <Route path="clinica/pazienti" element={<Guard><PazientiList /></Guard>} />
          <Route path="clinica/pazienti/:id" element={<Guard><PazienteLayout /></Guard>}>
            <Route index element={<PazPanoramica />} />
            <Route path="anagrafica" element={<PazAnagrafica />} />
            <Route path="anamnesi" element={<PazAnamnesi />} />
            <Route path="odontogramma" element={<PazOdontogramma />} />
            <Route path="parodontale" element={<PazParodontale />} />
            <Route path="diario" element={<PazDiario />} />
            <Route path="piani" element={<PazPiani />} />
            <Route path="imaging" element={<PazImaging />} />
            <Route path="lavori" element={<PazLavoriLab />} />
            <Route path="documenti" element={<PazDocumenti />} />
            <Route path="pagamenti" element={<PazPagamenti />} />
            <Route path="richiami" element={<PazRichiami />} />
          </Route>
          <Route path="clinica/seduta/:apptId" element={<Guard><Seduta /></Guard>} />
          <Route path="clinica/prescrizione-lab" element={<Guard><PrescrizioneLab /></Guard>} />
          <Route path="clinica/preventivi" element={<Guard><PreventiviPage /></Guard>} />
          <Route path="clinica/preventivi/:id" element={<Guard><PreventivoDetail /></Guard>} />
          <Route path="clinica/lavori-lab" element={<Guard><LavoriLabClinica /></Guard>} />
          <Route path="clinica/cassa" element={<Guard><Cassa /></Guard>} />
          <Route path="clinica/richiami" element={<Guard><RichiamiPage /></Guard>} />
          <Route path="clinica/magazzino" element={<Guard><MagazzinoClinica /></Guard>} />
          <Route path="clinica/sterilizzazione" element={<Guard><Sterilizzazione /></Guard>} />
          <Route path="clinica/report" element={<Guard><ReportClinica /></Guard>} />
          <Route path="laboratorio" element={<Guard><LabDashboard /></Guard>} />
          <Route path="laboratorio/posta" element={<Guard><Posta /></Guard>} />
          <Route path="laboratorio/lavori" element={<Guard><LavoriList /></Guard>} />
          <Route path="laboratorio/lavori/:id" element={<Guard><LavoroDetail /></Guard>} />
          <Route path="laboratorio/produzione" element={<Guard><Produzione /></Guard>} />
          <Route path="laboratorio/produzione/tecnici" element={<Guard><CodaTecnico /></Guard>} />
          <Route path="laboratorio/produzione/calendario" element={<Guard><CalendarioConsegne /></Guard>} />
          <Route path="laboratorio/produzione/macchinari" element={<Guard><Macchinari /></Guard>} />
          <Route path="laboratorio/clienti" element={<Guard><ClientiList /></Guard>} />
          <Route path="laboratorio/clienti/:id" element={<Guard><ClienteDetail /></Guard>} />
          <Route path="laboratorio/listini" element={<Guard><Listini /></Guard>} />
          <Route path="laboratorio/consegne" element={<Guard><Consegne /></Guard>} />
          <Route path="laboratorio/fatturazione" element={<Guard><FatturazioneLab /></Guard>} />
          <Route path="laboratorio/magazzino" element={<Guard><MagazzinoLab /></Guard>} />
          <Route path="laboratorio/qualita" element={<Guard><Qualita /></Guard>} />
          <Route path="laboratorio/report" element={<Guard><ReportLab /></Guard>} />
          <Route path="amministrazione" element={<Guard><AmmDashboard /></Guard>} />
          <Route path="amministrazione/fatture" element={<Guard><FattureAmm /></Guard>} />
          <Route path="amministrazione/incassi" element={<Guard><IncassiAmm /></Guard>} />
          <Route path="amministrazione/report" element={<Guard><ReportAmm /></Guard>} />
          <Route path="impostazioni" element={<Guard><Impostazioni /></Guard>} />
          <Route path="impostazioni/registro" element={<Guard><Registro /></Guard>} />
          <Route path="design-system" element={<DesignSystem />} />
          <Route path="demo" element={<DemoPage />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
      <Toaster />
    </HashRouter>
  )
}
