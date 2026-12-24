'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

const INTERVAL_MS = 8000
// Un lien de paiement Loga expire au bout d'un quart d'heure : inutile d'insister au-delà.
const MAX_MS = 20 * 60 * 1000

// Tant que le paiement est en attente, recharge la page pour que le client voie
// la confirmation sans rien toucher en revenant de la page de paiement.
export function PendingRefresh() {
  const router = useRouter()
  useEffect(() => {
    const started = Date.now()
    const timer = window.setInterval(() => {
      if (Date.now() - started > MAX_MS) return window.clearInterval(timer)
      if (document.visibilityState === 'visible') router.refresh()
    }, INTERVAL_MS)
    const onVisible = () => {
      if (document.visibilityState === 'visible') router.refresh()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [router])
  return null
}
