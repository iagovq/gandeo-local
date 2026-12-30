# Guía de Gandeo Local

## Aplicación de escritorio - versión de prueba

Descarga Gandeo desde [las versiones publicadas](https://github.com/iagovq/gandeo-local/releases). Comprueba que corresponde a tu equipo.

- Mac - en el menú Apple, abre Acerca de este Mac. Si aparece un chip de Apple elige arm64. Si aparece Intel elige x64. Abre el DMG y arrastra Gandeo a Aplicaciones.
- Windows de 64 bits para Intel o AMD - abre el EXE y sigue el asistente.
- Linux de 64 bits para Intel o AMD - guarda el AppImage, activa el permiso de ejecución en Propiedades y ábrelo. Algunas distribuciones requieren FUSE.

Los archivos de prueba no están certificados por Apple ni firmados con un certificado de Windows. Si el sistema impide abrir la aplicación, no desactives la protección del equipo. Indica el sistema, la versión y el mensaje en [Incidencias](https://github.com/iagovq/gandeo-local/issues), sin datos de la granja.

### El primer día

- **En este equipo** abre el panel sin pedir correo ni contraseña. Usa una cuenta privada del sistema operativo y bloquea la pantalla al ausentarte. Puedes gestionar varias explotaciones.
- Crea la explotación, comprueba el REGA y añade un animal de prueba antes de importar el censo. La gestión manual funciona sin conexión. El chat personal es opcional y requiere configurar el proveedor. Desde la versión 0.4.0 puedes conectar Codex en el menú Gandeo.
- **En la nube** abre Gandeo Cloud en una sesión independiente. No transfiere registros ni contrata un plan al pulsar. Tampoco se importan automáticamente instalaciones anteriores con Docker o SQLite.
- Si no arranca, cierra las demás instancias y comprueba que los puertos locales 3267 y 3268 están disponibles. No borres la carpeta Datos.

### Proteger los datos y actualizar

La carpeta Datos se guarda en el directorio de usuario de Gandeo. Incluye la base de datos, los documentos originales y las claves de la instalación. Perder el ordenador puede suponer perder todo el historial.

1. Abre **Gandeo - Guardar copia completa**. Selecciona una carpeta privada en otro disco cifrado. El panel se cerrará temporalmente. Espera al mensaje de confirmación. La copia no está cifrada por Gandeo.
2. Para recuperarla en otro equipo del mismo sistema y arquitectura, abre una instalación vacía y elige **Restaurar una copia** antes de crear datos. Usa exclusivamente copias propias de confianza. Selecciona la carpeta fechada completa y confirma. Revisa censos y documentos. No se sobrescribe una instalación existente.
3. Para actualizar, haz una copia, cierra Gandeo e instala la versión nueva en la misma cuenta. Conserva la copia hasta comprobar que puedes consultar tus registros.

## Versión alternativa con Docker - solo para desarrollo

Las instrucciones de terminal, puertos y volúmenes que siguen se aplican exclusivamente a esta modalidad.

Se ejecuta la misma aplicación Next.js del panel de Gandeo. El servidor escucha en 127.0.0.1 y el puerto 3167. En el puerto 3168, Nginx atiende a los servicios locales de autenticación, almacenamiento y PostgREST. PostgreSQL no publica un puerto en el equipo. Docker necesita acceso al directorio del proyecto. No se necesita contratar Supabase.

La instalación está pensada para una persona y varias explotaciones. Los datos se mantienen en el motor Docker de ese equipo. El acceso al sistema operativo y al motor Docker debe ser privado. Si compartes el ordenador, usa cuentas del sistema separadas y controla quién tiene permisos sobre Docker. No expongas estos servicios en una red.

## Primera jornada

1. Abre el panel en [castellano](http://127.0.0.1:3167/es/dashboard) o [gallego](http://127.0.0.1:3167/gl/dashboard). El acceso es con la contraseña generada para este equipo, sin correo electrónico.
2. Crea la explotación con su orientación, nombre, provincia, municipio y REGA. Verifica la explotación activa antes de registrar cada operación.
3. En Animales añade un crotal o prepara una importación. Revisa las coincidencias, los duplicados y las fechas antes de confirmar. En Documentos guarda los originales. En Economía comprueba las categorías antes de exportar.
4. Para usar Codex, instala el [cliente oficial](https://developers.openai.com/codex/cli/) y ejecuta `codex login` con ChatGPT en tu equipo. También puedes usar una clave del proveedor de tu elección en el chat. No pegues contraseñas, cookies de sesión o tokens en mensajes. Los servicios externos pueden tener costes y límites propios.
5. Al terminar cierra la ventana. En el navegador usa Ctrl+C en la terminal que abrió el servidor. Para detener también los contenedores, ejecuta `npm run local:parar`. Los volúmenes permanecen.

## Copia y restauración

Ejecuta `node local/backup.mjs` desde la carpeta del proyecto con Docker activo y sin operaciones en curso. El proceso detiene temporalmente los servicios para obtener una copia coherente, guarda los dos volúmenes y sus claves y vuelve a arrancar los contenedores. Solo considera completa una carpeta con database.tar, originals.tar, config.json y completa.txt. Nunca envíes estos archivos a GitHub.

Para restaurar en un equipo nuevo instala los requisitos, descarga la misma versión y ejecuta `npm ci`. **Antes del primer arranque**, ejecuta `node local/restore.mjs "/ruta/a/la/copia"`. Usa exclusivamente una copia propia y fiable. Esta restauración física requiere PostgreSQL 17 y plataforma binaria compatible. El asistente rechaza instalaciones existentes. Después ejecuta `npm run local:app` y comprueba el censo, la última operación y un documento original. Conserva el equipo y la copia anteriores hasta verificarlos.

## Actualización

1. Cierra la aplicación, crea una copia y guarda también la versión anterior del código.
2. Actualiza con `git pull --ff-only` o extrae el nuevo ZIP en otra carpeta. No mezcles el código con configuraciones de Cloud.
3. Ejecuta `npm ci`, `npm --prefix desktop ci`, `npm run local:compilar` y `npm run local:app`. El instalador verifica el historial y aplica solo las migraciones pendientes. Nunca edites una migración aplicada.
4. Si el arranque falla, conserva los volúmenes intactos. Una versión anterior del código podría ser incompatible con una base ya actualizada.

## Si algo falla

- Docker no responde - abre Docker Desktop o el servicio local y comprueba `docker info` y `docker compose version`.
- Hay un puerto ocupado - cierra otras instancias de Gandeo Local y libera los puertos 3167 y 3168. Usa exactamente 127.0.0.1 en el navegador.
- El lanzador no encuentra Node - comprueba `node --version` en la terminal y ejecuta `npm run local:app` desde la carpeta que contiene package.json.
- La contraseña no funciona - comprueba que usas la misma cuenta del sistema y la misma instalación de Docker. No borres config.json. Recupera las claves desde una copia verificada.
- Un servicio externo falla - verifica la conexión y los permisos del proveedor. No uses las credenciales de otra persona. El resto de registros locales sigue disponible.
- Para incidencias indica la versión del sistema, Node y Docker. Comparte únicamente información ficticia y elimina de las capturas los datos y las credenciales.

## Para colaboradores - compilar el instalador

Usa un checkout público limpio, sin ficheros .env. En cada plataforma con Node 24 ejecuta desde la raíz los siguientes comandos.

```sh
npm ci
npm ci --prefix desktop
npm ci --prefix installer
npm run prepare:app --prefix installer
npm test --prefix installer
npm run package --prefix installer
```

La prueba de desarrollo usa Chrome. En CI se instala Chromium. El flujo de GitHub Actions Gandeo - Instaladores prueba también el ejecutable empaquetado. Los resultados se generan en installer/dist. La aplicación arranca PostgreSQL 17 y PostgREST en la interfaz de bucle local. El proceso de escritorio entrega al panel una credencial temporal. Los originales se almacenan en PostgreSQL junto con los registros de la explotación. Cada migración se compara con el hash guardado durante la instalación. No modifiques migraciones ya publicadas.

## Novedades de escritorio - 0.4.0

- **Gandeo - Buscar actualizaciones** y la comprobación automática al abrir la app detectan versiones nuevas, descargan el paquete dentro de Gandeo y verifican su integridad contra `SHA256SUMS.txt` (solo desde HTTPS de GitHub). Al confirmar **Actualizar ahora**, Gandeo cierra limpiamente la base local para proteger tus datos y aplica la actualización: en **macOS** intenta sustituir `Gandeo.app` atómicamente y reabrirla (si no hay permisos de escritura, abre el `.dmg` verificado para arrastrarlo), en **Linux** sustituye el `AppImage` y se reinicia, y en **Windows** lanza el instalador verificado. Las mejoras de la web compartidas se incorporan al código y a las compilaciones de escritorio.
- Al iniciar Cloud no se copia información de tu ordenador. Para trasladar una explotación, guarda primero una copia externa, inicia sesión en **En la nube** con un plan de titular y usa **Copiar a Cloud** en la ventana principal. Selecciona la explotación y confirma la cuenta de destino. Hazlo sin editar la explotación durante el traslado. La operación crea una explotación nueva y conserva la original. No fusiona explotaciones ni contrata una suscripción.
- Incluye los registros recogidos en [la lista de tablas](../installer/tables.json), como censo, lotes, eventos, reproducción, tratamientos, documentos, economía básica, parcelas y leche. Quedan fuera las integraciones, cuentas, suscripciones, contabilidad avanzada, chats, avisos, preferencias y otros datos fuera de esa lista. No elimines el original local.
- El límite actual es de 3,9 MB de registros por explotación, sin contar originales. Si faltan vínculos, hay datos incompatibles, el REGA ya existe o el plan impide el alta, no se completa la importación. Los registros se crean en una transacción. Los archivos se suben después, uno a uno. Si falla alguna subida, repite el traslado sin cambiar los datos para continuar con los archivos pendientes. Comprueba los resultados en Cloud.

### Actualización 0.4.1

La edición de escritorio consulta directamente su propia base de datos aunque falte internet. Al abrir el panel retira el servicio de navegación de la 0.3.0 para que no intercepte el nuevo acceso. Mantiene los documentos, los datos de trabajo y la sesión Cloud independiente. La gestión web sigue usando su modo sin conexión. Los mapas en línea, la IA remota y el traslado a Cloud sí requieren internet.

### Menú y portapapeles - 0.4.2

- **Gandeo Local** indica que los datos se guardan en este equipo. En el menú puedes abrir Configuración o editar la vista. Para terminar, sal de la aplicación.
- **Iniciar sesión en Gandeo Cloud** abre una ventana independiente. Entrar en Cloud no traslada ni sincroniza la explotación local.
- Al copiar una clave, un prompt o la configuración, espera a que el botón confirme la copia. En escritorio, tanto el prompt autocontenido como la configuración JSON incluyen la clave local; trátalos como secretos privados y nunca los compartas ni los envíes a Cloud.
- Los servicios internos se ejecutan sin ventanas propias. Pueden aparecer en el monitor de actividad.

### Conectar Gandiño - escritorio 0.4.3

1. Pulsa Gandiño. La primera vez aparece «El chat de Gandiño está desactivado». Pulsa **Ir a ajustes**. Si cierras el aviso, el siguiente intento abre directamente **Configuración - Preferencias - Gandiño**.
2. Elige un proveedor para la explotación actual.
   - **ChatGPT - Codex** usa el cliente oficial. Si falta, Gandeo pide permiso para descargarlo. Inicia sesión en el navegador cuando te lo pida.
   - **Ollama** busca modelos de chat locales instalados en este equipo. Inicia Ollama y pulsa **Volver a buscar** si falta el modelo. Gandeo no descarga modelos. El consumo de memoria depende del modelo.
   - **OpenAI, Claude o Gemini** requieren una clave de API y pueden generar costes. La clave se cifra con la protección del sistema. Si no está disponible, se usa solo durante la sesión y aparece un aviso.
3. Para los proveedores externos, revisa y autoriza el envío del historial y contexto de esta explotación. Conecta y pulsa **Abrir chat**. Al volver, el chat se abre sin pedir otra vez la configuración.
4. Para cambiar de proveedor, usa **Desconectar** en Preferencias. Esto elimina la conexión de esa explotación en Gandeo, sin revocar la clave en el proveedor ni cerrar la sesión de Codex del ordenador. Las conexiones no se incluyen en las copias de la explotación.

La campana muestra los avisos guardados en la base de datos del equipo. Las alertas manuales se gestionan en el panel. Generar alertas también puede producir avisos de tratamientos, partos, celos, pesadas y documentos. La aplicación de escritorio no ejecuta el rastreo periódico de ayudas de Cloud.

### IA local y API compatible - escritorio 0.4.4

En **Configuración - Preferencias - Gandiño**, desconecta el proveedor anterior si lo tienes. Elige **IA local** si ya tienes un motor en este ordenador. Abre su servidor y carga un modelo de chat. El archivo del modelo por sí solo no basta.

- Gandeo busca servidores en el propio equipo al seleccionar IA local. Prueba los puertos 1234 (LM Studio), 1337 (Jan), 8080 (llama.cpp y LocalAI), 8000 (vLLM) y 11434 (Ollama). Conserva la opción nativa Ollama para conexiones anteriores.
- Si usas otro puerto, escribe la URL base, por ejemplo `http://127.0.0.1:5000/v1`. Añade la clave solo si la exige el servidor. Pulsa **Buscar modelos** o escribe el identificador exacto. Los servidores deben admitir Chat Completions. La lista automática usa la ruta `/models`.
- Pulsa **Probar conexión** y después **Guardar**. La prueba pide una respuesta corta sin enviar datos de la explotación. Para trabajar sin internet comprueba que tu motor usa un modelo local y no reenvía consultas a terceros.
- Para un servicio externo elige **API compatible con OpenAI**, indica una URL base HTTPS y revisa la autorización. El proveedor puede cobrar por la prueba y las consultas posteriores.

La aplicación instalada escucha únicamente en el propio ordenador. No recibe envíos del móvil por wifi, Telegram o correo. Puedes pasar un archivo al ordenador y subirlo desde el panel local.

### MCP en este ordenador - 0.4.5

1. Abre Gandeo Local y entra en tu explotación. Deja abierto el panel. El cliente MCP o agente debe ejecutarse en el mismo ordenador.
2. En **Configuración - Developer Settings**, crea una clave para la explotación que quieras consultar (usa **Solo lectura** si solo quieres consultas, **Lectura y escritura** para documentos/borradores o **Administrador** si quieres control operativo completo de la explotación desde tu IA).
3. Pulsa **Copiar prompt** y pégalo directamente en tu IA local o agente en este equipo: el prompt ya incluye el endpoint local (`http://127.0.0.1:3267/api/mcp`), la autorización `Bearer`, la explotación, el nivel de acceso y las instrucciones para verificar `describe_access` antes de usar `get_farm_snapshot`. Trátalo como un secreto privado y nunca envíes una clave local a Cloud.
4. Opcionalmente, para dejar el servidor guardado de forma permanente en clientes MCP (T3 Code, Claude Desktop, Cursor, etc.), usa **Copiar configuración** (JSON) o, en Codex CLI, guarda la clave en `GANDEO_LOCAL_MCP_TOKEN` y ejecuta `codex mcp add gandeo-local --url http://127.0.0.1:3267/api/mcp --bearer-token-env-var GANDEO_LOCAL_MCP_TOKEN`.
5. Cada clave corresponde a una sola explotación. Si compartes un prompt por error, revoca la clave al instante y genera una nueva. Si la IA usa un modelo externo, los resultados de las herramientas pueden enviarse a ese proveedor.

Se admiten Streamable HTTP y SSE. La URL de Cloud usa claves de Cloud. Un agente remoto sin cliente en este ordenador no puede acceder a la aplicación local. Cerrar el panel interrumpe el servicio. Desconectar Gandiño no revoca claves MCP.
