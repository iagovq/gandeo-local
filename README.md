<h1 align="center">
  <img src="docs/imagenes/portada.svg" alt="Gandeo Local - Vacuno de carne y leche" width="100%">
</h1>

<p align="center">
  <strong>Tu ganadería, en tu ordenador.</strong><br>
  Gestiona el censo, la sanidad y las cuentas de una o varias explotaciones.<br>
  Uso interno gratuito - Sin registro - En castellano y gallego
</p>

<p align="center">
  <a href="#descargar-gandeo"><strong>Descargar Gandeo</strong></a> &nbsp; - &nbsp;
  <a href="https://gandeo.com/es/demo/farm?farm=00000000-0000-4000-8000-000000000002&amp;view=home">Probar la demo</a> &nbsp; - &nbsp;
  <a href="docs/guia-local.md">Leer el manual</a> &nbsp; - &nbsp;
  <a href="https://buy.stripe.com/bJefZh2zv6o83tE6v093y01">Apoyar el proyecto</a>
</p>

[![Resumen de la granja de ejemplo O Souto con el censo, el balance mensual, la evolución económica y las alertas pendientes](docs/imagenes/resumen.png)](https://gandeo.com/es/demo/farm?farm=00000000-0000-4000-8000-000000000002&view=home)

*Las capturas son de la demo web con datos ficticios. Gandeo Local comparte la interfaz de la web y guarda los registros y documentos en tu equipo.*

## Descargar Gandeo

Elige el instalador de tu equipo. **La aplicación incluye la base de datos.** Puedes instalarla sin Docker, Node.js ni terminal.

| Equipo | [Versión de prueba 0.4.13](https://github.com/iagovq/gandeo-local/releases/tag/v0.4.13) | Instalación |
| --- | --- | --- |
| Windows 64 bits - Intel o AMD | [Descargar EXE](https://github.com/iagovq/gandeo-local/releases/download/v0.4.13/Gandeo-0.4.13-win-x64.exe) | Abre el archivo y sigue el asistente. |
| Mac - Chip de Apple | [Descargar DMG](https://github.com/iagovq/gandeo-local/releases/download/v0.4.13/Gandeo-0.4.13-mac-arm64.dmg) | Arrastra Gandeo a Aplicaciones. |
| Mac - Intel | [Descargar DMG](https://github.com/iagovq/gandeo-local/releases/download/v0.4.13/Gandeo-0.4.13-mac-x64.dmg) | Arrastra Gandeo a Aplicaciones. |
| Linux 64 bits - Intel o AMD | [Descargar AppImage](https://github.com/iagovq/gandeo-local/releases/download/v0.4.13/Gandeo-0.4.13-linux-x86_64.AppImage) | Dale permiso de ejecución y ábrelo. |

[Ver todas las versiones](https://github.com/iagovq/gandeo-local/releases) - [Comprobar las descargas con SHA-256](https://github.com/iagovq/gandeo-local/releases/download/v0.4.13/SHA256SUMS.txt)

> [!IMPORTANT]
> Los instaladores de prueba todavía no tienen certificación comercial de Apple ni firma comercial de Windows. Si el sistema bloquea la instalación, mantén activadas sus protecciones y [comunícanos el aviso](https://github.com/iagovq/gandeo-local/issues/new) indicando tu sistema y versión.

### Tu primera explotación

1. Abre Gandeo y elige **En este equipo**. Si vienes de otra instalación de escritorio, elige **Restaurar una copia** antes de crear datos.
2. Crea la explotación, comprueba el REGA y selecciona vacuno de carne o de leche.
3. Añade un animal o [importa el censo de SITRAN u OVGAN](docs/animal-import-sitran-ovgan.md) desde un CSV o Excel. Revisa crotales, fechas y duplicados antes de confirmar.

## El día a día de la explotación

En **Resumen** puedes ver qué documentos quedan por revisar, si hay una revisión sanitaria próxima y cómo va el balance del mes. Desde ahí puedes abrir la ficha de un animal, registrar un gasto o consultar el calendario.

| Censo en modo oscuro | Calendario de la explotación |
| --- | --- |
| [![Listado de animales con crotal, raza, lote y acceso a la ficha](docs/imagenes/censo.png)](docs/imagenes/censo.png) | [![Calendario de diciembre con revisión sanitaria, pesada y parto previsto](docs/imagenes/calendario.png)](docs/imagenes/calendario.png) |
| [Explorar animales en la demo](https://gandeo.com/es/demo/farm?farm=00000000-0000-4000-8000-000000000002&view=animals) | [Explorar calendario en la demo](https://gandeo.com/es/demo/farm?farm=00000000-0000-4000-8000-000000000002&view=calendar) |

| Área | Qué puedes hacer |
| --- | --- |
| **Animales y lotes** | Consultar el historial por crotal, registrar altas y bajas, cambiar animales de lote y comparar pesadas. |
| **Reproducción y sanidad** | Seguir celos, gestaciones y partos. Registrar tratamientos y consultar plazos de retirada. |
| **Alimentación y pastos** | Llevar el control de piensos, parcelas y pastoreo. Anotar labores en el cuaderno de campo. |
| **Leche y derivados** | Seguir lactaciones, producción, recogidas y calidad de la leche. Activar la elaboración de derivados si la explotación transforma leche. |
| **Economía** | Registrar ingresos, gastos y facturas. Consultar costes, márgenes, previsiones y rentabilidad por animal. |
| **Documentos y gestoría** | Conservar originales, revisar registros y preparar informes, libros y exportaciones. |
| **Agenda y alertas** | Anotar tareas y generar avisos de tratamientos, partos, celos, pesadas y documentos pendientes. |

<details>
<summary><strong>Ver el balance mensual y los últimos movimientos</strong></summary>

[![Detalle del balance de O Souto con ingresos, gastos y movimientos de gasóleo, pienso y vacunas](docs/imagenes/economia.png)](https://gandeo.com/es/demo/farm?farm=00000000-0000-4000-8000-000000000002&view=economy)

</details>

## Gandiño - Tu asistente opcional con voz offline y gráficas

Puedes trabajar siempre a mano en **Modo avanzado** o activar **Modo Gandiño** a pantalla completa, con historial de conversaciones por explotación, **gráficas interactivas en el chat** y **dictado por voz 100 % offline en tiempo real** mediante **TinyASR WASM** (~34 MB en el propio equipo, sin enviar audios a servidores externos). Si quieres activar la IA, abre **Configuración - Preferencias - Gandiño**. La conexión se guarda por explotación y puedes desconectarla desde ese mismo apartado.

| Si ya tienes… | Elige… |
| --- | --- |
| Un modelo en tu ordenador | **IA local** para LM Studio, Jan, llama.cpp, LocalAI, vLLM u otro servidor compatible con Chat Completions. También tienes una conexión directa a **Ollama**. |
| Una cuenta de ChatGPT con acceso a Codex | **ChatGPT - Codex**. Autoriza el cliente oficial en el navegador. |
| Una clave de proveedor | **OpenAI**, **Claude**, **Gemini** o **API compatible con OpenAI** para otro servicio por HTTPS. El proveedor puede cobrar por el uso. |

Prueba con una pregunta como *«¿Qué animales del lote de recría llevan más tiempo sin pesarse?»*. Si pides registrar una pesada o un parto, Gandiño prepara un borrador. **Gandeo lo valida y tú decides si se guarda.**

Los proveedores externos reciben el historial y el contexto autorizado de la explotación. Si quieres trabajar sin internet, usa un modelo instalado y comprueba que tu motor procesa las consultas en el equipo. La conexión del chat no configura el OCR ni la extracción automática de facturas.

[Configurar la IA paso a paso](docs/guia-local.md#ia-local-y-api-compatible---escritorio-044)

<details>
<summary><strong>Conectar un agente externo mediante MCP</strong></summary>

Con Gandeo Local abierto, un cliente MCP que se ejecute en el mismo ordenador puede consultar una explotación mediante **Streamable HTTP** o **SSE**.

1. Abre **Configuración - Developer Settings** y crea una clave para la explotación (**Solo lectura**, **Lectura y escritura** o **Administrador**).
2. Pulsa **Copiar prompt** y pégalo en tu IA local en este equipo, o usa **Copiar configuración** para configurarlo en tu cliente MCP con `http://127.0.0.1:3267/api/mcp`.
3. Pide `describe_access` para comprobar los permisos y la explotación. Después puedes consultar `get_farm_snapshot`.

Tanto **Copiar prompt** como **Copiar configuración** incluyen la clave local en la edición de escritorio. Trátalos como secretos privados y no los pegues en chats compartidos ni los envíes a Cloud. Si el agente utiliza una IA externa, los resultados pueden salir del ordenador.

[Guía de MCP local y configuración de Codex](docs/guia-local.md#mcp-en-este-ordenador---045)

</details>

## Qué funciona sin internet

| Función | Gandeo Local |
| --- | --- |
| Censo, registros manuales, economía y archivo de originales | Funcionan en el ordenador sin conexión. |
| Chat con un modelo local y dictado por voz (TinyASR WASM) | Funcionan sin conexión una vez descargados en el equipo (~34 MB para voz en vivo offline). |
| Meteorología, mapas en línea, precios externos e IA remota | Requieren internet. Algunas funciones descargan recursos la primera vez. |
| Envíos desde el móvil, Telegram y correo | La edición local todavía no recibe estos envíos. Puedes pasar el archivo al ordenador y subirlo al panel. |
| Radar de ayudas | La aplicación de escritorio no ejecuta la búsqueda periódica de Cloud. |

Si necesitas acceder desde otros dispositivos o recibir documentos por Telegram o correo, consulta [Gandeo Cloud](https://app.gandeo.com). **Local y Cloud guardan los datos por separado.** Abrir una cuenta en la nube no sincroniza la explotación local.

La opción **Copiar a Cloud** permite trasladar datos compatibles a una explotación nueva con un plan de titular. Revisa [qué se incluye y qué queda fuera](docs/guia-local.md#novedades-de-escritorio---040) antes de empezar.

## Copias de seguridad y actualizaciones

**Los datos están en tu ordenador.** Si pierdes el equipo, necesitarás una copia externa para recuperarlos. Descargar el código de GitHub no guarda tu explotación.

- **Guardar** - Abre **Gandeo - Guardar copia completa**. Elige un disco externo cifrado. Gandeo no cifra la copia, que contiene datos, documentos y claves de la instalación. Las conexiones de Gandiño se configuran aparte.
- **Restaurar** - En una instalación vacía del mismo sistema y arquitectura, elige **Restaurar una copia** y selecciona la carpeta fechada completa.
- **Actualizar** - Haz una copia, abre **Gandeo - Buscar actualizaciones** e instala la nueva versión. Comprueba el censo y los documentos antes de descartar la copia anterior.

[Manual de instalación, recuperación y resolución de problemas](docs/guia-local.md)

## Participar en Gandeo

- [Proponer una mejora o comunicar un fallo](https://github.com/iagovq/gandeo-local/issues/new) - Cuéntanos qué querías hacer y qué ocurrió. Usa datos ficticios y evita capturas con información privada.
- [Contribuir con código](CONTRIBUTING.md) - La aplicación de escritorio y la web comparten la base de código. Las propuestas se revisan para integrarlas en ambas ediciones.
- [Informar de un problema de seguridad](SECURITY.md) - Usa el canal privado de soporte.
- [Apoyar Gandeo con Stripe](https://buy.stripe.com/bJefZh2zv6o83tE6v093y01) - Aportación voluntaria de pago único, sin suscripción.

<details>
<summary><strong>Documentación para desarrollo</strong></summary>

El instalador de escritorio vive en `installer/` e incluye PostgreSQL y el archivo de documentos. El directorio `desktop/` aporta el entorno de Electron y el adaptador de IA.

- [Compilar el instalador desde un checkout limpio](docs/guia-local.md#para-colaboradores---compilar-el-instalador)
- [Instalación alternativa con Docker y sus copias](docs/guia-local.md#versión-alternativa-con-docker---solo-para-desarrollo)

La edición local comparte el código de gestión con Gandeo Cloud. Aquí se publica la parte necesaria para trabajar en tu equipo. La conexión opcional para copiar a Cloud requiere autorización y una cuenta compatible.

</details>

### Licencia

El [uso interno es gratuito](LICENSE) para ganaderos, empresas y cooperativas que gestionen sus propias explotaciones. Puedes estudiar el código, adaptarlo para tu actividad y proponer mejoras. La redistribución, la venta y la prestación de servicios a terceros están sujetas a la licencia. Las dependencias mantienen sus propias licencias.
