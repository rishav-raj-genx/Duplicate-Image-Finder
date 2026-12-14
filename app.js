const fileInput = document.getElementById("fileInput");
const sampleBtn = document.getElementById("sampleBtn");
const analyzeBtn = document.getElementById("analyzeBtn");
const resetBtn = document.getElementById("resetBtn");
const thresholdRange = document.getElementById("thresholdRange");
const thresholdValue = document.getElementById("thresholdValue");
const dropzone = document.getElementById("dropzone");
const imageGrid = document.getElementById("imageGrid");
const results = document.getElementById("results");

const state = {
  images: [],
  threshold: Number(thresholdRange.value),
  lastMatches: [],
  lastGroups: []
};

function init() {
  fileInput.addEventListener("change", async (event) => {
    await addFiles(event.target.files);
    fileInput.value = "";
  });

  sampleBtn.addEventListener("click", loadSampleBatch);

  analyzeBtn.addEventListener("click", analyzeImages);

  resetBtn.addEventListener("click", resetAll);

  thresholdRange.addEventListener("input", () => {
    state.threshold = Number(thresholdRange.value);
    thresholdValue.textContent = `${state.threshold}%`;
    if (state.images.length >= 2) {
      analyzeImages();
    }
  });

  thresholdValue.textContent = `${state.threshold}%`;

  ["dragenter", "dragover"].forEach((eventName) => {
    dropzone.addEventListener(eventName, (event) => {
      event.preventDefault();
      event.stopPropagation();
      dropzone.classList.add("is-active");
    });
  });

  ["dragleave", "dragend", "drop"].forEach((eventName) => {
    dropzone.addEventListener(eventName, (event) => {
      event.preventDefault();
      event.stopPropagation();
      dropzone.classList.remove("is-active");
    });
  });

  dropzone.addEventListener("drop", async (event) => {
    const files = event.dataTransfer?.files;
    if (files?.length) {
      await addFiles(files);
    }
  });

  renderUploads();
  renderResults();
  updateStats();
}

async function addFiles(fileList) {
  if (!fileList?.length) return;

  const imageFiles = Array.from(fileList).filter((file) => file.type.startsWith("image/"));
  if (!imageFiles.length) return;

  const newEntries = await Promise.all(
    imageFiles.map(async (file) => {
      const img = await loadImage(file);
      const hashes = computeHashes(img);
      return {
        id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        name: file.name,
        size: file.size,
        type: file.type,
        previewUrl: URL.createObjectURL(file),
        width: img.naturalWidth,
        height: img.naturalHeight,
        aHash: hashes.aHash,
        dHash: hashes.dHash
      };
    })
  );

  state.images = [...state.images, ...newEntries];
  renderUploads();
  updateStats();
}

function renderSampleBlob(filename, drawFn) {
  return new Promise((resolve) => {
    const canvas = document.createElement("canvas");
    canvas.width = 240;
    canvas.height = 180;
    const ctx = canvas.getContext("2d");
    drawFn(ctx, 240, 180);
    canvas.toBlob((blob) => {
      resolve(new File([blob], filename, { type: "image/png" }));
    }, "image/png");
  });
}

async function loadSampleBatch() {
  resetAll();
  const drawLandscape = (ctx, w, h, brightnessOffset = 0, shift = 0) => {
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.65);
    sky.addColorStop(0, `rgb(${40 + brightnessOffset}, ${115 + brightnessOffset}, ${220})`);
    sky.addColorStop(1, `rgb(${150 + brightnessOffset}, ${210 + brightnessOffset}, 250)`);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = "#facc15";
    ctx.beginPath();
    ctx.arc(55 + shift, 45, 22, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#1e293b";
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(80 + shift, 75);
    ctx.lineTo(155, 130);
    ctx.lineTo(w, 65);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
  };

  const sampleFiles = await Promise.all([
    renderSampleBlob("sunset-hill-original.png", (ctx, w, h) => drawLandscape(ctx, w, h, 0, 0)),
    renderSampleBlob("sunset-hill-resized.png", (ctx, w, h) => drawLandscape(ctx, w, h, 8, 2)),
    renderSampleBlob("sunset-hill-cropped.png", (ctx, w, h) => drawLandscape(ctx, w, h, -12, 6)),
    renderSampleBlob("geometric-grid.png", (ctx, w, h) => {
      ctx.fillStyle = "#111827";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#ec4899";
      for (let i = 0; i < 6; i++) {
        ctx.fillRect(i * 40 + 8, (i % 2) * 80 + 18, 28, 64);
      }
    }),
  ]);

  await addFiles(sampleFiles);
  analyzeImages();
}

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Failed to load image"));
    };
    img.src = url;
  });
}

function computeHashes(img) {
  const hashSize = 8;
  const canvas = document.createElement("canvas");
  canvas.width = hashSize;
  canvas.height = hashSize;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, hashSize, hashSize);

  const { data } = ctx.getImageData(0, 0, hashSize, hashSize);
  const values = [];

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const gray = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
    values.push(gray);
  }

  const average = values.reduce((sum, value) => sum + value, 0) / values.length;

  let aHash = 0n;
  values.forEach((value, index) => {
    if (value >= average) {
      aHash |= 1n << BigInt(index);
    }
  });

  const dValues = [];
  for (let y = 0; y < hashSize; y++) {
    for (let x = 0; x < hashSize - 1; x++) {
      const left = values[y * hashSize + x];
      const right = values[y * hashSize + x + 1];
      dValues.push(left > right ? 1 : 0);
    }
  }

  let dHash = 0n;
  dValues.forEach((bit, index) => {
    if (bit) {
      dHash |= 1n << BigInt(index);
    }
  });

  return { aHash, dHash };
}

function analyzeImages() {
  if (state.images.length < 2) {
    state.lastMatches = [];
    state.lastGroups = [];
    renderResults();
    updateStats();
    return;
  }

  const matches = [];
  for (let i = 0; i < state.images.length; i++) {
    for (let j = i + 1; j < state.images.length; j++) {
      const score = compareImages(state.images[i], state.images[j]);
      if (score.similarity >= state.threshold) {
        matches.push({
          a: state.images[i],
          b: state.images[j],
          similarity: score.similarity,
          distance: score.distance
        });
      }
    }
  }

  matches.sort((a, b) => b.similarity - a.similarity);

  const uf = new UnionFind(state.images.length);
  const indexById = new Map(state.images.map((image, index) => [image.id, index]));

  matches.forEach((match) => {
    uf.union(indexById.get(match.a.id), indexById.get(match.b.id));
  });

  const groupsMap = new Map();
  state.images.forEach((image, index) => {
    const root = uf.find(index);
    if (!groupsMap.has(root)) groupsMap.set(root, []);
    groupsMap.get(root).push(image);
  });

  const groups = Array.from(groupsMap.values())
    .filter((group) => group.length > 1)
    .map((group) => group);

  state.lastMatches = matches;
  state.lastGroups = groups;

  renderResults();
  updateStats();
}

function compareImages(a, b) {
  const aDistance = hammingDistance(a.aHash, b.aHash);
  const dDistance = hammingDistance(a.dHash, b.dHash);
  const aSimilarity = 100 - (aDistance / 64) * 100;
  const dSimilarity = 100 - (dDistance / 64) * 100;
  const combinedSimilarity = aSimilarity * 0.7 + dSimilarity * 0.3;
  const averageDistance = (aDistance + dDistance) / 2;

  return {
    similarity: Number(combinedSimilarity.toFixed(2)),
    distance: Number(averageDistance.toFixed(1))
  };
}

function hammingDistance(a, b) {
  let x = a ^ b;
  let distance = 0;
  while (x) {
    distance += 1;
    x &= x - 1n;
  }
  return Number(distance);
}

function renderUploads() {
  if (!state.images.length) {
    imageGrid.innerHTML = `
      <div class="empty-state">
        <h3>No images loaded yet</h3>
        <p>Upload a few images to start comparing.</p>
      </div>
    `;
    return;
  }

  imageGrid.innerHTML = state.images
    .map(
      (item) => `
        <article class="image-card">
          <img src="${item.previewUrl}" alt="${escapeHtml(item.name)}" />
          <div class="card-meta">
            <p>${escapeHtml(item.name)}</p>
            <small>${formatBytes(item.size)} • ${item.width}×${item.height}</small>
          </div>
        </article>
      `
    )
    .join("");
}

function renderResults() {
  if (!state.lastGroups.length) {
    results.innerHTML = `
      <div class="empty-state">
        <h3>No duplicate groups found</h3>
        <p>Try lowering the threshold or uploading more images.</p>
      </div>
    `;
    return;
  }

  results.innerHTML = state.lastGroups
    .map((group, index) => {
      const groupMatches = state.lastMatches.filter((match) => {
        const aInGroup = group.some((item) => item.id === match.a.id);
        const bInGroup = group.some((item) => item.id === match.b.id);
        return aInGroup && bInGroup;
      });

      const averageSimilarity =
        groupMatches.length > 0
          ? groupMatches.reduce((sum, item) => sum + item.similarity, 0) / groupMatches.length
          : 0;

      return `
        <section class="result-group">
          <div class="result-group__header">
            <h3>Group ${index + 1}</h3>
            <p>${group.length} images • ${groupMatches.length} pair matches • ${averageSimilarity.toFixed(1)}% average similarity</p>
          </div>

          <div class="group-images">
            ${group
              .map(
                (item) => `
                  <article class="mini-card">
                    <img src="${item.previewUrl}" alt="${escapeHtml(item.name)}" />
                    <div class="mini-meta">
                      <p>${escapeHtml(item.name)}</p>
                      <small>${formatBytes(item.size)}</small>
                    </div>
                  </article>
                `
              )
              .join("")}
          </div>

          <div class="pair-list">
            ${groupMatches
              .map(
                (match) => `
                  <div class="pair-row">
                    <div class="pair-images">
                      ${renderMiniImage(match.a)}
                      ${renderMiniImage(match.b)}
                    </div>
                    <div class="pair-score">
                      <strong>${match.similarity.toFixed(1)}%</strong>
                      <small>${match.distance} avg bit distance</small>
                    </div>
                  </div>
                `
              )
              .join("")}
          </div>
        </section>
      `;
    })
    .join("");
}

function renderMiniImage(item) {
  return `
    <article class="mini-card">
      <img src="${item.previewUrl}" alt="${escapeHtml(item.name)}" />
      <div class="mini-meta">
        <p>${escapeHtml(item.name)}</p>
        <small>${formatBytes(item.size)}</small>
      </div>
    </article>
  `;
}

function updateStats() {
  document.getElementById("statCount").textContent = state.images.length;
  document.getElementById("statGroups").textContent = state.lastGroups.length;
  const avg =
    state.lastGroups.length > 0
      ? (
          state.lastGroups.reduce((sum, group) => {
            const groupMatches = state.lastMatches.filter((match) => {
              const aInGroup = group.some((item) => item.id === match.a.id);
              const bInGroup = group.some((item) => item.id === match.b.id);
              return aInGroup && bInGroup;
            });

            return (
              sum +
              (groupMatches.length
                ? groupMatches.reduce((acc, item) => acc + item.similarity, 0) / groupMatches.length
                : 0)
            );
          }, 0) / state.lastGroups.length
        ).toFixed(1)
      : "0";

  document.getElementById("statAverage").textContent = `${avg}%`;
}

function resetAll() {
  state.images.forEach((image) => URL.revokeObjectURL(image.previewUrl));
  state.images = [];
  state.lastMatches = [];
  state.lastGroups = [];
  renderUploads();
  renderResults();
  updateStats();
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

class UnionFind {
  constructor(size) {
    this.parent = Array.from({ length: size }, (_, index) => index);
    this.rank = Array(size).fill(0);
  }

  find(x) {
    if (this.parent[x] !== x) {
      this.parent[x] = this.find(this.parent[x]);
    }
    return this.parent[x];
  }

  union(a, b) {
    const rootA = this.find(a);
    const rootB = this.find(b);
    if (rootA === rootB) return;

    if (this.rank[rootA] < this.rank[rootB]) {
      this.parent[rootA] = rootB;
    } else if (this.rank[rootA] > this.rank[rootB]) {
      this.parent[rootB] = rootA;
    } else {
      this.parent[rootB] = rootA;
      this.rank[rootA] += 1;
    }
  }
}

init();