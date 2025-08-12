// renderer.js - Frontend JavaScript
class InstagramDownloaderUI {
    constructor() {
        this.currentVideoData = null;
        this.init();
    }

    init() {
        this.bindEvents();
        this.setupProgressListener();
    }

    bindEvents() {
        const urlInput = document.getElementById('urlInput');
        const analyzeBtn = document.getElementById('analyzeBtn');

        analyzeBtn.addEventListener('click', () => this.analyzeVideo());
        
        urlInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                this.analyzeVideo();
            }
        });

        // URL yapıştırıldığında otomatik temizlik
        urlInput.addEventListener('paste', (e) => {
            setTimeout(() => {
                let url = e.target.value.trim();
                // URL parametrelerini temizle ama URL'yi kaybet etme
                if (url.includes('?')) {
                    url = url.split('?')[0];
                }
                e.target.value = url;
            }, 100);
        });
    }

    setupProgressListener() {
        window.electronAPI.onDownloadProgress((progress) => {
            this.updateProgress(progress);
        });
    }

    async analyzeVideo() {
        const urlInput = document.getElementById('urlInput');
        const url = urlInput.value.trim();

        if (!url) {
            this.showError('Lütfen geçerli bir Instagram URL\'si girin!');
            return;
        }

        if (!this.isValidInstagramUrl(url)) {
            this.showError('Geçerli bir Instagram URL\'si girin! (Reels, Post veya IGTV)');
            return;
        }

        this.showLoading(true);
        this.hideResults();

        try {
            const result = await window.electronAPI.getVideoInfo(url);
            
            if (result.success) {
                this.currentVideoData = result;
                this.displayResults(result);
                this.showSuccess('Video başarıyla analiz edildi!');
            } else {
                this.showError(result.error || 'Video analiz edilemedi');
            }
        } catch (error) {
            console.error('Analyze error:', error);
            this.showError('Beklenmeyen bir hata oluştu: ' + error.message);
        } finally {
            this.showLoading(false);
        }
    }

    isValidInstagramUrl(url) {
    const instagramRegex = /^(https?:\/\/)?(www\.)?(instagram\.com|instagr\.am)\/(p|reel|reels|tv)\/[A-Za-z0-9_-]+(\/?.*)?$/;
    return instagramRegex.test(url);
}


    displayResults(data) {
        const resultsSection = document.getElementById('results');
        const videoTitle = document.getElementById('videoTitle');
        const videoAuthor = document.getElementById('videoAuthor');
        const videoCount = document.getElementById('videoCount');
        const videoThumbnail = document.getElementById('videoThumbnail');
         if (data.thumbnail) {
            // filePath bir yerel yol olduğu için file:// ekliyoruz
            videoThumbnail.src = `file://${data.thumbnail}`;
            videoThumbnail.style.display = 'block';
        } else {
            videoThumbnail.style.display = 'none';
        }
        
        const downloadOptions = document.getElementById('downloadOptions');

        // Video bilgilerini göster
        videoTitle.textContent = data.title || 'Instagram Video';
        videoAuthor.textContent = data.author || 'Instagram Kullanıcısı';
        videoCount.textContent = `${data.videos?.length || 0} video bulundu`;

        if (data.thumbnail) {
            videoThumbnail.src = data.thumbnail;
            videoThumbnail.style.display = 'block';
        } else {
            videoThumbnail.style.display = 'none';
        }

        // İndirme seçeneklerini oluştur
        downloadOptions.innerHTML = '';
        
        if (data.videos && data.videos.length > 0) {
            data.videos.forEach((video, index) => {
                const card = this.createDownloadCard(video, index);
                downloadOptions.appendChild(card);
            });
        } else {
            downloadOptions.innerHTML = '<p class="error-message">❌ Video bulunamadı</p>';
        }

        resultsSection.classList.add('fade-in');
        resultsSection.style.display = 'block';
    }

    createDownloadCard(video, index) {
        const card = document.createElement('div');
        card.className = 'download-card';

        card.innerHTML = `
            <div class="quality-badge">${video.quality}</div>
            <h5>Video ${index + 1}</h5>
            <p>Format: ${video.format?.toUpperCase() || 'MP4'}</p>
            <button class="btn btn-download" onclick="app.downloadVideo(${index})">
                <span class="btn-icon">📥</span>
                İndir
            </button>
        `;

        return card;
    }

    async downloadVideo(videoIndex) {
        if (!this.currentVideoData || !this.currentVideoData.videos) {
            this.showError('Video verisi bulunamadı!');
            return;
        }

        const video = this.currentVideoData.videos[videoIndex];
        if (!video) {
            this.showError('Seçilen video bulunamadı!');
            return;
        }

        const filename = `instagram_video_${this.currentVideoData.postId || Date.now()}_${video.quality.replace(/\s/g, '_')}.mp4`;

        this.showProgress(true);
        this.updateProgress(0);

        try {
            const result = await window.electronAPI.downloadVideo(video.url, filename);

            if (result.success) {
                this.showProgress(false);
                this.showDownloadComplete(result.filePath);
            } else if (result.canceled) {
                this.showProgress(false);
                this.showError('İndirme iptal edildi');
            } else {
                this.showProgress(false);
                this.showError(result.error || 'İndirme başarısız');
            }
        } catch (error) {
            console.error('Download error:', error);
            this.showProgress(false);
            this.showError('İndirme sırasında hata oluştu: ' + error.message);
        }
    }

    showDownloadComplete(filePath) {
        const container = document.createElement('div');
        container.className = 'success-message';
        container.innerHTML = `
            <span>✅</span>
            <div>
                <strong>İndirme tamamlandı!</strong>
                <div style="margin-top: 10px;">
                    <button class="btn" onclick="window.electronAPI.openFile('${filePath}')" style="margin-right: 10px; padding: 8px 16px; font-size: 14px;">
                        🎬 Oynat
                    </button>
                    <button class="btn" onclick="window.electronAPI.showInFolder('${filePath}')" style="padding: 8px 16px; font-size: 14px;">
                        📁 Klasörde Göster
                    </button>
                </div>
            </div>
        `;

        const results = document.getElementById('results');
        results.insertBefore(container, results.firstChild);

        setTimeout(() => {
            container.remove();
        }, 10000);
    }

    showLoading(show) {
        const loading = document.getElementById('loading');
        const analyzeBtn = document.getElementById('analyzeBtn');
        
        if (show) {
            loading.style.display = 'block';
            analyzeBtn.disabled = true;
            analyzeBtn.innerHTML = '<span class="btn-icon">⏳</span> Analiz Ediliyor...';
        } else {
            loading.style.display = 'none';
            analyzeBtn.disabled = false;
            analyzeBtn.innerHTML = '<span class="btn-icon">🔍</span> Analiz Et';
        }
    }

    showProgress(show) {
        const progressContainer = document.getElementById('downloadProgress');
        const downloadStatus = document.getElementById('downloadStatus');
        
        if (show) {
            progressContainer.style.display = 'block';
            downloadStatus.textContent = 'İndirme başlatılıyor...';
        } else {
            progressContainer.style.display = 'none';
        }
    }

    updateProgress(percent) {
        const progressFill = document.getElementById('progressFill');
        const progressPercent = document.getElementById('progressPercent');
        const downloadStatus = document.getElementById('downloadStatus');

        progressFill.style.width = percent + '%';
        progressPercent.textContent = percent + '%';
        
        if (percent > 0) {
            downloadStatus.textContent = `İndiriliyor... ${percent}%`;
        }
    }

    hideResults() {
        document.getElementById('results').style.display = 'none';
    }

    showError(message) {
        this.showMessage(message, 'error');
    }

    showSuccess(message) {
        this.showMessage(message, 'success');
    }

    showMessage(message, type) {
        const container = document.createElement('div');
        container.className = type === 'error' ? 'error-message' : 'success-message';
        container.innerHTML = `
            <span>${type === 'error' ? '❌' : '✅'}</span>
            <span>${message}</span>
        `;

        const mainContent = document.querySelector('.main-content');
        mainContent.insertBefore(container, mainContent.firstChild);

        setTimeout(() => {
            container.remove();
        }, 5000);
    }
}

// Uygulama başlatıcısı
const app = new InstagramDownloaderUI();

// Global fonksiyonlar (HTML'den çağrılabilir)
window.app = app;