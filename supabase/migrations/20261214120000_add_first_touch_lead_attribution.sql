-- Store privacy-minimized first-touch attribution without rewriting existing leads.
ALTER TABLE public.leads
  ADD COLUMN IF NOT EXISTS first_landing_page TEXT,
  ADD COLUMN IF NOT EXISTS referrer_domain TEXT;

NOTIFY pgrst, 'reload schema';
