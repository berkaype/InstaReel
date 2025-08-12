const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const axios = require('axios');
const { exec } = require('yt-dlp-exec');

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
      enableRemoteModule: false
    },
    icon: path.join(__dirname, 'assets/icon.png'),
    titleBarStyle: 'default',
    show: false
  });

  mainWindow.loadFile('index.html');
  
  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  if (process.env.NODE_ENV === 'development') {
    mainWindow.webContents.openDevTools();
  }
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

// Instagram Video Downloader Logic - yt-dlp ile yeniden yazıldı
class InstagramDownloader {

  async downloadThumbnail(url, postId) {
    try {
      if (!url) return null;
      
      const thumbDir = path.join(app.getPath('userData'), 'thumbnails');
      if (!fs.existsSync(thumbDir)) {
        fs.mkdirSync(thumbDir);
      }
      
      const thumbPath = path.join(thumbDir, `${postId}.jpg`);
      
      const response = await axios({
        url,
        responseType: 'stream'
      });

      const writer = fs.createWriteStream(thumbPath);
      response.data.pipe(writer);

      return new Promise((resolve, reject) => {
        writer.on('finish', () => resolve(thumbPath));
        writer.on('error', reject);
      });
      
    } catch (error) {
      console.error('Thumbnail indirme hatası:', error);
      return null;
    }
  }

  async getVideoInfo(url) {
    try {
      // yt-dlp'ye en iyi video ve ses formatını birleştirmesi için
      // --format 'bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best' parametresini ekliyoruz.
      // Bu, otomatik olarak en iyi kaliteyi seçecektir.
      const { stdout } = await exec(url, {
        dumpJson: true,
        format: 'bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best'
      });
      const info = JSON.parse(stdout);

      const videos = [];
      
      if (info.entries) {
        info.entries.forEach(entry => {
          const bestFormat = entry.formats.find(f => f.ext === 'mp4' && f.vcodec !== 'none');
          if (bestFormat) {
            videos.push({
              url: bestFormat.url,
              quality: bestFormat.height ? `${bestFormat.height}p` : 'Bilinmeyen',
              format: bestFormat.ext
            });
          }
        });
      } else {
        const bestFormat = info.formats.find(f => f.ext === 'mp4' && f.vcodec !== 'none');
        if (bestFormat) {
          videos.push({
            url: bestFormat.url,
            quality: bestFormat.height ? `${bestFormat.height}p` : 'Bilinmeyen',
            format: bestFormat.ext
          });
        }
      }

      if (videos.length === 0) {
        throw new Error('Video bulunamadı. URL\'nin doğru olduğundan emin olun.');
      }

      let bestThumbnailUrl = info.thumbnail;
      if (info.thumbnails && info.thumbnails.length > 0) {
        const sortedThumbnails = info.thumbnails.sort((a, b) => (b.width || 0) - (a.width || 0));
        bestThumbnailUrl = sortedThumbnails[0].url;
      }
      
      const localThumbnailPath = await this.downloadThumbnail(bestThumbnailUrl, info.id);

      return {
        success: true,
        postId: info.id,
        title: info.title || 'Instagram Video',
        author: info.uploader || 'Instagram Kullanıcısı',
        thumbnail: localThumbnailPath,
        videos: videos
      };
    } catch (error) {
      console.error('yt-dlp info error:', error);
      return { success: false, error: `Video bilgisi alınamadı: ${error.message}` };
    }
  }
}

const downloader = new InstagramDownloader();

// IPC Handlers
ipcMain.handle('get-video-info', async (event, url) => {
  return downloader.getVideoInfo(url);
});

ipcMain.handle('download-video', async (event, videoUrl, filename) => {
  try {
    const result = await dialog.showSaveDialog(mainWindow, {
      defaultPath: filename,
      filters: [
        { name: 'Video Files', extensions: ['mp4'] },
        { name: 'All Files', extensions: ['*'] }
      ]
    });

    if (result.canceled) {
      return { success: false, canceled: true };
    }
    
    await exec(videoUrl, {
      output: result.filePath,
      'no-part': true,
      progress: true,
      format: 'bestvideo+bestaudio/best' 
    }, {
      onDownloadProgress: (data) => {
        if (data.percent) {
          const percent = parseInt(data.percent);
          if (!isNaN(percent)) {
            event.sender.send('download-progress', percent);
          }
        }
      }
    });

    return { success: true, filePath: result.filePath };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('open-file', async (event, filePath) => {
  shell.openPath(filePath);
});

ipcMain.handle('show-in-folder', async (event, filePath) => {
  shell.showItemInFolder(filePath);
});