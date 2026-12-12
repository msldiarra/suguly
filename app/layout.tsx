import type { Metadata } from 'next'
import Script from 'next/script'
import './globals.css'
import { Header } from '@/components/layout/Header'
import { Footer } from '@/components/layout/Footer'
import { ShopChrome } from '@/components/layout/ShopChrome'

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? 'https://suguly.com'),
  title: {
    default: 'Suguly — Le e-commerce simple, fiable et rapide au Mali',
    template: '%s | Suguly',
  },
  description:
    'Découvrez le nouveau standard du shopping en ligne au Mali. Un grand choix de produits, une commande simple et une livraison soignée à Bamako.',
  keywords: ['e-commerce', 'bamako', 'mali', 'orange money', 'livraison', 'shopping'],
  icons: {
    icon: '/logo-suguly-new.svg',
    apple: '/logo-suguly-new.svg',
    shortcut: '/logo-suguly-new.svg',
  },
  openGraph: {
    siteName: 'Suguly',
    locale: 'fr_FR',
    type: 'website',
  },
  themeColor: '#4F674E',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Suguly',
  },
}

const GA_ID = process.env.NEXT_PUBLIC_GA_ID ?? 'G-8V6E22ECKS'

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body className="min-h-screen flex flex-col">
        {/* Google Analytics */}
        <Script
          src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`}
          strategy="afterInteractive"
        />
        <Script id="google-analytics" strategy="afterInteractive">
          {`
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());

            gtag('config', '${GA_ID}');
          `}
        </Script>

        <ShopChrome>
          <Header />
        </ShopChrome>
        <main className="flex-1">{children}</main>
        <ShopChrome>
          <Footer />
        </ShopChrome>
      </body>
    </html>
  )
}
