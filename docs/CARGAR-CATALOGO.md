# Cargar el catálogo de un cliente

El importador toma una carpeta con los datos del cliente y arma la tienda: marca, logo, color, WhatsApp, envíos, categorías, prendas con tallas, colores, unidades y fotos. Las fotos se optimizan solas (máximo 1600 px, formato WebP) y se guardan en la base de datos de la tienda.

Se puede correr las veces que quieras: si una prenda ya existe (misma **referencia**, o mismo nombre si no tiene referencia) se **actualiza**, no se duplica.

## Paso a paso

### 1. Prepara la carpeta

Copia `catalogo/ejemplo` y cámbiale el nombre (por ejemplo `catalogo/fresh1991`). Las carpetas de clientes dentro de `catalogo/` **no se suben a git**; solo el ejemplo.

```
catalogo/fresh1991/
├── tienda.json       datos de la marca
├── productos.csv     una fila por prenda (se abre en Excel o Google Sheets)
└── fotos/            todas las fotos, el logo y la foto de portada
```

### 2. Llena `tienda.json`

Todos los campos son opcionales; lo que no pongas queda como está.

| Campo | Ejemplo | Qué es |
| --- | --- | --- |
| `nombreTienda` | `"Fresh1991"` | Nombre de la marca |
| `eslogan` | `"Ropa urbana de Medellín"` | Frase corta (sale en Google y en el pie) |
| `anuncio` | `"Domicilios en todo el Valle de Aburrá"` | Barra de arriba |
| `logo` | `"logo.png"` | Archivo en `fotos/` (PNG con fondo transparente, ideal) |
| `colorMarca` | `"#111111"` | Color de botones y barra de anuncio |
| `heroTitulo`, `heroSubtitulo` | | Textos de la portada |
| `heroImagen` | `"portada.jpg"` | Foto grande de la portada (horizontal) |
| `whatsapp` | `"3001234567"` | **A este número llegan los pedidos** |
| `instagram`, `tiktok`, `facebook` | `"@fresh1991"` | Redes |
| `zonaEnvio` | `"el Valle de Aburrá"` | Se muestra como "Envíos a …" |
| `tiempoEntrega` | `"24 a 48 horas hábiles"` | |
| `ciudadesEnvio` | `["Medellín", "Bello", …]` | Si la pones, al comprar solo se puede elegir uno de esos municipios |
| `costoEnvio`, `envioGratisDesde` | `10000`, `250000` | En pesos |
| `pagoWhatsapp`, `pagoContraentrega`, `pagoTransferencia` | `true` / `false` | Métodos de pago que se muestran |
| `categorias` | `["Camisetas", "Pantalones"]` | Orden del menú (opcional) |

### 3. Llena `productos.csv`

Ábrelo en Excel o Google Sheets. Excel en español guarda con punto y coma: el importador lo reconoce solo. Una fila por prenda:

| Columna | Obligatoria | Ejemplo | Notas |
| --- | --- | --- | --- |
| `referencia` | recomendada | `FR-001` | Código único. Permite actualizar la prenda después |
| `nombre` | sí | `Camiseta oversize negra` | |
| `categoria` | | `Camisetas` | Se crea si no existe |
| `precio` | sí | `59900` o `59.900` | En pesos, sin decimales |
| `precio_antes` | | `79900` | Si es mayor que el precio, se muestra el descuento |
| `tallas` | | `S\|M\|L\|XL` | Separadas por `\|` |
| `colores` | | `Negro\|Blanco` | Separados por `\|` |
| `unidades` | | `10` | Unidades de **cada** talla/color. También: `agotado`, o por talla `S:2\|M:0\|L:5` (con color: `M/Negro:3`). Vacío = 10 |
| `fotos` | | `FR-001-1.jpg\|FR-001-2.jpg` | Archivos de `fotos/`; la primera es la principal. Si la dejas vacía se usan las fotos cuyo nombre empieza por la referencia (`FR-001-…`) |
| `descripcion` | | `Algodón 100 %` | Si lleva comas, va entre comillas |
| `destacado` | | `si` | Sale en "Favoritos de la casa" |
| `visible` | | `si` | `no` = queda oculta |

Consejo para las fotos: verticales (3:4), con buena luz, y nombradas con la referencia (`FR-001-1.jpg`, `FR-001-2.jpg`…). Así no tienes que escribirlas en el CSV.

### 4. Revisa sin escribir nada

Desde la carpeta del proyecto (con `npm install` hecho una vez):

```bash
npm run importar -- catalogo/fresh1991 --probar
```

Te muestra cada prenda con su precio, tallas, colores, fotos y unidades, y te avisa si falta una foto o un precio. Corrige hasta que diga **✔ Todo en orden**.

### 5. Importa

Copia la dirección pública de la base de datos en Railway (**Postgres → Variables → `DATABASE_PUBLIC_URL`**) y corre, en Mac o Linux:

```bash
DATABASE_URL="postgresql://…" npm run importar -- catalogo/fresh1991
```

En Windows (PowerShell):

```powershell
$env:DATABASE_URL="postgresql://…"; npm run importar -- catalogo/fresh1991
```

Al terminar dice cuántas prendas se crearon o actualizaron. Abre la dirección de la tienda y revisa.

### Qué más hace el importador

- Quita el catálogo de muestra (productos `DEMO-…`) y las categorías de ejemplo vacías (Mujer, Hombre, Accesorios). Si quieres conservarlos: `--conservar-demo`.
- Al actualizar una prenda borra sus fotos viejas que ya no usa nadie.
- `--ocultar-faltantes` oculta las prendas que están en la tienda pero no vienen en el archivo (útil cuando el cliente te manda la lista completa de nuevo).

## Después

Los cambios del día a día (un precio, una prenda nueva, algo agotado) los hace el dueño desde el panel: ver [GUIA-DEL-PANEL.md](GUIA-DEL-PANEL.md).
