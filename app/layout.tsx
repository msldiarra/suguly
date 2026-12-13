import type { Metadata, Viewport } from 'next'
import Script from 'next/script'
// Polices servies par le site lui-même : pas de dépendance à un serveur externe.
import '@fontsource/anton/latin-400.css'
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import '@fontsource/inter/latin-700.css'
import '@fontsource/playfair-display/latin-700-italic.css'
import './globals.css'

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? 'https://suguly.com'),
  title: {
    default: 'Suguly — Votre message sur écran géant à Bamako',
    template: '%s | Suguly',
  },
  description:
    'Réservez un espace sur écran LED à Bamako en 2 minutes : publicité ou message personnel, dès 5 000 F, paiement par Orange Money.',
  keywords: ['publicité', 'écran LED', 'affichage', 'bamako', 'mali', 'orange money'],
  openGraph: {
    siteName: 'Suguly',
    locale: 'fr_FR',
    type: 'website',
  },
}

export const viewport: Viewport = {
  themeColor: '#101014',
}

const GA_ID = process.env.NEXT_PUBLIC_GA_ID ?? 'G-8V6E22ECKS'

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body className="min-h-screen">
        <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`} strategy="afterInteractive" />
        <Script id="google-analytics" strategy="afterInteractive">
          {`
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());
            gtag('config', '${GA_ID}');
          `}
        </Script>
        <main>{children}</main>
      </body>
    </html>
  )
}
