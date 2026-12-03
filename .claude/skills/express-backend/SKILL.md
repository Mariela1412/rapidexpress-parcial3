---
name: express-backend
description: Aplica buenas prácticas de Express, Node.js y JavaScript en este proyecto. Úsala al crear rutas, controladores, middleware, validaciones, autenticación o integraciones con MongoDB.
---

# Express Backend

## Tecnologías
- Node.js y Express.
- JavaScript moderno, utilizando módulos compatibles con el proyecto.
- MongoDB y Mongoose si ya están instalados.
- No introducir TypeScript ni otros frameworks sin autorización.

## Arquitectura
- Separar rutas, controladores, servicios y acceso a datos cuando aporte claridad.
- Mantener la lógica de negocio fuera de las rutas.
- Reutilizar middleware.
- Evitar duplicar código.

## Seguridad
- Validar y sanitizar los datos recibidos.
- Utilizar variables de entorno para secretos y credenciales.
- No devolver contraseñas, tokens ni información sensible.
- Manejar errores sin exponer detalles internos.
- Aplicar autenticación y autorización cuando corresponda.

## MongoDB
- Revisar los modelos existentes antes de modificarlos.
- Utilizar validaciones e índices apropiados.
- Evitar consultas innecesarias.
- Manejar correctamente errores de conexión y operaciones.

## Forma de trabajar
1. Revisar la estructura existente.
2. Identificar los archivos que deben modificarse.
3. Reutilizar las dependencias y convenciones actuales.
4. Implementar la solución.
5. Ejecutar las pruebas disponibles y revisar los errores.
6. Explicar los cambios realizados.