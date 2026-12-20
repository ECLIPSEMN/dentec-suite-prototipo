import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Bell, ChevronsLeft, ChevronsRight, CircleHelp, MessageSquare, Moon, Plus, Search, Send, Sun, FlaskConical, Stethoscope, Landmark, Palette, Compass } from 'lucide-react'
import { useStore } from '@/store'
import { useUI } from '@/store/ui'
import { NAV, AREA_LABEL, areaOf } from './nav'
import { ROLE_AREAS, ROLE_HOME, ROLE_LABEL, type Area, type Role } from '@/domain/roles'
import { Button, IconButton, Modal, Input, Tooltip } from '@/components/ui/base'
import { STAFF, CLIENTS } from '@/mocks/base'
import { cn } from '@/lib/utils'
import { ago, fmtDateTime } from '@/lib/dates'
import { EntityDrawer } from './EntityDrawer'
import { CommandPalette } from './CommandPalette'

const AREA_ICON: Record<Area, typeof Stethoscope> = { clinica: Stethoscope, laboratorio: FlaskConical, amministrazione: Landmark }

export function RoleSwitcher() {
  const { role, userId, setRole } = useStore()
  const nav = useNavigate()
  const cur = STAFF.find((s) => s.id === userId)
  const value = role === 'esterno' ? userId : userId
  return (
    <div className="flex items-center gap-1.5 rounded-md border border-dashed border-amber-400 bg-amber-50 px-2 py-1 dark:bg-amber-950/40" title="Selettore DEMO di utente e ruolo: mostra ogni vista senza login">
      <span className="text-[10px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-300">Demo</span>
      <select aria-label="Cambia utente demo" value={value} className="max-w-[11rem] bg-transparent text-xs font-medium focus:outline-none"
        onChange={(e) => {
          const v = e.target.value
          if (v.startsWith('ext_')) { setRole('esterno', v); nav(ROLE_HOME.esterno); return }
          const s = STAFF.find((x) => x.id === v)!
          setRole(s.ruolo, s.id); nav(ROLE_HOME[s.ruolo])
        }}>
        <optgroup label="Clinica Dentec">{STAFF.filter((s) => s.area === 'clinica').map((s) => <option key={s.id} value={s.id}>{s.nome.replace('Dott.ssa ', 'Dr.ssa ').replace('Dott. ', 'Dr. ')} — {ROLE_LABEL[s.ruolo].split(' /')[0]}</option>)}</optgroup>
        <optgroup label="Laboratorio">{STAFF.filter((s) => s.area === 'laboratorio').map((s) => <option key={s.id} value={s.id}>{s.nome} — {s.sub?.split('·').pop()?.trim()}</option>)}</optgroup>
        <optgroup label="Amministrazione">{STAFF.filter((s) => s.area === 'amministrazione').map((s) => <option key={s.id} value={s.id}>{s.nome} — Amministrazione</option>)}</optgroup>
        <optgroup label="Studi esterni (portale)">{CLIENTS.filter((c) => !c.interno).map((c) => <option key={c.id} value={`ext_${c.id}`}>{c.nome}</option>)}</optgroup>
      </select>
      {cur && <span className="sr-only">{cur.nome}</span>}
    </div>
  )
}

function NewMenu() {
  const [open, setOpen] = useState(false); const nav = useNavigate(); const role = useStore((s) => s.role)
  const items = ([
    { label: 'Appuntamento', to: '/clinica/agenda?nuovo=1', roles: ['titolare', 'odontoiatra', 'igienista', 'segreteria'] },
    { label: 'Paziente', to: '/clinica/pazienti?nuovo=1', roles: ['titolare', 'odontoiatra', 'segreteria'] },
    { label: 'Preventivo', to: '/clinica/preventivi?nuovo=1', roles: ['titolare', 'odontoiatra', 'segreteria'] },
    { label: 'Prescrizione al laboratorio', to: '/clinica/prescrizione-lab', roles: ['titolare', 'odontoiatra'] },
    { label: 'Ordine esterno (inserimento manuale)', to: '/laboratorio/posta?nuovo=1', roles: ['titolare', 'resp_lab'] },
    { label: 'Incasso', to: '/clinica/cassa?incasso=1', roles: ['titolare', 'segreteria'] },
  ] as { label: string; to: string; roles: Role[] }[]).filter((i) => i.roles.includes(role))
  if (!items.length) return null
  return (
    <div className="relative">
      <Button variant="accent" size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => setOpen(!open)} aria-haspopup="menu" aria-expanded={open}>Nuovo</Button>
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div role="menu" className="absolute right-0 z-40 mt-1 w-64 rounded-md border border-line bg-surface p-1 shadow-pop">
            {items.map((i) => <button key={i.label} role="menuitem" onClick={() => { setOpen(false); nav(i.to) }} className="block w-full rounded px-3 py-1.5 text-left text-sm hover:bg-muted">{i.label}</button>)}
          </div>
        </>
      )}
    </div>
  )
}

function NotificationsPanel() {
  const { notifications, role, markAllRead } = useStore(); const { notif, setNotif } = useUI(); const nav = useNavigate()
  const mine = notifications.filter((n) => n.destinatari.includes(role)).slice(0, 30)
  return (
    <Modal open={notif} onClose={() => setNotif(false)} title="Notifiche" footer={<Button onClick={() => markAllRead()}>Segna tutte come lette</Button>}>
      {mine.length === 0 && <p className="text-sm text-sub">Nessuna notifica per questo ruolo.</p>}
      <ul className="divide-y divide-line">{mine.map((n) => (
        <li key={n.id}><button onClick={() => { setNotif(false); nav(n.link) }} className="flex w-full items-start gap-2 py-2.5 text-left hover:bg-muted/50">
          <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', n.letta ? 'bg-line' : n.tono === 'red' ? 'bg-red-500' : n.tono === 'amber' ? 'bg-amber-500' : n.tono === 'green' ? 'bg-emerald-500' : 'bg-blue-500')} />
          <span className="min-w-0 flex-1"><span className={cn('block text-sm', !n.letta && 'font-semibold')}>{n.titolo}</span><span className="block text-xs text-sub">{n.testo}</span><span className="text-[11px] text-sub">{ago(n.data)}</span></span></button></li>))}</ul>
    </Modal>
  )
}
function ChatPanel() {
  const { messages, sendMessage, userId } = useStore(); const { chat, setChat } = useUI(); const [txt, setTxt] = useState('')
  const me = STAFF.find((s) => s.id === userId)?.nome ?? 'Utente'
  const list = messages.filter((m) => m.contesto === 'chat')
  return (
    <Modal open={chat} onClose={() => setChat(false)} title="Chat interna · #generale" footer={<div className="flex w-full gap-2"><Input aria-label="Messaggio" placeholder="Scrivi un messaggio…" value={txt} onChange={(e) => setTxt(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && txt.trim()) { sendMessage({ contesto: 'chat', refId: 'generale', autore: me, ruolo: 'clinica', testo: txt }); setTxt('') } }} /><Button variant="accent" icon={<Send className="h-4 w-4" />} onClick={() => { if (txt.trim()) { sendMessage({ contesto: 'chat', refId: 'generale', autore: me, ruolo: 'clinica', testo: txt }); setTxt('') } }}>Invia</Button></div>}>
      <ul className="space-y-3">{list.map((m) => <li key={m.id} className="text-sm"><b>{m.autore}</b> <span className="text-xs text-sub">{fmtDateTime(m.data)}</span><div>{m.testo}</div></li>)}</ul>
    </Modal>
  )
}
const SHORTCUTS: [string, string][] = [['Ctrl/⌘ + K', 'Ricerca globale e azioni rapide'], ['?', 'Mostra questa guida'], ['G poi A', 'Vai all’agenda'], ['G poi P', 'Vai ai pazienti'], ['G poi L', 'Vai ai lavori di laboratorio'], ['G poi H', 'Vai alla dashboard dell’area'], ['Esc', 'Chiudi pannelli e finestre'], ['Maiusc/Ctrl + clic', 'Selezione multipla di denti nell’odontogramma'], ['Invio', 'Apre la riga selezionata nelle tabelle']]
function HelpModal() {
  const { help, setHelp } = useUI()
  return <Modal open={help} onClose={() => setHelp(false)} title="Scorciatoie da tastiera"><dl className="divide-y divide-line">{SHORTCUTS.map(([k, d]) => <div key={k} className="flex items-center justify-between py-2 text-sm"><dd>{d}</dd><dt><kbd className="rounded border border-line bg-muted px-1.5 py-0.5 text-xs font-semibold">{k}</kbd></dt></div>)}</dl></Modal>
}

export function Shell() {
  const { role, collapsed, toggleSidebar, theme, setTheme, notifications, messages } = useStore()
  const { setPalette, setHelp, setNotif, setChat } = useUI()
  const loc = useLocation(); const nav = useNavigate()
  const area = areaOf(loc.pathname)
  const curArea: Area = area === 'clinica' || area === 'laboratorio' || area === 'amministrazione' ? area : ROLE_AREAS[role][0] ?? 'clinica'
  const areas = ROLE_AREAS[role]
  const items = NAV[curArea].filter((i) => i.roles.includes(role))
  const unread = notifications.filter((n) => !n.letta && n.destinatari.includes(role)).length
  const unreadChat = messages.filter((m) => m.contesto === 'chat' && !m.letto).length

  useEffect(() => { document.documentElement.classList.toggle('dark', theme === 'dark') }, [theme])
  useEffect(() => {
    let g = 0
    const f = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) || t.isContentEditable) return
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPalette(true); return }
      if (e.key === '?') { setHelp(true); return }
      if (e.key.toLowerCase() === 'g') { g = Date.now(); return }
      if (Date.now() - g < 900) { const k = e.key.toLowerCase(); const m: Record<string, string> = { a: '/clinica/agenda', p: '/clinica/pazienti', l: '/laboratorio/lavori', h: ROLE_HOME[role] }; if (m[k]) { nav(m[k]); g = 0 } }
    }
    window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f)
  }, [nav, role, setPalette, setHelp])
  useEffect(() => { document.documentElement.dataset.area = curArea }, [curArea])

  return (
    <div data-area={curArea} className="flex h-full bg-bg text-ink">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-[100] focus:bg-surface focus:p-2">Vai al contenuto</a>
      {/* Sidebar */}
      <aside aria-label="Navigazione principale" className={cn('no-print flex shrink-0 flex-col border-r border-line bg-surface transition-[width]', collapsed ? 'w-[60px]' : 'w-[232px]')}>
        <div className="flex h-14 items-center gap-2 border-b border-line px-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent text-sm font-bold text-white">D</span>
          {!collapsed && <div className="leading-tight"><div className="text-sm font-semibold">Dentec Suite</div><div className="text-[11px] text-sub">{AREA_LABEL[curArea]}</div></div>}
        </div>
        {areas.length > 1 && (
          <div className={cn('flex gap-1 p-2', collapsed && 'flex-col')} role="tablist" aria-label="Area">
            {areas.map((a) => { const I = AREA_ICON[a]; const on = a === curArea; return (
              <Tooltip key={a} text={AREA_LABEL[a]} className="flex-1"><button role="tab" aria-selected={on} aria-label={AREA_LABEL[a]} onClick={() => nav(ROLE_HOME[role] && NAV[a].find((i) => i.roles.includes(role))?.to || `/${a}`)} className={cn('flex w-full items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition', on ? 'bg-accent text-white' : 'text-sub hover:bg-muted')}><I className="h-4 w-4" /><span className="sr-only">{AREA_LABEL[a]}</span></button></Tooltip>) })}
          </div>
        )}
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-2 py-1">
          {items.map((i) => (
            <NavLink key={i.to} to={i.to} end={i.end} title={collapsed ? i.label : undefined} className={({ isActive }) => cn('flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm font-medium transition', isActive ? 'bg-accent-soft text-accent-ink' : 'text-sub hover:bg-muted hover:text-ink', collapsed && 'justify-center px-0')}>
              <i.icon className="h-4 w-4 shrink-0" aria-hidden />{!collapsed && i.label}{collapsed && <span className="sr-only">{i.label}</span>}
            </NavLink>
          ))}
        </nav>
        <div className="space-y-0.5 border-t border-line p-2">
          <NavLink to="/demo" className={({ isActive }) => cn('flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm text-sub hover:bg-muted', isActive && 'bg-muted', collapsed && 'justify-center px-0')}><Compass className="h-4 w-4" />{!collapsed && 'Percorsi demo'}</NavLink>
          <NavLink to="/design-system" className={({ isActive }) => cn('flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm text-sub hover:bg-muted', isActive && 'bg-muted', collapsed && 'justify-center px-0')}><Palette className="h-4 w-4" />{!collapsed && 'Design system'}</NavLink>
          <button onClick={toggleSidebar} aria-label={collapsed ? 'Espandi barra laterale' : 'Comprimi barra laterale'} className={cn('flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm text-sub hover:bg-muted', collapsed && 'justify-center px-0')}>{collapsed ? <ChevronsRight className="h-4 w-4" /> : <><ChevronsLeft className="h-4 w-4" />Comprimi</>}</button>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar */}
        <header className="no-print flex h-14 shrink-0 items-center gap-2 border-b border-line bg-surface px-4">
          <span className="mr-1 hidden h-6 w-1 rounded bg-accent md:block" aria-hidden />
          <button onClick={() => setPalette(true)} className="flex h-9 w-full max-w-md items-center gap-2 rounded-md border border-line bg-bg px-3 text-sm text-sub hover:border-accent"><Search className="h-4 w-4" />Cerca pazienti, ordini, studi, fatture…<kbd className="ml-auto rounded border border-line bg-surface px-1.5 text-[10px] font-semibold">Ctrl K</kbd></button>
          <div className="ml-auto flex items-center gap-1.5">
            <NewMenu />
            <div className="relative"><IconButton label="Notifiche" onClick={() => setNotif(true)}><Bell className="h-[18px] w-[18px]" /></IconButton>{unread > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">{unread}</span>}</div>
            <div className="relative"><IconButton label="Chat interna" onClick={() => setChat(true)}><MessageSquare className="h-[18px] w-[18px]" /></IconButton>{unreadChat > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-white">{unreadChat}</span>}</div>
            <IconButton label="Scorciatoie da tastiera (?)" onClick={() => setHelp(true)}><CircleHelp className="h-[18px] w-[18px]" /></IconButton>
            <IconButton label={theme === 'dark' ? 'Tema chiaro' : 'Tema scuro'} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>{theme === 'dark' ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}</IconButton>
            <RoleSwitcher />
          </div>
        </header>
        <main id="main" className="flex-1 overflow-auto p-5 lg:p-6"><Outlet /></main>
      </div>
      <EntityDrawer /><CommandPalette /><NotificationsPanel /><ChatPanel /><HelpModal />
    </div>
  )
}
