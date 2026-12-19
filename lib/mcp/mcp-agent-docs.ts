export const MCP_DESKTOP = process.env.NEXT_PUBLIC_GANDEO_DESKTOP === '1';
export const MCP_ENDPOINT = MCP_DESKTOP ? 'http://127.0.0.1:3267/api/mcp' : 'https://app.gandeo.com/api/mcp';
export const MCP_DOCS_URL = 'https://app.gandeo.com/mcp';
export const MCP_RAW_DOCS_URL = 'https://app.gandeo.com/mcp.txt';
export const MCP_KEY_PATH = '/es/dashboard/settings/developer';

export const mcpAgentDocs = {
  title: 'MCP de Gandeo',
  eyebrow: 'Manual para agentes de IA',
  description:
    'Conecta un agente a los datos operativos de una explotación de forma autenticada, acotada y auditable.',
  serverVersion: '1.4.0',
  connection: {
    steps: [
      'El propietario o administrador crea una clave en Configuración > Developer Settings. Empieza con Solo lectura si solo necesitas consultas, o usa Administrador para control operativo completo de esa explotación.',
      'Guarda el token gandeo_mcp_* en el gestor de secretos del agente. Gandeo no vuelve a mostrarlo. Developer Settings también te ofrece un prompt listo para copiar y pegar en la IA.',
      `Configura el servidor MCP con ${MCP_ENDPOINT} y el header Authorization: Bearer <TOKEN>.`,
      'Usa Streamable HTTP (POST directo con JSON-RPC y cabecera Authorization: Bearer) o el transporte SSE clásico (GET autenticado → evento endpoint → POST a sessionId).',
    ],
    clientConfig: `{
  "mcpServers": {
    "gandeo": {
      "url": "${MCP_ENDPOINT}",
      "headers": {
        "Authorization": "Bearer <TOKEN>"
      }
    }
  }
}`,
    sseExample: `BASE_URL="${MCP_ENDPOINT}"
TOKEN="gandeo_mcp_..."

# Mantén esta conexión abierta. La respuesta SSE incluye:
# event: endpoint
# data: /api/mcp?sessionId=<SESSION_ID>
curl -N \\
  -H "Authorization: Bearer $TOKEN" \\
  "$BASE_URL"`,
    initializeExample: `curl -i -X POST "$BASE_URL?sessionId=<SESSION_ID>" \\
  -H "Authorization: Bearer $TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "initialize",
    "params": {
      "protocolVersion": "2025-06-18",
      "capabilities": {},
      "clientInfo": {"name": "mi-agente", "version": "1.0.0"}
    }
  }'`,
  },
  permissions: [
    {
      name: 'Solo lectura',
      key: 'read',
      detail: 'Consultar explotaciones, animales, leche, derivados, documentos, economía, sanidad, reproducción, pesadas, pienso, parcelas, calendario, ayudas, notificaciones y auditoría.',
      operations: 'describe_access, list_* y get_farm_snapshot',
    },
    {
      name: 'Lectura y escritura',
      key: 'write',
      detail: 'Todo lo anterior, además de guardar borradores de producción/analíticas de leche, subir originales y marcar notificaciones propias como leídas. Los datos definitivos se confirman en la web de Gandeo.',
      operations: 'read + record_milk_production, record_milk_sample, upload_document, update_record (notifications.read_at)',
    },
    {
      name: 'Administrador',
      key: 'admin',
      detail: 'Acceso operativo completo sobre la explotación autorizada: lectura, creación, actualización, borrado (lógico en animals y documents) y todas las herramientas de dominio. Todo queda auditado en audit_events con keyId.',
      operations: 'CRUD completo + upload_document + herramientas de dominio; farms y audit_events protegidas ante borrado',
    },
  ],
  tools: [
    { name: 'describe_access', permission: 'read', input: 'Sin argumentos.', detail: 'Devuelve el nivel efectivo del token, la explotación permitida y las tablas disponibles. Llámala primero.' },
    { name: 'list_farms', permission: 'read', input: 'Sin argumentos.', detail: 'Devuelve la explotación asociada al token.' },
    { name: 'list_animals', permission: 'read', input: 'farm_id, limit opcional.', detail: 'Lista animales activos con sus datos principales.' },
    { name: 'list_medications', permission: 'read', input: 'farm_id.', detail: 'Lista el catálogo de medicamentos de la explotación.' },
    { name: 'list_records', permission: 'read', input: 'farm_id, table, limit opcional.', detail: 'Consulta una tabla permitida. La tabla y los campos válidos se descubren con describe_access y los esquemas MCP.' },
    { name: 'get_farm_snapshot', permission: 'read', input: 'farm_id, limit_per_table opcional.', detail: 'Devuelve una fotografía resumida de los módulos aplicables de la explotación (omite tablas lecheras en fincas de carne). Úsala para una visión general.' },
    { name: 'create_record', permission: 'admin', input: 'farm_id, table, data.', detail: 'Con clave admin crea registros en cualquier tabla operativa permitida de la explotación con validación de referencias y auditoría mcp.create. Con clave write permanece bloqueada.' },
    { name: 'update_record', permission: 'write', input: 'farm_id, table, id, data.', detail: 'Con clave write solo admite marcar una notificación propia como leída (table=notifications, data={read_at:...}). Con clave admin actualiza cualquier tabla operativa permitida (auditada como mcp.update).' },
    { name: 'record_milk_production', permission: 'write', input: 'farm_id, scope, liters, record_date, shift y referencias opcionales.', detail: 'Registra un control de tanque o animal con validación de lactación; queda como borrador.' },
    { name: 'record_milk_delivery', permission: 'admin', input: 'farm_id, collected_at, liters, tank_ids y metadatos opcionales.', detail: 'Con clave admin registra la recogida y sus tanques vaciados de forma transaccional. Con clave write requiere formulario web.' },
    { name: 'manage_dairy_lactation', permission: 'admin', input: 'farm_id, operation y los campos de apertura/transición.', detail: 'Con clave admin abre o transiciona lactaciones validadas. Con clave write requiere formulario web.' },
    { name: 'record_udder_health', permission: 'admin', input: 'farm_id, animal_id, occurred_at, observaciones y referencias opcionales.', detail: 'Con clave admin registra la observación y su separación de leche. Con clave write requiere formulario web.' },
    { name: 'record_milk_sample', permission: 'write', input: 'farm_id, context, sampled_at y resultados analíticos opcionales.', detail: 'Guarda una analítica con su origen como borrador revisable.' },
    { name: 'create_dairy_tank', permission: 'admin', input: 'farm_id, name, capacity_liters y configuración opcional.', detail: 'Con clave admin crea el tanque de frío en la explotación lechera. Con clave write requiere formulario web.' },
    { name: 'delete_record', permission: 'admin', input: 'farm_id, table, id.', detail: 'Solo con clave admin. Realiza borrado lógico (papelera) en animals y documents; protege farms y audit_events.' },
    { name: 'create_medication', permission: 'admin', input: 'farm_id, name y campos sanitarios opcionales.', detail: 'Con clave admin añade medicamentos al catálogo sanitario. Con clave write requiere formulario web.' },
    { name: 'lookup_cadastre', permission: 'read', input: 'province, municipality, cadastral_reference opcional, polygon opcional, parcel opcional.', detail: 'Consulta datos oficiales de parcelas rústicas en el Catastro (superficie, paraje, referencia y coordenadas GPS).' },
    { name: 'create_pasture', permission: 'admin', input: 'farm_id, name y campos catastrales/operativos opcionales.', detail: 'Con clave admin crea parcelas en la explotación. Con clave write requiere formulario web.' },
    { name: 'upload_document', permission: 'write', input: 'farm_id, file_name, mime_type, content_base64 y metadatos opcionales.', detail: 'Conserva el archivo original en la explotación y crea su registro documental.' },
  ],
  tableGroups: [
    { name: 'Explotación', tables: 'farms, animals, lots, contacts' },
    { name: 'Documentos', tables: 'documents, document_files, document_extractions' },
    { name: 'Economía', tables: 'transactions, transaction_animals' },
    { name: 'Sanidad', tables: 'medications, treatments' },
    { name: 'Leche', tables: 'dairy_tanks, dairy_lactations, milk_production_records, milk_samples, milk_deliveries, milk_settlements, milk_exclusion_periods, udder_health_events, dairy_forecast_snapshots, dairy_cuaderno_entries' },
    { name: 'Derivados lácteos', tables: 'dairy_products, dairy_batches, dairy_batch_milk_inputs, dairy_batch_ingredients, dairy_batch_outputs, dairy_inventory_movements' },
    { name: 'Reproducción', tables: 'heat_detections, breeding_events, pregnancy_checks, births, birth_offspring' },
    { name: 'Peso', tables: 'weight_records' },
    { name: 'Pienso', tables: 'feed_products, feed_stock_movements' },
    { name: 'Planificación y Pastoreo', tables: 'alerts, pastures, pasture_rotations, operational_units, operational_unit_pastures, pasture_sectors, grazing_occupations, field_activities, field_mowing_details, custom_calendar_events' },
    { name: 'Sistema', tables: 'notifications, subsidy_farm_opportunity_matches, audit_events' },
  ],
  workflow: [
    { title: 'Descubre el permiso', detail: 'Llama a describe_access y conserva el farm_id devuelto. No pidas otra explotación.' },
    { title: 'Lee antes de actuar', detail: 'Para preguntas generales usa get_farm_snapshot. Para detalle, list_records o la herramienta específica.' },
    { title: 'Explica la fuente', detail: 'Cita la tabla, el registro y la fecha cuando estén disponibles. Si faltan datos, dilo claramente.' },
    { title: 'Confirma o autoriza', detail: 'Con claves write, las herramientas de borrador no confirman datos. Con claves admin, el usuario autoriza operaciones directas sobre su explotación: resume antes de borrados o cambios masivos.' },
    { title: 'Verifica el resultado', detail: 'Después de una mutación, vuelve a consultar el registro y comunica cualquier error sin ocultarlo.' },
  ],
  rules: [
    'No hay SQL libre. No intentes acceder a Supabase, tablas no listadas ni rutas internas.',
    'Cada token está ligado a una sola explotación mediante api_keys.farm_id. No se puede cambiar ese alcance enviando otro farm_id; para otra explotación hay que crear otra clave.',
    'El rol del miembro puede reducir el permiso guardado en la clave: viewer no tiene MCP, member queda limitado a lectura y owner/admin puede usar el nivel concedido.',
    'Las claves write se limitan a borradores lecheros, originales documentales y lectura de notificaciones propias. Las claves admin habilitan CRUD operativo completo y herramientas de dominio sobre su único farm_id, con listas blancas de campos, verificación de claves foráneas, borrado lógico en animals/documents, protección de farms/audit_events y auditoría mcp.* con keyId.',
    'La elevación a clave admin requiere intención explícita de un propietario/administrador de la explotación. Si solo necesitas consultar o preparar borradores, usa read o write.',
    'No inventes animales, importes, tratamientos, fechas ni documentos. Si una extracción es incierta, presenta una propuesta y pide revisión.',
    'No incluy nunca tokens gandeo_mcp_* en respuestas, logs, repositorios, prompts persistentes o documentación.',
    'Usa Solo lectura por defecto. Eleva permisos solo cuando el caso de uso lo necesite y el usuario lo haya autorizado.',
  ],
  troubleshooting: [
    { symptom: '401 Unauthorized', solution: 'Comprueba Authorization: Bearer <TOKEN>, que la clave sigue vigente, la explotación está activa, el usuario conserva rol habilitado y su acceso comercial incluye mcp_api.' },
    { symptom: '400 Missing sessionId', solution: 'Primero abre el GET SSE y utiliza exactamente la ruta recibida en el evento endpoint.' },
    { symptom: '404 Session not found', solution: 'La conexión SSE se cerró o la petición POST llegó a otra instancia. Abre una sesión nueva y mantén vivo el GET.' },
    { symptom: 'Error de permisos', solution: 'Llama a describe_access. El farm_id debe coincidir con el permitido y la operación debe estar cubierta por read, write o admin.' },
  ],
} as const;

export function renderMcpAgentMarkdown() {
  const lines = [
    `# ${mcpAgentDocs.title}`,
    '',
    '> Documentación pública para agentes de IA que conectan con Gandeo mediante Model Context Protocol.',
    '',
    `Endpoint: ${MCP_ENDPOINT}`,
    `Documentación web: ${MCP_DOCS_URL}`,
    `Versión del servidor: ${mcpAgentDocs.serverVersion}`,
    '',
    '## Conexión',
    '',
    ...mcpAgentDocs.connection.steps.map((step, index) => `${index + 1}. ${step}`),
    '',
    '### Configuración de un cliente MCP',
    '',
    '```json',
    mcpAgentDocs.connection.clientConfig,
    '```',
    '',
    '### Transporte SSE y JSON-RPC',
    '',
    'El GET autenticado mantiene abierta una conexión `text/event-stream` y devuelve un evento `endpoint` con una URL que contiene `sessionId`. Envía cada mensaje JSON-RPC por POST a esa URL con el mismo Bearer token. El POST responde `202 Accepted`; las respuestas MCP llegan por el stream SSE.',
    '',
    '```bash',
    mcpAgentDocs.connection.sseExample,
    '```',
    '',
    'Ejemplo de inicialización:',
    '',
    '```bash',
    mcpAgentDocs.connection.initializeExample,
    '```',
    '',
    '## Permisos',
    '',
    '| Nivel | Qué permite | Herramientas principales |',
    '| --- | --- | --- |',
    ...mcpAgentDocs.permissions.map((permission) => `| ${permission.name} (${permission.key}) | ${permission.detail} | ${permission.operations} |`),
    '',
    '## Herramientas',
    '',
    '| Herramienta | Permiso | Entrada | Uso |',
    '| --- | --- | --- | --- |',
    ...mcpAgentDocs.tools.map((tool) => `| \`${tool.name}\` | ${tool.permission} | ${tool.input} | ${tool.detail} |`),
    '',
    '## Tablas consultables',
    '',
    'La respuesta de `describe_access` es la fuente de verdad. Estas son las familias actuales:',
    '',
    ...mcpAgentDocs.tableGroups.map((group) => `- **${group.name}:** ${group.tables}`),
    '',
    '## Flujo recomendado',
    '',
    ...mcpAgentDocs.workflow.map((step, index) => `${index + 1}. **${step.title}:** ${step.detail}`),
    '',
    '## Reglas de seguridad y calidad',
    '',
    ...mcpAgentDocs.rules.map((rule) => `- ${rule}`),
    '',
    '## Diagnóstico',
    '',
    '| Síntoma | Solución |',
    '| --- | --- |',
    ...mcpAgentDocs.troubleshooting.map((item) => `| ${item.symptom} | ${item.solution} |`),
    '',
    'Para generar o revocar claves, usa Configuración > Developer Settings:',
    `${MCP_DOCS_URL}${MCP_KEY_PATH}`,
    '',
  ];

  return `${lines.join('\n')}\n`;
}
