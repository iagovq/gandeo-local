alter table public.documents
drop constraint documents_document_type_check;

alter table public.documents
add constraint documents_document_type_check check (document_type in (
  'unknown',
  'invoice_purchase',
  'invoice_sale',
  'delivery_note',
  'health_document',
  'prescription',
  'guide',
  'dib',
  'other',
  'generated_invoice',
  'generated_monthly_report'
));

