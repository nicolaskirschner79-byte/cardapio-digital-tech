create table public.restaurants(
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9-]{3,60}$'),
  name text not null check (char_length(name) between 1 and 80),
  description text, address text, hours text, logo_url text, cover_url text,
  color text not null default '#7a1f3d' check (color ~ '^#[0-9a-fA-F]{6}$'),
  accent text not null default '#f2b138' check (accent ~ '^#[0-9a-fA-F]{6}$'),
  whatsapp text check (whatsapp ~ '^[0-9]{10,15}$'),
  greeting text not null default 'NOVO PEDIDO',
  is_open boolean not null default true,
  orders_enabled boolean not null default true,
  closed_message text not null default 'Estamos fechados no momento.'
);
create index on public.restaurants(owner_id);
create table public.categories(
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants on delete cascade,
  name text not null, position int not null default 0, active boolean not null default true,
  unique(id, restaurant_id));
create table public.products(
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants on delete cascade,
  category_id uuid,
  name text not null, description text, ingredients text, allergens text,
  price numeric(10,2) not null check (price >= 0),
  promo_price numeric(10,2) check (promo_price >= 0),
  image_url text, glb_url text, usdz_url text,
  model_scale numeric not null default 1 check (model_scale > 0),
  available boolean not null default true, featured boolean not null default false,
  addons jsonb not null default '[]' check (jsonb_typeof(addons) = 'array'),
  removables text[] not null default '{}',
  foreign key (category_id, restaurant_id) references public.categories(id, restaurant_id) on delete set null (category_id));
create table public.tables(
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants on delete cascade,
  label text not null, token uuid not null unique default gen_random_uuid(),
  active boolean not null default true);
create table public.orders(
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants on delete cascade,
  table_label text not null, items jsonb not null, notes text, total numeric(10,2) not null,
  status text not null default 'novo' check (status in ('novo','preparando','entregue','cancelado')),
  request_id uuid not null, created_at timestamptz not null default now(),
  unique(restaurant_id, request_id));
create index on public.categories(restaurant_id);
create index on public.products(restaurant_id);
create index on public.tables(restaurant_id);
create index on public.orders(restaurant_id, created_at desc);

alter table public.restaurants enable row level security;
create policy own on public.restaurants for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
do $$ declare t text; begin
  foreach t in array array['categories','products','tables','orders'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy own on public.%I for all to authenticated using (restaurant_id in (select id from public.restaurants where owner_id = (select auth.uid()))) with check (restaurant_id in (select id from public.restaurants where owner_id = (select auth.uid())))', t);
  end loop; end $$;
revoke all on public.restaurants, public.categories, public.products, public.tables, public.orders from anon;
grant select, insert, update, delete on public.restaurants, public.categories, public.products, public.tables, public.orders to authenticated;

create function public.get_menu(p_slug text, p_token uuid default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'restaurant', to_jsonb(r) - 'owner_id',
    'table', (select label from public.tables t where t.restaurant_id = r.id and t.token = p_token and t.active),
    'categories', coalesce((select jsonb_agg(c order by c.position, c.name) from public.categories c where c.restaurant_id = r.id and c.active), '[]'),
    'products', coalesce((select jsonb_agg(p order by p.featured desc, p.name) from public.products p
       left join public.categories c on c.id = p.category_id where p.restaurant_id = r.id and coalesce(c.active, true)), '[]'))
  from public.restaurants r where r.slug = p_slug $$;

create function public.create_order(p_slug text, p_token uuid, p_items jsonb, p_notes text, p_request uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r public.restaurants; t public.tables; p public.products; o public.orders;
  i jsonb; q int; adds jsonb; rem jsonb; unit numeric; tot numeric := 0; lines jsonb := '[]';
begin
  select * into r from public.restaurants where slug = p_slug;
  if not found or not r.is_open or not r.orders_enabled then raise exception 'Pedidos indisponíveis no momento'; end if;
  select * into t from public.tables where token = p_token and restaurant_id = r.id and active;
  if not found then raise exception 'Mesa inválida. Leia o QR Code novamente'; end if;
  select * into o from public.orders where restaurant_id = r.id and request_id = p_request;
  if found then return to_jsonb(o); end if;
  if coalesce(jsonb_typeof(p_items), '') <> 'array' or jsonb_array_length(p_items) not between 1 and 50 then
    raise exception 'Sacola inválida'; end if;
  for i in select * from jsonb_array_elements(p_items) loop
    q := (i->>'qty')::int;
    select pr.* into p from public.products pr left join public.categories c on c.id = pr.category_id
      where pr.id = (i->>'id')::uuid and pr.restaurant_id = r.id and pr.available and coalesce(c.active, true);
    if not found or q is null or q not between 1 and 50 then raise exception 'Item indisponível ou quantidade inválida'; end if;
    select coalesce(jsonb_agg(a), '[]') into adds from jsonb_array_elements(p.addons) a where coalesce(i->'addons', '[]') ? (a->>'name');
    select coalesce(jsonb_agg(x), '[]') into rem from unnest(p.removables) x where coalesce(i->'removed', '[]') ? x;
    unit := coalesce(p.promo_price, p.price) + coalesce((select sum((a->>'price')::numeric) from jsonb_array_elements(adds) a), 0);
    tot := tot + unit * q;
    lines := lines || jsonb_build_object('name', p.name, 'qty', q, 'unit', unit, 'addons', adds, 'removed', rem, 'note', left(coalesce(i->>'note', ''), 300));
  end loop;
  insert into public.orders(restaurant_id, table_label, items, notes, total, request_id)
    values (r.id, t.label, lines, left(p_notes, 500), tot, p_request)
    on conflict (restaurant_id, request_id) do nothing returning * into o;
  if o.id is null then select * into o from public.orders where restaurant_id = r.id and request_id = p_request; end if;
  return to_jsonb(o);
end $$;

create function public.notify_menu() returns trigger language plpgsql security definer set search_path = '' as $$
declare j jsonb;
begin
  if tg_op = 'DELETE' then j := to_jsonb(old); else j := to_jsonb(new); end if;
  perform realtime.send('{}'::jsonb, 'changed', 'menu:' || coalesce(j->>'restaurant_id', j->>'id'), false);
  return null;
end $$;
revoke execute on function public.notify_menu() from public, anon, authenticated;
create trigger n after insert or update or delete on public.restaurants for each row execute function public.notify_menu();
create trigger n after insert or update or delete on public.categories for each row execute function public.notify_menu();
create trigger n after insert or update or delete on public.products for each row execute function public.notify_menu();
alter publication supabase_realtime add table public.orders;

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 15728640, array['image/jpeg','image/png','image/webp','model/gltf-binary','model/vnd.usdz+zip']);
create policy media_own on storage.objects for all to authenticated
  using (bucket_id = 'media' and (storage.foldername(objects.name))[1] in (select id::text from public.restaurants where owner_id = (select auth.uid())))
  with check (bucket_id = 'media' and (storage.foldername(objects.name))[1] in (select id::text from public.restaurants where owner_id = (select auth.uid())));


-- Realtime via Postgres Changes (evita depender de broadcast por trigger).
drop trigger if exists n on public.restaurants;
drop trigger if exists n on public.categories;
drop trigger if exists n on public.products;

do $$
declare t text;
begin
  foreach t in array array['restaurants','categories','products','orders'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- RPCs públicos necessários ao cardápio; não ficam executáveis via PUBLIC
-- nem por usuários autenticados sem necessidade.
revoke all on function public.get_menu(text, uuid) from public, authenticated;
revoke all on function public.create_order(text, uuid, jsonb, text, uuid) from public, authenticated;
grant execute on function public.get_menu(text, uuid) to anon;
grant execute on function public.create_order(text, uuid, jsonb, text, uuid) to anon;
