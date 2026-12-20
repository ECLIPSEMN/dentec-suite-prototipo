import { Link, useParams } from 'react-router-dom'
import { FileX } from 'lucide-react'
import { useStore } from '@/store'
import { Button, EmptyState } from '@/components/ui/base'
import { PageHeader } from '@/components/domain/misc'
import { pName } from '@/lib/helpers'
import { QuotePanel } from './_paziente/QuoteEditor'

export function PreventivoDetail() {
  const { id } = useParams()
  const q = useStore((s) => s.quotes.find((x) => x.id === id))
  const pat = useStore((s) => s.patients.find((p) => p.id === q?.pazienteId))
  if (!q || !q.alternative.length) return <EmptyState icon={<FileX className="h-10 w-10" />} title="Preventivo non trovato" text="Il preventivo richiesto non esiste." action={<Link to="/clinica/preventivi"><Button variant="accent">Torna ai preventivi</Button></Link>} />
  return (
    <div>
      <PageHeader title={`Preventivo ${q.id.toUpperCase()}`} sub={pat ? `Paziente: ${pName(pat)}` : undefined} crumbs={[{ label: 'Clinica', to: '/clinica' }, { label: 'Preventivi', to: '/clinica/preventivi' }, { label: q.titolo }]}
        actions={pat ? <Link to={`/clinica/pazienti/${pat.id}/piani`}><Button>Scheda paziente</Button></Link> : undefined} />
      <QuotePanel key={q.id} quote={q} />
    </div>
  )
}
