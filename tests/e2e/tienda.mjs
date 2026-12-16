#!/usr/bin/env node
/**
 * Prueba de punta a punta (en celular, 390 px) de una tienda con catálogo cargado.
 *
 * Recorre la tienda como cliente (portada → catálogo → prenda → bolsa → pedido por WhatsApp)
 * y el panel como dueño (entrar, crear una prenda, cambiar un precio, marcar agotado).
 * MODIFICA DATOS: córrela solo contra una base de prueba, nunca contra la de un cliente.
 *
 * Uso:
 *   BASE_URL=http://localhost:3100 ADMIN_EMAIL=… ADMIN_PASSWORD=… node tests/e2e/tienda.mjs
 *   CAPTURAS=./capturas  → además guarda capturas de cada pantalla en esa carpeta
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { request as httpRequest } from 'node:http'
import { join, resolve } from 'node:path'
import { createRequire } from 'node:module'

// Playwright se carga con require para usar la instalación global del entorno si el proyecto no la trae
const { chromium, devices } = createRequire(import.meta.url)('playwright')

const BASE = process.env.BASE_URL ?? 'http://localhost:3100'
const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? 'admin@tienda.com'
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? 'admin123'
const CAPTURAS = process.env.CAPTURAS ? resolve(process.env.CAPTURAS) : null
const FOTO_PRUEBA = resolve('public/demo/camiseta-1.jpg')

if (!/localhost|127\.0\.0\.1/.test(BASE) && process.env.E2E_PERMITIR_REMOTO !== '1') {
  console.error('Esta prueba crea y cambia productos. Córrela contra una tienda local de prueba (o define E2E_PERMITIR_REMOTO=1).')
  process.exit(1)
}
if (CAPTURAS) mkdirSync(CAPTURAS, { recursive: true })

let fallos = 0
const ok = (cond, msg) => {
  if (cond) console.log(`  ✓ ${msg}`)
  else {
    fallos++
    console.log(`  ✗ ${msg}`)
  }
}
const captura = async (page, nombre, opts = {}) => {
  if (CAPTURAS) await page.screenshot({ path: join(CAPTURAS, `${nombre}.png`), ...opts })
}
const scrollCompleto = async (page) => {
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 500) {
      window.scrollTo(0, y)
      await new Promise((r) => setTimeout(r, 60))
    }
    window.scrollTo(0, 0)
  })
  await page.waitForTimeout(800)
}

/** Pide una ruta enviando otro "Host" (para probar el bloqueo de Google en la dirección temporal). */
function pedirConHost(ruta, host) {
  const url = new URL(ruta, BASE)
  return new Promise((res, rej) => {
    const r = httpRequest({ hostname: url.hostname, port: url.port, path: url.pathname, headers: { Host: host } }, (resp) => {
      let cuerpo = ''
      resp.on('data', (c) => (cuerpo += c))
      resp.on('end', () => res({ headers: resp.headers, cuerpo }))
    })
    r.on('error', rej)
    r.end()
  })
}

/** Borra la prenda que crea esta prueba (también si quedó de una corrida anterior). */
async function borrarPrendaDePrueba(admin) {
  const html = await admin.request.get(BASE + '/admin/productos?q=' + encodeURIComponent(NOMBRE_PRUEBA)).then((r) => r.text())
  const ids = [...new Set([...html.matchAll(/\/admin\/productos\/(c[a-z0-9]{20,})/g)].map((m) => m[1]))]
  for (const id of ids) await admin.request.delete(`${BASE}/api/admin/productos/${id}`)
}

const browser = await chromium.launch()
const errores = []
let paginaAdmin = null
const NOMBRE_PRUEBA = 'Gorra de prueba E2E'

try {
  // ───────────── Cliente ─────────────
  console.log('\nCliente (celular, 390 px)')
  const ctx = await browser.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 } })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errores.push(e.message))

  await page.goto(BASE + '/')
  await page.waitForTimeout(2200)
  const config = await (await page.request.get(BASE + '/api/health')).json()
  ok(config.status === 'ok', 'la tienda y la base de datos responden')
  ok((await page.locator('header img').count()) > 0 || (await page.locator('header a[href="/"]').innerText()).length > 0, 'encabezado con logo o nombre de la marca')
  await captura(page, '01-portada')
  await scrollCompleto(page)
  await captura(page, '01b-portada-completa', { fullPage: true })

  await page.goto(BASE + '/productos')
  await scrollCompleto(page)
  const tarjetas = await page.locator('main article').count()
  ok(tarjetas > 0, `catálogo con ${tarjetas} prendas`)
  await captura(page, '02-catalogo')

  // Abrir la primera prenda con tallas disponibles
  const enlaces = await page.locator('main article a[href^="/productos/"]').evaluateAll((as) => [...new Set(as.map((a) => a.getAttribute('href')))])
  // Se prefiere una prenda con tallas disponibles; si no hay, cualquiera que se pueda comprar
  let elegida = null
  for (const conTallas of [true, false]) {
    for (const href of enlaces) {
      await page.goto(BASE + href)
      const tallaLibre = await page.locator('#selector-talla .grid button:not([disabled])').count()
      const comprable = await page.getByRole('button', { name: /^(Añadir a la bolsa|Selecciona una talla)$/ }).count()
      if (comprable && (!conTallas || tallaLibre)) {
        elegida = href
        break
      }
    }
    if (elegida) break
  }
  await page.goto(BASE + elegida)
  ok(Boolean(elegida), `prenda abierta: ${elegida}`)
  await page.waitForTimeout(800)
  await captura(page, '03-prenda')
  if (await page.locator('#selector-talla').count()) {
    await page.locator('#selector-talla').scrollIntoViewIfNeeded()
    await page.locator('#selector-talla .grid button:not([disabled])').first().click()
    await page.waitForTimeout(400) // termina la transición de color del botón
    await captura(page, '03b-prenda-talla')
  }
  await page.getByRole('button', { name: 'Añadir a la bolsa', exact: true }).first().click()
  await page.waitForSelector('[aria-label="Bolsa de compras"]')
  await page.waitForTimeout(700) // termina la animación del panel
  ok(true, 'prenda añadida a la bolsa')
  await captura(page, '04-bolsa')
  await page.keyboard.press('Escape')

  // Checkout por WhatsApp
  await page.goto(BASE + '/checkout')
  await page.fill('#nombre', 'Cliente de Prueba')
  await page.fill('#telefono', '3001112233')
  await page.fill('#direccion', 'Calle 10 # 43-20, apto 301, El Poblado')
  const ciudadEsLista = (await page.locator('select#ciudad').count()) > 0
  if (ciudadEsLista) {
    const opciones = await page.locator('select#ciudad option').allInnerTexts()
    ok(opciones.length > 1, `municipios de entrega en lista: ${opciones.slice(1).join(', ')}`)
    await page.selectOption('select#ciudad', { index: 1 })
  } else await page.fill('#ciudad', 'Medellín')
  const whatsapp = page.locator('label:has-text("Acordar por WhatsApp")')
  if (await whatsapp.count()) await whatsapp.click()
  await captura(page, '05-checkout', { fullPage: true })
  await page.click('button:has-text("Confirmar pedido")')
  await page.waitForURL(/\/pedido\//, { timeout: 15000 })
  ok(await page.isVisible('text=Gracias'), 'pedido creado')
  await captura(page, '06-pedido')
  const hrefWa = await page.getAttribute('a:has-text("Enviar por WhatsApp")', 'href').catch(() => null)
  ok(Boolean(hrefWa && hrefWa.startsWith('https://wa.me/')), 'botón que abre WhatsApp con el pedido')
  if (hrefWa) {
    const mensaje = new URL(hrefWa).searchParams.get('text') ?? ''
    ok(/pedido #\d+/.test(mensaje) && /Total:/.test(mensaje) && mensaje.includes('Calle 10 # 43-20'), 'el mensaje trae número de pedido, prendas, total y dirección')
    console.log(`\n    Número que recibe el mensaje: +${new URL(hrefWa).pathname.slice(1)}\n    ─── mensaje ───\n${mensaje.split('\n').map((l) => '    ' + l).join('\n')}\n    ───────────────`)
    if (CAPTURAS) {
      writeFileSync(join(CAPTURAS, 'mensaje-whatsapp.txt'), mensaje)
      const vista = await ctx.newPage()
      const html = mensaje.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n/g, '<br>')
      await vista.setContent(`<html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0;font-family:system-ui;background:#ece5dd;min-height:100vh">
        <div style="background:#1f2c34;color:#fff;padding:16px 18px;font-size:15px">Vista del mensaje que recibe la tienda por WhatsApp</div>
        <div style="padding:18px"><div style="margin-left:auto;max-width:88%;background:#d9fdd3;border-radius:10px;padding:10px 12px;font-size:15px;line-height:1.45;color:#111;box-shadow:0 1px 1px rgba(0,0,0,.15)">${html}<div style="text-align:right;font-size:11px;color:#667;margin-top:4px">enviado desde la tienda</div></div></div>
      </body></html>`)
      await vista.screenshot({ path: join(CAPTURAS, '07-mensaje-whatsapp.png') })
      await vista.close()
    }
  }

  // Validaciones del servidor
  const fuera = await page.request.post(BASE + '/api/pedidos', {
    data: { cliente: { nombre: 'Fuera de zona', telefono: '3001112233', direccion: 'Calle 1 # 2-3', ciudad: 'Leticia' }, metodoPago: 'WHATSAPP', items: [{ productoId: 'x', cantidad: 1 }] },
  })
  if (ciudadEsLista) ok(fuera.status() === 400, 'el servidor rechaza municipios fuera de la zona de entrega')

  const previa = await pedirConHost('/', 'tienda-production.up.railway.app')
  ok(String(previa.headers['x-robots-tag'] ?? '').includes('noindex') && previa.cuerpo.includes('noindex'), 'dirección temporal de Railway marcada para que Google no la indexe')

  // ───────────── Dueño ─────────────
  console.log('\nDueño (panel, celular)')
  const admin = await (await browser.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 } })).newPage()
  paginaAdmin = admin
  admin.on('pageerror', (e) => errores.push(e.message))

  // Protección contra adivinar contraseñas (con un correo que no existe, para no bloquear al dueño)
  await admin.goto(BASE + '/admin/login')
  for (let i = 0; i < 6; i++) {
    await admin.fill('#email', 'atacante@ejemplo.com')
    await admin.fill('#password', `intento-${i}`)
    await admin.click('button[type=submit]')
    await admin.waitForTimeout(500)
  }
  ok(await admin.isVisible('text=Demasiados intentos'), 'tras 5 intentos fallidos el acceso se bloquea 15 minutos')

  await admin.goto(BASE + '/admin/login')
  await captura(admin, '08-panel-login')
  await admin.fill('#email', ADMIN_EMAIL)
  await admin.fill('#password', ADMIN_PASSWORD)
  await admin.click('button[type=submit]')
  await admin.waitForURL(BASE + '/admin', { timeout: 15000 })
  ok(true, 'el dueño entra al panel')
  await borrarPrendaDePrueba(admin)
  await captura(admin, '09-panel-resumen')

  await admin.goto(BASE + '/admin/pedidos')
  ok(await admin.isVisible('text=Cliente de Prueba'), 'el pedido aparece en el panel')
  await captura(admin, '10-panel-pedidos')

  // 1) Agregar una prenda nueva
  await admin.goto(BASE + '/admin/productos/nuevo')
  await admin.fill('#nombre', NOMBRE_PRUEBA)
  await admin.setInputFiles('input[type=file]', FOTO_PRUEBA)
  await admin.waitForSelector('text=Principal', { timeout: 20000 })
  await admin.fill('#precio', '45000')
  for (const t of ['S', 'M', 'L']) await admin.click(`button:has-text("+ ${t}")`)
  await captura(admin, '11-panel-nueva-prenda', { fullPage: true })
  await admin.click('button:has-text("Crear producto")')
  await admin.waitForURL(BASE + '/admin/productos', { timeout: 15000 })
  ok(await admin.isVisible('text=Gorra de prueba E2E'), 'agregar una prenda nueva desde el celular')
  await captura(admin, '12-panel-productos')

  // 2) Cambiar el precio
  await admin.locator('li', { hasText: NOMBRE_PRUEBA }).locator('a:has-text("Editar")').click()
  await admin.waitForURL(/\/admin\/productos\/c/)
  await admin.fill('#precio', '39900')
  await admin.click('button:has-text("Guardar cambios")')
  await admin.waitForURL(BASE + '/admin/productos')
  const tienda = await ctx.newPage()
  await tienda.goto(BASE + '/productos/gorra-de-prueba-e2e')
  ok(await tienda.isVisible('text=$ 39.900'), 'cambiar el precio (la tienda muestra $ 39.900)')

  // 3) Marcar agotado
  admin.once('dialog', (d) => d.accept())
  await admin.locator('li', { hasText: NOMBRE_PRUEBA }).locator('button:has-text("Marcar agotado")').click()
  await admin.waitForTimeout(1500)
  await tienda.reload()
  ok(await tienda.isVisible('button:has-text("Agotado")'), 'marcar como agotado (la tienda ya no deja comprarla)')
  await captura(admin, '13-panel-agotado')

  await admin.goto(BASE + '/admin/configuracion')
  await captura(admin, '14-panel-configuracion')

} catch (e) {
  fallos++
  console.error('\n✗ La prueba se detuvo:', e.message)
} finally {
  if (paginaAdmin) await borrarPrendaDePrueba(paginaAdmin).catch(() => {})
  await browser.close()
}

if (errores.length) {
  fallos += errores.length
  console.log('\nErrores de JavaScript en la página:\n' + errores.map((e) => '  - ' + e).join('\n'))
}
console.log(fallos ? `\n✗ ${fallos} comprobación(es) fallaron\n` : '\n✔ Todas las comprobaciones pasaron\n')
if (CAPTURAS) console.log(`Capturas en ${CAPTURAS}`)
process.exit(fallos ? 1 : 0)
