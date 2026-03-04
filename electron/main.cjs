const { app, BrowserWindow, Menu } = require('electron')
const path = require('path')

function createWindow() {
    const win = new BrowserWindow({
        width: 1200,
        height: 800,
        minWidth: 800,
        minHeight: 600,
        title: 'TDengine Studio',
        webPreferences: {
            nodeIntegration: true,
            contextIsolation: false
        }
    })

    // Remove the default Windows menu bar
    Menu.setApplicationMenu(null)

    // In production, load the built HTML file
    if (app.isPackaged) {
        win.loadFile(path.join(__dirname, '../dist/index.html'))
    } else {
        // In development, load the Vite dev server
        win.loadURL('http://localhost:5173')
    }
}

app.whenReady().then(createWindow)

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit()
    }
})

app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
        createWindow()
    }
})
