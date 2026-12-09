(function () {
  'use strict';

  var dropzone = document.getElementById('dropzone');
  var fileInput = document.getElementById('fileInput');
  var browseBtn = document.getElementById('browseBtn');
  var errorBox = document.getElementById('errorBox');
  var results = document.getElementById('results');
  var zipName = document.getElementById('zipName');
  var zipStats = document.getElementById('zipStats');
  var zipNote = document.getElementById('zipNote');
  var filterInput = document.getElementById('filterInput');
  var downloadSelectedBtn = document.getElementById('downloadSelectedBtn');
  var downloadAllFolderBtn = document.getElementById('downloadAllFolderBtn');
  var folderStatus = document.getElementById('folderStatus');
  var resetBtn = document.getElementById('resetBtn');
  var selectAll = document.getElementById('selectAll');
  var selectionInfo = document.getElementById('selectionInfo');
  var fileTree = document.getElementById('fileTree');
  var noMatchNote = document.getElementById('noMatchNote');
  var previewModal = document.getElementById('previewModal');
  var previewName = document.getElementById('previewName');
  var previewBody = document.getElementById('previewBody');
  var previewClose = document.getElementById('previewClose');
  var previewDownload = document.getElementById('previewDownload');

  var currentZip = null;
  var currentZipFileName = '';
  var currentZipDisplayName = '';
  var entries = []; // { path, dir, size, obj, selected }
  var previewEntry = null;
  var previewUrl = null;

  var IMAGE_EXT = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico'];
  var TEXT_EXT = ['txt', 'md', 'json', 'js', 'ts', 'css', 'html', 'htm', 'xml', 'csv', 'log', 'yml', 'yaml', 'ini', 'cfg'];

  function extOf(path) {
    var i = path.lastIndexOf('.');
    return i === -1 ? '' : path.slice(i + 1).toLowerCase();
  }

  function baseName(path) {
    var p = path.replace(/\/$/, '');
    var i = p.lastIndexOf('/');
    return i === -1 ? p : p.slice(i + 1);
  }

  // System junk files that ZIP tools hide but JSZip lists: macOS metadata
  // (__MACOSX, AppleDouble "._" files, .DS_Store) and Windows junk
  // (Thumbs.db, desktop.ini). These are never the user's files — an
  // offline extractor never shows them, so neither do we.
  function isJunkEntry(path) {
    var lower = path.toLowerCase();
    var base = baseName(path).toLowerCase();
    if (lower === '__macosx' || lower.indexOf('__macosx/') === 0 || lower.indexOf('/__macosx/') !== -1) return true;
    if (base === '.ds_store' || base === 'thumbs.db' || base === 'desktop.ini') return true;
    if (base.indexOf('._') === 0) return true;
    return false;
  }

  function formatSize(bytes) {
    if (bytes === 0) return '0 B';
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    if (bytes < 1024 * 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    return (bytes / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
  }

  function showError(msg) {
    errorBox.textContent = msg;
    errorBox.hidden = false;
  }

  function clearError() {
    errorBox.textContent = '';
    errorBox.hidden = true;
  }

  function setBusy(busy) {
    dropzone.querySelector('.drop-title').textContent = busy ? 'Reading your ZIP…' : 'Drop a ZIP file here';
    dropzone.style.pointerEvents = busy ? 'none' : '';
  }

  /* JSZip is loaded on demand (first file), not at page load — it is ~30KB
     the page never needs until a ZIP is actually opened. */
  var jszipPromise = null;
  function ensureJSZip() {
    if (typeof JSZip !== 'undefined') {
      return Promise.resolve();
    }
    if (!jszipPromise) {
      jszipPromise = new Promise(function (resolve, reject) {
        var s = document.createElement('script');
        s.src = '/jszip.min.js';
        s.onload = function () { resolve(); };
        s.onerror = function () {
          jszipPromise = null;
          reject(new Error('load failed'));
        };
        document.head.appendChild(s);
      });
    }
    return jszipPromise;
  }

  function loadZip(file) {
    clearError();
    setBusy(true);
    ensureJSZip().then(function () {
      return JSZip.loadAsync(file);
    }).then(function (zip) {
      currentZip = zip;
      currentZipDisplayName = file.name;
      currentZipFileName = file.name.replace(/\.[^.]+$/, '');
      var skippedJunk = 0;
      entries = Object.keys(zip.files).sort().filter(function (path) {
        if (isJunkEntry(path)) { skippedJunk++; return false; }
        return true;
      }).map(function (path) {
        var obj = zip.files[path];
        return { path: path, dir: obj.dir, size: (obj._data && obj._data.uncompressedSize) || 0, obj: obj, selected: false };
      });
      // An Office file (.xlsx/.docx/.pptx) is itself a ZIP of XML files, so
      // opening one lists XML — not the CSVs the user expected. Say so
      // plainly instead of silently listing the internals.
      var officeKind = '';
      if (zip.files['xl/workbook.xml']) officeKind = 'Excel workbook (.xlsx)';
      else if (zip.files['word/document.xml']) officeKind = 'Word document (.docx)';
      else if (zip.files['ppt/presentation.xml']) officeKind = 'PowerPoint file (.pptx)';
      if (officeKind) {
        zipNote.textContent = 'This file is an ' + officeKind + ', not a ZIP of CSVs. An Office file is itself a ZIP containing XML files, so those XML files are what is listed below — there are no CSV files inside it to extract.';
        zipNote.hidden = false;
      } else if (/\.zip$/i.test(file.name)) {
        zipNote.textContent = '';
        zipNote.hidden = true;
      } else {
        zipNote.textContent = 'Note: "' + file.name + '" is not a .zip file. Some files are ZIPs in disguise — for example, an Excel .xlsx file is a ZIP containing XML files, so that is what is listed below.';
        zipNote.hidden = false;
      }
      if (skippedJunk > 0) {
        var junkMsg = skippedJunk + (skippedJunk === 1 ? ' hidden system file' : ' hidden system files') + ' skipped (__MACOSX, .DS_Store, etc.) — only your original files are listed below.';
        zipNote.textContent = (zipNote.hidden ? '' : zipNote.textContent + ' ') + junkMsg;
        zipNote.hidden = false;
      }
      setBusy(false);
      renderAll();
      results.hidden = false;
      dropzone.style.display = 'none';
      results.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }).catch(function () {
      setBusy(false);
      if (typeof JSZip === 'undefined') {
        showError('The ZIP library failed to load. Check your connection and refresh the page.');
      } else {
        showError('That file could not be opened as a ZIP. Make sure it is a valid .zip file (RAR, 7z and password-protected ZIPs are not supported).');
      }
    });
  }

  // Build a nested tree: { name, path, dir, children: Map, entry }
  function buildTree(list) {
    var root = { name: '', path: '', dir: true, children: new Map() };
    list.forEach(function (e) {
      var parts = e.path.split('/').filter(function (p) { return p !== ''; });
      var node = root;
      parts.forEach(function (part, idx) {
        var isLast = idx === parts.length - 1;
        var childPath = parts.slice(0, idx + 1).join('/') + (isLast && e.dir ? '/' : '');
        if (!node.children.has(part)) {
          node.children.set(part, {
            name: part,
            path: childPath,
            dir: isLast ? e.dir : true,
            entry: isLast ? e : null,
            children: new Map()
          });
        }
        node = node.children.get(part);
      });
    });
    return root;
  }

  function countFiles(node) {
    var n = 0;
    node.children.forEach(function (child) {
      n += child.dir ? countFiles(child) : 1;
    });
    return n;
  }

  function folderSize(node) {
    var total = 0;
    node.children.forEach(function (child) {
      if (child.dir) total += folderSize(child);
      else if (child.entry) total += child.entry.size;
    });
    return total;
  }

  function collectFiles(node, out) {
    node.children.forEach(function (child) {
      if (child.dir) collectFiles(child, out);
      else if (child.entry) out.push(child.entry);
    });
    return out;
  }

  function iconFor(node) {
    if (node.dir) return '📁';
    var ext = extOf(node.name);
    if (IMAGE_EXT.indexOf(ext) !== -1) return '🖼️';
    if (TEXT_EXT.indexOf(ext) !== -1) return '📄';
    if (['mp3', 'wav', 'ogg', 'flac'].indexOf(ext) !== -1) return '🎵';
    if (['mp4', 'webm', 'mov', 'avi'].indexOf(ext) !== -1) return '🎬';
    if (ext === 'pdf') return '📕';
    return '📄';
  }

  function filterMatches(path, q) {
    return q === '' || path.toLowerCase().indexOf(q) !== -1;
  }

  function nodeMatches(node, q) {
    if (q === '') return true;
    if (filterMatches(node.path, q)) return true;
    var hit = false;
    node.children.forEach(function (child) { if (nodeMatches(child, q)) hit = true; });
    return hit;
  }

  function renderTree() {
    var q = filterInput.value.trim().toLowerCase();
    fileTree.innerHTML = '';
    var root = buildTree(entries);
    var anyVisible = false;

    function renderNode(node, container) {
      var li = document.createElement('li');
      var row = document.createElement('div');
      row.className = 'row' + (node.dir ? ' folder' : '');

      if (node.dir) {
        var caret = document.createElement('button');
        caret.type = 'button';
        caret.className = 'caret';
        caret.textContent = '▾';
        caret.setAttribute('aria-label', 'Toggle folder');
        var sub = document.createElement('ul');
        var open = true;
        caret.addEventListener('click', function () {
          open = !open;
          sub.style.display = open ? '' : 'none';
          caret.textContent = open ? '▾' : '▸';
        });
        row.appendChild(caret);
        var icon = document.createElement('span');
        icon.className = 'icon';
        icon.textContent = '📁';
        row.appendChild(icon);
        var name = document.createElement('span');
        name.className = 'name';
        name.textContent = node.name + '  (' + countFiles(node) + ' files · ' + formatSize(folderSize(node)) + ')';
        name.addEventListener('click', function () { caret.click(); });
        row.appendChild(name);
        var dlFolder = document.createElement('button');
        dlFolder.type = 'button';
        dlFolder.className = 'small';
        dlFolder.textContent = 'Download folder';
        dlFolder.addEventListener('click', function () { downloadFolder(node); });
        row.appendChild(dlFolder);
        li.appendChild(row);
        node.children.forEach(function (child) {
          if (nodeMatches(child, q)) renderNode(child, sub);
        });
        li.appendChild(sub);
      } else {
        var e = node.entry;
        var cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = e.selected;
        cb.setAttribute('aria-label', 'Select ' + node.name);
        cb.addEventListener('change', function () {
          e.selected = cb.checked;
          updateSelection();
        });
        row.appendChild(cb);
        var ficon = document.createElement('span');
        ficon.className = 'icon';
        ficon.textContent = iconFor(node);
        row.appendChild(ficon);
        var link = document.createElement('button');
        link.type = 'button';
        link.className = 'file-link name';
        link.textContent = node.name;
        link.addEventListener('click', function () { openPreview(e); });
        row.appendChild(link);
        var size = document.createElement('span');
        size.className = 'size';
        size.textContent = formatSize(e.size);
        row.appendChild(size);
        var dl = document.createElement('button');
        dl.type = 'button';
        dl.className = 'small';
        dl.textContent = 'Download';
        dl.addEventListener('click', function () { downloadEntry(e); });
        row.appendChild(dl);
        li.appendChild(row);
        anyVisible = true;
      }
      container.appendChild(li);
    }

    var sorted = Array.from(root.children.values()).sort(function (a, b) {
      if (a.dir !== b.dir) return a.dir ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    sorted.forEach(function (child) {
      if (nodeMatches(child, q)) renderNode(child, fileTree);
    });
    noMatchNote.hidden = anyVisible;
  }

  function renderAll() {
    var files = entries.filter(function (e) { return !e.dir; });
    var total = files.reduce(function (sum, e) { return sum + e.size; }, 0);
    zipName.textContent = currentZipDisplayName;
    zipStats.textContent = ' — ' + files.length + ' files · ' + formatSize(total) + ' uncompressed';
    filterInput.value = '';
    folderStatus.textContent = '';
    selectAll.checked = false;
    updateSelection();
    renderTree();
  }

  function updateSelection() {
    var selected = entries.filter(function (e) { return !e.dir && e.selected; });
    var size = selected.reduce(function (sum, e) { return sum + e.size; }, 0);
    selectionInfo.textContent = selected.length > 0
      ? selected.length + ' selected · ' + formatSize(size)
      : '';
    downloadSelectedBtn.disabled = selected.length === 0;
    var files = entries.filter(function (e) { return !e.dir; });
    selectAll.checked = files.length > 0 && selected.length === files.length;
  }

  function saveBlob(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
  }

  function downloadEntry(e) {
    e.obj.async('blob').then(function (blob) {
      saveBlob(blob, baseName(e.path));
    }).catch(function () {
      showError('“' + baseName(e.path) + '” could not be read — it may be encrypted. Password-protected ZIPs are not supported.');
    });
  }

  function downloadFolder(node) {
    var files = collectFiles(node, []);
    if (files.length === 0) return;
    var out = new JSZip();
    var done = 0;
    // Folder paths from the archive may lack a trailing slash when the ZIP
    // has no explicit folder entries — normalise so relative paths never
    // start with "/".
    var prefix = node.path ? (node.path.slice(-1) === '/' ? node.path : node.path + '/') : '';
    files.forEach(function (e) {
      var rel = prefix ? e.path.slice(prefix.length) : e.path;
      e.obj.async('uint8array').then(function (data) {
        // Keep the folder itself in the output ZIP, so it opens as one
        // folder with the files inside — like an offline extractor.
        out.file((node.name ? node.name + '/' : '') + rel, data);
        done++;
        if (done === files.length) {
          out.generateAsync({ type: 'blob' }).then(function (blob) {
            // Keep the uploaded file's name in the download, so a folder
            // download is recognisable (e.g. "data-xl.zip", not just "xl.zip").
            saveBlob(blob, currentZipFileName + '-' + (node.name || 'folder') + '.zip');
          });
        }
      }).catch(function () {
        showError('One or more files in this folder could not be read — they may be encrypted.');
      });
    });
  }

  // "Download all to folder" — saves every file into a real folder on the
  // user's device (not a ZIP), preserving the ZIP's folder structure, so a
  // 20-file archive lands as one organised folder. Uses the File System
  // Access API, which is Chrome/Edge only; the button is hidden where the
  // API does not exist (Safari/Firefox — those users use "Download
  // selected as ZIP" instead).
  if (!('showDirectoryPicker' in window)) {
    downloadAllFolderBtn.hidden = true;
  }

  async function writeEntryToDir(dirHandle, path, blob) {
    var parts = path.split('/').filter(function (p) { return p !== ''; });
    var dir = dirHandle;
    for (var i = 0; i < parts.length - 1; i++) {
      dir = await dir.getDirectoryHandle(parts[i], { create: true });
    }
    var fileHandle = await dir.getFileHandle(parts[parts.length - 1], { create: true });
    var writable = await fileHandle.createWritable();
    await writable.write(blob);
    await writable.close();
  }

  async function downloadAllToFolder() {
    var files = entries.filter(function (e) { return !e.dir; });
    if (files.length === 0) return;
    var baseDir;
    try {
      baseDir = await window.showDirectoryPicker({ mode: 'readwrite' });
    } catch (err) {
      return; // user cancelled the folder picker
    }
    // One folder for the whole extraction, named after the ZIP, so all the
    // files land together in a single folder instead of loose in Downloads.
    var outDir;
    try {
      outDir = await baseDir.getDirectoryHandle(currentZipFileName || 'extracted', { create: true });
    } catch (err) {
      showError('Could not create a folder there. Pick a different folder and try again.');
      return;
    }
    downloadAllFolderBtn.disabled = true;
    folderStatus.textContent = 'Saving 0/' + files.length + ' files…';
    var done = 0;
    var failed = 0;
    for (var i = 0; i < files.length; i++) {
      try {
        var blob = await files[i].obj.async('blob');
        await writeEntryToDir(outDir, files[i].path, blob);
        done++;
      } catch (err) {
        failed++;
      }
      folderStatus.textContent = 'Saving ' + (done + failed) + '/' + files.length + ' files…';
    }
    downloadAllFolderBtn.disabled = false;
    folderStatus.textContent = failed > 0
      ? 'Saved ' + done + ' of ' + files.length + ' files (' + failed + ' could not be read — they may be encrypted).'
      : 'All ' + files.length + ' files saved to the "' + (currentZipFileName || 'extracted') + '" folder.';
  }

  downloadAllFolderBtn.addEventListener('click', downloadAllToFolder);

  downloadSelectedBtn.addEventListener('click', function () {
    var selected = entries.filter(function (e) { return !e.dir && e.selected; });
    if (selected.length === 0) return;
    var out = new JSZip();
    var done = 0;
    selected.forEach(function (e) {
      e.obj.async('uint8array').then(function (data) {
        out.file(e.path, data);
        done++;
        if (done === selected.length) {
          out.generateAsync({ type: 'blob' }).then(function (blob) {
            saveBlob(blob, currentZipFileName + '-extracted.zip');
          });
        }
      }).catch(function () {
        showError('One or more selected files could not be read — they may be encrypted.');
      });
    });
  });

  selectAll.addEventListener('change', function () {
    var q = filterInput.value.trim().toLowerCase();
    entries.forEach(function (e) {
      if (!e.dir && filterMatches(e.path, q)) e.selected = selectAll.checked;
    });
    updateSelection();
    renderTree();
  });

  filterInput.addEventListener('input', function () {
    renderTree();
  });

  resetBtn.addEventListener('click', function () {
    currentZip = null;
    entries = [];
    zipNote.textContent = '';
    zipNote.hidden = true;
    folderStatus.textContent = '';
    results.hidden = true;
    dropzone.style.display = '';
    fileTree.innerHTML = '';
    clearError();
  });

  // Preview
  function openPreview(e) {
    var ext = extOf(e.path);
    previewEntry = e;
    previewName.textContent = e.path;
    previewBody.innerHTML = '<p class="muted">Loading preview…</p>';
    previewModal.hidden = false;
    if (IMAGE_EXT.indexOf(ext) !== -1) {
      e.obj.async('blob').then(function (blob) {
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        previewUrl = URL.createObjectURL(blob);
        previewBody.innerHTML = '';
        var img = document.createElement('img');
        img.src = previewUrl;
        img.alt = baseName(e.path);
        previewBody.appendChild(img);
      }).catch(function () {
        previewBody.innerHTML = '<p>This file could not be previewed — it may be encrypted.</p>';
      });
    } else if (TEXT_EXT.indexOf(ext) !== -1) {
      e.obj.async('string').then(function (text) {
        var shown = text.length > 200000 ? text.slice(0, 200000) + '\n\n… (preview truncated — download the file to see the rest)' : text;
        previewBody.innerHTML = '';
        var pre = document.createElement('pre');
        pre.textContent = shown;
        previewBody.appendChild(pre);
      }).catch(function () {
        previewBody.innerHTML = '<p>This file could not be previewed — it may be encrypted.</p>';
      });
    } else {
      previewBody.innerHTML = '<p>No preview for this file type. Use the download button below to save it.</p>';
    }
  }

  function closePreview() {
    previewModal.hidden = true;
    previewEntry = null;
    if (previewUrl) { URL.revokeObjectURL(previewUrl); previewUrl = null; }
  }

  previewClose.addEventListener('click', closePreview);
  previewModal.addEventListener('click', function (ev) {
    if (ev.target === previewModal) closePreview();
  });
  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' && !previewModal.hidden) closePreview();
  });
  previewDownload.addEventListener('click', function () {
    if (previewEntry) downloadEntry(previewEntry);
  });

  // File picking + drag & drop
  browseBtn.addEventListener('click', function (ev) {
    ev.stopPropagation();
    fileInput.click();
  });
  dropzone.addEventListener('click', function () { fileInput.click(); });
  dropzone.addEventListener('keydown', function (ev) {
    if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); fileInput.click(); }
  });
  fileInput.addEventListener('change', function () {
    if (fileInput.files.length > 0) loadZip(fileInput.files[0]);
    fileInput.value = '';
  });

  ['dragenter', 'dragover'].forEach(function (evt) {
    dropzone.addEventListener(evt, function (ev) {
      ev.preventDefault();
      dropzone.classList.add('drag-over');
    });
  });
  ['dragleave', 'drop'].forEach(function (evt) {
    dropzone.addEventListener(evt, function (ev) {
      ev.preventDefault();
      dropzone.classList.remove('drag-over');
    });
  });
  dropzone.addEventListener('drop', function (ev) {
    var file = ev.dataTransfer.files && ev.dataTransfer.files[0];
    if (file) loadZip(file);
  });
  window.addEventListener('dragover', function (ev) { ev.preventDefault(); });
  window.addEventListener('drop', function (ev) { ev.preventDefault(); });
})();
