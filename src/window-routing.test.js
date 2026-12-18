'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

function boot(link) {
  const windows = [];
  const events = {};
  const electron = {
    app: {
      isPackaged: false, requestSingleInstanceLock: () => true,
      on: (name, callback) => { events[name] = callback; },
      whenReady: () => ({ then: callback => callback() })
    },
    BrowserWindow: class {
      constructor() { this.webContents = { send() {} }; windows.push(this); }
      loadFile(file) { this.file = path.basename(file); }
      once() {}
      on() {}
      show() {}
      focus() {}
      isMinimized() { return false; }
    },
    ipcMain: { on() {}, handle() {} }, shell: { openExternal() {} }
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'main.js'), 'utf8'), {
    require: name => name === 'electron' ? electron : require(name),
    __dirname, process: { argv: ['electron', ...(link ? [link] : [])], platform: 'win32', env: {} }, URL
  });
  return { windows, events };
}
test('default launch and all-games links use the actual management window', () => {
  for (const link of [undefined, 'meuhub://', 'meuhub://colecao/todos']) {
    const { windows, events } = boot(link);
    assert.deepEqual(windows.map(win => win.file), ['manager.html']);
    events['second-instance']({}, ['electron', 'meuhub://']);
    assert.equal(windows.length, 1);
  }
});
test('specific collections retain artwork and can open the home catalog', () => {
  const { windows, events } = boot('meuhub://colecao/multiplayer');
  assert.deepEqual(windows.map(win => win.file), ['index.html']);
  events['second-instance']({}, ['electron', 'meuhub://']);
  assert.deepEqual(windows.map(win => win.file), ['index.html', 'manager.html']);
});
