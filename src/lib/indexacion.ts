/**
 * Una tienda NO se debe indexar en Google mientras está en vista previa:
 * - en la dirección temporal de Railway (*.up.railway.app),
 * - en local, o
 * - si la variable NOINDEX=1 está definida (útil para cualquier otro dominio de prueba).
 */
export function esVistaPrevia(host: string | null | undefined) {
  if (process.env.NOINDEX === '1') return true
  const h = (host ?? '').split(':')[0].toLowerCase()
  return h.endsWith('.up.railway.app') || h === 'localhost' || h === '127.0.0.1'
}
