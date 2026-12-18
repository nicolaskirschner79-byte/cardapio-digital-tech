import { JSDOM } from 'jsdom'; import assert from 'node:assert';
const dom = new JSDOM('<main id="app"></main>', { url: 'https://x.test/cardapio/' });
for (const k of ['window','document','localStorage','customElements','location']) globalThis[k] = dom.window[k];
globalThis.URL.createObjectURL = () => 'blob:x';
dom.window.fetch = (...a) => globalThis.fetch(...a);
dom.window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
dom.window.HTMLDialogElement.prototype.close = function () { this.onclose?.(); };
const { menu } = await import('../js/menu.js');
const { admin } = await import('../js/admin.js');
const { createClient } = await import('../js/vendor/supabase.js');
const { slugify, orderText } = await import('../js/lib.js');
const root = document.getElementById('app'), q = s => [...document.querySelectorAll(s)].at(-1), tick = () => new Promise(r => setTimeout(r, 30));
const ch = { on: () => ch, subscribe: () => ch };
assert.equal(slugify('Açaí do Zé!'), 'acai-do-ze');

// cliente real da Supabase com rede simulada: confere URLs, cabeçalhos e corpos enviados
const calls = [];
const P = { id: 'p1', name: '<img onerror=1>Pizza', price: 30, promo_price: null, available: true, category_id: null, glb_url: null,
  sizes: [{ name: 'Média', price: 40 }, { name: 'Grande', price: 55 }], sides: [{ name: 'Batata', price: 6 }, { name: 'Salada', price: 0 }], side_min: 1, side_max: 1,
  addons: [{ name: 'Borda', price: 8 }], removables: ['Cebola'] };
const menuJson = { restaurant: { id: 'r1', name: 'R', greeting: 'NOVO PEDIDO', whatsapp: '5515999999999', is_open: true, orders_enabled: true, color: '#7a1f3d', accent: '#f2b138' }, table: 'Mesa 04', categories: [], products: [P] };
globalThis.fetch = async (url, o = {}) => {
  const u = new URL(url), body = o.body ? JSON.parse(o.body) : null; calls.push([o.method, u.pathname, body]);
  const out = u.pathname.endsWith('get_menu') ? menuJson : u.pathname.endsWith('create_order')
    ? { id: 'abcdefgh1', table_label: 'Mesa 04', total: 138, notes: 'junto', created_at: new Date(), items: [{ name: 'Pizza', qty: 2, unit: 69, size: 'Grande', sides: [P.sides[0]], addons: P.addons, removed: ['Cebola'], note: 'bem passada' }] } : null;
  return new Response(JSON.stringify(out), { status: 200, headers: { 'content-type': 'application/json' } });
};
const sb = createClient('https://x.supabase.co', 'sb_publishable_test'); sb.channel = () => ch;
await menu(root, sb, 'r', 'tk-1');
assert.deepEqual(calls[0], ['POST', '/rest/v1/rpc/get_menu', { p_slug: 'r', p_token: 'tk-1' }]);
assert(!root.querySelector('.grid img'), 'XSS no cartão');
assert.match(root.querySelector('.grid').textContent, /a partir de.*40,00/);
q('[data-p]').click(); await tick();
assert(calls.some(c => c[1].endsWith('/track') && c[2].p_event === 'view'), 'view não registrado');
q('[data-add]').click();                                   // acompanhamento obrigatório (mín. 1)
assert.match(q('[data-err]').textContent, /1 a 1/); assert(!root.querySelector('.bar'));
q('[name=size][value=Grande]').checked = true; q('[name=side][value=Batata]').checked = true;
q('[name=add]').checked = true; q('[name=rem]').checked = true; q('[data-q]').value = 2; q('[data-n]').value = 'bem passada'; q('[data-add]').click();
assert.match(q('.bar').textContent, /\(2\).*138,00/);       // 2 x (55 + 6 + 8)
q('.bar').click(); q('[data-g]').value = 'junto'; q('[data-send]').click(); await tick();
const o = calls.find(c => c[1].endsWith('create_order'))[2];
assert.equal(o.p_slug, 'r'); assert.equal(o.p_token, 'tk-1'); assert.equal(o.p_notes, 'junto'); assert.match(o.p_request, /^[0-9a-f-]{36}$/);
assert.deepEqual(o.p_items[0], { id: 'p1', qty: 2, size: 'Grande', sides: ['Batata'], addons: ['Borda'], removed: ['Cebola'], note: 'bem passada' });
const href = decodeURIComponent(q('a.btn').href);
assert.match(href, /wa\.me\/5515999999999\?text=NOVO PEDIDO - R\n\nMesa 04\n\n2x Pizza \(Grande\) - R\$\s138,00[\s\S]*\+ Batata: R\$\s6,00[\s\S]*- sem Cebola[\s\S]*Observações gerais: junto\n\nTOTAL/);
assert(!root.querySelector('.bar'), 'sacola deveria esvaziar');
console.log('cardápio + cliente Supabase real OK');

// cardápio sem mesa: não permite pedir
menuJson.table = null; localStorage.clear(); root.innerHTML = '';
await menu(root, sb, 'r', null); q('[data-p]').click(); q('[name=size]').checked = true; q('[name=side]').checked = true; q('[data-add]').click();
q('.bar').click(); assert(q('[data-send]').disabled, 'sem mesa deveria bloquear');
console.log('bloqueio sem mesa OK');

// QR Code real (biblioteca empacotada)
const QR = (await import('../js/vendor/qrcode.js')).default;
assert.match(await QR.toString('https://x.test/?r=a&mesa=b', { type: 'svg' }), /^<svg/);

// painel: todas as abas, formulário de produto e QR das mesas
const rows = { restaurants: [{ id: 'r1', name: 'R', slug: 'r', color: '#000000', is_open: true }], tables: [{ id: 't1', label: 'Mesa 01', token: 'aaaa', active: true }],
  products: [{ id: 'p1', name: 'Pizza', price: 30 }], product_stats: [{ product_id: 'p1', views: 9, bag_adds: 4 }], orders: [{ id: 'o1', table_label: 'Mesa 01', total: 10, status: 'novo', created_at: new Date(), notes: null, items: [{ name: 'Pizza', qty: 1, size: 'Grande', sides: [], addons: [], removed: [], note: '' }] }] };
const query = t => { const o = { select: () => o, eq: () => o, order: () => o, limit: () => o, then: (a, b) => Promise.resolve({ data: rows[t] || [] }).then(a, b) }; return o; };
root.innerHTML = '';
await admin(root, { from: query, channel: () => ch, auth: { getSession: async () => ({ data: { session: {} } }), onAuthStateChange() {} } }); await tick();
assert.match(root.textContent, /Mais visualizados[\s\S]*Pizza9/);
for (const tab of ['Pedidos', 'Produtos', 'Categorias', 'Mesas e QR', 'Configurações']) { q(`[data-t="${tab}"]`).click(); await tick(); assert(root.querySelector('section').innerHTML, tab); }
q('[data-t="Mesas e QR"]').click(); await tick(); assert(root.querySelector('[data-c] svg'), 'QR não renderizou');
q('[data-t="Produtos"]').click(); await tick(); q('[data-new]').click();
assert(!q('[name=featured]').checked && q('[name=available]').checked, 'padrões do formulário');
for (const n of ['sizes', 'sides', 'side_min', 'side_max', 'glb_url', 'usdz_url', 'model_scale', 'nutrition']) assert(q(`[name=${n}]`), n);
console.log('painel + QR OK');
process.exit(0);
