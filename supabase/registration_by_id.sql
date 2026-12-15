-- SPEC-007 §3.1: consulta de inscripción por QR. Pegar completo en Supabase → SQL Editor → Run.
alter table public.subscribers enable row level security;

create or replace function public.registration_by_id(p_id text)
returns table (
  full_name       text,
  rut_masked      text,
  age             bigint,
  needs_transport boolean,
  is_principal    boolean,
  phone           bigint,
  payment_status  text,
  checked_in      boolean,
  registered_at   text
)
language sql
stable
security definer
set search_path = ''
as $$
  with base as (
    select
      s.*,
      coalesce(upper(trim(s."CONTACTO_PRINCIPAL")) in ('SI', 'SÍ'), false) as principal,
      regexp_replace(s."RUT", '[^0-9kK]', '', 'g') as rut_clean
    from public.subscribers s
    where lower(trim(s."ID_REGISTRO")) = lower(trim(p_id))
  ),
  parts as (
    select
      b.*,
      left(b.rut_clean, length(b.rut_clean) - 1) as rut_body,
      upper(right(b.rut_clean, 1)) as rut_dv
    from base b
  )
  select
    p."NOMBRE_APELLIDO",
    case
      when length(p.rut_body) < 4 then '***-' || p.rut_dv
      else reverse(regexp_replace(reverse(left(p.rut_body, length(p.rut_body) - 3)), '(\d{3})(?=\d)', '\1.', 'g'))
           || '.***-' || p.rut_dv
    end,
    p."EDAD",
    coalesce(upper(trim(p."NECESITA_TRANSPORTE")) in ('SI', 'SÍ'), false),
    p.principal,
    case when p.principal then p."TELEFONO" end,
    upper(trim(p."ESTADO_PAGO")),
    coalesce(p."CHECK_IN", false),
    p."FECHA_INSCRIPCION"
  from parts p
  order by p.principal desc, p."NOMBRE_APELLIDO";
$$;

revoke execute on function public.registration_by_id(text) from public;
grant execute on function public.registration_by_id(text) to anon, authenticated;

notify pgrst, 'reload schema';
