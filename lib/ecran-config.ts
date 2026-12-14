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
