import { BookingWizard } from '@/components/ecran/BookingWizard'
import { toIsoDate, todayUtc } from '@/lib/ecran'
import { getScreenInfo, getSupportWhatsapp } from '@/lib/ecran-config'
import { getInvoiceConfig } from '@/lib/facture'
import { isLogaConfigured, isLogaPublic } from '@/lib/loga-pay'

export const dynamic = 'force-dynamic'

export default function HomePage({ searchParams }: { searchParams?: { annule?: string; paiement?: string } }) {
  return (
    <div className="bg-[#F4F3EE] min-h-screen">
      <BookingWizard
        today={toIsoDate(todayUtc())}
        screen={getScreenInfo()}
        cancelled={searchParams?.annule === '1'}
        supportWhatsapp={getSupportWhatsapp()}
        invoiceEnabled={getInvoiceConfig() !== null}
        // Tant que LOGA_PUBLIC n'est pas activé, Loga n'apparaît que par le lien d'essai /?paiement=loga.
        logaOffered={isLogaPublic() || (isLogaConfigured() && searchParams?.paiement === 'loga')}
      />
    </div>
  )
}
