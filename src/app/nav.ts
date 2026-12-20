import { Activity, BarChart3, Boxes, CalendarDays, ClipboardList, CreditCard, FileText, FlaskConical, Gauge, Inbox, LayoutDashboard, ListChecks, Microscope, Package, Receipt, Settings, ShieldCheck, Stethoscope, Truck, Users, Wallet, Wrench, Bell, FileSpreadsheet, Armchair, BadgeEuro, type LucideIcon } from 'lucide-react'
import type { Area, Role } from '@/domain/roles'

export interface NavItem { to: string; label: string; icon: LucideIcon; roles: Role[]; end?: boolean }
const CL: Role[] = ['titolare', 'odontoiatra', 'igienista', 'aso', 'segreteria']
export const NAV: Record<Area, NavItem[]> = {
  clinica: [
    { to: '/clinica', label: 'Dashboard', icon: LayoutDashboard, roles: CL, end: true },
    { to: '/clinica/agenda', label: 'Agenda', icon: CalendarDays, roles: CL },
    { to: '/clinica/sala-attesa', label: 'Sala d’attesa', icon: Armchair, roles: CL },
    { to: '/clinica/pazienti', label: 'Pazienti', icon: Users, roles: CL },
    { to: '/clinica/preventivi', label: 'Preventivi', icon: FileText, roles: ['titolare', 'odontoiatra', 'segreteria'] },
    { to: '/clinica/lavori-lab', label: 'Lavori di laboratorio', icon: FlaskConical, roles: ['titolare', 'odontoiatra', 'segreteria'] },
    { to: '/clinica/cassa', label: 'Cassa e fatture', icon: CreditCard, roles: ['titolare', 'segreteria'] },
    { to: '/clinica/richiami', label: 'Richiami', icon: Bell, roles: ['titolare', 'igienista', 'segreteria'] },
    { to: '/clinica/magazzino', label: 'Magazzino', icon: Boxes, roles: ['titolare', 'aso'] },
    { to: '/clinica/sterilizzazione', label: 'Sterilizzazione', icon: ShieldCheck, roles: ['titolare', 'aso'] },
    { to: '/clinica/report', label: 'Report', icon: BarChart3, roles: ['titolare'] },
  ],
  laboratorio: [
    { to: '/laboratorio', label: 'Dashboard', icon: LayoutDashboard, roles: ['titolare', 'resp_lab'], end: true },
    { to: '/laboratorio/posta', label: 'Posta in arrivo', icon: Inbox, roles: ['titolare', 'resp_lab'] },
    { to: '/laboratorio/lavori', label: 'Lavori', icon: ListChecks, roles: ['titolare', 'resp_lab', 'odontoiatra', 'tecnico'] },
    { to: '/laboratorio/produzione', label: 'Produzione', icon: Wrench, roles: ['titolare', 'resp_lab'], end: true },
    { to: '/laboratorio/produzione/tecnici', label: 'La mia coda', icon: ClipboardList, roles: ['titolare', 'resp_lab', 'tecnico'] },
    { to: '/laboratorio/produzione/calendario', label: 'Calendario consegne', icon: CalendarDays, roles: ['titolare', 'resp_lab'] },
    { to: '/laboratorio/produzione/macchinari', label: 'Macchinari', icon: Gauge, roles: ['titolare', 'resp_lab', 'tecnico'] },
    { to: '/laboratorio/clienti', label: 'Clienti', icon: Stethoscope, roles: ['titolare', 'resp_lab'] },
    { to: '/laboratorio/listini', label: 'Listini e catalogo', icon: BadgeEuro, roles: ['titolare', 'resp_lab'] },
    { to: '/laboratorio/consegne', label: 'Consegne e DDT', icon: Truck, roles: ['titolare', 'resp_lab'] },
    { to: '/laboratorio/fatturazione', label: 'Fatturazione', icon: Receipt, roles: ['titolare', 'resp_lab'] },
    { to: '/laboratorio/magazzino', label: 'Magazzino', icon: Package, roles: ['titolare', 'resp_lab', 'tecnico'] },
    { to: '/laboratorio/qualita', label: 'Qualità', icon: Microscope, roles: ['titolare', 'resp_lab'] },
    { to: '/laboratorio/report', label: 'Report', icon: BarChart3, roles: ['titolare', 'resp_lab'] },
  ],
  amministrazione: [
    { to: '/amministrazione', label: 'Dashboard', icon: LayoutDashboard, roles: ['titolare', 'amministrazione'], end: true },
    { to: '/amministrazione/fatture', label: 'Fatturazione', icon: Receipt, roles: ['titolare', 'amministrazione'] },
    { to: '/amministrazione/incassi', label: 'Incassi e insoluti', icon: Wallet, roles: ['titolare', 'amministrazione'] },
    { to: '/amministrazione/report', label: 'Report economici', icon: FileSpreadsheet, roles: ['titolare', 'amministrazione'] },
    { to: '/impostazioni', label: 'Impostazioni', icon: Settings, roles: ['titolare', 'amministrazione'], end: true },
    { to: '/impostazioni/registro', label: 'Registro attività', icon: Activity, roles: ['titolare', 'amministrazione'] },
  ],
}
export const AREA_LABEL: Record<Area, string> = { clinica: 'Clinica', laboratorio: 'Laboratorio', amministrazione: 'Amministrazione' }
export const areaOf = (path: string): Area | 'portale' | 'altro' =>
  path.startsWith('/clinica') ? 'clinica' : path.startsWith('/laboratorio') ? 'laboratorio' : path.startsWith('/amministrazione') || path.startsWith('/impostazioni') ? 'amministrazione' : path.startsWith('/portale') ? 'portale' : 'altro'
