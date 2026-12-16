// Inicializa la base de datos: usuario administrador, configuración y categorías base.
// Es idempotente: se ejecuta en cada arranque y solo crea lo que falte.
for (const name of ['PRISMA_QUERY_ENGINE_LIBRARY', 'PRISMA_QUERY_ENGINE_BINARY']) {
  if (process.env[name] && !require('fs').existsSync(process.env[name])) delete process.env[name]
}
const { PrismaClient } = require('@prisma/client')
const bcrypt = require('bcryptjs')
const { cargarDemo } = require('./demo')

const prisma = new PrismaClient()

async function main() {
  const email = (process.env.ADMIN_EMAIL || 'admin@tienda.com').toLowerCase().trim()
  // En producción nunca se usa una contraseña por defecto: si no se define ADMIN_PASSWORD,
  // se genera una aleatoria y se muestra UNA sola vez en los logs del primer arranque.
  const produccion = process.env.NODE_ENV === 'production'
  const generada = !process.env.ADMIN_PASSWORD && produccion
  const password =
    process.env.ADMIN_PASSWORD || (produccion ? require('crypto').randomBytes(12).toString('base64url') : 'admin123')

  const admins = await prisma.usuario.count({ where: { rol: 'ADMIN' } })
  if (admins === 0) {
    await prisma.usuario.upsert({
      where: { email },
      update: { rol: 'ADMIN', password: await bcrypt.hash(password, 12) },
      create: {
        email,
        nombre: 'Administrador',
        password: await bcrypt.hash(password, 12),
        rol: 'ADMIN',
      },
    })
    console.log(`[seed] Usuario administrador creado: ${email}`)
    if (generada) {
      console.log(`[seed] Contraseña inicial del panel: ${password}`)
      console.log('[seed] Cámbiala al entrar (Panel → Configuración → Acceso al panel).')
    } else if (produccion && password.length < 10) {
      console.warn('[seed] AVISO: ADMIN_PASSWORD es muy corta. Usa al menos 10 caracteres.')
    }
  }

  await prisma.configuracion.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } })

  const categorias = await prisma.categoria.count()
  if (categorias === 0) {
    const base = [
      { nombre: 'Mujer', slug: 'mujer', descripcion: 'Blusas, vestidos, jeans y más', orden: 1 },
      { nombre: 'Hombre', slug: 'hombre', descripcion: 'Camisas, camisetas, pantalones y más', orden: 2 },
      { nombre: 'Accesorios', slug: 'accesorios', descripcion: 'Gorras, bolsos, cinturones y más', orden: 3 },
    ]
    await prisma.categoria.createMany({ data: base })
    console.log('[seed] Categorías base creadas')
  }

  if (process.env.SEED_DEMO !== '0') await cargarDemo(prisma)
}

main()
  .catch((e) => {
    console.error('[seed] Error:', e)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
