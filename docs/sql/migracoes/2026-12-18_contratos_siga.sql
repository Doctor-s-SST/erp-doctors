-- Contrato do SIGA por cliente: plano, modalidade e unidades cobertas.
-- O consumo (senhas, envios de ASO, logins, unidades) é medido nas tabelas
-- existentes; aqui ficam só os parâmetros do contrato. Valores de franquia e
-- excedente vêm da tabela de planos em src/lib/contrato-siga.ts.
-- Leitura: administradores. Gravação: só pelo SQL (equipe comercial/TI).

create table if not exists public.contratos_siga (
    id uuid primary key default gen_random_uuid(),
    cliente text not null,
    modalidade text not null default 'combo' check (modalidade in ('combo', 'filas', 'aso')),
    plano text not null default 'essencial' check (plano in ('essencial', 'plus', 'up')),
    inicio date,
    -- Painéis instalados; nulo = usar os logins de papel "painel" ativos.
    paineis_em_uso integer check (paineis_em_uso >= 0),
    -- Mensalidade negociada; nulo = valor da tabela do plano.
    valor_mensal numeric(10, 2) check (valor_mensal >= 0),
    ativo boolean not null default true,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

alter table public.unidades
    add column if not exists contrato_siga_id uuid references public.contratos_siga (id) on delete set null;

create index if not exists unidades_contrato_siga_id_idx on public.unidades (contrato_siga_id);

alter table public.contratos_siga enable row level security;
revoke all on public.contratos_siga from anon, authenticated;
grant select on public.contratos_siga to authenticated;
grant all on public.contratos_siga to service_role;

drop policy if exists contratos_siga_leitura_admin on public.contratos_siga;
create policy contratos_siga_leitura_admin on public.contratos_siga
    for select to authenticated using (public.check_is_admin());

-- Exemplo (ajuste e rode à parte):
-- with c as (
--     insert into public.contratos_siga (cliente, modalidade, plano, inicio)
--     values ('Nome do cliente', 'combo', 'plus', '2026-12-01') returning id
-- )
-- update public.unidades set contrato_siga_id = (select id from c) where id = '<uuid da unidade>';

comment on table public.contratos_siga is 'Contrato do SIGA por cliente (Consumo e Financeiro). Franquias e excedentes vêm de src/lib/contrato-siga.ts.';
comment on column public.contratos_siga.paineis_em_uso is 'Painéis instalados; nulo = logins de papel painel ativos.';
comment on column public.contratos_siga.valor_mensal is 'Mensalidade negociada; nulo = valor da tabela do plano.';
comment on column public.unidades.contrato_siga_id is 'Contrato do SIGA que cobre a unidade.';

-- Reversão:
-- drop index if exists public.unidades_contrato_siga_id_idx;
-- alter table public.unidades drop column if exists contrato_siga_id;
-- drop table if exists public.contratos_siga;
