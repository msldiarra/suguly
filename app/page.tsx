import { BookingWizard } from '@/components/ecran/BookingWizard'
import { toIsoDate, todayUtc } from '@/lib/ecran'
import { getScreenInfo, getSupportWhatsapp } from '@/lib/ecran-config'
import { getInvoiceConfig } from '@/lib/facture'

export const dynamic = 'force-dynamic'

export default function HomePage({ searchParams }: { searchParams?: { annule?: string } }) {
  return (
    <div className="bg-[#F4F3EE] min-h-screen">
      <BookingWizard
        today={toIsoDate(todayUtc())}
        screen={getScreenInfo()}
        cancelled={searchParams?.annule === '1'}
        supportWhatsapp={getSupportWhatsapp()}
        invoiceEnabled={getInvoiceConfig() !== null}
      />
    </div>
  )
}
