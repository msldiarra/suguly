import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { isAdmin } from '@/lib/admin-auth'
import {
  ADMIN_VIEWS,
  CLIENT_MESSAGE_LABELS,
  VIEW_LABELS,
  clientMessageLink,
  broadcastInstruction,
  broadcastInstructionLink,
  clientMessagesFor,
  computeStats,
  countByView,
  isAdminView,
  isOnAir,
  viewOf,
  type AdminView,
} from '@/lib/admin-view'
import { FORMULAS, describePeriod, formatDateFr, formatFcfa, isFormulaId, todayUtc } from '@/lib/ecran'
import { getLaunchDate, getOperatorWhatsapp } from '@/lib/ecran-config'
import { listAdBookingsForAdmin, listVisitsSince } from '@/lib/ecran-db'
import { PERIODS, PERIOD_LABELS, computeDemo, computeFunnel, computeSources, isPeriod, periodStart, type Period } from '@/lib/funnel'
import { getInvoiceConfig } from '@/lib/facture'
import { logout, updateContentStatus, updateInvoice, updateNote, updateRefunded, updateTest } from './actions'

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

export default async function AdminPage({ searchParams }: { searchParams?: { vue?: string; periode?: string } }) {
  if (!isAdmin()) redirect('/admin/connexion')

  const today = todayUtc()
  const invoicesEnabled = getInvoiceConfig() !== null
  const operatorWhatsapp = getOperatorWhatsapp()
  const period: Period = isPeriod(searchParams?.periode) ? searchParams.periode : 'lancement'
  const launch = getLaunchDate()
  const from = periodStart(period, new Date(), launch)
  const showStats = searchParams?.vue === 'statistiques'
  const [all, visits] = await Promise.all([
    listAdBookingsForAdmin(),
    showStats ? listVisitsSince(from) : Promise.resolve([]),
  ])
  const paidInPeriod = all.filter((b) => !b.isTest && b.paymentStatus === 'PAID' && b.createdAt >= from).length
  const funnel = computeFunnel(visits, paidInPeriod)
  const sources = computeSources(visits)
  const demoUse = computeDemo(visits)
  const biggestLoss = funnel.slice(1).reduce((worst, step) => (step.lost > worst.lost ? step : worst), funnel[1])
  const stats = computeStats(all, today)
  const counts = countByView(all, today)
  // Par défaut : ce qui demande une action, sinon la file de diffusion.
  const view: AdminView = isAdminView(searchParams?.vue)
    ? searchParams.vue
    : counts['a-traiter'] > 0
      ? 'a-traiter'
      : 'a-diffuser'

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

      <div className="grid grid-cols-2 gap-3 mb-5 text-sm">
        <Stat label="À l’écran aujourd’hui" value={stats.onAirToday} hint="validées, à diffuser ce jour" />
        <Stat label="À vérifier" value={counts['a-traiter']} hint="payées, en attente de vous" />
      </div>

      <nav aria-label="Vues" className="flex flex-wrap gap-2 mb-2">
        {ADMIN_VIEWS.map((id) => (
          <a
            key={id}
            href={`/admin?vue=${id}`}
            aria-current={!showStats && view === id ? 'page' : undefined}
            className={`px-3 py-2 text-sm font-medium rounded-full border border-[#1F1F1F] ${
              !showStats && view === id ? 'bg-[#1F1F1F] text-white' : 'bg-white'
            }`}
          >
            {VIEW_LABELS[id]} ({counts[id]})
          </a>
        ))}
        <a
          href="/admin?vue=statistiques"
          aria-current={showStats ? 'page' : undefined}
          className={`px-3 py-2 text-sm font-medium rounded-full border border-[#1F1F1F] ${
            showStats ? 'bg-[#1F1F1F] text-white' : 'bg-white'
          }`}
        >
          Statistiques
        </a>
      </nav>

      {showStats ? (
        <div className="mt-4">
          <div className="grid grid-cols-2 gap-3 mb-3 text-sm">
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
            {stats.ads} publicité
            {stats.ads > 1 ? 's' : ''}. Les réservations de test sont exclues de ces chiffres.
          </p>

          <section className="bg-white border border-[#D1D1D1] rounded-xl p-4 mb-6 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold">Parcours des visiteurs</h2>
              <nav aria-label="Période" className="flex flex-wrap gap-1.5">
                {PERIODS.map((id) => (
                  <a
                    key={id}
                    href={`/admin?vue=statistiques&periode=${id}`}
                    aria-current={period === id ? 'true' : undefined}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-full border border-[#1F1F1F] ${
                      period === id ? 'bg-[#1F1F1F] text-white' : 'bg-white'
                    }`}
                  >
                    {PERIOD_LABELS[id]}
                  </a>
                ))}
              </nav>
            </div>
            <p className="text-sm text-[#6B6B6B]">
              {period === 'lancement'
                ? `Depuis le ${formatDateFr(launch)} à ${String(launch.getUTCHours()).padStart(2, '0')} h ${String(launch.getUTCMinutes()).padStart(2, '0')}.`
                : `Depuis le ${formatDateFr(from)}.`}{' '}
              Chaque personne est comptée une fois, à l’étape la plus avancée qu’elle a atteinte. Vos visites en tant
              qu’administrateur et les robots connus sont exclus.
            </p>

            {funnel[0].count === 0 ? (
              <p className="text-sm">Aucune visite enregistrée sur cette période.</p>
            ) : (
              <>
                <ol className="m-0 p-0 list-none flex flex-col gap-1.5">
                  {funnel.map((step, index) => (
                    <li key={step.label} className="text-sm">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className={index === 0 || index === funnel.length - 1 ? 'font-bold' : ''}>
                          {step.label}
                        </span>
                        <span className="whitespace-nowrap">
                          <strong className="font-bold">{step.count}</strong>
                          {step.share !== null && index > 0 ? (
                            <span className="text-[#6B6B6B]"> · {step.share} %</span>
                          ) : null}
                          {step.lost > 0 ? <span className="text-[#8A4B00]"> · −{step.lost}</span> : null}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[#EDECE6] overflow-hidden" aria-hidden="true">
                        <div
                          className={`h-full rounded-full ${index === funnel.length - 1 ? 'bg-[#1B7A3A]' : 'bg-[#1F1F1F]'}`}
                          style={{
                            width: `${Math.max(step.share ?? 0, step.count > 0 ? 2 : 0)}%`,
                          }}
                        />
                      </div>
                    </li>
                  ))}
                </ol>
                {biggestLoss.lost > 0 ? (
                  <p className="text-sm">
                    Plus grosse perte : <strong className="font-bold">{biggestLoss.lost}</strong> personne
                    {biggestLoss.lost > 1 ? 's' : ''} avant « {biggestLoss.label} ».
                  </p>
                ) : null}
                <p className="text-sm">
                  Champ d’essai de l’accueil : <strong className="font-bold">{demoUse.tried}</strong> l’
                  {demoUse.tried > 1 ? 'ont' : 'a'} utilisé, dont <strong className="font-bold">{demoUse.continued}</strong>{' '}
                  {demoUse.continued > 1 ? 'ont' : 'a'} ensuite commencé.
                </p>
                <div className="text-sm">
                  <div className="text-[#6B6B6B] mb-1">D’où viennent les visiteurs</div>
                  <ul className="m-0 p-0 list-none flex flex-col gap-0.5">
                    {sources.slice(0, 6).map((line) => (
                      <li key={line.source} className="flex justify-between gap-3">
                        <span>
                          {line.source === 'ecran'
                            ? 'QR code de l’écran'
                            : line.source === 'direct'
                              ? 'Lien direct (WhatsApp, saisie)'
                              : line.source}
                        </span>
                        <span className="whitespace-nowrap">
                          <strong className="font-bold">{line.visitors}</strong>
                          <span className="text-[#6B6B6B]"> · {line.started} ont commencé</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </>
            )}
          </section>
        </div>
      ) : (
        <>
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
                        <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-[#FFD500]">
                          À l’écran aujourd’hui
                        </span>
                      ) : null}
                      {b.refundedAt ? (
                        <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-[#E4E3DD]">Remboursé</span>
                      ) : null}
                      {b.isTest ? (
                        <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-[#E4E3DD]">Test</span>
                      ) : null}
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
                      {isFormulaId(b.formula)
                        ? describePeriod(b.formula, b.startDate, b.slot)
                        : b.startDate.toISOString().slice(0, 10)}
                    </div>
                    <div>
                      <span className="text-[#6B6B6B]">Montant : </span>
                      {formatFcfa(b.amount)}
                    </div>
                    <div>
                      <span className="text-[#6B6B6B]">WhatsApp : </span>
                      <a
                        href={`https://wa.me/223${b.whatsapp}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline"
                      >
                        {b.whatsapp}
                      </a>
                    </div>
                    <div>
                      <span className="text-[#6B6B6B]">Transaction {b.paymentProvider === 'LOGA' ? 'Loga' : 'Orange'} : </span>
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
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                          <a
                            href={`/api/reservations/${b.reference}/image`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="underline"
                          >
                            Ouvrir en grand (nouvel onglet)
                          </a>
                          <a
                            href={`/api/reservations/${b.reference}/image?download=1`}
                            className="px-3 py-2 font-medium rounded-lg bg-[#1F1F1F] text-white"
                          >
                            Télécharger l’image
                          </a>
                        </div>
                        {b.messageText ? (
                          <span className="text-[#6B6B6B]">Texte saisi : « {b.messageText} »</span>
                        ) : null}
                      </>
                    ) : (
                      <span className="font-medium">« {b.messageText} »</span>
                    )}
                  </div>

                  {paid && !b.refundedAt && !b.isTest && b.contentStatus !== 'REJECTED' ? (
                    <div className="bg-[#F4F3EE] rounded-lg p-3 flex flex-col gap-2 text-sm">
                      <div className="text-[#6B6B6B]">Consigne de diffusion</div>
                      <div className="font-bold">{broadcastInstruction(b)}</div>
                      <a
                        href={broadcastInstructionLink(b, operatorWhatsapp)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`${BUTTON} self-start bg-white`}
                      >
                        WhatsApp · Envoyer la consigne
                      </a>
                    </div>
                  ) : null}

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

                  {invoicesEnabled && b.formula !== 'PERSO' ? (
                  <form action={updateInvoice} className="flex flex-wrap items-center gap-2 border-t border-[#E4E3DD] pt-3 text-sm">
                    <input type="hidden" name="reference" value={b.reference} />
                    <span className="text-[#6B6B6B]">Facture :</span>
                    <label htmlFor={`fact-nom-${b.id}`} className="sr-only">
                      Entreprise à facturer pour {b.reference}
                    </label>
                    <input
                      id={`fact-nom-${b.id}`}
                      name="company"
                      type="text"
                      maxLength={80}
                      required
                      defaultValue={b.invoiceCompany ?? ''}
                      placeholder="Entreprise à facturer"
                      className="flex-1 min-w-[160px] px-3 py-2 border border-[#D1D1D1] rounded-lg"
                    />
                    <label htmlFor={`fact-nif-${b.id}`} className="sr-only">
                      NIF du client pour {b.reference}
                    </label>
                    <input
                      id={`fact-nif-${b.id}`}
                      name="nif"
                      type="text"
                      maxLength={30}
                      defaultValue={b.invoiceNif ?? ''}
                      placeholder="NIF (facultatif)"
                      className="w-[150px] px-3 py-2 border border-[#D1D1D1] rounded-lg"
                    />
                    <button type="submit" className={QUIET}>
                      Enregistrer
                    </button>
                    {paid && b.invoiceNumber ? (
                      <a href={`/facture/${b.reference}`} target="_blank" rel="noopener noreferrer" className={`${BUTTON} bg-white`}>
                        Ouvrir la facture
                      </a>
                    ) : null}
                  </form>
                  ) : null}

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
        </>
      )}
    </div>
  )
}
