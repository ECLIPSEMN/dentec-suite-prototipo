import { useEffect } from 'react'
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom'
import { FileText, Home, LogOut, Moon, PackagePlus, Sun, ClipboardList } from 'lucide-react'
import { useStore } from '@/store'
import { RoleSwitcher } from '@/app/Shell'
import { cn } from '@/lib/utils'
import { Notice, useStudio } from './_ui/shared'

function Logo() {
  return (
    <span className="inline-flex items-center gap-2" aria-label="Dentec Laboratorio">
      <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="8" fill="rgb(var(--accent))" />
        <path d="M9 11c0-2 2-3.2 4-3.2 1.2 0 2 .5 3 .5s1.8-.5 3-.5c2 0 4 1.200 4 3.200 0 2-1 3-1.300 5-.3 2.200-.6 6.300-2 6.300-1.300 0-1.300-3.500-2.200-3.500h-3c-.9 0-.9 3.500-2.200 3.500-1.400 0-1.700-4.100-2-6.300C10 14 9 13 9 11z" fill="#fff" />
      </svg>
      <span className="leading-tight"><span className="block text-sm font-bold tracking-tight">Dentec</span><span className="block text-[11px] font-semibold uppercase tracking-wider text-accent">Laboratorio</span></span>
    </span>
  )
}

const NAV = [
  { to: '/portale', label: 'Home', icon: Home, end: true },
  { to: '/portale/ordini', label: 'Ordini', icon: ClipboardList, end: false },
  { to: '/portale/nuovo-ordine', label: 'Nuovo ordine', icon: PackagePlus, end: false },
  { to: '/portale/documenti', label: 'Documenti', icon: FileText, end: false },
]

export function PortaleLayout() {
  const { theme, setTheme, setRole } = useStore()
  const { client, utente, demoAsOther } = useStudio()
  const nav = useNavigate()
  const loc = useLocation()
  useEffect(() => { document.documentElement.classList.toggle('dark', theme === 'dark') }, [theme])
  useEffect(() => { window.scrollTo(0, 0) }, [loc.pathname])

  return (
    <div data-area="laboratorio" className={cn('min-h-full bg-bg text-ink', theme === 'dark' && 'dark')} style={{ minHeight: '100vh' }}>
      <a href="#portale-main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-surface focus:px-3 focus:py-2">Vai al contenuto</a>
      <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur no-print">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-3 py-2 sm:px-5">
          <Logo />
          <nav aria-label="Navigazione portale" className="ml-4 hidden items-center gap-1 md:flex">
            {NAV.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => cn('inline-flex min-h-11 items-center gap-1.5 rounded-md px-3 text-sm font-medium transition', isActive ? 'bg-accent-soft text-accent-ink dark:text-accent' : 'text-sub hover:bg-muted hover:text-ink')}>
                <n.icon className="h-4 w-4" aria-hidden />{n.label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex min-w-0 items-center gap-2">
            <div className="hidden min-w-0 text-right leading-tight sm:block">
              <div className="truncate text-sm font-semibold">{client.nome}</div>
              <div className="truncate text-xs text-sub">{utente} · {client.citta}</div>
            </div>
            <button type="button" aria-label={theme === 'dark' ? 'Passa al tema chiaro' : 'Passa al tema scuro'} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} className="inline-flex h-11 w-11 items-center justify-center rounded-md text-sub hover:bg-muted hover:text-ink">
              {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </button>
          </div>
        </div>
        <div className="border-t border-line bg-muted/50">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-3 py-1.5 sm:px-5">
            <span className="min-w-0 truncate text-xs text-sub sm:hidden">{client.nome}</span>
            <span className="hidden text-xs text-sub sm:inline">Portale riservato agli studi · vedi solo i tuoi ordini</span>
            <div className="flex items-center gap-2">
              <RoleSwitcher />
              <button type="button" onClick={() => { setRole('titolare', 'd1'); nav('/demo') }} className="inline-flex min-h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-sub hover:bg-muted hover:text-ink" aria-label="Torna alla demo gestionale">
                <LogOut className="h-3.5 w-3.5" aria-hidden /><span className="hidden sm:inline">Torna alla demo</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      <main id="portale-main" className="mx-auto max-w-5xl space-y-5 px-3 pb-28 pt-4 sm:px-5 md:pb-10">
        {demoAsOther && <Notice tone="amber">Stai guardando il portale come studio <b>Lorusso</b> (demo). Scegli un “Studio esterno” dal selettore Demo per cambiare studio.</Notice>}
        <Outlet />
      </main>

      <nav aria-label="Menu portale" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 backdrop-blur md:hidden no-print">
        <ul className="mx-auto grid max-w-lg grid-cols-4">
          {NAV.map((n) => (
            <li key={n.to}>
              <NavLink to={n.to} end={n.end} className={({ isActive }) => cn('flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium', isActive ? 'text-accent' : 'text-sub')}>
                <n.icon className="h-5 w-5" aria-hidden />{n.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}
