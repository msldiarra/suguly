import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { isAdmin } from '@/lib/admin-auth'
import { FORMULAS, describePeriod, formatFcfa, isFormulaId } from '@/lib/ecran'
import { getAdBookingStats, listAdBookingsForAdmin } from '@/lib/ecran-db'
import { logout, updateContentStatus } from './actions'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Réservations écran',
  robots: { index: false, follow: false },
}

const PAYMENT_LABELS: Record<string, string> = {
  PAID: 'Payé',
  PENDING: 'Paiement en attente',
  PAYMENT_FAILED: 'Paiement échoué',
}

const CONTENT_LABELS: Record<string, string> = {
  PENDING: 'À vérifier',
  APPROVED: 'Validé',
  REJECTED: 'Refusé',
  BROADCAST: 'Diffusé',
}

const ACTIONS: Array<{ status: string; label: string }> = [
  { status: 'APPROVED', label: 'Valider' },
  { status: 'REJECTED', label: 'Refuser' },
  { status: 'BROADCAST', label: 'Marquer diffusé' },
]

export default async function AdminPage({ searchParams }: { searchParams?: { tous?: string } }) {
  if (!isAdmin()) redirect('/admin/connexion')

  const showAll = searchParams?.tous === '1'
  const [all, stats] = await Promise.all([listAdBookingsForAdmin(), getAdBookingStats()])
  const bookings = showAll ? all : all.filter((b) => b.paymentStatus === 'PAID')

  return (
    <div className="max-w-screen-lg mx-auto px-4 sm:px-8 py-8 text-[#1F1F1F]">
      <div className="flex items-center justify-between gap-4 mb-1">
        <h1 className="text-2xl font-bold">Réservations écran</h1>
        <form action={logout}>
          <button type="submit" className="text-sm underline">
            Se déconnecter
          </button>
        </form>
      </div>
      <p className="text-sm text-[#6B6B6B] mb-6">
        {showAll ? 'Toutes les réservations, y compris non payées.' : 'Réservations payées, par date de diffusion.'}{' '}
        <a href={showAll ? '/admin' : '/admin?tous=1'} className="underline">
          {showAll ? 'Voir seulement les payées' : 'Voir aussi les non payées'}
        </a>
      </p>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6 text-sm">
        <div className="bg-white border border-[#D1D1D1] rounded-xl p-3">
          <div className="text-[#6B6B6B]">Réservations commencées</div>
          <div className="text-xl font-bold">{stats.total}</div>
        </div>
        <div className="bg-white border border-[#D1D1D1] rounded-xl p-3">
          <div className="text-[#6B6B6B]">Payées</div>
          <div className="text-xl font-bold">{stats.paid}</div>
        </div>
        <div className="bg-white border border-[#D1D1D1] rounded-xl p-3">
          <div className="text-[#6B6B6B]">Non abouties</div>
          <div className="text-xl font-bold">{stats.pending + stats.failed}</div>
        </div>
        <div className="bg-white border border-[#D1D1D1] rounded-xl p-3">
          <div className="text-[#6B6B6B]">Encaissé</div>
          <div className="text-xl font-bold">{formatFcfa(stats.revenue)}</div>
        </div>
      </div>

      {bookings.length === 0 ? <p>Aucune réservation pour le moment.</p> : null}

      <div className="flex flex-col gap-4">
        {bookings.map((b) => (
          <div key={b.id} className="bg-white border border-[#D1D1D1] rounded-xl p-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="font-bold text-lg">{b.reference}</div>
              <div className="text-sm">
                {PAYMENT_LABELS[b.paymentStatus] ?? b.paymentStatus} · {CONTENT_LABELS[b.contentStatus] ?? b.contentStatus}
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-x-6 gap-y-1 text-sm">
              <div>
                <span className="text-[#6B6B6B]">Formule : </span>
                {isFormulaId(b.formula) ? FORMULAS[b.formula].shortTitle : b.formula}
              </div>
              <div>
                <span className="text-[#6B6B6B]">Diffusion : </span>
                {isFormulaId(b.formula) ? describePeriod(b.formula, b.startDate) : b.startDate.toISOString().slice(0, 10)}
              </div>
              <div>
                <span className="text-[#6B6B6B]">Montant : </span>
                {formatFcfa(b.amount)}
              </div>
              <div>
                <span className="text-[#6B6B6B]">WhatsApp : </span>
                <a href={`https://wa.me/223${b.whatsapp}`} target="_blank" rel="noopener noreferrer" className="underline">
                  {b.whatsapp}
                </a>
              </div>
              <div>
                <span className="text-[#6B6B6B]">Transaction Orange : </span>
                {b.omTransactionId ?? '—'}
              </div>
              <div>
                <span className="text-[#6B6B6B]">Réservé le : </span>
                {b.createdAt.toISOString().slice(0, 16).replace('T', ' ')} UTC
              </div>
            </div>

            <div className="text-sm flex flex-col gap-2">
              <span className="text-[#6B6B6B]">Contenu :</span>
              {b.contentType === 'IMAGE' ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`/api/reservations/${b.reference}/image`}
                    alt={`Visuel de la réservation ${b.reference}`}
                    loading="lazy"
                    className="max-h-[260px] w-auto max-w-full self-start rounded-lg border border-[#D1D1D1] bg-[#F4F3EE]"
                  />
                  <div className="flex flex-wrap gap-x-4 gap-y-1">
                    <a
                      href={`/api/reservations/${b.reference}/image`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline"
                    >
                      Ouvrir en grand (nouvel onglet)
                    </a>
                    <a href={`/api/reservations/${b.reference}/image?download=1`} className="underline">
                      Télécharger l’image
                    </a>
                  </div>
                  {b.messageText ? <span className="text-[#6B6B6B]">Texte saisi : « {b.messageText} »</span> : null}
                </>
              ) : (
                <span className="font-medium">« {b.messageText} »</span>
              )}
            </div>

            {b.paymentStatus === 'PAID' ? (
              <div className="flex flex-wrap gap-2">
                {ACTIONS.filter((a) => a.status !== b.contentStatus).map((a) => (
                  <form key={a.status} action={updateContentStatus}>
                    <input type="hidden" name="reference" value={b.reference} />
                    <input type="hidden" name="status" value={a.status} />
                    <button type="submit" className="px-3 py-2 text-sm font-medium border border-[#1F1F1F] rounded-lg">
                      {a.label}
                    </button>
                  </form>
                ))}
              </div>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  )
}
