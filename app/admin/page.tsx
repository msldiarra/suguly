import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { isAdmin } from '@/lib/admin-auth'
import {
  ADMIN_VIEWS,
  CLIENT_MESSAGE_LABELS,
  VIEW_LABELS,
  clientMessageLink,
  clientMessagesFor,
  computeStats,
  countByView,
  isAdminView,
  isOnAir,
  viewOf,
  type AdminView,
} from '@/lib/admin-view'
import { FORMULAS, describePeriod, formatFcfa, isFormulaId, todayUtc } from '@/lib/ecran'
import { listAdBookingsForAdmin } from '@/lib/ecran-db'
import { logout, updateContentStatus, updateNote, updateRefunded, updateTest } from './actions'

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

const VIEW_HELP: Record<AdminView, string> = {
  'a-traiter': 'Payées, contenu à vérifier avant diffusion.',
  'a-diffuser': 'Validées, à charger sur l’écran. Les diffusions du jour sont en tête.',
  terminees: 'Diffusées, refusées, remboursées ou dont la date est passée.',
  'non-payees': 'Réservations commencées sans paiement abouti. Utile pour comprendre où les gens s’arrêtent.',
  tests: 'Vos essais. Ils ne comptent pas dans les chiffres et ne sont pas à diffuser.',
}

const BUTTON = 'px-3 py-2 text-sm font-medium border border-[#1F1F1F] rounded-lg'
const QUIET = 'text-sm underline text-[#3A3A44]'

function Stat({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="bg-white border border-[#D1D1D1] rounded-xl p-3">
      <div className="text-[#6B6B6B]">{label}</div>
      <div className="text-xl font-bold">{value}</div>
      {hint ? <div className="text-xs text-[#6B6B6B]">{hint}</div> : null}
    </div>
  )
}

export default async function AdminPage({ searchParams }: { searchParams?: { vue?: string } }) {
  if (!isAdmin()) redirect('/admin/connexion')

  const today = todayUtc()
  const all = await listAdBookingsForAdmin()
  const stats = computeStats(all, today)
  const counts = countByView(all, today)
  // Par défaut : ce qui demande une action, sinon la file de diffusion.
  const view: AdminView = isAdminView(searchParams?.vue) ? searchParams.vue : counts['a-traiter'] > 0 ? 'a-traiter' : 'a-diffuser'

  const bookings = all
    .filter((b) => viewOf(b, today) === view)
    .sort((a, b) => {
      // File de diffusion et vérification : par date de passage. Le reste : le plus récent d'abord.
      if (view === 'a-diffuser' || view === 'a-traiter') return a.startDate.getTime() - b.startDate.getTime()
      return b.createdAt.getTime() - a.createdAt.getTime()
    })

  return (
    <div className="max-w-screen-lg mx-auto px-4 sm:px-8 py-8 text-[#1F1F1F]">
      <div className="flex items-center justify-between gap-4 mb-5">
        <h1 className="text-2xl font-bold">Réservations écran</h1>
        <form action={logout}>
          <button type="submit" className="text-sm underline">
            Se déconnecter
          </button>
        </form>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-3 text-sm">
        <Stat label="À l’écran aujourd’hui" value={stats.onAirToday} hint="validées, à diffuser ce jour" />
        <Stat label="À vérifier" value={counts['a-traiter']} hint="payées, en attente de vous" />
        <Stat
          label="Payées / commencées"
          value={`${stats.paid} / ${stats.started}`}
          hint={stats.conversion === null ? undefined : `${stats.conversion} % vont jusqu’au paiement`}
        />
        <Stat
          label="Encaissé net"
          value={formatFcfa(stats.net)}
          hint={stats.refunded > 0 ? `après ${formatFcfa(stats.refunded)} remboursés` : undefined}
        />
      </div>
      <p className="text-sm text-[#6B6B6B] mb-6">
        Payées : {stats.personal} message{stats.personal > 1 ? 's' : ''} personnel{stats.personal > 1 ? 's' : ''},{' '}
        {stats.ads} publicité{stats.ads > 1 ? 's' : ''}. Les réservations de test sont exclues de ces chiffres.
      </p>

      <nav aria-label="Vues" className="flex flex-wrap gap-2 mb-2">
        {ADMIN_VIEWS.map((id) => (
          <a
            key={id}
            href={`/admin?vue=${id}`}
            aria-current={view === id ? 'page' : undefined}
            className={`px-3 py-2 text-sm font-medium rounded-full border border-[#1F1F1F] ${
              view === id ? 'bg-[#1F1F1F] text-white' : 'bg-white'
            }`}
          >
            {VIEW_LABELS[id]} ({counts[id]})
          </a>
        ))}
      </nav>
      <p className="text-sm text-[#6B6B6B] mb-5">{VIEW_HELP[view]}</p>

      {bookings.length === 0 ? <p>Rien dans cette vue pour le moment.</p> : null}

      <div className="flex flex-col gap-4">
        {bookings.map((b) => {
          const paid = b.paymentStatus === 'PAID'
          const onAir = paid && b.contentStatus === 'APPROVED' && !b.refundedAt && !b.isTest && isOnAir(b, today)
          return (
            <div key={b.id} className="bg-white border border-[#D1D1D1] rounded-xl p-4 flex flex-col gap-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-lg">{b.reference}</span>
                  {onAir ? (
                    <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-[#FFD500]">À l’écran aujourd’hui</span>
                  ) : null}
                  {b.refundedAt ? (
                    <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-[#E4E3DD]">Remboursé</span>
                  ) : null}
                  {b.isTest ? <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-[#E4E3DD]">Test</span> : null}
                </div>
                <div className="text-sm">
                  {PAYMENT_LABELS[b.paymentStatus] ?? b.paymentStatus}
                  {paid ? ` · ${CONTENT_LABELS[b.contentStatus] ?? b.contentStatus}` : ''}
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
                  {b.createdAt.toISOString().slice(0, 16).replace('T', ' ')}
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

              <div className="flex flex-wrap items-center gap-2">
                {paid && !b.refundedAt
                  ? ACTIONS.filter((a) => a.status !== b.contentStatus).map((a) => (
                      <form key={a.status} action={updateContentStatus}>
                        <input type="hidden" name="reference" value={b.reference} />
                        <input type="hidden" name="status" value={a.status} />
                        <button type="submit" className={BUTTON}>
                          {a.label}
                        </button>
                      </form>
                    ))
                  : null}
                {clientMessagesFor(b).map((kind) => (
                  <a
                    key={kind}
                    href={clientMessageLink(b, kind)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`${BUTTON} bg-[#E7F8EC] border-[#1B7A3A]`}
                  >
                    WhatsApp · {CLIENT_MESSAGE_LABELS[kind]}
                  </a>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[#E4E3DD] pt-3">
                {paid ? (
                  <form action={updateRefunded}>
                    <input type="hidden" name="reference" value={b.reference} />
                    <input type="hidden" name="value" value={b.refundedAt ? '0' : '1'} />
                    <button type="submit" className={QUIET}>
                      {b.refundedAt ? 'Annuler « remboursé »' : 'Noter comme remboursé'}
                    </button>
                  </form>
                ) : null}
                <form action={updateTest}>
                  <input type="hidden" name="reference" value={b.reference} />
                  <input type="hidden" name="value" value={b.isTest ? '0' : '1'} />
                  <button type="submit" className={QUIET}>
                    {b.isTest ? 'Ce n’est pas un test' : 'Ranger dans les tests'}
                  </button>
                </form>
                <form action={updateNote} className="flex flex-1 min-w-[240px] gap-2">
                  <input type="hidden" name="reference" value={b.reference} />
                  <label htmlFor={`note-${b.id}`} className="sr-only">
                    Note interne pour {b.reference}
                  </label>
                  <input
                    id={`note-${b.id}`}
                    name="note"
                    type="text"
                    maxLength={300}
                    defaultValue={b.adminNote ?? ''}
                    placeholder="Note interne (ex. : trouve le prix élevé)"
                    className="flex-1 min-w-0 px-3 py-2 text-sm border border-[#D1D1D1] rounded-lg"
                  />
                  <button type="submit" className={QUIET}>
                    Enregistrer
                  </button>
                </form>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
