create extension if not exists pgcrypto;

create table if not exists public.shops (
    id uuid primary key default gen_random_uuid(),
    name text not null,
    email text,
    phone text unique,
    pin_hash text not null,
    email_verified boolean not null default false,
    phone_verified boolean not null default false,
    recovery_code_hash text,
    created_at timestamptz not null default now()
);

alter table public.shops
    add column if not exists email text,
    add column if not exists email_verified boolean not null default false,
    add column if not exists phone_verified boolean not null default false,
    add column if not exists recovery_code_hash text,
    alter column phone drop not null;

create unique index if not exists shops_email_unique_idx
    on public.shops (lower(email))
    where email is not null;

create table if not exists public.invite_codes (
    code text primary key,
    used_by uuid references public.shops(id),
    used_at timestamptz,
    created_at timestamptz not null default now()
);

alter table public.invite_codes
    add column if not exists used_by uuid references public.shops(id),
    add column if not exists used_at timestamptz;

create table if not exists public.shop_auth_identities (
    auth_user_id uuid primary key references auth.users(id) on delete cascade,
    shop_id uuid not null references public.shops(id) on delete cascade,
    channel text not null check (channel in ('email', 'phone')),
    identifier text not null,
    created_at timestamptz not null default now()
);

create unique index if not exists shop_auth_identity_contact_unique_idx
    on public.shop_auth_identities (channel, lower(identifier));

drop function if exists public.complete_shop_registration(text, text, text, text, uuid, uuid, text, uuid);
drop function if exists public.complete_shop_registration(text, text, text, text, uuid, text, uuid);
drop function if exists public.complete_shop_registration(text, text, text, text, text, text, uuid);

create or replace function public.complete_shop_registration(
    p_name text,
    p_email text,
    p_phone text,
    p_pin_hash text,
    p_recovery_code_hash text,
    p_invite_code text,
    p_existing_shop_id uuid
)
returns table(shop_id uuid, shop_name text)
language plpgsql
set search_path = public
as $$
declare
    new_shop_id uuid := coalesce(p_existing_shop_id, gen_random_uuid());
begin
    if exists (
        select 1
        from public.shops
        where (
            lower(email) = lower(p_email)
            or (p_phone is not null and phone = p_phone)
        )
          and (p_existing_shop_id is null or id <> p_existing_shop_id)
    ) then
        raise exception 'CONTACT_TAKEN' using errcode = '23505';
    end if;

    if p_existing_shop_id is null then
        insert into public.shops (
            id, name, email, phone, pin_hash, email_verified, phone_verified, recovery_code_hash
        ) values (
            new_shop_id, p_name, lower(p_email), p_phone, p_pin_hash, true, false, p_recovery_code_hash
        );
    else
        update public.shops
        set name = p_name,
            email = lower(p_email),
            phone = coalesce(p_phone, phone),
            pin_hash = p_pin_hash,
            email_verified = true,
            recovery_code_hash = p_recovery_code_hash
        where id = p_existing_shop_id
          and (email is null or lower(email) = lower(p_email))
          and (
              p_phone is null
              or phone = p_phone
              or (
                  p_phone like '+91%'
                  and regexp_replace(phone, '[^0-9]', '', 'g')
                      = right(regexp_replace(p_phone, '[^0-9]', '', 'g'), 10)
              )
          )
          and not email_verified;
        if not found then
            raise exception 'REGISTRATION_CANNOT_RESUME' using errcode = 'P0001';
        end if;
    end if;

    if p_invite_code is not null then
        update public.invite_codes
        set used_by = new_shop_id,
            used_at = now()
        where code = p_invite_code
          and (used_by is null or used_by = new_shop_id);
        if not found then
            raise exception 'INVITE_UNAVAILABLE' using errcode = 'P0001';
        end if;
    end if;

    return query select new_shop_id, p_name;
end;
$$;

revoke all on function public.complete_shop_registration(text, text, text, text, text, text, uuid)
    from public, anon, authenticated;
grant execute on function public.complete_shop_registration(text, text, text, text, text, text, uuid)
    to service_role;

create table if not exists public.items (
    id uuid primary key default gen_random_uuid(),
    names jsonb not null default '{}'::jsonb,
    photo_url text not null default '',
    card jsonb not null default '{}'::jsonb,
    shelf_life_days integer not null default 3,
    nutrition jsonb not null default '{}'::jsonb,
    gi numeric,
    nutrition_source text not null default '',
    faq jsonb not null default '[]'::jsonb,
    approved boolean not null default true,
    created_at timestamptz not null default now()
);

alter table public.items alter column approved set default true;
update public.items set approved = true where approved = false;

create table if not exists public.stock (
    qr_token text primary key,
    shop_id uuid not null references public.shops(id) on delete cascade,
    item_id uuid not null references public.items(id) on delete cascade,
    arrival_date date not null default current_date,
    region text not null default '',
    in_stock boolean not null default true,
    updated_at timestamptz not null default now()
);

create table if not exists public.logs (
    id bigint generated always as identity primary key,
    time timestamptz not null default now(),
    qr_token text not null default '',
    language text not null default 'English',
    event text not null,
    question text not null default '',
    category text not null default ''
);

alter table public.shops enable row level security;
alter table public.items enable row level security;
alter table public.stock enable row level security;
alter table public.logs enable row level security;
alter table public.invite_codes enable row level security;
alter table public.shop_auth_identities enable row level security;

drop policy if exists "public read approved items" on public.items;
drop policy if exists "public read all items" on public.items;
create policy "public read all items"
    on public.items for select
    using (true);

drop policy if exists "public read stock" on public.stock;
create policy "public read stock"
    on public.stock for select
    using (in_stock = true);

drop policy if exists "shop can register" on public.shops;
drop policy if exists "shop can login" on public.shops;
drop policy if exists "shop can create items" on public.items;
drop policy if exists "shop or admin can update items" on public.items;
drop policy if exists "shop can update own stock" on public.stock;
drop policy if exists "public write logs" on public.logs;
drop policy if exists "invite code read" on public.invite_codes;
drop policy if exists "invite code update" on public.invite_codes;

create index if not exists stock_shop_id_idx on public.stock (shop_id);
create index if not exists stock_item_id_idx on public.stock (item_id);
create index if not exists logs_qr_token_idx on public.logs (qr_token);

do $$
begin
    if exists (
        select 1
        from pg_proc p
        join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.proname = 'rls_auto_enable'
    ) then
        revoke all on function public.rls_auto_enable() from public, anon, authenticated;
    end if;
end
$$;
