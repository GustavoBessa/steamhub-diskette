'use strict';
let data = window.HUB_DATA || { games: [], collections: [] };
let activeCollection = 'todos';
const $ = id => document.getElementById(id);
const list = $('game-list');
const image = $('game-image');
let games = [];
let selectedIndex = 0;
let installed = new Set();
let complete = false;
let minutes = {};
let refreshing = false;
let currentArt = null;
let installedOnly = false;
let installationScanFinished = false;
window.setupInstalledFilter($('installed-filter'), active => { installedOnly = active; applyCatalog(data); });

function gameName(game) { return game.name || `AppID ${game.appId}`; }
function hoursText(value) {
  if (!Number.isSafeInteger(value) || value < 0) return '';
  if (value < 60) return `${value} min`;
  return `${(value / 60).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} h`;
}

function setCollection(slug) {
  activeCollection = slug;
  const collections = data.collections || [];
  const collection = collections.find(item => String(item.slug).toLowerCase() === String(slug).toLowerCase())
    || (slug === 'todos' ? collections[0] : null);
  $('collection-name').textContent = collection?.name || (collection ? 'Coleção' : 'Coleção não encontrada');
  games = (collection?.gameIds || []).map(id => (data.games || []).find(game => String(game.appId) === String(id))
    || { appId: String(id), name: `AppID ${id}` })
    .filter(game => window.isGameVisible(game) && (!installedOnly || installed.has(String(game.appId))));
  selectedIndex = 0;
  $('empty').hidden = games.length > 0;
  $('empty').textContent = installedOnly
    ? !installationScanFinished ? 'Verificando jogos instalados…' : !complete ? 'Não foi possível confirmar todas as instalações.' : 'Nenhum jogo instalado nesta coleção.'
    : 'Esta coleção não possui jogos disponíveis.';
  list.replaceChildren();
  games.forEach((game, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'game-item';
    button.setAttribute('role', 'option');
    const name = document.createElement('span');
    name.className = 'game-name';
    name.textContent = gameName(game);
    const time = document.createElement('span');
    time.className = 'game-time';
    time.hidden = true;
    const badges = document.createElement('span');
    badges.className = 'game-badges';
    badges.append(window.createDownloadIndicator(game.appId), window.createFamilyIndicator(game));
    button.append(window.createGameImage(game, 'game-icon'), name, badges, time);
    button.addEventListener('click', () => select(index));
    button.addEventListener('dblclick', () => launch(index));
    list.append(button);
  });
  updateRows();
  updateArt();
}

function updateRows() {
  games.forEach((game, index) => {
    const row = list.children[index];
    const active = index === selectedIndex;
    const id = String(game.appId);
    row.classList.toggle('selected', active);
    row.setAttribute('aria-selected', String(active));
    row.tabIndex = active ? 0 : -1;
    row.classList.toggle('not-installed', complete && !installed.has(id));
    window.updateDownloadIndicator(row.querySelector('.download-indicator'), installed.has(id), complete);
    const time = row.querySelector('.game-time');
    time.textContent = hoursText(minutes[id]);
    time.hidden = !time.textContent;
    const status = installed.has(id) ? 'Instalado' : complete ? 'Não instalado' : 'Instalação não verificada';
    row.title = `${gameName(game)} · ${status}${time.textContent ? ' · ' + time.textContent : ''} · Enter para abrir`;
  });
}
function updateArt() {
  const game = games[selectedIndex];
  const id = String(game?.appId || '');
  const valid = /^\d+$/.test(id);
  // Prefer the configured artwork and fall back to Steam's 460 x 215 header.
  const urls = game ? [game.image, game.heroImage, valid ? `https://cdn.cloudflare.steamstatic.com/steam/apps/${id}/header.jpg` : ''].filter(Boolean) : [];
  //const urls = game ? [game.image, game.heroImage, valid ? `https://cdn.cloudflare.steamstatic.com/steam/apps/${id}/library_600x900_2x.jpg` : ''].filter(Boolean) : [];
  const key = JSON.stringify(urls);
  if (key === currentArt) return;
  currentArt = key;
  image.hidden = true;
  image.removeAttribute('src');
  image.alt = game ? gameName(game) : '';
  const candidates = [...new Set(urls)];
  function tryNext() {
    if (key !== currentArt || !candidates.length) return;
    const probe = new Image();
    probe.onload = () => {
      if (key !== currentArt) return;
      image.src = probe.src;
      image.hidden = false;
    };
    probe.onerror = tryNext;
    probe.src = candidates.shift();
  }
  tryNext();
}

function select(index, focus = false) {
  if (!games.length) return;
  selectedIndex = (index + games.length) % games.length;
  updateRows();
  updateArt();
  const row = list.children[selectedIndex];
  if (focus) row.focus({ preventScroll: true });
  row.scrollIntoView({ block: 'nearest' });
}
function launch(index = selectedIndex) {
  const id = String(games[index]?.appId || '');
  if (/^\d+$/.test(id)) window.hub?.launchGame(id);
}
document.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.target.closest('#manage, #installed-filter')) return;
  const key = event.key.toLowerCase();
  if (['arrowup','arrowleft','w','a'].includes(key)) {
    event.preventDefault(); select(selectedIndex - 1, true);
  } else if (['arrowdown','arrowright','s','d'].includes(key)) {
    event.preventDefault(); select(selectedIndex + 1, true);
  } else if ((key === 'enter' || key === ' ') && event.target !== $('close')) {
    event.preventDefault();
    if (!event.repeat) launch();
  }
});
$('close').addEventListener('click', () => window.hub?.close());
$('manage').addEventListener('click', () => window.hub?.openManager());
function applyCatalog(catalog) {
  const selectedId = games[selectedIndex]?.appId;
  data = catalog;
  setCollection(activeCollection);
  const index = games.findIndex(game => game.appId === selectedId);
  if (index >= 0) select(index);
}
window.hub?.onLibraryChanged(applyCatalog);
window.hub?.getLibrary().then(result => {
  if (result.ok) applyCatalog(result.catalog);
  else { $('empty').hidden = false; $('empty').textContent = result.error; }
}).catch(() => { $('empty').hidden = false; $('empty').textContent = 'Não foi possível carregar os jogos salvos.'; });
window.hub?.onNavigate(route => {
  if (route.type === 'collection') setCollection(route.slug);
  else if (route.type === 'error') setCollection('');
  else setCollection('todos');
});
async function refresh() {
  if (refreshing || !window.hub?.getInstalledGames) return;
  refreshing = true;
  try {
    const result = await window.hub.getInstalledGames();
    installed = new Set((result.installed || []).map(String));
    complete = result.steamFound === true && result.complete === true;
    minutes = result.playtimeMinutes || {};
  } catch {
    installed = new Set(); complete = false; minutes = {};
  } finally {
    refreshing = false;
    installationScanFinished = true;
    if (installedOnly) applyCatalog(data);
    else updateRows();
  }
}
setCollection('todos');
refresh();
setInterval(refresh, 30000);
window.addEventListener('focus', refresh);
