-- Add tax_percentage to transactions
alter table public.transactions
add column tax_percentage numeric(5,2) null;

-- Add check constraint for tax_percentage
alter table public.transactions
add constraint transactions_tax_percentage_check check (tax_percentage is null or (tax_percentage >= 0 and tax_percentage <= 100));

-- Update types for real-time (if needed)
notify pgrst, 'reload schema';
