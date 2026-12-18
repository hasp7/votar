-- votar · contador de visitas às páginas de resultados (<sala>/resultados/ e .../resumo/)
-- Conta aberturas, não pessoas: a mesma pessoa a abrir duas vezes conta duas (pedido do Hélder, 18/12).
-- Sem IP, sem cookie, sem identificador: guarda-se só um total por sala, página e dia.
-- Só conta em salas que existem. Qualquer pessoa pode somar 1 (é um contador público por desenho,
-- serve de ordem de grandeza e não de métrica auditável). Ler os totais pede a chave da sala.

create table if not exists votar.visitas (
  sala   text not null references votar.salas (sala) on delete cascade,
  pagina text not null check (pagina in ('resultados', 'resumo')),
  dia    date not null default (now() at time zone 'Europe/Lisbon')::date,
  n      int  not null default 0,
  primary key (sala, pagina, dia)
);
alter table votar.visitas enable row level security;
revoke all on votar.visitas from public, anon, authenticated;

-- Página de resultados (sem chave): soma 1 à visita de hoje.
create or replace function public.votar_visita(p_sala text, p_pagina text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not votar._sala_ok(p_sala) then return votar._erro('sala inválida'); end if;
  if p_pagina is null or p_pagina not in ('resultados', 'resumo') then return votar._erro('página inválida'); end if;
  if not exists (select 1 from votar.salas s where s.sala = p_sala) then return votar._erro('sala inexistente'); end if;
  insert into votar.visitas as v (sala, pagina, dia, n)
       values (p_sala, p_pagina, (now() at time zone 'Europe/Lisbon')::date, 1)
  on conflict (sala, pagina, dia) do update set n = v.n + 1;
  return jsonb_build_object('ok', true);
end $$;

-- Orador (com chave): totais por página e por dia.
create or replace function public.votar_visitas(p_sala text, p_chave text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not votar._chave_ok(p_sala, p_chave) then return votar._erro('chave errada'); end if;
  return jsonb_build_object('ok', true,
    'total', coalesce((select sum(v.n) from votar.visitas v where v.sala = p_sala), 0),
    'dias', coalesce((select jsonb_agg(jsonb_build_object('dia', v.dia, 'pagina', v.pagina, 'n', v.n) order by v.dia, v.pagina)
                        from votar.visitas v where v.sala = p_sala), '[]'::jsonb));
end $$;

revoke execute on function public.votar_visita(text, text), public.votar_visitas(text, text) from public;
grant execute on function public.votar_visita(text, text), public.votar_visitas(text, text) to anon, authenticated;
