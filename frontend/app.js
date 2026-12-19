import { CONFIG } from './config.js';

const $ = (sel) => document.querySelector(sel);
const redirectUri = location.origin + location.pathname.replace(/index\.html$/, '');

// Crea elementos con textContent: los datos de las ofertas nunca se insertan como HTML.
function h(tag, props = {}, ...children) {
  const el = Object.assign(document.createElement(tag), props);
  for (const child of children.flat()) if (child != null && child !== false) el.append(child);
  return el;
}

const state = { jobs: [], updatedAt: null, profile: null, categories: {}, selectedSkills: new Set() };

function setStatus(text) {
  $('#status').textContent = text;
}

// --- Sesión con Cognito: código de autorización + PKCE, sin librerías ---

const base64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function login() {
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const stateParam = base64url(crypto.getRandomValues(new Uint8Array(16)));
  sessionStorage.setItem('pkce', JSON.stringify({ verifier, state: stateParam }));
  const challenge = base64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  const url = new URL(`${CONFIG.cognitoDomain}/oauth2/authorize`);
  url.search = new URLSearchParams({
    response_type: 'code',
    client_id: CONFIG.clientId,
    redirect_uri: redirectUri,
    scope: 'openid email',
    code_challenge: challenge,
    code_challenge_method: 'S256',
    state: stateParam,
  });
  location.assign(url);
}

async function handleCallback() {
  const params = new URLSearchParams(location.search);
  const code = params.get('code');
  if (!code) return;
  history.replaceState(null, '', redirectUri);
  const pkce = JSON.parse(sessionStorage.getItem('pkce') ?? 'null');
  sessionStorage.removeItem('pkce');
  if (!pkce || pkce.state !== params.get('state')) return setStatus('No se pudo validar el inicio de sesión. Inténtalo de nuevo.');

  const res = await fetch(`${CONFIG.cognitoDomain}/oauth2/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'authorization_code', client_id: CONFIG.clientId, code, redirect_uri: redirectUri, code_verifier: pkce.verifier }),
  });
  if (!res.ok) return setStatus('No se pudo completar el inicio de sesión.');
  const tokens = await res.json();
  sessionStorage.setItem('tokens', JSON.stringify({ access: tokens.access_token, id: tokens.id_token }));
}

function claims(jwt) {
  return JSON.parse(atob(jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
}

// Token vigente o null. Al expirar (1 hora) se vuelve a iniciar sesión.
function session() {
  const tokens = JSON.parse(sessionStorage.getItem('tokens') ?? 'null');
  if (!tokens || claims(tokens.access).exp * 1000 < Date.now() + 30_000) return null;
  return { access: tokens.access, email: claims(tokens.id).email };
}

function logout() {
  sessionStorage.removeItem('tokens');
  const url = new URL(`${CONFIG.cognitoDomain}/logout`);
  url.search = new URLSearchParams({ client_id: CONFIG.clientId, logout_uri: redirectUri });
  location.assign(url);
}

// --- Ofertas ---

const MODALITY = { fully_remote: 'Remota', remote_local: 'Remota en un país', hybrid: 'Híbrida', no_remote: 'Presencial' };
const dateFmt = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', year: 'numeric' });

async function loadJobs() {
  const res = await fetch(`${CONFIG.apiUrl}/jobs`);
  if (!res.ok) throw new Error(`La API respondió ${res.status}`);
  const data = await res.json();
  state.jobs = data.jobs;
  state.updatedAt = data.updatedAt;
  if (data.stale) setStatus('Los datos tienen más de 24 horas sin actualizarse, así que no se muestran.');
  renderSkillChips();
  renderJobs();
}

function renderSkillChips() {
  const skills = [...new Set(state.jobs.flatMap((j) => j.skills))].sort((a, b) => a.localeCompare(b));
  $('#skill-chips').replaceChildren(
    ...skills.map((skill) =>
      h('button', {
        type: 'button',
        className: 'chip',
        textContent: skill,
        ariaPressed: String(state.selectedSkills.has(skill)),
        onclick: (e) => {
          state.selectedSkills.has(skill) ? state.selectedSkills.delete(skill) : state.selectedSkills.add(skill);
          e.currentTarget.ariaPressed = String(state.selectedSkills.has(skill));
          renderJobs();
        },
      }),
    ),
  );
}

function scoreClass(score) {
  return score >= 80 ? 'high' : score >= 60 ? 'mid' : 'low';
}

function renderJobs() {
  const form = $('#filters');
  const q = form.q.value.trim().toLowerCase();
  const minScore = Number(form.minScore.value);
  const days = Number(form.days.value);
  const since = days ? Date.now() - days * 86_400_000 : 0;
  const modalities = new Set([...form.querySelectorAll('[name=modality]:checked')].map((el) => el.value));
  form.minScoreOut.value = minScore;

  const jobs = state.jobs
    .filter((j) => j.score >= minScore)
    .filter((j) => Date.parse(j.publishedAt) >= since)
    .filter((j) => modalities.has(j.modality))
    .filter((j) => [...state.selectedSkills].every((s) => j.skills.includes(s)))
    .filter((j) => !q || [j.title, j.company, ...j.reasons].join(' ').toLowerCase().includes(q))
    .sort((a, b) => (form.sort.value === 'date' ? Date.parse(b.publishedAt) - Date.parse(a.publishedAt) : b.score - a.score));

  const updated = state.updatedAt ? ` Actualizado: ${new Date(state.updatedAt).toLocaleString('es-CO')}` : '';
  $('#count').textContent = `${jobs.length} de ${state.jobs.length} ofertas.${updated}`;
  $('#jobs').replaceChildren(
    ...jobs.map((j) =>
      h(
        'li',
        { className: 'job' },
        h('span', { className: `score ${scoreClass(j.score)}`, textContent: j.score, title: `Puntaje ${j.score} de 100` }),
        h(
          'div',
          { className: 'job-body' },
          h('h3', {}, h('a', { href: j.url, target: '_blank', rel: 'noopener', textContent: j.title })),
          h('p', { className: 'meta', textContent: [j.company, MODALITY[j.modality] ?? j.modality, j.countries.join(', '), dateFmt.format(new Date(j.publishedAt))].join(' · ') }),
          h('ul', { className: 'reasons' }, j.reasons.map((r) => h('li', { textContent: r }))),
        ),
      ),
    ),
  );
  if (!jobs.length) $('#jobs').append(h('li', { className: 'empty', textContent: 'No hay ofertas con estos filtros.' }));
}

// --- Perfil de búsqueda ---

async function loadProfile() {
  const res = await fetch(`${CONFIG.apiUrl}/settings`);
  if (!res.ok) throw new Error(`La API respondió ${res.status}`);
  const data = await res.json();
  state.profile = data.profile;
  state.categories = data.categories;
  renderProfile();
}

function skillRow(skill = { name: '', keywords: [], points: 5 }, disabled) {
  const row = h(
    'tr',
    {},
    h('td', {}, h('input', { name: 'skillName', value: skill.name, required: true, maxLength: 40, disabled, ariaLabel: 'Nombre' })),
    h('td', {}, h('input', { name: 'skillKeywords', value: skill.keywords.join(', '), required: true, disabled, ariaLabel: 'Palabras clave' })),
    h('td', {}, h('input', { name: 'skillPoints', type: 'number', min: -50, max: 50, step: 1, value: skill.points, required: true, disabled, ariaLabel: 'Puntos' })),
    h('td', {}, h('button', { type: 'button', className: 'btn btn-ghost', textContent: 'Quitar', disabled, onclick: () => row.remove() })),
  );
  return row;
}

function renderProfile() {
  const editable = Boolean(session());
  const p = state.profile;
  const form = $('#profile');
  $('#profile-hint').textContent = editable
    ? 'Los cambios se aplican a la próxima búsqueda y se vuelven a puntuar las ofertas al guardar.'
    : 'Este es el perfil con el que el radar busca y puntúa. Inicia sesión para editarlo.';
  $('#skills-body').replaceChildren(...p.skills.map((s) => skillRow(s, !editable)));
  form.threshold.value = p.threshold;
  form.onsiteCountries.value = p.onsiteCountries.join(', ');
  form.penalizeAdvancedEnglish.checked = p.penalizeAdvancedEnglish;
  $('#categories').replaceChildren(
    ...Object.entries(state.categories).map(([slug, name]) =>
      h('label', { className: 'check' }, h('input', { type: 'checkbox', name: 'category', value: slug, checked: p.categories.includes(slug) }), ` ${name}`),
    ),
  );
  for (const el of form.elements) el.disabled = !editable;
}

const splitList = (text) => text.split(',').map((s) => s.trim()).filter(Boolean);

async function saveProfile(event) {
  event.preventDefault();
  const auth = session();
  if (!auth) return login();
  const form = $('#profile');
  const profile = {
    skills: [...$('#skills-body').rows].map((row) => ({
      name: row.querySelector('[name=skillName]').value.trim(),
      keywords: splitList(row.querySelector('[name=skillKeywords]').value),
      points: Number(row.querySelector('[name=skillPoints]').value),
    })),
    threshold: Number(form.threshold.value),
    categories: [...form.querySelectorAll('[name=category]:checked')].map((el) => el.value),
    onsiteCountries: splitList(form.onsiteCountries.value),
    penalizeAdvancedEnglish: form.penalizeAdvancedEnglish.checked,
  };

  const save = $('#save');
  const saveStatus = (text) => { $('#save-status').textContent = text; };
  $('#profile-errors').replaceChildren();
  save.disabled = true;
  saveStatus('Guardando...');
  let refreshing = false;
  try {
    const res = await fetch(`${CONFIG.apiUrl}/settings`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${auth.access}` },
      body: JSON.stringify(profile),
    });
    if (res.status === 401) return login();
    const data = await res.json();
    if (!res.ok) {
      saveStatus('');
      return $('#profile-errors').replaceChildren(...(data.errors ?? ['Error al guardar']).map((e) => h('li', { textContent: e })));
    }
    state.profile = data.profile;
    refreshing = true;
    saveStatus('Perfil guardado. Volviendo a puntuar las ofertas, tarda alrededor de un minuto.');
    // El collector corre en segundo plano y la API guarda en caché el snapshot por un minuto.
    // El botón sigue bloqueado mientras tanto para no lanzar varias ejecuciones seguidas.
    setTimeout(() => {
      loadJobs()
        .then(() => saveStatus('Listo: las ofertas ya están puntuadas con el perfil nuevo.'))
        .catch(() => saveStatus('Perfil guardado, pero no se pudieron recargar las ofertas. Recarga la página.'))
        .finally(() => { save.disabled = false; });
    }, 65_000);
  } catch {
    saveStatus('No se pudo guardar. Revisa tu conexión e inténtalo de nuevo.');
  } finally {
    if (!refreshing) save.disabled = false;
  }
}

// --- Pestañas e inicio ---

function selectTab(name) {
  for (const tab of ['jobs', 'profile']) {
    $(`#tab-${tab}`).ariaSelected = String(tab === name);
    $(`#panel-${tab}`).hidden = tab !== name;
  }
}

async function init() {
  $('#tab-jobs').onclick = () => selectTab('jobs');
  $('#tab-profile').onclick = () => selectTab('profile');
  $('#filters').oninput = renderJobs;
  $('#filters').onsubmit = (e) => e.preventDefault();
  $('#profile').onsubmit = saveProfile;
  $('#add-skill').onclick = () => $('#skills-body').append(skillRow());
  $('#login').onclick = login;
  $('#logout').onclick = logout;

  await handleCallback().catch(() => setStatus('No se pudo completar el inicio de sesión.'));
  const auth = session();
  $('#login').hidden = Boolean(auth);
  $('#logout').hidden = !auth;
  $('#user').textContent = auth?.email ?? '';
  if (auth) selectTab('profile');

  setStatus('Cargando ofertas...');
  try {
    await Promise.all([loadJobs(), loadProfile()]);
    if ($('#status').textContent === 'Cargando ofertas...') setStatus('');
  } catch (err) {
    setStatus(`No se pudieron cargar los datos: ${err.message}`);
  }
}

init();
