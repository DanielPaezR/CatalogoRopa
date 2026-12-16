/** @type {import('next').NextConfig} */

// Cabeceras de seguridad para todas las respuestas
const seguridad = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'Content-Security-Policy', value: "frame-ancestors 'self'; base-uri 'self'; form-action 'self'; object-src 'none'" },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
]

const noIndexar = [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }]

const nextConfig = {
  output: 'standalone',
  poweredByHeader: false,
  serverExternalPackages: ['@prisma/client', 'bcryptjs'],
  async headers() {
    return [
      { source: '/:path*', headers: seguridad },
      // Vista previa en la dirección temporal de Railway: que Google no la indexe
      { source: '/:path*', has: [{ type: 'host', value: '(?<sub>.*)\\.up\\.railway\\.app' }], headers: noIndexar },
      // El panel y las APIs nunca se indexan
      { source: '/admin/:path*', headers: noIndexar },
      { source: '/api/:path*', headers: noIndexar },
    ]
  },
}

module.exports = nextConfig
