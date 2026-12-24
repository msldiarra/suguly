import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { FORMULAS, describePeriod, formatFcfa, isFormulaId } from '@/lib/ecran'
import { getScreenInfo, getSupportWhatsapp } from '@/lib/ecran-config'
import { getAdBookingWithFreshStatus } from '@/lib/ecran-db'
import { getInvoiceConfig } from '@/lib/facture'
import { ConfirmationTracker } from '@/components/ecran/ConfirmationTracker'
import { Logo } from '@/components/ecran/Logo'
import { PendingRefresh } from '@/components/ecran/PendingRefresh'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Votre réservation',
  robots: { index: false, follow: false },
}

const ANTON = { fontFamily: "'Anton', Impact, sans-serif", fontWeight: 400 } as const

function Step({ state, children }: { state: 'done' | 'current' | 'todo'; children: React.ReactNode }) {
  const dot =
    state === 'done'
      ? 'bg-[#101014] border-[#101014]'
      : state === 'current'
        ? 'bg-[#FFD500] border-[#101014]'
        : 'bg-white border-[#8A8A93]'
  return (
    <div className={`flex items-center gap-3 text-[15px] ${state === 'todo' ? 'text-[#3A3A44]' : 'font-bold'}`}>
      <span aria-hidden="true" className={`shrink-0 w-6 h-6 rounded-full border-2 flex items-center justify-center ${dot}`}>
        {state === 'done' ? (
          <svg viewBox="0 0 16 16" className="w-3.5 h-3.5">
            <path d="M3 8.5l3 3 7-7" fill="none" stroke="#FFD500" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        ) : null}
      </span>
      {children}
    </div>
  )
}

export default async function ConfirmationPage({ params }: { params: { reference: string } }) {
  const booking = await getAdBookingWithFreshStatus(params.reference)
  if (!booking || !isFormulaId(booking.formula)) notFound()

  const screen = getScreenInfo()
  const waLink = `https://wa.me/${getSupportWhatsapp()}`
  const formulaTitle = FORMULAS[booking.formula].shortTitle
  const periodText = describePeriod(booking.formula, booking.startDate, booking.slot)
  const waMessage = `Bonjour, voici ma réservation Suguly.\nRéférence : ${booking.reference}\n${formulaTitle}\nDiffusion : ${periodText}`
  const waReferenceLink = `${waLink}?text=${encodeURIComponent(waMessage)}`
  const paid = booking.paymentStatus === 'PAID'
  const invoicesEnabled = getInvoiceConfig() !== null
  const failed = booking.paymentStatus === 'PAYMENT_FAILED'
  const rejected = booking.contentStatus === 'REJECTED'
  const approved = booking.contentStatus === 'APPROVED' || booking.contentStatus === 'BROADCAST'
  const broadcast = booking.contentStatus === 'BROADCAST'
  // Paiement Loga en attente : le client paie sur la page de Loga, ouverte depuis ici.
  const logaPayUrl = !paid && !failed && booking.paymentProvider === 'LOGA' ? booking.logaLinkUrl : null

  const title = paid
    ? 'Réservation confirmée !'
    : failed
      ? 'Paiement non abouti'
      : logaPayUrl
        ? 'Il reste à payer'
        : 'Paiement en attente'
  const intro = paid
    ? 'Paiement reçu. Votre message va être vérifié avant sa programmation. Vous recevrez une confirmation sur WhatsApp.'
    : failed
      ? 'Le paiement n’a pas abouti. Vous pouvez refaire une réservation. Si vous avez été débité, écrivez-nous sur WhatsApp.'
      : logaPayUrl
        ? 'Payez sur la page sécurisée de notre partenaire Loga, puis revenez ici : cette page se met à jour toute seule dès que le paiement est reçu.'
        : 'Nous n’avons pas encore reçu la confirmation d’Orange Money. Si vous avez payé, actualisez cette page dans une minute.'

  return (
    <div className="bg-[#F4F3EE] min-h-screen">
      <ConfirmationTracker
        reference={booking.reference}
        formula={booking.formula}
        amount={booking.amount}
        status={paid ? 'paid' : failed ? 'failed' : 'pending'}
      />
      <div className="w-full max-w-[480px] mx-auto text-[#101014] flex flex-col font-medium">
        <header className="bg-[#101014] text-white px-5 pt-5 pb-6 flex flex-col gap-3">
          <Logo size={26} />
          <h1 className="m-0 text-[40px] leading-[1.08] uppercase" style={ANTON}>
            {title}
          </h1>
          <p className="m-0 text-base leading-[1.45] text-[#D9D9DE]">{intro}</p>
        </header>

        <div className="px-4 pt-4 pb-6 flex flex-col gap-4">
          <section className="bg-white rounded-2xl p-[18px] flex flex-col gap-3">
            <div className="flex justify-between items-baseline gap-3">
              <span className="text-sm font-bold text-[#3A3A44]">Référence</span>
              <span className="text-2xl" style={ANTON}>
                {booking.reference}
              </span>
            </div>
            <div className="flex flex-col gap-2 text-[15px] border-t-2 border-[#101014] pt-3">
              <div className="flex justify-between gap-3">
                <span className="text-[#3A3A44]">Écran</span>
                <span className="font-bold text-right">{screen.name}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#3A3A44]">Formule</span>
                <span className="font-bold text-right">{FORMULAS[booking.formula].shortTitle}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#3A3A44]">Diffusion</span>
                <span className="font-bold text-right">{describePeriod(booking.formula, booking.startDate, booking.slot)}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#3A3A44]">{paid ? 'Montant payé' : 'Montant'}</span>
                <span className="font-bold text-right">{formatFcfa(booking.amount)}</span>
              </div>
            </div>
          </section>

          {logaPayUrl ? (
            <>
              <PendingRefresh />
              <a
                href={logaPayUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[56px] rounded-xl bg-[#FFD500] text-[#101014] border-2 border-[#101014] text-xl uppercase flex items-center justify-center text-center px-3"
                style={ANTON}
              >
                Payer {formatFcfa(booking.amount)}
              </a>
              <p className="m-0 px-1 text-sm leading-[1.45] text-[#3A3A44]">
                Vous recevez aussi ce lien par SMS. Il est valable quelques minutes : passé ce délai, reprenez votre
                réservation.
              </p>
            </>
          ) : null}

          {paid ? (
            <section className="bg-white rounded-2xl p-[18px] flex flex-col gap-3.5">
              <h2 className="m-0 text-[22px] uppercase" style={ANTON}>
                Où en est votre message
              </h2>
              <Step state="done">Paiement reçu</Step>
              {rejected ? (
                <Step state="current">Contenu à corriger : nous vous écrivons sur WhatsApp</Step>
              ) : (
                <Step state={approved ? 'done' : 'current'}>
                  {approved ? 'Contenu validé' : 'Contenu en cours de vérification'}
                </Step>
              )}
              <Step state={broadcast ? 'done' : approved ? 'current' : 'todo'}>Diffusion programmée</Step>
              <Step state={broadcast ? 'done' : 'todo'}>Diffusion effectuée, photo envoyée</Step>
              <p className="m-0 text-sm leading-[1.45] text-[#3A3A44]">
                Si votre contenu ne peut pas être diffusé, nous vous écrivons sur WhatsApp pour le corriger ou vous
                rembourser.
              </p>
            </section>
          ) : null}

          {paid ? (
            <a
              href={waReferenceLink}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[56px] rounded-xl bg-[#FFD500] text-[#101014] border-2 border-[#101014] text-xl uppercase flex items-center justify-center text-center px-3"
              style={ANTON}
            >
              Envoyer ma référence sur WhatsApp
            </a>
          ) : null}
          {paid && booking.invoiceNumber && invoicesEnabled ? (
            <a
              href={`/facture/${booking.reference}`}
              className="min-h-[52px] rounded-xl bg-white text-[#101014] border-2 border-[#101014] text-[17px] font-bold flex items-center justify-center text-center px-3"
            >
              Voir et télécharger ma facture
            </a>
          ) : null}
          {paid ? (
            <p className="m-0 px-1 text-sm leading-[1.45] text-[#3A3A44]">
              Gardez une trace de votre réservation : ce bouton ouvre notre conversation WhatsApp avec votre référence
              déjà écrite. C’est par là que vous recevrez l’aperçu et la photo de votre message à l’écran.
            </p>
          ) : null}

          <Link
            href="/"
            className="min-h-[56px] rounded-xl bg-[#101014] text-[#FFD500] text-xl uppercase flex items-center justify-center"
            style={ANTON}
          >
            {paid ? 'Faire une autre réservation' : 'Reprendre ma réservation'}
          </Link>

          <p className="m-0 px-1 text-sm leading-[1.45] text-[#3A3A44]">
            Une question ? Écrivez à notre service client sur{' '}
            <a href={waLink} target="_blank" rel="noopener noreferrer" className="font-bold underline">
              WhatsApp
            </a>{' '}
            en indiquant votre référence. Suguly, un service de Nivel SARL.
          </p>
        </div>
      </div>
    </div>
  )
}
