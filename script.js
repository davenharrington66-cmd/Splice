(() => {
  const SIZE = 1200;
  const HISTORY_KEY = "splice_history";
  const HISTORY_MAX = 6;

  const state = { mode: "classic", imgA: null, imgB: null, developed: false, busy: false };

  const fileA = document.getElementById("fileA");
  const fileB = document.getElementById("fileB");
  const sceneStyle = document.getElementById("sceneStyle");
  const processSelect = document.getElementById("process");
  const developBtn = document.getElementById("develop");
  const downloadBtn = document.getElementById("download");
  const shareBtn = document.getElementById("share");
  const canvas = document.getElementById("preview");
  const ctx = canvas.getContext("2d");
  const printEmpty = document.getElementById("printEmpty");
  const rackStatus = document.getElementById("rackStatus");
  const modeTabs = document.querySelectorAll(".mode-tab");
  const modePanels = document.querySelectorAll("[data-mode-panel]");
  const presetChips = document.querySelectorAll(".preset-chip");
  const tabButtons = document.querySelectorAll(".tab-btn");
  const screens = document.querySelectorAll(".screen");
  const galleryGrid = document.getElementById("galleryGrid");
  const galleryEmpty = document.getElementById("galleryEmpty");
  const onboarding = document.getElementById("onboarding");
  const onboardingDismiss = document.getElementById("onboardingDismiss");

  function prefersReducedMotion() {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function withViewTransition(apply) {
    if (document.startViewTransition && !prefersReducedMotion()) {
      document.startViewTransition(apply);
    } else {
      apply();
    }
  }

  function loadImage(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = reader.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  function wireRoll(input, key) {
    input.addEventListener("change", async () => {
      const file = input.files[0];
      if (!file) return;
      const img = await loadImage(file);
      state[key] = img;
      const thumb = input.closest(".roll-slot").querySelector(".roll-thumb");
      thumb.src = img.src;
      thumb.dataset.loaded = "true";
      updateStatus();
    });
  }

  function setMode(mode) {
    state.mode = mode;
    modeTabs.forEach((tab) => {
      tab.setAttribute("aria-selected", String(tab.dataset.mode === mode));
    });
    modePanels.forEach((panel) => {
      panel.hidden = panel.dataset.modePanel !== mode;
    });
    developBtn.textContent = mode === "solo" ? "Generate & develop" : "Develop print";
    updateStatus();
  }

  function setPresetsDisabled(disabled) {
    presetChips.forEach((chip) => { chip.disabled = disabled; });
  }

  function updateStatus() {
    if (state.busy) return;
    if (state.mode === "solo") {
      const ready = Boolean(state.imgA);
      developBtn.disabled = !ready;
      rackStatus.textContent = ready
        ? "Ready to generate."
        : "Load a roll to generate a scene around it.";
    } else {
      const ready = state.imgA && state.imgB;
      developBtn.disabled = !ready;
      if (!state.imgA && !state.imgB) {
        rackStatus.textContent = "Load two rolls to develop.";
      } else if (!state.imgA || !state.imgB) {
        rackStatus.textContent = "Load the second roll to develop.";
      } else {
        rackStatus.textContent = "Ready to develop.";
      }
    }
  }

  function newLayer() {
    const c = document.createElement("canvas");
    c.width = SIZE;
    c.height = SIZE;
    return [c, c.getContext("2d")];
  }

  function drawCover(dctx, img, x, y, w, h) {
    const scale = Math.max(w / img.width, h / img.height);
    const dw = img.width * scale;
    const dh = img.height * scale;
    const dx = x + (w - dw) / 2;
    const dy = y + (h - dh) / 2;
    dctx.drawImage(img, dx, dy, dw, dh);
  }

  function coverLayer(img) {
    const [c, lctx] = newLayer();
    drawCover(lctx, img, 0, 0, SIZE, SIZE);
    return c;
  }

  function featheredOvalMask(rx, ry) {
    const [c, mctx] = newLayer();
    const grad = mctx.createRadialGradient(
      SIZE / 2, SIZE / 2, Math.min(rx, ry) * 0.45,
      SIZE / 2, SIZE / 2, Math.max(rx, ry)
    );
    grad.addColorStop(0, "rgba(0,0,0,1)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    mctx.save();
    mctx.translate(SIZE / 2, SIZE / 2);
    mctx.scale(rx / Math.max(rx, ry), ry / Math.max(rx, ry));
    mctx.translate(-SIZE / 2, -SIZE / 2);
    mctx.fillStyle = grad;
    mctx.fillRect(0, 0, SIZE, SIZE);
    mctx.restore();
    return c;
  }

  function applyMask(sourceCanvas, maskCanvas) {
    const [c, lctx] = newLayer();
    lctx.drawImage(sourceCanvas, 0, 0);
    lctx.globalCompositeOperation = "destination-in";
    lctx.drawImage(maskCanvas, 0, 0);
    lctx.globalCompositeOperation = "source-over";
    return c;
  }

  const effects = {
    splatter(imgA, imgB) {
      const base = coverLayer(imgB);
      const baseCtx = base.getContext("2d");
      baseCtx.fillStyle = "rgba(255,255,255,0.4)";
      baseCtx.fillRect(0, 0, SIZE, SIZE);

      const subject = coverLayer(imgA);

      const [maskC, mctx] = newLayer();
      mctx.fillStyle = "#000";
      const cx = SIZE / 2, cy = SIZE / 2, baseR = SIZE * 0.34;
      const blobCount = 26;
      mctx.beginPath();
      for (let i = 0; i <= blobCount; i++) {
        const a = (i / blobCount) * Math.PI * 2;
        const jitter = 0.72 + Math.random() * 0.5;
        const r = baseR * jitter;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (i === 0) mctx.moveTo(px, py);
        else mctx.lineTo(px, py);
      }
      mctx.closePath();
      mctx.fill();

      const dropCount = 14;
      for (let i = 0; i < dropCount; i++) {
        const a = Math.random() * Math.PI * 2;
        const dist = baseR * (0.9 + Math.random() * 0.55);
        const r = 14 + Math.random() * 46;
        mctx.beginPath();
        mctx.arc(cx + Math.cos(a) * dist, cy + Math.sin(a) * dist, r, 0, Math.PI * 2);
        mctx.fill();
      }

      const subjectMasked = applyMask(subject, maskC);

      ctx.clearRect(0, 0, SIZE, SIZE);
      ctx.drawImage(base, 0, 0);
      ctx.drawImage(subjectMasked, 0, 0);

      const vignette = ctx.createRadialGradient(cx, cy, SIZE * 0.34, cx, cy, SIZE * 0.62);
      vignette.addColorStop(0, "rgba(255,255,255,0)");
      vignette.addColorStop(1, "rgba(255,255,255,1)");
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, SIZE, SIZE);
    },

    "double-exposure"(imgA, imgB) {
      ctx.clearRect(0, 0, SIZE, SIZE);
      drawCover(ctx, imgA, 0, 0, SIZE, SIZE);
      ctx.globalCompositeOperation = "screen";
      drawCover(ctx, imgB, 0, 0, SIZE, SIZE);
      ctx.globalCompositeOperation = "source-over";
    },

    silhouette(imgA, imgB) {
      const layerA = coverLayer(imgA);
      const laCtx = layerA.getContext("2d");
      const data = laCtx.getImageData(0, 0, SIZE, SIZE);
      const px = data.data;
      let total = 0;
      for (let i = 0; i < px.length; i += 4) {
        total += 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
      }
      const mean = total / (px.length / 4);

      const [maskC, mctx] = newLayer();
      const maskData = mctx.createImageData(SIZE, SIZE);
      const md = maskData.data;
      for (let i = 0; i < px.length; i += 4) {
        const lum = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
        const a = lum < mean ? 255 : 0;
        md[i] = md[i + 1] = md[i + 2] = 0;
        md[i + 3] = a;
      }
      mctx.putImageData(maskData, 0, 0);
      mctx.filter = "blur(3px)";
      mctx.drawImage(maskC, 0, 0);
      mctx.filter = "none";

      const subject = applyMask(coverLayer(imgB), maskC);

      ctx.clearRect(0, 0, SIZE, SIZE);
      ctx.fillStyle = "#efe7d8";
      ctx.fillRect(0, 0, SIZE, SIZE);
      ctx.drawImage(subject, 0, 0);
    },

    "color-pop"(imgA, imgB) {
      const backLayer = coverLayer(imgB);
      const bctx = backLayer.getContext("2d");
      bctx.globalCompositeOperation = "source-over";
      const bd = bctx.getImageData(0, 0, SIZE, SIZE);
      const bp = bd.data;
      for (let i = 0; i < bp.length; i += 4) {
        const lum = 0.299 * bp[i] + 0.587 * bp[i + 1] + 0.114 * bp[i + 2];
        bp[i] = bp[i + 1] = bp[i + 2] = lum;
      }
      bctx.putImageData(bd, 0, 0);

      const mask = featheredOvalMask(SIZE * 0.34, SIZE * 0.4);
      const front = applyMask(coverLayer(imgA), mask);

      ctx.clearRect(0, 0, SIZE, SIZE);
      ctx.drawImage(backLayer, 0, 0);
      ctx.drawImage(front, 0, 0);
    },

    mirror(imgA, imgB) {
      const scene = coverLayer(imgB);
      const [mirrored, mctx] = newLayer();
      mctx.drawImage(scene, 0, 0, SIZE / 2, SIZE, 0, 0, SIZE / 2, SIZE);
      mctx.save();
      mctx.translate(SIZE, 0);
      mctx.scale(-1, 1);
      mctx.drawImage(scene, 0, 0, SIZE / 2, SIZE, 0, 0, SIZE / 2, SIZE);
      mctx.restore();

      const mask = featheredOvalMask(SIZE * 0.3, SIZE * 0.42);
      const subject = applyMask(coverLayer(imgA), mask);

      ctx.clearRect(0, 0, SIZE, SIZE);
      ctx.drawImage(mirrored, 0, 0);
      ctx.drawImage(subject, 0, 0);
    },

    "gradient-fade"(imgA, imgB) {
      const layerB = coverLayer(imgB);
      const [maskC, mctx] = newLayer();
      const grad = mctx.createLinearGradient(0, 0, SIZE, 0);
      grad.addColorStop(0, "rgba(0,0,0,0)");
      grad.addColorStop(0.5, "rgba(0,0,0,0.5)");
      grad.addColorStop(1, "rgba(0,0,0,1)");
      mctx.fillStyle = grad;
      mctx.fillRect(0, 0, SIZE, SIZE);
      const bMasked = applyMask(layerB, maskC);

      ctx.clearRect(0, 0, SIZE, SIZE);
      drawCover(ctx, imgA, 0, 0, SIZE, SIZE);
      ctx.drawImage(bMasked, 0, 0);
    },

    duotone(imgA, imgB) {
      const [merged, mgCtx] = newLayer();
      drawCover(mgCtx, imgA, 0, 0, SIZE, SIZE);
      mgCtx.globalAlpha = 0.5;
      drawCover(mgCtx, imgB, 0, 0, SIZE, SIZE);
      mgCtx.globalAlpha = 1;

      const data = mgCtx.getImageData(0, 0, SIZE, SIZE);
      const px = data.data;

      const shadow = [43, 15, 15];
      const highlight = [240, 217, 168];

      for (let i = 0; i < px.length; i += 4) {
        const lum = (0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]) / 255;
        px[i] = shadow[0] + (highlight[0] - shadow[0]) * lum;
        px[i + 1] = shadow[1] + (highlight[1] - shadow[1]) * lum;
        px[i + 2] = shadow[2] + (highlight[2] - shadow[2]) * lum;
      }

      ctx.clearRect(0, 0, SIZE, SIZE);
      ctx.putImageData(data, 0, 0);
    },
  };

  function blobToImage(blob) {
    const url = URL.createObjectURL(blob);
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("Image failed to load."));
      };
      img.src = url;
    });
  }

  async function requestGeneration(payload) {
    const response = await fetch("/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      const message = await response.text().catch(() => "");
      throw new Error(message || `Request failed (${response.status}).`);
    }
    const blob = await response.blob();
    return blobToImage(blob);
  }

  function generateScene(styleKey) {
    return requestGeneration({ mode: "scene", style: styleKey });
  }

  function imageToBase64(img, maxDim) {
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    c.getContext("2d").drawImage(img, 0, 0, w, h);
    return c.toDataURL("image/jpeg", 0.85).split(",")[1];
  }

  function paint() {
    effects[processSelect.value](state.imgA, state.imgB);
    finishPrint();
  }

  function finishPrint() {
    state.developed = true;
    canvas.dataset.developed = "true";
    printEmpty.dataset.hidden = "true";
    downloadBtn.disabled = false;
    shareBtn.disabled = false;
    saveToHistory();
  }

  async function develop() {
    if (state.busy) return;

    if (state.mode === "classic") {
      if (!state.imgA || !state.imgB) return;
      paint();
      updateStatus();
      return;
    }

    if (!state.imgA) return;
    state.busy = true;
    developBtn.disabled = true;
    setPresetsDisabled(true);
    rackStatus.textContent = "Generating scene…";
    try {
      state.imgB = await generateScene(sceneStyle.value);
      rackStatus.textContent = "Developing…";
      paint();
      rackStatus.textContent = "Ready to generate.";
    } catch (err) {
      rackStatus.textContent = err.message || "Scene generation failed. Try again.";
    } finally {
      state.busy = false;
      setPresetsDisabled(false);
      developBtn.disabled = !state.imgA;
    }
  }

  async function runPreset(presetKey) {
    if (!state.imgA || state.busy) return;
    state.busy = true;
    setPresetsDisabled(true);
    developBtn.disabled = true;
    rackStatus.textContent = "Transforming…";
    try {
      const base64 = imageToBase64(state.imgA, 1024);
      const img = await requestGeneration({ mode: "style", style: presetKey, image: base64 });
      ctx.clearRect(0, 0, SIZE, SIZE);
      drawCover(ctx, img, 0, 0, SIZE, SIZE);
      finishPrint();
      rackStatus.textContent = "Ready to generate.";
    } catch (err) {
      rackStatus.textContent = err.message || "Transform failed. Try again.";
    } finally {
      state.busy = false;
      setPresetsDisabled(false);
      developBtn.disabled = !state.imgA;
    }
  }

  function download() {
    const link = document.createElement("a");
    link.download = "splice-print.png";
    link.href = canvas.toDataURL("image/png");
    link.click();
  }

  function buildWatermarkedDataUrl() {
    const [c, wctx] = newLayer();
    wctx.drawImage(canvas, 0, 0);

    const pad = SIZE * 0.04;
    const dotR = SIZE * 0.01;
    const fontSize = Math.round(SIZE * 0.028);
    wctx.font = `600 ${fontSize}px "IBM Plex Mono", monospace`;
    wctx.textBaseline = "middle";
    const label = "SPLICE";
    const textWidth = wctx.measureText(label).width;
    const totalWidth = dotR * 2 + 8 + textWidth;
    const x = SIZE - pad - totalWidth;
    const y = SIZE - pad;

    wctx.save();
    wctx.shadowColor = "rgba(0,0,0,0.45)";
    wctx.shadowBlur = SIZE * 0.006;
    wctx.fillStyle = "#e8432c";
    wctx.beginPath();
    wctx.arc(x + dotR, y, dotR, 0, Math.PI * 2);
    wctx.fill();
    wctx.shadowBlur = SIZE * 0.004;
    wctx.fillStyle = "rgba(255,255,255,0.92)";
    wctx.fillText(label, x + dotR * 2 + 8, y + 1);
    wctx.restore();

    return c.toDataURL("image/png");
  }

  function dataUrlToBlob(dataUrl) {
    const [header, base64] = dataUrl.split(",");
    const mime = header.match(/:(.*?);/)[1];
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new Blob([bytes], { type: mime });
  }

  async function share() {
    if (!state.developed) return;
    const blob = dataUrlToBlob(buildWatermarkedDataUrl());
    const file = new File([blob], "splice-print.png", { type: "image/png" });

    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: "Splice" });
      } catch (err) {
        /* user cancelled the share sheet */
      }
      return;
    }

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.download = "splice-print.png";
    link.href = url;
    link.click();
    URL.revokeObjectURL(url);
  }

  function readHistory() {
    try {
      return JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
    } catch (err) {
      return [];
    }
  }

  function saveToHistory() {
    const dim = 480;
    const c = document.createElement("canvas");
    c.width = dim;
    c.height = dim;
    c.getContext("2d").drawImage(canvas, 0, 0, dim, dim);
    const dataUrl = c.toDataURL("image/jpeg", 0.82);

    const history = [{ src: dataUrl, ts: Date.now() }, ...readHistory()].slice(0, HISTORY_MAX);
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
    } catch (err) {
      /* storage full or unavailable; skip persisting */
    }
    renderGallery();
  }

  function renderGallery() {
    const history = readHistory();
    galleryEmpty.hidden = history.length > 0;
    galleryGrid.innerHTML = "";
    history.forEach((entry, index) => {
      const item = document.createElement("div");
      item.className = "gallery-item";

      const img = document.createElement("img");
      img.src = entry.src;
      img.alt = "Saved Splice print";

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "gallery-download";
      btn.textContent = "Save";
      btn.addEventListener("click", () => {
        const link = document.createElement("a");
        link.download = `splice-print-${index + 1}.jpg`;
        link.href = entry.src;
        link.click();
      });

      item.appendChild(img);
      item.appendChild(btn);
      galleryGrid.appendChild(item);
    });
  }

  function setScreen(name) {
    withViewTransition(() => {
      screens.forEach((screen) => {
        screen.hidden = screen.dataset.screen !== name;
      });
      tabButtons.forEach((tab) => {
        tab.setAttribute("aria-selected", String(tab.dataset.tab === name));
      });
    });
  }

  function dismissOnboarding() {
    document.documentElement.classList.add("onboarded");
    try {
      localStorage.setItem("splice_onboarded", "1");
    } catch (err) {
      /* ignore */
    }
  }

  wireRoll(fileA, "imgA");
  wireRoll(fileB, "imgB");
  developBtn.addEventListener("click", develop);
  downloadBtn.addEventListener("click", download);
  shareBtn.addEventListener("click", share);

  modeTabs.forEach((tab) => {
    tab.addEventListener("click", () => setMode(tab.dataset.mode));
  });

  presetChips.forEach((chip) => {
    chip.addEventListener("click", () => runPreset(chip.dataset.preset));
  });

  tabButtons.forEach((tab) => {
    tab.addEventListener("click", () => setScreen(tab.dataset.tab));
  });

  onboardingDismiss.addEventListener("click", dismissOnboarding);
  onboarding.addEventListener("click", (event) => {
    if (event.target === onboarding) dismissOnboarding();
  });

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    });
  }

  setMode("classic");
  renderGallery();
})();
