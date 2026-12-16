# Conectar el dominio propio del cliente (con HTTPS)

El dominio **sigue siendo del cliente**: queda registrado a su nombre, donde lo compró. Solo se agregan unos registros DNS que apuntan a su tienda en Railway. Railway emite el certificado HTTPS (candado) solo y lo renueva solo.

Ejemplo con `fresh1991.com`; cambia por el dominio real.

## 1. Agregar el dominio en Railway

En el servicio de la tienda → **Settings → Networking → Custom Domain**, agrega **dos** dominios:

1. `fresh1991.com` (el dominio raíz)
2. `www.fresh1991.com`

Cada uno necesita su propia entrada en Railway: si solo agregas uno, el otro no tendrá certificado. Para cada dominio Railway muestra **dos registros**: un destino (del tipo `xxxxxxxx.up.railway.app`) y un TXT de verificación que empieza por `railway-verify=`. Copia los valores tal cual: son distintos para cada tienda.

## 2. Registros que el cliente debe poner en su proveedor de dominio

| Tipo | Nombre / Host | Valor | Para |
| --- | --- | --- | --- |
| `CNAME` | `www` | el destino que da Railway para `www.fresh1991.com` | www |
| `TXT` | `_railway-verify.www` | `railway-verify=…` (el de `www`) | verificar www |
| `ALIAS` o `ANAME` (o `CNAME` si el proveedor hace *CNAME flattening*) | `@` | el destino que da Railway para `fresh1991.com` | dominio raíz |
| `TXT` | `_railway-verify` | `railway-verify=…` (el del dominio raíz) | verificar el raíz |

Notas importantes:

- **Railway no da una IP fija**, así que no sirve un registro `A`. Si había registros `A` o `CNAME` viejos en `@` o `www` (del hosting anterior que hackearon), **hay que borrarlos**.
- Algunos paneles agregan el dominio solo: si al escribir `_railway-verify.www` el panel muestra `_railway-verify.www.fresh1991.com.fresh1991.com`, escribe solo `_railway-verify.www`.
- Copia los valores exactamente como los muestra Railway (en su panel, al lado de cada dominio).

### Si el proveedor no tiene ALIAS / ANAME para el dominio raíz

Hay proveedores que no lo permiten. Hay dos salidas:

1. **Recomendada, gratis:** pasar el DNS a Cloudflare. Se crea una cuenta gratis en Cloudflare a nombre del cliente, se agrega el dominio y, en el proveedor donde lo compró, se cambian los *nameservers* por los dos que indica Cloudflare. El dominio sigue registrado donde está; solo cambia quién responde el DNS. En Cloudflare se ponen los mismos registros de arriba (Cloudflare acepta `CNAME` en `@` porque hace *flattening*) con la nube en **gris (DNS only)**: si se deja en naranja (proxy), Railway no puede verificar ni emitir el certificado.
2. **Rápida:** usar solo `www.fresh1991.com` en Railway y, en el proveedor, activar la **redirección** (*forwarding*) de `fresh1991.com` a `https://www.fresh1991.com`.

## 3. Esperar la verificación

En Railway, cada dominio pasa de "Waiting for DNS update" a verificado, normalmente en minutos (puede tardar hasta unas horas por la caché del DNS). Cuando aparece verificado, el HTTPS queda activo solo.

Comprobar:

- `https://fresh1991.com` y `https://www.fresh1991.com` abren la tienda con candado.
- `https://fresh1991.com/robots.txt` dice `Allow: /`. Con el dominio propio, la tienda **sí** se deja indexar en Google; la dirección `.up.railway.app` sigue sin indexarse.

## 4. Ajustes finales en Railway

En el servicio de la tienda → **Variables**:

| Variable | Valor |
| --- | --- |
| `NEXTAUTH_URL` | `https://fresh1991.com` (sin barra al final) |
| `NEXT_PUBLIC_URL` | `https://fresh1991.com` |

Así los enlaces que comparte la tienda (los de WhatsApp, por ejemplo) y el inicio y cierre de sesión del panel usan el dominio propio.

## Recordatorio

El dominio de Fresh1991 vence en **mayo de 2027**. Si no se renueva, la tienda deja de abrir en ese dominio (sigue viva en la dirección de Railway). Conviene que el cliente active la renovación automática donde lo compró.
