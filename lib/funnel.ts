// Entonnoir de réservation calculé sur nos propres données.
// Module pur : la validation des envois et les calculs sont testables sans base.

/** Étapes enregistrées : 0 = visite, 1 à 4 = étapes du formulaire, 5 = clic sur « Payer ». */
export const MAX_STEP = 5

export const FUNNEL_LABELS = [
  'Ont ouvert le site',
  'Ont commencé',
  'Ont fini leur message',
  'Ont choisi la date',
  'Sont arrivés au paiement',
  'Ont cliqué sur « Payer »',
  'Ont payé',
]

const BOT_PATTERN = /bot|crawl|spider|preview|facebookexternalhit|whatsapp|slurp|headless|lighthouse|monitor|curl|wget|python|http-client|go-http/i

export function isBotUserAgent(userAgent: string | null | undefined): boolean {
  return !userAgent || BOT_PATTERN.test(userAgent)
}

export function deviceOf(userAgent: string | null | undefined): 'mobile' | 'ordinateur' {
  return /mobi|android|iphone|ipad/i.test(userAgent ?? '') ? 'mobile' : 'ordinateur'
}

/** Nettoie la provenance déclarée par le navigateur (paramètre utm_source ou site d'origine). */
export function cleanSource(value: unknown): string {
  if (typeof value !== 'string') return 'direct'
  const cleaned = value.toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 40)
  return cleaned || 'direct'
}

export interface VisitPayload {
  visitorId: string
  step: number
  source: string
  /** Vrai quand le visiteur a tapé dans le champ d'essai de l'accueil. */
  demo: boolean
}

export function parseVisitPayload(body: unknown): VisitPayload | null {
  if (!body || typeof body !== 'object') return null
  const { visitorId, step, source, demo } = body as Record<string, unknown>
  if (typeof visitorId !== 'string' || !/^[a-z0-9-]{16,40}$/.test(visitorId)) return null
  if (typeof step !== 'number' || !Number.isInteger(step) || step < 0 || step > MAX_STEP) return null
  return { visitorId, step, source: cleanSource(source), demo: demo === true }
}

export interface VisitRow {
  visitorId: string
  source: string
  maxStep: number
  triedDemo?: boolean
}

export interface FunnelStep {
  label: string
  count: number
  /** Part des visiteurs de départ, en pourcentage entier. */
  share: number | null
  /** Personnes perdues depuis l'étape précédente. */
  lost: number
}

/** Étape la plus avancée de chaque visiteur sur la période, toutes journées confondues. */
function bestByVisitor(rows: VisitRow[]): Map<string, VisitRow> {
  const best = new Map<string, VisitRow>()
  for (const row of rows) {
    const known = best.get(row.visitorId)
    if (!known) best.set(row.visitorId, { ...row })
    else {
      if (row.maxStep > known.maxStep) known.maxStep = row.maxStep
      if (row.triedDemo) known.triedDemo = true
    }
  }
  return best
}

export function computeFunnel(rows: VisitRow[], paid: number): FunnelStep[] {
  const visitors = Array.from(bestByVisitor(rows).values())
  const counts = Array.from({ length: MAX_STEP + 1 }, (_, step) => visitors.filter((v) => v.maxStep >= step).length)
  counts.push(paid)
  const total = counts[0]
  return counts.map((count, index) => ({
    label: FUNNEL_LABELS[index],
    count,
    share: total > 0 ? Math.round((count / total) * 100) : null,
    lost: index === 0 ? 0 : Math.max(0, counts[index - 1] - count),
  }))
}

/** Usage du champ d'essai de l'accueil : combien l'ont utilisé, et combien ont ensuite commencé. */
export function computeDemo(rows: VisitRow[]): { tried: number; continued: number } {
  const tried = Array.from(bestByVisitor(rows).values()).filter((visitor) => visitor.triedDemo)
  return { tried: tried.length, continued: tried.filter((visitor) => visitor.maxStep >= 1).length }
}

export interface SourceLine {
  source: string
  visitors: number
  started: number
}

/** Visiteurs par provenance, la plus fréquente d'abord. */
export function computeSources(rows: VisitRow[]): SourceLine[] {
  const lines = new Map<string, SourceLine>()
  for (const visitor of Array.from(bestByVisitor(rows).values())) {
    const line = lines.get(visitor.source) ?? { source: visitor.source, visitors: 0, started: 0 }
    line.visitors += 1
    if (visitor.maxStep >= 1) line.started += 1
    lines.set(visitor.source, line)
  }
  return Array.from(lines.values()).sort((a, b) => b.visitors - a.visitors)
}

export const PERIODS = ['lancement', '7j', 'aujourdhui'] as const
export type Period = (typeof PERIODS)[number]

export const PERIOD_LABELS: Record<Period, string> = {
  lancement: 'Depuis l’allumage',
  '7j': '7 derniers jours',
  aujourdhui: 'Aujourd’hui',
}

export function isPeriod(value: unknown): value is Period {
  return typeof value === 'string' && (PERIODS as readonly string[]).includes(value)
}

/** Début de la période demandée. Bamako est à l'heure UTC, sans décalage. */
export function periodStart(period: Period, now: Date, launch: Date): Date {
  if (period === 'lancement') return launch
  const midnight = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
  if (period === 'aujourdhui') return midnight
  return new Date(midnight.getTime() - 6 * 24 * 60 * 60 * 1000)
}
