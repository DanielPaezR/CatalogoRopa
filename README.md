# Catálogo de Ropa · Tienda online

Tienda de ropa para Colombia (precios en COP) con catálogo, carrito, pedidos por WhatsApp y panel de administración.

Cada cliente tiene **su propia tienda** (un proyecto de Railway con su base de datos), con su nombre, logo, color de marca, WhatsApp y zona de envíos.

## Guías

| Para | Guía |
| --- | --- |
| Montar la tienda de un cliente nuevo y su vista previa | [docs/NUEVO-CLIENTE.md](docs/NUEVO-CLIENTE.md) |
| Cargar el catálogo (CSV o JSON + carpeta de fotos) | [docs/CARGAR-CATALOGO.md](docs/CARGAR-CATALOGO.md) |
| Conectar el dominio del cliente con HTTPS | [docs/DOMINIO-PROPIO.md](docs/DOMINIO-PROPIO.md) |
| Copias de seguridad, accesos y dependencias | [docs/SEGURIDAD-Y-COPIAS.md](docs/SEGURIDAD-Y-COPIAS.md) |
| Guía para el dueño de la tienda | [docs/GUIA-DEL-PANEL.md](docs/GUIA-DEL-PANEL.md) |

## Funcionalidades

**Tienda**
- Inicio con portada configurable, categorías, destacados, ofertas y novedades.
- Catálogo con búsqueda, filtros (categoría, talla, ofertas, disponibles, rango de precio), orden y paginación.
- Ficha de producto con galería, selección de talla/color con stock por combinación y botón "Preguntar por WhatsApp".
- Carrito persistente (cajón lateral + página), con barra de "envío gratis" y sincronización de precio/stock.
- Checkout sin registro: pago en línea con **Wompi** (tarjeta, PSE, Nequi, botón Bancolombia), WhatsApp, contra entrega y transferencia.
- Página de pedido con seguimiento de estado y mensaje de WhatsApp prellenado con el detalle de la compra.

**Panel (`/admin`)**
- Resumen: ventas del mes, gráfico de 6 meses, más vendidos, pedidos recientes, stock bajo.
- Productos: crear/editar con subida de fotos (se optimizan y se guardan en la base de datos), precio anterior (descuento), tallas × colores con unidades por combinación, visible/destacado.
- Categorías con imagen y orden.
- Pedidos: filtros por estado, búsqueda, cambio de estado (cancelar devuelve el stock), marcar pagado, escribir al cliente por WhatsApp.
- Configuración: nombre, logo, color de marca, anuncio, portada, contacto y redes, zona y tiempo de entrega, municipios permitidos, costo de envío y envío gratis, métodos de pago, datos de transferencia, cambio de correo/contraseña.
- Botón "Marcar agotado" en la lista de productos; lista en tarjetas en el celular.

El inventario se descuenta al crear el pedido (de forma atómica, sin sobreventa) y se repone si el pedido se cancela.

## Despliegue en Railway

1. Servicio desde este repositorio (usa el `Dockerfile`) + plugin **PostgreSQL**.
2. Variables:
   - `DATABASE_URL` → referencia a la del Postgres (`${{Postgres.DATABASE_URL}}`).
   - `NEXTAUTH_SECRET` → recomendado (`openssl rand -base64 32`). Si falta se deriva uno automáticamente.
   - `ADMIN_EMAIL` / `ADMIN_PASSWORD` → administrador inicial. En producción, si falta `ADMIN_PASSWORD` se genera una aleatoria y se muestra una vez en los logs.
   - `SEED_DEMO=0` → para tiendas de clientes (no carga el catálogo de muestra).
   - `NOINDEX=1` → opcional, para que Google no indexe la tienda en un dominio de prueba (la dirección `*.up.railway.app` ya va sin indexar).
   - `WOMPI_PUBLIC_KEY`, `WOMPI_INTEGRITY_SECRET`, `WOMPI_EVENTS_SECRET` → habilitan el pago en línea (ver abajo).
3. Al arrancar, `scripts/start.sh` sincroniza el esquema (`prisma db push`), crea admin/configuración/categorías base si faltan y lanza el servidor. Healthcheck: `/api/health`.

### Pagos con Wompi

1. Crea la cuenta del comercio en [comercios.wompi.co](https://comercios.wompi.co) y entra a **Desarrolladores**.
2. Copia a las variables de Railway: llave pública (`WOMPI_PUBLIC_KEY`), secreto de integridad (`WOMPI_INTEGRITY_SECRET`) y secreto de eventos (`WOMPI_EVENTS_SECRET`). Empieza con las de **pruebas** (`pub_test_…`); el panel mostrará "Modo pruebas".
3. En Wompi → Desarrolladores, pega como **URL de eventos**: `https://TU-DOMINIO/api/wompi/eventos` (el panel la muestra en Configuración).
4. Cuando todo funcione, cambia las tres variables por las de producción (`pub_prod_…`).

Flujo: el cliente confirma el pedido → se reservan las prendas → paga en el checkout de Wompi → vuelve a la página de su pedido, donde el pago se verifica contra el API de Wompi; los pagos que se confirman después (PSE) llegan por la URL de eventos (firma verificada). Los pedidos sin pago en 2 horas se cancelan y el stock se libera.

### Catálogo de muestra

En el primer arranque, si la tienda no tiene productos, se cargan 13 productos de ejemplo (referencia `DEMO-…`, imágenes en `public/demo/`) junto con una portada y una imagen editorial, para ver la tienda completa desde el primer día. Se borran con un clic en **Panel → Configuración → Productos de muestra** y no vuelven a cargarse. Para desactivarlo por completo, define `SEED_DEMO=0`.

> **Importante:** tras el primer despliegue entra a `/admin/configuracion` y cambia la contraseña del administrador y el número de WhatsApp.

## Desarrollo local

```bash
docker compose up -d          # PostgreSQL local
cp .env.example .env
npm install
npm run db:push && npm run db:seed
npm run dev                   # http://localhost:3000
```

Comprobaciones:

```bash
npm run typecheck             # TypeScript
npm run lint                  # ESLint
npm run test:e2e              # prueba de punta a punta en celular contra una tienda local (BASE_URL, ADMIN_EMAIL, ADMIN_PASSWORD)
```

Stack: Next.js 16 (App Router) · React 19 · Prisma 5 + PostgreSQL · NextAuth (credenciales) · Tailwind CSS · Wompi.
