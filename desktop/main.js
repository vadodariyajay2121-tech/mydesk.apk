const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    title: 'MyDesk — Indian Taxation & TDS Compliance',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    }
  });
  win.loadFile(path.join(__dirname, '../frontend/index.html'));
}

ipcMain.handle('launch-traces-utility', async () => {
  const exePath = path.join(__dirname, 'TRACESPDFUtility', 'pdf_generation_utility.exe');
  if (!fs.existsSync(exePath)) {
    return { ok: false, error: 'Extract TRACESPDFUtility-ReleaseV25.zip into desktop/TRACESPDFUtility/' };
  }
  const child = spawn(exePath, [], { detached: true, stdio: 'ignore' });
  child.unref();
  return { ok: true };
});

app.whenReady().then(createWindow);
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
