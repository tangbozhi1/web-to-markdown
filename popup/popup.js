/**
 * Popup Controller
 */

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
  GET_SETTINGS: 'get_settings',
  UPDATE_SETTINGS: 'update_settings'
};

function getRelativeTime(date) {
  const now = Date.now();
  const past = new Date(date).getTime();
  const diff = now - past;

  const minute = 60 * 1000;
  const hour = 60 * minute;
  const day = 24 * hour;

  if (diff < minute) return '刚刚';
  if (diff < hour) return `${Math.floor(diff / minute)} 分钟前`;
  if (diff < day) return `${Math.floor(diff / hour)} 小时前`;
  return `${Math.floor(diff / day)} 天前`;
}

function createMessage(type, payload) {
  return {
    type: type,
    payload: payload || {}
  };
}

class PopupController {
  constructor() {
    this.currentTabId = null;
    this.pageStatus = null;
  }

  async init() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      this.currentTabId = tab.id;

      this.updatePageInfo(tab);
      await this.fetchPageStatus();
      await this.fetchHistory();
    } catch (error) {
      this.showError('初始化失败: ' + error.message);
    }

    this.bindEvents();
  }

  updatePageInfo(tab) {
    const titleEl = document.getElementById('page-title');
    const urlEl = document.getElementById('page-url');

    if (titleEl) titleEl.textContent = tab.title || '未知页面';
    if (urlEl) urlEl.textContent = tab.url || '';
  }

  async fetchPageStatus() {
    try {
      const response = await chrome.runtime.sendMessage(
        createMessage(MessageType.GET_PAGE_STATUS, { tabId: this.currentTabId })
      );

      if (response.success) {
        this.pageStatus = response.status;
        this.updateStatusUI();
      }
    } catch (error) {
    }
  }

  async fetchHistory() {
    try {
      const response = await chrome.runtime.sendMessage(
        createMessage(MessageType.GET_HISTORY, { limit: 5 })
      );

      if (response.success) {
        this.renderHistory(response.history);
      }
    } catch (error) {
    }
  }

  updateStatusUI() {
    const statusIndicator = document.getElementById('status-indicator');
    const statusText = document.getElementById('status-text');
    const convertBtn = document.getElementById('convert-btn');

    if (!this.pageStatus) {
      this.setStatus('idle', '未转换');
      convertBtn.disabled = false;
      return;
    }

    switch (this.pageStatus.status) {
      case PageStatus.CONVERTING:
        this.setStatus('converting', '正在转换...');
        convertBtn.disabled = true;
        break;

      case PageStatus.CONVERTED:
        this.setStatus('converted', '已转换 - 点击历史记录下载');
        convertBtn.disabled = true;
        break;

      case PageStatus.ERROR:
        this.setStatus('error', '转换失败: ' + (this.pageStatus.error || '未知错误'));
        convertBtn.disabled = false;
        break;

      default:
        this.setStatus('idle', '未转换');
        convertBtn.disabled = false;
    }
  }

  setStatus(status, text) {
    const statusIndicator = document.getElementById('status-indicator');
    const statusText = document.getElementById('status-text');

    if (statusIndicator) {
      statusIndicator.className = 'status-indicator ' + status;
    }

    if (statusText) {
      statusText.textContent = text;
    }
  }

  renderHistory(history) {
    const historyList = document.getElementById('history-list');
    const historyCount = document.getElementById('history-count');

    if (!historyList) return;

    if (!history || history.length === 0) {
      historyList.innerHTML = '<li class="history-empty">暂无历史记录</li>';
      if (historyCount) historyCount.textContent = '(0)';
      return;
    }

    if (historyCount) historyCount.textContent = `(${history.length})`;

    historyList.innerHTML = history.map(record => `
      <li class="history-item" data-id="${record.id}">
        <div class="history-title">${this.escapeHtml(record.title)}</div>
        <div class="history-meta">
          <span class="history-time">${getRelativeTime(record.convertedAt)}</span>
          <span class="history-domain">${this.escapeHtml(record.domain)}</span>
        </div>
      </li>
    `).join('');

    historyList.querySelectorAll('.history-item').forEach(item => {
      item.addEventListener('click', () => {
        const recordId = item.getAttribute('data-id');
        this.downloadRecord(recordId);
      });
    });
  }

  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  bindEvents() {
    const convertBtn = document.getElementById('convert-btn');
    if (convertBtn) {
      convertBtn.addEventListener('click', () => this.convertPage());
    }

    const settingsBtn = document.getElementById('settings-btn');
    if (settingsBtn) {
      settingsBtn.addEventListener('click', () => {
        chrome.runtime.openOptionsPage();
      });
    }

    const viewAllBtn = document.getElementById('view-all-btn');
    if (viewAllBtn) {
      viewAllBtn.addEventListener('click', () => {
        chrome.runtime.openOptionsPage();
      });
    }
  }

  async convertPage() {
    this.setStatus('converting', '正在转换...');

    try {
      const response = await chrome.runtime.sendMessage(
        createMessage(MessageType.CONVERT_PAGE, { tabId: this.currentTabId })
      );

      if (response.success) {
        this.showNotification('✅', '转换成功！');
        await this.fetchPageStatus();
        await this.fetchHistory();
      } else {
        throw new Error(response.error || '转换失败');
      }
    } catch (error) {
      this.setStatus('error', '转换失败: ' + error.message);
      this.showNotification('❌', '转换失败: ' + error.message);
    }
  }

  async downloadRecord(recordId) {
    try {
      const response = await chrome.runtime.sendMessage(
        createMessage(MessageType.DOWNLOAD_FILE, { recordId: recordId })
      );

      if (response.success) {
        this.showNotification('✅', '下载成功！');
      } else {
        throw new Error(response.error || '下载失败');
      }
    } catch (error) {
      this.showNotification('❌', '下载失败: ' + error.message);
    }
  }

  showNotification(icon, message) {
    const notification = document.getElementById('notification');
    const notificationIcon = document.getElementById('notification-icon');
    const notificationMessage = document.getElementById('notification-message');

    if (notificationIcon) notificationIcon.textContent = icon;
    if (notificationMessage) notificationMessage.textContent = message;

    if (notification) {
      notification.style.display = 'flex';

      setTimeout(() => {
        notification.style.display = 'none';
      }, 3000);
    }
  }

  showError(message) {
    this.showNotification('❌', message);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const controller = new PopupController();
  controller.init();
});
