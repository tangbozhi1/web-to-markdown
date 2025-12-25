/**
 * Options Page Controller
 */

document.addEventListener('DOMContentLoaded', async () => {
  const navItems = document.querySelectorAll('.nav-item');
  const sections = document.querySelectorAll('.section');

  navItems.forEach(item => {
    item.addEventListener('click', () => {
      const sectionId = item.dataset.section;

      navItems.forEach(nav => nav.classList.remove('active'));
      item.classList.add('active');

      sections.forEach(section => {
        section.classList.remove('active');
        if (section.id === `section-${sectionId}`) {
          section.classList.add('active');
        }
      });
    });
  });

  await loadSettings();
  await loadHistory();

  const saveSettingsBtn = document.getElementById('save-settings-btn');
  if (saveSettingsBtn) {
    saveSettingsBtn.addEventListener('click', saveSettings);
  }

  const saveConversionBtn = document.getElementById('save-conversion-btn');
  if (saveConversionBtn) {
    saveConversionBtn.addEventListener('click', saveSettings);
  }

  const resetSettingsBtn = document.getElementById('reset-settings-btn');
  if (resetSettingsBtn) {
    resetSettingsBtn.addEventListener('click', resetSettings);
  }

  const clearHistoryBtn = document.getElementById('clear-history-btn');
  if (clearHistoryBtn) {
    clearHistoryBtn.addEventListener('click', clearHistory);
  }

  const backBtn = document.getElementById('back-btn');
  if (backBtn) {
    backBtn.addEventListener('click', () => {
      window.close();
    });
  }
});

async function loadHistory() {
  const response = await chrome.runtime.sendMessage({
    type: 'get_history',
    payload: { limit: 500 }
  });

  if (response.success) {
    const history = response.history || [];
    const historyList = document.getElementById('history-list');
    const historyTotal = document.getElementById('history-total');

    if (historyTotal) {
      historyTotal.textContent = history.length;
    }

    if (historyList && history.length > 0) {
      historyList.innerHTML = history.map(record => `
        <div class="history-item" data-id="${record.id}">
          <div class="history-title">${escapeHtml(record.title)}</div>
          <div class="history-meta">
            <span class="history-url">${escapeHtml(record.url)}</span>
            <span class="history-time">${new Date(record.convertedAt).toLocaleString()}</span>
          </div>
        </div>
      `).join('');

      historyList.querySelectorAll('.history-item').forEach(item => {
        item.addEventListener('click', () => {
          const recordId = item.getAttribute('data-id');
          downloadRecord(recordId);
        });
      });
    } else if (historyList) {
      historyList.innerHTML = '<p>暂无历史记录</p>';
    }
  }
}

async function downloadRecord(recordId) {
  try {
    const response = await chrome.runtime.sendMessage({
      type: 'download_file',
      payload: { recordId: recordId }
    });

    if (response.success) {
      alert('下载成功！');
    } else {
      throw new Error(response.error || '下载失败');
    }
  } catch (error) {
    alert('下载失败: ' + error.message);
  }
}

async function clearHistory() {
  if (confirm('确定要清除所有历史记录吗？此操作不可恢复。')) {
    try {
      const response = await chrome.runtime.sendMessage({ type: 'clear_history' });

      if (response && response.success) {
        alert('历史记录已清除');
        await loadHistory();
      } else {
        alert('清除失败: ' + (response?.error || '未知错误'));
      }
    } catch (error) {
      alert('清除失败: ' + error.message);
    }
  }
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

async function loadSettings() {
  const response = await chrome.runtime.sendMessage({ type: 'get_settings' });

  if (response.success) {
    const settings = response.settings;

    document.getElementById('auto-convert').checked = settings.autoConvert;
    document.getElementById('save-path').value = settings.savePath;
    document.getElementById('filename-template').value = settings.filenameTemplate;

    const conv = settings.conversionOptions || {};
    document.getElementById('preserve-images').checked = conv.preserveImages;
    document.getElementById('preserve-tables').checked = conv.preserveTables;
    document.getElementById('add-metadata').checked = conv.addMetadata;
  }
}

async function saveSettings() {
  const settings = {
    autoConvert: document.getElementById('auto-convert').checked,
    savePath: document.getElementById('save-path').value,
    filenameTemplate: document.getElementById('filename-template').value,
    conversionOptions: {
      preserveImages: document.getElementById('preserve-images').checked,
      preserveTables: document.getElementById('preserve-tables').checked,
      addMetadata: document.getElementById('add-metadata').checked
    }
  };

  try {
    const response = await chrome.runtime.sendMessage({
      type: 'update_settings',
      payload: settings
    });

    if (response && response.success) {
      alert('设置已保存');
    } else {
      alert('保存失败: ' + (response?.error || '未知错误'));
    }
  } catch (error) {
    alert('保存失败: ' + error.message);
  }
}

async function resetSettings() {
  if (confirm('确定要重置为默认设置吗？')) {
    try {
      const response = await chrome.runtime.sendMessage({ type: 'reset_settings' });

      if (response && response.success) {
        alert('已重置');
        await loadSettings();
      } else {
        alert('重置失败: ' + (response?.error || '未知错误'));
      }
    } catch (error) {
      alert('重置失败: ' + error.message);
    }
  }
}
