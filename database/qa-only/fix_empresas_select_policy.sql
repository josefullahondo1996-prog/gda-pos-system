-- QA-only patch for Supabase project vpirvfhfnlffhzxxtrnu.
-- Mirrors the repository's tenant-scoped empresas policy and limits it to authenticated users.
BEGIN;

GRANT SELECT ON TABLE public.empresas TO authenticated;

DROP POLICY IF EXISTS empresas_select_own_company ON public.empresas;
CREATE POLICY empresas_select_own_company
  ON public.empresas
  FOR SELECT
  TO authenticated
  USING (
    id IN (
      SELECT u.empresa_id
      FROM public.usuarios AS u
      WHERE u.auth_user_id = auth.uid()
    )
  );

COMMIT;
