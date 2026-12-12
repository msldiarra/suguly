import type { Metadata } from 'next'
import { BookingForm } from '@/components/ecran/BookingForm'
import { toIsoDate, todayUtc } from '@/lib/ecran'
import { getScreenInfo, getSupportWhatsapp } from '@/lib/ecran-config'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Votre message sur écran géant à Bamako',
  description:
    'Réservez un espace sur écran LED à Bamako en 2 minutes : publicité ou message personnel, dès 5 000 F, paiement par Orange Money.',
}

export default function EcranPage({ searchParams }: { searchParams?: { annule?: string } }) {
  return (
    <div className="bg-[#F4F3EE] min-h-screen">
      <BookingForm
        today={toIsoDate(todayUtc())}
        screen={getScreenInfo()}
        cancelled={searchParams?.annule === '1'}
        supportWhatsapp={getSupportWhatsapp()}
      />
    </div>
  )
}
