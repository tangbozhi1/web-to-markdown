/**
 * Background Service Worker
 */

const MAX_HISTORY_SIZE = 500;
const OFFSCREEN_DOCUMENT_URL = 'offscreen/offscreen.html';

const PageStatus = {
  IDLE: 'idle',
  CONVERTING: 'converting',
  CONVERTED: 'converted',
  ERROR: 'error'
};

const MessageType = {
  PAGE_LOADED: 'page_loaded',
  GET_PAGE_STATUS: 'get_page_status',
  CONVERT_PAGE: 'convert_page',
  DOWNLOAD_FILE: 'download_file',
  GET_HISTORY: 'get_history',
  CLEAR_HISTORY: 'clear_history',
  RESET_SETTINGS: 'reset_settings',
  GET_SETTINGS: 'get_settings',
  UPDATE_SETTINGS: 'update_settings'
};

function generateId() {
  return Date.now() + '-' + Math.random().toString(36).substr(2, 9);
}

function getFileTimestamp(date) {
  date = date || new Date();
  const d = new Date(date);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const seconds = String(d.getSeconds()).padStart(2, '0');
  return year + month + day + hours + minutes + seconds;
}

function sanitizeFilename(filename, maxLength) {
  maxLength = maxLength || 100;

  // 1. 移除 Windows 非法字符
  let cleaned = filename.replace(/[<>:"/\\|?*]/g, '-');

  // 2. 将连续空白替换为单个连字符
  cleaned = cleaned.replace(/\s+/g, '-');

  // 3. 移除控制字符，但保留常用符号（用于 URL、标点等）
  cleaned = cleaned.replace(/[\x00-\x1f\x7f]/g, '');

  // 4. 移除开头和结尾的连字符和点
  cleaned = cleaned.replace(/^[-.]+|[-.]+$/g, '');

  // 5. 长度限制
  if (cleaned.length > maxLength) {
    cleaned = cleaned.substring(0, maxLength);
  }

  return cleaned || 'untitled';
}

function extractDomain(url) {
  try {
    const urlObj = new URL(url);
    return urlObj.hostname;
  } catch (error) {
    return 'unknown';
  }
}

class OffscreenManager {
  constructor() {
    this.offscreenCreated = false;
  }

  async ensureOffscreen() {
    if (this.offscreenCreated) {
      return true;
    }

    const existingContexts = await chrome.runtime.getContexts({
      contextTypes: ['OFFSCREEN_DOCUMENT'],
      documentUrls: [chrome.runtime.getURL(OFFSCREEN_DOCUMENT_URL)]
    });

    if (existingContexts.length > 0) {
      this.offscreenCreated = true;
      return true;
    }

    try {
      await chrome.offscreen.createDocument({
        url: OFFSCREEN_DOCUMENT_URL,
        reasons: [chrome.offscreen.Reason.DOM_SCRAPING],
        justification: '需要使用 DOMParser 将 HTML 转换为 Markdown'
      });
      this.offscreenCreated = true;
      return true;
    } catch (error) {
      if (error.message.includes('already exists') ||
          error.message.includes('only a single offscreen') ||
          error.message.includes('Only a single offscreen')) {
        this.offscreenCreated = true;
        return true;
      }
      throw error;
    }
  }

  async convertToMarkdown(html, metadata, options = {}) {
    await this.ensureOffscreen();

    const response = await chrome.runtime.sendMessage({
      type: 'CONVERT_HTML_TO_MARKDOWN',
      payload: {
        html: html,
        metadata: metadata,
        options: options
      }
    });

    if (!response.success) {
      throw new Error(response.error || '转换失败');
    }

    return response.markdown;
  }
}

class StorageManager {
  constructor() {
    this.storageKeys = {
      SETTINGS: 'settings',
      HISTORY: 'history',
      PAGE_STATUS: 'pageStatus'
    };
  }

  async getSettings() {
    const result = await chrome.storage.local.get([this.storageKeys.SETTINGS]);
    return result[this.storageKeys.SETTINGS] || this.getDefaultSettings();
  }

  getDefaultSettings() {
    return {
      autoConvert: true,
      savePath: '',
      filenameTemplate: '{domain}_{title}_{timestamp}.md',
      conversionOptions: {
        preserveImages: true,
        preserveTables: true,
        addMetadata: true
      }
    };
  }

  async addHistory(record) {
    const history = await this.getHistory(1000);
    history.unshift(record);
    const trimmed = history.slice(0, MAX_HISTORY_SIZE);
    await chrome.storage.local.set({ [this.storageKeys.HISTORY]: trimmed });
  }

  async getHistory(limit, offset) {
    limit = limit || 50;
    offset = offset || 0;
    const result = await chrome.storage.local.get([this.storageKeys.HISTORY]);
    const history = result[this.storageKeys.HISTORY] || [];
    return history.slice(offset, offset + limit);
  }

  async getHistoryRecord(id) {
    const history = await this.getHistory(1000);
    return history.find(record => record.id === id) || null;
  }

  async clearHistory() {
    await chrome.storage.local.set({ [this.storageKeys.HISTORY]: [] });
  }

  async setPageStatus(tabId, status) {
    const result = await chrome.storage.local.get([this.storageKeys.PAGE_STATUS]);
    const pageStatus = result[this.storageKeys.PAGE_STATUS] || {};
    pageStatus[tabId] = status;
    await chrome.storage.local.set({ [this.storageKeys.PAGE_STATUS]: pageStatus });
  }

  async getPageStatus(tabId) {
    const result = await chrome.storage.local.get([this.storageKeys.PAGE_STATUS]);
    const pageStatus = result[this.storageKeys.PAGE_STATUS] || {};
    return pageStatus[tabId] || null;
  }

  async deletePageStatus(tabId) {
    const result = await chrome.storage.local.get([this.storageKeys.PAGE_STATUS]);
    const pageStatus = result[this.storageKeys.PAGE_STATUS] || {};
    delete pageStatus[tabId];
    await chrome.storage.local.set({ [this.storageKeys.PAGE_STATUS]: pageStatus });
  }

  async updateSettings(settings) {
    await chrome.storage.local.set({ [this.storageKeys.SETTINGS]: settings });
  }
}

class FileManager {
  constructor(offscreenManager) {
    this.offscreenManager = offscreenManager;
    // 存储 downloadId 到期望文件名的映射
    this.downloadFilenameMap = new Map();
    // 初始化文件名监听器
    this.initFilenameListener();
  }

  initFilenameListener() {
    // 监听下载文件名确定事件，强制设置正确的文件名
    chrome.downloads.onDeterminingFilename.addListener((downloadItem, suggest) => {
      const expectedFilename = this.downloadFilenameMap.get(downloadItem.id);

      if (expectedFilename) {
        suggest({ filename: expectedFilename });
        this.downloadFilenameMap.delete(downloadItem.id);
      } else {
        // 没有预设的文件名，使用 Chrome 的默认行为
        suggest();
      }
    });
  }

  async saveFile(content, filename, savePath) {
    let blobUrl = null;
    try {
      // 确保 Offscreen Document 存在
      await this.offscreenManager.ensureOffscreen();

      // 通过 Offscreen Document 创建 Blob URL（Service Worker 不支持 URL.createObjectURL）
      let response;
      try {
        response = await chrome.runtime.sendMessage({
          type: 'CREATE_BLOB_URL',
          payload: { content: content }
        });
      } catch (msgError) {
        throw new Error('发送消息到 offscreen document 失败: ' + msgError.message);
      }

      if (!response || !response.success) {
        throw new Error(response?.error || '创建 Blob URL 失败');
      }

      blobUrl = response.blobUrl;

      // 构建下载路径（chrome.downloads.download 会相对于下载目录解析）
      let fullFilename = filename;

      if (savePath && savePath.trim()) {
        // 统一路径分隔符，移除开头的 ~ 和 /
        let normalizedPath = savePath.replace(/\\/g, '/').replace(/^~/, '').replace(/^\//, '');

        // 移除尾部斜杠
        normalizedPath = normalizedPath.replace(/\/+$/, '');

        // 拼接路径和文件名
        fullFilename = normalizedPath ? normalizedPath + '/' + filename : filename;
      }

      const downloadId = await new Promise((resolve, reject) => {
        // 先调用 downloads.download，获取 downloadId
        chrome.downloads.download({
          url: blobUrl,
          filename: fullFilename,
          saveAs: false,
          conflictAction: 'uniquify'
        }, (downloadId) => {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
          } else {
            // 存储期望的文件名，供 onDeterminingFilename 使用
            this.downloadFilenameMap.set(downloadId, fullFilename);
            resolve(downloadId);
          }
        });
      });

      // 等待下载开始，获取实际文件名
      let actualFilename = fullFilename;
      try {
        await new Promise((resolve, reject) => {
          const onChanged = (delta) => {
            if (delta.id === downloadId) {
              if (delta.state && delta.state.current === 'complete') {
                chrome.downloads.onChanged.removeListener(onChanged);
                resolve();
              } else if (delta.error && delta.error.current) {
                chrome.downloads.onChanged.removeListener(onChanged);
                reject(new Error(delta.error.current));
              }
            }
          };
          chrome.downloads.onChanged.addListener(onChanged);

          // 设置超时，防止长时间等待
          setTimeout(() => {
            chrome.downloads.onChanged.removeListener(onChanged);
            resolve();  // 超时也算成功，文件名可能已经确定
          }, 5000);
        });

        // 获取实际下载的文件信息
        const downloadItem = await new Promise(resolve => {
          chrome.downloads.search({ id: downloadId }, (results) => {
            resolve(results && results.length > 0 ? results[0] : null);
          });
        });

        if (downloadItem && downloadItem.filename) {
          // 提取相对路径部分（去除下载目录前缀）
          actualFilename = downloadItem.filename;
        }
      } catch (verifyError) {
        // 验证失败不影响下载结果
      }

      return { success: true, filename: fullFilename, actualFilename, downloadId };
    } catch (error) {
      return { success: false, error: error.message };
    } finally {
      // 清理 Blob URL，防止内存泄漏
      if (blobUrl) {
        // 通知 Offscreen Document 清理
        chrome.runtime.sendMessage({
          type: 'REVOKE_BLOB_URL',
          payload: { blobUrl: blobUrl }
        }).catch(() => {});
      }
    }
  }

  generateFilename(record, template) {
    template = template || '{domain}_{title}_{timestamp}.md';
    const { title, convertedAt } = record;
    const domain = extractDomain(record.url);

    const sanitizedDomain = sanitizeFilename(domain);
    const sanitizedTitle = sanitizeFilename(title);
    const timestamp = getFileTimestamp(convertedAt);

    const variables = {
      domain: sanitizedDomain,
      title: sanitizedTitle,
      timestamp: timestamp
    };

    let filename = template;
    for (const key in variables) {
      const regex = new RegExp('\\{' + key + '\\}', 'g');
      filename = filename.replace(regex, variables[key]);
    }

    if (!filename.endsWith('.md')) {
      filename += '.md';
    }

    return filename;
  }
}

class MessageHandler {
  constructor(storageManager, fileManager, offscreenManager) {
    this.storageManager = storageManager;
    this.fileManager = fileManager;
    this.offscreenManager = offscreenManager;
  }

  async handleMessage(message, sender) {
    const type = message.type;
    const payload = message.payload || {};

    try {
      switch (type) {
        case MessageType.PAGE_LOADED:
          return await this.handlePageLoaded(payload, sender.tab);

        case MessageType.CONVERT_PAGE:
          return await this.handleConvertPage(payload, sender.tab);

        case MessageType.GET_PAGE_STATUS:
          return await this.handleGetPageStatus(payload);

        case MessageType.DOWNLOAD_FILE:
          return await this.handleDownloadFile(payload);

        case MessageType.GET_HISTORY:
          return await this.handleGetHistory(payload);

        case MessageType.CLEAR_HISTORY:
          return await this.handleClearHistory();

        case MessageType.RESET_SETTINGS:
          return await this.handleResetSettings();

        case MessageType.GET_SETTINGS:
          return await this.handleGetSettings();

        case MessageType.UPDATE_SETTINGS:
          return await this.handleUpdateSettings(payload);

        default:
          return { success: false, error: '未知消息类型' };
      }
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  async handlePageLoaded(payload, tab) {
    const settings = await this.storageManager.getSettings();

    if (settings.autoConvert) {
      setTimeout(async () => {
        try {
          await this.handleConvertPage({ tabId: tab.id }, tab);
        } catch (error) {
          const errorMsg = error.message || '';
          if (errorMsg.includes('message channel closed') ||
              errorMsg.includes('message port closed') ||
              errorMsg.includes('Extension context invalidated')) {
            return;
          }
        }
      }, 2000);
    }

    return { success: true };
  }

  async handleConvertPage(payload, tab) {
    const tabId = payload.tabId;

    if (!tab) {
      try {
        tab = await chrome.tabs.get(tabId);
      } catch (error) {
        throw new Error('找不到标签页: ' + tabId);
      }
    }

    await this.storageManager.setPageStatus(tabId, {
      status: PageStatus.CONVERTING,
      url: tab.url
    });

    try {
      const response = await chrome.tabs.sendMessage(tabId, {
        type: 'EXTRACT_CONTENT'
      }).catch(msgError => {
        const errorMsg = msgError.message || '';

        if (errorMsg.includes('Receiving end does not exist')) {
          return { success: false, error: '页面未准备好，请刷新页面' };
        }

        if (errorMsg.includes('message channel closed') ||
            errorMsg.includes('message port closed') ||
            errorMsg.includes('Extension context invalidated')) {
          return { silent: true };
        }

        throw msgError;
      });

      if (response.silent) {
        await this.storageManager.setPageStatus(tabId, {
          status: PageStatus.IDLE,
          url: tab.url
        });
        return { success: false, silent: true };
      }

      if (!response || !response.success) {
        await this.storageManager.setPageStatus(tabId, {
          status: PageStatus.IDLE,
          url: tab.url
        });
        throw new Error(response?.error || '提取内容失败');
      }

      const content = response.content;
      const settings = await this.storageManager.getSettings();
      const conversionOptions = settings.conversionOptions || {};

      const markdown = await this.offscreenManager.convertToMarkdown(content.html, {
        title: content.title,
        url: content.url,
        domain: content.domain,
        convertedAt: new Date().toISOString()
      }, conversionOptions);

      const record = {
        id: generateId(),
        url: content.url,
        title: content.title,
        domain: content.domain,
        markdown: markdown,
        convertedAt: new Date().toISOString()
      };

      await this.storageManager.addHistory(record);

      await this.storageManager.setPageStatus(tabId, {
        id: record.id,
        url: content.url,
        title: content.title,
        status: PageStatus.CONVERTED,
        convertedAt: record.convertedAt
      });

      return { success: true, record };
    } catch (error) {
      await this.storageManager.setPageStatus(tabId, {
        status: PageStatus.ERROR,
        url: tab ? tab.url : '',
        error: error.message
      });
      throw error;
    }
  }

  async handleGetPageStatus(payload) {
    const tabId = payload.tabId;
    const status = await this.storageManager.getPageStatus(tabId);
    return { success: true, status };
  }

  async handleDownloadFile(payload) {
    const recordId = payload.recordId;

    const record = await this.storageManager.getHistoryRecord(recordId);
    if (!record) {
      throw new Error('记录不存在');
    }

    const settings = await this.storageManager.getSettings();
    const filename = this.fileManager.generateFilename(
      record,
      settings.filenameTemplate
    );

    const result = await this.fileManager.saveFile(record.markdown, filename, settings.savePath);
    return result;
  }

  async handleGetHistory(payload) {
    const limit = payload.limit || 50;
    const offset = payload.offset || 0;
    const history = await this.storageManager.getHistory(limit, offset);
    return { success: true, history };
  }

  async handleClearHistory() {
    await this.storageManager.clearHistory();
    return { success: true };
  }

  async handleResetSettings() {
    const defaultSettings = this.storageManager.getDefaultSettings();
    await this.storageManager.updateSettings(defaultSettings);
    return { success: true, settings: defaultSettings };
  }

  async handleGetSettings() {
    const settings = await this.storageManager.getSettings();
    return { success: true, settings };
  }

  async handleUpdateSettings(payload) {
    await this.storageManager.updateSettings(payload);
    return { success: true };
  }
}

const storageManager = new StorageManager();
const offscreenManager = new OffscreenManager();
const fileManager = new FileManager(offscreenManager);
const messageHandler = new MessageHandler(storageManager, fileManager, offscreenManager);

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  messageHandler.handleMessage(message, sender)
    .then(response => {
      if (response && response.silent) {
        return;
      }
      sendResponse(response);
    })
    .catch(error => {
      const errorMsg = error.message || '';
      if (errorMsg.includes('message channel is closed') ||
          errorMsg.includes('message port closed') ||
          errorMsg.includes('Extension context invalidated')) {
        return;
      }
      try {
        sendResponse({ success: false, error: error.message });
      } catch (e) {
      }
    });

  return true;
});

chrome.runtime.onInstalled.addListener(async (details) => {
  if (details.reason === 'install') {
    chrome.tabs.create({
      url: chrome.runtime.getURL('options/options.html')
    });
  }
});

chrome.tabs.onRemoved.addListener(async (tabId) => {
  await storageManager.deletePageStatus(tabId);
});
