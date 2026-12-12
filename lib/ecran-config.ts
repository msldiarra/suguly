// Informations affichées sur l'écran et le service client.
// Tout se règle par variables d'environnement, sans toucher au code.

export function getScreenInfo() {
  return {
    name: process.env.ECRAN_NOM || 'Avenue de l’OUA, Halles de Bamako',
    landmark:
      process.env.ECRAN_REPERE ||
      'Au carrefour des Halles de Bamako, visible en roulant vers le rond-point de la Tour de l’Afrique.',
    hours: process.env.ECRAN_HORAIRES || '',
    mapUrl: process.env.ECRAN_CARTE_URL || 'https://maps.app.goo.gl/ixPiqJdDVmpwY32NA',
    photoUrl: process.env.ECRAN_PHOTO_URL || '',
  }
}

/** Numéro WhatsApp du service client, au format international sans « + ». */
export function getSupportWhatsapp(): string {
  return (process.env.SUPPORT_WHATSAPP || '22361115295').replace(/\D/g, '')
}
