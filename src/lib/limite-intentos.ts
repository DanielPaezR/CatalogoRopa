/**
 * Límite de intentos de inicio de sesión (en memoria del servidor).
 * 5 intentos fallidos en 15 minutos bloquean esa combinación de IP + correo durante 15 minutos.
 */
const VENTANA_MS = 15 * 60 * 1000
const MAX_FALLOS = 5

type Registro = { fallos: number; desde: number }
const registros = new Map<string, Registro>()

function limpiar(ahora: number) {
  if (registros.size < 1000) return
  registros.forEach((r, k) => {
    if (ahora - r.desde > VENTANA_MS) registros.delete(k)
  })
}

export function estaBloqueado(clave: string) {
  const r = registros.get(clave)
  if (!r) return false
  if (Date.now() - r.desde > VENTANA_MS) {
    registros.delete(clave)
    return false
  }
  return r.fallos >= MAX_FALLOS
}

export function registrarFallo(clave: string) {
  const ahora = Date.now()
  limpiar(ahora)
  const r = registros.get(clave)
  if (!r || ahora - r.desde > VENTANA_MS) registros.set(clave, { fallos: 1, desde: ahora })
  else r.fallos += 1
}

export function limpiarFallos(clave: string) {
  registros.delete(clave)
}
