'use client'

// Suivi du parcours de réservation dans Google Analytics.
// Sans effet si le script d'analyse n'est pas chargé (bloqueur, hors ligne).

type Params = Record<string, string | number | boolean | undefined>

export function track(event: string, params: Params = {}): void {
  if (typeof window === 'undefined') return
  const gtag = (window as unknown as { gtag?: (...args: unknown[]) => void }).gtag
  if (typeof gtag !== 'function') return
  try {
    gtag('event', event, params)
  } catch {
    // Le suivi ne doit jamais gêner la réservation.
  }
}
