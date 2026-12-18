import { createClient } from './vendor/supabase.js';
import { menu } from './menu.js';
import { admin } from './admin.js';

const SUPABASE_URL = 'https://qldymbvmzvkuukdmakfe.supabase.co';
const SUPABASE_KEY = 'sb_publishable_K8CMkwUJcKs8V0cQU2Nx_Q_et5oSomM';
const root = document.getElementById('app');

function showFatalError(error) {
  console.error('[Cardápio Digital Tech] Falha ao iniciar:', error);
  if (!root) return;
  root.innerHTML = `
    <section role="alert" style="max-width:620px;margin:12vh auto;padding:28px;font:16px/1.5 system-ui;text-align:center">
      <h1>Não foi possível abrir o sistema</h1>
      <p>O aplicativo encontrou um problema ao iniciar. Verifique sua conexão e tente novamente.</p>
      <button id="retry-app" type="button" style="padding:12px 20px;cursor:pointer">Tentar novamente</button>
    </section>`;
  root.querySelector('#retry-app')?.addEventListener('click', () => location.reload());
}

async function boot() {
  if (!root) throw new Error('Elemento #app não encontrado no index.html');
  const sb = createClient(SUPABASE_URL, SUPABASE_KEY);
  const params = new URLSearchParams(location.search);
  const slug = params.get('r');
  if (slug) {
    await menu(root, sb, slug, params.get('mesa'));
  } else {
    await admin(root, sb);
  }
}

boot().catch(showFatalError);
