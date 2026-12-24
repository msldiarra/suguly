import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Logo } from '@/components/ecran/Logo'
import { describePeriodLong, formatDateFr, formatFcfa, isFormulaId } from '@/lib/ecran'
import { getScreenInfo } from '@/lib/ecran-config'
import { getInvoiceData } from '@/lib/ecran-db'
import { ISSUER, VAT_RATE, computeInvoiceTotals, formatInvoiceNumber, getInvoiceConfig } from '@/lib/facture'
import { PrintButton } from './PrintButton'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Facture',
  robots: { index: false, follow: false },
}

const FORMULA_LABELS: Record<string, string> = {
  PERSO: 'Message personnel',
  PRO_JOUR: 'Publicité, une journée',
  PRO_SEMAINE: 'Publicité, sept jours',
}

export default async function InvoicePage({ params }: { params: { reference: string } }) {
  const config = getInvoiceConfig()
  if (!config || !/^SUG-[A-Z0-9]{6}$/.test(params.reference)) notFound()

  const booking = await getInvoiceData(params.reference)
  // Une facture n'existe que pour une réservation payée, avec un client à facturer et un numéro attribué.
  if (!booking || booking.paymentStatus !== 'PAID' || !booking.invoiceCompany || !booking.invoiceNumber) notFound()

  const issuedAt = booking.paidAt ?? booking.updatedAt
  const number = formatInvoiceNumber(booking.invoiceNumber, issuedAt)
  const totals = computeInvoiceTotals(booking.amount, config.vat)
  const screen = getScreenInfo()
  const period = isFormulaId(booking.formula) ? describePeriodLong(booking.formula, booking.startDate) : ''

  return (
    <div className="bg-[#F4F3EE] print:bg-white min-h-screen py-6 print:py-0 px-3 print:px-0 text-[#101014]">
      <div className="max-w-[760px] mx-auto flex flex-col gap-4">
        <div className="flex justify-end">
          <PrintButton />
        </div>

        <article className="bg-white rounded-2xl print:rounded-none p-6 sm:p-10 print:p-0 flex flex-col gap-8 text-[15px] leading-[1.5]">
          <header className="flex flex-wrap items-start justify-between gap-6">
            <div className="flex flex-col gap-2">
              <Logo size={28} tone="light" />
              <div className="text-sm text-[#3A3A44]">
                Un service de <strong className="font-bold text-[#101014]">{ISSUER.name}</strong>
                <br />
                {ISSUER.activity}
                <br />
                {config.address}
                <br />
                {ISSUER.phone} · {ISSUER.email}
              </div>
            </div>
            <div className="text-right">
              <div className="text-3xl font-bold tracking-tight">FACTURE</div>
              <div className="font-bold">{number}</div>
              <div className="text-sm text-[#3A3A44]">Date : {formatDateFr(issuedAt)}</div>
            </div>
          </header>

          <section className="flex flex-col gap-1">
            <div className="text-sm font-bold text-[#3A3A44]">Facturé à</div>
            <div className="text-lg font-bold">{booking.invoiceCompany}</div>
            {booking.invoiceNif ? <div>NIF : {booking.invoiceNif}</div> : null}
            <div>Tél. : +223 {booking.whatsapp.replace(/(\d{2})(?=\d)/g, '$1 ')}</div>
          </section>

          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b-2 border-[#101014] text-left text-sm">
                <th className="py-2 pr-3 font-bold">Désignation</th>
                <th className="py-2 pl-3 font-bold text-right whitespace-nowrap">Montant{totals.vat !== null ? ' HT' : ''}</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-[#D1D1D1] align-top">
                <td className="py-3 pr-3">
                  <div className="font-bold">Diffusion sur écran géant LED</div>
                  <div>{FORMULA_LABELS[booking.formula] ?? booking.formula}</div>
                  <div>Écran : {screen.name}</div>
                  <div>Diffusion : {period}</div>
                  <div className="text-sm text-[#3A3A44]">Référence de réservation : {booking.reference}</div>
                </td>
                <td className="py-3 pl-3 text-right whitespace-nowrap">{formatFcfa(totals.net)}</td>
              </tr>
            </tbody>
          </table>

          <div className="self-end w-full max-w-[320px] flex flex-col gap-1.5">
            {totals.vat !== null ? (
              <>
                <div className="flex justify-between gap-4">
                  <span>Total HT</span>
                  <span>{formatFcfa(totals.net)}</span>
                </div>
                <div className="flex justify-between gap-4">
                  <span>TVA {Math.round(VAT_RATE * 100)} %</span>
                  <span>{formatFcfa(totals.vat)}</span>
                </div>
              </>
            ) : null}
            <div className="flex justify-between gap-4 border-t-2 border-[#101014] pt-2 text-lg font-bold">
              <span>{totals.vat !== null ? 'Total TTC' : 'Total'}</span>
              <span>{formatFcfa(totals.total)}</span>
            </div>
            {config.note ? <div className="text-sm text-[#3A3A44]">{config.note}</div> : null}
          </div>

          <section className="flex flex-col gap-1">
            <div className="font-bold">
              {booking.refundedAt ? 'Facture payée puis remboursée' : 'Facture acquittée'}
            </div>
            <div>
              Payée par {booking.paymentProvider === 'LOGA' ? 'paiement instantané (Loga)' : 'Orange Money'} le {formatDateFr(issuedAt)}
              {booking.omTransactionId ? ` · Transaction ${booking.omTransactionId}` : ''}
            </div>
            {booking.refundedAt ? <div>Remboursée le {formatDateFr(booking.refundedAt)}.</div> : null}
          </section>

          <footer className="border-t border-[#D1D1D1] pt-4 text-xs text-[#3A3A44]">
            {ISSUER.name} · {ISSUER.activity} · RCCM {ISSUER.rccm} · NIF {ISSUER.nif} · {ISSUER.website}
          </footer>
        </article>
      </div>
    </div>
  )
}
