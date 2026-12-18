import { esc, money, $, on, modal, show3d, orderText, lineLabel } from './lib.js';
export async function menu(root, sb, slug, token) {
  const key = `cart:${slug}:${token}`;
  let data, cat = '', term = '', channel, timer, state;
  try { state = JSON.parse(localStorage.getItem(key)); } catch {}
  state ||= { cart: [], req: crypto.randomUUID() };
  const save = () => { try { localStorage.setItem(key, JSON.stringify(state)); } catch {} };
  const changed = () => { state.req = crypto.randomUUID(); save(); bar(); };
  const prod = id => data.products.find(p => p.id === id);
  const track = (id, e) => { try { sb.rpc('track', { p_slug: slug, p_product: id, p_event: e }).then(() => {}, () => {}); } catch {} };
  const price = p => p.sizes.length ? Math.min(...p.sizes.map(s => Number(s.price))) : Number(p.promo_price ?? p.price);
  const sum = (arr, names) => arr.filter(a => names.includes(a.name)).reduce((s, a) => s + Number(a.price), 0);
  const unit = l => { const p = prod(l.id); return (l.size ? Number(p.sizes.find(s => s.name === l.size).price) : price(p)) + sum(p.addons, l.addons) + sum(p.sides, l.sides); };
  const total = () => state.cart.reduce((s, l) => s + unit(l) * l.qty, 0);
  const canOrder = () => data.table && data.restaurant.is_open && data.restaurant.orders_enabled;

  async function load() {
    const res = await sb.rpc('get_menu', { p_slug: slug, p_token: token });
    if (res.error || !res.data) { root.textContent = res.error ? 'Não foi possível carregar. Atualize a página.' : 'Cardápio não encontrado.'; return; }
    data = res.data;
    state.cart = state.cart.filter(l => { const p = prod(l.id); return p?.available && (l.size ? p.sizes.some(s => s.name === l.size) : !p.sizes.length); });
    const r = data.restaurant;
    document.title = r.name;
    document.documentElement.style.setProperty('--c', r.color);
    document.documentElement.style.setProperty('--a', r.accent);
    root.innerHTML = `<header class="hero" ${r.cover_url ? `style="background-image:url('${esc(r.cover_url)}')"` : ''}>
      ${r.logo_url ? `<img src="${esc(r.logo_url)}" alt="">` : ''}<h1>${esc(r.name)}</h1><p>${esc(r.description)}</p>
      <p>${esc([r.hours, r.address].filter(Boolean).join(' | '))}</p></header>
      <p><b>${r.is_open ? 'Aberto' : esc(r.closed_message)}</b> ${data.table ? esc(data.table) : 'Leia o QR Code da mesa para pedir.'}</p>
      <input type="search" placeholder="Buscar prato" value="${esc(term)}">
      <nav>${[{ id: '', name: 'Todos' }, ...data.categories].map(c => `<button class="${c.id === cat ? '' : 'alt'}" data-cat="${c.id}">${esc(c.name)}</button>`).join('')}</nav>
      <div class="grid"></div><div data-bar></div>`;
    $('input', root).oninput = e => { term = e.target.value; list(); };
    on(root, '[data-cat]', b => { cat = b.dataset.cat; root.querySelectorAll('[data-cat]').forEach(x => x.className = x === b ? '' : 'alt'); list(); });
    list(); bar();
    if (!channel && sb.channel) {
      const refresh = () => { clearTimeout(timer); timer = setTimeout(load, 350); };
      channel = sb.channel('menu:' + r.id)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'restaurants', filter: 'id=eq.' + r.id }, refresh)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'categories', filter: 'restaurant_id=eq.' + r.id }, refresh)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'products', filter: 'restaurant_id=eq.' + r.id }, refresh)
        .subscribe();
    }
  }
  function list() {
    const items = data.products.filter(p => (!cat || p.category_id === cat) && `${p.name} ${p.description}`.toLowerCase().includes(term.toLowerCase()));
    $('.grid', root).innerHTML = items.map(p => `<button class="card" data-p="${p.id}">
      ${p.image_url ? `<img loading="lazy" src="${esc(p.image_url)}" alt="">` : ''}<div><h3>${esc(p.name)}</h3>
      <p class="muted">${esc((p.description || '').slice(0, 90))}</p>
      <b>${p.sizes.length ? 'a partir de ' : ''}${money(price(p))}</b> ${p.promo_price != null && !p.sizes.length ? `<s>${money(p.price)}</s>` : ''}
      <p>${[!p.available && 'Indisponível', p.glb_url && 'Disponível em 3D', p.featured && 'Destaque'].filter(Boolean).join(', ')}</p></div></button>`).join('') || '<p>Nenhum produto encontrado.</p>';
    on(root, '[data-p]', b => detail(prod(b.dataset.p)));
  }
  function detail(p) {
    const checks = (name, arr, label) => arr.map(v => `<label><input type="checkbox" name="${name}" value="${esc(v.name ?? v)}"> ${esc(label(v))}</label>`).join('');
    track(p.id, 'view');
    const d = modal(`${p.image_url ? `<img src="${esc(p.image_url)}" alt="">` : ''}<h2>${esc(p.name)}</h2><p>${esc(p.description)}</p>
      ${[['Peso/volume', p.weight], ['Preparo', p.prep_time]].filter(x => x[1]).map(x => `<p>${x[0]}: ${esc(x[1])}</p>`).join('')}
      ${p.ingredients ? `<p>Ingredientes: ${esc(p.ingredients)}</p>` : ''}${p.nutrition ? `<p>Nutrição: ${esc(p.nutrition)}</p>` : ''}${p.allergens ? `<p>Alergênicos: ${esc(p.allergens)}</p>` : ''}
      ${p.glb_url ? '<button class="ar" data-3d>Ver em 3D na minha mesa</button>' : '<p class="muted">Este produto não tem realidade aumentada.</p>'}
      ${p.sizes.length ? '<h3>Tamanho</h3>' + p.sizes.map((s, k) => `<label><input type="radio" name="size" value="${esc(s.name)}" ${k ? '' : 'checked'}> ${esc(s.name)} (${money(s.price)})</label>`).join('') : ''}
      ${p.sides.length ? `<h3>Acompanhamentos (escolha de ${p.side_min} a ${p.side_max})</h3>` + checks('side', p.sides, a => `${a.name}${Number(a.price) ? ` (+${money(a.price)})` : ''}`) : ''}
      ${p.addons.length ? '<h3>Adicionais</h3>' + checks('add', p.addons, a => `${a.name} (+${money(a.price)})`) : ''}
      ${p.removables.length ? '<h3>Remover</h3>' + checks('rem', p.removables, x => x) : ''}
      <label>Quantidade<input type="number" min="1" max="50" value="1" data-q></label>
      <label>Observação<textarea maxlength="300" data-n></textarea></label>
      <p class="err" data-err></p><button data-add ${p.available ? '' : 'disabled'}>Adicionar à sacola</button>`);
    const b3 = $('[data-3d]', d); if (b3) b3.onclick = () => show3d(p);
    const picked = n => [...d.querySelectorAll(`[name=${n}]:checked`)].map(i => i.value);
    $('[data-add]', d).onclick = () => {
      const sides = picked('side');
      if (p.sides.length && (sides.length < p.side_min || sides.length > p.side_max)) { $('[data-err]', d).textContent = `Escolha de ${p.side_min} a ${p.side_max} acompanhamentos.`; return; }
      state.cart.push({ id: p.id, qty: Math.min(50, Math.max(1, parseInt($('[data-q]', d).value) || 1)), size: picked('size')[0] || null, sides, addons: picked('add'), removed: picked('rem'), note: $('[data-n]', d).value });
      track(p.id, 'bag'); changed(); d.close();
    };
  }
  function bar() {
    const el = $('[data-bar]', root);
    el.innerHTML = state.cart.length ? `<button class="bar">Ver sacola (${state.cart.reduce((s, l) => s + l.qty, 0)}) ${money(total())}</button>` : '';
    if (el.firstChild) el.firstChild.onclick = cart;
  }
  function cart() {
    const d = modal(`<h2>Sua sacola</h2>${state.cart.map((l, i) => `<div class="row"><div><b>${l.qty}x ${esc(prod(l.id).name)}</b><br>
      <span class="muted">${esc(lineLabel({ ...l, addons: l.addons.map(n => ({ name: n })) }))}</span></div>
      <div>${money(unit(l) * l.qty)} <button class="alt" data-i="${i}" data-d="-1">−</button> <button class="alt" data-i="${i}" data-d="1">+</button></div></div>`).join('')}
      <label>Observações gerais<textarea maxlength="500" data-g></textarea></label><h3>Total: ${money(total())}</h3>
      <p class="err"></p><button data-send ${canOrder() ? '' : 'disabled'}>Finalizar pedido</button>`);
    on(d, '[data-d]', b => {
      const l = state.cart[b.dataset.i]; l.qty = Math.min(50, l.qty + Number(b.dataset.d));
      if (l.qty < 1) state.cart.splice(b.dataset.i, 1);
      changed(); d.close(); if (state.cart.length) cart();
    });
    $('[data-send]', d).onclick = async e => {
      e.target.disabled = true;
      const { data: order, error } = await sb.rpc('create_order', { p_slug: slug, p_token: token, p_items: state.cart, p_notes: $('[data-g]', d).value, p_request: state.req });
      if (error) { $('.err', d).textContent = error.message; e.target.disabled = false; return; }
      const r = data.restaurant;
      state.cart = []; changed(); d.close();
      modal(`<h2>Pedido registrado</h2><p>Total: ${money(order.total)}</p>${r.whatsapp
        ? `<p>Agora envie a mensagem pelo WhatsApp para avisar o restaurante.</p><a class="btn" target="_blank" rel="noopener" href="https://wa.me/${esc(r.whatsapp)}?text=${encodeURIComponent(orderText(r, order))}">Abrir WhatsApp</a>`
        : '<p>O restaurante já pode ver seu pedido no painel.</p>'}`);
    };
  }
  await load();
}
