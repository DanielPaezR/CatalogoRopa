# Seguridad y copias de seguridad

Resumen de cómo se protege cada tienda y qué hay que activar a mano.

## Lo que ya trae la tienda

- **Una tienda por cliente**: proyecto y base de datos aparte en Railway. Un problema en una tienda no toca a las demás.
- **Acceso al panel solo para el dueño.** No hay registro de usuarios: solo existe la cuenta que se crea al montar la tienda.
  - Si no se define `ADMIN_PASSWORD`, la contraseña inicial es aleatoria y aparece una sola vez en los logs.
  - El dueño la cambia en **Panel → Configuración → Acceso al panel**: mínimo 10 caracteres, con letras y números.
  - Las contraseñas se guardan cifradas (bcrypt, costo 12); nadie puede leerlas, ni siquiera tú.
  - Tras **5 intentos fallidos en 15 minutos**, ese correo queda bloqueado 15 minutos desde esa conexión.
  - La sesión del panel dura 3 días.
- **Cabeceras de seguridad en todas las páginas**: HTTPS obligatorio (HSTS), la tienda no se puede incrustar en otros sitios y el navegador no adivina el tipo de archivo.
- **Fotos**: solo se aceptan JPG, PNG, WEBP, GIF y AVIF de hasta 4 MB (no SVG, que puede llevar código). Viven dentro de la base de datos, así que **la copia de la base incluye las fotos**.
- **Dependencias**: Next.js 16, React 19 y next-auth 4.24.15; `npm audit --omit=dev` = **0 vulnerabilidades** (diciembre de 2026). Dependabot revisa cada lunes y abre un pull request si sale una actualización.
- **Nada sensible en el código**: las claves van en variables de Railway; `.env` no se sube a git; las carpetas de catálogo de clientes tampoco.

## Copias automáticas de la base de datos (y de las fotos)

### Por qué no basta con Railway

Las copias automáticas de Railway solo existen en el **plan Pro**, guardan las diarias **6 días** y viven en el mismo volumen de la base: si el volumen se borra, se borran con él. Por eso hay una copia propia, fuera de Railway, en GitHub Actions.

### Cómo funciona

El flujo [`.github/workflows/copias-de-seguridad.yml`](../.github/workflows/copias-de-seguridad.yml) corre todos los días a las **3:17 a. m.** (hora de Colombia):

1. Saca una copia completa de la base de cada tienda (`pg_dump`), que incluye productos, pedidos, configuración y fotos.
2. La **cifra con AES-256** usando una clave que solo tú tienes.
3. La guarda en GitHub como artefacto por **7 días**, así siempre hay las 7 copias diarias más recientes.

### Qué tienes que hacer tú (una sola vez)

1. **Aprobar el paso a `main`.** GitHub solo ejecuta los flujos programados que están en la rama principal. Mientras esto siga solo en la rama de trabajo, no hay copias automáticas.
2. En GitHub → el repositorio → **Settings → Secrets and variables → Actions**:
   - Pestaña **Secrets → New repository secret**:
     - `CLAVE_COPIAS`: una frase larga (por ejemplo, 5 palabras al azar). **Guárdala en tu gestor de contraseñas**: sin ella, las copias no se pueden abrir.
     - `DB_FRESH1991`: la `DATABASE_PUBLIC_URL` del Postgres de Fresh1991 en Railway.
   - Pestaña **Variables → New repository variable**:
     - `CLIENTES_COPIAS` = `["FRESH1991"]`. Por cada tienda nueva: agrega su nombre a la lista y crea su secreto `DB_<NOMBRE>`.
3. Pruébalo: pestaña **Actions → Copias de seguridad → Run workflow**. Debe terminar en verde y dejar un archivo `copia-FRESH1991-…` en la sección *Artifacts*.

Espacio: una tienda con 100 prendas y 3 fotos cada una pesa unos 30 MB por copia, unos 210 MB por las 7. El plan gratis de GitHub da 500 MB para artefactos en repos privados; con varias tiendas grandes puede hacer falta un plan pago o guardar las copias en otro lado.

### Plan B: copia manual desde tu computador

Mientras no esté activa la copia automática, puedes sacar una a mano (necesitas Docker o PostgreSQL 17 instalado):

```bash
docker run --rm -e DATABASE_URL="postgresql://…" postgres:17-alpine \
  sh -c 'pg_dump --format=custom --no-owner --no-acl "$DATABASE_URL"' > fresh1991-$(date +%F).dump
```

Guarda ese archivo en un lugar privado: tiene los datos de los clientes de la tienda.

### Restaurar una copia

1. Descarga la copia: **Actions → la ejecución del día → Artifacts → copia-…**. Viene en un `.zip`; descomprímelo.
2. Restaura (pide la clave `CLAVE_COPIAS` y **reemplaza** el contenido actual de esa base):

   ```bash
   DATABASE_URL="postgresql://…" sh scripts/restaurar-copia.sh copia-FRESH1991-2026-12-20.dump.gpg
   ```

   Para no arriesgar la tienda en vivo, puedes restaurar primero en un Postgres nuevo (**+ New → Database** en Railway), revisar, y luego apuntar la tienda a esa base.

Este ciclo (copiar, cifrar, descifrar y restaurar) se probó con una tienda de prueba: la base restaurada quedó con los mismos productos, fotos, pedidos y configuración.

### Opción extra: copias de Railway

Si pasas a Railway Pro: en el servicio **Postgres → Backups**, activa la programación diaria. Es un respaldo adicional, no un reemplazo del de GitHub.

## Lista de seguridad al entregar una tienda

- [ ] `NEXTAUTH_SECRET` definido (32+ caracteres al azar).
- [ ] `ADMIN_PASSWORD` temporal entregada al dueño por un canal privado, y el dueño ya la cambió.
- [ ] `SEED_DEMO=0`.
- [ ] Copias: secreto `DB_<CLIENTE>` y nombre en `CLIENTES_COPIAS`, con una ejecución manual en verde.
- [ ] Tu cuenta de Railway y la de GitHub con verificación en dos pasos.
- [ ] El dueño tiene verificación en dos pasos en el correo con el que entra al panel.
