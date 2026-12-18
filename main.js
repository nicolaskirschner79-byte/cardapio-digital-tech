import { createClient } from './vendor/supabase.js';
import { menu } from './menu.js';
import { admin } from './admin.js';
const sb = createClient('https://qldymbvmzvkuukdmakfe.supabase.co', 'sb_publishable_K8CMkwUJcKs8V0cQU2Nx_Q_et5oSomM');
const q = new URLSearchParams(location.search), root = document.getElementById('app');
q.get('r') ? menu(root, sb, q.get('r'), q.get('mesa')) : admin(root, sb);
