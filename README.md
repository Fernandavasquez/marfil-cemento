# Marfil Cemento

Aplicación web para la compra, venta e inventario de productos de cemento y materiales de construcción.

| Capa          | Tecnología                         | Puerto local |
|---------------|------------------------------------|--------------|
| Frontend      | Next.js 16 (App Router, Tailwind)  | 3000         |
| Backend (API) | NestJS 12 + TypeORM                | 3001         |
| Base de datos | PostgreSQL 17                      | 5434         |

## Estructura

```
marfil-cemento/
├── backend/             # API NestJS (prefijo /api)
├── frontend/            # Next.js
├── postman/             # Colección de Postman
├── docker-compose.yml
└── .env.example
```

## Levantar todo con Docker

```bash
cp .env.example .env   # completa JWT_SECRET y ADMIN_PASSWORD
docker compose up -d --build
```

Al arrancar por primera vez, el backend crea el usuario administrador con `ADMIN_EMAIL` / `ADMIN_PASSWORD` (solo si no hay usuarios).

- Frontend: http://localhost:3000
- API: http://localhost:3001/api/health
- Postgres: `localhost:5434` (usuario/clave/base definidos en `.env`)

Detener: `docker compose down`. Borrar también los datos: `docker compose down -v`.

## Desarrollo local (sin contenedor para la app)

```bash
docker compose up -d db          # solo la base de datos

cd backend
cp .env.example .env
npm run start:dev                 # http://localhost:3001/api

cd ../frontend
npm run dev                       # http://localhost:3000
```

## Notas de entrada

Registran los pedidos hechos a Cementos Progreso: número de pedido, **fecha del pedido** (no futura), lugar de entrega, **una o varias materias primas** (cada una con cantidad, precio c/u y subtotal) y forma de pago (**Abasto** o **Nota de crédito**, con banco, cuenta y autorización). Al elegir el banco se propone su número de cuenta. El total de un pedido por nota de crédito se resta del saldo del banco al registrarlo; el de **abasto**, hasta que se paga su factura en **Pagos de abasto** (vence a los días de gracia de la fecha de la factura: 15 por omisión; pasado el vencimiento se propone un interés del 9% anual por día de atraso, que se puede corregir). El historial de cada banco se ve por día, con saldo inicial, lo que entró, lo que salió y subtotal. Los subtotales y el total del pedido los calcula el sistema; una materia prima no puede repetirse en el mismo pedido. **No modifican el inventario.** Flujo: **Pendiente → Liberado (por facturar) → Facturado**; en el menú **Facturas de compra** se anota la factura de cada pedido liberado. El listado acepta `?facturado=si|no`.

1. La secretaria registra la nota; el pedido queda **pendiente**.
2. Cuando el piloto lo recoge, el administrador busca el número de pedido en el menú **Liberar pedidos** y lo **libera** anotando **piloto, placa y destino** (los tres son obligatorios; también se guarda la fecha y quién lo liberó). Desde ahí también puede eliminar una nota pendiente.
3. Un pedido liberado ya no se puede editar ni eliminar.

Los montos están en quetzales (GTQ).

## Inicio de sesión

- `POST /api/auth/login` devuelve un token JWT y además lo guarda en la cookie HttpOnly `marfil_token`, que es la que usa el frontend.
- Clientes como Postman envían el token en `Authorization: Bearer <token>`.
- Todas las rutas exigen sesión, salvo `/api/health`, login y logout.
- Roles: `admin`, `secretaria`, `vendedor`, `bodeguero` y `caja`. Solo `admin` gestiona usuarios; admin y secretaria gestionan la materia prima y las categorías; todos las consultan.
- Al arrancar con la tabla vacía se crean las categorías Cemento, Arena, Piedrín, Block, Hierro, Cal y Otros.
- Cada usuario cambia su contraseña en **Mi cuenta** (frontend) o con `PATCH /api/auth/password`.
- El login permite 5 intentos por minuto por IP.
- La sesión dura `JWT_TTL` (8 h por defecto); al vencer hay que volver a ingresar.

## Endpoints

| Método | Ruta                  | Descripción         |
|--------|-----------------------|---------------------|
| GET    | `/api/health`         | Estado del servicio (público) |
| POST   | `/api/auth/login`     | Iniciar sesión (público) |
| POST   | `/api/auth/logout`    | Cerrar sesión (público) |
| GET    | `/api/auth/perfil`    | Usuario con sesión iniciada |
| PATCH  | `/api/auth/password`  | Cambiar la propia contraseña (`passwordActual`, `passwordNueva`) |
| GET    | `/api/usuarios`       | Listar usuarios (admin) |
| POST   | `/api/usuarios`       | Crear usuario (admin) |
| PATCH  | `/api/usuarios/:id`   | Editar nombre, correo, rol, contraseña (opcional) o estado; nadie cambia su propio rol ni se desactiva, y siempre queda un admin activo (admin) |
| DELETE | `/api/usuarios/:id`   | Eliminar usuario sin pedidos; no a sí mismo ni al último admin (admin) |
| GET    | `/api/notas-entrada?estado=pendiente&formaPago=abasto&numeroPedido=0112` | Listar pedidos con filtros opcionales (todos menos vendedor) |
| POST   | `/api/notas-entrada`  | Registrar nota de entrada (secretaria, admin) |
| PATCH  | `/api/notas-entrada/:id` | Corregir una nota pendiente (secretaria, admin) |
| POST   | `/api/notas-entrada/:id/liberar` | Liberar pedido `{ piloto, placa, destino }`: el piloto ya lo recogió; su materia prima se suma a la existencia (admin) |
| POST   | `/api/notas-entrada/:id/facturar` | Marcar un pedido liberado como facturado: número, SAP (opcional) y fecha de factura; en abasto también los días de gracia (admin, secretaria) |
| POST   | `/api/notas-entrada/:id/pago` | Pagar la factura de un abasto: fecha, banco, interés y referencia opcionales; ahí baja el saldo del banco (admin, secretaria) |
| POST   | `/api/notas-entrada/:id/pago/anular` | Quitar un pago registrado por error, con su motivo (admin) |
| PATCH  | `/api/notas-entrada/:id/dias-gracia` | Cambiar los días de gracia de un abasto sin pagar (admin, secretaria) |
| DELETE | `/api/notas-entrada/:id/factura`  | Quitar la factura marcada por error (admin) |
| DELETE | `/api/notas-entrada/:id` | Eliminar una nota pendiente (admin) |
| GET    | `/api/categorias`     | Listar categorías con su total de materia prima |
| POST   | `/api/categorias`     | Crear categoría (admin, secretaria) |
| PATCH  | `/api/categorias/:id` | Renombrar, editar o activar/desactivar (admin, secretaria) |
| DELETE | `/api/categorias/:id` | Eliminar una categoría sin materia prima (admin) |
| GET    | `/api/unidades`       | Listar unidades de medida, con cuánta materia prima usa cada una (todos los roles) |
| POST   | `/api/unidades`       | Crear unidad: `nombre` y `plural` opcional (si va vacío se arma solo: Saco → Sacos) (admin, secretaria) |
| PATCH  | `/api/unidades/:id`   | Renombrar, cambiar el plural o activar/desactivar; el cambio se ve en toda su materia prima (admin, secretaria) |
| DELETE | `/api/unidades/:id`   | Eliminar una unidad que ninguna materia prima usa (admin) |
| GET    | `/api/bancos`         | Listar bancos con su número de cuenta y su saldo (admin, secretaria, caja) |
| POST   | `/api/bancos`         | Agregar banco: nombre y número de cuenta (admin, secretaria) |
| GET    | `/api/bancos/:id/movimientos?desde=&hasta=` | Historial de cambios del saldo: pedidos pagados, cobros que entraron y lo anotado a mano (admin, secretaria, caja) |
| POST   | `/api/bancos/:id/movimientos` | Anotar el `saldo` de la cuenta, un `deposito` o un `retiro`, con su `documento` opcional (admin, secretaria) |
| POST   | `/api/bancos/:id/movimientos/:movimientoId/anular` | Anular lo anotado a mano, con su motivo (admin) |
| PATCH  | `/api/bancos/:id`     | Editar nombre o cuenta, o activar/desactivar (admin, secretaria) |
| DELETE | `/api/bancos/:id`     | Eliminar banco (admin) |
| GET    | `/api/clientes`       | Listar clientes (todos los roles) |
| POST   | `/api/clientes`       | Agregar cliente: nombre, NIT (solo números con K opcional, o C/F; no se repite salvo C/F), teléfono y dirección opcionales (admin, secretaria, vendedor, caja) |
| PATCH  | `/api/clientes/:id`   | Editar o activar/desactivar cliente (admin, secretaria, vendedor, caja) |
| DELETE | `/api/clientes/:id`   | Eliminar cliente sin salidas ni facturas (admin) |
| GET    | `/api/salidas`        | Listar salidas de bodega, cada una con las facturas vigentes que la cobran (`facturas`) y lo ya facturado de cada línea (`facturado`); filtros `desde`, `hasta` (AAAA-MM-DD), `clienteId` `facturada` (`si`: completas; `no`: les falta algo por facturar; `no-quiere`: el cliente no quiso factura; las dos últimas, sin las anuladas) y `estado` (vigente/anulada) (todos los roles) |
| POST   | `/api/salidas`        | Registrar salida: fecha, cliente y materia prima con cantidad y precio (opcional: si falta, el precio de venta) y `conFactura` (por omisión `true`; `false` si el cliente no quiere factura, y pide precio) y `formaPago` (opcional: `efectivo`, `cheque`, `deposito`, `transferencia` o `credito`; cómo paga) y `pago` (opcional: `monto`, `bancoId`, `referencia`; lo que paga ahora, todo o una parte: se guarda como cobro de la salida y, si lleva factura, pasa a ella al hacerla); el total lo calcula el backend; resta la existencia y no deja quedar en negativo (admin, bodeguero) |
| PATCH  | `/api/salidas/:id/factura` | Cambiar si el cliente quiere factura (`conFactura`): sin factura cuenta como venta y se cobra directamente; no se puede si ya está facturada o tiene cobros vigentes (admin, vendedor, caja) |
| POST   | `/api/salidas/:id/anular` | Anular con motivo una salida registrada por error: se conserva, devuelve la existencia y el kárdex anota la devolución; no se puede si ya está en una factura vigente o tiene cobros vigentes (admin) |
| GET    | `/api/inventario/movimientos` | Kárdex: compras (pedidos liberados), salidas y ajustes con la existencia resultante; filtros `productoId`, `tipo`, `notaId` (el kárdex de un pedido), `salidaId` (el de una salida), `desde`, `hasta` (todos los roles) |
| POST   | `/api/inventario/ajustes`     | Conteo físico: la existencia de esa `fecha` pasa a la contada (el día 1, al empezar el día: es el inventario inicial del mes) y se anota la diferencia; lo que se movió después sigue contando (admin) |
| GET    | `/api/inventario/existencia?productoId=&fecha=` | Cuánto había de una materia prima en una fecha y cuánto hay hoy (admin) |
| GET    | `/api/facturas`       | Listar facturas a clientes; filtros `desde`, `hasta`, `clienteId` y `estado` (vigente/anulada) (admin, secretaria, vendedor, caja) |
| POST   | `/api/facturas`       | Registrar factura: serie (opcional) y número sin repetir, fecha, cliente y materia prima con cantidad y precio; el total lo calcula el backend; `salidaIds` (opcional) liga las salidas que cobra, del mismo cliente; se pueden facturar por partes, sin pasar de lo que falta de cada materia prima; `aNombreDe` y `aNombreNit` (opcionales, van juntos y con `salidaIds`) si quien compró pide la factura a otro nombre o NIT: el cliente sigue siendo quien compró (admin, vendedor, caja) |
| GET    | `/api/facturas/estadisticas` | Para las gráficas del inicio: facturado y cobrado por mes (últimos 12 meses) y las 8 materias primas y clientes con más facturado (admin, secretaria, vendedor, caja) |
| GET    | `/api/facturas/resumen-clientes` | Por cliente y materia prima: despachado (salidas con factura) contra facturado (facturas vigentes) y lo que falta por facturar, en cantidad y en Q a precio de venta actual; filtros `desde`, `hasta`, `clienteId` (admin, secretaria, vendedor, caja) |
| POST   | `/api/facturas/:id/anular` | Anular con motivo: se conserva pero ya no cuenta como facturado ; no se puede si tiene cobros vigentes (admin) |
| GET    | `/api/cobros`         | Listar cobros (pagos y abonos); filtros `desde`, `hasta`, `clienteId`, `facturaId`, `salidaId` y `estado` (vigente/anulado) (admin, secretaria, vendedor, caja) |
| POST   | `/api/cobros`         | Registrar cobro a una factura (`facturaId`) o a una salida sin factura (`salidaId`), una de las dos: fecha, monto (hasta el saldo), forma (efectivo, deposito, transferencia, cheque), banco (depósito y transferencia), referencia y observaciones (admin, secretaria, caja) |
| GET    | `/api/cobros/cuentas-por-cobrar` | Saldos por cliente, de facturas y salidas sin factura (`tipo`), a una fecha de `corte` (por omisión hoy), con antigüedad 0-30, 31-60, 61-90 y más de 90 días (admin, secretaria, vendedor, caja) |
| GET    | `/api/cobros/estado-cuenta` | Estado de cuenta de un cliente (`clienteId`, `desde`, `hasta`): saldo anterior, facturas y salidas sin factura (cargos) y cobros (abonos) con saldo corrido, facturas pendientes con antigüedad y lo despachado sin facturar (admin, secretaria, vendedor, caja) |
| POST   | `/api/cobros/:id/anular` | Anular un cobro con motivo: el saldo de la factura vuelve a subir (admin) |
| GET    | `/api/cierres`        | Los últimos 12 meses con su cierre y cuántas salidas, facturas, cobros y ajustes tuvieron (admin) |
| POST   | `/api/cierres`        | Cerrar un mes que ya terminó (`mes` AAAA-MM, `nota` opcional): ya no se registran ni anulan salidas, facturas, cobros, ajustes ni restantes iniciales con fecha en él ni en los meses anteriores, y se guarda su control mensual tal como quedó (admin) |
| DELETE | `/api/cierres/:mes`   | Reabrir el último mes cerrado: sus números se vuelven a calcular (admin) |
| GET    | `/api/bitacora`       | Bitácora de cambios: quién registró, editó, liberó, anuló o borró qué y cuándo; filtros `desde`, `hasta`, `usuarioId`, `modulo` y `buscar` (hasta 1,000, lo más reciente primero) (admin) |
| GET    | `/api/control-mensual?mes=AAAA-MM` | Control mensual por categoría: inventario inicial, compras, total, ventas reales, inventario final, facturado, por sacar, restante del mes anterior y pendiente de facturación; y la valorización: inventario final y pendiente de facturación por su costo promedio (provisional: compras del mes, si no las anteriores, si no el precio de compra), con totales en Q (todos) |
| GET    | `/api/control-mensual/pendientes-iniciales` | Restantes iniciales de facturación fijados (todos) |
| PUT    | `/api/control-mensual/pendientes-iniciales` | Fijar o quitar el restante inicial de facturación desde un mes; luego se arrastra solo (admin) |
| GET    | `/api/productos`      | Listar materia prima |
| GET    | `/api/productos/:id`  | Obtener materia prima |
| POST   | `/api/productos`      | Crear materia prima; el código (MP-0001…) es automático y el stock empieza en 0 (admin, secretaria) |
| PATCH  | `/api/productos/minimos` | Guardar varios stocks mínimos a la vez: `{ minimos: [{ productoId, stockMinimo }] }` (admin, secretaria) |
| PATCH  | `/api/productos/:id`  | Editar o activar/desactivar materia prima (admin, secretaria) |
| DELETE | `/api/productos/:id`  | Eliminar materia prima sin notas (admin) |

## Postman

Importa `postman/marfil-cemento.postman_collection.json` en Postman, o córrela con Postman CLI:

```bash
postman collection run postman/marfil-cemento.postman_collection.json --env-var "adminPassword=<ADMIN_PASSWORD de tu .env>"
```

En la app de Postman, define `adminPassword` en un environment o en las variables de la colección. "Auth > Iniciar sesión" guarda el token y el resto de peticiones lo usan.

Si corres la colección varias veces seguidas, el límite de 5 logins por minuto responde 429: espera un minuto.

## Notas

- `DB_SYNC=true` hace que TypeORM cree las tablas a partir de las entidades. Es solo para desarrollo; antes de producción se cambiará por migraciones.

## Exportar a Excel y PDF

Materia prima, Categorías, Bancos, Consulta de pedidos, Liberar pedidos y Facturas de compra tienen un botón **Exportar** que descarga lo que se ve en pantalla (con sus filtros) como Excel o PDF. El archivo se arma en el navegador (ExcelJS y jsPDF).

- **Excel**: montos como números con formato Q, totales y autofiltro; en las notas, una fila por materia prima.
- **PDF**: hoja horizontal con encabezado, filtros usados, totales y número de página.
- **Logo**: si existe `frontend/public/logo.png` (o JPG con ese nombre), aparece en el encabezado de ambos. Los márgenes blancos se recortan solos. Después de cambiarlo, reconstruye el frontend: `docker compose up -d --build frontend`.
