/**
 * Content Script
 */

class BaseAdapter {
  constructor() {
    this.name = 'Base';
  }

  detect() {
    return false;
  }

  async waitForContent() {
    await new Promise(resolve => setTimeout(resolve, 2000));
  }

  extract() {
    return {
      title: document.title,
      content: document.body.innerHTML,
      author: '',
      publishDate: '',
      tags: []
    };
  }

  cleanup(html) {
    return html;
  }

  selectFirst(selectors, returnElement = false) {
    for (const selector of selectors) {
      const element = document.querySelector(selector);
      if (element) {
        return returnElement ? element : element.textContent.trim();
      }
    }
    return returnElement ? null : '';
  }
}

class ZhihuAdapter extends BaseAdapter {
  constructor() {
    super();
    this.name = '知乎';
    this.pattern = /zhihu\.com/;
  }

  detect() {
    return this.pattern.test(window.location.href);
  }

  async waitForContent() {
    return new Promise((resolve) => {
      const startTime = Date.now();
      const checkInterval = setInterval(() => {
        const contentSelectors = ['.Post-RichText', '.RichContent-inner', '.RichText'];
        for (const selector of contentSelectors) {
          const element = document.querySelector(selector);
          if (element && element.textContent.length > 100) {
            clearInterval(checkInterval);
            resolve();
            return;
          }
        }
        if (Date.now() - startTime > 10000) {
          clearInterval(checkInterval);
          resolve();
        }
      }, 100);
    });
  }

  extract() {
    return {
      title: this.selectFirst(['.Post-Title', '.QuestionHeader-title', 'h1']) || document.title,
      content: this.selectFirst(['.Post-RichText', '.RichContent-inner', '.RichText'], true)?.innerHTML || '',
      author: this.selectFirst(['.AuthorInfo-name', '.UserLink-link']),
      publishDate: this.selectFirst(['.ContentItem-time'], true)?.getAttribute('datetime') || '',
      tags: Array.from(document.querySelectorAll('.Tag, .Post-Tag')).map(el => el.textContent.trim()),
      adapter: '知乎'
    };
  }

  cleanup(html) {
    const temp = document.createElement('div');
    temp.innerHTML = html;
    ['.RichText-action', '.VoteButton', '.ContentItem-actions', '.CopyrightRichText-richtext']
      .forEach(selector => temp.querySelectorAll(selector).forEach(el => el.remove()));
    return temp.innerHTML;
  }
}

class CSDNAdapter extends BaseAdapter {
  constructor() {
    super();
    this.name = 'CSDN';
    this.pattern = /blog\.csdn\.net/;
  }

  detect() {
    return this.pattern.test(window.location.href);
  }

  async waitForContent() {
    return new Promise((resolve) => {
      const startTime = Date.now();
      const checkInterval = setInterval(() => {
        const content = document.querySelector('#article_content');
        if (content && content.textContent.length > 100) {
          clearInterval(checkInterval);
          resolve();
          return;
        }
        if (Date.now() - startTime > 10000) {
          clearInterval(checkInterval);
          resolve();
        }
      }, 100);
    });
  }

  extract() {
    return {
      title: document.querySelector('.title')?.textContent.trim() || document.title,
      content: document.querySelector('#article_content')?.innerHTML || '',
      author: document.querySelector('.nick-name')?.textContent.trim() || '',
      publishDate: document.querySelector('.time')?.textContent.trim() || '',
      tags: Array.from(document.querySelectorAll('.tags a')).map(el => el.textContent.trim()),
      adapter: 'CSDN'
    };
  }

  cleanup(html) {
    const temp = document.createElement('div');
    temp.innerHTML = html;
    ['script[src*="csdn"]', '.recommend-box', '.login-mark', '.hide-article-box', 'iframe']
      .forEach(selector => temp.querySelectorAll(selector).forEach(el => el.remove()));
    return temp.innerHTML;
  }
}

class WeChatAdapter extends BaseAdapter {
  constructor() {
    super();
    this.name = '微信公众号';
    this.pattern = /mp\.weixin\.qq\.com/;
  }

  detect() {
    return this.pattern.test(window.location.href);
  }

  async waitForContent() {
    await new Promise(resolve => setTimeout(resolve, 1000));
  }

  extract() {
    return {
      title: document.querySelector('.rich_media_title')?.textContent.trim() || document.title,
      content: document.querySelector('#js_content')?.innerHTML || '',
      author: document.querySelector('.rich_media_meta_link')?.textContent.trim() || '',
      publishDate: document.querySelector('#publish_time')?.textContent.trim() || '',
      tags: [],
      adapter: '微信'
    };
  }

  cleanup(html) {
    const temp = document.createElement('div');
    temp.innerHTML = html;
    ['.rich_media_meta', '.reward_qrcode', '#js_pc_qr_code', '.weapp_text_link']
      .forEach(selector => temp.querySelectorAll(selector).forEach(el => el.remove()));
    return temp.innerHTML;
  }
}

class JuejinAdapter extends BaseAdapter {
  constructor() {
    super();
    this.name = '掘金';
    this.pattern = /juejin\.cn/;
  }

  detect() {
    return this.pattern.test(window.location.href);
  }

  async waitForContent() {
    return new Promise((resolve) => {
      const startTime = Date.now();
      const checkInterval = setInterval(() => {
        const content = document.querySelector('.article-content');
        if (content && content.textContent.length > 100) {
          clearInterval(checkInterval);
          resolve();
          return;
        }
        if (Date.now() - startTime > 10000) {
          clearInterval(checkInterval);
          resolve();
        }
      }, 100);
    });
  }

  extract() {
    return {
      title: document.querySelector('.article-title')?.textContent.trim() || document.title,
      content: document.querySelector('.article-content')?.innerHTML || '',
      author: document.querySelector('.user-name')?.textContent.trim() || '',
      publishDate: document.querySelector('.time')?.getAttribute('data-time') || '',
      tags: Array.from(document.querySelectorAll('.tag-item')).map(el => el.textContent.trim()),
      adapter: '掘金'
    };
  }

  cleanup(html) {
    const temp = document.createElement('div');
    temp.innerHTML = html;
    ['.suspension-panel', '.action-box', '.comment-container', 'iframe']
      .forEach(selector => temp.querySelectorAll(selector).forEach(el => el.remove()));
    return temp.innerHTML;
  }
}

class GenericAdapter extends BaseAdapter {
  constructor() {
    super();
    this.name = '通用';
  }

  detect() {
    return true;
  }

  extract() {
    const data = {
      title: document.title,
      content: '',
      author: '',
      publishDate: '',
      tags: [],
      adapter: '通用'
    };

    const candidates = document.querySelectorAll('div, article, main, section');
    let maxScore = 0;
    let winner = null;

    candidates.forEach(candidate => {
      const textLength = candidate.textContent.length;
      if (textLength < 100) return;

      const paragraphs = candidate.querySelectorAll('p').length;
      const score = paragraphs * 10 + textLength / 100;

      if (score > maxScore) {
        maxScore = score;
        winner = candidate;
      }
    });

    data.content = winner ? winner.innerHTML : document.body.innerHTML;

    return data;
  }
}

class AdapterManager {
  constructor() {
    this.adapters = [
      new ZhihuAdapter(),
      new CSDNAdapter(),
      new WeChatAdapter(),
      new JuejinAdapter(),
      new GenericAdapter()
    ];
    this.currentAdapter = null;
  }

  async selectAdapter() {
    for (const adapter of this.adapters) {
      if (adapter.detect()) {
        this.currentAdapter = adapter;
        return adapter;
      }
    }
    this.currentAdapter = this.adapters[this.adapters.length - 1];
    return this.currentAdapter;
  }

  async extract() {
    try {
      const adapter = await this.selectAdapter();
      await adapter.waitForContent();
      const data = adapter.extract();
      data.content = adapter.cleanup(data.content);

      data.url = window.location.href;
      data.domain = window.location.hostname;
      data.extractedAt = new Date().toISOString();

      return {
        success: true,
        data,
        adapter: this.currentAdapter.name
      };
    } catch (error) {
      return {
        success: false,
        error: error.message
      };
    }
  }
}

const adapterManager = new AdapterManager();

async function onPageLoad() {
  try {
    const pageInfo = {
      url: window.location.href,
      title: document.title,
      domain: window.location.hostname
    };

    await chrome.runtime.sendMessage({
      type: 'page_loaded',
      payload: pageInfo,
      timestamp: Date.now()
    });
  } catch (error) {
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'EXTRACT_CONTENT') {
    handleExtractContent()
      .then(sendResponse)
      .catch(error => {
        sendResponse({ success: false, error: error.message });
      });
    return true;
  }

  return false;
});

window.addEventListener('pageshow', (event) => {
  if (event.persisted) {
    onPageLoad();
  }
});

async function handleExtractContent() {
  try {
    const result = await adapterManager.extract();

    if (!result.success) {
      return { success: false, error: result.error };
    }

    const { data, adapter } = result;

    const extractedData = {
      url: data.url,
      title: data.title,
      domain: data.domain,
      html: data.content,
      author: data.author,
      publishDate: data.publishDate,
      tags: data.tags,
      extractedAt: data.extractedAt,
      adapter: adapter
    };

    return {
      success: true,
      content: extractedData
    };
  } catch (error) {
    return {
      success: false,
      error: error.message
    };
  }
}

function init() {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', onPageLoad);
  } else {
    onPageLoad();
  }

  let lastUrl = window.location.href;
  new MutationObserver(() => {
    const currentUrl = window.location.href;
    if (currentUrl !== lastUrl) {
      lastUrl = currentUrl;
      onPageLoad();
    }
  }).observe(document.body, { childList: true, subtree: true });
}

init();
