(function () {
  "use strict";

  var BOOK = {
    id: "employment-boundary",
    title: "用工的边界",
    subtitle: "从招人到离职的二十九道合规断点",
    pageCount: 218
  };

  var ZOOM_MIN = 1;
  var ZOOM_MAX = 3;
  var ZOOM_STEP = 0.25;
  var PAGE_RATIO = 1654 / 2339;
  var PAGE_UNLOAD_DISTANCE = 12;

  var $ = function (selector) { return document.querySelector(selector); };
  var refs = {
    homeBtn: $("#homeBtn"),
    tocBtn: $("#tocBtn"),
    searchBtn: $("#searchBtn"),
    searchBtn2: $("#searchBtn2"),
    shareBtn: $("#shareBtn"),
    fullscreenBtn: $("#fullscreenBtn"),
    moreBtnTop: $("#moreBtnTop"),
    homeTopBtn: $("#homeTopBtn"),
    moreBtn: $("#moreBtn"),
    stage: $("#stage"),
    bookViewport: $("#bookViewport"),
    book: $("#book"),
    zoomView: $("#zoomView"),
    zoomFrame: $("#zoomFrame"),
    zoomImage: $("#zoomImage"),
    zoomPercent: $("#zoomPercent"),
    zoomExitBtn: $("#zoomExitBtn"),
    coverView: $("#coverView"),
    coverPanel: $("#coverPanel"),
    coverImage: $("#coverImage"),
    tocBookmark: $("#tocBookmark"),
    edgePrev: $("#edgePrev"),
    edgeNext: $("#edgeNext"),
    hint: $("#hint"),
    zoomOutBtn: $("#zoomOutBtn"),
    zoomInBtn: $("#zoomInBtn"),
    zoomResetBtn: $("#zoomResetBtn"),
    pageInput: $("#pageInput"),
    pageTotal: $("#pageTotal"),
    progress: $("#progress"),
    sliderBubble: $("#sliderBubble"),
    prevBtn: $("#prevBtn"),
    nextBtn: $("#nextBtn"),
    playBtn: $("#playBtn"),
    soundBtn: $("#soundBtn"),
    modeBtn: $("#modeBtn"),
    panel: $("#panel"),
    panelBackdrop: $("#panelBackdrop"),
    panelKicker: $("#panelKicker"),
    panelTitle: $("#panelTitle"),
    panelBody: $("#panelBody"),
    panelClose: $("#panelClose"),
    menuBackdrop: $("#menuBackdrop"),
    menuSheet: $("#menuSheet"),
    modalRoot: $("#modalRoot"),
    modalBackdrop: $("#modalBackdrop"),
    modalCard: $("#modalCard"),
    loadingScreen: $("#loadingScreen"),
    loadingText: $("#loadingText"),
    toast: $("#toast")
  };

  var state = {
    pageFlip: null,
    pageEls: [],
    currentPage: 0,
    focusPage: null,
    coverActive: false,
    coverAnimating: false,
    mobileLayout: false,
    mobileCrops: null,
    pageLinks: null,
    viewMode: "double",
    zoom: 1,
    panX: 0,
    panY: 0,
    zoomViewActive: false,
    soundOn: true,
    autoTimer: null,
    hasInteracted: false,
    loadedPages: new Set(),
    searchData: null,
    searchQuery: "",
    searchTerms: [],
    highlightPage: null,
    highlightEls: [],
    tocData: null,
    panelKind: null,
    menuOpen: false,
    clickTimer: null,
    lastTapTime: 0,
    lastTapX: 0,
    lastTapY: 0,
    tapTimer: null,
    tapMoved: false,
    wheelAccumulator: 0,
    wheelLock: false,
    wheelResetTimer: null,
    touchStart: null,
    lastViewportWidth: window.innerWidth,
    lastViewportHeight: window.innerHeight,
    toastTimer: null,
    pinchStartDistance: 0,
    pinchStartZoom: 1,
    touchStartPan: null,
    mouseStartPan: null,
    resizeTimer: null
  };

  var store = {
    get: function (key, fallback) {
      try {
        var value = window.localStorage.getItem(key);
        return value === null ? fallback : value;
      } catch (error) {
        return fallback;
      }
    },
    set: function (key, value) {
      try { window.localStorage.setItem(key, String(value)); } catch (error) {}
    }
  };

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function padPage(number) {
    return String(number).padStart(3, "0");
  }

  function pagePath(number) {
    var folder = state.mobileLayout ? "pages-mobile" : "pages";
    return folder + "/page-" + padPage(number) + ".webp";
  }

  function thumbPath(number) {
    var folder = state.mobileLayout ? "thumbs-mobile" : "thumbs";
    return folder + "/page-" + padPage(number) + ".webp";
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function escapeRegExp(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function normalizeText(value) {
    return String(value).replace(/[\s\u00a0\u3000\u200b]+/g, "").toLowerCase();
  }

  function showToast(message, duration) {
    if (!refs.toast) return;
    window.clearTimeout(state.toastTimer);
    refs.toast.textContent = message;
    refs.toast.classList.add("show");
    state.toastTimer = window.setTimeout(function () {
      refs.toast.classList.remove("show");
    }, duration || 1900);
  }

  function setLoadingText(message) {
    if (refs.loadingText) refs.loadingText.textContent = message;
  }

  function hideLoading() {
    if (!refs.loadingScreen) return;
    refs.loadingScreen.classList.add("hide");
  }

  function canUseCoverOverlay() {
    return state.viewMode === "double" && !state.mobileLayout;
  }

  function syncCoverLayout() {
    if (!state.pageFlip || !refs.coverPanel) return;
    var rect = state.pageFlip.getBoundsRect();
    refs.coverPanel.style.width = Math.round(rect.pageWidth) + "px";
    refs.coverPanel.style.height = Math.round(rect.height) + "px";
  }

  function showCover(animate) {
    if (!canUseCoverOverlay()) return false;
    resetZoomForNavigation();
    state.coverActive = true;
    state.coverAnimating = false;
    state.focusPage = 0;
    if (refs.coverImage) refs.coverImage.src = "pages-mobile/page-001.webp";
    if (state.pageFlip) {
      try { state.pageFlip.turnToPage(1); } catch (error) {}
      refs.book.classList.add("cover-behind");
    }
    syncCoverLayout();
    refs.coverView.classList.remove("opening");
    if (animate) {
      refs.coverView.classList.add("closing");
      refs.coverView.classList.add("active");
      refs.coverView.setAttribute("aria-hidden", "false");
      window.requestAnimationFrame(function () {
        window.requestAnimationFrame(function () {
          refs.coverView.classList.remove("closing");
        });
      });
    } else {
      refs.coverView.classList.remove("closing");
      refs.coverView.classList.add("active");
      refs.coverView.setAttribute("aria-hidden", "false");
    }
    updateUI();
    renderPageLinks();
    return true;
  }

  function openCover() {
    if (!state.coverActive || state.coverAnimating) return;
    resetZoomForNavigation();
    state.coverAnimating = true;
    playFlipSound();
    if (state.pageFlip) {
      try { state.pageFlip.turnToPage(1); } catch (error) {}
    }
    refs.coverView.classList.add("opening");
    refs.book.classList.remove("cover-behind");
    window.setTimeout(function () {
      if (!state.coverAnimating) return;
      refs.coverView.classList.remove("active", "opening", "closing");
      refs.coverView.setAttribute("aria-hidden", "true");
      state.coverActive = false;
      state.coverAnimating = false;
      state.focusPage = null;
      state.currentPage = 1;
      updateUI();
      renderPageLinks();
    }, 760);
  }

  function hideCoverInstant() {
    if (!state.coverActive && !state.coverAnimating) return;
    refs.coverView.classList.remove("active", "opening", "closing");
    refs.coverView.setAttribute("aria-hidden", "true");
    refs.book.classList.remove("cover-behind");
    state.coverActive = false;
    state.coverAnimating = false;
  }

  function buildPageElements() {
    refs.book.innerHTML = "";
    state.pageEls = [];
    state.loadedPages.clear();
    state.highlightEls = [];
    for (var i = 1; i <= BOOK.pageCount; i += 1) {
      var page = document.createElement("div");
      page.className = "page";
      page.dataset.page = String(i);

      var spinner = document.createElement("span");
      spinner.className = "page-spinner";
      spinner.setAttribute("aria-hidden", "true");

      var thumb = document.createElement("img");
      thumb.className = "page-thumb";
      thumb.alt = "";
      thumb.decoding = "async";
      thumb.draggable = false;

      var image = document.createElement("img");
      image.className = "page-img";
      image.alt = "第 " + i + " 页";
      image.decoding = "async";
      image.draggable = false;

      page.appendChild(spinner);
      page.appendChild(thumb);
      page.appendChild(image);
      refs.book.appendChild(page);
      state.pageEls.push(page);
    }
  }

  function loadThumb(index) {
    if (index < 0 || index >= BOOK.pageCount) return;
    var page = state.pageEls[index];
    if (!page || page.dataset.thumbLoaded === "1") return;
    page.dataset.thumbLoaded = "1";
    var url = thumbPath(index + 1);
    var thumb = page.querySelector(".page-thumb");
    if (thumb) thumb.src = url;
    var preload = new Image();
    preload.src = url;
  }

  function loadPage(index) {
    if (index < 0 || index >= BOOK.pageCount) return Promise.resolve();
    var page = state.pageEls[index];
    if (!page) return Promise.resolve();
    var image = page.querySelector(".page-img");
    if (!image) return Promise.resolve();
    loadThumb(index);
    if (image.dataset.loaded === "1") return Promise.resolve();
    if (image.dataset.loading === "1" && image._loadPromise) return image._loadPromise;

    image.dataset.loading = "1";
    image.setAttribute("fetchpriority", index === displayPageIndex() ? "high" : "low");
    image._loadPromise = new Promise(function (resolve) {
      image.onload = function () {
        image.dataset.loaded = "1";
        image.dataset.loading = "";
        page.classList.add("is-loaded");
        resolve();
      };
      image.onerror = function () {
        image.dataset.loading = "";
        resolve();
      };
      image.src = pagePath(index + 1);
    });
    return image._loadPromise;
  }

  function unloadPage(index) {
    var page = state.pageEls[index];
    if (!page) return;
    var image = page.querySelector(".page-img");
    if (!image || image.dataset.loaded !== "1") return;
    image.removeAttribute("src");
    image.dataset.loaded = "";
    image._loadPromise = null;
    page.classList.remove("is-loaded");
    state.loadedPages.delete(index);
  }

  function preloadAround(index) {
    loadThumb(index);
    loadPage(index).then(function () {
      state.loadedPages.add(index);
      if (index + 1 < BOOK.pageCount) {
        loadThumb(index + 1);
        loadPage(index + 1).then(function () {
          state.loadedPages.add(index + 1);
        });
      }
    });

    state.loadedPages.forEach(function (loadedIndex) {
      if (Math.abs(loadedIndex - index) > PAGE_UNLOAD_DISTANCE) unloadPage(loadedIndex);
    });
  }

  function createPageFlip(startPage) {
    if (state.pageFlip) {
      try { state.pageFlip.destroy(); } catch (error) {}
      state.pageFlip = null;
    }

    refs.book.className = "book";
    refs.book.removeAttribute("style");
    if (refs.book.parentNode !== refs.bookViewport) {
      refs.bookViewport.appendChild(refs.book);
    }

    buildPageElements();

    var single = state.viewMode === "single";
    var useCover = canUseCoverOverlay() && startPage === 0;
    var flipStart = useCover ? 1 : startPage;
    var loadingFinished = false;
    function finishLoading() {
      if (loadingFinished) return;
      loadingFinished = true;
      hideLoading();
    }
    refs.bookViewport.style.maxWidth = single ? "800px" : "";
    if (single) {
      refs.book.style.maxWidth = "";
    }
    var singleMinWidth = Math.min(420, Math.max(240, Math.floor(window.innerWidth / 2) + 20));
    var settings = {
      width: 620,
      height: Math.round(620 / PAGE_RATIO),
      size: "stretch",
      minWidth: single ? singleMinWidth : 280,
      maxWidth: single ? 760 : 700,
      minHeight: 400,
      maxHeight: 1000,
      showCover: true,
      usePortrait: single,
      mobileScrollSupport: false,
      drawShadow: true,
      maxShadowOpacity: 0.26,
      flippingTime: state.mobileLayout ? 480 : 720,
      showPageCorners: !state.mobileLayout,
      swipeDistance: state.mobileLayout ? 24 : 22,
      useMouseEvents: !state.mobileLayout,
      disableFlipByClick: true,
      autoSize: true,
      startPage: flipStart
    };

    state.coverActive = useCover;
    state.coverAnimating = false;
    state.focusPage = startPage;
    state.pageFlip = new window.St.PageFlip(refs.book, settings);
    window.__pageFlip = state.pageFlip;
    state.pageFlip.loadFromHTML(state.pageEls);
    state.pageFlip.on("flip", onFlip);
    state.pageFlip.on("changeState", function () {});
    state.pageFlip.on("init", function () {
      state.currentPage = state.pageFlip.getCurrentPageIndex();
      state.focusPage = startPage;
      updateUI();
      renderPageLinks();
    });

    state.currentPage = flipStart;
    refs.book.classList.toggle("cover-behind", useCover);
    refs.coverView.classList.toggle("active", useCover);
    refs.coverView.setAttribute("aria-hidden", useCover ? "false" : "true");
    if (useCover) {
      refs.coverImage.src = "pages-mobile/page-001.webp";
      syncCoverLayout();
    }
    preloadAround(flipStart);
    loadPage(flipStart).then(finishLoading);
    window.setTimeout(finishLoading, 1400);
  }

  function onFlip(event) {
    var nextPage = typeof event.data === "number" ? event.data : state.pageFlip.getCurrentPageIndex();
    if (state.coverActive || state.coverAnimating) {
      state.currentPage = Math.max(1, nextPage);
      updateUI();
      renderPageLinks();
      return;
    }
    var focus = state.focusPage;
    if (focus !== null && (focus === nextPage || (state.viewMode === "double" && focus === nextPage + 1))) {
      state.currentPage = nextPage;
      updateUI();
      if (state.highlightPage === focus) window.setTimeout(function () { renderHighlightsForPage(focus); }, 90);
      return;
    }
    state.focusPage = null;
    if (nextPage === state.currentPage) {
      if (state.highlightPage === nextPage) renderHighlightsForPage(nextPage);
      return;
    }

    state.currentPage = nextPage;
    playFlipSound();
    preloadAround(nextPage);
    updateUI();
    renderPageLinks();

    var targetHighlight = state.highlightPage;
    var highlightVisible = targetHighlight === nextPage || (state.viewMode === "double" && targetHighlight === nextPage + 1);
    if (highlightVisible) {
      window.setTimeout(function () { renderHighlightsForPage(targetHighlight); }, 90);
    } else {
      clearHighlights();
      state.highlightPage = null;
    }
  }

  function playFlipSound() {
    if (!state.soundOn || !state.hasInteracted) return;
    if (!playFlipSound.audio) {
      playFlipSound.audio = new Audio("assets/page-flip.mp3");
      playFlipSound.audio.preload = "auto";
      playFlipSound.audio.volume = 0.45;
    }
    try {
      playFlipSound.audio.currentTime = 0;
      var promise = playFlipSound.audio.play();
      if (promise && promise.catch) promise.catch(function () {});
    } catch (error) {}
  }

  function updateProgressFill() {
    var displayIndex = state.focusPage !== null ? state.focusPage : state.currentPage;
    var percent = (displayIndex / (BOOK.pageCount - 1)) * 100;
    refs.progress.style.setProperty("--fill", percent.toFixed(3) + "%");
  }

  function updateSliderBubble(pageNumber) {
    var percent = ((pageNumber - 1) / (BOOK.pageCount - 1)) * 100;
    refs.sliderBubble.style.left = percent.toFixed(3) + "%";
    refs.sliderBubble.textContent = String(pageNumber);
  }

  function updateHash() {
    var displayIndex = state.focusPage !== null ? state.focusPage : state.currentPage;
    var hash = "#page=" + (displayIndex + 1);
    if (window.location.hash !== hash) {
      try { window.history.replaceState(null, "", hash); } catch (error) {}
    }
  }

  function displayPageIndex() {
    return state.focusPage !== null ? state.focusPage : state.currentPage;
  }

  function atLastView() {
    if (state.viewMode === "double") return state.currentPage >= BOOK.pageCount - 2;
    return displayPageIndex() >= BOOK.pageCount - 1;
  }

  function updateUI() {
    var displayPage = displayPageIndex() + 1;
    refs.pageInput.value = String(displayPage);
    refs.progress.value = String(displayPage);
    updateProgressFill();
    updateSliderBubble(displayPage);
    refs.pageTotal.textContent = String(BOOK.pageCount);
    var edgeIndex = displayPageIndex();
    refs.edgePrev.disabled = edgeIndex <= 0;
    refs.edgeNext.disabled = atLastView();
    refs.prevBtn.disabled = edgeIndex <= 0;
    refs.nextBtn.disabled = atLastView();
    refs.zoomResetBtn.textContent = Math.round(state.zoom * 100) + "%";
    updateHash();
    var currentIndex = state.focusPage !== null ? state.focusPage : state.currentPage;
    state.pageEls.forEach(function (page, index) {
      if (index === currentIndex) page.classList.add("is-current");
      else page.classList.remove("is-current");
    });
    markPanelActive();
  }

  function goToPage(index, options) {
    var opts = options || {};
    var target = clamp(Number(index) || 0, 0, BOOK.pageCount - 1);
    var previousPage = state.currentPage;
    if (!state.pageFlip) return;
    resetZoomForNavigation();
    if (target === 0 && canUseCoverOverlay()) {
      showCover(false);
      return;
    }
    if (state.coverActive) hideCoverInstant();
    state.focusPage = target;
    loadThumb(target);
    loadThumb(target + 1);

    if (opts.highlight !== undefined && opts.highlight !== null) {
      state.highlightPage = opts.highlight;
    } else {
      state.highlightPage = null;
      clearHighlights();
    }

    if (target === state.currentPage) {
      updateUI();
      if (state.highlightPage === target) renderHighlightsForPage(target);
      return;
    }

    animateMobilePageTurn(target);
    try {
      if (opts.animate && Math.abs(target - state.currentPage) <= 2) {
        state.pageFlip.flip(target);
      } else {
        state.pageFlip.turnToPage(target);
      }
    } catch (error) {
      try { state.pageFlip.turnToPage(target); } catch (error2) {}
    }

    state.currentPage = target;
    updateUI();
    renderPageLinks();
    if (target !== previousPage) playFlipSound();
    preloadAround(target);
    store.set("flipbook-" + BOOK.id + "-page", target + 1);

    if (state.highlightPage === target) {
      window.setTimeout(function () { renderHighlightsForPage(target); }, 90);
    }
  }

  function animateMobilePageTurn(target) {
    if (!state.mobileLayout || state.viewMode !== "single") return;
    if (Math.abs(target - state.currentPage) !== 1) return;
    var className = target > state.currentPage ? "page-turn-next" : "page-turn-prev";
    refs.book.classList.remove("page-turn-next", "page-turn-prev");
    void refs.book.offsetWidth;
    refs.book.classList.add(className);
    window.setTimeout(function () {
      refs.book.classList.remove(className);
    }, 260);
  }

  function nextPage(manual) {
    if (manual) state.hasInteracted = true;
    if (!state.pageFlip) return;
    if (state.coverActive) {
      openCover();
      return;
    }
    if (atLastView()) {
      if (manual) showToast("已经是最后一页");
      return;
    }
    resetZoomForNavigation();
    if (state.viewMode === "single") {
      goToPage(state.currentPage + 1);
      return;
    }
    state.pageFlip.flipNext();
  }

  function prevPage(manual) {
    if (manual) state.hasInteracted = true;
    if (!state.pageFlip) return;
    if (state.coverActive) {
      if (manual) showToast("已经是第一页");
      return;
    }
    var displayIndex = displayPageIndex();
    if (displayIndex <= 0) {
      if (manual) showToast("已经是第一页");
      return;
    }
    resetZoomForNavigation();
    if (canUseCoverOverlay() && state.currentPage === 1) {
      showCover(true);
      return;
    }
    if (state.viewMode === "single") {
      goToPage(state.currentPage - 1);
      return;
    }
    if (state.currentPage <= 1) {
      goToPage(0);
      return;
    }
    var rect = state.pageFlip.getBoundsRect();
    var controller = state.pageFlip.getFlipController();
    try {
      controller.flip({ x: rect.left + 10, y: rect.top + 1 });
    } catch (error) {
      state.pageFlip.flipPrev();
    }
  }

  function handleMobileTap(clientX) {
    if (state.zoom > 1 || state.zoomViewActive) return;
    var rect = refs.stage.getBoundingClientRect();
    var x = clientX - rect.left;
    if (state.coverActive) {
      if (x > rect.width * 0.35) openCover();
      else showToast("已经是第一页");
      return;
    }
    if (x < rect.width * 0.3) prevPage(true);
    else nextPage(true);
  }

  function homePage() {
    goToPage(0);
  }

  function resetZoomForNavigation() {
    if (state.zoomViewActive) closeZoomOverlay();
    else if (state.zoom > 1) setZoom(1);
  }

  function zoomFrameMetrics() {
    var frame = refs.zoomFrame.getBoundingClientRect();
    var ratio = PAGE_RATIO;
    if (refs.zoomImage && refs.zoomImage.naturalWidth && refs.zoomImage.naturalHeight) {
      ratio = refs.zoomImage.naturalWidth / refs.zoomImage.naturalHeight;
    }
    var baseW = Math.min(frame.width, frame.height * ratio);
    return {
      width: frame.width,
      height: frame.height,
      baseW: baseW,
      baseH: baseW / ratio
    };
  }

  function applyZoomTransform() {
    var transform = "translate3d(" + state.panX.toFixed(2) + "px," + state.panY.toFixed(2) + "px,0) scale(" + state.zoom.toFixed(4) + ")";
    if (state.zoomViewActive) {
      refs.zoomImage.style.transform = transform;
      refs.zoomPercent.textContent = Math.round(state.zoom * 100) + "%";
    } else {
      refs.book.style.transform = transform;
    }
    refs.zoomResetBtn.textContent = Math.round(state.zoom * 100) + "%";
    if (state.zoom > 1) refs.stage.classList.add("zoomed");
    else refs.stage.classList.remove("zoomed");
  }

  function clampPan() {
    var maxX = 0;
    var maxY = 0;
    if (state.zoomViewActive) {
      var metrics = zoomFrameMetrics();
      maxX = Math.max(0, (metrics.baseW * state.zoom - metrics.width) / 2);
      maxY = Math.max(0, (metrics.baseH * state.zoom - metrics.height) / 2);
    } else {
      var viewport = refs.bookViewport.getBoundingClientRect();
      var bookWidth = refs.book.offsetWidth || viewport.width;
      var bookHeight = refs.book.offsetHeight || viewport.height;
      maxX = Math.max(0, (bookWidth * state.zoom - viewport.width) / 2);
      maxY = Math.max(0, (bookHeight * state.zoom - viewport.height) / 2);
    }
    state.panX = clamp(state.panX, -maxX, maxX);
    state.panY = clamp(state.panY, -maxY, maxY);
  }

  function closeZoomOverlay() {
    if (!state.zoomViewActive) return;
    state.zoomViewActive = false;
    state.zoom = 1;
    state.panX = 0;
    state.panY = 0;
    refs.zoomView.classList.remove("active");
    refs.zoomView.setAttribute("aria-hidden", "true");
    refs.zoomFrame.classList.remove("dragging");
    refs.zoomImage.style.transform = "";
    refs.zoomPercent.textContent = "100%";
    refs.book.style.transform = "";
    refs.stage.classList.remove("zoomed");
    refs.zoomResetBtn.textContent = "100%";
  }

  function openZoomOverlay(value) {
    if (!state.mobileLayout) return false;
    var index = displayPageIndex();
    var source = pagePath(index + 1);
    refs.zoomImage.src = source;
    refs.zoomImage.alt = "第 " + (index + 1) + " 页";
    state.zoomViewActive = true;
    state.zoom = 1;
    state.panX = 0;
    state.panY = 0;
    refs.zoomView.classList.add("active");
    refs.zoomView.setAttribute("aria-hidden", "false");
    refs.stage.classList.add("zoomed");
    applyZoomTransform();
    if (value && value > 1) setZoom(value);
    return true;
  }

  function setZoom(value, focalPoint) {
    var nextZoom = clamp(value, ZOOM_MIN, ZOOM_MAX);
    var previousZoom = state.zoom;
    if (state.mobileLayout && !state.zoomViewActive && nextZoom > 1) {
      openZoomOverlay(nextZoom);
      return;
    }
    if (Math.abs(nextZoom - previousZoom) < 0.001) {
      applyZoomTransform();
      return;
    }
    if (nextZoom === 1) {
      state.panX = 0;
      state.panY = 0;
    } else if (focalPoint) {
      var rect = state.zoomViewActive ? refs.zoomFrame.getBoundingClientRect() : refs.stage.getBoundingClientRect();
      var focalX = focalPoint.x - rect.left - rect.width / 2;
      var focalY = focalPoint.y - rect.top - rect.height / 2;
      var ratio = nextZoom / previousZoom;
      state.panX = focalX - (focalX - state.panX) * ratio;
      state.panY = focalY - (focalY - state.panY) * ratio;
    }
    state.zoom = nextZoom;
    clampPan();
    applyZoomTransform();
  }

  function changeZoomBy(delta) {
    if (state.mobileLayout && !state.zoomViewActive) {
      if (delta > 0) openZoomOverlay(Math.max(1.25, ZOOM_STEP + 1));
      return;
    }
    setZoom(state.zoom + delta);
    if (state.mobileLayout && state.zoomViewActive && state.zoom <= 1.001) {
      closeZoomOverlay();
    }
  }

  function resetZoom() {
    if (state.zoomViewActive) {
      closeZoomOverlay();
      return;
    }
    setZoom(1);
  }

  function toggleZoom() {
    if (state.mobileLayout) {
      if (state.zoomViewActive) closeZoomOverlay();
      else openZoomOverlay(2);
      return;
    }
    if (state.zoom > 1) setZoom(1);
    else setZoom(2);
  }

  function toggleFullscreen() {
    var doc = document;
    var root = doc.documentElement;
    if (!doc.fullscreenElement) {
      var request = root.requestFullscreen || root.webkitRequestFullscreen || root.mozRequestFullScreen;
      if (!request) {
        showToast("当前浏览器不支持全屏");
        return;
      }
      var promise = request.call(root);
      if (promise && promise.catch) promise.catch(function () {});
    } else {
      var exit = doc.exitFullscreen || doc.webkitExitFullscreen || doc.mozCancelFullScreen;
      if (exit) exit.call(doc);
    }
  }

  function setSound(on, announce) {
    state.soundOn = !!on;
    store.set("flipbook-" + BOOK.id + "-sound", state.soundOn ? "on" : "off");
    document.body.classList.toggle("is-muted", !state.soundOn);
    if (announce) showToast(state.soundOn ? "翻页音效已开启" : "翻页音效已关闭");
  }

  function stopAutoplay() {
    if (state.autoTimer) {
      window.clearInterval(state.autoTimer);
      state.autoTimer = null;
    }
    document.body.classList.remove("is-playing");
  }

  function toggleAutoplay() {
    state.hasInteracted = true;
    if (state.autoTimer) {
      stopAutoplay();
      showToast("自动翻页已停止");
      return;
    }
    state.autoTimer = window.setInterval(function () {
      if (state.currentPage >= BOOK.pageCount - 1) {
        stopAutoplay();
        showToast("已到最后一页，自动翻页结束");
        return;
      }
      nextPage(false);
    }, 5000);
    document.body.classList.add("is-playing");
    showToast("自动翻页已开启，每 5 秒翻一页");
  }

  function toggleMode() {
    resetZoomForNavigation();
    state.viewMode = state.viewMode === "single" ? "double" : "single";
    store.set("flipbook-" + BOOK.id + "-mode", state.viewMode);
    document.body.classList.toggle("mode-double", state.viewMode === "double");
    var target = displayPageIndex();
    createPageFlip(target);
    showToast(state.viewMode === "double" ? "已切换为双页阅读" : "已切换为单页阅读");
  }

  function updateModeClass() {
    document.body.classList.toggle("mode-double", state.viewMode === "double");
  }

  function openPanel(kind) {
    stopAutoplay();
    resetZoomForNavigation();
    closeMenu();
    closeModal();
    state.panelKind = kind;
    refs.panel.classList.add("open");
    refs.panelBackdrop.classList.add("show");
    refs.panel.setAttribute("aria-hidden", "false");
    refs.panelBody.scrollTop = 0;
    if (kind === "toc") renderTocPanel();
    else if (kind === "thumbs") renderThumbsPanel();
    else if (kind === "search") renderSearchPanel();
  }

  function closePanel() {
    state.panelKind = null;
    refs.panel.classList.remove("open");
    refs.panelBackdrop.classList.remove("show");
    refs.panel.setAttribute("aria-hidden", "true");
  }

  function closeMenu() {
    state.menuOpen = false;
    refs.menuSheet.classList.remove("open");
    refs.menuBackdrop.classList.remove("show");
    refs.menuSheet.setAttribute("aria-hidden", "true");
  }

  function toggleMenu() {
    if (state.menuOpen) {
      closeMenu();
      return;
    }
    stopAutoplay();
    resetZoomForNavigation();
    closePanel();
    closeModal();
    state.menuOpen = true;
    refs.menuSheet.classList.add("open");
    refs.menuBackdrop.classList.add("show");
    refs.menuSheet.setAttribute("aria-hidden", "false");
    refs.menuSheet.querySelectorAll(".menu-item").forEach(function (item) {
      var action = item.dataset.action;
      var on = false;
      if (action === "play") on = !!state.autoTimer;
      if (action === "sound") on = state.soundOn;
      item.classList.toggle("state-on", on);
    });
  }

  function markPanelActive() {
    var displayPage = (state.focusPage !== null ? state.focusPage : state.currentPage) + 1;
    if (state.panelKind === "toc") {
      var entries = refs.panelBody.querySelectorAll(".toc-entry[data-page]");
      var activeEntry = null;
      entries.forEach(function (entry) {
        entry.classList.remove("active");
        if (Number(entry.dataset.page) <= displayPage) activeEntry = entry;
      });
      if (activeEntry) activeEntry.classList.add("active");
    } else if (state.panelKind === "thumbs") {
      refs.panelBody.querySelectorAll(".thumb-item").forEach(function (item) {
        item.classList.toggle("active", Number(item.dataset.page) === displayPage);
      });
    }
  }

  function ensureToc() {
    if (state.tocData) return Promise.resolve(state.tocData);
    return fetch("data/toc.json", { cache: "force-cache" }).then(function (response) {
      if (!response.ok) throw new Error("toc");
      return response.json();
    }).then(function (data) {
      state.tocData = data;
      return data;
    });
  }

  function renderTocPanel() {
    refs.panelKicker.textContent = "全书导航";
    refs.panelTitle.textContent = "目录";
    refs.panelBody.innerHTML = "<div class=\"search-empty\">正在加载目录…</div>";
    ensureToc().then(function (data) {
      var html = "<div class=\"toc-list\">";
      data.toc.forEach(function (item) {
        if (item.kind === "entry") {
          html += tocEntryHtml(item, true);
        } else {
          html += "<div class=\"toc-part\" data-page=\"" + item.page + "\"><span class=\"part-label\">" + escapeHtml(item.label) + "</span><span class=\"part-title\">" + escapeHtml(item.title) + "</span><span class=\"part-page\">" + item.page + "</span></div>";
          item.children.forEach(function (child) {
            html += tocEntryHtml(child, false);
          });
        }
      });
      html += "</div>";
      refs.panelBody.innerHTML = html;
      refs.panelBody.querySelectorAll("[data-page]").forEach(function (element) {
        element.addEventListener("click", function () {
          var target = Number(element.dataset.page) - 1;
          closePanel();
          goToPage(target);
        });
      });
      markPanelActive();
      var active = refs.panelBody.querySelector(".toc-entry.active");
      if (active) active.scrollIntoView({ block: "center" });
    }).catch(function () {
      refs.panelBody.innerHTML = "<div class=\"search-empty\">目录加载失败，请刷新页面后重试。</div>";
    });
  }

  function tocEntryHtml(item, isEntry) {
    var label = item.num || item.label || "";
    return "<div class=\"toc-entry\" data-page=\"" + item.page + "\"><span class=\"toc-label\">" + escapeHtml(label) + "</span><span class=\"toc-title\">" + escapeHtml(item.title) + "</span><span class=\"toc-page\">" + item.page + "</span></div>";
  }

  function renderThumbsPanel() {
    refs.panelKicker.textContent = "全书预览";
    refs.panelTitle.textContent = "缩略图";
    var html = "<div class=\"thumb-grid\">";
    for (var i = 1; i <= BOOK.pageCount; i += 1) {
      html += "<button class=\"thumb-item\" type=\"button\" data-page=\"" + i + "\"><img loading=\"lazy\" src=\"" + thumbPath(i) + "\" alt=\"第 " + i + " 页\"><span>" + i + "</span></button>";
    }
    html += "</div>";
    refs.panelBody.innerHTML = html;
    refs.panelBody.querySelectorAll(".thumb-item").forEach(function (item) {
      item.addEventListener("click", function () {
        var target = Number(item.dataset.page) - 1;
        closePanel();
        goToPage(target);
      });
    });
    markPanelActive();
    var active = refs.panelBody.querySelector(".thumb-item.active");
    if (active) active.scrollIntoView({ block: "center" });
  }

  function ensureSearchIndex() {
    if (state.searchData) return Promise.resolve(state.searchData);
    return fetch("data/search-index.json", { cache: "force-cache" }).then(function (response) {
      if (!response.ok) throw new Error("search");
      return response.json();
    }).then(function (data) {
      state.searchData = data;
      return data;
    });
  }

  function ensureMobileCrops() {
    if (!state.mobileLayout || state.mobileCrops) return Promise.resolve(state.mobileCrops);
    return fetch("data/mobile-crops.json", { cache: "force-cache" }).then(function (response) {
      if (!response.ok) throw new Error("mobile-crops");
      return response.json();
    }).then(function (data) {
      state.mobileCrops = data;
      return data;
    }).catch(function () {
      state.mobileCrops = null;
      return null;
    });
  }

  function ensurePageLinks() {
    if (state.pageLinks) return Promise.resolve(state.pageLinks);
    return fetch("data/page-links.json", { cache: "force-cache" }).then(function (response) {
      if (!response.ok) throw new Error("page-links");
      return response.json();
    }).then(function (data) {
      state.pageLinks = data;
      renderPageLinks();
      return data;
    }).catch(function () {
      state.pageLinks = { links: [] };
      return state.pageLinks;
    });
  }

  function toDisplayRect(rect, pageIndex) {
    if (!state.mobileLayout || !state.mobileCrops || !state.mobileCrops.pages[pageIndex]) {
      return { x: rect.x, y: rect.y, w: rect.w, h: rect.h };
    }
    var crop = state.mobileCrops.pages[pageIndex];
    var sourceX = rect.x * crop.srcW;
    var sourceY = rect.y * crop.srcH;
    var sourceW = rect.w * crop.srcW;
    var sourceH = rect.h * crop.srcH;
    return {
      x: (crop.ox + (sourceX - crop.x0) * crop.scale) / crop.outW,
      y: (crop.oy + (sourceY - crop.y0) * crop.scale) / crop.outH,
      w: (sourceW * crop.scale) / crop.outW,
      h: (sourceH * crop.scale) / crop.outH
    };
  }

  function renderSearchPanel() {
    refs.panelKicker.textContent = "全书检索";
    refs.panelTitle.textContent = "搜索";
    refs.panelBody.innerHTML = "<div class=\"search-box\"><input id=\"searchInput\" type=\"search\" placeholder=\"输入关键词，如：加班费、工伤、解除\" autocomplete=\"off\"><svg class=\"icon search-icon\"><use href=\"#i-search\"></use></svg></div><p class=\"search-status\" id=\"searchStatus\">正在加载全书检索数据…</p><div class=\"search-results\" id=\"searchResults\"></div>";
    var input = document.getElementById("searchInput");
    var status = document.getElementById("searchStatus");
    var results = document.getElementById("searchResults");

    ensureSearchIndex().then(function () {
      if (state.panelKind !== "search") return;
      status.textContent = "全书 " + BOOK.pageCount + " 页，支持中文关键词检索。";
      if (state.searchQuery) {
        input.value = state.searchQuery;
        runSearch(state.searchQuery, status, results);
      }
    }).catch(function () {
      status.textContent = "检索数据加载失败，请刷新页面后重试。";
    });

    var searchTimer = null;
    input.addEventListener("input", function () {
      window.clearTimeout(searchTimer);
      var value = input.value;
      searchTimer = window.setTimeout(function () {
        runSearch(value, status, results);
      }, 180);
    });

    window.setTimeout(function () { input.focus(); }, 60);
  }

  function buildNormMap(text) {
    var normalized = "";
    var map = [];
    for (var i = 0; i < text.length; i += 1) {
      var char = text[i];
      if (!/[\s\u00a0\u3000\u200b]/.test(char)) {
        normalized += char.toLowerCase();
        map.push(i);
      }
    }
    return { text: normalized, map: map };
  }

  function queryTerms(query) {
    return String(query).trim().toLowerCase().split(/\s+/).map(normalizeText).filter(Boolean);
  }

  function snippetForLine(line, terms) {
    var raw = String(line);
    if (!raw) return "";
    var lower = raw.toLowerCase();
    var index = -1;
    terms.forEach(function (term) {
      var found = lower.indexOf(term);
      if (found >= 0 && (index < 0 || found < index)) index = found;
    });
    var start = index > 28 ? index - 28 : 0;
    var end = index >= 0 ? Math.min(raw.length, index + 34) : Math.min(raw.length, 72);
    var text = raw.slice(start, end);
    if (start > 0) text = "…" + text;
    if (end < raw.length) text += "…";
    return highlightSnippet(text, terms);
  }

  function highlightSnippet(text, terms) {
    if (!terms.length) return escapeHtml(text);
    var expression = new RegExp("(" + terms.map(escapeRegExp).join("|") + ")", "gi");
    var output = "";
    var lastIndex = 0;
    var match;
    while ((match = expression.exec(text)) !== null) {
      output += escapeHtml(text.slice(lastIndex, match.index));
      output += "<mark>" + escapeHtml(match[0]) + "</mark>";
      lastIndex = match.index + match[0].length;
      if (match.index === expression.lastIndex) expression.lastIndex += 1;
    }
    output += escapeHtml(text.slice(lastIndex));
    return output;
  }

  function runSearch(query, status, results) {
    state.searchQuery = String(query);
    state.searchTerms = queryTerms(query);
    clearHighlights();
    state.highlightPage = null;
    if (!state.searchData) return;
    if (!state.searchTerms.length) {
      status.textContent = "输入关键词，搜索全书 " + BOOK.pageCount + " 页内容。";
      results.innerHTML = "";
      clearHighlights();
      state.highlightPage = null;
      return;
    }

    var matches = [];
    var totalMatches = 0;
    state.searchData.pages.forEach(function (page) {
      if (page.skip) return;
      var allText = normalizeText(page.text);
      var everyTerm = state.searchTerms.every(function (term) {
        return allText.indexOf(term) >= 0;
      });
      if (!everyTerm) return;

      var count = 0;
      var snippet = "";
      page.lines.forEach(function (line) {
        var lineText = normalizeText(line.t);
        var lineCount = 0;
        state.searchTerms.forEach(function (term) {
          var position = 0;
          while ((position = lineText.indexOf(term, position)) >= 0) {
            lineCount += 1;
            position += Math.max(1, term.length);
          }
        });
        if (lineCount > 0) {
          count += lineCount;
          if (!snippet) snippet = snippetForLine(line.t, state.searchTerms);
        }
      });
      if (count > 0) {
        totalMatches += count;
        matches.push({ page: page.p, count: count, snippet: snippet });
      }
    });

    status.textContent = matches.length ? "找到 " + matches.length + " 页 · 共 " + totalMatches + " 处匹配" : "没有找到包含「" + query.trim() + "」的内容，试试其他关键词。";
    if (!matches.length) {
      results.innerHTML = "<div class=\"search-empty\">没有找到结果。<br>可尝试更短的关键词，例如“工资”“工伤”“解除”。</div>";
      return;
    }

    results.innerHTML = matches.map(function (item) {
      return "<button class=\"search-result\" type=\"button\" data-page=\"" + item.page + "\"><span class=\"result-head\"><span class=\"result-page\">第 " + item.page + " 页</span><span class=\"result-count\">" + item.count + " 处</span></span><span class=\"result-snippet\">" + item.snippet + "</span></button>";
    }).join("");

    results.querySelectorAll(".search-result").forEach(function (element) {
      element.addEventListener("click", function () {
        var target = Number(element.dataset.page) - 1;
        state.highlightPage = target;
        closePanel();
        goToPage(target, { highlight: target });
      });
    });
  }

  function clearHighlights() {
    state.highlightEls.forEach(function (element) {
      if (element.parentNode) element.parentNode.removeChild(element);
    });
    state.highlightEls = [];
    document.querySelectorAll(".highlight-layer").forEach(function (layer) {
      layer.parentNode.removeChild(layer);
    });
  }

  function visiblePageIndexes() {
    if (state.coverActive) return [];
    if (state.pageFlip) {
      try {
        var collection = state.pageFlip.getPageCollection();
        var spread = collection.getSpread();
        var spreadIndex = collection.getCurrentSpreadIndex();
        var indices = spread && spread[spreadIndex] ? spread[spreadIndex] : [];
        var visible = indices.filter(function (index) { return index >= 0 && index < BOOK.pageCount; });
        if (visible.length) return visible;
      } catch (error) {}
    }
    var pages = [state.currentPage];
    if (state.viewMode === "double" && state.currentPage > 0) pages.push(state.currentPage + 1);
    return pages.filter(function (index) { return index >= 0 && index < BOOK.pageCount; });
  }

  function renderPageLinks() {
    document.querySelectorAll(".page-link-layer").forEach(function (layer) {
      if (layer.parentNode) layer.parentNode.removeChild(layer);
    });
    if (!state.pageLinks || !state.pageLinks.links || !state.pageLinks.links.length) return;

    visiblePageIndexes().forEach(function (pageIndex) {
      var pageNumber = pageIndex + 1;
      var links = state.pageLinks.links.filter(function (link) { return link.page === pageNumber; });
      var page = state.pageEls[pageIndex];
      if (!links.length || !page) return;
      var layer = document.createElement("div");
      layer.className = "page-link-layer";
      links.forEach(function (link) {
        var rect = toDisplayRect(link, pageIndex);
        var button = document.createElement("button");
        button.type = "button";
        button.className = "page-link";
        button.title = "跳到第 " + link.target + " 页";
        button.setAttribute("aria-label", "跳到第 " + link.target + " 页");
        button.style.left = (rect.x * 100).toFixed(3) + "%";
        button.style.top = (rect.y * 100).toFixed(3) + "%";
        button.style.width = (rect.w * 100).toFixed(3) + "%";
        button.style.height = (rect.h * 100).toFixed(3) + "%";
        button.addEventListener("click", function (event) {
          event.preventDefault();
          event.stopPropagation();
          goToPage(link.target - 1);
        });
        layer.appendChild(button);
      });
      page.appendChild(layer);
    });
  }

  function renderHighlightsForPage(pageIndex) {
    clearHighlights();
    if (!state.searchData || !state.searchTerms.length) return;
    var pageData = state.searchData.pages[pageIndex];
    var page = state.pageEls[pageIndex];
    if (!pageData || !page) return;

    var layer = document.createElement("div");
    layer.className = "highlight-layer";
    var first = true;

    pageData.lines.forEach(function (line) {
      var raw = String(line.t || "");
      if (!raw) return;
      var mapped = buildNormMap(raw);
      state.searchTerms.forEach(function (term) {
        var position = 0;
        while ((position = mapped.text.indexOf(term, position)) >= 0) {
          var startNorm = position;
          var endNorm = position + term.length;
          var startOriginal = mapped.map[startNorm];
          var endOriginal = mapped.map[endNorm - 1];
          if (startOriginal !== undefined && endOriginal !== undefined) {
            var left = line.x + (startOriginal / raw.length) * line.w;
            var width = ((endOriginal + 1 - startOriginal) / raw.length) * line.w;
              var highlightRect = toDisplayRect({ x: left, y: line.y, w: width, h: line.h }, pageIndex);
            var mark = document.createElement("span");
            mark.className = "search-hl" + (first ? " is-current" : "");
              mark.style.left = (clamp(highlightRect.x, 0, 1) * 100).toFixed(3) + "%";
              mark.style.top = (clamp(highlightRect.y, 0, 1) * 100).toFixed(3) + "%";
              mark.style.width = (clamp(highlightRect.w, 0.001, 1) * 100).toFixed(3) + "%";
              mark.style.height = (clamp(highlightRect.h, 0.001, 1) * 100).toFixed(3) + "%";
            mark.title = term;
            layer.appendChild(mark);
            state.highlightEls.push(mark);
            first = false;
          }
          position += Math.max(1, term.length);
        }
      });
    });

    if (layer.childNodes.length) page.appendChild(layer);
  }

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var script = document.createElement("script");
      script.src = src;
      script.async = true;
      script.onload = resolve;
      script.onerror = reject;
      document.head.appendChild(script);
    });
  }

  function ensureQrcode() {
    if (window.qrcode) return Promise.resolve(window.qrcode);
    if (!ensureQrcode.promise) {
      ensureQrcode.promise = loadScript("assets/qrcode-generator.js").then(function () {
        return window.qrcode;
      });
    }
    return ensureQrcode.promise;
  }

  function openShare() {
    stopAutoplay();
    resetZoomForNavigation();
    closeMenu();
    closePanel();
    var url = window.location.origin + window.location.pathname + "#page=" + (state.currentPage + 1);
    var html = "<div class=\"modal-head\"><div><h3>分享本书</h3><p>《用工的边界》从招人到离职的二十九道合规断点</p></div></div><button class=\"tool-button icon-button modal-close\" type=\"button\" data-close aria-label=\"关闭\"><svg class=\"icon\"><use href=\"#i-close\"></use></svg></button><div class=\"qr-card\" id=\"shareQr\"></div><p class=\"modal-note\">微信扫码打开，或复制链接分享给同事</p><div class=\"share-url\"><input id=\"shareUrlInput\" type=\"text\" readonly value=\"" + escapeHtml(url) + "\"><button class=\"primary-button\" type=\"button\" id=\"copyShareUrl\">复制链接</button></div>";
    if (navigator.share) {
      html += "<div style=\"margin-top:10px\"><button class=\"secondary-button\" type=\"button\" id=\"nativeShare\" style=\"width:100%\">使用系统分享</button></div>";
    }
    openModal(html);

    var qrContainer = document.getElementById("shareQr");
    qrContainer.innerHTML = "<div style=\"color:#7b7468;font-size:12px;text-align:center;padding:30px 0\">正在生成二维码…</div>";
    ensureQrcode().then(function () {
      try {
        var qr = window.qrcode(0, "M");
        qr.addData(url);
        qr.make();
        qrContainer.innerHTML = qr.createSvgTag({ cellSize: 5, margin: 0 });
      } catch (error) {
        qrContainer.innerHTML = "<div style=\"color:#7b7468;font-size:12px;text-align:center;padding:30px 0\">二维码生成失败</div>";
      }
    }).catch(function () {
      qrContainer.innerHTML = "<div style=\"color:#7b7468;font-size:12px;text-align:center;padding:30px 0\">二维码生成失败</div>";
    });

    document.getElementById("copyShareUrl").addEventListener("click", function () {
      var input = document.getElementById("shareUrlInput");
      input.select();
      var copied = false;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(function () {
          showToast("链接已复制");
        }).catch(function () {});
        copied = true;
      }
      if (!copied) {
        try { copied = document.execCommand("copy"); } catch (error) {}
        if (copied) showToast("链接已复制");
      }
    });

    var nativeShare = document.getElementById("nativeShare");
    if (nativeShare) {
      nativeShare.addEventListener("click", function () {
        navigator.share({ title: "《用工的边界》", text: "从招人到离职的二十九道合规断点", url: url }).catch(function () {});
      });
    }
  }

  function openHelp() {
    stopAutoplay();
    closeMenu();
    openModal("<div class=\"modal-head\"><div><h3>使用说明</h3><p>阅读与快捷操作</p></div></div><button class=\"tool-button icon-button modal-close\" type=\"button\" data-close aria-label=\"关闭\"><svg class=\"icon\"><use href=\"#i-close\"></use></svg></button><ul class=\"help-list\"><li><b>翻页</b>：左右滑动、点击页面两侧，或按键盘 ← →</li><li><b>进度</b>：拖动底部进度条，可直接跳到任意页</li><li><b>放大</b>：双指捏合、双击页面，或使用底部 + / −；手机放大后页面固定在阅读框内拖动查看</li><li><b>搜索</b>：点“搜索”，输入关键词，结果可直达页面并高亮</li><li><b>目录 / 缩略图</b>：顶部或“更多”菜单中打开</li><li><b>快捷键</b>：Home 第一页 · End 最后一页 · + / − 缩放 · 0 重置</li></ul><p class=\"modal-note\">阅读进度会自动保存在本机浏览器中。</p>");
  }

  function openModal(html) {
    refs.modalCard.innerHTML = html;
    refs.modalRoot.classList.add("open");
    refs.modalRoot.setAttribute("aria-hidden", "false");
    refs.modalCard.querySelectorAll("[data-close]").forEach(function (button) {
      button.addEventListener("click", closeModal);
    });
  }

  function closeModal() {
    refs.modalRoot.classList.remove("open");
    refs.modalRoot.setAttribute("aria-hidden", "true");
  }

  function parseStartPage() {
    var fromHash = null;
    var match = window.location.hash.match(/page=(\d+)/);
    if (match) fromHash = Number(match[1]);
    if (!fromHash) {
      var params = new URLSearchParams(window.location.search);
      if (params.get("page")) fromHash = Number(params.get("page"));
    }
    if (fromHash && fromHash >= 1 && fromHash <= BOOK.pageCount) return fromHash - 1;
    var saved = Number(store.get("flipbook-" + BOOK.id + "-page", "1"));
    if (saved >= 1 && saved <= BOOK.pageCount) return saved - 1;
    return 0;
  }

  function bindEvents() {
    refs.homeBtn.addEventListener("click", homePage);
    refs.homeTopBtn.addEventListener("click", homePage);
    refs.tocBookmark.addEventListener("click", function () { openPanel("toc"); });
    refs.tocBtn.addEventListener("click", function () { openPanel("toc"); });
    refs.searchBtn.addEventListener("click", function () { openPanel("search"); });
    refs.searchBtn2.addEventListener("click", function () { openPanel("search"); });
    refs.shareBtn.addEventListener("click", openShare);
    refs.fullscreenBtn.addEventListener("click", toggleFullscreen);
    refs.moreBtn.addEventListener("click", function (event) { event.stopPropagation(); toggleMenu(); });
    refs.moreBtnTop.addEventListener("click", function (event) { event.stopPropagation(); toggleMenu(); });
    refs.panelClose.addEventListener("click", closePanel);
    refs.panelBackdrop.addEventListener("click", closePanel);
    refs.menuBackdrop.addEventListener("click", closeMenu);
    refs.modalBackdrop.addEventListener("click", closeModal);

    refs.edgePrev.addEventListener("click", function () { prevPage(true); });
    refs.edgeNext.addEventListener("click", function () { nextPage(true); });
    refs.prevBtn.addEventListener("click", function () { prevPage(true); });
    refs.nextBtn.addEventListener("click", function () { nextPage(true); });
    refs.playBtn.addEventListener("click", toggleAutoplay);
    refs.soundBtn.addEventListener("click", function () { setSound(!state.soundOn, true); });
    refs.modeBtn.addEventListener("click", toggleMode);
    refs.zoomOutBtn.addEventListener("click", function () { changeZoomBy(-ZOOM_STEP); });
    refs.zoomInBtn.addEventListener("click", function () { changeZoomBy(ZOOM_STEP); });
    refs.zoomResetBtn.addEventListener("click", resetZoom);
    refs.zoomExitBtn.addEventListener("click", closeZoomOverlay);

    refs.pageInput.addEventListener("input", function () {
      refs.pageInput.value = refs.pageInput.value.replace(/[^\d]/g, "");
    });
    refs.pageInput.addEventListener("focus", function () { refs.pageInput.select(); });
    refs.pageInput.addEventListener("keydown", function (event) {
      if (event.key === "Enter") {
        event.preventDefault();
        var page = clamp(Number(refs.pageInput.value) || 1, 1, BOOK.pageCount);
        goToPage(page - 1);
        refs.pageInput.blur();
      }
    });
    refs.pageInput.addEventListener("blur", function () {
      var page = clamp(Number(refs.pageInput.value) || (state.currentPage + 1), 1, BOOK.pageCount);
      refs.pageInput.value = String(page);
      if (page - 1 !== state.currentPage) goToPage(page - 1);
    });

    refs.progress.addEventListener("input", function () {
      var page = Number(refs.progress.value);
      refs.pageInput.value = String(page);
      updateSliderBubble(page);
      refs.progress.style.setProperty("--fill", (((page - 1) / (BOOK.pageCount - 1)) * 100).toFixed(3) + "%");
      refs.sliderBubble.classList.add("show");
    });
    refs.progress.addEventListener("change", function () {
      goToPage(Number(refs.progress.value) - 1);
      window.setTimeout(function () { refs.sliderBubble.classList.remove("show"); }, 500);
    });
    refs.progress.addEventListener("pointerdown", function () {
      refs.sliderBubble.classList.add("show");
    });

    refs.menuSheet.querySelectorAll(".menu-item").forEach(function (item) {
      item.addEventListener("click", function () {
        var action = item.dataset.action;
        closeMenu();
        if (action === "home") goToPage(0);
        else if (action === "toc") openPanel("toc");
        else if (action === "thumbs") openPanel("thumbs");
        else if (action === "mode") toggleMode();
        else if (action === "resetZoom") resetZoom();
        else if (action === "play") toggleAutoplay();
        else if (action === "sound") setSound(!state.soundOn, true);
        else if (action === "share") openShare();
        else if (action === "fullscreen") toggleFullscreen();
        else if (action === "first") goToPage(0);
        else if (action === "last") goToPage(BOOK.pageCount - 1);
        else if (action === "help") openHelp();
      });
    });

    document.addEventListener("fullscreenchange", function () {
      document.body.classList.toggle("is-fullscreen", !!document.fullscreenElement);
      window.setTimeout(function () {
        if (state.pageFlip) {
          try { state.pageFlip.update(); } catch (error) {}
        }
        syncCoverLayout();
      }, 120);
    });
    document.addEventListener("webkitfullscreenchange", function () {
      document.body.classList.toggle("is-fullscreen", !!document.webkitFullscreenElement);
      window.setTimeout(function () {
        if (state.pageFlip) {
          try { state.pageFlip.update(); } catch (error) {}
        }
        syncCoverLayout();
      }, 120);
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        if (state.zoomViewActive) { closeZoomOverlay(); return; }
        if (refs.modalRoot.classList.contains("open")) { closeModal(); return; }
        if (state.menuOpen) { closeMenu(); return; }
        if (state.panelKind) { closePanel(); return; }
      }
      if (event.target && /INPUT|TEXTAREA|SELECT/.test(event.target.tagName)) return;
      if (refs.modalRoot.classList.contains("open") || state.panelKind) return;
      if (event.key === "ArrowLeft" || event.key === "PageUp") { event.preventDefault(); prevPage(true); }
      else if (event.key === "ArrowRight" || event.key === "PageDown") { event.preventDefault(); nextPage(true); }
      else if (event.key === "Home") { event.preventDefault(); goToPage(0); }
      else if (event.key === "End") { event.preventDefault(); goToPage(BOOK.pageCount - 1); }
      else if (event.key === "+" || event.key === "=") { event.preventDefault(); changeZoomBy(ZOOM_STEP); }
      else if (event.key === "-" || event.key === "_") { event.preventDefault(); changeZoomBy(-ZOOM_STEP); }
      else if (event.key === "0") { event.preventDefault(); resetZoom(); }
    });

    refs.stage.addEventListener("click", function (event) {
      if (state.zoomViewActive) return;
      if (state.mobileLayout) return;
      if (event.target.closest("button")) return;
      if (state.zoom > 1) return;
      if (state.clickTimer) {
        window.clearTimeout(state.clickTimer);
        state.clickTimer = null;
        return;
      }
      var rect = refs.stage.getBoundingClientRect();
      var x = event.clientX - rect.left;
      if (state.coverActive) {
        if (x < rect.width * 0.17) showToast("已经是第一页");
        else openCover();
        return;
      }
      state.clickTimer = window.setTimeout(function () {
        state.clickTimer = null;
        if (x < rect.width * 0.17) prevPage(true);
        else if (x > rect.width * 0.83) nextPage(true);
      }, 230);
    });

    refs.stage.addEventListener("dblclick", function (event) {
      if (event.target.closest("button")) return;
      if (state.clickTimer) { window.clearTimeout(state.clickTimer); state.clickTimer = null; }
      toggleZoom();
    });

    refs.stage.addEventListener("wheel", function (event) {
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault();
        setZoom(state.zoom + (event.deltaY > 0 ? -ZOOM_STEP : ZOOM_STEP), { x: event.clientX, y: event.clientY });
      } else if (state.zoom > 1) {
        event.preventDefault();
        state.panX -= event.deltaX;
        state.panY -= event.deltaY;
        clampPan();
        applyZoomTransform();
      } else {
        event.preventDefault();
        window.clearTimeout(state.wheelResetTimer);
        state.wheelAccumulator += event.deltaY;
        if (!state.wheelLock && Math.abs(state.wheelAccumulator) >= 45) {
          var forward = state.wheelAccumulator > 0;
          state.wheelAccumulator = 0;
          state.wheelLock = true;
          window.setTimeout(function () { state.wheelLock = false; }, 650);
          if (forward) nextPage(true);
          else prevPage(true);
        }
        state.wheelResetTimer = window.setTimeout(function () {
          state.wheelAccumulator = 0;
        }, 260);
      }
    }, { passive: false });

    refs.stage.addEventListener("mousedown", function (event) {
      if (state.zoom <= 1 || event.button !== 0 || event.target.closest("button")) return;
      state.mouseStartPan = { x: event.clientX, y: event.clientY, panX: state.panX, panY: state.panY };
      refs.stage.classList.add("dragging");
      event.preventDefault();
    });
    window.addEventListener("mousemove", function (event) {
      if (!state.mouseStartPan) return;
      state.panX = state.mouseStartPan.panX + event.clientX - state.mouseStartPan.x;
      state.panY = state.mouseStartPan.panY + event.clientY - state.mouseStartPan.y;
      clampPan();
      applyZoomTransform();
    });
    window.addEventListener("mouseup", function () {
      state.mouseStartPan = null;
      refs.stage.classList.remove("dragging");
    });

    refs.stage.addEventListener("touchstart", function (event) {
      state.hasInteracted = true;
      if (event.touches.length === 2) {
        state.tapMoved = true;
        event.preventDefault();
        event.stopPropagation();
        if (state.mobileLayout && !state.zoomViewActive) {
          openZoomOverlay(1);
        }
        var first = event.touches[0];
        var second = event.touches[1];
        state.pinchStartDistance = Math.hypot(first.clientX - second.clientX, first.clientY - second.clientY);
        state.pinchStartZoom = state.zoom;
      } else if (event.touches.length === 1 && (state.zoomViewActive || state.zoom > 1)) {
        state.tapMoved = true;
        event.preventDefault();
        event.stopPropagation();
        var touch = event.touches[0];
        state.touchStartPan = { x: touch.clientX, y: touch.clientY, panX: state.panX, panY: state.panY };
      } else if (event.touches.length === 1) {
        var touchStart = event.touches[0];
        state.touchStart = { x: touchStart.clientX, y: touchStart.clientY, time: Date.now() };
        state.tapMoved = false;
      }
    }, { capture: true, passive: false });
    refs.stage.addEventListener("touchmove", function (event) {
      if (event.touches.length === 1) {
        if (state.touchStart && Math.hypot(event.touches[0].clientX - state.touchStart.x, event.touches[0].clientY - state.touchStart.y) > 10) {
          state.tapMoved = true;
        }
      }
      if (event.touches.length === 2 && state.pinchStartDistance) {
        event.preventDefault();
        event.stopPropagation();
        var first = event.touches[0];
        var second = event.touches[1];
        var distance = Math.hypot(first.clientX - second.clientX, first.clientY - second.clientY);
        var scale = distance / state.pinchStartDistance;
        var center = { x: (first.clientX + second.clientX) / 2, y: (first.clientY + second.clientY) / 2 };
        setZoom(state.pinchStartZoom * scale, center);
      } else if (event.touches.length === 1 && state.touchStartPan) {
        event.preventDefault();
        event.stopPropagation();
        var touch = event.touches[0];
        state.panX = state.touchStartPan.panX + touch.clientX - state.touchStartPan.x;
        state.panY = state.touchStartPan.panY + touch.clientY - state.touchStartPan.y;
        clampPan();
        applyZoomTransform();
      }
    }, { capture: true, passive: false });
    refs.stage.addEventListener("touchend", function (event) {
      if (event.touches.length < 2) state.pinchStartDistance = 0;
      if (event.touches.length === 0) {
        var touchStart = state.touchStart;
        var endTouch = event.changedTouches && event.changedTouches[0];
        state.touchStart = null;
        state.touchStartPan = null;
        if (
          state.mobileLayout &&
          !state.zoomViewActive &&
          touchStart &&
          endTouch &&
          !event.target.closest("button,a,.page-link")
        ) {
          var dx = endTouch.clientX - touchStart.x;
          var dy = endTouch.clientY - touchStart.y;
          if (Math.abs(dx) > 24 && Math.abs(dy) < 60 && Date.now() - touchStart.time < 700) {
            event.preventDefault();
            event.stopPropagation();
            state.tapMoved = true;
            if (dx < 0) nextPage(true);
            else prevPage(true);
            return;
          }
        }
        if (
          state.mobileLayout &&
          touchStart &&
          !state.zoomViewActive &&
          !state.tapMoved &&
          Date.now() - touchStart.time < 650 &&
          !event.target.closest("button,a,.page-link")
        ) {
          event.preventDefault();
          event.stopPropagation();
          var now = Date.now();
          var isDoubleTap =
            state.lastTapTime &&
            now - state.lastTapTime < 260 &&
            Math.hypot(touchStart.x - state.lastTapX, touchStart.y - state.lastTapY) < 36;
          if (isDoubleTap) {
            window.clearTimeout(state.tapTimer);
            state.tapTimer = null;
            state.lastTapTime = 0;
            toggleZoom();
          } else {
            state.lastTapTime = now;
            state.lastTapX = touchStart.x;
            state.lastTapY = touchStart.y;
            state.tapTimer = window.setTimeout(function () {
              state.tapTimer = null;
              state.lastTapTime = 0;
              handleMobileTap(touchStart.x);
            }, 220);
          }
        }
        state.tapMoved = false;
      }
    }, { capture: true, passive: false });
    refs.stage.addEventListener("touchstart", function () { state.hasInteracted = true; }, { once: true });
    refs.stage.addEventListener("pointerdown", function () { state.hasInteracted = true; }, { once: true });

    window.addEventListener("hashchange", function () {
      var match = window.location.hash.match(/page=(\d+)/);
      if (match) {
        var page = Number(match[1]) - 1;
        if (page !== state.currentPage) goToPage(page);
      }
    });

    window.addEventListener("resize", function () {
      window.clearTimeout(state.resizeTimer);
      state.resizeTimer = window.setTimeout(function () {
        var newWidth = window.innerWidth;
        var newHeight = window.innerHeight;
        var oldWidth = state.lastViewportWidth;
        var oldHeight = state.lastViewportHeight;
        var widthChanged = Math.abs(newWidth - oldWidth) > 2;
        state.lastViewportWidth = newWidth;
        state.lastViewportHeight = newHeight;
        if (!widthChanged) return;
        var nowMobile = newWidth <= 900;
        if (nowMobile !== state.mobileLayout) {
          state.mobileLayout = nowMobile;
          createPageFlip(displayPageIndex());
          return;
        }
        if (!widthChanged) return;
        resetZoomForNavigation();
        if (state.coverActive) syncCoverLayout();
        if (state.pageFlip) {
          try { state.pageFlip.update(); } catch (error) {}
        }
      }, 180);
    });
  }

  function init() {
    var savedMode = store.get("flipbook-" + BOOK.id + "-mode", "");
    var narrow = window.matchMedia("(max-width: 900px)").matches;
    state.mobileLayout = narrow;
    state.viewMode = savedMode === "single" || savedMode === "double" ? savedMode : (narrow ? "single" : "double");
    state.soundOn = store.get("flipbook-" + BOOK.id + "-sound", "on") !== "off";
    state.lastViewportWidth = window.innerWidth;
    state.lastViewportHeight = window.innerHeight;
    updateModeClass();
    document.body.classList.toggle("is-muted", !state.soundOn);
    bindEvents();
    window.__flipbookState = state;
    if (refs.coverImage) {
      refs.coverImage.onerror = function () {
        refs.coverImage.onerror = null;
        refs.coverImage.src = "pages/page-001.webp";
      };
    }
    ensureMobileCrops().then(function () {
      if (state.mobileCrops) {
        renderPageLinks();
        if (state.highlightPage !== null) renderHighlightsForPage(state.highlightPage);
      }
    });
    ensurePageLinks();

    var startPage = parseStartPage();
    setLoadingText("正在打开电子书…");
    createPageFlip(startPage);
    if ("serviceWorker" in navigator && (window.location.protocol === "https:" || window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1")) {
      window.addEventListener("load", function () {
        window.setTimeout(function () {
          navigator.serviceWorker.register("./sw.js").catch(function () {});
        }, 600);
      });
    }

    window.setTimeout(function () {
      refs.hint.classList.add("hide");
    }, 4200);

    if (startPage > 0) {
      window.setTimeout(function () {
        showToast("已定位到第 " + (startPage + 1) + " 页");
      }, 900);
    }
  }

  window.addEventListener("beforeunload", function () {
    var displayIndex = state.focusPage !== null ? state.focusPage : state.currentPage;
    store.set("flipbook-" + BOOK.id + "-page", displayIndex + 1);
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
