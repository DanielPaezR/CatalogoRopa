#!/usr/bin/env node
/**
 * Importa el catálogo de una tienda desde una carpeta:
 *
 *   carpeta/
 *     tienda.json      (opcional) nombre, logo, color de marca, WhatsApp, envíos…
 *     productos.csv    (o productos.json) una fila por prenda
 *     fotos/           las fotos que nombra cada fila (y el logo / la portada)
 *
 * Uso:
 *   node scripts/importar-catalogo.mjs <carpeta> --probar          → revisa todo sin escribir nada
 *   DATABASE_URL="postgresql://…" node scripts/importar-catalogo.mjs <carpeta>
 *
 * Opciones:
 *   --probar             valida el archivo y las fotos, no toca la base de datos
 *   --ocultar-faltantes  oculta las prendas que ya estaban en la tienda y no vienen en el archivo
 *   --conservar-demo     no borra el catálogo de muestra (productos DEMO-…)
 *
 * Se puede correr varias veces: las prendas se actualizan (por referencia o por nombre), no se duplican.
 * Ver docs/CARGAR-CATALOGO.md para el paso a paso.
 */
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, extname, join, resolve } from 'node:path'

// ---------- argumentos ----------
const args = process.argv.slice(2)
const flags = new Set(args.filter((a) => a.startsWith('--')))
const carpeta = args.find((a) => !a.startsWith('--'))
const PROBAR = flags.has('--probar')
const OCULTAR_FALTANTES = flags.has('--ocultar-faltantes')
const CONSERVAR_DEMO = flags.has('--conservar-demo')

if (!carpeta) {
  console.error('Uso: node scripts/importar-catalogo.mjs <carpeta> [--probar] [--ocultar-faltantes]')
  process.exit(1)
}
const raiz = resolve(carpeta)
if (!existsSync(raiz) || !statSync(raiz).isDirectory()) fallar(`No existe la carpeta ${raiz}`)
const carpetaFotos = join(raiz, 'fotos')

// ---------- utilidades ----------
function fallar(msg) {
  console.error(`\n✖ ${msg}\n`)
  process.exit(1)
}
const avisos = []
const errores = []
const aviso = (m) => avisos.push(m)
const error = (m) => errores.push(m)

function sinTildes(t) {
  return String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
}
function slugify(t) {
  return sinTildes(t).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
}
function clave(t) {
  return slugify(t).replace(/-/g, '_')
}
function lista(valor) {
  if (Array.isArray(valor)) return valor.map((v) => String(v).trim()).filter(Boolean)
  const texto = String(valor ?? '').trim()
  if (!texto) return []
  const sep = texto.includes('|') ? '|' : texto.includes(';') ? ';' : texto.includes('/') ? '/' : ','
  return texto.split(sep).map((v) => v.trim()).filter(Boolean)
}
function precio(valor) {
  if (valor === undefined || valor === null || String(valor).trim() === '') return null
  if (typeof valor === 'number') return Math.round(valor)
  // "$ 89.900", "89900", "89,900" → 89900 (pesos colombianos sin decimales)
  const digitos = String(valor).replace(/\D/g, '')
  return digitos ? Number(digitos) : null
}
function siNo(valor, porDefecto = false) {
  if (valor === undefined || valor === null || String(valor).trim() === '') return porDefecto
  return ['si', 'sí', 's', 'x', '1', 'true', 'yes'].includes(sinTildes(String(valor)).toLowerCase().trim())
}

// ---------- CSV (detecta coma o punto y coma, acepta comillas) ----------
function leerCsv(texto) {
  texto = texto.replace(/^\uFEFF/, '')
  const primera = texto.split(/\r?\n/)[0] ?? ''
  const sep = (primera.match(/;/g) ?? []).length > (primera.match(/,/g) ?? []).length ? ';' : ','
  const filas = []
  let fila = []
  let campo = ''
  let comillas = false
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i]
    if (comillas) {
      if (c === '"' && texto[i + 1] === '"') {
        campo += '"'
        i++
      } else if (c === '"') comillas = false
      else campo += c
    } else if (c === '"') comillas = true
    else if (c === sep) {
      fila.push(campo)
      campo = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && texto[i + 1] === '\n') i++
      fila.push(campo)
      filas.push(fila)
      fila = []
      campo = ''
    } else campo += c
  }
  if (campo !== '' || fila.length) {
    fila.push(campo)
    filas.push(fila)
  }
  const [cab, ...resto] = filas.filter((f) => f.some((v) => v.trim() !== ''))
  if (!cab) return []
  const claves = cab.map(clave)
  return resto.map((f) => Object.fromEntries(claves.map((k, i) => [k, (f[i] ?? '').trim()])))
}

// Lee un campo aceptando varios nombres de columna
function campo(fila, ...nombres) {
  for (const n of nombres) {
    const v = fila[clave(n)]
    if (v !== undefined && String(v).trim() !== '') return v
  }
  return undefined
}

// ---------- fotos ----------
const fotosDisponibles = existsSync(carpetaFotos) ? readdirSync(carpetaFotos).filter((f) => !f.startsWith('.')) : []
const EXT_OK = ['.jpg', '.jpeg', '.png', '.webp', '.avif', '.heic', '.heif', '.gif', '.tif', '.tiff']

function buscarFoto(nombre) {
  if (!nombre) return null
  if (/^https?:\/\//i.test(nombre)) return { url: nombre }
  const exacto = fotosDisponibles.find((f) => f === nombre)
  const parecido = exacto ?? fotosDisponibles.find((f) => f.toLowerCase() === nombre.toLowerCase())
  const sinExt = parecido ?? fotosDisponibles.find((f) => basename(f, extname(f)).toLowerCase() === nombre.toLowerCase())
  return sinExt ? { archivo: join(carpetaFotos, sinExt) } : null
}

/** Si una fila no nombra fotos, se usan las que empiezan por su referencia (o por su nombre). */
function fotosPorPrefijo(...prefijos) {
  for (const p of prefijos.filter(Boolean)) {
    const pre = slugify(p)
    const encontradas = fotosDisponibles
      .filter((f) => EXT_OK.includes(extname(f).toLowerCase()) && slugify(basename(f, extname(f))).startsWith(pre))
      .sort((a, b) => a.localeCompare(b, 'es', { numeric: true }))
    if (encontradas.length) return encontradas.map((f) => ({ archivo: join(carpetaFotos, f) }))
  }
  return []
}

// ---------- leer archivos ----------
const rutaTienda = join(raiz, 'tienda.json')
const tienda = existsSync(rutaTienda) ? JSON.parse(readFileSync(rutaTienda, 'utf8')) : null

let filas
if (existsSync(join(raiz, 'productos.csv'))) filas = leerCsv(readFileSync(join(raiz, 'productos.csv'), 'utf8'))
else if (existsSync(join(raiz, 'productos.json'))) {
  const json = JSON.parse(readFileSync(join(raiz, 'productos.json'), 'utf8'))
  filas = (Array.isArray(json) ? json : json.productos ?? []).map((p) =>
    Object.fromEntries(Object.entries(p).map(([k, v]) => [clave(k), Array.isArray(v) ? v.join('|') : v]))
  )
} else fallar(`No encontré productos.csv ni productos.json en ${raiz}`)

// ---------- validar y armar prendas ----------
const prendas = []
const referencias = new Set()
filas.forEach((f, i) => {
  const n = i + 2 // número de fila como se ve en Excel (la 1 es el encabezado)
  const nombre = String(campo(f, 'nombre', 'producto', 'prenda') ?? '').trim()
  if (!nombre) return error(`Fila ${n}: falta el nombre`)

  const valor = precio(campo(f, 'precio', 'precio_venta', 'valor'))
  if (!valor) error(`Fila ${n} (${nombre}): falta el precio o no es un número`)
  const anterior = precio(campo(f, 'precio_antes', 'precio_anterior', 'antes'))
  if (anterior && valor && anterior <= valor) aviso(`Fila ${n} (${nombre}): el precio anterior no es mayor al precio; no se mostrará descuento`)

  const referencia = String(campo(f, 'referencia', 'ref', 'sku', 'codigo') ?? '').trim() || null
  if (referencia) {
    if (referencias.has(referencia.toLowerCase())) error(`Fila ${n} (${nombre}): la referencia ${referencia} está repetida`)
    referencias.add(referencia.toLowerCase())
  }

  const tallas = Array.from(new Set(lista(campo(f, 'tallas', 'talla'))))
  const colores = Array.from(new Set(lista(campo(f, 'colores', 'color'))))

  // Unidades: un número para todas las combinaciones, o detalle "S:2|M:0|L:5" (o "M/Negro:3")
  const textoUnidades = String(campo(f, 'unidades', 'stock', 'cantidad', 'inventario') ?? '').trim()
  let unidadesBase = 10
  const detalle = new Map()
  if (/agotad/i.test(textoUnidades)) unidadesBase = 0
  else if (textoUnidades.includes(':')) {
    for (const parte of lista(textoUnidades)) {
      const [k, v] = parte.split(':')
      detalle.set(sinTildes(k).toLowerCase().trim(), Number(String(v).replace(/\D/g, '')) || 0)
    }
  } else if (textoUnidades) unidadesBase = Number(textoUnidades.replace(/\D/g, '')) || 0

  const variantes = []
  if (tallas.length || colores.length) {
    for (const talla of tallas.length ? tallas : ['']) {
      for (const color of colores.length ? colores : ['']) {
        const k1 = sinTildes(`${talla}/${color}`).toLowerCase()
        const k2 = sinTildes(talla || color).toLowerCase()
        const stock = detalle.size ? detalle.get(k1) ?? detalle.get(k2) ?? 0 : unidadesBase
        variantes.push({ talla, color, stock })
      }
    }
  }

  const nombresFotos = lista(campo(f, 'fotos', 'foto', 'imagenes', 'imagen'))
  let fotos = nombresFotos.map((nf) => {
    const r = buscarFoto(nf)
    if (!r) error(`Fila ${n} (${nombre}): no encontré la foto "${nf}" en la carpeta fotos/`)
    return r
  }).filter(Boolean)
  if (!nombresFotos.length) {
    fotos = fotosPorPrefijo(referencia, nombre)
    if (!fotos.length) aviso(`Fila ${n} (${nombre}): no tiene fotos; se mostrará sin imagen`)
  }

  prendas.push({
    fila: n,
    nombre,
    referencia,
    categoria: String(campo(f, 'categoria', 'categoría', 'coleccion') ?? '').trim() || null,
    precio: valor ?? 0,
    precioAnterior: anterior && valor && anterior > valor ? anterior : null,
    descripcion: String(campo(f, 'descripcion', 'descripción', 'detalle') ?? '').trim(),
    tallas,
    colores,
    variantes,
    stock: variantes.length ? variantes.reduce((s, v) => s + v.stock, 0) : unidadesBase,
    fotos,
    destacado: siNo(campo(f, 'destacado', 'destacar', 'favorito')),
    activo: siNo(campo(f, 'visible', 'activo', 'publicado'), true),
  })
})

// Validar fotos de tienda.json
const camposFotoTienda = ['logo', 'heroImagen', 'editorialImagen']
if (tienda) {
  for (const k of camposFotoTienda) {
    if (tienda[k] && !buscarFoto(tienda[k])) error(`tienda.json: no encontré "${tienda[k]}" (${k}) en fotos/`)
  }
  if (tienda.colorMarca && !/^#[0-9a-f]{6}$/i.test(tienda.colorMarca)) error('tienda.json: colorMarca debe ser como "#1c1917"')
  if (tienda.whatsapp && String(tienda.whatsapp).replace(/\D/g, '').length < 10) error('tienda.json: el WhatsApp debe tener al menos 10 dígitos')
}

// ---------- resumen ----------
const totalFotos = prendas.reduce((s, p) => s + p.fotos.length, 0)
console.log(`\nCarpeta: ${raiz}`)
console.log(`Prendas: ${prendas.length} · Fotos: ${totalFotos} · Categorías: ${new Set(prendas.map((p) => p.categoria).filter(Boolean)).size}`)
if (tienda) console.log(`Tienda: ${tienda.nombreTienda ?? '(sin cambiar el nombre)'}`)
for (const p of prendas) {
  const det = [p.categoria, `$${p.precio.toLocaleString('es-CO')}`, p.tallas.join('/') || null, p.colores.join('/') || null, `${p.fotos.length} foto(s)`, `${p.stock} ud.`]
  console.log(`  · ${p.nombre} — ${det.filter(Boolean).join(' · ')}`)
}
if (avisos.length) console.log(`\nAvisos (${avisos.length}):\n${avisos.map((a) => `  ! ${a}`).join('\n')}`)
if (errores.length) fallar(`Hay ${errores.length} error(es) que corregir antes de importar:\n${errores.map((e) => `  - ${e}`).join('\n')}`)
if (PROBAR) {
  console.log('\n✔ Todo en orden. Modo prueba: no se escribió nada. Quita --probar para importar.\n')
  process.exit(0)
}

// ---------- escribir en la base de datos ----------
if (!process.env.DATABASE_URL) fallar('Falta DATABASE_URL (la dirección pública de la base de datos de Railway). Ver docs/CARGAR-CATALOGO.md')
for (const name of ['PRISMA_QUERY_ENGINE_LIBRARY', 'PRISMA_QUERY_ENGINE_BINARY']) {
  if (process.env[name] && !existsSync(process.env[name])) delete process.env[name]
}
const { PrismaClient } = await import('@prisma/client')
const sharp = (await import('sharp')).default
const prisma = new PrismaClient()

const cacheFotos = new Map() // hash del archivo → url (no subir dos veces la misma foto en esta corrida)

async function subirFoto(ref, { logo = false } = {}) {
  if (ref.url) return ref.url
  const original = readFileSync(ref.archivo)
  const hash = createHash('sha256').update(original).digest('hex') + (logo ? ':logo' : '')
  if (cacheFotos.has(hash)) return cacheFotos.get(hash)
  let data
  try {
    const img = sharp(original, { failOn: 'none' }).rotate()
    data = await (logo
      ? img.resize({ width: 800, height: 800, fit: 'inside', withoutEnlargement: true }).webp({ quality: 90 })
      : img.resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 })
    ).toBuffer()
  } catch (e) {
    throw new Error(`No pude leer la foto ${basename(ref.archivo)}: ${e.message}`)
  }
  const creada = await prisma.imagen.create({ data: { mimeType: 'image/webp', data }, select: { id: true } })
  const url = `/api/imagenes/${creada.id}`
  cacheFotos.set(hash, url)
  return url
}

/** Borra imágenes propias (/api/imagenes/…) que ya no use ningún producto, categoría ni la configuración. */
async function borrarImagenesHuerfanas(urls) {
  const ids = urls.map((u) => u?.match(/^\/api\/imagenes\/([\w-]+)$/)?.[1]).filter(Boolean)
  for (const id of ids) {
    const url = `/api/imagenes/${id}`
    const [enProductos, enCategorias, enConfig] = await Promise.all([
      prisma.producto.count({ where: { imagenes: { has: url } } }),
      prisma.categoria.count({ where: { imagen: url } }),
      prisma.configuracion.count({
        where: { OR: [{ logo: url }, { heroImagen: url }, { editorialImagen: url }] },
      }),
    ])
    if (!enProductos && !enCategorias && !enConfig) await prisma.imagen.deleteMany({ where: { id } })
  }
}

async function slugLibre(base, excluirId) {
  const raizSlug = slugify(base) || 'producto'
  let slug = raizSlug
  for (let i = 2; ; i++) {
    const existe = await prisma.producto.findUnique({ where: { slug }, select: { id: true } })
    if (!existe || existe.id === excluirId) return slug
    slug = `${raizSlug}-${i}`
  }
}

try {
  await prisma.configuracion.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } })
  const configAntes = await prisma.configuracion.findUnique({ where: { id: 1 } })

  // 1) Quitar el catálogo de muestra
  if (!CONSERVAR_DEMO) {
    const { count } = await prisma.producto.deleteMany({ where: { sku: { startsWith: 'DEMO-' } } })
    if (count) console.log(`\nSe quitaron ${count} productos de muestra.`)
    await prisma.configuracion.update({
      where: { id: 1 },
      data: {
        demoCargado: true,
        heroImagen: configAntes.heroImagen?.startsWith('/demo/') ? null : configAntes.heroImagen,
        editorialImagen: configAntes.editorialImagen?.startsWith('/demo/') ? null : configAntes.editorialImagen,
      },
    })
  }

  // 2) Datos de la tienda
  if (tienda) {
    const permitidos = [
      'nombreTienda', 'eslogan', 'anuncio', 'colorMarca', 'heroTitulo', 'heroSubtitulo', 'editorialTitulo', 'editorialTexto',
      'whatsapp', 'email', 'telefono', 'direccion', 'ciudad', 'horario', 'instagram', 'facebook', 'tiktok',
      'zonaEnvio', 'tiempoEntrega', 'ciudadesEnvio', 'costoEnvio', 'envioGratisDesde', 'infoTransferencia',
      'pagoWhatsapp', 'pagoContraentrega', 'pagoTransferencia',
    ]
    const data = {}
    for (const k of permitidos) if (tienda[k] !== undefined) data[k] = tienda[k]
    if (data.costoEnvio !== undefined) data.costoEnvio = precio(data.costoEnvio) ?? 0
    if (data.envioGratisDesde !== undefined) data.envioGratisDesde = precio(data.envioGratisDesde)
    if (data.ciudadesEnvio !== undefined) data.ciudadesEnvio = lista(data.ciudadesEnvio)
    const anteriores = []
    for (const k of camposFotoTienda) {
      if (!tienda[k]) continue
      anteriores.push(configAntes[k])
      data[k] = await subirFoto(buscarFoto(tienda[k]), { logo: k === 'logo' })
    }
    await prisma.configuracion.update({ where: { id: 1 }, data })
    await borrarImagenesHuerfanas(anteriores)
    console.log('✔ Datos de la tienda actualizados')
  }

  // 3) Categorías (en el orden en que aparecen)
  const ordenCategorias = []
  for (const c of tienda?.categorias ?? []) ordenCategorias.push(typeof c === 'string' ? { nombre: c } : c)
  for (const p of prendas) {
    if (p.categoria && !ordenCategorias.some((c) => slugify(c.nombre) === slugify(p.categoria))) ordenCategorias.push({ nombre: p.categoria })
  }
  const idCategoria = new Map()
  for (const [i, c] of ordenCategorias.entries()) {
    const slug = slugify(c.nombre)
    const imagen = c.imagen ? await subirFoto(buscarFoto(c.imagen)) : undefined
    const cat = await prisma.categoria.upsert({
      where: { slug },
      update: { nombre: c.nombre, orden: i + 1, activo: true, ...(c.descripcion ? { descripcion: c.descripcion } : {}), ...(imagen ? { imagen } : {}) },
      create: { nombre: c.nombre, slug, orden: i + 1, descripcion: c.descripcion ?? null, imagen: imagen ?? null },
    })
    idCategoria.set(slug, cat.id)
  }

  // 4) Prendas
  const tocadas = new Set()
  let creadas = 0
  let actualizadas = 0
  for (const p of prendas) {
    const existente =
      (p.referencia && (await prisma.producto.findFirst({ where: { sku: { equals: p.referencia, mode: 'insensitive' } } }))) ||
      (await prisma.producto.findFirst({ where: { slug: slugify(p.nombre) } }))

    const imagenes = []
    for (const f of p.fotos) imagenes.push(await subirFoto(f))

    const data = {
      nombre: p.nombre,
      slug: await slugLibre(p.nombre, existente?.id),
      descripcion: p.descripcion,
      precio: p.precio,
      precioAnterior: p.precioAnterior,
      sku: p.referencia,
      categoriaId: p.categoria ? idCategoria.get(slugify(p.categoria)) ?? null : null,
      imagenes,
      tallas: p.tallas,
      colores: p.colores,
      stock: p.stock,
      destacado: p.destacado,
      activo: p.activo,
    }

    const producto = await prisma.$transaction(async (tx) => {
      const prod = existente
        ? await tx.producto.update({ where: { id: existente.id }, data })
        : await tx.producto.create({ data })
      const claveV = (v) => `${v.talla}|${v.color}`
      const nuevas = new Set(p.variantes.map(claveV))
      const actuales = await tx.variante.findMany({ where: { productoId: prod.id } })
      const sobran = actuales.filter((v) => !nuevas.has(claveV(v))).map((v) => v.id)
      if (sobran.length) await tx.variante.deleteMany({ where: { id: { in: sobran } } })
      for (const v of p.variantes) {
        await tx.variante.upsert({
          where: { productoId_talla_color: { productoId: prod.id, talla: v.talla, color: v.color } },
          update: { stock: v.stock },
          create: { productoId: prod.id, ...v },
        })
      }
      return prod
    })
    tocadas.add(producto.id)
    if (existente) {
      actualizadas++
      await borrarImagenesHuerfanas(existente.imagenes.filter((u) => !imagenes.includes(u)))
    } else creadas++
    process.stdout.write(`  ✔ ${p.nombre}\n`)
  }

  // 5) Limpieza
  if (OCULTAR_FALTANTES) {
    const { count } = await prisma.producto.updateMany({ where: { id: { notIn: Array.from(tocadas) }, activo: true }, data: { activo: false } })
    if (count) console.log(`Se ocultaron ${count} prendas que no venían en el archivo.`)
  }
  // Categorías de ejemplo que quedaron vacías (Mujer, Hombre, Accesorios) se eliminan
  const usadas = new Set(ordenCategorias.map((c) => slugify(c.nombre)))
  const vacias = await prisma.categoria.findMany({
    where: { slug: { in: ['mujer', 'hombre', 'accesorios'] }, productos: { none: {} } },
    select: { id: true, slug: true },
  })
  const borrar = vacias.filter((c) => !usadas.has(c.slug)).map((c) => c.id)
  if (borrar.length) await prisma.categoria.deleteMany({ where: { id: { in: borrar } } })

  console.log(`\n✔ Listo: ${creadas} prendas nuevas, ${actualizadas} actualizadas, ${cacheFotos.size} fotos optimizadas.\n`)
} catch (e) {
  console.error(`\n✖ La importación se detuvo: ${e.message}\n`)
  process.exitCode = 1
} finally {
  await prisma.$disconnect()
}
