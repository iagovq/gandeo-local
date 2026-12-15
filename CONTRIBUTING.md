# Contribuir a Gandeo Local

Puedes proponer mejoras en Issues. Indica el sistema operativo, la versión, qué esperabas, qué pasó y los pasos para reproducirlo con una explotación ficticia. No pegues datos de animales reales, direcciones, imágenes de facturas, credenciales ni registros sin revisar. Para incidencias de seguridad sigue SECURITY.md.

Abre una propuesta antes de enviar código. La licencia permite el uso interno y la modificación privada. Antes de integrar una aportación necesitamos acordar expresamente los derechos de uso en las ediciones gratuita y comercial. Puedes proponer un parche directamente al proyecto.

- Conserva las reglas en lib/domain, la validación en los servicios y la confirmación humana de cada operación crítica.
- Todas las consultas y mutaciones deben respetar la explotación activa, los permisos y la auditoría. Mantén los documentos originales.
- Actualiza los mensajes en castellano y gallego. En components/ui/liquid respeta prefers-reduced-motion y evita aplicar goo a las tablas.
- Añade migraciones nuevas y pruebas reproducibles. No cambies migraciones aplicadas. Verifica una instalación limpia, actualización, npm test, npm run lint y npm run local:compilar.
- No incluyas archivos .env, copias, claves, el directorio .gandeo-personal ni exportaciones de clientes.
