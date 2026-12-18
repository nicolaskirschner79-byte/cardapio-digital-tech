alter table public.products
  add column sizes jsonb not null default '[]' check (jsonb_typeof(sizes) = 'array'),
  add column sides jsonb not null default '[]' check (jsonb_typeof(sides) = 'array'),
  add column side_min int not null default 0 check (side_min >= 0),
  add column side_max int not null default 1 check (side_max >= 0),
  add column weight text, add column prep_time text, add column nutrition text;
create table public.product_stats(
  product_id uuid primary key references public.products on delete cascade,
  restaurant_id uuid not null references public.restaurants on delete cascade,
  views int not null default 0, bag_adds int not null default 0);
create index on public.product_stats(restaurant_id);
alter table public.product_stats enable row level security;
create policy own on public.product_stats for select to authenticated
  using (restaurant_id in (select id from public.restaurants where owner_id = (select auth.uid())));
revoke all on public.product_stats from anon;
grant select on public.product_stats to authenticated;
create function public.track(p_slug text, p_product uuid, p_event text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_event not in ('view', 'bag') then return; end if;
  insert into public.product_stats(product_id, restaurant_id, views, bag_adds)
  select p.id, p.restaurant_id, (p_event = 'view')::int, (p_event = 'bag')::int
  from public.products p join public.restaurants r on r.id = p.restaurant_id where p.id = p_product and r.slug = p_slug
  on conflict (product_id) do update set views = public.product_stats.views + excluded.views, bag_adds = public.product_stats.bag_adds + excluded.bag_adds;
end $$;
create or replace function public.create_order(p_slug text, p_token uuid, p_items jsonb, p_notes text, p_request uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r public.restaurants; t public.tables; p public.products; o public.orders;
  i jsonb; q int; adds jsonb; rem jsonb; sds jsonb; sz jsonb; base numeric; unit numeric; tot numeric := 0; lines jsonb := '[]';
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
    if jsonb_array_length(p.sizes) > 0 then
      select s into sz from jsonb_array_elements(p.sizes) s where s->>'name' = i->>'size';
      if sz is null then raise exception 'Escolha o tamanho de %', p.name; end if;
      base := (sz->>'price')::numeric;
    else sz := null; base := coalesce(p.promo_price, p.price); end if;
    select coalesce(jsonb_agg(a), '[]') into adds from jsonb_array_elements(p.addons) a where coalesce(i->'addons', '[]') ? (a->>'name');
    select coalesce(jsonb_agg(a), '[]') into sds from jsonb_array_elements(p.sides) a where coalesce(i->'sides', '[]') ? (a->>'name');
    select coalesce(jsonb_agg(x), '[]') into rem from unnest(p.removables) x where coalesce(i->'removed', '[]') ? x;
    if jsonb_array_length(p.sides) > 0 and jsonb_array_length(sds) not between p.side_min and p.side_max then
      raise exception 'Escolha de % a % acompanhamentos em %', p.side_min, p.side_max, p.name; end if;
    unit := base + coalesce((select sum((a->>'price')::numeric) from jsonb_array_elements(adds) a), 0)
                 + coalesce((select sum((a->>'price')::numeric) from jsonb_array_elements(sds) a), 0);
    tot := tot + unit * q;
    lines := lines || jsonb_build_object('name', p.name, 'qty', q, 'unit', unit, 'size', sz->>'name', 'sides', sds, 'addons', adds, 'removed', rem, 'note', left(coalesce(i->>'note', ''), 300));
  end loop;
  insert into public.orders(restaurant_id, table_label, items, notes, total, request_id)
    values (r.id, t.label, lines, left(p_notes, 500), tot, p_request)
    on conflict (restaurant_id, request_id) do nothing returning * into o;
  if o.id is null then select * into o from public.orders where restaurant_id = r.id and request_id = p_request; end if;
  return to_jsonb(o);
end $$;


-- Somente o cliente público precisa registrar visualizações e adições à sacola.
revoke all on function public.track(text, uuid, text) from public, authenticated;
grant execute on function public.track(text, uuid, text) to anon;
-- Mantém create_order acessível ao cliente público e bloqueado para PUBLIC/authenticated.
revoke all on function public.create_order(text, uuid, jsonb, text, uuid) from public, authenticated;
grant execute on function public.create_order(text, uuid, jsonb, text, uuid) to anon;
