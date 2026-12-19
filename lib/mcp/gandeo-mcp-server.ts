import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import { recordAuditEventAdmin } from "@/lib/domain/audit/audit.service";
import {
  validateDairyLactation,
  validateMilkProductionRecord,
  validateMilkSample,
} from "@/lib/domain/dairy-core/dairy-core.rules";
import { createAdminClient } from "@/lib/supabase/admin";
import type { McpAccessLevel } from '@/lib/mcp/mcp-access';
import { validateUploadDocumentInput } from '@/lib/domain/documents/document.rules';
import { assertFileSignature } from '@/lib/security/file-signatures';
import { assertMcpAuthorization } from '@/lib/mcp/mcp-authorization';

type Operation = 'read' | 'create' | 'update' | 'delete';

type TableConfig = {
  label: string;
  select: string;
  create?: string[];
  update?: string[];
  userField?: 'created_by' | 'uploaded_by';
  order?: string;
  primaryKey?: 'id' | 'activity_id';
};

const TABLES: Record<string, TableConfig> = {
  farms: {
    label: 'Explotaciones',
    select: 'id,name,rega,province,municipality,farm_type,created_by,created_at,updated_at',
    update: ['name', 'rega', 'province', 'municipality', 'farm_type'],
    order: 'created_at',
  },
  animals: {
    label: 'Animales',
    select: 'id,farm_id,ear_tag,name,sex,breed,birth_date,entry_date,exit_date,status,origin,mother_ear_tag,father_ear_tag,lot_id,notes,created_at,updated_at',
    create: ['ear_tag', 'name', 'sex', 'breed', 'birth_date', 'entry_date', 'exit_date', 'status', 'origin', 'mother_ear_tag', 'father_ear_tag', 'lot_id', 'notes'],
    update: ['ear_tag', 'name', 'sex', 'breed', 'birth_date', 'entry_date', 'exit_date', 'status', 'origin', 'mother_ear_tag', 'father_ear_tag', 'lot_id', 'notes'],
    userField: 'created_by',
    order: 'created_at',
  },
  lots: {
    label: 'Lotes',
    select: 'id,farm_id,name,purpose,description,status,created_at,updated_at',
    create: ['name', 'purpose', 'description', 'status'],
    update: ['name', 'purpose', 'description', 'status'],
    userField: 'created_by',
    order: 'created_at',
  },
  documents: {
    label: 'Documentos',
    select: 'id,farm_id,source_channel,document_type,status,title,notes,document_date,supplier_name,customer_name,invoice_number,total_amount,currency,ai_confidence,created_at,updated_at',
    create: ['source_channel', 'document_type', 'status', 'title', 'notes', 'document_date', 'supplier_name', 'customer_name', 'invoice_number', 'total_amount', 'currency', 'ai_confidence'],
    update: ['document_type', 'status', 'title', 'notes', 'document_date', 'supplier_name', 'customer_name', 'invoice_number', 'total_amount', 'currency', 'ai_confidence'],
    userField: 'uploaded_by',
    order: 'created_at',
  },
  document_files: {
    label: 'Archivos de documentos',
    select: 'id,farm_id,document_id,bucket,storage_path,original_filename,mime_type,size_bytes,created_at',
    order: 'created_at',
  },
  document_extractions: {
    label: 'Extracciones de documentos',
    select: 'id,farm_id,document_id,status,extraction_source,extracted_data,warnings,confidence,confirmed_at,created_at,updated_at',
    update: ['status', 'extracted_data', 'warnings', 'confidence', 'confirmed_at'],
    order: 'created_at',
  },
  contacts: {
    label: 'Contactos',
    select: 'id,farm_id,type,name,tax_id,email,phone,notes,created_at,updated_at',
    create: ['type', 'name', 'tax_id', 'email', 'phone', 'notes'],
    update: ['type', 'name', 'tax_id', 'email', 'phone', 'notes'],
    userField: 'created_by',
    order: 'created_at',
  },
  transactions: {
    label: 'Movimientos económicos',
    select: 'id,farm_id,document_id,contact_id,type,status,date,description,category,base_amount,tax_amount,total_amount,currency,notes,created_at,updated_at',
    create: ['document_id', 'contact_id', 'type', 'status', 'date', 'description', 'category', 'base_amount', 'tax_amount', 'total_amount', 'currency', 'notes'],
    update: ['document_id', 'contact_id', 'type', 'status', 'date', 'description', 'category', 'base_amount', 'tax_amount', 'total_amount', 'currency', 'notes'],
    userField: 'created_by',
    order: 'date',
  },
  transaction_animals: {
    label: 'Animales asociados a movimientos',
    select: 'id,farm_id,transaction_id,animal_id,allocation_amount,notes,created_at,updated_at',
    create: ['transaction_id', 'animal_id', 'allocation_amount', 'notes'],
    update: ['allocation_amount', 'notes'],
    userField: 'created_by',
    order: 'created_at',
  },
  medications: {
    label: 'Medicamentos',
    select: 'id,farm_id,name,active_ingredient,manufacturer,withdrawal_days_meat,withdrawal_days_milk,unit,notes,created_at,updated_at',
    create: ['name', 'active_ingredient', 'manufacturer', 'withdrawal_days_meat', 'withdrawal_days_milk', 'unit', 'notes'],
    update: ['name', 'active_ingredient', 'manufacturer', 'withdrawal_days_meat', 'withdrawal_days_milk', 'unit', 'notes'],
    userField: 'created_by',
    order: 'name',
  },
  treatments: {
    label: 'Tratamientos',
    select: 'id,farm_id,animal_id,medication_id,type,description,dosage,administered_by,treatment_date,withdrawal_end_date,status,notes,created_at,updated_at',
    create: ['animal_id', 'medication_id', 'type', 'description', 'dosage', 'administered_by', 'treatment_date', 'withdrawal_end_date', 'status', 'notes'],
    update: ['animal_id', 'medication_id', 'type', 'description', 'dosage', 'administered_by', 'treatment_date', 'withdrawal_end_date', 'status', 'notes'],
    userField: 'created_by',
    order: 'treatment_date',
  },
  dairy_tanks: {
    label: 'Tanques de leche',
    select: 'id,farm_id,name,identifier,capacity_liters,status,target_temperature_c,created_at,updated_at',
    create: ['name', 'identifier', 'capacity_liters', 'status', 'target_temperature_c'],
    update: ['name', 'identifier', 'capacity_liters', 'status', 'target_temperature_c'],
    userField: 'created_by',
    order: 'created_at',
  },
  dairy_lactations: {
    label: 'Lactaciones',
    select: 'id,farm_id,animal_id,lactation_number,start_date,dry_date,closed_date,status,close_reason,notes,source,created_at,updated_at',
    create: ['animal_id', 'lactation_number', 'start_date', 'dry_date', 'closed_date', 'status', 'notes', 'source'],
    update: ['animal_id', 'lactation_number', 'start_date', 'dry_date', 'closed_date', 'status', 'notes', 'source'],
    userField: 'created_by',
    order: 'start_date',
  },
  milk_production_records: {
    label: 'Producción de leche',
    select: 'id,farm_id,record_date,shift,liters,scope,tank_id,animal_id,lactation_id,source,status,notes,confirmed_at,created_at,updated_at',
    create: ['record_date', 'shift', 'liters', 'scope', 'tank_id', 'animal_id', 'lactation_id', 'source', 'status', 'notes'],
    update: ['record_date', 'shift', 'liters', 'scope', 'tank_id', 'animal_id', 'lactation_id', 'source', 'status', 'notes'],
    userField: 'created_by',
    order: 'record_date',
  },
  milk_samples: {
    label: 'Analíticas de leche',
    select: 'id,farm_id,context,sampled_at,sample_code,laboratory,animal_id,tank_id,delivery_id,fat_percent,protein_percent,lactose_percent,solids_non_fat_percent,casein_percent,urea_mg_dl,ph,bhb_mmol_l,somatic_cells_per_ml,bacteria_cfu_per_ml,freezing_point_c,inhibitors_status,other_results,status,warnings,confirmed_at,created_at,updated_at',
    create: ['context', 'sampled_at', 'sample_code', 'laboratory', 'animal_id', 'tank_id', 'delivery_id', 'fat_percent', 'protein_percent', 'lactose_percent', 'solids_non_fat_percent', 'casein_percent', 'urea_mg_dl', 'ph', 'bhb_mmol_l', 'somatic_cells_per_ml', 'bacteria_cfu_per_ml', 'freezing_point_c', 'inhibitors_status', 'status'],
    update: ['context', 'sampled_at', 'sample_code', 'laboratory', 'animal_id', 'tank_id', 'delivery_id', 'fat_percent', 'protein_percent', 'lactose_percent', 'solids_non_fat_percent', 'casein_percent', 'urea_mg_dl', 'ph', 'bhb_mmol_l', 'somatic_cells_per_ml', 'bacteria_cfu_per_ml', 'freezing_point_c', 'inhibitors_status', 'status'],
    userField: 'created_by',
    order: 'sampled_at',
  },
  milk_deliveries: {
    label: 'Recogidas de leche',
    select: 'id,farm_id,collected_at,liters,buyer_contact_id,operator_name,tanker_identifier,receipt_number,temperature_c,visual_inspection,cleaning_record,sample_taken,sampler_reference,onsite_inhibitors_status,status,rejection_reason,notes,created_at,updated_at',
    create: ['collected_at', 'liters', 'buyer_contact_id', 'operator_name', 'tanker_identifier', 'receipt_number', 'temperature_c', 'visual_inspection', 'cleaning_record', 'sample_taken', 'sampler_reference', 'onsite_inhibitors_status', 'status', 'rejection_reason', 'notes'],
    update: ['collected_at', 'liters', 'buyer_contact_id', 'operator_name', 'tanker_identifier', 'receipt_number', 'temperature_c', 'visual_inspection', 'cleaning_record', 'sample_taken', 'sampler_reference', 'onsite_inhibitors_status', 'status', 'rejection_reason', 'notes'],
    userField: 'created_by',
    order: 'collected_at',
  },
  milk_settlements: {
    label: 'Liquidaciones de leche',
    select: 'id,farm_id,buyer_contact_id,period_start,period_end,settled_liters,base_amount,tax_amount,withholding_amount,total_amount,effective_price_per_liter,currency,transaction_id,status,notes,confirmed_at,created_at,updated_at',
    create: ['buyer_contact_id', 'period_start', 'period_end', 'settled_liters', 'base_amount', 'tax_amount', 'withholding_amount', 'total_amount', 'currency', 'transaction_id', 'status', 'notes'],
    update: ['buyer_contact_id', 'period_start', 'period_end', 'settled_liters', 'base_amount', 'tax_amount', 'withholding_amount', 'total_amount', 'currency', 'transaction_id', 'status', 'notes'],
    userField: 'created_by',
    order: 'period_end',
  },
  milk_exclusion_periods: {
    label: 'Separaciones de leche',
    select: 'id,farm_id,animal_id,treatment_id,starts_at,expected_ends_at,actual_ends_at,origin,reason,destination,status,created_at,updated_at',
    create: ['animal_id', 'treatment_id', 'starts_at', 'expected_ends_at', 'actual_ends_at', 'origin', 'reason', 'destination', 'status'],
    update: ['animal_id', 'treatment_id', 'starts_at', 'expected_ends_at', 'actual_ends_at', 'origin', 'reason', 'destination', 'status'],
    userField: 'created_by',
    order: 'starts_at',
  },
  udder_health_events: {
    label: 'Observaciones de salud de ubre',
    select: 'id,farm_id,animal_id,occurred_at,event_kind,quarter,severity,observations,status,evidence_level,clinical_boundary,created_at,updated_at',
    create: ['animal_id', 'occurred_at', 'event_kind', 'quarter', 'severity', 'observations', 'status', 'evidence_level', 'clinical_boundary'],
    update: ['animal_id', 'occurred_at', 'event_kind', 'quarter', 'severity', 'observations', 'status', 'evidence_level', 'clinical_boundary'],
    userField: 'created_by',
    order: 'occurred_at',
  },
  dairy_forecast_snapshots: {
    label: 'Previsiones lecheras',
    select: 'id,farm_id,fiscal_year,scenario,forecast_input,forecast_output,engine_version,status,confirmed_at,created_at,updated_at',
    order: 'created_at',
  },
  dairy_cuaderno_entries: {
    label: 'Cuaderno de leche',
    select: 'id,farm_id,occurred_at,activity_type,animal_id,tank_id,quantity_liters,description,source_record_type,source_record_id,status,created_at,updated_at',
    create: ['occurred_at', 'activity_type', 'animal_id', 'tank_id', 'quantity_liters', 'description', 'source_record_type', 'source_record_id', 'status'],
    update: ['occurred_at', 'activity_type', 'animal_id', 'tank_id', 'quantity_liters', 'description', 'source_record_type', 'source_record_id', 'status'],
    userField: 'created_by',
    order: 'occurred_at',
  },
  dairy_products: {
    label: 'Productos lácteos',
    select: 'id,farm_id,name,category,base_unit,active,notes,created_at,updated_at',
    create: ['name', 'category', 'base_unit', 'active', 'notes'],
    update: ['name', 'category', 'base_unit', 'active', 'notes'],
    userField: 'created_by',
    order: 'name',
  },
  dairy_batches: {
    label: 'Elaboraciones lácteas',
    select: 'id,farm_id,product_id,batch_code,started_at,completed_at,status,process_notes,withdrawal_reason,confirmed_at,created_at,updated_at',
    create: ['product_id', 'batch_code', 'started_at', 'completed_at', 'status', 'process_notes', 'withdrawal_reason'],
    update: ['product_id', 'batch_code', 'started_at', 'completed_at', 'status', 'process_notes', 'withdrawal_reason'],
    userField: 'created_by',
    order: 'started_at',
  },
  dairy_batch_milk_inputs: {
    label: 'Entradas de leche en elaboraciones',
    select: 'id,farm_id,batch_id,source_kind,tank_id,delivery_id,production_record_id,source_reference,liters,contains_excluded_milk,collected_at,created_at',
    create: ['batch_id', 'source_kind', 'tank_id', 'delivery_id', 'production_record_id', 'source_reference', 'liters', 'contains_excluded_milk', 'collected_at'],
    update: ['source_kind', 'tank_id', 'delivery_id', 'production_record_id', 'source_reference', 'liters', 'contains_excluded_milk', 'collected_at'],
    userField: 'created_by',
    order: 'created_at',
  },
  dairy_batch_ingredients: {
    label: 'Ingredientes de elaboraciones',
    select: 'id,farm_id,batch_id,ingredient_name,supplier_lot,quantity,unit,created_at',
    create: ['batch_id', 'ingredient_name', 'supplier_lot', 'quantity', 'unit'],
    update: ['ingredient_name', 'supplier_lot', 'quantity', 'unit'],
    userField: 'created_by',
    order: 'created_at',
  },
  dairy_batch_outputs: {
    label: 'Salidas y lotes elaborados',
    select: 'id,farm_id,batch_id,product_id,lot_code,quantity,unit,destination,best_before_date,created_at',
    create: ['batch_id', 'product_id', 'lot_code', 'quantity', 'unit', 'destination', 'best_before_date'],
    update: ['lot_code', 'quantity', 'unit', 'destination', 'best_before_date'],
    userField: 'created_by',
    order: 'created_at',
  },
  dairy_inventory_movements: {
    label: 'Existencias de derivados lácteos',
    select: 'id,farm_id,product_id,batch_id,output_id,movement_type,quantity,unit,occurred_at,destination,adjustment_reason,allows_negative_stock,created_at',
    create: ['product_id', 'batch_id', 'output_id', 'movement_type', 'quantity', 'unit', 'occurred_at', 'destination', 'adjustment_reason', 'allows_negative_stock'],
    update: ['destination', 'adjustment_reason', 'allows_negative_stock'],
    userField: 'created_by',
    order: 'occurred_at',
  },
  heat_detections: {
    label: 'Celos',
    select: 'id,farm_id,animal_id,detection_date,intensity,method,notes,expected_heat_end,created_at,updated_at',
    create: ['animal_id', 'detection_date', 'intensity', 'method', 'notes', 'expected_heat_end'],
    update: ['animal_id', 'detection_date', 'intensity', 'method', 'notes', 'expected_heat_end'],
    userField: 'created_by',
    order: 'detection_date',
  },
  breeding_events: {
    label: 'Cubriciones e inseminaciones',
    select: 'id,farm_id,female_id,method,event_date,sire_id,sire_name,semen_batch,technician,expected_birth_date,status,notes,created_at,updated_at',
    create: ['female_id', 'method', 'event_date', 'sire_id', 'sire_name', 'semen_batch', 'technician', 'expected_birth_date', 'status', 'notes'],
    update: ['female_id', 'method', 'event_date', 'sire_id', 'sire_name', 'semen_batch', 'technician', 'expected_birth_date', 'status', 'notes'],
    userField: 'created_by',
    order: 'event_date',
  },
  pregnancy_checks: {
    label: 'Diagnósticos de gestación',
    select: 'id,farm_id,breeding_event_id,animal_id,check_date,method,result,expected_birth_date,notes,created_at,updated_at',
    create: ['breeding_event_id', 'animal_id', 'check_date', 'method', 'result', 'expected_birth_date', 'notes'],
    update: ['breeding_event_id', 'animal_id', 'check_date', 'method', 'result', 'expected_birth_date', 'notes'],
    userField: 'created_by',
    order: 'check_date',
  },
  births: {
    label: 'Partos',
    select: 'id,farm_id,mother_id,breeding_event_id,birth_date,birth_time,birth_place,delivery_type,delivery_difficulty,delivery_intervention,veterinarian_attended,sire_id,sire_name,sire_ear_tag_snapshot,sire_status,complications,assisted_by,notes,created_at,updated_at',
    create: ['mother_id', 'breeding_event_id', 'birth_date', 'birth_time', 'birth_place', 'delivery_type', 'delivery_difficulty', 'delivery_intervention', 'veterinarian_attended', 'sire_id', 'sire_name', 'sire_ear_tag_snapshot', 'sire_status', 'complications', 'assisted_by', 'notes'],
    update: ['mother_id', 'breeding_event_id', 'birth_date', 'birth_time', 'birth_place', 'delivery_type', 'delivery_difficulty', 'delivery_intervention', 'veterinarian_attended', 'sire_id', 'sire_name', 'sire_ear_tag_snapshot', 'sire_status', 'complications', 'assisted_by', 'notes'],
    userField: 'created_by',
    order: 'birth_date',
  },
  birth_offspring: {
    label: 'Crías de partos',
    select: 'id,farm_id,birth_id,animal_id,birth_order,sex,weight_kg,vitality,outcome,suckling_status,notes,created_at',
    create: ['birth_id', 'animal_id', 'birth_order', 'sex', 'weight_kg', 'vitality', 'outcome', 'suckling_status', 'notes'],
    update: ['birth_order', 'sex', 'weight_kg', 'vitality', 'outcome', 'suckling_status', 'notes'],
    userField: 'created_by',
    order: 'created_at',
  },
  weight_records: {
    label: 'Pesadas',
    select: 'id,farm_id,animal_id,weight_kg,weight_date,source,notes,created_at,updated_at',
    create: ['animal_id', 'weight_kg', 'weight_date', 'source', 'notes'],
    update: ['animal_id', 'weight_kg', 'weight_date', 'source', 'notes'],
    userField: 'created_by',
    order: 'weight_date',
  },
  alerts: {
    label: 'Alertas',
    select: 'id,farm_id,type,category,title,description,reference_type,reference_id,due_date,resolved_at,resolved_by,priority,created_at,updated_at',
    create: ['type', 'category', 'title', 'description', 'reference_type', 'reference_id', 'due_date', 'resolved_at', 'priority'],
    update: ['type', 'category', 'title', 'description', 'reference_type', 'reference_id', 'due_date', 'resolved_at', 'priority'],
    userField: 'created_by',
    order: 'created_at',
  },
  feed_products: {
    label: 'Productos de pienso',
    select: 'id,farm_id,name,supplier_name,unit,daily_consumption_kg,notes,created_at,updated_at',
    create: ['name', 'supplier_name', 'unit', 'daily_consumption_kg', 'notes'],
    update: ['name', 'supplier_name', 'unit', 'daily_consumption_kg', 'notes'],
    userField: 'created_by',
    order: 'created_at',
  },
  feed_stock_movements: {
    label: 'Movimientos de pienso',
    select: 'id,farm_id,product_id,transaction_id,type,quantity_kg,movement_date,notes,created_at,updated_at',
    create: ['product_id', 'transaction_id', 'type', 'quantity_kg', 'movement_date', 'notes'],
    update: ['product_id', 'transaction_id', 'type', 'quantity_kg', 'movement_date', 'notes'],
    userField: 'created_by',
    order: 'movement_date',
  },
  pastures: {
    label: 'Parcelas',
    select: 'id,farm_id,name,area_hectares,coordinates,cadastral_reference,province,municipality,polygon,parcel,place_name,centroid_lat,centroid_lng,source,access_notes,water_notes,fencing_status,pasture_status,last_reviewed_at,current_lot_id,notes,created_at,updated_at',
    create: ['name', 'area_hectares', 'coordinates', 'cadastral_reference', 'province', 'municipality', 'polygon', 'parcel', 'place_name', 'centroid_lat', 'centroid_lng', 'source', 'access_notes', 'water_notes', 'fencing_status', 'pasture_status', 'last_reviewed_at', 'current_lot_id', 'notes'],
    update: ['name', 'area_hectares', 'coordinates', 'cadastral_reference', 'province', 'municipality', 'polygon', 'parcel', 'place_name', 'centroid_lat', 'centroid_lng', 'source', 'access_notes', 'water_notes', 'fencing_status', 'pasture_status', 'last_reviewed_at', 'current_lot_id', 'notes'],
    userField: 'created_by',
    order: 'created_at',
  },
  pasture_rotations: {
    label: 'Rotaciones de parcelas',
    select: 'id,farm_id,pasture_id,lot_id,start_date,end_date,notes,created_at,updated_at',
    create: ['pasture_id', 'lot_id', 'start_date', 'end_date', 'notes'],
    update: ['pasture_id', 'lot_id', 'start_date', 'end_date', 'notes'],
    userField: 'created_by',
    order: 'start_date',
  },
  operational_units: {
    label: 'Unidades operativas de pastoreo',
    select: 'id,farm_id,name,area_hectares,description,created_at,updated_at',
    create: ['name', 'area_hectares', 'description'],
    update: ['name', 'area_hectares', 'description'],
    userField: 'created_by',
    order: 'created_at',
  },
  operational_unit_pastures: {
    label: 'Vínculos de parcelas a unidades operativas',
    select: 'id,farm_id,operational_unit_id,pasture_id,created_at',
    create: ['operational_unit_id', 'pasture_id'],
    userField: 'created_by',
    order: 'created_at',
  },
  pasture_sectors: {
    label: 'Sectores de pastoreo',
    select: 'id,farm_id,operational_unit_id,name,sector_kind,area_hectares,notes,created_at,updated_at',
    create: ['operational_unit_id', 'name', 'sector_kind', 'area_hectares', 'notes'],
    update: ['operational_unit_id', 'name', 'sector_kind', 'area_hectares', 'notes'],
    userField: 'created_by',
    order: 'created_at',
  },
  grazing_occupations: {
    label: 'Ocupaciones de pastoreo',
    select: 'id,farm_id,operational_unit_id,sector_id,lot_id,started_at,ended_at,area_hectares,occupation_kind,status,notes,created_at,updated_at',
    create: ['operational_unit_id', 'sector_id', 'lot_id', 'started_at', 'ended_at', 'area_hectares', 'occupation_kind', 'status', 'notes'],
    update: ['operational_unit_id', 'sector_id', 'lot_id', 'started_at', 'ended_at', 'area_hectares', 'occupation_kind', 'status', 'notes'],
    userField: 'created_by',
    order: 'started_at',
  },
  field_activities: {
    label: 'Actividades de campo',
    select: 'id,farm_id,operational_unit_id,sector_id,lot_id,activity_type,incident_category,priority,due_date,planned_date,completed_date,status,provider,notes,created_at,updated_at',
    create: ['operational_unit_id', 'sector_id', 'lot_id', 'activity_type', 'incident_category', 'priority', 'due_date', 'planned_date', 'completed_date', 'status', 'provider', 'notes'],
    update: ['operational_unit_id', 'sector_id', 'lot_id', 'activity_type', 'incident_category', 'priority', 'due_date', 'planned_date', 'completed_date', 'status', 'provider', 'notes'],
    userField: 'created_by',
    order: 'created_at',
  },
  field_mowing_details: {
    label: 'Detalles de siegas',
    select: 'activity_id,farm_id,sector_id,cut_number,cut_date,area_hectares,is_partial,estimated_yield_kg,actual_yield_kg,destination,weather_notes,quality_notes,created_at,updated_at',
    create: ['activity_id', 'sector_id', 'cut_number', 'cut_date', 'area_hectares', 'is_partial', 'estimated_yield_kg', 'actual_yield_kg', 'destination', 'weather_notes', 'quality_notes'],
    update: ['sector_id', 'cut_number', 'cut_date', 'area_hectares', 'is_partial', 'estimated_yield_kg', 'actual_yield_kg', 'destination', 'weather_notes', 'quality_notes'],
    userField: 'created_by',
    primaryKey: 'activity_id',
    order: 'created_at',
  },
  custom_calendar_events: {
    label: 'Eventos de calendario',
    select: 'id,farm_id,title,description,event_date,event_time,created_at,created_by',
    create: ['title', 'description', 'event_date', 'event_time'],
    update: ['title', 'description', 'event_date', 'event_time'],
    userField: 'created_by',
    order: 'event_date',
  },
  notifications: {
    label: 'Notificaciones',
    select: 'id,farm_id,user_id,type,title,body,action_url,read_at,created_at',
    update: ['read_at'],
    order: 'created_at',
  },
  subsidy_farm_opportunity_matches: {
    label: 'Ayudas vinculadas a la explotación',
    select: 'id,farm_id,opportunity_id,match_score,status,fit_reasons,recommended_actions,notified_at,created_at,updated_at',
    update: ['status'],
    order: 'created_at',
  },
  audit_events: {
    label: 'Auditoría',
    select: 'id,farm_id,actor_user_id,actor_type,action,entity_type,entity_id,metadata,created_at',
    order: 'created_at',
  },
};

const tableNames = Object.keys(TABLES) as [string, ...string[]];
const tableNameSchema = z.enum(tableNames);

const DAIRY_TABLES = new Set([
  'dairy_tanks',
  'dairy_lactations',
  'milk_production_records',
  'milk_samples',
  'milk_deliveries',
  'milk_settlements',
  'milk_exclusion_periods',
  'udder_health_events',
  'dairy_forecast_snapshots',
  'dairy_cuaderno_entries',
  'dairy_products',
  'dairy_batches',
  'dairy_batch_milk_inputs',
  'dairy_batch_ingredients',
  'dairy_batch_outputs',
  'dairy_inventory_movements',
]);

const DAIRY_UPDATED_BY_TABLES = new Set([
  'dairy_tanks',
  'dairy_lactations',
  'milk_production_records',
  'milk_samples',
  'milk_deliveries',
  'milk_settlements',
  'milk_exclusion_periods',
  'udder_health_events',
  'dairy_cuaderno_entries',
  'dairy_products',
  'dairy_batches',
]);

const SOFT_DELETE_TABLES = new Set(['animals', 'documents']);
const PROTECTED_DELETE_TABLES = new Set(['farms', 'audit_events']);

const FOREIGN_KEY_TABLES: Record<string, string | ((table?: string) => string)> = {
  animal_id: 'animals',
  mother_id: 'animals',
  female_id: 'animals',
  sire_id: 'animals',
  lot_id: 'lots',
  current_lot_id: 'lots',
  document_id: 'documents',
  contact_id: 'contacts',
  buyer_contact_id: 'contacts',
  transaction_id: 'transactions',
  medication_id: 'medications',
  treatment_id: 'treatments',
  tank_id: 'dairy_tanks',
  delivery_id: 'milk_deliveries',
  lactation_id: 'dairy_lactations',
  breeding_event_id: 'breeding_events',
  birth_id: 'births',
  batch_id: 'dairy_batches',
  output_id: 'dairy_batch_outputs',
  production_record_id: 'milk_production_records',
  pasture_id: 'pastures',
  operational_unit_id: 'operational_units',
  sector_id: 'pasture_sectors',
  activity_id: 'field_activities',
  product_id: (table) => (table === 'feed_stock_movements' ? 'feed_products' : 'dairy_products'),
};

function pickAllowed(input: Record<string, unknown>, allowed: string[]) {
  return Object.fromEntries(
    allowed
      .filter((key) => Object.prototype.hasOwnProperty.call(input, key))
      .map((key) => [key, input[key]]),
  );
}

async function validateForeignReferences(
  allowedFarmId: string,
  payload: Record<string, unknown>,
  targetTable?: string,
) {
  const supabase = createAdminClient();
  for (const [field, resolver] of Object.entries(FOREIGN_KEY_TABLES)) {
    const value = payload[field];
    if (typeof value !== 'string' || !value.trim()) continue;
    const refTable = typeof resolver === 'function' ? resolver(targetTable) : resolver;
    let query = supabase.from(refTable).select('id')
      .eq('farm_id', allowedFarmId).eq('id', value);
    if (SOFT_DELETE_TABLES.has(refTable)) query = query.is('deleted_at', null);
    const { data: related, error } = await query.maybeSingle();
    if (error || !related) throw new Error(`mcp_invalid_reference:${field}`);
  }
}

function hasAccess(current: McpAccessLevel, operation: Operation) {
  if (operation === 'read') return true;
  if (operation === 'delete') return current === 'admin';
  return current === 'write' || current === 'admin';
}

function denied(operation: Operation, accessLevel: McpAccessLevel) {
  return {
    content: [{
      type: "text" as const,
      text: `Error: este token tiene acceso '${accessLevel}' y no puede ejecutar '${operation}'. Crea un token con más permisos si quieres permitirlo.`,
    }],
  };
}

function assertFarmAccess(farmId: string, allowedFarmId: string) {
  if (farmId !== allowedFarmId) {
    throw new Error(`No tienes permiso para acceder a la explotación ${farmId}`);
  }
}

async function assertMcpDairyFarm(farmId: string, allowedFarmId: string) {
  assertFarmAccess(farmId, allowedFarmId);
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from('farms')
    .select('farm_type')
    .eq('id', farmId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (data?.farm_type !== 'dairy_cattle') throw new Error('dairy_farm_required');
  return supabase;
}

function toolError(error: unknown, prefix = 'Error') {
  return {
    content: [{
      type: 'text' as const,
      text: `${prefix}: ${error instanceof Error ? error.message : String(error)}`,
    }],
  };
}

const SENSITIVE_MCP_READ_TABLES = new Set([
  'transactions',
  'documents',
  'contacts',
  'audit_events',
]);

async function audit(input: {
  farmId: string;
  userId: string;
  keyId?: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
}) {
  await recordAuditEventAdmin({
    farmId: input.farmId,
    actorUserId: input.userId,
    actorType: 'system',
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId ?? null,
    metadata: {
      source: 'mcp',
      ...(input.keyId ? { keyId: input.keyId } : {}),
      ...input.metadata,
    },
  });
}

export function createMcpServer(userId: string, allowedFarmId: string, accessLevel: McpAccessLevel = 'read', keyId?: string) {
  const server = new McpServer({
    name: "Gandeo",
    version: "1.4.0"
  });


  const webConfirmationTools = new Set(['record_milk_delivery', 'manage_dairy_lactation', 'record_udder_health', 'create_dairy_tank', 'create_medication', 'create_pasture']);
  const isAdminKey = accessLevel === 'admin';
  const adminWriteTools = [
    'create_record',
    'update_record',
    'delete_record',
    'upload_document',
    'create_medication',
    'create_pasture',
    'record_milk_production',
    'record_milk_sample',
    'record_milk_delivery',
    'manage_dairy_lactation',
    'record_udder_health',
    'create_dairy_tank',
  ];
  const standardWriteTools = [
    'record_milk_production',
    'record_milk_sample',
    'upload_document',
    'update_record:notifications.read_at',
  ];

  // Recheck the credential inside every callback; a long-lived SSE connection is not authorization.
  // Admin keys explicitly unlock full farm-scoped operational CRUD & domain tools, audited as mcp.*.
  const guardedTool: typeof server.tool = ((...args: unknown[]) => {
    const toolName = String(args[0]);
    if (webConfirmationTools.has(toolName) && !isAdminKey) {
      args[1] = 'Operación restringida en claves read/write: requiere confirmación web en Gandeo o una clave MCP Administrador.';
    }
    const callback = args[args.length - 1] as (...input: unknown[]) => Promise<unknown>;
    args[args.length - 1] = async (...input: unknown[]) => {
      try {
        if (!keyId) throw new Error('mcp_key_required');
        await assertMcpAuthorization({ keyId, userId, farmId: allowedFarmId, accessLevel });
        if (webConfirmationTools.has(toolName) && !isAdminKey) {
          throw new Error('mcp_web_confirmation_required: esta operación requiere revisión y confirmación en Gandeo desde su formulario web o una clave MCP Administrador');
        }
        const payload = input[0] as Record<string, unknown> | undefined;
        if (payload?.farm_id) assertFarmAccess(String(payload.farm_id), allowedFarmId);
        if (payload && typeof payload.farm_id === 'string') {
          await validateForeignReferences(allowedFarmId, payload);
        }
        return await callback(...input);
      } catch (error) {
        return { ...toolError(error), isError: true };
      }
    };
    return (server.tool as (...values: unknown[]) => unknown).apply(server, args);
  }) as typeof server.tool;

  guardedTool(
    "describe_access",
    "Describe el nivel de acceso de este token MCP y las tablas disponibles.",
    {},
    async () => ({
      content: [{
        type: "text",
        text: JSON.stringify({
          access_level: accessLevel,
          farm_id: allowedFarmId,
          can_read: true,
          can_create: hasAccess(accessLevel, 'create'),
          can_update: hasAccess(accessLevel, 'update'),
          can_delete: isAdminKey,
          allowed_write_tools: isAdminKey
            ? adminWriteTools
            : accessLevel === 'write'
              ? standardWriteTools
              : [],
          web_confirmation_tools: isAdminKey ? [] : [...webConfirmationTools],
          generic_writes: isAdminKey
            ? 'all whitelisted operational tables scoped to farm_id (audited as mcp.*)'
            : 'notifications.read_at only; business changes require a domain tool, review in Gandeo, or an admin MCP key',
          soft_delete_tables: [...SOFT_DELETE_TABLES],
          protected_tables: [...PROTECTED_DELETE_TABLES],
          tables: Object.fromEntries(Object.entries(TABLES).map(([key, config]) => [key, config.label])),
        }, null, 2),
      }],
    }),
  );

  guardedTool(
    "list_farms",
    "Lista las explotaciones disponibles para este token.",
    {},
    async () => {
      const supabase = createAdminClient();
      const { data, error } = await supabase
        .from('farms')
        .select(TABLES.farms.select)
        .eq('id', allowedFarmId);

      if (error) return { content: [{ type: "text", text: `Error: ${error.message}` }] };
      return { content: [{ type: "text", text: JSON.stringify(data ?? [], null, 2) }] };
    },
  );

  guardedTool(
    "list_records",
    "Lista registros de cualquier tabla operativa permitida de la explotación. Usa describe_access para ver tablas.",
    {
      farm_id: z.string().describe("ID de la explotación"),
      table: tableNameSchema.describe("Tabla operativa de Gandeo"),
      limit: z.number().int().min(1).max(500).optional().describe("Máximo de registros, por defecto 100"),
    },
    async ({ farm_id, table, limit }) => {
      try {
        assertFarmAccess(farm_id, allowedFarmId);
        if (DAIRY_TABLES.has(table)) await assertMcpDairyFarm(farm_id, allowedFarmId);
        const config = TABLES[table];
        const supabase = createAdminClient();
        let query = supabase.from(table).select(config.select).limit(limit ?? 100);

        query = table === 'farms'
          ? query.eq('id', allowedFarmId)
          : query.eq('farm_id', farm_id);

        if (table === 'notifications') query = query.eq('user_id', userId);
        if (['animals', 'documents'].includes(table)) query = query.is('deleted_at', null);

        if (config.order) {
          query = query.order(config.order, { ascending: table === 'medications' || table === 'farms' });
        }

        const { data, error } = await query;
        if (error) return { content: [{ type: "text", text: `Error: ${error.message}` }] };
        if (SENSITIVE_MCP_READ_TABLES.has(table)) {
          await audit({
            farmId: allowedFarmId,
            userId,
            keyId,
            action: 'mcp.records.read',
            entityType: table,
            metadata: { table, rowCount: data?.length ?? 0, limit: limit ?? 100 },
          });
        }
        return { content: [{ type: "text", text: JSON.stringify(data ?? [], null, 2) }] };
      } catch (error) {
        return { content: [{ type: "text", text: `Error: ${error instanceof Error ? error.message : String(error)}` }] };
      }
    },
  );

  guardedTool(
    "get_farm_snapshot",
    "Devuelve un resumen amplio de la explotación con los módulos principales de Gandeo.",
    {
      farm_id: z.string().describe("ID de la explotación"),
      limit_per_table: z.number().int().min(1).max(100).optional().describe("Registros por tabla, por defecto 25"),
    },
    async ({ farm_id, limit_per_table }) => {
      try {
        assertFarmAccess(farm_id, allowedFarmId);
        const supabase = createAdminClient();
        const limit = limit_per_table ?? 25;
        const snapshot: Record<string, unknown> = {};
        const { data: farm, error: farmError } = await supabase
          .from('farms')
          .select('farm_type')
          .eq('id', farm_id)
          .maybeSingle();
        if (farmError) throw new Error(farmError.message);

        const isDairyFarm = farm?.farm_type === 'dairy_cattle';
        const eligibleTables = tableNames.filter((table) => !DAIRY_TABLES.has(table) || isDairyFarm);
        const entries = await Promise.all(
          eligibleTables.map(async (table) => {
            const config = TABLES[table];
            let query = supabase.from(table).select(config.select).limit(limit);
            query = table === 'farms' ? query.eq('id', allowedFarmId) : query.eq('farm_id', farm_id);
            if (table === 'notifications') query = query.eq('user_id', userId);
            if (SOFT_DELETE_TABLES.has(table)) query = query.is('deleted_at', null);
            if (config.order) {
              query = query.order(config.order, { ascending: table === 'medications' || table === 'farms' });
            }
            const { data, error } = await query;
            return [table, error ? { error: error.message } : data ?? []] as const;
          }),
        );
        for (const [table, value] of entries) {
          snapshot[table] = value;
        }
        snapshot._meta = {
          farm_type: farm?.farm_type ?? 'unknown',
          included_tables: eligibleTables.length,
          skipped_dairy_tables: isDairyFarm ? 0 : DAIRY_TABLES.size,
        };

        await audit({
          farmId: allowedFarmId,
          userId,
          keyId,
          action: 'mcp.farm_snapshot.read',
          entityType: 'farm',
          entityId: allowedFarmId,
          metadata: { limitPerTable: limit, tableCount: eligibleTables.length },
        });

        return { content: [{ type: "text", text: JSON.stringify(snapshot, null, 2) }] };
      } catch (error) {
        return { content: [{ type: "text", text: `Error: ${error instanceof Error ? error.message : String(error)}` }] };
      }
    },
  );

  guardedTool(
    "list_animals",
    "Lista los animales activos de una explotación.",
    {
      farm_id: z.string().describe("ID de la explotación"),
      limit: z.number().int().min(1).max(500).optional(),
    },
    async ({ farm_id, limit }) => {
      try {
        assertFarmAccess(farm_id, allowedFarmId);
        const supabase = createAdminClient();
        const { data, error } = await supabase
          .from('animals')
          .select(TABLES.animals.select)
          .eq('farm_id', farm_id)
          .eq('status', 'active')
          .is('deleted_at', null)
          .order('created_at', { ascending: false })
          .limit(limit ?? 100);

        if (error) return { content: [{ type: "text", text: `Error: ${error.message}` }] };
        return { content: [{ type: "text", text: JSON.stringify(data ?? [], null, 2) }] };
      } catch (error) {
        return { content: [{ type: "text", text: `Error: ${error instanceof Error ? error.message : String(error)}` }] };
      }
    },
  );

  guardedTool(
    "list_medications",
    "Lista los medicamentos registrados en una explotación.",
    {
      farm_id: z.string().describe("ID de la explotación"),
    },
    async ({ farm_id }) => {
      try {
        assertFarmAccess(farm_id, allowedFarmId);
        const supabase = createAdminClient();
        const { data, error } = await supabase
          .from('medications')
          .select(TABLES.medications.select)
          .eq('farm_id', farm_id)
          .order('name');

        if (error) return { content: [{ type: "text", text: `Error: ${error.message}` }] };
        return { content: [{ type: "text", text: JSON.stringify(data ?? [], null, 2) }] };
      } catch (error) {
        return { content: [{ type: "text", text: `Error: ${error instanceof Error ? error.message : String(error)}` }] };
      }
    },
  );

  guardedTool(
    "create_record",
    "Crea un registro en una tabla operativa permitida. En claves Administrador admite cualquier tabla operativa permitida de la explotación (auditada como mcp.create); en claves write permanece bloqueada.",
    {
      farm_id: z.string().describe("ID de la explotación"),
      table: tableNameSchema.describe("Tabla destino"),
      data: z.record(z.string(), z.unknown()).describe("Campos del registro. Solo se aceptan campos permitidos para esa tabla."),
    },
    async ({ farm_id, table, data }) => {
      if (!hasAccess(accessLevel, 'create')) return denied('create', accessLevel);
      try {
        assertFarmAccess(farm_id, allowedFarmId);
        if (DAIRY_TABLES.has(table)) await assertMcpDairyFarm(farm_id, allowedFarmId);
        if (!isAdminKey) {
          throw new Error(`La tabla ${table} requiere un borrador y confirmación en Gandeo o una clave MCP Administrador; create_record no escribe datos de negocio con claves write`);
        }
        const config = TABLES[table];
        if (!config.create || table === 'farms' || table === 'audit_events') {
          throw new Error(`La tabla ${table} no admite creación desde MCP`);
        }
        const allowedData = pickAllowed(data, config.create);
        if (Object.keys(allowedData).length === 0) {
          throw new Error(`No hay campos permitidos para crear en ${table}`);
        }
        await validateForeignReferences(allowedFarmId, allowedData, table);
        const payload: Record<string, unknown> = {
          farm_id,
          ...allowedData,
        };
        if (config.userField) payload[config.userField] = userId;
        if (DAIRY_UPDATED_BY_TABLES.has(table)) payload.updated_by = userId;

        const supabase = createAdminClient();
        const { data: created, error } = await supabase
          .from(table)
          .insert(payload)
          .select(config.select)
          .single();
        if (error) return { ...toolError(error), isError: true };
        const createdRecord = created as { id?: string; activity_id?: string } | null;
        await audit({
          farmId: farm_id,
          userId,
          keyId,
          action: 'mcp.create',
          entityType: table,
          entityId: createdRecord?.id ?? createdRecord?.activity_id ?? null,
          metadata: { table, fields: Object.keys(allowedData) },
        });
        return { content: [{ type: "text" as const, text: JSON.stringify(created, null, 2) }] };
      } catch (error) {
        return { ...toolError(error), isError: true };
      }
    },
  );

  guardedTool(
    "update_record",
    "Actualiza un registro de una tabla operativa permitida. En claves Administrador admite cualquier tabla operativa permitida (auditada como mcp.update); en claves write solo permite marcar notificaciones propias como leídas.",
    {
      farm_id: z.string().describe("ID de la explotación"),
      table: tableNameSchema.describe("Tabla destino"),
      id: z.string().describe("ID del registro"),
      data: z.record(z.string(), z.unknown()).describe("Campos a actualizar. Solo se aceptan campos permitidos para esa tabla."),
    },
    async ({ farm_id, table, id, data }) => {
      if (!hasAccess(accessLevel, 'update')) return denied('update', accessLevel);
      try {
        assertFarmAccess(farm_id, allowedFarmId);
        if (DAIRY_TABLES.has(table)) await assertMcpDairyFarm(farm_id, allowedFarmId);
        const config = TABLES[table];
        const supabase = createAdminClient();

        if (table === 'notifications') {
          if (Object.keys(data).some((field) => field !== 'read_at')) {
            throw new Error('En notifications solo se permite actualizar read_at');
          }
          const { data: updated, error } = await supabase.from(table)
            .update({ read_at: new Date().toISOString() })
            .eq('farm_id', farm_id).eq('user_id', userId).eq('id', id)
            .select(config.select).single();
          if (error) throw new Error(error.message);
          await audit({ farmId: farm_id, userId, keyId, action: 'mcp.update', entityType: table, entityId: id, metadata: { fields: ['read_at'] } });
          return { content: [{ type: 'text' as const, text: JSON.stringify(updated, null, 2) }] };
        }

        if (!isAdminKey) {
          throw new Error(`La tabla ${table} requiere revisión y confirmación en Gandeo o una clave MCP Administrador`);
        }
        if (!config.update || table === 'audit_events') {
          throw new Error(`La tabla ${table} no admite actualización desde MCP`);
        }
        const payload = pickAllowed(data, config.update);
        if (Object.keys(payload).length === 0) {
          throw new Error('No hay campos permitidos para actualizar');
        }
        await validateForeignReferences(allowedFarmId, payload, table);
        if (DAIRY_UPDATED_BY_TABLES.has(table)) payload.updated_by = userId;

        const pk = config.primaryKey ?? 'id';
        let query = supabase.from(table).update(payload);
        query = table === 'farms'
          ? query.eq('id', allowedFarmId)
          : query.eq('farm_id', farm_id).eq(pk, id);
        if (SOFT_DELETE_TABLES.has(table)) query = query.is('deleted_at', null);

        const { data: updated, error } = await query.select(config.select).single();
        if (error) return { ...toolError(error), isError: true };
        await audit({
          farmId: farm_id,
          userId,
          keyId,
          action: 'mcp.update',
          entityType: table,
          entityId: table === 'farms' ? allowedFarmId : id,
          metadata: { table, fields: Object.keys(payload) },
        });
        return { content: [{ type: 'text' as const, text: JSON.stringify(updated, null, 2) }] };
      } catch (error) {
        return { ...toolError(error), isError: true };
      }
    },
  );

  guardedTool(
    "delete_record",
    "Borra un registro de una tabla operativa permitida. Requiere acceso Administrador. En animals y documents realiza borrado lógico (papelera); farms y audit_events están protegidas.",
    {
      farm_id: z.string().describe("ID de la explotación"),
      table: tableNameSchema.describe("Tabla destino"),
      id: z.string().describe("ID del registro"),
    },
    async ({ farm_id, table, id }) => {
      if (!hasAccess(accessLevel, 'delete')) return denied('delete', accessLevel);
      try {
        assertFarmAccess(farm_id, allowedFarmId);
        if (DAIRY_TABLES.has(table)) await assertMcpDairyFarm(farm_id, allowedFarmId);
        if (PROTECTED_DELETE_TABLES.has(table)) {
          throw new Error(`La tabla ${table} está protegida y no admite borrado desde MCP`);
        }

        const supabase = createAdminClient();
        const softDelete = SOFT_DELETE_TABLES.has(table);
        if (softDelete) {
          const trashTime = new Date();
          const purgeAfter = new Date(trashTime.getTime() + 30 * 24 * 60 * 60 * 1000);
          const { data: trashed, error } = await supabase
            .from(table)
            .update({
              deleted_at: trashTime.toISOString(),
              deleted_by: userId,
              purge_after: purgeAfter.toISOString(),
            })
            .eq('farm_id', farm_id)
            .eq('id', id)
            .is('deleted_at', null)
            .select('id')
            .maybeSingle();
          if (error) return { ...toolError(error), isError: true };
          if (!trashed) throw new Error('record_not_found');
          await audit({
            farmId: farm_id,
            userId,
            keyId,
            action: 'mcp.delete',
            entityType: table,
            entityId: id,
            metadata: { table, softDelete: true },
          });
          return { content: [{ type: "text" as const, text: JSON.stringify({ deleted: true, soft_deleted: true, table, id }, null, 2) }] };
        }

        const pk = TABLES[table].primaryKey ?? 'id';
        let query = supabase.from(table).delete().eq('farm_id', farm_id).eq(pk, id);
        if (table === 'notifications') query = query.eq('user_id', userId);
        const { data: deleted, error } = await query.select(pk).maybeSingle();
        if (error) return { ...toolError(error), isError: true };
        if (!deleted) throw new Error('record_not_found');
        await audit({
          farmId: farm_id,
          userId,
          keyId,
          action: 'mcp.delete',
          entityType: table,
          entityId: id,
          metadata: { table, softDelete: false },
        });
        return { content: [{ type: "text" as const, text: JSON.stringify({ deleted: true, soft_deleted: false, table, id }, null, 2) }] };
      } catch (error) {
        return { ...toolError(error), isError: true };
      }
    },
  );

  guardedTool(
    'record_milk_production',
    'Registra un control lechero diario validado. Los nuevos controles quedan como borrador hasta su confirmación en Gandeo.',
    {
      farm_id: z.string().describe('ID de la explotación lechera'),
      scope: z.enum(['tank', 'animal']).describe('Ámbito del control: tanque o animal'),
      liters: z.number().positive().describe('Litros registrados'),
      record_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe('Fecha del control (YYYY-MM-DD)'),
      shift: z.enum(['morning', 'evening', 'unique']).describe('Turno: mañana, tarde o único'),
      animal_id: z.string().min(1).optional().describe('ID del animal cuando scope=animal'),
      tank_id: z.string().min(1).optional().describe('ID del tanque cuando scope=tank'),
      notes: z.string().optional().describe('Notas del control'),
    },
    async (input) => {
      if (!hasAccess(accessLevel, 'create')) return denied('create', accessLevel);
      try {
        const supabase = await assertMcpDairyFarm(input.farm_id, allowedFarmId);
        if (input.scope === 'tank' && (!input.tank_id || input.animal_id)) {
          throw new Error('milk_record_tank_required');
        }
        if (input.scope === 'animal' && (!input.animal_id || input.tank_id)) {
          throw new Error('milk_record_lactation_required');
        }

        const normalizedShift = input.shift === 'evening' ? 'afternoon' : input.shift === 'unique' ? 'daily' : 'morning';
        let lactation: { id: string; animalId: string; startDate: string; closedDate: string | null } | null = null;

        if (input.scope === 'tank') {
          const { data: tank, error } = await supabase
            .from('dairy_tanks')
            .select('id')
            .eq('farm_id', input.farm_id)
            .eq('id', input.tank_id!)
            .eq('status', 'active')
            .maybeSingle();
          if (error) throw new Error(error.message);
          if (!tank) throw new Error('milk_record_tank_invalid');
        } else {
          const { data: activeLactation, error } = await supabase
            .from('dairy_lactations')
            .select('id,animal_id,start_date,closed_date')
            .eq('farm_id', input.farm_id)
            .eq('animal_id', input.animal_id!)
            .eq('status', 'active')
            .maybeSingle();
          if (error) throw new Error(error.message);
          if (!activeLactation) throw new Error('milk_record_lactation_required');
          lactation = {
            id: String(activeLactation.id),
            animalId: String(activeLactation.animal_id),
            startDate: String(activeLactation.start_date),
            closedDate: activeLactation.closed_date ? String(activeLactation.closed_date) : null,
          };
        }

        const normalized = validateMilkProductionRecord({
          scope: input.scope,
          liters: input.liters,
          recordDate: input.record_date,
          shift: normalizedShift,
          tankId: input.tank_id,
          animalId: input.animal_id,
          lactation,
        });
        const { data, error } = await supabase
          .from('milk_production_records')
          .insert({
            farm_id: input.farm_id,
            record_date: normalized.recordDate,
            shift: normalized.shift,
            liters: normalized.liters,
            scope: normalized.scope,
            tank_id: normalized.tankId,
            animal_id: normalized.animalId,
            lactation_id: normalized.lactationId,
            source: 'api_future',
            status: 'draft',
            notes: input.notes?.trim() || null,
            created_by: userId,
            updated_by: userId,
          })
          .select(TABLES.milk_production_records.select)
          .single();
        if (error) throw new Error(error.message);
        const entityId = (data as { id?: string } | null)?.id;
        await audit({
          farmId: input.farm_id,
          userId,
          keyId,
          action: 'mcp.dairy.milk_production_recorded',
          entityType: 'milk_production_records',
          entityId,
          metadata: { scope: input.scope, status: 'draft' },
        });
        return { content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }] };
      } catch (error) {
        return toolError(error);
      }
    },
  );

  guardedTool(
    'record_milk_delivery',
    'Registra una recogida de leche y sus tanques vaciados mediante una operación transaccional.',
    {
      farm_id: z.string().describe('ID de la explotación lechera'),
      collected_at: z.string().describe('Fecha y hora de recogida en ISO 8601'),
      liters: z.number().positive().describe('Litros recogidos'),
      tank_ids: z.array(z.string().min(1)).min(1).describe('IDs de los tanques vaciados'),
      buyer_contact_id: z.string().min(1).optional().describe('Contacto comprador'),
      temperature_c: z.number().optional().describe('Temperatura de la leche'),
      operator_name: z.string().optional().describe('Nombre del operador'),
      tanker_identifier: z.string().optional().describe('Identificador de la cisterna'),
      receipt_number: z.string().optional().describe('Número de albarán o recibo'),
      sample_taken: z.boolean().optional().describe('Si se tomó muestra'),
    },
    async (input) => {
      if (!hasAccess(accessLevel, 'create')) return denied('create', accessLevel);
      try {
        const supabase = await assertMcpDairyFarm(input.farm_id, allowedFarmId);
        if (Number.isNaN(Date.parse(input.collected_at))) throw new Error('milk_delivery_date_invalid');
        const { data, error } = await supabase.rpc('mcp_create_milk_delivery_with_tanks', {
          target_farm_id: input.farm_id,
          actor_user_id: userId,
          delivery_input: {
            collectedAt: input.collected_at,
            liters: input.liters,
            buyerContactId: input.buyer_contact_id || null,
            temperatureC: input.temperature_c ?? null,
            operatorName: input.operator_name?.trim() || null,
            tankerIdentifier: input.tanker_identifier?.trim() || null,
            receiptNumber: input.receipt_number?.trim() || null,
            sampleTaken: input.sample_taken ?? null,
            status: 'collected',
          },
          target_tank_ids: input.tank_ids,
        });
        if (error) throw new Error(error.message);
        const deliveryId = String(data);
        const { data: delivery, error: deliveryError } = await supabase
          .from('milk_deliveries')
          .select(TABLES.milk_deliveries.select)
          .eq('farm_id', input.farm_id)
          .eq('id', deliveryId)
          .single();
        if (deliveryError) throw new Error(deliveryError.message);
        await audit({
          farmId: input.farm_id,
          userId,
          keyId,
          action: 'mcp.dairy.milk_delivery_recorded',
          entityType: 'milk_deliveries',
          entityId: deliveryId,
          metadata: { tankCount: input.tank_ids.length },
        });
        return { content: [{ type: 'text' as const, text: JSON.stringify(delivery, null, 2) }] };
      } catch (error) {
        return toolError(error);
      }
    },
  );

  guardedTool(
    'manage_dairy_lactation',
    'Abre una lactación o realiza una transición validada a seca, cerrada o cancelada.',
    {
      farm_id: z.string().describe('ID de la explotación lechera'),
      operation: z.enum(['open', 'dry', 'closed', 'cancelled']).describe('Operación sobre el ciclo'),
      animal_id: z.string().min(1).optional().describe('ID del animal al abrir'),
      lactation_number: z.number().int().positive().optional().describe('Número de lactación al abrir'),
      start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('Inicio de lactación (YYYY-MM-DD)'),
      lactation_id: z.string().min(1).optional().describe('ID de la lactación al hacer transición'),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('Fecha de transición (YYYY-MM-DD)'),
      reason: z.string().optional().describe('Motivo de la transición'),
      notes: z.string().optional().describe('Notas de apertura'),
    },
    async (input) => {
      if (!hasAccess(accessLevel, 'create')) return denied('create', accessLevel);
      try {
        const supabase = await assertMcpDairyFarm(input.farm_id, allowedFarmId);
        if (input.operation === 'open') {
          if (!input.animal_id || input.lactation_number === undefined || !input.start_date) {
            throw new Error('dairy_lactation_input_required');
          }
          const { data: animal, error: animalError } = await supabase
            .from('animals')
            .select('sex')
            .eq('farm_id', input.farm_id)
            .eq('id', input.animal_id)
            .is('deleted_at', null)
            .maybeSingle();
          if (animalError) throw new Error(animalError.message);
          if (!animal) throw new Error('animal_not_found');
          const normalized = validateDairyLactation({
            animalSex: String(animal.sex),
            lactationNumber: input.lactation_number,
            startDate: input.start_date,
          });
          const { data, error } = await supabase
            .from('dairy_lactations')
            .insert({
              farm_id: input.farm_id,
              animal_id: input.animal_id,
              lactation_number: normalized.lactationNumber,
              start_date: normalized.startDate,
              notes: input.notes?.trim() || null,
              source: 'manual',
              status: 'active',
              created_by: userId,
              updated_by: userId,
            })
            .select(TABLES.dairy_lactations.select)
            .single();
          if (error) throw new Error(error.code === '23505' ? 'dairy_lactation_already_open' : error.message);
          const entityId = (data as { id?: string } | null)?.id;
          await audit({ farmId: input.farm_id, userId, keyId, action: 'mcp.dairy.lactation_opened', entityType: 'dairy_lactations', entityId });
          return { content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }] };
        }

        if (!input.lactation_id || !input.date) throw new Error('dairy_lactation_transition_input_required');
        const { data: lactation, error: lactationError } = await supabase
          .from('dairy_lactations')
          .select('id,status,start_date,dry_date,closed_date')
          .eq('farm_id', input.farm_id)
          .eq('id', input.lactation_id)
          .maybeSingle();
        if (lactationError) throw new Error(lactationError.message);
        if (!lactation) throw new Error('dairy_lactation_not_found');
        if (!['active', 'dry'].includes(String(lactation.status)) || (input.operation === 'dry' && lactation.status !== 'active')) {
          throw new Error('dairy_lactation_transition_invalid');
        }
        const today = new Date().toISOString().slice(0, 10);
        if (input.date < String(lactation.start_date) || input.date > today) throw new Error('dairy_lactation_dates_invalid');
        if (input.operation === 'cancelled' && !input.reason?.trim()) throw new Error('dairy_lactation_cancel_reason_required');

        const update = input.operation === 'dry'
          ? { status: 'dry', dry_date: input.date, close_reason: input.reason?.trim() || null }
          : input.operation === 'closed'
            ? { status: 'closed', closed_date: input.date, close_reason: input.reason?.trim() || null }
            : { status: 'cancelled', closed_date: input.date, close_reason: input.reason!.trim() };
        const { data, error } = await supabase
          .from('dairy_lactations')
          .update({ ...update, updated_by: userId })
          .eq('farm_id', input.farm_id)
          .eq('id', input.lactation_id)
          .select(TABLES.dairy_lactations.select)
          .single();
        if (error) throw new Error(error.message);
        await audit({
          farmId: input.farm_id,
          userId,
          keyId,
          action: `mcp.dairy.lactation_${input.operation}`,
          entityType: 'dairy_lactations',
          entityId: input.lactation_id,
          metadata: { date: input.date, reasonProvided: Boolean(input.reason?.trim()) },
        });
        return { content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }] };
      } catch (error) {
        return toolError(error);
      }
    },
  );

  guardedTool(
    'record_udder_health',
    'Registra una observación de salud de ubre sin emitir diagnóstico; puede enlazar un tratamiento y crear su separación de leche.',
    {
      farm_id: z.string().describe('ID de la explotación lechera'),
      animal_id: z.string().min(1).describe('ID del animal'),
      occurred_at: z.string().describe('Fecha y hora de observación en ISO 8601'),
      event_kind: z.enum(['clinical_mastitis', 'subclinical_indicator', 'injury', 'edema', 'other']).optional(),
      quarter: z.enum(['front_left', 'front_right', 'rear_left', 'rear_right', 'multiple', 'unknown']).optional(),
      severity: z.enum(['mild', 'moderate', 'severe', 'unknown']).optional(),
      observations: z.string().min(1).describe('Observación objetiva'),
      treatment_id: z.string().min(1).optional().describe('Tratamiento existente que origina retirada de leche'),
    },
    async (input) => {
      if (!hasAccess(accessLevel, 'create')) return denied('create', accessLevel);
      try {
        const supabase = await assertMcpDairyFarm(input.farm_id, allowedFarmId);
        if (Number.isNaN(Date.parse(input.occurred_at))) throw new Error('udder_health_date_invalid');
        let milkWithdrawalEnd: string | null = null;
        if (input.treatment_id) {
          const { data: treatment, error } = await supabase
            .from('treatments')
            .select('id,withdrawal_end_date_milk,withdrawal_end_date')
            .eq('farm_id', input.farm_id)
            .eq('id', input.treatment_id)
            .maybeSingle();
          if (error) throw new Error(error.message);
          if (!treatment) throw new Error('treatment_not_found');
          milkWithdrawalEnd = treatment.withdrawal_end_date_milk ?? treatment.withdrawal_end_date ?? null;
        }
        const { data: event, error: eventError } = await supabase
          .from('udder_health_events')
          .insert({
            farm_id: input.farm_id,
            animal_id: input.animal_id,
            occurred_at: input.occurred_at,
            event_kind: input.event_kind ?? 'clinical_mastitis',
            quarter: input.quarter ?? null,
            severity: input.severity ?? 'unknown',
            observations: input.observations.trim(),
            treatment_id: input.treatment_id ?? null,
            status: 'open',
            source: 'manual',
            evidence_level: 'observed',
            clinical_boundary: 'not_a_diagnosis',
            created_by: userId,
            updated_by: userId,
          })
          .select(TABLES.udder_health_events.select)
          .single();
        if (eventError) throw new Error(eventError.message);
        const eventId = (event as { id?: string } | null)?.id;
        let exclusionId: string | null = null;
        if (milkWithdrawalEnd && eventId && Date.parse(milkWithdrawalEnd) > Date.parse(input.occurred_at)) {
          const { data: exclusion, error: exclusionError } = await supabase
            .from('milk_exclusion_periods')
            .insert({
              farm_id: input.farm_id,
              animal_id: input.animal_id,
              treatment_id: input.treatment_id ?? null,
              udder_health_event_id: eventId,
              starts_at: input.occurred_at,
              expected_ends_at: `${milkWithdrawalEnd}T00:00:00.000Z`,
              origin: 'udder_health',
              reason: 'Periodo de retirada asociado a observación de ubre',
              destination: 'separated',
              status: 'active',
              created_by: userId,
              updated_by: userId,
            })
            .select('id')
            .single();
          if (exclusionError) {
            await supabase.from('udder_health_events').delete().eq('farm_id', input.farm_id).eq('id', eventId);
            throw new Error(exclusionError.message);
          }
          exclusionId = exclusion?.id ? String(exclusion.id) : null;
        }
        await audit({
          farmId: input.farm_id,
          userId,
          keyId,
          action: 'mcp.dairy.udder_health_recorded',
          entityType: 'udder_health_events',
          entityId: eventId,
          metadata: { exclusionId },
        });
        return { content: [{ type: 'text' as const, text: JSON.stringify({ event, milk_exclusion_id: exclusionId }, null, 2) }] };
      } catch (error) {
        return toolError(error);
      }
    },
  );

  guardedTool(
    'record_milk_sample',
    'Registra una analítica de leche como borrador revisable, conservando el contexto y sus resultados.',
    {
      farm_id: z.string().describe('ID de la explotación lechera'),
      context: z.enum(['tank', 'animal', 'bulk_tanker']).describe('Contexto: tanque, animal o cisterna'),
      sampled_at: z.string().describe('Fecha y hora de toma en ISO 8601'),
      tank_id: z.string().min(1).optional(),
      animal_id: z.string().min(1).optional(),
      delivery_id: z.string().min(1).optional(),
      sample_code: z.string().optional(),
      laboratory: z.string().optional(),
      fat_percent: z.number().optional(),
      protein_percent: z.number().optional(),
      lactose_percent: z.number().optional(),
      solids_non_fat_percent: z.number().optional(),
      casein_percent: z.number().optional(),
      urea_mg_dl: z.number().optional(),
      ph: z.number().optional(),
      bhb_mmol_l: z.number().optional(),
      somatic_cells_per_ml: z.number().int().nonnegative().optional(),
      bacteria_cfu_per_ml: z.number().int().nonnegative().optional(),
      freezing_point_c: z.number().optional(),
      inhibitors_status: z.enum(['negative', 'positive', 'inconclusive', 'not_tested']).optional(),
    },
    async (input) => {
      if (!hasAccess(accessLevel, 'create')) return denied('create', accessLevel);
      try {
        const supabase = await assertMcpDairyFarm(input.farm_id, allowedFarmId);
        const normalizedContext = input.context === 'bulk_tanker' ? 'delivery' : input.context;
        const normalized = validateMilkSample({
          context: normalizedContext,
          sampledAt: input.sampled_at,
          tankId: input.tank_id,
          animalId: input.animal_id,
          deliveryId: input.delivery_id,
          fatPercent: input.fat_percent,
          proteinPercent: input.protein_percent,
          lactosePercent: input.lactose_percent,
          solidsNonFatPercent: input.solids_non_fat_percent,
          caseinPercent: input.casein_percent,
          ureaMgDl: input.urea_mg_dl,
          ph: input.ph,
          bhbMmolL: input.bhb_mmol_l,
          somaticCellsPerMl: input.somatic_cells_per_ml,
          bacteriaCfuPerMl: input.bacteria_cfu_per_ml,
          freezingPointC: input.freezing_point_c,
          inhibitorsStatus: input.inhibitors_status ?? 'not_tested',
        });
        const { data, error } = await supabase
          .from('milk_samples')
          .insert({
            farm_id: input.farm_id,
            context: normalized.context,
            sampled_at: normalized.sampledAt,
            sample_code: input.sample_code?.trim() || null,
            laboratory: input.laboratory?.trim() || null,
            tank_id: input.tank_id ?? null,
            animal_id: input.animal_id ?? null,
            delivery_id: input.delivery_id ?? null,
            fat_percent: input.fat_percent ?? null,
            protein_percent: input.protein_percent ?? null,
            lactose_percent: input.lactose_percent ?? null,
            solids_non_fat_percent: input.solids_non_fat_percent ?? null,
            casein_percent: input.casein_percent ?? null,
            urea_mg_dl: input.urea_mg_dl ?? null,
            ph: input.ph ?? null,
            bhb_mmol_l: input.bhb_mmol_l ?? null,
            somatic_cells_per_ml: input.somatic_cells_per_ml ?? null,
            bacteria_cfu_per_ml: input.bacteria_cfu_per_ml ?? null,
            freezing_point_c: input.freezing_point_c ?? null,
            inhibitors_status: normalized.inhibitorsStatus,
            status: 'draft',
            created_by: userId,
            updated_by: userId,
          })
          .select(TABLES.milk_samples.select)
          .single();
        if (error) throw new Error(error.message);
        const entityId = (data as { id?: string } | null)?.id;
        await audit({ farmId: input.farm_id, userId, keyId, action: 'mcp.dairy.milk_sample_recorded', entityType: 'milk_samples', entityId, metadata: { context: input.context, status: 'draft' } });
        return { content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }] };
      } catch (error) {
        return toolError(error);
      }
    },
  );

  guardedTool(
    'create_dairy_tank',
    'Crea un tanque de frío en una explotación lechera.',
    {
      farm_id: z.string().describe('ID de la explotación lechera'),
      name: z.string().min(1).describe('Nombre del tanque'),
      capacity_liters: z.number().positive().describe('Capacidad en litros'),
      target_temperature_c: z.number().min(-10).max(30).optional().describe('Temperatura objetivo'),
      identifier: z.string().optional().describe('Identificador o número de serie'),
    },
    async (input) => {
      if (!hasAccess(accessLevel, 'create')) return denied('create', accessLevel);
      try {
        const supabase = await assertMcpDairyFarm(input.farm_id, allowedFarmId);
        const name = input.name.trim();
        if (!name) throw new Error('dairy_tank_name_required');
        const { data, error } = await supabase
          .from('dairy_tanks')
          .insert({
            farm_id: input.farm_id,
            name,
            identifier: input.identifier?.trim() || null,
            capacity_liters: input.capacity_liters,
            target_temperature_c: input.target_temperature_c ?? null,
            status: 'active',
            created_by: userId,
            updated_by: userId,
          })
          .select(TABLES.dairy_tanks.select)
          .single();
        if (error) throw new Error(error.message);
        const entityId = (data as { id?: string } | null)?.id;
        await audit({ farmId: input.farm_id, userId, keyId, action: 'mcp.dairy.tank_created', entityType: 'dairy_tanks', entityId });
        return { content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }] };
      } catch (error) {
        return toolError(error);
      }
    },
  );

  guardedTool(
    "create_medication",
    "Crea un medicamento en el catálogo sanitario. Requiere acceso de lectura y escritura o administrador.",
    {
      farm_id: z.string().describe("ID de la explotación"),
      name: z.string().min(1).describe("Nombre comercial o identificador del medicamento"),
      active_ingredient: z.string().optional().describe("Principio activo opcional"),
      manufacturer: z.string().optional().describe("Fabricante opcional"),
      withdrawal_days_meat: z.number().nonnegative().optional().describe("Días de retirada para carne"),
      withdrawal_days_milk: z.number().nonnegative().optional().describe("Días de retirada para leche"),
      unit: z.string().optional().describe("Unidad habitual, por ejemplo ml, dosis o comprimidos"),
      notes: z.string().optional().describe("Notas internas"),
    },
    async (input) => {
      if (!hasAccess(accessLevel, 'create')) return denied('create', accessLevel);
      const { farm_id, ...data } = input;
      return server.server ? await (async () => {
        try {
          assertFarmAccess(farm_id, allowedFarmId);
          const supabase = createAdminClient();
          const { data: created, error } = await supabase
            .from('medications')
            .insert({
              farm_id,
              name: data.name.trim(),
              active_ingredient: data.active_ingredient?.trim() || null,
              manufacturer: data.manufacturer?.trim() || null,
              withdrawal_days_meat: data.withdrawal_days_meat ?? null,
              withdrawal_days_milk: data.withdrawal_days_milk ?? null,
              unit: data.unit?.trim() || 'ml',
              notes: data.notes?.trim() || null,
              created_by: userId,
            })
            .select(TABLES.medications.select)
            .single();

          if (error) return { content: [{ type: "text" as const, text: `Error: ${error.message}` }] };
          const createdRecord = created as { id?: string } | null;
          await audit({ farmId: farm_id, userId, keyId, action: 'mcp.create', entityType: 'medications', entityId: createdRecord?.id, metadata: { table: 'medications' } });
          return { content: [{ type: "text" as const, text: JSON.stringify(created, null, 2) }] };
        } catch (error) {
          return { content: [{ type: "text" as const, text: `Error: ${error instanceof Error ? error.message : String(error)}` }] };
        }
      })() : denied('create', accessLevel);
    },
  );

  guardedTool(
    "upload_document",
    "Sube un documento o factura a la explotación. Requiere acceso de lectura y escritura o administrador.",
    {
      farm_id: z.string().describe("ID de la explotación"),
      file_name: z.string().describe("Nombre original del archivo, con extensión"),
      mime_type: z.string().describe("Tipo MIME del archivo"),
      content_base64: z.string().describe("Contenido del archivo codificado en Base64"),
      title: z.string().optional().describe("Título opcional"),
      document_type: z.enum([
        'unknown',
        'invoice_purchase',
        'invoice_sale',
        'delivery_note',
        'health_document',
        'prescription',
        'guide',
        'dib',
        'other',
        'milk_production_report',
        'milk_quality_report',
        'milk_delivery_receipt',
        'milk_settlement',
        'milk_contract',
        'dairy_processing_sheet',
      ]).optional().describe("Tipo de documento opcional"),
      notes: z.string().optional().describe("Notas adicionales"),
    },
    async ({ farm_id, file_name, mime_type, content_base64, title, document_type, notes }) => {
      if (!hasAccess(accessLevel, 'create')) return denied('create', accessLevel);
      try {
        assertFarmAccess(farm_id, allowedFarmId);
        if (content_base64.length > 14 * 1024 * 1024 || !/^[A-Za-z0-9+/]*={0,2}$/.test(content_base64)) {
          throw new Error('fileTooLargeOrInvalid');
        }
        const buffer = Buffer.from(content_base64, 'base64');
        const file = new File([buffer], file_name, { type: mime_type });
        validateUploadDocumentInput({ farmId: farm_id, title: title || file_name, documentType: document_type || 'unknown', notes, file });
        await assertFileSignature(file, mime_type);
        const supabase = createAdminClient();
        const documentId = crypto.randomUUID();
        const storagePath = `farms/${farm_id}/documents/${documentId}/${file_name.replace(/[^a-zA-Z0-9._-]+/g, '-')}`;

        const { error: uploadError } = await supabase.storage
          .from('farm-documents')
          .upload(storagePath, buffer, {
            contentType: mime_type,
            upsert: true,
          });

        if (uploadError) throw new Error(`UploadError: ${uploadError.message}`);

        const { error: dbError } = await supabase
          .from('documents')
          .insert({
            id: documentId,
            farm_id,
            title: title || file_name,
            document_type: document_type || 'unknown',
            notes: notes || null,
            status: 'received',
            uploaded_by: userId,
            source_channel: 'api',
          });

        if (dbError) {
          await supabase.storage.from('farm-documents').remove([storagePath]);
          throw new Error(`DbError: ${dbError.message}`);
        }

        const { error: fileError } = await supabase
          .from('document_files')
          .insert({
            document_id: documentId,
            farm_id,
            bucket: 'farm-documents',
            storage_path: storagePath,
            original_filename: file_name,
            mime_type,
            size_bytes: buffer.length,
            uploaded_by: userId,
          });

        if (fileError) {
          await supabase.storage.from('farm-documents').remove([storagePath]);
          await supabase.from('documents').delete().eq('id', documentId);
          throw new Error(`FileDbError: ${fileError.message}`);
        }

        await audit({ farmId: farm_id, userId, keyId, action: 'mcp.upload_document', entityType: 'documents', entityId: documentId, metadata: { fileName: file_name, mimeType: mime_type } });
        return { content: [{ type: "text", text: JSON.stringify({ id: documentId, storage_path: storagePath }, null, 2) }] };
      } catch (error) {
        return {
          content: [{ type: "text", text: `Error al subir el documento: ${error instanceof Error ? error.message : String(error)}` }],
        };
      }
    },
  );

  guardedTool(
    "lookup_cadastre",
    "Consulta datos oficiales de una parcela rústica en la Sede Electrónica del Catastro de España (referencia catastral, polígono, parcela, paraje, superficie y coordenadas GPS).",
    {
      province: z.string().describe("Provincia (ej: LUGO)"),
      municipality: z.string().describe("Municipio (ej: LUGO, O CORGO, CASTRO DE REI)"),
      cadastral_reference: z.string().optional().describe("Referencia catastral completa opcional"),
      polygon: z.string().optional().describe("Polígono rústico (si no se proporciona referencia catastral)"),
      parcel: z.string().optional().describe("Parcela rústica (si no se proporciona referencia catastral)"),
    },
    async (input) => {
      try {
        const { lookupPastureInCadastre } = await import('@/lib/domain/pastures/catastro.service');
        const draft = await lookupPastureInCadastre({
          province: input.province,
          municipality: input.municipality,
          cadastralReference: input.cadastral_reference,
          polygon: input.polygon,
          parcel: input.parcel,
        });
        return { content: [{ type: "text", text: JSON.stringify(draft, null, 2) }] };
      } catch (error) {
        return { content: [{ type: "text", text: `Error en consulta de Catastro: ${error instanceof Error ? error.message : String(error)}` }] };
      }
    },
  );

  guardedTool(
    "create_pasture",
    "Crea una parcela o finca en la explotación con soporte completo para datos catastrales y estado de pastoreo. Requiere acceso de lectura y escritura o administrador.",
    {
      farm_id: z.string().describe("ID de la explotación"),
      name: z.string().describe("Nombre de la finca o parcela"),
      area_hectares: z.number().positive().optional().describe("Superficie en hectáreas"),
      cadastral_reference: z.string().optional().describe("Referencia catastral completa"),
      province: z.string().optional().describe("Provincia"),
      municipality: z.string().optional().describe("Municipio"),
      polygon: z.string().optional().describe("Polígono rústico"),
      parcel: z.string().optional().describe("Parcela rústica"),
      place_name: z.string().optional().describe("Paraje o toponimia"),
      centroid_lat: z.number().optional().describe("Latitud GPS del centroide"),
      centroid_lng: z.number().optional().describe("Longitud GPS del centroide"),
      source: z.enum(['manual', 'catastro', 'sigpac']).optional().describe("Origen de los datos"),
      access_notes: z.string().optional().describe("Notas sobre accesos o pistas"),
      water_notes: z.string().optional().describe("Puntos de agua o bebederos"),
      fencing_status: z.enum(['unknown', 'good', 'needs_review', 'poor']).optional().describe("Estado del vallado o cierres"),
      pasture_status: z.enum(['unknown', 'available', 'grazing', 'resting', 'needs_work']).optional().describe("Estado del pasto"),
      last_reviewed_at: z.string().optional().describe("Fecha de última revisión (YYYY-MM-DD)"),
      notes: z.string().optional().describe("Observaciones adicionales"),
    },
    async (input) => {
      if (!hasAccess(accessLevel, 'create')) return denied('create', accessLevel);
      try {
        assertFarmAccess(input.farm_id, allowedFarmId);
        const supabase = createAdminClient();
        const payload = {
          farm_id: input.farm_id,
          name: input.name.trim(),
          area_hectares: input.area_hectares != null ? input.area_hectares.toFixed(2) : null,
          coordinates: input.centroid_lat != null && input.centroid_lng != null ? { type: 'Point', coordinates: [input.centroid_lng, input.centroid_lat] } : null,
          cadastral_reference: input.cadastral_reference?.trim().replace(/\s+/g, '').toUpperCase() || null,
          province: input.province?.trim() || null,
          municipality: input.municipality?.trim() || null,
          polygon: input.polygon?.trim() || null,
          parcel: input.parcel?.trim() || null,
          place_name: input.place_name?.trim() || null,
          centroid_lat: input.centroid_lat ?? null,
          centroid_lng: input.centroid_lng ?? null,
          source: input.source || (input.cadastral_reference ? 'catastro' : 'manual'),
          access_notes: input.access_notes?.trim() || null,
          water_notes: input.water_notes?.trim() || null,
          fencing_status: input.fencing_status || 'unknown',
          pasture_status: input.pasture_status || 'unknown',
          last_reviewed_at: input.last_reviewed_at || null,
          notes: input.notes?.trim() || null,
          created_by: userId,
        };

        const { data: created, error } = await supabase
          .from('pastures')
          .insert(payload)
          .select(TABLES.pastures.select)
          .single();

        if (error) return { content: [{ type: "text", text: `Error: ${error.message}` }] };
        const createdRecord = created as { id?: string } | null;
        await audit({ farmId: input.farm_id, userId, keyId, action: 'mcp.create_pasture', entityType: 'pastures', entityId: createdRecord?.id, metadata: { name: input.name } });
        return { content: [{ type: "text", text: JSON.stringify(created, null, 2) }] };
      } catch (error) {
        return { content: [{ type: "text", text: `Error: ${error instanceof Error ? error.message : String(error)}` }] };
      }
    },
  );

  return server;
}
