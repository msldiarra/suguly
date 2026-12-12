// Informations affichées sur l'écran et le service client.
// Tout se règle par variables d'environnement, sans toucher au code.

export function getScreenInfo() {
  return {
    name: process.env.ECRAN_NOM || 'Écran LED Suguly, Bamako',
    landmark: process.env.ECRAN_REPERE || '',
    hours: process.env.ECRAN_HORAIRES || '',
    mapUrl: process.env.ECRAN_CARTE_URL || '',
    photoUrl: process.env.ECRAN_PHOTO_URL || '',
  }
}

/** Numéro WhatsApp du service client, au format international sans « + ». */
export function getSupportWhatsapp(): string {
  return (process.env.SUPPORT_WHATSAPP || '22361115295').replace(/\D/g, '')
}
