'use strict';
const $ = id => document.getElementById(id);
let catalog = { games: [], collections: [] };
let installedGames = new Set();
let installationChecked = false;
let checkingInstallation = false;
let installedOnly = false;
let installationScanFinished = false;
window.setupInstalledFilter($('installed-filter'), active => { installedOnly = active; render(); });
function updateInstallationIndicators() {
  $('catalog').querySelectorAll('.download-indicator').forEach(indicator => {
    window.updateDownloadIndicator(indicator, installedGames.has(indicator.dataset.appId), installationChecked);
  });
}
async function refreshInstallation() {
  if (checkingInstallation) return;
  checkingInstallation = true;
  try {
    const result = await window.hub.getInstalledGames();
    installedGames = new Set((result.installed || []).map(String));
    installationChecked = result.steamFound === true && result.complete === true;
  } catch {
    installedGames = new Set();
    installationChecked = false;
  } finally {
    checkingInstallation = false;
    installationScanFinished = true;
    if (installedOnly) render();
    else updateInstallationIndicators();
  }
}
let savedSteamId = '';
function applySteamConfig(config) {
  savedSteamId = config.hasApiKey ? config.steamId : '';
  if (!$('steam-id').value) $('steam-id').value = config.steamId;
  loadFamilyMembers();
  updateKeyField();
}
function updateKeyField() {
  const saved = savedSteamId && $('steam-id').value.trim() === savedSteamId;
  $('api-key').required = !saved;
  $('api-key').placeholder = saved ? 'Chave salva — preencha apenas para substituir' : 'Informe a chave para esta conta Steam';
  $('config-status').textContent = saved ? 'Configuração salva. Sua chave será reutilizada automaticamente.' : 'Sua chave será salva com proteção neste computador.';
}
$('steam-id').addEventListener('input', updateKeyField);
$('save-config').addEventListener('click', async () => {
  if (!$('sync-form').reportValidity()) return;
  $('save-config').disabled = true;
  try {
    const result = await window.hub.saveSteamConfig({ steamId: $('steam-id').value, apiKey: $('api-key').value });
    if (!result.ok) throw new Error(result.error);
    applySteamConfig(result.config);
    $('api-key').value = '';
    status('sync-status', 'Configuração Steam salva. Você já pode sincronizar.');
  } catch (error) { status('sync-status', error.message, true); }
  finally { $('save-config').disabled = false; }
});
window.hub.getSteamConfig().then(result => {
  if (!result.ok) throw new Error(result.error);
  applySteamConfig(result.config);
}).catch(error => status('sync-status', error.message, true));
function status(id, text, error = false) {
  $(id).textContent = text;
  $(id).classList.toggle('error', error);
}
function render(data = catalog) {
  catalog = data;
  window.collectionEditor.update(catalog);
  const query = $('search').value.trim().toLocaleLowerCase('pt-BR');
  const visible = catalog.games.filter(window.isGameVisible);
  const games = visible.filter(game => (!installedOnly || installedGames.has(String(game.appId))) && `${game.name} ${game.appId}`.toLocaleLowerCase('pt-BR').includes(query))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  $('game-count').textContent = `${games.length} / ${visible.length} jogos`;
  const rows = games.map(game => {
    const row = document.createElement('li');
    const image = window.createGameImage(game, 'catalog-banner', true);
    const text = document.createElement('div');
    const name = document.createElement('strong');
    name.textContent = game.name;
    name.append(window.createFamilyIndicator(game));
    const id = document.createElement('small');
    id.textContent = `AppID ${game.appId}`;
    text.append(name, id);
    const launch = document.createElement('button');
    launch.type = 'button';
    launch.className = 'launch-button';
    launch.textContent = 'Jogar';
    launch.setAttribute('aria-label', `Jogar ${game.name}`);
    launch.addEventListener('click', () => window.hub.launchGame(game.appId));
    row.append(image, text, window.createDownloadIndicator(game.appId), launch);
    return row;
  });
  $('catalog').replaceChildren(...rows);
  updateInstallationIndicators();
  status('catalog-status', games.length ? '' : installedOnly
    ? !installationScanFinished ? 'Verificando jogos instalados…' : !installationChecked ? 'Não foi possível confirmar todas as instalações. Tente novamente com a Steam disponível.' : 'Nenhum jogo instalado corresponde ao filtro.'
    : query ? 'Nenhum jogo encontrado.' : 'Cadastre um jogo ou sincronize sua conta Steam.');
}
$('close').addEventListener('click', () => window.hub.close());
$('api-help').addEventListener('click', () => window.hub.openApiHelp());
$('search').addEventListener('input', () => render());
$('add-form').addEventListener('submit', async event => {
  event.preventDefault();
  const button = event.currentTarget.querySelector('[type=submit]');
  button.disabled = true;
  status('add-status', 'Salvando jogo…');
  try {
    const result = await window.hub.addGame({ appId: $('app-id').value, name: $('game-name').value, image: $('game-art').value });
    if (!result.ok) throw new Error(result.error);
    status('add-status', result.added ? 'Jogo cadastrado e disponível no hub.' : 'Este AppID já está cadastrado.');
    if (result.added) $('add-form').reset();
  } catch (error) { status('add-status', error.message || 'Não foi possível cadastrar o jogo.', true); }
  finally { button.disabled = false; }
});
$('sync-form').addEventListener('submit', async event => {
  event.preventDefault();
  const button = event.currentTarget.querySelector('[type=submit]');
  button.disabled = true;
  button.textContent = 'Sincronizando…';
  const syncingSteamId = $('steam-id').value;
  $('steam-id').disabled = true;
  $('api-key').disabled = true;
  $('save-config').disabled = true;
  status('sync-status', 'Consultando sua biblioteca na Steam…');
  try {
    const result = await window.hub.syncLibrary({ steamId: $('steam-id').value, apiKey: $('api-key').value });
    if (!result.ok) throw new Error(result.error);
    applySteamConfig({ steamId: syncingSteamId, hasApiKey: true });
    status('sync-status', result.total === 0 ? 'A Steam retornou uma biblioteca vazia. Seus jogos foram mantidos.' : `Concluído: ${result.added} adicionados, ${result.skipped} já cadastrados e ${result.updated || 0} cadastros atualizados.`);
  } catch (error) { status('sync-status', error.message || 'Não foi possível sincronizar.', true); }
  finally { $('api-key').value = ''; $('steam-id').disabled = false; $('api-key').disabled = false; $('save-config').disabled = false; button.disabled = false; button.textContent = 'Sincronizar biblioteca'; }
});
window.hub.onLibraryChanged(render);
function memberInput() {
  return $('family-members').value.split(/\r?\n/).filter(line => line.trim()).map(line => {
    const parts = line.split('|');
    if (parts.length !== 2) throw new Error('Use nome | SteamID64, um membro por linha.');
    return { name: parts[0].trim(), steamId: parts[1].trim() };
  });
}
async function loadFamilyMembers() {
  const steamId = $('steam-id').value.trim();
  if (!/^7656119\d{10}$/.test(steamId)) return;
  try {
    const result = await window.hub.getFamilyMembers(steamId);
    if (!result.ok) throw new Error(result.error);
    if ($('steam-id').value.trim() === steamId) $('family-members').value = result.members.map(member => `${member.name} | ${member.steamId}`).join('\n');
  } catch (error) { status('family-status', error.message, true); }
}
$('steam-id').addEventListener('change', loadFamilyMembers);
$('family-save').addEventListener('click', async () => {
  try {
    const result = await window.hub.saveFamilyMembers({ steamId: $('steam-id').value.trim(), members: memberInput() });
    if (!result.ok) throw new Error(result.error);
    status('family-status', 'Membros salvos.');
  } catch (error) { status('family-status', error.message, true); }
});
$('family-cancel').addEventListener('click', () => {
  window.hub.cancelFamily();
  $('family-cancel').disabled = true;
  status('family-status', 'Cancelando consulta…');
});
window.hub.onFamilyProgress(message => status('family-status', message));
$('family-form').addEventListener('submit', async event => {
  event.preventDefault();
  const button = event.currentTarget.querySelector('[type=submit]');
  button.disabled = true;
  status('family-status', 'Consultando os jogos da sua família…');
  $('family-members').disabled = true;
  $('family-save').disabled = true;
  $('family-cancel').hidden = false;
  $('family-cancel').disabled = false;
  try {
    const result = await window.hub.syncFamily({ steamId: $('steam-id').value.trim(), members: memberInput() });
    if (!result.ok) throw new Error(result.error);
    status('family-status', `Concluído: ${result.shared} jogos dos membros, ${result.unsupported} sem compartilhamento ocultos e ${result.unknown} não verificados. Duplicatas foram unificadas.`);
  } catch (error) { status('family-status', error.message || 'Não foi possível importar a família.', true); }
  finally { button.disabled = false; $('family-members').disabled = false; $('family-save').disabled = false; $('family-cancel').hidden = true; }
});
refreshInstallation();
setInterval(refreshInstallation, 30000);
window.addEventListener('focus', refreshInstallation);
window.hub.getLibrary().then(result => {
  if (!result.ok) throw new Error(result.error);
  render(result.catalog);
}).catch(error => status('catalog-status', error.message || 'Não foi possível carregar a biblioteca.', true));
