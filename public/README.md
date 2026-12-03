# RapidExpress - Evaluación Parcial 3 (Programación de Base de Datos)

Estudiante: Sonia Mariela Segovia Benitez

API con Express y MongoDB Atlas, variables de entorno (.env), 3 CRUD (clientes, repartidores, envíos),
5 búsquedas con filtros y un front-end en HTML y CSS. Se despliega con Docker en el puerto 8049.

## Endpoints

CRUD (GET, GET/:id, POST, PUT/:id, DELETE/:id):
`/api/clientes`, `/api/repartidores`, `/api/envios`

Búsquedas:
1. `GET /api/busquedas/envios?estado=&departamento=&costoMin=&costoMax=`
2. `GET /api/busquedas/repartidores-disponibles?disponible=&zona=`
3. `GET /api/busquedas/pagos-revision?estado=&montoMin=&montoMax=&metodo=`
4. `GET /api/busquedas/clientes-top?minEnvios=&limite=`
5. `GET /api/busquedas/repartidores-top?minEntregas=&limite=`

## Ejecutar

1. Copia `.env.example` a `.env` y pon tu usuario y contraseña de Atlas.
2. `npm run esquema` revisa que los nombres de campo de `config.js` coincidan con tu base.
3. `docker compose up -d --build` y abre `http://IP:8049`.
