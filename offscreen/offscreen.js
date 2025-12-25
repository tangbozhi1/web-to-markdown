/**
 * Offscreen Document
 */

var turndownService = null;

function initTurndown(options) {
  if (turndownService) {
    return;
  }

  var turndownOptions = {
    headingStyle: options.headingStyle || 'atx',
    codeBlockStyle: options.codeBlockStyle || 'fenced',
    bulletListMarker: options.bulletListMarker || '-',
    emDelimiter: options.emDelimiter || '_',
    strongDelimiter: options.strongDelimiter || '**',
    linkStyle: options.linkStyle || 'inlined'
  };

  turndownService = new TurndownService(turndownOptions);

  if (options.preserveImages !== false) {
    turndownService.addRule('image', {
      filter: 'img',
      replacement: function(content, node) {
        var alt = node.getAttribute('alt') || '';
        var src = node.getAttribute('src') || '';
        var title = node.getAttribute('title') || '';
        var titleAttr = title ? ' "' + title + '"' : '';
        return '![' + alt + '](' + src + titleAttr + ')';
      }
    });
  }

  if (options.preserveTables !== false) {
    turndownService.addRule('table', {
      filter: 'table',
      replacement: function(content, node) {
        return convertTable(node);
      }
    });
  }

  turndownService.addRule('codeBlock', {
    filter: function(node) {
      return node.nodeName === 'PRE' && node.querySelector('code');
    },
    replacement: function(content, node) {
      var code = node.querySelector('code');
      var lang = code.getAttribute('class') || '';
      var text = code.textContent || '';
      return '```' + lang + '\n' + text + '\n```\n\n';
    }
  });

  turndownService.addRule('inlineCode', {
    filter: function(node) {
      return node.nodeName === 'CODE' && node.parentElement.nodeName !== 'PRE';
    },
    replacement: function(content, node) {
      return '`' + node.textContent + '`';
    }
  });
}

function convertTable(table) {
  var rows = Array.from(table.querySelectorAll('tr'));
  if (rows.length === 0) return '';

  var markdown = '\n';

  rows.forEach(function(row, rowIndex) {
    var cells = Array.from(row.querySelectorAll('th, td'));
    var rowText = cells.map(function(cell) {
      return cell.textContent.trim().replace(/\|/g, '\\|');
    }).join(' | ');

    markdown += '| ' + rowText + ' |\n';

    if (rowIndex === 0) {
      var separator = cells.map(function() {
        return '---';
      }).join(' | ');
      markdown += '| ' + separator + ' |\n';
    }
  });

  markdown += '\n';
  return markdown;
}

function addMetadata(markdown, metadata) {
  if (!metadata.addMetadata) {
    return markdown;
  }

  var frontMatter = [];
  frontMatter.push('---');

  if (metadata.title) {
    frontMatter.push('title: "' + escapeYaml(metadata.title) + '"');
  }

  if (metadata.url) {
    frontMatter.push('url: ' + metadata.url);
  }

  if (metadata.domain) {
    frontMatter.push('domain: ' + metadata.domain);
  }

  if (metadata.convertedAt) {
    frontMatter.push('convertedAt: ' + metadata.convertedAt);
  }

  frontMatter.push('---');
  frontMatter.push('');

  return frontMatter.join('\n') + markdown;
}

function escapeYaml(str) {
  return str
    .replace(/"/g, '\\"')
    .replace(/\n/g, '\\n');
}

function cleanup(markdown) {
  return markdown
    .replace(/\n{4,}/g, '\n\n\n')
    .trim() + '\n';
}

chrome.runtime.onMessage.addListener(function(message, sender, sendResponse) {
  if (message.type === 'CONVERT_HTML_TO_MARKDOWN') {
    var html = message.payload.html;
    var metadata = message.payload.metadata || {};
    var options = message.payload.options || {};

    try {
      initTurndown(options);
      var markdown = turndownService.turndown(html);

      if (metadata) {
        markdown = addMetadata(markdown, metadata);
      }

      markdown = cleanup(markdown);

      sendResponse({
        success: true,
        markdown: markdown
      });
    } catch (error) {
      sendResponse({
        success: false,
        error: error.message
      });
    }

    return true;
  }

  if (message.type === 'CREATE_BLOB_URL') {
    var content = message.payload.content;

    try {
      // 在 Offscreen Document 中创建 Blob URL
      var blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
      var blobUrl = URL.createObjectURL(blob);

      sendResponse({
        success: true,
        blobUrl: blobUrl
      });
    } catch (error) {
      sendResponse({
        success: false,
        error: error.message
      });
    }

    return true;
  }

  if (message.type === 'REVOKE_BLOB_URL') {
    var blobUrl = message.payload.blobUrl;

    try {
      // 释放 Blob URL
      URL.revokeObjectURL(blobUrl);

      sendResponse({
        success: true
      });
    } catch (error) {
      sendResponse({
        success: false,
        error: error.message
      });
    }

    return true;
  }
});
