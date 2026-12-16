import { esVistaPrevia } from '@/lib/indexacion'

export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host')
  const cuerpo = esVistaPrevia(host)
    ? 'User-agent: *\nDisallow: /\n'
    : [
        'User-agent: *',
        'Allow: /',
        'Disallow: /admin',
        'Disallow: /api',
        'Disallow: /checkout',
        'Disallow: /pedido',
        'Disallow: /carrito',
        '',
      ].join('\n')
  return new Response(cuerpo, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
}
