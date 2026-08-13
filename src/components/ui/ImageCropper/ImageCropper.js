/**
 * Cradle UI — Image Cropper Component
 * ────────────────────────────────────
 * Reusable image cropper with multiple aspect ratios,
 * zoom, rotate, pan, and reset functionality.
 *
 * Usage (imperative):
 *   const cropper = CradleImageCropper.create({
 *     aspectRatio: 'square',  // 'square' | 'circle' | 'banner' | 'custom' | number
 *     customRatio: 16/9,      // used when aspectRatio === 'custom'
 *     onCrop: (blob) => {},   // callback with cropped blob
 *     onChange: (data) => {}, // callback with crop data { x, y, scale, rotation }
 *     maxFileSize: 5 * 1024 * 1024,
 *     allowedTypes: ['image/jpeg', 'image/png', 'image/webp'],
 *     showControls: true,
 *     initialImage: null,     // File, Blob, or data URL
 *   });
 *   document.body.appendChild(cropper);
 *
 * Usage (HTML — auto-initialised on DOMContentLoaded):
 *   <div
 *     data-cradle-cropper
 *     data-aspect-ratio="square"
 *     data-on-crop="handleCrop"
 *   ></div>
 */

(function (global) {
  'use strict';

  /* ── Inject styles once ───────────────────────────────── */
  const STYLE_ID = 'cradle-cropper-styles';

  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      /* ── Container ──────────────────────────────────────── */
      .cradle-cropper {
        --cropper-bg: var(--cradle-surface, #111827);
        --cropper-border: var(--cradle-border, #374151);
        --cropper-accent: var(--cradle-accent-hover, #2563eb);
        --cropper-text: var(--cradle-text, #f3f4f6);
        --cropper-muted: var(--cradle-muted, #9ca3af);

        display: flex;
        flex-direction: column;
        background: var(--cropper-bg);
        border: 1px solid var(--cropper-border);
        border-radius: var(--cradle-radius, 14px);
        overflow: hidden;
        font-family: var(--cradle-font-body, 'Space Grotesk', system-ui, sans-serif);
        color: var(--cropper-text);
        max-width: 100%;
      }

      .cradle-cropper__preview {
        position: relative;
        background: var(--cradle-bg, #05070d);
        overflow: hidden;
        touch-action: none;
        user-select: none;
      }

      .cradle-cropper__preview--square { aspect-ratio: 1 / 1; }
      .cradle-cropper__preview--circle { aspect-ratio: 1 / 1; }
      .cradle-cropper__preview--banner { aspect-ratio: 16 / 5; }

      /* ── Canvas/Image ───────────────────────────────────── */
      .cradle-cropper__canvas {
        position: absolute;
        top: 50%;
        left: 50%;
        transform-origin: center center;
        will-change: transform;
      }

      .cradle-cropper__image {
        display: block;
        max-width: none;
        max-height: none;
      }

      /* ── Crop overlay ───────────────────────────────────── */
      .cradle-cropper__overlay {
        position: absolute;
        inset: 0;
        pointer-events: none;
      }

      .cradle-cropper__mask {
        position: absolute;
        background: rgba(0, 0, 0, 0.5);
      }

      .cradle-cropper__mask--top,
      .cradle-cropper__mask--bottom {
        left: 0;
        right: 0;
        height: 50%;
      }
      .cradle-cropper__mask--top { top: 0; }
      .cradle-cropper__mask--bottom { bottom: 0; }

      .cradle-cropper__mask--left,
      .cradle-cropper__mask--right {
        top: 0;
        bottom: 0;
        width: 50%;
      }
      .cradle-cropper__mask--left { left: 0; }
      .cradle-cropper__mask--right { right: 0; }

      /* Circle mask uses clip-path on container instead */
      .cradle-cropper--circle .cradle-cropper__preview {
        border-radius: 50%;
      }
      .cradle-cropper--circle .cradle-cropper__canvas {
        clip-path: circle(50% at center);
      }

      /* ── Grid lines ─────────────────────────────────────── */
      .cradle-cropper__grid {
        position: absolute;
        inset: 0;
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        grid-template-rows: repeat(3, 1fr);
        pointer-events: none;
        opacity: 0;
        transition: opacity var(--cradle-transition-fast, 0.15s ease);
      }
      .cradle-cropper__grid-line {
        border: 1px solid rgba(255, 255, 255, 0.3);
      }
      .cradle-cropper:hover .cradle-cropper__grid,
      .cradle-cropper:focus-within .cradle-cropper__grid {
        opacity: 1;
      }

      /* ── Corner handles ─────────────────────────────────── */
      .cradle-cropper__handles {
        position: absolute;
        inset: 0;
        pointer-events: none;
        opacity: 0;
        transition: opacity var(--cradle-transition-fast, 0.15s ease);
      }
      .cradle-cropper:hover .cradle-cropper__handles,
      .cradle-cropper:focus-within .cradle-cropper__handles {
        opacity: 1;
      }
      .cradle-cropper__handle {
        position: absolute;
        width: 20px;
        height: 20px;
        background: var(--cropper-accent);
        border: 2px solid #fff;
        border-radius: var(--cradle-radius-sm, 8px);
        box-shadow: var(--cradle-shadow-sm, 0 4px 12px rgba(0,0,0,0.2));
        pointer-events: auto;
        cursor: grab;
        transform: translate(-50%, -50%);
        touch-action: none;
      }
      .cradle-cropper__handle:active { cursor: grabbing; }
      .cradle-cropper__handle--tl { top: 0; left: 0; cursor: nwse-resize; }
      .cradle-cropper__handle--tr { top: 0; right: 0; cursor: nesw-resize; }
      .cradle-cropper__handle--bl { bottom: 0; left: 0; cursor: nesw-resize; }
      .cradle-cropper__handle--br { bottom: 0; right: 0; cursor: nwse-resize; }

      /* ── Controls ───────────────────────────────────────── */
      .cradle-cropper__controls {
        display: flex;
        flex-wrap: wrap;
        gap: var(--cradle-space-2, 8px);
        padding: var(--cradle-space-4, 16px);
        border-top: 1px solid var(--cropper-border);
        background: var(--cradle-surface-2, #172033);
        align-items: center;
        justify-content: space-between;
      }

      .cradle-cropper__control-group {
        display: flex;
        align-items: center;
        gap: var(--cradle-space-2, 8px);
      }

      .cradle-cropper__label {
        font-size: var(--cradle-font-size-xs, 0.75rem);
        color: var(--cropper-muted);
        text-transform: uppercase;
        letter-spacing: 0.05em;
      }

      /* Toolbar buttons */
      .cradle-cropper__toolbar {
        display: flex;
        gap: var(--cradle-space-1, 4px);
      }

      .cradle-cropper__btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 36px;
        height: 36px;
        border: 1px solid var(--cropper-border);
        border-radius: var(--cradle-radius-sm, 8px);
        background: var(--cradle-surface, #111827);
        color: var(--cropper-text);
        cursor: pointer;
        transition: all var(--cradle-transition-fast, 0.15s ease);
      }
      .cradle-cropper__btn:hover:not(:disabled) {
        background: var(--cradle-surface-2, #172033);
        border-color: var(--cropper-accent);
        color: var(--cropper-accent);
      }
      .cradle-cropper__btn:active:not(:disabled) {
        transform: scale(0.95);
      }
      .cradle-cropper__btn:disabled {
        opacity: 0.4;
        cursor: not-allowed;
      }
      .cradle-cropper__btn:focus-visible {
        outline: 2px solid var(--cropper-accent);
        outline-offset: 2px;
      }

      .cradle-cropper__btn svg {
        width: 20px;
        height: 20px;
        stroke: currentColor;
      }

      /* Zoom slider */
      .cradle-cropper__zoom {
        display: flex;
        align-items: center;
        gap: var(--cradle-space-2, 8px);
        min-width: 160px;
      }
      .cradle-cropper__zoom-input {
        flex: 1;
        accent-color: var(--cropper-accent);
      }
      .cradle-cropper__zoom-value {
        font-size: var(--cradle-font-size-xs, 0.75rem);
        color: var(--cropper-muted);
        min-width: 40px;
        text-align: right;
      }

      /* Aspect ratio selector */
      .cradle-cropper__ratio-select {
        appearance: none;
        padding: 6px 28px 6px 10px;
        font-size: var(--cradle-font-size-sm, 0.875rem);
        font-family: inherit;
        color: var(--cropper-text);
        background: var(--cradle-surface, #111827);
        border: 1px solid var(--cropper-border);
        border-radius: var(--cradle-radius-sm, 8px);
        cursor: pointer;
        background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%239ca3af' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'%3E%3C/polyline%3E%3C/svg%3E");
        background-repeat: no-repeat;
        background-position: right 8px center;
      }
      .cradle-cropper__ratio-select:hover { border-color: var(--cropper-accent); }
      .cradle-cropper__ratio-select:focus-visible {
        outline: 2px solid var(--cropper-accent);
        outline-offset: 2px;
      }

      /* Action buttons */
      .cradle-cropper__actions {
        display: flex;
        gap: var(--cradle-space-2, 8px);
      }

      /* ── Loading/Empty states ───────────────────────────── */
      .cradle-cropper__placeholder {
        position: absolute;
        inset: 0;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: var(--cradle-space-3, 12px);
        color: var(--cropper-muted);
        padding: var(--cradle-space-6, 24px);
        text-align: center;
      }
      .cradle-cropper__placeholder svg {
        width: 64px;
        height: 64px;
        stroke: currentColor;
        opacity: 0.5;
      }
      .cradle-cropper__placeholder-text {
        font-size: var(--cradle-font-size-md, 1rem);
      }
      .cradle-cropper__placeholder-hint {
        font-size: var(--cradle-font-size-sm, 0.875rem);
        opacity: 0.7;
      }

      .cradle-cropper__loading {
        position: absolute;
        inset: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        background: var(--cropper-bg);
        z-index: 10;
      }
      .cradle-cropper__spinner {
        width: 32px;
        height: 32px;
        border: 3px solid var(--cropper-border);
        border-top-color: var(--cropper-accent);
        border-radius: 50%;
        animation: cradle-cropper-spin 0.8s linear infinite;
      }
      @keyframes cradle-cropper-spin {
        to { transform: rotate(360deg); }
      }

      /* ── File input (hidden) ────────────────────────────── */
      .cradle-cropper__file-input {
        position: absolute;
        width: 0.1px;
        height: 0.1px;
        opacity: 0;
        overflow: hidden;
        z-index: -1;
      }

      /* ── Responsive ─────────────────────────────────────── */
      @media (max-width: 640px) {
        .cradle-cropper__controls {
          flex-direction: column;
          align-items: stretch;
        }
        .cradle-cropper__zoom { min-width: 0; }
        .cradle-cropper__toolbar { justify-content: center; }
        .cradle-cropper__actions { justify-content: center; }
      }
    `;
    document.head.appendChild(style);
  }

  /* ── SVG Icons ────────────────────────────────────────── */
  const ICONS = {
    rotateLeft: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 4v6h6"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>`,
    rotateRight: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 4v6h-6"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>`,
    flipHorizontal: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3"/><path d="M16 21H19a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2h-3"/><line x1="12" y1="3" x2="12" y2="21"/></svg>`,
    flipVertical: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v3"/><path d="M21 16v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-3"/><line x1="3" y1="12" x2="21" y2="12"/></svg>`,
    zoomIn: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/></svg>`,
    zoomOut: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="8" y1="11" x2="14" y2="11"/></svg>`,
    reset: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>`,
    download: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`,
    upload: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>`,
  };

  /* ── Aspect ratio presets ─────────────────────────────── */
  const ASPECT_RATIOS = {
    square: { label: 'Square (1:1)', ratio: 1, class: 'square' },
    circle: { label: 'Circle (1:1)', ratio: 1, class: 'circle' },
    banner: { label: 'Banner (16:5)', ratio: 16/5, class: 'banner' },
    '4:3': { label: 'Standard (4:3)', ratio: 4/3, class: '' },
    '16:9': { label: 'Widescreen (16:9)', ratio: 16/9, class: '' },
    '3:2': { label: 'Photo (3:2)', ratio: 3/2, class: '' },
    '2:3': { label: 'Portrait (2:3)', ratio: 2/3, class: '' },
    '9:16': { label: 'Story (9:16)', ratio: 9/16, class: '' },
  };

  /* ── Utility functions ────────────────────────────────── */
  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function createElement(html) {
    const template = document.createElement('template');
    template.innerHTML = html.trim();
    return template.content.firstElementChild;
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Failed to load image'));
      img.src = src;
    });
  }

  function fileToDataURL(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve(e.target.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
  }

  function dataURLToBlob(dataURL) {
    const arr = dataURL.split(',');
    const mime = arr[0].match(/:(.*?);/)[1];
    const bstr = atob(arr[1]);
    let n = bstr.length;
    const u8arr = new Uint8Array(n);
    while (n--) u8arr[n] = bstr.charCodeAt(n);
    return new Blob([u8arr], { type: mime });
  }

  /* ── Main Component ───────────────────────────────────── */
  const CradleImageCropper = {
    _instances: new WeakMap(),

    /**
     * Create a cropper instance
     * @param {Object} options
     * @returns {HTMLElement}
     */
    create(options = {}) {
      injectStyles();

      const {
        aspectRatio = 'square',
        customRatio = 1,
        onCrop = null,
        onChange = null,
        maxFileSize = 10 * 1024 * 1024,
        allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
        showControls = true,
        initialImage = null,
        className = '',
      } = options;

      const ratioConfig = ASPECT_RATIOS[aspectRatio] || { ratio: customRatio, class: '' };
      const targetRatio = ratioConfig.ratio;
      const ratioClass = ratioConfig.class;

      /* ── State ─────────────────────────────────────────── */
      const state = {
        image: null,           // HTMLImageElement
        imageNaturalWidth: 0,
        imageNaturalHeight: 0,
        scale: 1,
        rotation: 0,           // in degrees: 0, 90, 180, 270
        flipX: false,
        flipY: false,
        offsetX: 0,
        offsetY: 0,
        isDragging: false,
        isResizing: false,
        dragStart: { x: 0, y: 0 },
        resizeHandle: null,
        containerRect: null,
        canvasRect: null,
      };

      /* ── DOM Elements ──────────────────────────────────── */
      const container = document.createElement('div');
      container.className = `cradle-cropper cradle-cropper--${ratioClass} ${className}`.trim();

      const preview = document.createElement('div');
      preview.className = `cradle-cropper__preview cradle-cropper__preview--${ratioClass}`;

      const canvas = document.createElement('div');
      canvas.className = 'cradle-cropper__canvas';

      const img = document.createElement('img');
      img.className = 'cradle-cropper__image';
      img.draggable = false;
      canvas.appendChild(img);

      const overlay = document.createElement('div');
      overlay.className = 'cradle-cropper__overlay';

      // Grid
      const grid = document.createElement('div');
      grid.className = 'cradle-cropper__grid';
      for (let i = 0; i < 4; i++) {
        const line = document.createElement('div');
        line.className = 'cradle-cropper__grid-line';
        grid.appendChild(line);
      }
      overlay.appendChild(grid);

      // Handles
      const handles = document.createElement('div');
      handles.className = 'cradle-cropper__handles';
      ['tl', 'tr', 'bl', 'br'].forEach(pos => {
        const handle = document.createElement('div');
        handle.className = `cradle-cropper__handle cradle-cropper__handle--${pos}`;
        handle.dataset.handle = pos;
        handles.appendChild(handle);
      });
      overlay.appendChild(handles);

      preview.appendChild(canvas);
      preview.appendChild(overlay);

      /* ── Placeholder ───────────────────────────────────── */
      const placeholder = createElement(`
        <div class="cradle-cropper__placeholder">
          ${ICONS.upload}
          <span class="cradle-cropper__placeholder-text">Drop image here or click to upload</span>
          <span class="cradle-cropper__placeholder-hint">Supports JPG, PNG, WebP, GIF</span>
        </div>
      `);
      preview.appendChild(placeholder);

      /* ── Loading ───────────────────────────────────────── */
      const loading = createElement(`
        <div class="cradle-cropper__loading" style="display: none;">
          <div class="cradle-cropper__spinner"></div>
        </div>
      `);
      preview.appendChild(loading);

      /* ── Controls ──────────────────────────────────────── */
      let controls = null;
      if (showControls) {
        controls = createElement(`
          <div class="cradle-cropper__controls">
            <div class="cradle-cropper__control-group">
              <label class="cradle-cropper__label">Ratio</label>
              <select class="cradle-cropper__ratio-select" aria-label="Aspect ratio">
                ${Object.entries(ASPECT_RATIOS).map(([key, cfg]) =>
                  `<option value="${key}" ${key === aspectRatio ? 'selected' : ''}>${cfg.label}</option>`
                ).join('')}
                <option value="custom">Custom…</option>
              </select>
            </div>

            <div class="cradle-cropper__control-group cradle-cropper__toolbar" role="group" aria-label="Transform">
              <button class="cradle-cropper__btn" data-action="rotate-left" aria-label="Rotate left" title="Rotate left (Q)">${ICONS.rotateLeft}</button>
              <button class="cradle-cropper__btn" data-action="rotate-right" aria-label="Rotate right" title="Rotate right (E)">${ICONS.rotateRight}</button>
              <button class="cradle-cropper__btn" data-action="flip-h" aria-label="Flip horizontal" title="Flip horizontal (H)">${ICONS.flipHorizontal}</button>
              <button class="cradle-cropper__btn" data-action="flip-v" aria-label="Flip vertical" title="Flip vertical (V)">${ICONS.flipVertical}</button>
            </div>

            <div class="cradle-cropper__control-group cradle-cropper__zoom" role="group" aria-label="Zoom">
              <span class="cradle-cropper__label">Zoom</span>
              ${ICONS.zoomOut}
              <input type="range" class="cradle-cropper__zoom-input" min="0.1" max="5" step="0.01" value="1" aria-label="Zoom level">
              ${ICONS.zoomIn}
              <span class="cradle-cropper__zoom-value">100%</span>
            </div>

            <div class="cradle-cropper__control-group cradle-cropper__actions">
              <button class="cradle-cropper__btn cradle-btn cradle-btn--secondary cradle-btn--sm" data-action="reset" aria-label="Reset" title="Reset (R)">
                ${ICONS.reset} <span>Reset</span>
              </button>
              <button class="cradle-cropper__btn cradle-btn cradle-btn--primary cradle-btn--sm" data-action="crop" aria-label="Crop and download" title="Download cropped image (Enter)">
                ${ICONS.download} <span>Crop</span>
              </button>
            </div>
          </div>
        `);

        // Fix button styles for action buttons
        const styleFix = document.createElement('style');
        styleFix.textContent = `
          .cradle-cropper__btn.cradle-btn {
            width: auto;
            height: auto;
            padding: 8px 16px;
            font-size: var(--cradle-font-size-sm, 0.875rem);
            font-weight: 600;
            font-family: inherit;
            gap: var(--cradle-space-2, 8px);
          }
        `;
        controls.appendChild(styleFix);
      }

      container.appendChild(preview);
      if (controls) container.appendChild(controls);

      /* ── File input ────────────────────────────────────── */
      const fileInput = document.createElement('input');
      fileInput.type = 'file';
      fileInput.className = 'cradle-cropper__file-input';
      fileInput.accept = allowedTypes.join(',');
      fileInput.setAttribute('aria-label', 'Upload image');
      container.appendChild(fileInput);

      /* ── Internal Methods ──────────────────────────────── */
      function updateTransform() {
        const transforms = [
          `translate(${state.offsetX}px, ${state.offsetY}px)`,
          `rotate(${state.rotation}deg)`,
          `scale(${state.scale})`,
        ];
        if (state.flipX) transforms.push('scaleX(-1)');
        if (state.flipY) transforms.push('scaleY(-1)');
        canvas.style.transform = transforms.join(' ');
      }

      function updateZoomDisplay() {
        if (!controls) return;
        const zoomInput = controls.querySelector('.cradle-cropper__zoom-input');
        const zoomValue = controls.querySelector('.cradle-cropper__zoom-value');
        if (zoomInput) zoomInput.value = state.scale;
        if (zoomValue) zoomValue.textContent = `${Math.round(state.scale * 100)}%`;
      }

      function clampOffsets() {
        if (!state.image) return;

        const previewRect = preview.getBoundingClientRect();
        const containerWidth = previewRect.width;
        const containerHeight = previewRect.height;

        // Calculate scaled image dimensions
        let imgWidth = state.imageNaturalWidth * state.scale;
        let imgHeight = state.imageNaturalHeight * state.scale;

        // Account for rotation
        if (state.rotation === 90 || state.rotation === 270) {
          [imgWidth, imgHeight] = [imgHeight, imgWidth];
        }

        // Calculate bounds - image must cover the container
        const minScaleX = containerWidth / imgWidth;
        const minScaleY = containerHeight / imgHeight;
        const minScale = Math.max(minScaleX, minScaleY);

        // If image is smaller than container, center it
        if (imgWidth <= containerWidth && imgHeight <= containerHeight) {
          state.offsetX = (containerWidth - imgWidth) / 2;
          state.offsetY = (containerHeight - imgHeight) / 2;
        } else {
          const maxOffsetX = (imgWidth - containerWidth) / 2;
          const maxOffsetY = (imgHeight - containerHeight) / 2;
          state.offsetX = clamp(state.offsetX, -maxOffsetX, maxOffsetX);
          state.offsetY = clamp(state.offsetY, -maxOffsetY, maxOffsetY);
        }
      }

      function fitImageToContainer() {
        if (!state.image) return;

        const previewRect = preview.getBoundingClientRect();
        const containerWidth = previewRect.width;
        const containerHeight = previewRect.height;

        const imgAspect = state.imageNaturalWidth / state.imageNaturalHeight;
        const containerAspect = containerWidth / containerHeight;

        let scale;
        if (imgAspect > containerAspect) {
          scale = containerHeight / state.imageNaturalHeight;
        } else {
          scale = containerWidth / state.imageNaturalWidth;
        }

        state.scale = scale;
        state.offsetX = 0;
        state.offsetY = 0;
        updateZoomDisplay();
        updateTransform();
      }

      function loadImageFile(file) {
        if (!allowedTypes.includes(file.type)) {
          alert('Unsupported file type. Please use JPG, PNG, WebP, or GIF.');
          return;
        }
        if (file.size > maxFileSize) {
          alert(`File too large. Maximum size is ${Math.round(maxFileSize / 1024 / 1024)}MB.`);
          return;
        }

        loading.style.display = 'flex';
        placeholder.style.display = 'none';

        fileToDataURL(file)
          .then(dataURL => loadImage(dataURL))
          .then(loadedImg => {
            state.image = loadedImg;
            state.imageNaturalWidth = loadedImg.naturalWidth;
            state.imageNaturalHeight = loadedImg.naturalHeight;
            img.src = loadedImg.src;
            img.style.display = 'block';
            placeholder.style.display = 'none';

            // Reset transform
            state.scale = 1;
            state.rotation = 0;
            state.flipX = false;
            state.flipY = false;
            state.offsetX = 0;
            state.offsetY = 0;

            // Fit to container after layout
            requestAnimationFrame(() => {
              fitImageToContainer();
              loading.style.display = 'none';
              notifyChange();
            });
          })
          .catch(err => {
            console.error(err);
            loading.style.display = 'none';
            placeholder.style.display = 'flex';
            alert('Failed to load image');
          });
      }

      function notifyChange() {
        if (onChange) {
          onChange({
            x: state.offsetX,
            y: state.offsetY,
            scale: state.scale,
            rotation: state.rotation,
            flipX: state.flipX,
            flipY: state.flipY,
          });
        }
      }

      function getCroppedCanvas() {
        if (!state.image) return null;

        const previewRect = preview.getBoundingClientRect();
        const containerWidth = previewRect.width;
        const containerHeight = previewRect.height;

        // Calculate the crop area in image coordinates
        const canvasRect = canvas.getBoundingClientRect();

        // Create output canvas with target aspect ratio
        const outputSize = 1024; // Base size for output
        let outputWidth, outputHeight;

        if (targetRatio >= 1) {
          outputWidth = outputSize;
          outputHeight = outputSize / targetRatio;
        } else {
          outputWidth = outputSize * targetRatio;
          outputHeight = outputSize;
        }

        const outputCanvas = document.createElement('canvas');
        outputCanvas.width = Math.round(outputWidth);
        outputCanvas.height = Math.round(outputHeight);
        const ctx = outputCanvas.getContext('2d');

        // Calculate source rectangle on the image
        const imgWidth = state.imageNaturalWidth * state.scale;
        const imgHeight = state.imageNaturalHeight * state.scale;

        // Center of image in canvas coordinates
        const centerX = canvasRect.width / 2 + state.offsetX;
        const centerY = canvasRect.height / 2 + state.offsetY;

        // Convert to image coordinates (accounting for rotation/flip)
        let srcX, srcY, srcW, srcH;

        // The crop window in canvas coordinates
        const cropLeft = (canvasRect.width - containerWidth) / 2;
        const cropTop = (canvasRect.height - containerHeight) / 2;

        // Map crop area to image coordinates
        const scaleX = state.imageNaturalWidth / imgWidth;
        const scaleY = state.imageNaturalHeight / imgHeight;

        // This is complex due to rotation - use canvas drawImage with transform
        ctx.save();
        ctx.translate(outputCanvas.width / 2, outputCanvas.height / 2);
        ctx.rotate((state.rotation * Math.PI) / 180);
        if (state.flipX) ctx.scale(-1, 1);
        if (state.flipY) ctx.scale(1, -1);

        // Calculate the portion of the image that maps to the crop area
        const cropScale = Math.min(
          outputCanvas.width / containerWidth,
          outputCanvas.height / containerHeight
        );

        const drawWidth = state.imageNaturalWidth * cropScale;
        const drawHeight = state.imageNaturalHeight * cropScale;

        ctx.drawImage(
          state.image,
          -drawWidth / 2,
          -drawHeight / 2,
          drawWidth,
          drawHeight
        );
        ctx.restore();

        return outputCanvas;
      }

      function cropAndDownload() {
        const cropCanvas = getCroppedCanvas();
        if (!cropCanvas) return;

        cropCanvas.toBlob(blob => {
          if (onCrop) onCrop(blob);

          // Also trigger download
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `cropped-${Date.now()}.png`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
        }, 'image/png');
      }

      function resetTransform() {
        state.scale = 1;
        state.rotation = 0;
        state.flipX = false;
        state.flipY = false;
        state.offsetX = 0;
        state.offsetY = 0;
        fitImageToContainer();
        updateZoomDisplay();
        notifyChange();
      }

      /* ── Event Handlers ────────────────────────────────── */
      function onPointerDown(e) {
        if (!state.image) return;

        const clientX = e.clientX || (e.touches && e.touches[0].clientX);
        const clientY = e.clientY || (e.touches && e.touches[0].clientY);

        // Check if clicking on a handle
        const handle = e.target.closest('.cradle-cropper__handle');
        if (handle) {
          state.isResizing = true;
          state.resizeHandle = handle.dataset.handle;
          state.dragStart = { x: clientX, y: clientY };
          e.preventDefault();
          return;
        }

        // Pan drag
        state.isDragging = true;
        state.dragStart = { x: clientX, y: clientY };
        preview.style.cursor = 'grabbing';
        e.preventDefault();
      }

      function onPointerMove(e) {
        if (!state.image) return;

        const clientX = e.clientX || (e.touches && e.touches[0].clientX);
        const clientY = e.clientY || (e.touches && e.touches[0].clientY);

        if (!clientX && !clientY) return;

        const dx = clientX - state.dragStart.x;
        const dy = clientY - state.dragStart.y;

        if (state.isDragging) {
          state.offsetX += dx;
          state.offsetY += dy;
          clampOffsets();
          updateTransform();
          state.dragStart = { x: clientX, y: clientY };
          notifyChange();
        } else if (state.isResizing) {
          // Handle-based resize (zoom towards handle)
          const zoomFactor = 1 + dx / 200;
          state.scale = clamp(state.scale * zoomFactor, 0.1, 5);
          clampOffsets();
          updateTransform();
          updateZoomDisplay();
          state.dragStart = { x: clientX, y: clientY };
          notifyChange();
        }
      }

      function onPointerUp() {
        if (state.isDragging || state.isResizing) {
          state.isDragging = false;
          state.isResizing = false;
          state.resizeHandle = null;
          preview.style.cursor = '';
          notifyChange();
        }
      }

      function onWheel(e) {
        if (!state.image) return;
        e.preventDefault();

        const zoomSpeed = 0.001;
        const delta = e.deltaY > 0 ? -1 : 1;
        const newScale = clamp(state.scale * (1 + delta * zoomSpeed * Math.abs(e.deltaY)), 0.1, 5);
        state.scale = newScale;
        clampOffsets();
        updateTransform();
        updateZoomDisplay();
        notifyChange();
      }

      function onDoubleClick() {
        fitImageToContainer();
        updateZoomDisplay();
        notifyChange();
      }

      function onKeyDown(e) {
        if (!state.image) return;

        switch (e.key.toLowerCase()) {
          case 'q':
            e.preventDefault();
            state.rotation = (state.rotation - 90 + 360) % 360;
            updateTransform();
            notifyChange();
            break;
          case 'e':
            e.preventDefault();
            state.rotation = (state.rotation + 90) % 360;
            updateTransform();
            notifyChange();
            break;
          case 'h':
            e.preventDefault();
            state.flipX = !state.flipX;
            updateTransform();
            notifyChange();
            break;
          case 'v':
            e.preventDefault();
            state.flipY = !state.flipY;
            updateTransform();
            notifyChange();
            break;
          case 'r':
            e.preventDefault();
            resetTransform();
            break;
          case 'enter':
          case ' ':
            e.preventDefault();
            cropAndDownload();
            break;
          case '=':
          case '+':
            e.preventDefault();
            state.scale = clamp(state.scale * 1.1, 0.1, 5);
            clampOffsets();
            updateTransform();
            updateZoomDisplay();
            notifyChange();
            break;
          case '-':
          case '_':
            e.preventDefault();
            state.scale = clamp(state.scale / 1.1, 0.1, 5);
            clampOffsets();
            updateTransform();
            updateZoomDisplay();
            notifyChange();
            break;
        }
      }

      /* ── Control Event Handlers ────────────────────────── */
      function setupControls() {
        if (!controls) return;

        // Aspect ratio select
        const ratioSelect = controls.querySelector('.cradle-cropper__ratio-select');
        ratioSelect.addEventListener('change', (e) => {
          const newRatio = e.target.value;
          if (newRatio === 'custom') {
            // Could open a modal for custom ratio
            const custom = prompt('Enter custom aspect ratio (e.g., 16:9 or 1.777):');
            if (custom) {
              const ratio = custom.includes(':')
                ? custom.split(':').reduce((a, b) => parseFloat(a) / parseFloat(b))
                : parseFloat(custom);
              if (!isNaN(ratio) && ratio > 0) {
                // Would need to re-create component for custom ratio
                console.log('Custom ratio:', ratio);
              }
            }
            e.target.value = aspectRatio; // Reset
          }
        });

        // Toolbar buttons
        controls.querySelectorAll('[data-action]').forEach(btn => {
          btn.addEventListener('click', () => {
            const action = btn.dataset.action;
            switch (action) {
              case 'rotate-left':
                state.rotation = (state.rotation - 90 + 360) % 360;
                updateTransform();
                notifyChange();
                break;
              case 'rotate-right':
                state.rotation = (state.rotation + 90) % 360;
                updateTransform();
                notifyChange();
                break;
              case 'flip-h':
                state.flipX = !state.flipX;
                updateTransform();
                notifyChange();
                break;
              case 'flip-v':
                state.flipY = !state.flipY;
                updateTransform();
                notifyChange();
                break;
              case 'reset':
                resetTransform();
                break;
              case 'crop':
                cropAndDownload();
                break;
            }
          });
        });

        // Zoom slider
        const zoomInput = controls.querySelector('.cradle-cropper__zoom-input');
        zoomInput.addEventListener('input', (e) => {
          state.scale = parseFloat(e.target.value);
          clampOffsets();
          updateTransform();
          updateZoomDisplay();
          notifyChange();
        });

        // File input trigger
        const uploadBtn = createElement(`
          <button class="cradle-cropper__btn" aria-label="Upload image" title="Upload image (U)">${ICONS.upload}</button>
        `);
        const toolbar = controls.querySelector('.cradle-cropper__toolbar');
        toolbar.insertBefore(uploadBtn, toolbar.firstChild);
        uploadBtn.addEventListener('click', () => fileInput.click());

        fileInput.addEventListener('change', (e) => {
          if (e.target.files[0]) {
            loadImageFile(e.target.files[0]);
            e.target.value = '';
          }
        });
      }

      /* ── Drag & Drop ───────────────────────────────────── */
      function setupDragDrop() {
        ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
          preview.addEventListener(eventName, e => {
            e.preventDefault();
            e.stopPropagation();
          }, false);
        });

        ['dragenter', 'dragover'].forEach(eventName => {
          preview.addEventListener(eventName, () => {
            preview.classList.add('cradle-cropper--drag-over');
          }, false);
        });

        ['dragleave', 'drop'].forEach(eventName => {
          preview.addEventListener(eventName, () => {
            preview.classList.remove('cradle-cropper--drag-over');
          }, false);
        });

        preview.addEventListener('drop', (e) => {
          const file = e.dataTransfer.files[0];
          if (file) loadImageFile(file);
        }, false);
      }

      /* ── Click to upload ───────────────────────────────── */
      preview.addEventListener('click', (e) => {
        if (e.target === placeholder || e.target.closest('.cradle-cropper__placeholder')) {
          fileInput.click();
        }
      });

      /* ── Event Listeners ───────────────────────────────── */
      preview.addEventListener('pointerdown', onPointerDown);
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      preview.addEventListener('wheel', onWheel, { passive: false });
      preview.addEventListener('dblclick', onDoubleClick);
      container.addEventListener('keydown', onKeyDown);
      container.setAttribute('tabindex', '0');

      setupControls();
      setupDragDrop();

      /* ── Initial image ─────────────────────────────────── */
      if (initialImage) {
        if (initialImage instanceof File || initialImage instanceof Blob) {
          loadImageFile(initialImage);
        } else if (typeof initialImage === 'string') {
          loading.style.display = 'flex';
          placeholder.style.display = 'none';
          loadImage(initialImage)
            .then(loadedImg => {
              state.image = loadedImg;
              state.imageNaturalWidth = loadedImg.naturalWidth;
              state.imageNaturalHeight = loadedImg.naturalHeight;
              img.src = loadedImg.src;
              img.style.display = 'block';
              placeholder.style.display = 'none';

              state.scale = 1;
              state.rotation = 0;
              state.flipX = false;
              state.flipY = false;
              state.offsetX = 0;
              state.offsetY = 0;

              requestAnimationFrame(() => {
                fitImageToContainer();
                loading.style.display = 'none';
                notifyChange();
              });
            })
            .catch(() => {
              loading.style.display = 'none';
              placeholder.style.display = 'flex';
            });
        }
      }

      /* ── Public API ────────────────────────────────────── */
      const api = {
        element: container,
        loadImage: loadImageFile,
        crop: cropAndDownload,
        reset: resetTransform,
        getState: () => ({ ...state }),
        setAspectRatio: (ratio) => {
          // Would require re-initialization
          console.warn('Changing aspect ratio requires re-creating the component');
        },
        destroy: () => {
          preview.removeEventListener('pointerdown', onPointerDown);
          window.removeEventListener('pointermove', onPointerMove);
          window.removeEventListener('pointerup', onPointerUp);
          preview.removeEventListener('wheel', onWheel);
          preview.removeEventListener('dblclick', onDoubleClick);
          container.removeEventListener('keydown', onKeyDown);
        },
      };

      CradleImageCropper._instances.set(container, api);
      return container;
    },

    /**
     * Upgrade elements with [data-cradle-cropper] attribute
     */
    upgradeAll() {
      injectStyles();
      document.querySelectorAll('[data-cradle-cropper]').forEach(el => {
        if (el.dataset.cradleCropperInit) return;
        el.dataset.cradleCropperInit = 'true';

        const aspectRatio = el.dataset.aspectRatio || 'square';
        const onCrop = el.dataset.onCrop ? window[el.dataset.onCrop] : null;
        const onChange = el.dataset.onChange ? window[el.dataset.onChange] : null;
        const showControls = el.dataset.showControls !== 'false';

        const cropper = CradleImageCropper.create({
          aspectRatio,
          onCrop,
          onChange,
          showControls,
        });

        el.appendChild(cropper);
      });
    },
  };

  /* Auto-upgrade on ready */
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => CradleImageCropper.upgradeAll());
  } else {
    CradleImageCropper.upgradeAll();
  }

  /* Expose globally */
  global.CradleImageCropper = CradleImageCropper;

})(window);