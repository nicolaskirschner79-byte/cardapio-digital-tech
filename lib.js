export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const money = n => Number(n).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const $ = (s, el = document) => el.querySelector(s);
export const on = (el, sel, fn) => el.querySelectorAll(sel).forEach(b => b.onclick = e => fn(b, e));
export function modal(html) {
  const d = document.createElement('dialog');
  d.innerHTML = `<button class="alt" data-x>Fechar</button>${html}`;
  document.body.append(d);
  d.onclose = () => d.remove();
  $('[data-x]', d).onclick = () => d.close();
  d.showModal();
  return d;
}
export async function show3d(p) {
  if (!customElements.get('model-viewer'))
    await import('https://cdn.jsdelivr.net/npm/@google/model-viewer@3.5.0/dist/model-viewer.min.js');
  const s = Number(p.model_scale) || 1;
  const d = modal(`<h2>${esc(p.name)}</h2>
  <model-viewer src="${esc(p.glb_url)}" ${p.usdz_url ? `ios-src="${esc(p.usdz_url)}"` : ''} alt="${esc(p.name)}" scale="${s} ${s} ${s}"
   ar ar-modes="webxr scene-viewer quick-look" ar-scale="fixed" ar-placement="floor" camera-controls touch-action="pan-y" shadow-intensity="1">
   <button slot="ar-button" class="ar">Ver em 3D na minha mesa</button></model-viewer>
  <p class="muted" data-m>Carregando modelo…</p>`);
  const v = $('model-viewer', d), m = $('[data-m]', d);
  v.addEventListener('load', () => m.textContent = v.canActivateAR
    ? 'A escala é aproximada e pode variar conforme o aparelho.'
    : 'Este aparelho não suporta realidade aumentada. Gire o modelo com o dedo.');
  v.addEventListener('error', () => m.textContent = 'Não foi possível carregar o modelo 3D.');
}
export const slugify = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
export const lineLabel = i => [i.size, ...(i.sides || []).map(x => x.name), ...i.addons.map(a => '+' + a.name), ...i.removed.map(x => 'sem ' + x), i.note].filter(Boolean).join(', ');
export function orderText(r, o) {
  const item = i => [`${i.qty}x ${i.name}${i.size ? ` (${i.size})` : ''} - ${money(i.unit * i.qty)}`,
    ...(i.sides || []).map(x => `  + ${x.name}${Number(x.price) ? `: ${money(x.price)}` : ''}`),
    ...i.addons.map(a => `  + ${a.name}: ${money(a.price)}`), ...i.removed.map(x => `  - sem ${x}`), i.note ? `  Obs: ${i.note}` : null].filter(Boolean).join('\n');
  const hora = new Date(o.created_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return [`${r.greeting} - ${r.name}`, o.table_label, o.items.map(item).join('\n\n'), o.notes ? `Observações gerais: ${o.notes}` : null,
    `TOTAL: ${money(o.total)}\nHorário: ${hora}\nPedido: ${o.id.slice(0, 8)}`].filter(Boolean).join('\n\n');
}
