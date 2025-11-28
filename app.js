window.addEventListener('DOMContentLoaded', () => {
const dropZone = document.getElementById('drop-zone');
const fileInput = document.getElementById('file-input');
const browseBtn = document.getElementById('browse-btn');
const convertBtn = document.getElementById('convert-btn');
const clearBtn = document.getElementById('clear-btn');
const fileList = document.getElementById('file-list');
const downloadAllBtn = document.getElementById('download-all-btn');

const formatButtons = Array.from(document.querySelectorAll('.toggle-btn'));

let targetFormat = 'jpg';
let queue = [];

const formatMap = {
    jpg: {
      label: 'JPG',
      mime: 'image/jpeg',
      extension: 'jpg',
      quality: 0.9,
    },
    png: {
      label: 'PNG',
      mime: 'image/png',
      extension: 'png',
      quality: 1.0,
    },
  };

  function bytesToSize(bytes) {
    if (!bytes) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i]}`;
  }

  function addFiles(files) {
    const heicFiles = Array.from(files).filter((file) =>
      /heic|heif/i.test(file.type) || /\.hei[cf]$/i.test(file.name),
    );

    const mapped = heicFiles.map((file, index) => ({
      id: `${Date.now()}-${index}`,
      file,
      status: 'pending',
      convertedBlob: null,
      downloadUrl: null,
      error: null,
    }));

    if (!mapped.length) return;

    queue = queue.concat(mapped);
    renderList();
    convertBtn.disabled = false;
  }

  function resetQueue() {
    queue.forEach((item) => {
      if (item.downloadUrl) {
        URL.revokeObjectURL(item.downloadUrl);
      }
    });
    queue = [];
    renderList();
    convertBtn.disabled = true;
    downloadAllBtn.disabled = true;
  }

  function renderList() {
    fileList.innerHTML = '';

    if (!queue.length) {
      const placeholder = document.createElement('li');
      placeholder.className = 'file-item';
      placeholder.innerHTML =
        '<div class="file-info"><div class="file-thumb">📁</div><div><div class="file-name">No files yet</div><div class="file-meta">Upload HEIC/HEIF files to begin</div></div></div>';
      fileList.appendChild(placeholder);
      return;
    }

    queue.forEach((item) => {
      const li = document.createElement('li');
      li.className = 'file-item';

      li.innerHTML = `
        <div class="file-info">
          <div class="file-thumb">HEIC</div>
          <div>
            <div class="file-name">${item.file.name}</div>
            <div class="file-meta">${bytesToSize(item.file.size)}</div>
          </div>
        </div>
        <div class="file-status ${item.status}">
          ${statusLabel(item)}
        </div>
      <div class="file-actions">
        <button class="download-btn" data-id="${item.id}" ${
        item.status === 'success' ? '' : 'disabled'
      }>
            Download ${formatMap[targetFormat].extension.toUpperCase()}
          </button>
        </div>
      `;

      fileList.appendChild(li);
    });
  }

  function statusLabel(item) {
    if (item.status === 'pending') return 'Pending';
    if (item.status === 'processing') return 'Converting...';
    if (item.status === 'success') return 'Done';
    if (item.status === 'error') {
      return `Failed: ${item.error || 'Unknown error'}`;
    }
    return '';
  }

  function updateConvertButtonLoading(isLoading) {
    if (isLoading) {
      convertBtn.dataset.originalLabel = convertBtn.textContent.trim();
      convertBtn.textContent = 'Converting...';
    } else if (convertBtn.dataset.originalLabel) {
      convertBtn.textContent = convertBtn.dataset.originalLabel;
      delete convertBtn.dataset.originalLabel;
    }
  }

  async function convertFile(file, format) {
    const result = await HeicTo({
      blob: file,
      type: formatMap[format].mime,
      quality: formatMap[format].quality,
    });

    return result;
  }

  async function convertQueue() {
    convertBtn.disabled = true;
    downloadAllBtn.disabled = true;
    updateConvertButtonLoading(true);

    for (const item of queue) {
      if (item.status === 'success') continue;
      item.status = 'processing';
      item.error = null;
      renderList();
      try {
        const convertedBlob = await convertFile(item.file, targetFormat);
        if (item.downloadUrl) {
          URL.revokeObjectURL(item.downloadUrl);
        }

        item.convertedBlob = convertedBlob;
        item.downloadUrl = URL.createObjectURL(convertedBlob);
        item.status = 'success';
      } catch (error) {
        console.error(error);
        item.status = 'error';
        item.error =
          error?.message ||
          error?.toString?.() ||
          'Conversion failed unexpectedly';
      }
      renderList();
    }

    const completed = queue.some((item) => item.status === 'success');
    downloadAllBtn.disabled = !completed;
    convertBtn.disabled = queue.every((item) => item.status === 'success');
    updateConvertButtonLoading(false);
  }

function handleDownload(e) {
  const btn = e.target.closest('.download-btn');
  if (!btn) return;

  const item = queue.find((entry) => entry.id === btn.dataset.id);
  if (!item || !item.downloadUrl) return;

  const nameWithoutExt = item.file.name.replace(/\.[^/.]+$/, '');
  const fileName = `${nameWithoutExt}.${formatMap[targetFormat].extension}`;

  const link = document.createElement('a');
  link.href = item.downloadUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

async function downloadAll() {
  const zip = new JSZip();
  const successes = queue.filter((item) => item.status === 'success');

  if (!successes.length) return;

  successes.forEach((item) => {
    const nameWithoutExt = item.file.name.replace(/\.[^/.]+$/, '');
    const fileName = `${nameWithoutExt}.${formatMap[targetFormat].extension}`;
    zip.file(fileName, item.convertedBlob);
  });

  const blob = await zip.generateAsync({ type: 'blob' });
  saveAs(blob, `heic-converted-${formatMap[targetFormat].extension}.zip`);
}

function setFormat(format) {
  if (!formatMap[format]) return;
  targetFormat = format;

  formatButtons.forEach((btn) => {
    const active = btn.dataset.format === format;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  renderList();
}

browseBtn.addEventListener('click', (event) => {
  event.stopPropagation();
  fileInput.click();
});

fileInput.addEventListener('change', (e) => {
  addFiles(e.target.files);
  fileInput.value = '';
});

dropZone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropZone.classList.add('dragover');
});

dropZone.addEventListener('dragleave', () => {
  dropZone.classList.remove('dragover');
});

dropZone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropZone.classList.remove('dragover');
  addFiles(e.dataTransfer.files);
});

dropZone.addEventListener('click', () => fileInput.click());

convertBtn.addEventListener('click', convertQueue);
clearBtn.addEventListener('click', resetQueue);
fileList.addEventListener('click', handleDownload);
downloadAllBtn.addEventListener('click', downloadAll);

formatButtons.forEach((btn) =>
  btn.addEventListener('click', () => setFormat(btn.dataset.format)),
);

renderList();
});

