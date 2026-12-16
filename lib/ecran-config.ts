// Informations affichées sur l'écran et le service client.
// Tout se règle par variables d'environnement, sans toucher au code.

export function getScreenInfo() {
  return {
    name: process.env.ECRAN_NOM || 'Près du Grand Hôtel de Bamako',
    landmark:
      process.env.ECRAN_REPERE ||
      'Sur la route qui longe le Grand Hôtel, en direction de la grande mairie de Bamako.',
    hours: process.env.ECRAN_HORAIRES || 'de 7 h à 22 h, tous les jours',
    mapUrl: process.env.ECRAN_CARTE_URL || 'https://maps.app.goo.gl/YcpUTgPH3mgxsviFA',
    photoUrl: process.env.ECRAN_PHOTO_URL || '',
  }
}

/** Numéro WhatsApp du service client, au format international sans « + ». */
export function getSupportWhatsapp(): string {
  return (process.env.SUPPORT_WHATSAPP || '22361115295').replace(/\D/g, '')
}

/** Date d'allumage de l'écran : point de départ des chiffres de l'admin. */
export function getLaunchDate(): Date {
  const configured = process.env.ECRAN_LANCEMENT ? new Date(process.env.ECRAN_LANCEMENT) : null
  if (configured && !Number.isNaN(configured.getTime())) return configured
  // 14 décembre 2026 à 18 h 30, heure de Bamako (UTC).
  return new Date(Date.UTC(2026, 11, 14, 18, 30))
}

/** WhatsApp de la personne qui charge les contenus sur l'écran, en chiffres avec l'indicatif (ex. 22370000000). */
export function getOperatorWhatsapp(): string | null {
  const digits = (process.env.ECRAN_OPERATEUR_WHATSAPP ?? '').replace(/\D/g, '')
  return digits.length >= 8 ? digits : null
}
