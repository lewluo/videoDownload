const CORRECT_PASSWORD = '123456';
const API_BASE_URL = 'http://146.190.135.17';
const API_GET_AWEME_ID = '/api/douyin/web/get_aweme_id';
const API_FETCH_VIDEO = '/api/douyin/web/fetch_one_video';

let isAuthenticated = false;

document.addEventListener('DOMContentLoaded', function() {
    initializeEventListeners();
});

function initializeEventListeners() {
    document.getElementById('loginBtn').addEventListener('click', handleLogin);
    document.getElementById('passwordInput').addEventListener('keypress', function(e) {
        if (e.key === 'Enter') {
            handleLogin();
        }
    });
    
    document.getElementById('parseBtn').addEventListener('click', handleParse);
    document.getElementById('downloadVideo').addEventListener('click', handleVideoDownload);
    document.getElementById('downloadCover').addEventListener('click', handleCoverDownload);
}

function handleLogin() {
    const passwordInput = document.getElementById('passwordInput');
    const password = passwordInput.value;
    const errorMsg = document.getElementById('authError');
    
    if (password === CORRECT_PASSWORD) {
        isAuthenticated = true;
        document.getElementById('authModal').style.display = 'none';
        document.getElementById('mainContent').style.display = 'block';
        passwordInput.value = '';
        errorMsg.textContent = '';
    } else {
        errorMsg.textContent = '密码错误，请重试';
        passwordInput.value = '';
        passwordInput.focus();
    }
}

function extractUrl(text) {
    const urlRegex = /https?:\/\/[^\s]+/gi;
    const matches = text.match(urlRegex);
    
    if (matches && matches.length > 0) {
        let url = matches[0];
        url = url.replace(/[\/\s]+$/, '');
        return url;
    }
    
    return null;
}

async function handleParse() {
    const linkInput = document.getElementById('linkInput');
    const inputText = linkInput.value.trim();
    
    if (!inputText) {
        showError('请输入分享链接');
        return;
    }
    
    const extractedUrl = extractUrl(inputText);
    
    if (!extractedUrl) {
        showError('未能识别有效的链接，请检查输入');
        return;
    }
    
    console.log('提取的链接:', extractedUrl);
    
    setLoadingState(true, '正在解析链接...');
    hideResults();
    
    try {
        // 添加状态更新
        setTimeout(() => setLoadingState(true, '获取视频ID...'), 500);
        
        const response = await callParseAPI(extractedUrl);
        
        if (response.success) {
            setLoadingState(true, '获取视频信息...');
            // 稍微延迟显示结果，让用户看到状态变化
            setTimeout(() => {
                displayResults(response.data);
                setLoadingState(false);
            }, 500);
        } else {
            showError(response.message || '解析失败，请稍后重试');
            setLoadingState(false);
        }
    } catch (error) {
        console.error('解析错误:', error);
        showError('解析失败，请检查网络连接后重试');
        setLoadingState(false);
    }
}

async function callParseAPI(url) {
    try {
        // 第一步：获取 aweme_id
        console.log('正在获取 aweme_id...', url);
        
        const awemeIdResponse = await fetch(`${API_BASE_URL}${API_GET_AWEME_ID}?url=${encodeURIComponent(url)}`, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
            }
        });
        
        if (!awemeIdResponse.ok) {
            throw new Error(`获取 aweme_id 失败: ${awemeIdResponse.status}`);
        }
        
        const awemeIdData = await awemeIdResponse.json();
        console.log('aweme_id 响应:', awemeIdData);
        
        // 检查是否成功获取到 aweme_id
        if (!awemeIdData || awemeIdData.code !== 200 || !awemeIdData.data) {
            throw new Error('未能获取到有效的 aweme_id');
        }
        
        const awemeId = awemeIdData.data;
        console.log('获取到 aweme_id:', awemeId);
        
        // 第二步：根据 aweme_id 获取视频信息
        console.log('正在获取视频信息...');
        
        const videoInfoResponse = await fetch(`${API_BASE_URL}${API_FETCH_VIDEO}?aweme_id=${awemeId}`, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
            }
        });
        
        if (!videoInfoResponse.ok) {
            throw new Error(`获取视频信息失败: ${videoInfoResponse.status}`);
        }
        
        const videoInfoData = await videoInfoResponse.json();
        console.log('视频信息响应:', videoInfoData);
        
        // 检查响应格式
        if (videoInfoData.code !== 200 || !videoInfoData.data || !videoInfoData.data.aweme_detail) {
            throw new Error('视频信息格式异常');
        }
        
        const awemeDetail = videoInfoData.data.aweme_detail;
        
        // 提取需要的数据
        const title = awemeDetail.desc || '未知标题';
        
        // 获取封面地址 - 优先使用cover.url_list，然后尝试cover_url
        let coverUrl = '';
        if (awemeDetail.video?.cover?.url_list && awemeDetail.video.cover.url_list.length > 0) {
            coverUrl = awemeDetail.video.cover.url_list[0];
        } else if (awemeDetail.cover_url) {
            coverUrl = awemeDetail.cover_url;
        } else {
            coverUrl = '';
        }
        
        // 获取下载地址（取第一个）
        const downloadUrls = awemeDetail.video?.download_addr?.url_list || [];
        const videoUrl = downloadUrls.length > 0 ? downloadUrls[0] : '';
        
        console.log('解析出的数据:', {
            title: title,
            coverUrl: coverUrl,
            videoUrl: videoUrl
        });
        
        if (!videoUrl) {
            throw new Error('未找到视频下载地址');
        }
        
        // 提取额外信息
        const authorName = awemeDetail.author?.nickname || '未知作者';
        const duration = awemeDetail.duration ? Math.round(awemeDetail.duration / 1000) : 0;
        const likeCount = awemeDetail.statistics?.digg_count || 0;
        const commentCount = awemeDetail.statistics?.comment_count || 0;
        
        return {
            success: true,
            data: {
                title: title,
                videoUrl: videoUrl,
                coverUrl: coverUrl,
                awemeId: awemeId,
                author: authorName,
                duration: duration,
                likes: likeCount,
                comments: commentCount
            }
        };
        
    } catch (error) {
        console.error('API调用错误:', error);
        return {
            success: false,
            message: error.message || '解析失败，请稍后重试'
        };
    }
}

function formatDuration(seconds) {
    if (seconds < 60) {
        return `${seconds}秒`;
    } else if (seconds < 3600) {
        const minutes = Math.floor(seconds / 60);
        const remainingSeconds = seconds % 60;
        return `${minutes}分${remainingSeconds}秒`;
    } else {
        const hours = Math.floor(seconds / 3600);
        const minutes = Math.floor((seconds % 3600) / 60);
        return `${hours}小时${minutes}分`;
    }
}

function formatNumber(num) {
    if (num < 1000) {
        return num.toString();
    } else if (num < 10000) {
        return (num / 1000).toFixed(1) + 'k';
    } else if (num < 100000000) {
        return Math.floor(num / 10000) + '万';
    } else {
        return (num / 100000000).toFixed(1) + '亿';
    }
}

function displayResults(data) {
    document.getElementById('videoTitle').textContent = data.title;
    document.getElementById('videoUrl').value = data.videoUrl;
    document.getElementById('coverUrl').value = data.coverUrl;
    
    // 显示额外信息
    document.getElementById('authorName').textContent = data.author;
    document.getElementById('videoDuration').textContent = formatDuration(data.duration);
    document.getElementById('likeCount').textContent = formatNumber(data.likes);
    document.getElementById('commentCount').textContent = formatNumber(data.comments);
    
    // 清除之前的错误标记并设置新的封面图片
    const coverImage = document.getElementById('coverImage');
    coverImage.removeAttribute('data-error-handled');
    coverImage.src = data.coverUrl;
    
    document.getElementById('resultSection').style.display = 'block';
    document.getElementById('errorSection').style.display = 'none';
    
    // 设置封面图片错误处理（避免无限循环）
    coverImage.onerror = function() {
        // 只处理一次，避免无限循环
        if (!this.hasAttribute('data-error-handled')) {
            this.setAttribute('data-error-handled', 'true');
            this.src = 'data:image/svg+xml;charset=utf-8,<svg width="400" height="300" xmlns="http://www.w3.org/2000/svg"><rect width="400" height="300" fill="%23eee"/><text text-anchor="middle" x="200" y="150" style="fill:%23aaa;font-weight:bold;font-size:19px;font-family:Arial,Helvetica,sans-serif;dominant-baseline:central">封面加载失败</text></svg>';
        }
    };
}

function showError(message) {
    document.getElementById('errorMessage').textContent = message;
    document.getElementById('errorSection').style.display = 'block';
    document.getElementById('resultSection').style.display = 'none';
}

function hideResults() {
    document.getElementById('resultSection').style.display = 'none';
    document.getElementById('errorSection').style.display = 'none';
}

function setLoadingState(isLoading, message = '解析中...') {
    const parseBtn = document.getElementById('parseBtn');
    const btnText = document.getElementById('btnText');
    const spinner = document.getElementById('loadingSpinner');
    
    if (isLoading) {
        parseBtn.disabled = true;
        btnText.textContent = message;
        spinner.style.display = 'inline-block';
    } else {
        parseBtn.disabled = false;
        btnText.textContent = '开始解析';
        spinner.style.display = 'none';
    }
}

function copyToClipboard(inputId) {
    const input = document.getElementById(inputId);
    input.select();
    input.setSelectionRange(0, 99999);
    
    try {
        document.execCommand('copy');
        
        const button = event.target;
        const originalText = button.textContent;
        button.textContent = '已复制';
        button.style.background = '#27ae60';
        
        setTimeout(() => {
            button.textContent = originalText;
            button.style.background = '';
        }, 2000);
    } catch (err) {
        console.error('复制失败:', err);
    }
}

async function handleVideoDownload() {
    const videoUrl = document.getElementById('videoUrl').value;
    const title = document.getElementById('videoTitle').textContent;
    
    if (!videoUrl) {
        alert('视频地址不可用');
        return;
    }
    
    downloadFile(videoUrl, `${title}.mp4`);
}

async function handleCoverDownload() {
    const coverUrl = document.getElementById('coverUrl').value;
    const title = document.getElementById('videoTitle').textContent;
    
    if (!coverUrl) {
        alert('封面地址不可用');
        return;
    }
    
    downloadFile(coverUrl, `${title}_cover.jpg`);
}

function downloadFile(url, filename) {
    // 方法1：使用a标签下载（适用于同源或支持CORS的资源）
    const a = document.createElement('a');
    a.href = url;
    a.download = filename || 'download';
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    
    // 方法2：如果上述方法不工作，可以尝试使用fetch下载
    // 注意：这需要服务器支持CORS
    /*
    fetch(url)
        .then(response => response.blob())
        .then(blob => {
            const blobUrl = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = blobUrl;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            window.URL.revokeObjectURL(blobUrl);
        })
        .catch(error => {
            console.error('下载失败:', error);
            window.open(url, '_blank');
        });
    */
}