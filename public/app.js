const KEY_URL = 'phonevps.panelUrl';
const KEY_AGENT = 'phonevps.agentKey';

const $ = (sel) => document.querySelector(sel);
const state = {
  url: localStorage.getItem(KEY_URL) || '',
  key: localStorage.getItem(KEY_AGENT) || '',
  configuredUrl: '',
  busy: false,
};

let toastTimer;

function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

function normalise(input) {
  const raw = String(input || '').trim();
  if (!raw) return '';
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    return new URL(withScheme).origin;
  } catch {
    return '';
  }
}

function currentUrl() {
  return normalise(state.url) || state.configuredUrl;
}

function connectCommand() {
  const base = currentUrl();
  if (!base) return '';
  const key = state.key.trim();
  return key
    ? `curl -fsSL "${base}/agent/connect.sh?key=${key}" | bash -s "${base}" "${key}"`
    : `curl -fsSL ${base}/agent/connect.sh | bash -s ${base}`;
}

function render() {
  const base = currentUrl();
  const cmd = connectCommand();
  $('#cmd').textContent = cmd || 'Set a panel address above to build the command.';
  $('#openPanel').href = base || '#';
  $('#openPanel').classList.toggle('disabled', !base);
  $('#panelUrl').value = state.url || state.configuredUrl;
  $('#agentKey').value = state.key;
  $('#pingUrl').textContent = `${location.origin}/api/keepalive`;
}

function paintStatus(data) {
  const dot = $('#statusDot');
  dot.className = 'dot';
  const stateEl = $('#statState');

  // No address at all is "not configured". A probed address that answered with
  // an error (404 expired tunnel, 5xx) is a real offline state with details.
  if (data.error && !data.origin) {
    dot.classList.add('bad');
    stateEl.textContent = 'not configured';
    $('#statChecked').textContent = data.error;
    $('#statMs').textContent = '—';
    $('#statCode').textContent = '—';
    $('#statAuth').textContent = '—';
    $('#statTunnel').textContent = '—';
    $('#statDevices').textContent = '—';
    return;
  }

  dot.classList.add(data.ok ? 'ok' : 'bad');
  stateEl.textContent = data.ok ? 'online' : 'offline';
  $('#statMs').textContent = data.ms ? `${data.ms} ms` : '—';
  $('#statCode').textContent = data.status ? `HTTP ${data.status}` : 'no answer';
  $('#statAuth').textContent = data.authRequired ? 'required' : data.ok ? 'open' : '—';
  $('#statTunnel').textContent = data.tunnel || '—';
  $('#statDevices').textContent = data.hostname
    ? `${data.hostname} · bind ${data.bind || '—'}`
    : data.error || '—';
  $('#statChecked').textContent = data.error
    ? data.error
    : `checked ${new Date(data.checkedAt).toLocaleTimeString()}`;
}

async function check() {
  if (state.busy) return;
  state.busy = true;
  try {
    const qs = state.url ? `?url=${encodeURIComponent(state.url)}` : '';
    const res = await fetch(`/api/status${qs}`, { cache: 'no-store' });
    const data = await res.json();
    if (data.configuredUrl && !state.configuredUrl) {
      state.configuredUrl = data.configuredUrl;
    }
    paintStatus(data);
    if (!state.url && data.configuredUrl) {
      state.url = '';
      render();
    }
  } catch (err) {
    paintStatus({ error: 'The dashboard API did not answer.' });
  } finally {
    state.busy = false;
  }
}

$('#saveUrl').addEventListener('click', () => {
  const value = $('#panelUrl').value;
  const clean = normalise(value);
  if (value.trim() && !clean) {
    toast('That does not look like a URL');
    return;
  }
  state.url = clean;
  if (clean) localStorage.setItem(KEY_URL, clean);
  else localStorage.removeItem(KEY_URL);
  render();
  toast(clean ? 'Panel address saved' : 'Cleared — using the configured URL');
  check();
});

$('#panelUrl').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') $('#saveUrl').click();
});

$('#agentKey').addEventListener('input', () => {
  state.key = $('#agentKey').value;
  if (state.key) localStorage.setItem(KEY_AGENT, state.key);
  else localStorage.removeItem(KEY_AGENT);
  render();
});

$('#showKey').addEventListener('click', () => {
  const input = $('#agentKey');
  const hidden = input.type === 'password';
  input.type = hidden ? 'text' : 'password';
  $('#showKey').textContent = hidden ? 'Hide' : 'Show';
});

async function copy(text, okMsg) {
  if (!text) return toast('Nothing to copy yet');
  try {
    await navigator.clipboard.writeText(text);
    toast(okMsg);
  } catch {
    toast('Copy failed — select the text instead');
  }
}

$('#copyCmd').addEventListener('click', () => copy(connectCommand(), 'Command copied'));
$('#copyPing').addEventListener('click', () => copy($('#pingUrl').textContent, 'Keep-alive URL copied'));
$('#refresh').addEventListener('click', check);

render();
check();
setInterval(check, 30000);
