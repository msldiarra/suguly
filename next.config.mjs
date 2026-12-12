// @ts-check

/** @type {import('next').NextConfig} */
const nextConfig = {
  async redirects() {
    // Anciennes adresses de la première version, conservées par précaution.
    return [
      { source: '/ecran', destination: '/', permanent: false },
      { source: '/ecran/confirmation/:reference', destination: '/confirmation/:reference', permanent: false },
    ]
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
      },
    ]
  },
}

export default nextConfig
