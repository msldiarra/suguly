'use client'

// Enregistre le parcours du visiteur dans notre base, pour l'entonnoir de l'admin.
// L'identifiant est tiré au hasard et gardé dans le navigateur ; il ne dit rien de la personne.

const VISITOR_KEY = 'suguly:visiteur'
const SOURCE_KEY = 'suguly:provenance'

function visitorId(): string {
  try {
    const known = window.localStorage.getItem(VISITOR_KEY)
    if (known && /^[a-z0-9-]{16,40}$/.test(known)) return known
  } catch {
    // Stockage indisponible : on tire un identifiant pour cette page seulement.
  }
  const fresh =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `v-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}-${Math.random().toString(36).slice(2, 12)}`
  try {
    window.localStorage.setItem(VISITOR_KEY, fresh)
  } catch {
    // Sans stockage, le visiteur sera compté à chaque page.
  }
  return fresh
}

/** Provenance : le marqueur utm_source de l'arrivée, sinon le site d'origine, sinon « direct ». */
function source(): string {
  try {
    const kept = window.sessionStorage.getItem(SOURCE_KEY)
    if (kept) return kept
  } catch {
    // Pas de stockage de session.
  }
  let found = new URLSearchParams(window.location.search).get('utm_source') ?? ''
  if (!found && document.referrer) {
    try {
      const host = new URL(document.referrer).hostname.replace(/^www\./, '')
      // Le retour depuis la page de paiement et la navigation interne ne sont pas des provenances.
      if (host && host !== window.location.hostname.replace(/^www\./, '') && !host.endsWith('orange-money.com')) found = host
    } catch {
      // Adresse d'origine illisible.
    }
  }
  found = found || 'direct'
  try {
    window.sessionStorage.setItem(SOURCE_KEY, found)
  } catch {
    // Pas de stockage de session.
  }
  return found
}

/** Note que le visiteur a atteint une étape : 0 = visite, 1 à 4 = formulaire, 5 = clic sur « Payer ». */
export function recordStep(step: number, demo = false): void {
  if (typeof window === 'undefined') return
  try {
    const body = JSON.stringify({ visitorId: visitorId(), step, source: source(), ...(demo ? { demo: true } : {}) })
    void fetch('/api/suivi', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(
      () => undefined
    )
  } catch {
    // Le suivi ne doit jamais gêner la réservation.
  }
}

/** Note que le visiteur a utilisé le champ d'essai de l'accueil. */
export function recordDemo(): void {
  recordStep(0, true)
}
