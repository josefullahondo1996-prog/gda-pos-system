import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { getAuthenticatedUser, unauthorized } from '../_shared/auth.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS, PUT, DELETE',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { user, error: authError } = await getAuthenticatedUser(req);
    if (!user) return unauthorized(authError || 'No autorizado.', corsHeaders);

    const { email, password, nombre } = await req.json();

    if (!email || !password) {
      return new Response(JSON.stringify({ error: 'Falta email o contraseña.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    const { data: solicitante } = await supabaseAdmin
      .from('usuarios')
      .select('empresa_id, activo, permitir_acceso, roles(nombre), empresas(estado)')
      .eq('auth_user_id', user.id)
      .maybeSingle();
    const rol = String(solicitante?.roles?.nombre || '').toLowerCase();
    // These checks must live in the function: the service-role client bypasses RLS,
    // and a valid Auth token can outlive an application-level access revocation.
    if (
      !solicitante?.empresa_id
      || solicitante.activo !== true
      || solicitante.permitir_acceso !== true
      || solicitante.empresas?.estado !== 'activa'
      || !rol.includes('admin')
    ) {
      return unauthorized('No tenés permisos para crear usuarios.', corsHeaders);
    }

    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { nombre: nombre || '' },
    });

    if (error) throw error;

    return new Response(JSON.stringify({ user: data.user }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    const err = error instanceof Error ? error : new Error(String(error));
    return new Response(JSON.stringify({ error: err.message }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
