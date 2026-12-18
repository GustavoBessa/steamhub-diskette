const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('hub', {
  close: () => ipcRenderer.send('window:close'),
  openManager: () => ipcRenderer.send('manager:open'),
  getSteamConfig: () => ipcRenderer.invoke('steam:config-get'),
  saveSteamConfig: credentials => ipcRenderer.invoke('steam:config-save', credentials),
  openApiHelp: () => ipcRenderer.send('steam:api-help'),
  getLibrary: () => ipcRenderer.invoke('library:get'),
  addGame: game => ipcRenderer.invoke('library:add', game),
  saveCollection: collection => ipcRenderer.invoke('collection:save', collection),
  deleteCollection: slug => ipcRenderer.invoke('collection:delete', slug),
  syncLibrary: credentials => ipcRenderer.invoke('library:sync', credentials),
  syncFamily: input => ipcRenderer.invoke('library:sync-family', input),
  getFamilyMembers: steamId => ipcRenderer.invoke('family:members-get', steamId),
  saveFamilyMembers: input => ipcRenderer.invoke('family:members-save', input),
  cancelFamily: () => ipcRenderer.send('family:cancel'),
  onFamilyProgress: callback => ipcRenderer.on('family:progress', (_event, message) => callback(message)),
  onLibraryChanged: callback => ipcRenderer.on('library:changed', (_event, catalog) => callback(catalog)),
  openCollection: slug => ipcRenderer.send('navigate:collection', slug),
  launchGame: appId => ipcRenderer.send('launch:game', String(appId)),
  getInstalledGames: () => ipcRenderer.invoke('steam:get-installed'),
  onNavigate: callback => ipcRenderer.on('navigate', (_event, route) => callback(route))
});
