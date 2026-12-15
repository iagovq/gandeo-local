alter table public.document_read_results
  drop constraint if exists document_read_results_provider_check;

alter table public.document_read_results
  add constraint document_read_results_provider_check
  check (provider in (
    'opencode-go',
    'mistral-ocr',
    'local-pdf',
    'docx-parser',
    'xlsx-parser',
    'officeparser',
    'csv-parser',
    'manual'
  ));
