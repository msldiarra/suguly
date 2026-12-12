import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Suguly — Votre message sur écran géant',
    short_name: 'Suguly',
    description: 'Réservez un espace sur écran LED à Bamako. Paiement Orange Money.',
    start_url: '/',
    display: 'standalone',
    background_color: '#F4F3EE',
    theme_color: '#101014',
  }
}
