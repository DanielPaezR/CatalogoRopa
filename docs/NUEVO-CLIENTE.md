# Montar la tienda de un cliente nuevo

Cada cliente tiene **su propia tienda**: un proyecto aparte en Railway con su propia base de datos. Así los datos, las fotos y el acceso de cada negocio quedan separados: si algo le pasa a una tienda, las demás no se enteran.

Tiempo aproximado: 20 minutos para montar la tienda y 10 para cargar el catálogo.

## 1. Crear el proyecto en Railway

1. En Railway: **New Project → Deploy from GitHub repo → CatalogoRopa**.
2. En el servicio que se creó: **Settings → Source → Branch**. Elige la rama de trabajo (`claude/busy-einstein-7la7ou`) mientras los cambios no estén en `main`. Cuando se aprueben y se pasen a `main`, cámbiala a `main`.
3. En el mismo proyecto: **+ New → Database → Add PostgreSQL**.
4. Ponle al servicio el nombre del cliente (por ejemplo `fresh1991`): la dirección temporal se arma con ese nombre.

## 2. Variables del servicio de la tienda

En el servicio de la tienda → **Variables**:

| Variable | Valor | Para qué |
| --- | --- | --- |
| `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` | Conecta la tienda con su base de datos (red interna de Railway) |
| `NEXTAUTH_SECRET` | 32 caracteres al azar (`openssl rand -base64 32`, o un generador de contraseñas) | Firma las sesiones del panel |
| `ADMIN_EMAIL` | el correo del dueño | Usuario del panel |
| `ADMIN_PASSWORD` | una contraseña larga y temporal (12+ caracteres) | Primera entrada; el dueño la cambia en el panel |
| `SEED_DEMO` | `0` | Que no cargue el catálogo de muestra |

Si no pones `ADMIN_PASSWORD`, la tienda genera una contraseña aleatoria y la muestra **una sola vez** en los logs del primer despliegue (busca `Contraseña inicial del panel`).

## 3. Dirección temporal para la vista previa

En el servicio de la tienda → **Settings → Networking → Generate Domain**. Railway da una dirección del tipo `https://fresh1991-production.up.railway.app`.

Esa dirección **no la indexa Google**: la tienda lo detecta sola y responde con `noindex` (cabecera `X-Robots-Tag`, etiqueta `<meta name="robots">` y `robots.txt` cerrado). Se la puedes mandar al cliente por WhatsApp sin problema.

Comprobar que la tienda está arriba: `https://<la-dirección>/api/health` debe responder `{"status":"ok","db":"ok"}`.

## 4. Cargar el catálogo

Sigue [CARGAR-CATALOGO.md](CARGAR-CATALOGO.md). Para eso necesitas la dirección **pública** de la base de datos: en el servicio **Postgres → Variables → `DATABASE_PUBLIC_URL`** (cópiala; no la compartas por chat).

## 5. Revisar la vista previa

1. Abre la dirección temporal en el celular: portada, catálogo, una prenda, añadir a la bolsa, finalizar compra.
2. Haz un pedido de prueba con "Acordar por WhatsApp" y confirma que el mensaje llega al WhatsApp del cliente.
3. Entra a `/admin` con `ADMIN_EMAIL` y `ADMIN_PASSWORD`, y borra el pedido de prueba si quieres (Pedidos → Cancelado).
4. Mándale la dirección al cliente.

## 6. Antes de entregar

- Dominio propio: [DOMINIO-PROPIO.md](DOMINIO-PROPIO.md).
- Copias de seguridad y accesos: [SEGURIDAD-Y-COPIAS.md](SEGURIDAD-Y-COPIAS.md).
- Guía para el dueño: [GUIA-DEL-PANEL.md](GUIA-DEL-PANEL.md).
