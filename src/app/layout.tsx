import type { Metadata, Viewport } from 'next'
import { Jost, Cormorant_Garamond } from 'next/font/google'
import Providers from './providers'
import { headers } from 'next/headers'
import { getConfig } from '@/lib/config'
import { esVistaPrevia } from '@/lib/indexacion'
import './globals.css'

const sans = Jost({ subsets: ['latin'], variable: '--font-sans', display: 'swap' })
const display = Cormorant_Garamond({
  subsets: ['latin'],
  weight: ['300', '400', '500', '600'],
  style: ['normal', 'italic'],
  variable: '--font-display',
  display: 'swap',
})

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  let nombre = 'ModaStyle'
  let eslogan = 'Tienda de ropa online'
  let zona = 'toda Colombia'
  let logo: string | null = null
  try {
    const config = await getConfig()
    nombre = config.nombreTienda
    eslogan = config.eslogan
    zona = config.zonaEnvio
    logo = config.logo
  } catch {
    /* sin base de datos */
  }
  const h = await headers()
  const vistaPrevia = esVistaPrevia(h.get('x-forwarded-host') ?? h.get('host'))
  return {
    ...(vistaPrevia ? { robots: { index: false, follow: false } } : {}),
    title: { default: `${nombre} · ${eslogan}`, template: `%s · ${nombre}` },
    description: `${nombre}: ${eslogan}. Compra online con envío a ${zona}.`,
    icons: { icon: logo ?? '/icon.svg' },
  }
}

export const viewport: Viewport = { themeColor: '#1c1917' }

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${sans.variable} ${display.variable}`}>
      <body className="min-h-screen bg-white font-sans text-ink antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
