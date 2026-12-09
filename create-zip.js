/* Create ZIP — pick files (or drop files/folders), name the archive,
   download a real .zip. Everything runs in your browser with JSZip;
   nothing is uploaded. Folder structure from a dropped folder is kept. */
(function () {
  var files = []; // { id, file, path, size }
  var nextId = 1;

  var dropzone = document.getElementById('czDropzone');
  var fileInput = document.getElementById('czFileInput');
  var browseBtn = document.getElementById('czBrowseBtn');
  var errorBox = document.getElementById('czError');
  var results = document.getElementById('czResults');
  var fileList = document.getElementById('czFileList');
  var fileCount = document.getElementById('czFileCount');
  var totalSize = document.getElementById('czTotalSize');
  var zipNameInput = document.getElementById('czZipName');
  var createBtn = document.getElementById('czCreateBtn');
  var clearBtn = document.getElementById('czClearBtn');
  var progressWrap = document.getElementById('czProgressWrap');
  var progressBar = document.getElementById('czProgress');
  var progressLabel = document.getElementById('czProgressLabel');
  var statusLine = document.getElementById('czStatus');

  function fmtSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    if (bytes < 1024 * 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    return (bytes / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
  }

  function showError(msg) {
    errorBox.textContent = msg;
    errorBox.hidden = false;
  }

  function hideError() {
    errorBox.hidden = true;
    errorBox.textContent = '';
  }

  // Make sure no two files share the same path inside the ZIP.
  function uniquePath(path) {
    var taken = {};
    for (var i = 0; i < files.length; i++) taken[files[i].path] = true;
    if (!taken[path]) return path;
    var dot = path.lastIndexOf('.');
    var base = dot > 0 ? path.slice(0, dot) : path;
    var ext = dot > 0 ? path.slice(dot) : '';
    var n = 1;
    while (taken[base + ' (' + n + ')' + ext]) n++;
    return base + ' (' + n + ')' + ext;
  }

  function addFileEntries(entries) {
    hideError();
    var added = 0;
    for (var i = 0; i < entries.length; i++) {
      var f = entries[i].file;
      if (!f || f.size === 0 && f.name.charAt(0) === '.') continue;
      var path = uniquePath(entries[i].path || f.name);
      files.push({ id: nextId++, file: f, path: path, size: f.size });
      added++;
    }
    if (added === 0) {
      showError('No files were added. Pick files, or drop files or a folder onto the box.');
      return;
    }
    render();
  }

  function removeFile(id) {
    files = files.filter(function (f) { return f.id !== id; });
    render();
  }

  function render() {
    fileList.innerHTML = '';
    var total = 0;
    files.forEach(function (entry) {
      total += entry.size;
      var li = document.createElement('li');
      li.className = 'row';
      var icon = document.createElement('span');
      icon.className = 'icon';
      icon.textContent = '\uD83D\uDCC4';
      var name = document.createElement('span');
      name.className = 'name';
      name.textContent = entry.path;
      name.title = entry.path;
      var size = document.createElement('span');
      size.className = 'size';
      size.textContent = fmtSize(entry.size);
      var rm = document.createElement('button');
      rm.type = 'button';
      rm.className = 'small ghost';
      rm.textContent = 'Remove';
      rm.addEventListener('click', function () { removeFile(entry.id); });
      li.appendChild(icon);
      li.appendChild(name);
      li.appendChild(size);
      li.appendChild(rm);
      fileList.appendChild(li);
    });
    fileCount.textContent = files.length + (files.length === 1 ? ' file' : ' files');
    totalSize.textContent = fmtSize(total) + ' total';
    results.hidden = files.length === 0;
    createBtn.disabled = files.length === 0;
    statusLine.textContent = '';
    progressWrap.hidden = true;
  }

  function sanitizeZipName(raw) {
    var name = (raw || '').trim().replace(/[\\\/:*?"<>|]/g, '').trim();
    if (!name) name = 'archive';
    if (!/\.zip$/i.test(name)) name += '.zip';
    return name;
  }

  function downloadBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
  }

  /* JSZip is loaded on demand (first ZIP built), not at page load — it is
     ~30KB the page never needs until a ZIP is actually created. */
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

  function createZip() {
    if (!files.length) return;
    hideError();
    createBtn.disabled = true;
    clearBtn.disabled = true;
    progressWrap.hidden = false;
    progressBar.value = 0;
    progressLabel.textContent = 'Compressing… 0%';
    ensureJSZip().then(function () {
      doCreateZip();
    }).catch(function () {
      showError('The ZIP library failed to load. Check your connection and refresh the page.');
      createBtn.disabled = false;
      clearBtn.disabled = false;
      progressWrap.hidden = true;
    });
  }

  function doCreateZip() {
    var zip = new JSZip();
    files.forEach(function (entry) {
      zip.file(entry.path, entry.file);
    });
    var outName = sanitizeZipName(zipNameInput.value);
    zip.generateAsync(
      { type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } },
      function (meta) {
        var pct = Math.round(meta.percent);
        progressBar.value = pct;
        progressLabel.textContent = 'Compressing… ' + pct + '%';
      }
    ).then(function (blob) {
      progressBar.value = 100;
      progressLabel.textContent = 'Done — ' + fmtSize(blob.size);
      downloadBlob(blob, outName);
      statusLine.textContent = 'Your ZIP (' + outName + ', ' + fmtSize(blob.size) + ') is downloading. Nothing was uploaded — it was built in your browser.';
      createBtn.disabled = false;
      clearBtn.disabled = false;
    }).catch(function (err) {
      showError('Could not create the ZIP: ' + (err && err.message ? err.message : 'unknown error') + '. Try fewer or smaller files.');
      createBtn.disabled = false;
      clearBtn.disabled = false;
      progressWrap.hidden = true;
    });
  }

  // Walk a dropped file/folder entry (Chrome/Edge/Firefox/Safari).
  // Returns a promise of [{file, path}] with folder structure kept.
  function walkEntry(entry, prefix) {
    return new Promise(function (resolve) {
      if (entry.isFile) {
        entry.file(function (f) {
          resolve([{ file: f, path: prefix + entry.name }]);
        }, function () { resolve([]); });
      } else if (entry.isDirectory) {
        var reader = entry.createReader();
        var collected = [];
        (function readBatch() {
          reader.readEntries(function (batch) {
            if (!batch.length) {
              var jobs = collected.map(function (e) { return walkEntry(e, prefix + entry.name + '/'); });
              Promise.all(jobs).then(function (groups) {
                resolve([].concat.apply([], groups));
              });
            } else {
              collected = collected.concat(Array.prototype.slice.call(batch));
              readBatch();
            }
          }, function () { resolve([]); });
        })();
      } else {
        resolve([]);
      }
    });
  }

  browseBtn.addEventListener('click', function () { fileInput.click(); });
  dropzone.addEventListener('click', function (e) {
    if (e.target === browseBtn) return;
    fileInput.click();
  });
  dropzone.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); }
  });
  fileInput.addEventListener('change', function () {
    var list = Array.prototype.slice.call(fileInput.files).map(function (f) {
      return { file: f, path: f.name };
    });
    addFileEntries(list);
    fileInput.value = '';
  });
  ['dragenter', 'dragover'].forEach(function (evt) {
    dropzone.addEventListener(evt, function (e) {
      e.preventDefault();
      dropzone.classList.add('drag-over');
    });
  });
  ['dragleave', 'drop'].forEach(function (evt) {
    dropzone.addEventListener(evt, function (e) {
      e.preventDefault();
      dropzone.classList.remove('drag-over');
    });
  });
  dropzone.addEventListener('drop', function (e) {
    var items = e.dataTransfer && e.dataTransfer.items;
    if (items && items.length && items[0].webkitGetAsEntry) {
      var jobs = [];
      for (var i = 0; i < items.length; i++) {
        var entry = items[i].webkitGetAsEntry();
        if (entry) jobs.push(walkEntry(entry, ''));
      }
      Promise.all(jobs).then(function (groups) {
        addFileEntries([].concat.apply([], groups));
      });
    } else if (e.dataTransfer && e.dataTransfer.files) {
      var list = Array.prototype.slice.call(e.dataTransfer.files).map(function (f) {
        return { file: f, path: f.name };
      });
      addFileEntries(list);
    }
  });
  createBtn.addEventListener('click', createZip);
  clearBtn.addEventListener('click', function () {
    files = [];
    zipNameInput.value = 'archive.zip';
    render();
  });
})();
