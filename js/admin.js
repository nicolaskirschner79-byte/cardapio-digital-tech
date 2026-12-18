import { esc, money, $, on, modal, show3d, slugify, lineLabel } from './lib.js';
const parse = t => (t || '').split('\n').filter(l => l.trim()).map(l => { const [n, p = '0'] = l.split('='); const price = Number(p.replace(',', '.')); if (!n.trim() || !(price >= 0)) throw Error('Linha inválida: ' + l); return { name: n.trim(), price }; });
const dump = a => (a || []).map(x => `${x.name}=${x.price}`).join('\n');
const int = (x, d) => Number.isInteger(parseInt(x)) ? parseInt(x) : d;
const MIME = { glb: 'model/gltf-binary', usdz: 'model/vnd.usdz+zip' };
export async function admin(root, sb) {
  let rest, tab = 'Visão geral', live;
  const must = ({ data, error }) => { if (error) { alert(error.message); throw error; } return data; };
  const all = (t, order = 'name') => sb.from(t).select('*').eq('restaurant_id', rest.id).order(order).then(must);
  async function upload(file) {
    const ext = file.name.split('.').pop().toLowerCase();
    const path = `${rest.id}/${crypto.randomUUID()}.${ext}`;
    must(await sb.storage.from('media').upload(path, file, { contentType: MIME[ext] || file.type, cacheControl: '31536000' }));
    return sb.storage.from('media').getPublicUrl(path).data.publicUrl;
  }
  const field = ([k, label, type = 'text', extra], v) => {
    const x = v[k] ?? '';
    if (type === 'area') return `<label>${label}<textarea name="${k}">${esc(x)}</textarea></label>`;
    if (type === 'check') return `<label><input type="checkbox" name="${k}" ${v[k] ?? extra ?? true ? 'checked' : ''}> ${label}</label>`;
    if (type === 'select') return `<label>${label}<select name="${k}"><option value="">Nenhuma</option>${extra.map(c => `<option value="${c.id}" ${c.id === x ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>`;
    if (type === 'file') return `<label>${label}<input type="file" name="${k}" accept="${extra}"></label>${x ? `<label><input type="checkbox" name="${k}__del"> Remover arquivo atual</label>` : ''}`;
    return `<label>${label}<input name="${k}" type="${type}" ${type === 'number' ? 'step="0.01" min="0"' : ''} value="${esc(x)}"></label>`;
  };
  async function read(form, fields) {
    const out = {};
    for (const [k, , type = 'text'] of fields) {
      const el = form.querySelector(`[name="${k}"]`);
      if (type === 'check') out[k] = el.checked;
      else if (type === 'file') {
        if (el.files[0]) out[k] = await upload(el.files[0]);
        else if (form.querySelector(`[name="${k}__del"]`)?.checked) out[k] = null;
      } else out[k] = el.value.trim() === '' ? null : el.value.trim();
    }
    return out;
  }
  function form(box, fields, values, save) {
    box.insertAdjacentHTML('beforeend', `<form>${fields.map(f => field(f, values)).join('')}<p class="err"></p><button>Salvar</button></form>`);
    const f = box.lastElementChild;
    f.onsubmit = async e => {
      e.preventDefault(); const b = f.querySelector('button'); b.disabled = true;
      try { await save(await read(f, fields)); }
      catch (err) { $('.err', f).textContent = err.message; b.disabled = false; }
    };
  }
  async function write(table, row, id) {
    const res = id ? await sb.from(table).update(row).eq('id', id) : await sb.from(table).insert({ ...row, restaurant_id: rest.id });
    if (res.error) throw res.error;
  }
  const remove = async (table, id) => { if (confirm('Excluir este item?')) { must(await sb.from(table).delete().eq('id', id)); render(); } };

  async function crud(box, table, title, fields, map = x => x, unmap = x => x) {
    const rows = await all(table);
    box.innerHTML = `<div class="row"><h2>${title}</h2><button data-new>Adicionar</button></div>` + rows.map(r => `<div class="row"><b>${esc(r.name)}</b><span>${r.price != null ? money(r.price) : ''}</span><span>
      ${r.glb_url ? `<button class="alt" data-3="${r.id}">Ver 3D</button>` : ''} <button class="alt" data-e="${r.id}">Editar</button> <button class="alt" data-del="${r.id}">Excluir</button></span></div>`).join('');
    const edit = row => { const d = modal(`<h2>${title}</h2>`); form(d, fields, map(row), async v => { await write(table, unmap(v), row.id); d.close(); render(); }); };
    $('[data-new]', box).onclick = () => edit({});
    on(box, '[data-e]', b => edit(rows.find(r => r.id === b.dataset.e)));
    on(box, '[data-del]', b => remove(table, b.dataset.del));
    on(box, '[data-3]', b => show3d(rows.find(r => r.id === b.dataset['3'])));
  }
  const views = {
    async 'Visão geral'(box) {
      const [p, c, t, o, st] = await Promise.all([all('products'), all('categories'), all('tables', 'label'), all('orders', 'created_at'), all('product_stats', 'views')]);
      const sold = {}; o.filter(x => x.status !== 'cancelado').forEach(x => x.items.forEach(i => sold[i.name] = (sold[i.name] || 0) + i.qty));
      const today = o.filter(x => new Date(x.created_at).toDateString() === new Date().toDateString());
      const name = id => p.find(x => x.id === id)?.name || '?';
      const top = (t, e) => `<h2>${t}</h2>` + (e.filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([n, q]) => `<div class="row">${esc(n)}<b>${q}</b></div>`).join('') || '<p class="muted">Sem dados ainda.</p>');
      box.innerHTML = `<div class="grid">${[['Produtos', p.length], ['Categorias', c.length], ['Mesas', t.length], ['Pedidos', o.length], ['Pedidos hoje', today.length], ['Cardápio', rest.is_open ? 'Aberto' : 'Fechado']]
        .map(([n, v]) => `<div class="card"><div>${n}<h2>${v}</h2></div></div>`).join('')}</div>` +
        top('Mais pedidos', Object.entries(sold)) + top('Mais visualizados', st.map(s => [name(s.product_id), s.views])) + top('Mais adicionados à sacola', st.map(s => [name(s.product_id), s.bag_adds]));
    },
    async Pedidos(box) {
      const rows = (await all('orders', 'created_at')).reverse();
      box.innerHTML = rows.map(o => `<div class="row"><div><b>${esc(o.table_label)}</b> ${new Date(o.created_at).toLocaleString('pt-BR')} <b>${money(o.total)}</b><br>
        ${o.items.map(i => esc(`${i.qty}x ${i.name} ${lineLabel(i)}`)).join('<br>')}
        ${o.notes ? `<br>Obs: ${esc(o.notes)}` : ''}</div><select data-o="${o.id}" style="width:auto">${['novo', 'preparando', 'entregue', 'cancelado'].map(s => `<option ${s === o.status ? 'selected' : ''}>${s}</option>`).join('')}</select></div>`).join('') || '<p>Os pedidos aparecem aqui assim que os clientes enviarem.</p>';
      box.querySelectorAll('[data-o]').forEach(s => s.onchange = async () => must(await sb.from('orders').update({ status: s.value }).eq('id', s.dataset.o)));
    },
    async Produtos(box) {
      const cats = await all('categories');
      await crud(box, 'products', 'Produtos', [['name', 'Nome'], ['description', 'Descrição', 'area'], ['category_id', 'Categoria', 'select', cats],
        ['price', 'Preço', 'number'], ['promo_price', 'Preço promocional', 'number'], ['image_url', 'Foto', 'file', 'image/jpeg,image/png,image/webp'],
        ['ingredients', 'Ingredientes'], ['allergens', 'Alergênicos'], ['weight', 'Peso ou volume'], ['prep_time', 'Tempo de preparo'], ['nutrition', 'Informações nutricionais', 'area'],
        ['sizes', 'Tamanhos, um por linha, com preço final (Grande=42.00)', 'area'], ['sides', 'Acompanhamentos, um por linha (Batata=6.00)', 'area'],
        ['side_min', 'Acompanhamentos: mínimo', 'number'], ['side_max', 'Acompanhamentos: máximo', 'number'], ['addons', 'Adicionais, um por linha (Bacon=5.00)', 'area'],
        ['removables', 'Ingredientes removíveis, separados por vírgula'], ['glb_url', 'Modelo 3D .glb (até 15 MB, em metros)', 'file', '.glb'],
        ['usdz_url', 'Modelo .usdz para iPhone (opcional)', 'file', '.usdz'], ['model_scale', 'Escala do modelo (1 = original)', 'number'],
        ['available', 'Disponível', 'check'], ['featured', 'Destaque', 'check', false]],
        r => ({ model_scale: 1, side_min: 0, side_max: 1, ...r, addons: dump(r.addons), sizes: dump(r.sizes), sides: dump(r.sides), removables: (r.removables || []).join(', ') }),
        v => ({ ...v, model_scale: v.model_scale || 1, addons: parse(v.addons), sizes: parse(v.sizes), sides: parse(v.sides), side_min: int(v.side_min, 0), side_max: int(v.side_max, 1),
          removables: (v.removables || '').split(',').map(x => x.trim()).filter(Boolean) }));
    },
    Categorias: box => crud(box, 'categories', 'Categorias', [['name', 'Nome'], ['position', 'Ordem', 'number'], ['active', 'Ativa', 'check']], x => x, v => ({ ...v, position: parseInt(v.position) || 0 })),
    async 'Mesas e QR'(box) {
      const rows = (await all('tables', 'label'));
      const url = t => `${location.origin}${location.pathname}?r=${rest.slug}&mesa=${t.token}`;
      box.innerHTML = `<div class="row"><input type="number" min="1" max="100" value="5" style="width:90px"><button data-add>Criar mesas</button><button class="alt" data-print>Imprimir ou salvar PDF</button></div>
        <div class="grid" id="qrs">${rows.map(t => `<div class="qr"><h3>${esc(t.label)}${t.active ? '' : ' (inativa)'}</h3><div data-c="${t.id}"></div>
        <button class="alt" data-png="${t.id}">Baixar</button> <a class="btn" target="_blank" href="${esc(url(t))}">Abrir</a> <button class="alt" data-ren="${t.id}">Renomear</button>
        <button class="alt" data-tg="${t.id}">${t.active ? 'Desativar' : 'Ativar'}</button> <button class="alt" data-del="${t.id}">Excluir</button></div>`).join('')}</div>`;
      const get = id => rows.find(t => t.id === id);
      $('[data-add]', box).onclick = async () => {
        const n = Math.min(100, parseInt($('input', box).value) || 0); const start = rows.length;
        if (n > 0) must(await sb.from('tables').insert(Array.from({ length: n }, (_, i) => ({ restaurant_id: rest.id, label: `Mesa ${String(start + i + 1).padStart(2, '0')}` }))));
        render();
      };
      $('[data-print]', box).onclick = () => print();
      on(box, '[data-del]', b => remove('tables', b.dataset.del));
      on(box, '[data-tg]', async b => { await write('tables', { active: !get(b.dataset.tg).active }, b.dataset.tg); render(); });
      on(box, '[data-ren]', async b => { const label = prompt('Nome da mesa', get(b.dataset.ren).label); if (label) { await write('tables', { label }, b.dataset.ren); render(); } });
      const QR = (await import('./vendor/qrcode.js')).default, svgs = {};
      for (const t of rows) { svgs[t.id] = await QR.toString(url(t), { type: 'svg', margin: 1, width: 180 }); $(`[data-c="${t.id}"]`, box).innerHTML = svgs[t.id]; }
      on(box, '[data-png]', b => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([svgs[b.dataset.png]], { type: 'image/svg+xml' })); a.download = get(b.dataset.png).label + '.svg'; a.click(); });
    },
    async 'Configurações'(box) {
      box.innerHTML = `<p>Seu cardápio: <a target="_blank" href="?r=${esc(rest.slug)}">abrir</a></p>`;
      form(box, [['name', 'Nome exibido'], ['description', 'Descrição', 'area'], ['address', 'Endereço'], ['hours', 'Horário de funcionamento'],
        ['logo_url', 'Logotipo', 'file', 'image/jpeg,image/png,image/webp'], ['cover_url', 'Capa', 'file', 'image/jpeg,image/png,image/webp'],
        ['color', 'Cor principal', 'color'], ['accent', 'Cor de destaque', 'color'], ['whatsapp', 'WhatsApp com DDI e DDD (só números)'],
        ['greeting', 'Mensagem inicial do pedido'], ['closed_message', 'Mensagem de fechado'], ['is_open', 'Restaurante aberto', 'check'], ['orders_enabled', 'Aceitar pedidos', 'check']], rest,
        async v => {
          v.whatsapp = v.whatsapp?.replace(/\D/g, '') || null; v.greeting ||= 'NOVO PEDIDO'; v.closed_message ||= 'Estamos fechados no momento.';
          const res = await sb.from('restaurants').update(v).eq('id', rest.id).select().single();
          if (res.error) throw res.error; rest = res.data; render();
        });
      box.querySelectorAll('[type=color]').forEach(i => i.oninput = () => document.documentElement.style.setProperty(i.name === 'color' ? '--c' : '--a', i.value));
    },
  };
  async function render() {
    document.documentElement.style.setProperty('--c', rest.color);
    root.innerHTML = `<div class="row"><h1>${esc(rest.name)}</h1><button class="alt" data-out>Sair</button></div>
      <nav>${Object.keys(views).map(v => `<button class="${v === tab ? '' : 'alt'}" data-t="${v}">${v}</button>`).join('')}</nav><section></section>`;
    on(root, '[data-t]', b => { tab = b.dataset.t; render(); });
    $('[data-out]', root).onclick = async () => { await sb.auth.signOut(); location.reload(); };
    await views[tab]($('section', root));
  }
  function login() {
    root.innerHTML = `<h1>Cardápio Digital 3D</h1><p>Entre no painel do seu restaurante.</p>
      <form><label>E-mail<input type="email" required></label><label>Senha<input type="password" minlength="8" required></label><p class="err"></p>
      <button>Entrar</button> <button type="button" class="alt" data-up>Criar conta</button> <button type="button" class="alt" data-rec>Esqueci a senha</button></form>`;
    const f = $('form', root), msg = t => $('.err', f).textContent = t;
    const cred = () => ({ email: $('[type=email]', f).value, password: $('[type=password]', f).value });
    const redirect = location.origin + location.pathname;
    f.onsubmit = async e => { e.preventDefault(); const { error } = await sb.auth.signInWithPassword(cred()); error ? msg(error.message) : start(); };
    $('[data-up]', f).onclick = async () => {
      if (!f.reportValidity()) return;
      const { data, error } = await sb.auth.signUp({ ...cred(), options: { emailRedirectTo: redirect } });
      error ? msg(error.message) : data.session ? start() : msg('Confirme o e-mail que enviamos e depois entre.');
    };
    $('[data-rec]', f).onclick = async () => {
      const { error } = await sb.auth.resetPasswordForEmail(cred().email, { redirectTo: redirect });
      msg(error ? error.message : 'Se o e-mail existir, você receberá o link.');
    };
  }
  async function start() {
    const { data: { session } } = await sb.auth.getSession();
    if (recovering) return;
    if (!session) return login();
    rest = must(await sb.from('restaurants').select('*').limit(1))[0];
    if (!rest) {
      root.innerHTML = '<h1>Cadastre seu restaurante</h1>';
      return form(root, [['name', 'Nome'], ['slug', 'Endereço do cardápio (letras minúsculas, números e hífen)']], {}, async v => {
        v.slug = slugify(v.slug || v.name);
        const { error } = await sb.from('restaurants').insert(v); if (error) throw error; start();
      });
    }
    if (!live) live = sb.channel('orders').on('postgres_changes', { event: '*', schema: 'public', table: 'orders', filter: 'restaurant_id=eq.' + rest.id }, () => { if (tab === 'Pedidos' || tab === 'Visão geral') render(); }).subscribe();
    render();
  }
  let recovering = false;
  sb.auth.onAuthStateChange(ev => {
    if (ev !== 'PASSWORD_RECOVERY') return;
    recovering = true;
    root.innerHTML = '<h1>Nova senha</h1>';
    form(root, [['password', 'Nova senha (mínimo 8 caracteres)', 'password']], {}, async v => {
      if ((v.password || '').length < 8) throw Error('Use pelo menos 8 caracteres.');
      const { error } = await sb.auth.updateUser({ password: v.password }); if (error) throw error;
      recovering = false; start();
    });
  });
  await start();
}
