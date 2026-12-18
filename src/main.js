const { app, BrowserWindow, ipcMain, shell, safeStorage } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { execFileSync } = require('child_process');
const { readPlaytime, parseVdf } = require('./steam-playtime');
const { createLibraryStore } = require('./library-store');
const { fetchSteamLibrary } = require('./steam-library');
const { fetchFamilyLibrary, createSharingLookup } = require('./steam-family');
const { createFamilyMembers } = require('./family-members');
const familyMembers = () => createFamilyMembers(path.join(app.getPath('userData'), 'family-members.json'));
let familyController = null;
const { createSteamConfig } = require('./steam-config');
const steamConfig = () => createSteamConfig(path.join(app.getPath('userData'), 'steam-config.json'), safeStorage);
let managerWindow = null;
let syncInProgress = false;
const libraryStore = () => createLibraryStore(path.join(app.getPath('userData'), 'library.json'), path.join(__dirname, 'data.js'));

function publishCatalog(catalog) {
  for (const win of [mainWindow, managerWindow]) {
    if (win && !win.isDestroyed()) win.webContents.send('library:changed', catalog);
  }
}

function openManager() {
  if (managerWindow) { managerWindow.show(); managerWindow.focus(); return; }
  managerWindow = new BrowserWindow({
    width: 1060, height: 790,
    frame: false, transparent: true, backgroundColor: '#00000000', show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  managerWindow.loadFile(path.join(__dirname, 'manager.html'));
  managerWindow.once('ready-to-show', () => managerWindow.show());
  managerWindow.on('closed', () => { managerWindow = null; });
}

let mainWindow = null;
let pendingCollection = null;
const isDev = !app.isPackaged;


function readRegistryValue(key, valueName) {
  if (process.platform !== 'win32') return null;
  try {
    const output = execFileSync('reg.exe', ['query', key, '/v', valueName], {
      encoding: 'utf8',
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore']
    });
    const match = output.match(new RegExp(valueName + '\\s+REG_(?:SZ|DWORD)\\s+(.+)', 'i'));
    return match ? match[1].trim() : null;
  } catch {
    return null;
  }
}

function findSteamRoot() {
  const candidates = [
    readRegistryValue('HKCU\\Software\\Valve\\Steam', 'SteamPath'),
    readRegistryValue('HKLM\\SOFTWARE\\WOW6432Node\\Valve\\Steam', 'InstallPath'),
    readRegistryValue('HKLM\\SOFTWARE\\Valve\\Steam', 'InstallPath'),
    path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Steam'),
    path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Steam'),
    path.join(os.homedir(), '.steam', 'steam')
  ].filter(Boolean);

  return candidates.find(candidate =>
    fs.existsSync(path.join(candidate, 'steamapps'))
  ) || null;
}

function parseSteamLibraryPaths(steamRoot) {
  const libraries = new Set([steamRoot]);
  const vdfPath = path.join(steamRoot, 'steamapps', 'libraryfolders.vdf');
  let complete = true;
  try {
    const data = parseVdf(fs.readFileSync(vdfPath, 'utf8'));
    const folders = data.libraryfolders || {};
    for (const [id, folder] of Object.entries(folders)) {
      if (!/^\d+$/.test(id)) continue;
      const library = typeof folder === 'string' ? folder : folder?.path;
      if (library) libraries.add(path.normalize(library));
    }
  } catch { complete = false; }
  return { libraries: [...libraries], complete };
}

function getInstalledSteamGames() {
  const steamRoot = process.platform === 'win32' ? findSteamRoot() : null;
  if (!steamRoot) return { installed: [], steamFound: false, complete: false, playtimeMinutes: {} };

  const installed = new Set();
  const scan = parseSteamLibraryPaths(steamRoot);
  let complete = scan.complete;
  for (const library of scan.libraries) {
    try {
      const folder = path.join(library, 'steamapps');
      for (const file of fs.readdirSync(folder)) {
        if (!/^appmanifest_\d+\.acf$/i.test(file)) continue;
        try {
          const state = parseVdf(fs.readFileSync(path.join(folder, file), 'utf8')).appstate;
          if (state && /^\d+$/.test(state.appid)) {
            // StateFlags bit 4 marks the installed state; updates may coexist.
            const flags = Number(state.stateflags);
            if (Number.isInteger(flags) && (flags & 4) !== 0) installed.add(state.appid);
            else if (!Number.isInteger(flags)) complete = false;
          } else complete = false;
        } catch { complete = false; }
      }
    } catch { complete = false; }
  }
  const active = readRegistryValue('HKCU\\Software\\Valve\\Steam\\ActiveProcess', 'ActiveUser');
  const activeId = active && /^0x[0-9a-f]+$/i.test(active) ? Number.parseInt(active, 16) : Number(active);
  return { installed: [...installed], steamFound: true, complete,
    playtimeMinutes: readPlaytime(steamRoot, activeId), checkedAt: Date.now() };
}

function parseDeepLink(raw) {
  if (!raw || typeof raw !== 'string') return { type: 'home' };
  try {
    const normalized = raw.trim();
    if (!normalized.toLowerCase().startsWith('meuhub://')) return { type: 'home' };
    const url = new URL(normalized);
    const action = url.hostname.toLowerCase();
    const value = decodeURIComponent(url.pathname.replace(/^\/+/, ''));

    if (action === 'jogo') {
      if (!/^\d+$/.test(value)) return { type: 'error', message: 'ID de jogo inválido.' };
      return { type: 'game', appId: value };
    }
    if (action === 'colecao') {
      if (!value || !/^[a-z0-9-]+$/i.test(value)) return { type: 'error', message: 'Identificador de coleção inválido.' };
      return { type: 'collection', slug: value };
    }
    return { type: 'home' };
  } catch {
    return { type: 'error', message: 'Não foi possível interpretar o deeplink.' };
  }
}

function handleDeepLink(raw) {
  const route = parseDeepLink(raw);
  if (route.type === 'game') {
    shell.openExternal(`steam://rungameid/${route.appId}`);
    return;
  }
  if (route.type === 'home' || (route.type === 'collection' && route.slug === 'todos')) {
    openManager();
    return;
  }
  if (route.type === 'collection') pendingCollection = route.slug;
  if (route.type === 'error') pendingCollection = null;

  if (!mainWindow) createWindow();
  else {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
    mainWindow.webContents.send('navigate', route);
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    // Artwork: 460 x 215 at 2x, plus 1px border per side.
    width: 1380 + 2,
    height: 645 + 2,
    useContentSize: true,
    resizable: false,
    frame: false,
    maximizable: false,
    fullscreenable: false,
    minimizable: false,
    transparent: true,
    backgroundColor: '#00000000',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  mainWindow.loadFile(path.join(__dirname, 'index.html'));
  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    if (pendingCollection) {
      mainWindow.webContents.send('navigate', { type: 'collection', slug: pendingCollection });
      pendingCollection = null;
    }
  });
  mainWindow.on('closed', () => { mainWindow = null; });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) app.quit();
else {
  app.on('second-instance', (_event, commandLine) => {
    const link = commandLine.find(arg => arg.toLowerCase().startsWith('meuhub://'));
    if (link) handleDeepLink(link);
    else openManager();
  });

  app.whenReady().then(() => {
    const link = process.argv.find(arg => arg.toLowerCase().startsWith('meuhub://'));
    const route = parseDeepLink(link);
    if (route.type === 'game') shell.openExternal(`steam://rungameid/${route.appId}`);
    else if (route.type === 'home' || (route.type === 'collection' && route.slug === 'todos')) openManager();
    else {
      if (route.type === 'collection') pendingCollection = route.slug;
      createWindow();
    }
  });
}

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => { if (!mainWindow && !managerWindow) openManager(); });

ipcMain.on('window:close', event => BrowserWindow.fromWebContents(event.sender)?.close());
ipcMain.on('manager:open', openManager);
ipcMain.handle('steam:config-get', event => {
  if (event.sender !== managerWindow?.webContents) return { ok: false, error: 'Abra o gerenciador.' };
  try { return { ok: true, config: steamConfig().metadata() }; }
  catch (error) { return { ok: false, error: error.message }; }
});
ipcMain.handle('steam:config-save', (event, credentials) => {
  if (event.sender !== managerWindow?.webContents) return { ok: false, error: 'Abra o gerenciador.' };
  try { return { ok: true, config: steamConfig().save(credentials) }; }
  catch (error) { return { ok: false, error: error.message }; }
});
ipcMain.on('steam:api-help', () => shell.openExternal('https://steamcommunity.com/dev/apikey'));
ipcMain.handle('family:members-get', (event, steamId) => {
  if (event.sender !== managerWindow?.webContents) return { ok: false, error: 'Abra o gerenciador.' };
  try { return { ok: true, members: familyMembers().get(steamId) }; }
  catch (error) { return { ok: false, error: error.message }; }
});
ipcMain.handle('family:members-save', (event, input) => {
  if (event.sender !== managerWindow?.webContents) return { ok: false, error: 'Abra o gerenciador.' };
  try { return { ok: true, members: familyMembers().save(input?.steamId, input?.members) }; }
  catch (error) { return { ok: false, error: error.message }; }
});
ipcMain.on('family:cancel', event => {
  if (event.sender === managerWindow?.webContents) familyController?.abort();
});
ipcMain.handle('library:sync-family', async (event, input) => {
  if (event.sender !== managerWindow?.webContents) return { ok: false, error: 'Abra o gerenciador para importar a família.' };
  if (syncInProgress) return { ok: false, error: 'Uma sincronização já está em andamento.' };
  syncInProgress = true;
  const controller = new AbortController();
  familyController = controller;
  const onDestroyed = () => controller.abort();
  event.sender.once('destroyed', onDestroyed);
  const sharing = createSharingLookup(path.join(app.getPath('userData'), 'family-sharing-cache.json'), { signal: controller.signal });
  try {
    const credentials = steamConfig().resolve({ steamId: input?.steamId });
    const members = familyMembers().save(credentials.steamId, input?.members);
    const family = await fetchFamilyLibrary({ credentials, members }, {
      signal: controller.signal, lookup: sharing.lookup,
      progress: message => { if (!event.sender.isDestroyed()) event.sender.send('family:progress', message); }
    });
    controller.signal.throwIfAborted();
    const result = libraryStore().add(family.games);
    publishCatalog(result.catalog);
    return { ok: true, added: result.added, shared: family.shared - family.unsupported, unsupported: family.unsupported, unknown: family.unknown };
  } catch (error) { return { ok: false, error: controller.signal.aborted ? 'Importação cancelada. Nenhum jogo foi alterado.' : error.message }; }
  finally {
    try { sharing.save(); } catch { /* A cache failure must not undo an import. */ }
    event.sender.removeListener('destroyed', onDestroyed);
    familyController = null;
    syncInProgress = false;
  }
});
ipcMain.handle('library:get', () => {
  try { return { ok: true, catalog: libraryStore().read() }; }
  catch (error) { return { ok: false, error: error.message }; }
});
ipcMain.handle('library:add', (event, game) => {
  if (event.sender !== managerWindow?.webContents) return { ok: false, error: 'Abra o gerenciador para cadastrar jogos.' };
  try {
    const result = libraryStore().add([game]);
    publishCatalog(result.catalog);
    return { ok: true, added: result.added, skipped: result.skipped };
  } catch (error) { return { ok: false, error: error.message }; }
});
for (const [channel, method] of [['collection:save', 'saveCollection'], ['collection:delete', 'deleteCollection']]) {
  ipcMain.handle(channel, (event, input) => {
    if (event.sender !== managerWindow?.webContents) return { ok: false, error: 'Abra o gerenciador para editar coleções.' };
    try {
      const result = libraryStore()[method](input);
      publishCatalog(result.catalog);
      return { ok: true, ...result };
    } catch (error) { return { ok: false, error: error.message }; }
  });
}
ipcMain.handle('library:sync', async (event, credentials) => {
  if (event.sender !== managerWindow?.webContents) return { ok: false, error: 'Abra o gerenciador para sincronizar.' };
  if (syncInProgress) return { ok: false, error: 'Uma sincronização já está em andamento.' };
  syncInProgress = true;
  try {
    const resolved = steamConfig().resolve(credentials);
    const games = await fetchSteamLibrary(resolved);
    steamConfig().save(resolved);
    const result = libraryStore().add(games.map(game => ({ ...game, familyShared: false })));
    publishCatalog(result.catalog);
    return { ok: true, added: result.added, updated: result.updated, skipped: result.skipped, total: games.length };
  } catch (error) { return { ok: false, error: error.message }; }
  finally { syncInProgress = false; }
});
ipcMain.on('navigate:collection', (_event, slug) => {
  if (typeof slug === 'string' && /^[a-z0-9-]+$/i.test(slug)) {
    handleDeepLink(`meuhub://colecao/${slug}`);
  }
});
ipcMain.on('launch:game', (_event, appId) => {
  if (typeof appId === 'string' && /^\d+$/.test(appId)) shell.openExternal(`steam://rungameid/${appId}`);
});

ipcMain.handle('steam:get-installed', async () => getInstalledSteamGames());
