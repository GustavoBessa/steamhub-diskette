'use strict';
window.isGameVisible = game => !(game.familyShared === true && game.familySharing === 'unsupported');
window.setupInstalledFilter = function (button, onChange) {
  let active = false;
  const icon = window.createDownloadIndicator('');
  window.updateDownloadIndicator(icon, true, true);
  icon.removeAttribute('role');
  icon.removeAttribute('aria-label');
  icon.removeAttribute('title');
  icon.setAttribute('aria-hidden', 'true');
  button.replaceChildren(icon);
  button.setAttribute('aria-pressed', 'false');
  button.setAttribute('aria-label', 'Mostrar apenas jogos instalados');
  button.title = 'Mostrar apenas jogos instalados';
  button.addEventListener('click', () => {
    active = !active;
    button.setAttribute('aria-pressed', String(active));
    button.title = active ? 'Filtro: instalados — clique para mostrar todos' : 'Mostrar apenas jogos instalados';
    onChange(active);
  });
};
window.createFamilyIndicator = function (game) {
  const badge = document.createElement('span');
  badge.className = 'family-indicator';
  badge.hidden = game.familyShared !== true;
  const owners = (game.familyOwners || []).map(owner => owner.name).join(', ');
  badge.dataset.sharing = game.familySharing || 'supported';
  badge.title = game.familySharing === 'unknown'
    ? `Biblioteca de ${owners || 'membro da família'} — compartilhamento não verificado`
    : owners ? `Biblioteca de ${owners} — compartilhamento indicado na loja; acesso pela família não verificado` : 'Compartilhado pela Família Steam';
  badge.setAttribute('role', 'img');
  badge.setAttribute('aria-label', badge.title);
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', 'M15 20v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2M9 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6M17 4a3 3 0 0 1 0 6m1 4a4 4 0 0 1 3 4v2');
  svg.append(path);
  badge.append(svg);
  return badge;
};
window.createDownloadIndicator = function (appId) {
  const indicator = document.createElement('span');
  indicator.className = 'download-indicator';
  indicator.dataset.appId = String(appId);
  indicator.setAttribute('role', 'img');
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', 'M12 3v12m-4-4 4 4 4-4M5 16v4h14v-4');
  svg.append(path);
  indicator.append(svg);
  window.updateDownloadIndicator(indicator, false, false);
  return indicator;
};
window.updateDownloadIndicator = function (indicator, installed, complete) {
  const state = installed ? 'installed' : complete ? 'not-installed' : 'unknown';
  const labels = { installed: 'Instalado', 'not-installed': 'Não instalado — disponível para baixar', unknown: 'Instalação não verificada' };
  const paths = {
    installed: 'M6 11l4 4 8-9M5 17v3h14v-3',
    'not-installed': 'M12 3v12m-4-4 4 4 4-4M5 16v4h14v-4',
    unknown: 'M9 8a3 3 0 1 1 5 2c-2 1-2 2-2 3m0 3v.2M5 19v2h14v-2'
  };
  indicator.hidden = false;
  indicator.dataset.state = state;
  indicator.title = labels[state];
  indicator.setAttribute('aria-label', labels[state]);
  indicator.querySelector('path').setAttribute('d', paths[state]);
};
// Shared by the catalog and collection screens, with a local placeholder if offline.
window.createGameImage = function (game, className = '', preferBanner = false) {
  const image = document.createElement('img');
  image.className = className;
  image.alt = '';
  image.loading = 'lazy';
  image.draggable = false;
  const fallback = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" rx="8" fill="#173b2b"/><path d="M14 17h20l5 17h-8l-4-5h-6l-4 5H9z" fill="none" stroke="#72e5a5" stroke-width="2"/><path d="M15 23h8m-4-4v8" stroke="#72e5a5" stroke-width="2"/><circle cx="31" cy="23" r="2" fill="#72e5a5"/></svg>');
  const header = `https://cdn.cloudflare.steamstatic.com/steam/apps/${game.appId}/header.jpg`;
  const sources = [...new Set((preferBanner
    ? [game.image, header, game.icon, fallback]
    : [game.icon, game.image, header, fallback]).filter(Boolean))];
  function next() {
    const src = sources.shift();
    if (src) image.src = src;
    else image.removeEventListener('error', next);
  }
  image.addEventListener('error', next);
  next();
  return image;
};
