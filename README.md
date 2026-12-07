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
cp .env.example .env
docker compose up -d --build
```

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

## Endpoints

| Método | Ruta                  | Descripción         |
|--------|-----------------------|---------------------|
| GET    | `/api/health`         | Estado del servicio |
| GET    | `/api/productos`      | Listar productos    |
| GET    | `/api/productos/:id`  | Obtener producto    |
| POST   | `/api/productos`      | Crear producto      |
| PATCH  | `/api/productos/:id`  | Actualizar producto |
| DELETE | `/api/productos/:id`  | Eliminar producto   |

## Postman

Importa `postman/marfil-cemento.postman_collection.json` en Postman, o córrela con Postman CLI:

```bash
postman collection run postman/marfil-cemento.postman_collection.json
```

## Notas

- `DB_SYNC=true` hace que TypeORM cree las tablas a partir de las entidades. Es solo para desarrollo; antes de producción se cambiará por migraciones.
