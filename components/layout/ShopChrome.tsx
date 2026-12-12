'use client'

import { usePathname } from 'next/navigation'

// Masque l'en-tête et le pied de page de la boutique sur les pages de
// réservation d'écran (/ecran), qui ont leur propre habillage.
export function ShopChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  if (pathname?.startsWith('/ecran')) return null
  return <>{children}</>
}
