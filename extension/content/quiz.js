(function () {
  if (globalThis.__qsQuizRuntime && globalThis.__qsQuizRuntime.version === "1.0.5") return;
  globalThis.__qsQuizRuntime = { version: "1.0.5" };
  const QS = globalThis.QSCommon;
  if (!QS) return;

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));
  const clean = QS.cleanText;
  const recipeKey = () => "qs_recipe_v1:" + location.origin + location.pathname;

  const state = {
    host: null,
    shadow: null,
    panel: null,
    orb: null,
    overlay: null,
    toast: null,
    panelOpen: false,
    selecting: false,
    ready: false,
    view: "welcome",
    settings: QS.normalizeSettings(null),
    hotkeys: { "capture-question": "Alt+L", "toggle-panel": "Alt+K" },
    busy: false,
    activeJobId: null,
    jobStartedAt: 0,
    elapsedTimer: null,
    progressText: "正在准备…",
    lastPreview: "",
    lastResult: null,
    lastMeta: null,
    lastMatches: [],
    applyStatus: null,
    error: null,
    recipe: null,
    toastTimer: null,
    selection: { active: false, startX: 0, startY: 0, rect: null },
    genericLearn: { optionSelector: "", nextSelector: "", lastLabel: "" },
    auto: {
      running: false,
      stopRequested: false,
      current: 0,
      completed: 0,
      maxSteps: 20,
      liveText: "",
      finalMessage: "",
      error: "",
      learning: false,
      sessionRounds: 0,
      optionClickedSinceNext: false,
      lastObservedLabel: "",
      sessionLog: [],
    },
  };

  const ICONS = {
    bolt: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M13.1 1.8 4.7 13.2h5.9L9.3 22.2l9.9-12.6h-6.4l.3-7.8Z"/></svg>',
    camera: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.2l1.1-2h6.4l1.1 2h1.2A2.5 2.5 0 0 1 20 8.5v8A2.5 2.5 0 0 1 17.5 19h-11A2.5 2.5 0 0 1 4 16.5v-8Z"/><circle cx="12" cy="12.5" r="3.5"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>',
    gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-2.83 2.83-.06-.06A1.7 1.7 0 0 0 15 19.4a1.7 1.7 0 0 0-1 .6 1.7 1.7 0 0 0-.4 1.1V21h-4v-.09A1.7 1.7 0 0 0 8.6 19.4a1.7 1.7 0 0 0-1.88.34l-.06.06-2.83-2.83.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-.6-1 1.7 1.7 0 0 0-1.1-.4H3v-4h.09A1.7 1.7 0 0 0 4.6 8.6a1.7 1.7 0 0 0-.34-1.88l-.06-.06 2.83-2.83.06.06A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-.6 1.7 1.7 0 0 0 .4-1.1V3h4v.09A1.7 1.7 0 0 0 15.4 4.6a1.7 1.7 0 0 0 1.88-.34l.06-.06 2.83 2.83-.06.06A1.7 1.7 0 0 0 19.4 9c.13.38.35.72.68.98.3.24.7.37 1.1.4H21v4h-.09A1.7 1.7 0 0 0 19.4 15Z"/></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2.2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>',
    refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6v5h-5"/><path d="M4 18v-5h5"/><path d="M6.1 9a7 7 0 0 1 11.5-2.6L20 11M4 13l2.4 4.6A7 7 0 0 0 17.9 15"/></svg>',
    magic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 4 5 5L8 21H3v-5L15 4Z"/><path d="m13 6 5 5M6 4v3M4.5 5.5h3M19 15v3M17.5 16.5h3"/></svg>',
    shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 4.5 6v5.2c0 4.6 3 8 7.5 9.8 4.5-1.8 7.5-5.2 7.5-9.8V6L12 3Z"/><path d="m9 12 2.1 2.1L15.2 10"/></svg>',
    stop: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.2 4.2L19 7"/></svg>',
    play: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7.5 4.8 19 12 7.5 19.2V4.8Z"/></svg>',
  };

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  }

  function normalizeDisplayText(text) {
    return clean(text).replace(/\s+/g, " ");
  }

  function stripOptionPrefix(text) {
    return clean(text).replace(/^\s*[A-Ha-h]\s*[.、．:：)）]\s*/, "").trim();
  }

  function parseError(error, fallback) {
    if (!error) return { code: "ERROR", message: fallback || "操作失败", detail: "" };
    if (error.code || error.message) return { code: error.code || "ERROR", message: error.message || fallback || "操作失败", detail: error.detail || "" };
    return { code: "ERROR", message: String(error), detail: "" };
  }

  function showToast(text, type) {
    if (!state.toast) return;
    clearTimeout(state.toastTimer);
    state.toast.textContent = text;
    state.toast.className = "qs-toast" + (type === "success" ? " qs-toast-success" : "");
    state.toastTimer = setTimeout(() => {
      if (state.toast) state.toast.className = "qs-toast qs-hidden";
    }, 2900);
  }

  function visible(el) {
    if (!el) return false;
    const rect = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    return rect.width > 1 && rect.height > 1 && style.display !== "none" && style.visibility !== "hidden" && style.opacity !== "0";
  }

  async function bgSend(message) {
    try {
      return await chrome.runtime.sendMessage(message);
    } catch (error) {
      throw Object.assign(new Error(QS.naturalError(error) || "扩展后台没有响应"), { code: "BACKGROUND_UNAVAILABLE" });
    }
  }

  async function refreshSettings() {
    try {
      const response = await bgSend({ type: "QS_GET_PUBLIC_SETTINGS" });
      if (response && response.ok) {
        state.settings = QS.normalizeSettings(response.settings);
        state.settings.hasApiKey = response.settings.hasApiKey === true;
      }
    } catch (_) {}
  }

  async function patchSettings(patch) {
    try {
      const response = await bgSend({ type: "QS_PATCH_SETTINGS", patch });
      if (response && response.ok) {
        state.settings = QS.normalizeSettings(response.settings);
        state.settings.hasApiKey = response.settings.hasApiKey === true;
      }
    } catch (error) {
      showToast("保存选项失败：" + QS.naturalError(error));
    }
  }

  async function refreshHotkeys() {
    try {
      const commands = await chrome.commands.getAll();
      for (const item of commands || []) {
        if (item.name === "capture-question" || item.name === "toggle-panel") {
          state.hotkeys[item.name] = item.shortcut || "";
        }
      }
    } catch (_) {}
  }

  function hotkeyLabel(name) {
    const raw = state.hotkeys[name] || "";
    return raw || "未设置";
  }

  async function loadRecipe() {
    try {
      const data = await chrome.storage.local.get(recipeKey());
      const recipe = data[recipeKey()];
      if (recipe && typeof recipe === "object") return recipe;
    } catch (_) {}
    return null;
  }

  async function saveRecipe(recipe) {
    state.recipe = recipe;
    try {
      await chrome.storage.local.set({ [recipeKey()]: recipe });
    } catch (_) {}
  }

  // ---------------------------------------------------------------------------
  // Page adapters
  // ---------------------------------------------------------------------------

  function wisdomTreeAdapter() {
    const isVisibleQuestion = (el) => visible(el) && el.querySelector(".nodeLab");
    const labelOf = (el) => {
      const candidates = [
        el.querySelector(".ABCase"),
        el.querySelector(".label .fl > span.mr10"),
        el.querySelector(".label span.mr10"),
        el.querySelector(".label span"),
      ].filter(Boolean);
      for (const node of candidates) {
        const label = QS.normalizeLabel(node.innerText || node.textContent || "");
        if (label) return label;
      }
      return QS.normalizeLabel(el.innerText || "");
    };
    return {
      id: "zhihuishu",
      label: "智慧树",
      getQuestion() {
        return Array.from(document.querySelectorAll(".examPaper_subject")).find(isVisibleQuestion) || null;
      },
      getOptions(q) {
        return Array.from(q.querySelectorAll(".nodeLab"))
          .filter(visible)
          .map((el) => {
            const label = labelOf(el);
            const text = clean(el.querySelector(".node_detail")?.innerText || el.innerText || "");
            return {
              label,
              text: stripOptionPrefix(text),
              element: el,
              selected: Boolean(el.querySelector(".onChecked") || el.querySelector('input:checked')),
            };
          })
          .filter((o) => o.label && o.text);
      },
      clickOption(el) {
        el.click();
      },
      isSelected(el) {
        return Boolean(el.querySelector(".onChecked") || el.querySelector("input:checked"));
      },
      getNextButton() {
        return (
          Array.from(document.querySelectorAll("button")).find(
            (btn) => visible(btn) && !btn.disabled && /^下一题$/.test(normalizeDisplayText(btn.innerText))
          ) || null
        );
      },
      getSignature(q) {
        const num = normalizeDisplayText(q.querySelector(".subject_num")?.innerText || "");
        const opts = Array.from(q.querySelectorAll(".nodeLab"))
          .map((el) => labelOf(el) + ":" + QS.normalizeForMatch(el.querySelector(".node_detail")?.innerText || ""))
          .join("|");
        return num + "::" + opts;
      },
      getQuestionRect(q) {
        return q.getBoundingClientRect();
      },
    };
  }

  // New WisdomTree testing interface: wisdom-mooc.zhihuishu.com/exam
  // All questions are pre-rendered as `.exam-item`; only the active one is visible.
  // It uses Element-UI radio/checkbox labels and DIV buttons rather than native buttons.
  function wisdomMoocAdapter() {
    const optionElements = (q) => Array.from(q.querySelectorAll("label.el-radio,label.el-checkbox")).filter(visible);
    const questionIndexOf = (q) => Array.from(document.querySelectorAll(".exam-item")).indexOf(q);
    const optionLabel = (el, index) => {
      const raw = normalizeDisplayText(el.innerText || el.textContent || "");
      return QS.normalizeLabel(raw) || String.fromCharCode(65 + index);
    };
    return {
      id: "wisdom-mooc",
      label: "智慧树",
      getQuestion() {
        return Array.from(document.querySelectorAll(".exam-item")).find((el) => visible(el) && el.querySelector(".option-name") && optionElements(el).length) || null;
      },
      getOptions(q) {
        return optionElements(q)
          .map((el, index) => {
            const raw = normalizeDisplayText(el.innerText || el.textContent || "");
            const label = optionLabel(el, index);
            const input = el.querySelector('input[type="radio"],input[type="checkbox"]');
            return {
              label,
              text: stripOptionPrefix(raw),
              element: el,
              selected: Boolean((input && input.checked) || el.classList.contains("is-checked") || el.querySelector(".is-checked")),
            };
          })
          .filter((o) => o.label && o.text);
      },
      clickOption(el) {
        el.click();
      },
      isSelected(el) {
        return Boolean(el.querySelector("input:checked") || el.classList.contains("is-checked") || el.querySelector(".is-checked"));
      },
      getNextButton() {
        const btn = Array.from(document.querySelectorAll(".next-btn")).find(visible);
        if (!btn || btn.classList.contains("disabled") || btn.getAttribute("aria-disabled") === "true") return null;
        return /^下一题$/.test(normalizeDisplayText(btn.innerText || "")) ? btn : null;
      },
      getSignature(q) {
        const title = normalizeDisplayText(q.querySelector(".option-name")?.innerText || "");
        const types = normalizeDisplayText(q.querySelector(".quest-type")?.innerText || "");
        const opts = optionElements(q).map((el) => normalizeDisplayText(el.innerText || "")).join("|");
        return questionIndexOf(q) + "::" + types + "::" + title + "::" + opts;
      },
      getQuestionRect(q) {
        return q.getBoundingClientRect();
      },
    };
  }

  // WisdomTree hiexam assessment UI: hiexam.zhihuishu.com/atHomeworkExam/...
  // Single choice: label.el-radio; multiple choice: label.el-checkbox.
  // Unlike the other two interfaces, the visible question is a `.questionBox`
  // containing `.questionTit`, `.questionContent`, `.optionUl`; navigation is
  // done with span.Topicswitchingbtn and the disabled last-question next button
  // becomes span.Topicswitchingbtn-gray.
  function hiExamAdapter() {
    const optionElements = (q) => Array.from(q.querySelectorAll("label.el-radio,label.el-checkbox")).filter(visible);
    const optionText = (el) =>
      normalizeDisplayText(el.querySelector(".optionContent")?.innerText || el.querySelector(".el-radio__label,.el-checkbox__label")?.innerText || el.innerText || "");
    const optionLabel = (el, index) => {
      const prefix = el.querySelector(".el-radio__label > div:first-child,.el-checkbox__label > div:first-child");
      return QS.normalizeLabel(prefix?.innerText || prefix?.textContent || "") || QS.normalizeLabel(el.innerText || "") || String.fromCharCode(65 + index);
    };
    return {
      id: "hiexam",
      label: "智慧树",
      getQuestion() {
        for (const title of Array.from(document.querySelectorAll(".questionTit")).filter(visible)) {
          const q = title.closest(".questionBox");
          if (q && visible(q) && visible(q.querySelector(".questionContent")) && optionElements(q).length) return q;
        }
        return null;
      },
      getOptions(q) {
        return optionElements(q)
          .map((el, index) => {
            const input = el.querySelector('input[type="radio"],input[type="checkbox"]');
            return {
              label: optionLabel(el, index),
              text: optionText(el),
              element: el,
              selected: Boolean((input && input.checked) || el.classList.contains("is-checked") || el.querySelector(".is-checked") || el.getAttribute("aria-checked") === "true"),
            };
          })
          .filter((o) => o.label && o.text);
      },
      clickOption(el) {
        el.click();
      },
      isSelected(el) {
        return Boolean(el.querySelector("input:checked") || el.classList.contains("is-checked") || el.querySelector(".is-checked") || el.getAttribute("aria-checked") === "true");
      },
      getNextButton() {
        return (
          Array.from(document.querySelectorAll(".Topicswitching-div span")).find((el) => {
            if (!visible(el) || !/^下一题$/.test(normalizeDisplayText(el.innerText || ""))) return false;
            return !el.classList.contains("Topicswitchingbtn-gray") && !el.classList.contains("is-disabled") && el.getAttribute("aria-disabled") !== "true";
          }) || null
        );
      },
      getSignature(q) {
        const title = normalizeDisplayText(q.querySelector(".questionTit")?.innerText || "");
        const stem = normalizeDisplayText(q.querySelector(".questionContent")?.innerText || "");
        const opts = optionElements(q).map((el, index) => optionLabel(el, index) + ":" + optionText(el)).join("|");
        return title + "::" + stem + "::" + opts;
      },
      getQuestionRect(q) {
        return q.getBoundingClientRect();
      },
    };
  }

  function getGenericQuestion(recipe) {
    const selectors = [recipe && recipe.questionSelector, ".examPaper_subject", ".exam-item", ".question-item", ".exam-question", ".question", '[data-question]', '[class*="question-item"]'].filter(Boolean);
    for (const selector of selectors) {
      try {
        const candidates = Array.from(document.querySelectorAll(selector)).filter(visible);
        const q = candidates.find((el) => /[A-H]\s*[.、．:：)）]\s*\S/.test(el.innerText || "") && clean(el.innerText).length > 20);
        if (q) return q;
      } catch (_) {}
    }
    return null;
  }

  const GENERIC_OPTION_PREFIX = /^[A-Ha-h]\s*[.、．:：)）]\s*\S/;
  const GENERIC_JUDGMENT = /^(对|错|正确|错误|是|否|true|false|√|×)$/i;
  const isGenericOptionText = (text) => GENERIC_OPTION_PREFIX.test(text) || GENERIC_JUDGMENT.test(text);

  function getGenericOptions(q, recipe) {
    let candidates = [];
    if (recipe && recipe.optionItemSelector) {
      try {
        candidates = Array.from(q.querySelectorAll(recipe.optionItemSelector)).filter(visible);
      } catch (_) {}
    }
    if (!candidates.length) {
      candidates = Array.from(q.querySelectorAll('label, li, button, [role="radio"], [role="checkbox"], [role="option"], [class*="option"], [class*="answer-item"]'))
        .filter(visible)
        .filter((el) => {
          const text = normalizeDisplayText(el.innerText || "");
          return isGenericOptionText(text) && text.length <= 600;
        })
        .filter((el) => !Array.from(el.querySelectorAll('label, li, button, [role="radio"], [role="checkbox"], [role="option"], [class*="option"], [class*="answer-item"]')).some((child) => child !== el && visible(child) && isGenericOptionText(normalizeDisplayText(child.innerText || ""))));
    }
    return candidates
      .map((el, index) => {
        const raw = normalizeDisplayText(el.innerText || "");
        const label = QS.normalizeLabel(raw) || String.fromCharCode(65 + index);
        const input = el.querySelector('input[type="radio"],input[type="checkbox"]');
        const selected =
          Boolean(input && input.checked) ||
          el.getAttribute("aria-checked") === "true" ||
          el.getAttribute("aria-selected") === "true" ||
          /(?:^|[\s_-])(selected|checked|active|onChecked)(?:$|[\s_-])/i.test(el.className || "") ||
          Boolean(el.querySelector(':scope > input:checked, [aria-checked="true"], [aria-selected="true"], .selected, .checked, .active, .onChecked'));
        return { label, text: stripOptionPrefix(raw), element: el, selected };
      })
      .filter((o) => o.label && o.text);
  }

  function genericAdapter(recipe) {
    return {
      id: "generic",
      label: recipe && recipe.siteLabel ? recipe.siteLabel : "通用页面",
      getQuestion() {
        return getGenericQuestion(recipe);
      },
      getOptions(q) {
        return getGenericOptions(q, recipe);
      },
      clickOption(el) {
        const inner = el.querySelector('input[type="radio"],input[type="checkbox"],label');
        (inner || el).click();
      },
      isSelected(el) {
        return getGenericOptions(el.parentElement || document, recipe).find((o) => o.element === el)?.selected || false;
      },
      getNextButton() {
        if (recipe && recipe.nextSelector) {
          try {
            const saved = document.querySelector(recipe.nextSelector);
            if (saved && visible(saved) && !saved.disabled) return saved;
          } catch (_) {}
        }
        return (
          Array.from(document.querySelectorAll('button,[role="button"],a,input[type="button"],input[type="submit"]')).find((el) => {
            if (!visible(el) || el.disabled) return false;
            const text = normalizeDisplayText(el.innerText || el.value || "");
            return /^(下一题|下一道|下一步|继续答题|Next|Continue)$/i.test(text);
          }) || null
        );
      },
      getSignature(q) {
        return QS.normalizeForMatch(normalizeDisplayText(q.innerText || "").slice(0, 900));
      },
      getQuestionRect(q) {
        return q.getBoundingClientRect();
      },
    };
  }

  function getAdapter() {
    if (location.hostname === "onlineexamh5new.zhihuishu.com" && document.querySelector(".examPaper_subject")) return wisdomTreeAdapter();
    if (location.hostname === "wisdom-mooc.zhihuishu.com" && document.querySelector(".exam-item")) return wisdomMoocAdapter();
    if (document.querySelector(".questionlistall-divExam .questionBox .questionTit") && document.querySelector(".Topicswitching-div") && document.querySelector("#app2")) return hiExamAdapter();
    if (state.recipe && state.recipe.adapter === "learned" && document.querySelector(".examPaper_subject") === null) return genericAdapter(state.recipe);
    if (state.recipe && state.recipe.adapter === "zhihuishu" && document.querySelector(".examPaper_subject")) return wisdomTreeAdapter();
    return null;
  }

  function getAutoAdapter() {
    const adapter = getAdapter();
    if (adapter) return adapter;
    if (state.recipe && state.recipe.adapter === "learned") return genericAdapter(state.recipe);
    return null;
  }

  // ---------------------------------------------------------------------------
  // Screenshot selection and cropping
  // ---------------------------------------------------------------------------

  function updateChromeVisibility() {
    if (!state.panel || !state.orb) return;
    const hideAll = state.selecting;
    state.panel.classList.toggle("qs-hidden", hideAll || !state.panelOpen);
    state.orb.classList.toggle("qs-hidden", hideAll || state.panelOpen);
    if (state.overlay) state.overlay.classList.toggle("qs-hidden", !state.selecting);
  }

  function ensurePanelOpen() {
    state.panelOpen = true;
    updateChromeVisibility();
  }

  function autoQuestionRect(adapter, q) {
    if (!adapter || !q) return { left: 18, top: 18, width: window.innerWidth - 36, height: window.innerHeight - 36 };
    const r = adapter.getQuestionRect(q);
    const pad = 16;
    const left = Math.max(0, r.left - pad);
    const top = Math.max(0, r.top - pad);
    const right = Math.min(window.innerWidth, r.right + pad);
    const bottom = Math.min(window.innerHeight, r.bottom + pad);
    return { left, top, width: right - left, height: bottom - top };
  }

  function setOverlayBox(rect) {
    if (!state.overlay) return;
    const box = state.overlay.querySelector(".qs-select-box");
    const label = state.overlay.querySelector(".qs-select-size");
    if (!box || !label) return;
    if (!rect || rect.width < 1 || rect.height < 1) {
      box.style.display = "none";
      return;
    }
    box.style.display = "block";
    box.style.left = rect.left + "px";
    box.style.top = rect.top + "px";
    box.style.width = rect.width + "px";
    box.style.height = rect.height + "px";
    label.textContent = Math.round(rect.width) + " × " + Math.round(rect.height);
  }

  function onOverlayPointerDown(event) {
    if (event.button !== 0) return;
    if (event.target.closest && event.target.closest("button")) return;
    event.preventDefault();
    state.selection.active = true;
    state.selection.startX = event.clientX;
    state.selection.startY = event.clientY;
    state.selection.rect = { left: event.clientX, top: event.clientY, width: 0, height: 0 };
    setOverlayBox(state.selection.rect);
    try {
      state.overlay.setPointerCapture(event.pointerId);
    } catch (_) {}
  }

  function onOverlayPointerMove(event) {
    if (!state.selection.active) return;
    const x1 = Math.max(0, Math.min(window.innerWidth, event.clientX));
    const y1 = Math.max(0, Math.min(window.innerHeight, event.clientY));
    const sx = Math.max(0, Math.min(window.innerWidth, state.selection.startX));
    const sy = Math.max(0, Math.min(window.innerHeight, state.selection.startY));
    const rect = { left: Math.min(sx, x1), top: Math.min(sy, y1), width: Math.abs(x1 - sx), height: Math.abs(y1 - sy) };
    state.selection.rect = rect;
    setOverlayBox(rect);
  }

  function onOverlayPointerUp(event) {
    if (!state.selection.active) return;
    state.selection.active = false;
    let rect = state.selection.rect;
    if (!rect || rect.width < 18 || rect.height < 14) {
      // A simple click is a convenience shortcut for the detected question area.
      const adapter = getAutoAdapter();
      const q = adapter && adapter.getQuestion();
      rect = autoQuestionRect(adapter, q);
    }
    finishSelection(rect);
  }

  function onOverlayKeyDown(event) {
    if (!state.selecting) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      cancelSelection();
    } else if (event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      const adapter = getAutoAdapter();
      const q = adapter && adapter.getQuestion();
      finishSelection(autoQuestionRect(adapter, q));
    }
  }

  function cancelSelection() {
    state.selecting = false;
    state.selection.active = false;
    setOverlayBox(null);
    document.removeEventListener("keydown", onOverlayKeyDown, true);
    updateChromeVisibility();
  }

  function finishSelection(rect) {
    if (!state.selecting) return;
    state.selecting = false;
    state.selection.active = false;
    setOverlayBox(null);
    document.removeEventListener("keydown", onOverlayKeyDown, true);
    updateChromeVisibility();
    const safeRect = {
      left: Math.max(0, Math.min(window.innerWidth - 2, rect.left)),
      top: Math.max(0, Math.min(window.innerHeight - 2, rect.top)),
      width: Math.max(2, Math.min(window.innerWidth - Math.max(0, rect.left), rect.width)),
      height: Math.max(2, Math.min(window.innerHeight - Math.max(0, rect.top), rect.height)),
    };
    solveManualRect(safeRect).catch((error) => showManualError(error));
  }

  async function startSelection() {
    await initPromise;
    if (state.auto.running) {
      ensurePanelOpen();
      showToast("自动答题正在运行，请先停止后再手动截图");
      return;
    }
    if (state.busy) {
      ensurePanelOpen();
      showToast("上一条题目还在解答中，请稍等");
      return;
    }
    state.panelOpen = true;
    state.selecting = true;
    state.selection.active = false;
    state.selection.rect = null;
    setOverlayBox(null);
    updateChromeVisibility();
    document.addEventListener("keydown", onOverlayKeyDown, true);
    try {
      state.overlay.focus({ preventScroll: true });
    } catch (_) {}
  }

  function hideForCapture(hide) {
    if (!state.host) return;
    state.host.style.visibility = hide ? "hidden" : "visible";
  }

  async function captureRegionAsJpeg(rect, hideUi) {
    if (hideUi) hideForCapture(true);
    try {
      await nextFrame();
      await nextFrame();
      await sleep(90);
      const response = await bgSend({ type: "QS_CAPTURE_VISIBLE" });
      if (!response || !response.ok) {
        throw Object.assign(new Error((response && response.error && response.error.message) || "浏览器截图失败"), { code: response && response.error && response.error.code });
      }
      return await cropScreenshot(response.dataUrl, rect);
    } finally {
      if (hideUi) {
        hideForCapture(false);
        await nextFrame();
      }
    }
  }

  function cropScreenshot(dataUrl, rect) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        try {
          const scaleX = img.naturalWidth / window.innerWidth;
          const scaleY = img.naturalHeight / window.innerHeight;
          const sx = Math.max(0, Math.round(rect.left * scaleX));
          const sy = Math.max(0, Math.round(rect.top * scaleY));
          const sw = Math.max(1, Math.min(img.naturalWidth - sx, Math.round(rect.width * scaleX)));
          const sh = Math.max(1, Math.min(img.naturalHeight - sy, Math.round(rect.height * scaleY)));
          const canvas = document.createElement("canvas");
          canvas.width = sw;
          canvas.height = sh;
          const ctx = canvas.getContext("2d");
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, sw, sh);
          ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
          resolve(canvas.toDataURL("image/jpeg", 0.92));
        } catch (error) {
          reject(error);
        }
      };
      img.onerror = () => reject(new Error("无法读取浏览器截图"));
      img.src = dataUrl;
    });
  }

  // ---------------------------------------------------------------------------
  // Solving
  // ---------------------------------------------------------------------------

  function startElapsedTicker() {
    stopElapsedTicker();
    state.elapsedTimer = setInterval(() => {
      const seconds = Math.max(0, Math.floor((Date.now() - state.jobStartedAt) / 1000));
      state.shadow.querySelectorAll("[data-qs-elapsed]").forEach((el) => {
        el.textContent = String(seconds);
      });
    }, 500);
  }

  function stopElapsedTicker() {
    if (state.elapsedTimer) clearInterval(state.elapsedTimer);
    state.elapsedTimer = null;
  }

  function errorFromResponse(response) {
    const info = (response && response.error) || {};
    return Object.assign(new Error(info.message || "解答失败"), { code: info.code || "SOLVE_FAILED", detail: info.detail || "" });
  }

  async function solveManualRect(rect) {
    if (state.busy || state.auto.running) return;
    state.busy = true;
    state.view = "solving";
    state.error = null;
    state.lastResult = null;
    state.lastMeta = null;
    state.lastMatches = [];
    state.lastPreview = "";
    state.applyStatus = null;
    state.auto.finalMessage = "";
    state.auto.error = "";
    state.progressText = "正在截取所选区域…";
    state.jobStartedAt = Date.now();
    ensurePanelOpen();
    renderPanel();
    startElapsedTicker();
    try {
      const image = await captureRegionAsJpeg(rect, true);
      state.lastPreview = image;
      const jobId = QS.uid("job");
      state.activeJobId = jobId;
      state.progressText = state.settings.provider === "api" ? "正在上传图片并请求 API 解题…" : "正在连接 DeepSeek 网页版…";
      renderPanel();
      const response = await bgSend({ type: "QS_SOLVE", jobId, imageDataUrl: image });
      if (state.activeJobId !== jobId) return;
      if (!response || !response.ok) throw errorFromResponse(response);
      state.lastResult = response.result;
      state.lastMeta = response.meta || null;
      state.view = "result";
      state.busy = false;
      state.activeJobId = null;
      stopElapsedTicker();
      await refreshSettings();
      computeMatchesForPreview();
      renderPanel();
      if (state.settings.autoSelect) await applyResultToPage(Boolean(state.settings.autoNext));
    } catch (error) {
      showManualError(error);
    }
  }

  function showManualError(error) {
    if (state.auto.running) return;
    state.busy = false;
    state.activeJobId = null;
    stopElapsedTicker();
    state.error = parseError(error, "解题时发生错误");
    state.view = "error";
    ensurePanelOpen();
    renderPanel();
  }

  function computeMatchesForPreview() {
    const result = state.lastResult;
    state.lastMatches = [];
    if (!result || !result.answers || !result.answers.length) return;
    const adapter = getAutoAdapter();
    const q = adapter && adapter.getQuestion();
    if (!adapter || !q) return;
    const options = adapter.getOptions(q);
    const { matches } = QS.matchAnswers(result, options);
    state.lastMatches = matches.map((m) => ({ label: m.option.label, text: m.option.text, score: m.score }));
  }

  async function applyMatches(adapter, q, result, matches) {
    if (!matches || !matches.length) throw new Error("没有可填写到页面的匹配项");
    const exclusive = result.type !== "multiple";
    if (exclusive) {
      if (matches.length > 1) throw new Error("单选题匹配到多个选项，已暂停自动选择");
      const desired = matches[0].option;
      let current = adapter.getOptions(q);
      for (const wrong of current.filter((o) => o.selected && o.label !== desired.label)) {
        adapter.clickOption(wrong.element);
        await sleep(160);
      }
      current = adapter.getOptions(q);
      const chosen = current.find((o) => o.label === desired.label);
      if (!chosen) throw new Error("页面选项已变化，找不到 " + desired.label);
      if (!chosen.selected) {
        adapter.clickOption(chosen.element);
        await sleep(240);
      }
    } else {
      for (const match of matches) {
        const current = adapter.getOptions(q);
        const chosen = current.find((o) => o.label === match.option.label);
        if (!chosen) throw new Error("页面选项已变化，找不到 " + match.option.label);
        if (!chosen.selected) {
          adapter.clickOption(chosen.element);
          await sleep(230);
        }
      }
    }
  }

  async function applyResultToPage(alsoNext) {
    const result = state.lastResult;
    if (!result) return false;
    if (!QS.isChoiceType(result.type) || !result.answers || !result.answers.length) {
      state.applyStatus = { ok: false, text: "这是非选择题，答案已显示，请自行填写。" };
      renderPanel();
      return false;
    }
    const adapter = getAutoAdapter();
    const q = adapter && adapter.getQuestion();
    if (!adapter || !q) {
      state.applyStatus = { ok: false, text: "当前页面没有识别到可点击的选项。" };
      renderPanel();
      return false;
    }
    const options = adapter.getOptions(q);
    const { matches, unresolved } = QS.matchAnswers(result, options);
    state.lastMatches = matches.map((m) => ({ label: m.option.label, text: m.option.text, score: m.score }));
    if (!matches.length || unresolved.length || (result.type !== "multiple" && matches.length !== 1)) {
      state.applyStatus = { ok: false, text: "答案已给出，但没有可靠匹配到页面上的全部选项，未自动点击。" };
      renderPanel();
      showToast("未能可靠匹配页面选项，请按上方答案手动选择");
      return false;
    }
    try {
      await applyMatches(adapter, q, result, matches);
      const after = adapter.getOptions(q);
      const missing = matches.filter((m) => {
        const option = after.find((o) => o.label === m.option.label);
        return !option || !option.selected;
      });
      if (missing.length) throw new Error("选项点击后没有显示为已选中");
      const labels = matches.map((m) => m.option.label).join("、");
      state.applyStatus = { ok: true, text: "已在页面选择 " + labels };
      renderPanel();
      showToast("已自动选择 " + labels, "success");
      if (alsoNext) {
        await sleep(480);
        const next = adapter.getNextButton(q);
        if (!next) {
          state.applyStatus = { ok: true, text: "已选择 " + labels + "；未找到可用的“下一题”，可能已是最后一题（未提交）" };
          renderPanel();
          return true;
        }
        const oldSig = adapter.getSignature(q);
        next.click();
        const changed = await waitForCondition(() => {
          const a = getAutoAdapter();
          const nq = a && a.getQuestion();
          return nq && a.getSignature(nq) !== oldSig;
        }, 5500, 180);
        state.applyStatus = {
          ok: true,
          text: changed ? "已选择 " + labels + "，并点击“下一题”" : "已选择 " + labels + "；点击后未检测到新题目，可能已到最后一题（未提交）",
        };
        renderPanel();
      }
      return true;
    } catch (error) {
      state.applyStatus = { ok: false, text: "自动选择未完成：" + QS.naturalError(error) };
      renderPanel();
      showToast("自动选择失败：" + QS.naturalError(error));
      return false;
    }
  }

  async function waitForCondition(predicate, timeoutMs, intervalMs) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      try {
        const value = predicate();
        if (value) return value;
      } catch (_) {}
      await sleep(intervalMs || 160);
    }
    return null;
  }

  // ---------------------------------------------------------------------------
  // Demonstration learning and continuous auto mode
  // ---------------------------------------------------------------------------

  function cssPathFor(el) {
    if (!el || !(el instanceof Element)) return "";
    if (el.id) return "#" + CSS.escape(el.id);
    const parts = [];
    let node = el;
    for (let depth = 0; depth < 5 && node && node.nodeType === 1 && node !== document.body; depth++) {
      let part = node.tagName.toLowerCase();
      const classes = Array.from(node.classList || []).filter((c) => /^[A-Za-z_][\w-]{0,42}$/.test(c)).slice(0, 2);
      if (classes.length) part += "." + classes.map((c) => CSS.escape(c)).join(".");
      const parent = node.parentElement;
      if (parent && part.indexOf(".") === -1) {
        const peers = Array.from(parent.children).filter((c) => c.tagName === node.tagName);
        if (peers.length > 1) part += ":nth-of-type(" + (peers.indexOf(node) + 1) + ")";
      }
      parts.unshift(part);
      if (document.querySelectorAll(parts.join(" > ")).length === 1) break;
      node = parent;
    }
    return parts.join(" > ");
  }

  function findGenericOptionTarget(target) {
    let el = target instanceof Element ? target : null;
    for (let depth = 0; depth < 6 && el && el !== document.body; depth++, el = el.parentElement) {
      const text = normalizeDisplayText(el.innerText || "");
      const looksLikeOption =
        el.matches?.('label, button, li, [role="radio"], [role="checkbox"], [role="option"], [class*="option"], [class*="answer-item"]');
      if (looksLikeOption && isGenericOptionText(text) && text.length <= 600) return el;
    }
    return null;
  }

  function isNextLikeElement(el) {
    if (!el) return false;
    const text = normalizeDisplayText(el.innerText || el.value || "");
    return /^(下一题|下一道|下一步|继续答题|Next|Continue)$/i.test(text);
  }

  function findNextLikeTarget(target) {
    let el = target instanceof Element ? target : null;
    for (let depth = 0; depth < 5 && el && el !== document.body; depth++, el = el.parentElement) {
      if (isNextLikeElement(el) && !el.classList?.contains("disabled") && el.getAttribute?.("aria-disabled") !== "true") return el;
    }
    return null;
  }

  function onDocumentClick(event) {
    if (!state.auto.learning) return;
    if (event.composedPath && event.composedPath().includes(state.host)) return;
    const adapter = getAdapter();
    const target = event.target instanceof Element ? event.target : null;
    if (adapter && adapter.id === "zhihuishu") {
      const option = target && target.closest(".nodeLab");
      if (option) {
        state.auto.optionClickedSinceNext = true;
        const labelNode = option.querySelector(".ABCase") || option.querySelector(".label .mr10") || option.querySelector(".label span");
        state.auto.lastObservedLabel = QS.normalizeLabel(labelNode?.innerText || option.innerText || "");
        return;
      }
      const button = target && target.closest("button");
      if (button && /^下一题$/.test(normalizeDisplayText(button.innerText))) {
        if (state.auto.optionClickedSinceNext) recordDemonstrationRound("zhihuishu");
      }
      return;
    }
    if (adapter && adapter.id === "wisdom-mooc") {
      const q = adapter.getQuestion();
      const option = target && target.closest("label.el-radio,label.el-checkbox");
      if (option && q && q.contains(option)) {
        const chosen = adapter.getOptions(q).find((o) => o.element === option);
        state.auto.optionClickedSinceNext = true;
        state.auto.lastObservedLabel = chosen ? chosen.label : "";
        renderPanel();
        return;
      }
      const next = target && target.closest(".next-btn");
      if (next && q && !next.classList.contains("disabled") && /^下一题$/.test(normalizeDisplayText(next.innerText))) {
        if (state.auto.optionClickedSinceNext) recordDemonstrationRound("wisdom-mooc");
      }
      return;
    }
    if (adapter && adapter.id === "hiexam") {
      const q = adapter.getQuestion();
      const option = target && target.closest("label.el-radio,label.el-checkbox");
      if (option && q && q.contains(option)) {
        const chosen = adapter.getOptions(q).find((o) => o.element === option);
        state.auto.optionClickedSinceNext = true;
        state.auto.lastObservedLabel = chosen ? chosen.label : "";
        renderPanel();
        return;
      }
      const next = target && target.closest(".Topicswitching-div span");
      if (next && q && !next.classList.contains("Topicswitchingbtn-gray") && /^下一题$/.test(normalizeDisplayText(next.innerText || ""))) {
        if (state.auto.optionClickedSinceNext) recordDemonstrationRound("hiexam");
      }
      return;
    }
    const next = findNextLikeTarget(target);
    if (next && state.genericLearn.optionSelector) {
      state.genericLearn.nextSelector = cssPathFor(next);
      recordDemonstrationRound("learned");
      return;
    }
    const option = findGenericOptionTarget(target);
    if (option) {
      const selector = cssPathFor(option);
      // Prefer a class-based item selector when the clicked element has stable classes.
      const classes = Array.from(option.classList || []).filter((c) => /^[A-Za-z_][\w-]{0,42}$/.test(c)).slice(0, 2);
      state.genericLearn.optionSelector = classes.length ? option.tagName.toLowerCase() + "." + classes.map((c) => CSS.escape(c)).join(".") : selector;
      state.auto.optionClickedSinceNext = true;
      state.genericLearn.lastLabel = QS.normalizeLabel(option.innerText || "") || normalizeDisplayText(option.innerText || "").slice(0, 20);
      renderPanel();
    }
  }

  async function recordDemonstrationRound(adapterKind) {
    const previous = state.recipe && state.recipe.rounds ? state.recipe.rounds : 0;
    state.auto.sessionRounds += 1;
    state.auto.optionClickedSinceNext = false;
    const recipe = {
      adapter: adapterKind,
      siteLabel: document.title.slice(0, 40),
      rounds: previous + 1,
      updatedAt: Date.now(),
      optionItemSelector: adapterKind === "learned" ? state.genericLearn.optionSelector : "",
      nextSelector: adapterKind === "learned" ? state.genericLearn.nextSelector : "",
    };
    await saveRecipe(recipe);
    state.auto.lastObservedLabel = "";
    renderPanel();
    showToast("已观察并学会第 " + (previous + 1) + " 轮手动操作", "success");
  }

  async function startLearning() {
    if (state.auto.running) return;
    if (state.busy) {
      ensurePanelOpen();
      showToast("上一条题目还在解答中，请稍等");
      return;
    }
    state.panelOpen = true;
    state.auto.learning = true;
    state.auto.optionClickedSinceNext = false;
    state.auto.sessionRounds = 0;
    state.auto.lastObservedLabel = "";
    state.auto.finalMessage = "";
    state.auto.error = "";
    state.genericLearn = { optionSelector: "", nextSelector: "", lastLabel: "" };
    if (state.view === "auto") state.view = "welcome";
    renderPanel();
    showToast("示范模式已开启：请手动选择答案并点击“下一题”");
  }

  function cancelLearning() {
    state.auto.learning = false;
    state.auto.optionClickedSinceNext = false;
    renderPanel();
  }

  async function finishLearningAndRun() {
    if (!state.auto.learning) return;
    if (state.auto.sessionRounds < 1) {
      showToast("请先手动完成至少一题：选择答案并点击“下一题”");
      return;
    }
    state.auto.learning = false;
    await runAuto();
  }

  function stopAuto() {
    if (!state.auto.running) return;
    state.auto.stopRequested = true;
    state.auto.liveText = "正在停止：等待当前请求结束，不会继续点击…";
    renderPanel();
  }

  async function runAuto() {
    await initPromise;
    if (state.auto.running || state.busy) return;
    await refreshSettings();
    let adapter = getAutoAdapter();
    if (!adapter) {
      ensurePanelOpen();
      showToast("当前页面未识别，请先点“开始手动示范”并完成一轮");
      return;
    }
    state.auto.learning = false;
    state.auto.running = true;
    state.auto.stopRequested = false;
    state.auto.completed = 0;
    state.auto.current = 0;
    state.auto.maxSteps = state.settings.maxSteps;
    state.auto.error = "";
    state.auto.finalMessage = "";
    state.auto.liveText = "正在准备自动答题…";
    state.auto.sessionLog = [];
    state.busy = true;
    state.panelOpen = true;
    state.view = "auto";
    state.lastResult = null;
    state.lastMeta = null;
    state.lastPreview = "";
    state.lastMatches = [];
    state.applyStatus = null;
    state.jobStartedAt = Date.now();
    stopElapsedTicker();
    updateChromeVisibility();
    renderPanel();
    let lastMessage = "";
    try {
      for (let step = 1; step <= state.settings.maxSteps; step++) {
        if (state.auto.stopRequested) {
          lastMessage = "已停止自动答题，本次自动完成 " + state.auto.completed + " 题。";
          break;
        }
        state.auto.current = step;
        state.applyStatus = null;
        state.auto.liveText = "第 " + step + " 题：正在定位题目并截图…";
        renderPanel();
        adapter = getAutoAdapter();
        if (!adapter) throw new Error("当前页面不支持自动答题");
        let q = adapter.getQuestion();
        if (!q) throw new Error("没有找到可见的题目");
        const signature = adapter.getSignature(q);
        const rect = autoQuestionRect(adapter, q);
        state.jobStartedAt = Date.now();
        startElapsedTicker();
        let image;
        try {
          image = await captureRegionAsJpeg(rect, true);
        } catch (error) {
          throw new Error("截图失败：" + QS.naturalError(error));
        }
        if (state.auto.stopRequested) {
          lastMessage = "已停止自动答题，本次自动完成 " + state.auto.completed + " 题。";
          break;
        }
        state.lastPreview = image;
        const jobId = QS.uid("job");
        state.activeJobId = jobId;
        state.auto.liveText = "第 " + step + " 题：正在请求 AI 解答…";
        renderPanel();
        const response = await bgSend({ type: "QS_SOLVE", jobId, imageDataUrl: image });
        if (state.activeJobId !== jobId) return;
        state.activeJobId = null;
        if (state.auto.stopRequested) {
          lastMessage = "已停止自动答题，本次自动完成 " + state.auto.completed + " 题。";
          break;
        }
        if (!response || !response.ok) throw errorFromResponse(response);
        const result = response.result;
        state.lastResult = result;
        state.lastMeta = response.meta || null;
        adapter = getAutoAdapter();
        q = adapter && adapter.getQuestion();
        if (!adapter || !q) throw new Error("答题过程中页面发生变化，已停止");
        if (adapter.getSignature(q) !== signature) throw new Error("答题过程中题目发生变化，已停止以避免答错位置");
        const options = adapter.getOptions(q);
        const { matches, unresolved } = QS.matchAnswers(result, options);
        state.lastMatches = matches.map((m) => ({ label: m.option.label, text: m.option.text, score: m.score }));
        if (!QS.isChoiceType(result.type) || !result.answers || !result.answers.length) {
          lastMessage = "第 " + step + " 题不是可自动勾选的选择题，答案已显示在面板中，自动答题已暂停。";
          renderPanel();
          break;
        }
        if (!matches.length || unresolved.length || (result.type !== "multiple" && matches.length !== 1)) {
          lastMessage = "第 " + step + " 题未能把全部答案可靠匹配到页面选项，已暂停自动操作，请查看面板中的答案。";
          renderPanel();
          break;
        }
        const labels = matches.map((m) => m.option.label).join("、");
        state.auto.liveText = "第 " + step + " 题：正在勾选 " + labels + "…";
        renderPanel();
        await applyMatches(adapter, q, result, matches);
        state.applyStatus = { ok: true, text: "已在页面选择 " + labels };
        await sleep(420);
        if (state.auto.stopRequested) {
          lastMessage = "已停止自动答题；第 " + step + " 题已勾选，但未点击“下一题”。本次自动完成 " + state.auto.completed + " 题。";
          renderPanel();
          break;
        }
        const after = adapter.getOptions(q);
        const missing = matches.filter((m) => {
          const option = after.find((o) => o.label === m.option.label);
          return !option || !option.selected;
        });
        if (missing.length) throw new Error("第 " + step + " 题的选项勾选没有生效，已停止");
        const next = adapter.getNextButton(q);
        if (!next) {
          state.auto.completed += 1;
          lastMessage = "当前题已选择 " + labels + " 并确认生效。没有找到可用的“下一题”，可能已是最后一题；本次自动完成 " + state.auto.completed + " 题，未执行提交。";
          state.auto.liveText = lastMessage;
          renderPanel();
          break;
        }
        const oldSig = adapter.getSignature(q);
        state.auto.liveText = "第 " + step + " 题已选择 " + labels + "，正在点击“下一题”…";
        renderPanel();
        next.click();
        const changed = await waitForCondition(() => {
          const a = getAutoAdapter();
          const nq = a && a.getQuestion();
          return nq && a.getSignature(nq) !== oldSig;
        }, 6000, 180);
        if (!changed) {
          state.auto.completed += 1;
          lastMessage = "第 " + step + " 题已作答，但点击“下一题”后没有出现新题目，可能已到最后一题。请手动检查并提交。";
          state.auto.liveText = lastMessage;
          renderPanel();
          break;
        }
        state.auto.completed += 1;
        state.auto.sessionLog.push({ step, signature, labels, at: Date.now() });
        if (state.auto.stopRequested) {
          lastMessage = "已停止自动答题，本次自动完成 " + state.auto.completed + " 题，未自动提交。";
          break;
        }
        if (step >= state.settings.maxSteps) {
          lastMessage = "已达到单次上限 " + state.settings.maxSteps + " 题，自动答题停止，未自动提交。";
        }
        await sleep(260);
      }
    } catch (error) {
      state.auto.error = QS.naturalError(error);
      state.auto.liveText = "自动答题已暂停";
      showToast("自动答题已暂停：" + state.auto.error);
    } finally {
      state.auto.running = false;
      state.auto.stopRequested = false;
      state.busy = false;
      state.activeJobId = null;
      stopElapsedTicker();
      state.auto.liveText = "";
      if (!lastMessage) {
        lastMessage = state.auto.error
          ? "自动答题遇到问题已停止，已自动完成 " + state.auto.completed + " 题，未自动提交。"
          : "本次自动完成 " + state.auto.completed + " 题，未自动提交。";
      }
      state.auto.finalMessage = lastMessage;
      state.view = "auto";
      renderPanel();
    }
  }

  // ---------------------------------------------------------------------------
  // Panel UI
  // ---------------------------------------------------------------------------

  function providerSubtitle() {
    if (state.settings.provider === "web") return "DeepSeek 网页版 · 复用当前登录，无需 API Key";
    return state.settings.hasApiKey ? state.settings.apiModel + " · 自有 API Key" : state.settings.apiModel + " · 尚未配置 API Key";
  }

  function providerWarning() {
    if (state.settings.provider === "api" && !state.settings.hasApiKey) {
      return '<div class="qs-error" style="margin-top:10px"><div class="qs-error-title">API 模式还没有配置 Key</div>请点右上角齿轮或下方按钮填写 DeepSeek API Key。默认使用官方 <b>deepseek-flash</b> 视觉模型。</div><div class="qs-action-row"><button type="button" class="qs-btn qs-btn-ghost" data-action="open-options">打开设置</button></div>';
    }
    return "";
  }

  function toggleRow(key, title, hint) {
    const checked = Boolean(state.settings[key]);
    return (
      '<div class="qs-toggle-row"><div><div class="qs-toggle-label">' +
      esc(title) +
      '<span class="qs-toggle-hint">' +
      esc(hint) +
      '</span></div></div><button type="button" class="qs-switch" role="switch" aria-label="' +
      esc(title) +
      '" aria-checked="' +
      checked +
      '" data-action="toggle-setting" data-key="' +
      key +
      '"></button></div>'
    );
  }

  function renderAutoCard() {
    const adapter = getAutoAdapter();
    const supported = Boolean(adapter);
    const rounds = (state.recipe && state.recipe.rounds) || 0;
    let badge = '<span class="qs-badge qs-badge-gray">需先示范</span>';
    let status = "";
    let actions = "";
    if (state.auto.running) {
      badge = '<span class="qs-badge qs-badge-orange">运行中</span>';
      status = "<strong>" + esc(state.auto.liveText || "正在自动答题…") + "</strong><br>已完成 " + state.auto.completed + " 题。随时可以停止，不会自动提交。";
      actions = '<button type="button" class="qs-btn qs-btn-danger" data-action="auto-stop">' + ICONS.stop + "停止自动答题</button>";
    } else if (state.auto.learning) {
      badge = '<span class="qs-badge qs-badge-blue">示范学习中</span>';
      const seen = state.auto.optionClickedSinceNext ? "<br>已观察到选择 " + esc(state.auto.lastObservedLabel || "选项") + "，请继续点击“下一题”。" : "";
      status = "请在页面上<strong>手动选择答案并点击“下一题”</strong>，重复 1–3 轮。" + (state.auto.sessionRounds ? "<br>本次已学会 <strong>" + state.auto.sessionRounds + "</strong> 轮操作。" : "") + seen;
      actions =
        '<button type="button" class="qs-btn qs-btn-primary" data-action="finish-learn">' + ICONS.play + '结束示范并自动执行</button><button type="button" class="qs-btn qs-btn-ghost" data-action="cancel-learn">取消示范</button>';
    } else {
      if (supported) {
        badge = '<span class="qs-badge">已识别 ' + esc(adapter.label) + "</span>";
        status = "已识别当前页面的选项和“下一题”按钮。可以直接自动答题，也可以先手动示范 1–2 轮再让插件接管。";
      } else if (rounds) {
        badge = '<span class="qs-badge">已学习 ' + rounds + " 轮</span>";
        status = "已记住上次示范的页面操作，可以尝试自动答题；若页面结构变化请重新示范。";
      } else {
        status = "当前页面还没有识别为选择题页面。点“开始手动示范”，选择答案并点击“下一题”几次，插件会学习页面操作。";
      }
      if (rounds) status += "<br>已手动示范 <strong>" + rounds + "</strong> 轮，选项和“下一题”已掌握。";
      if (state.auto.finalMessage) status += '<br><strong>' + esc(state.auto.finalMessage) + "</strong>";
      actions =
        '<button type="button" class="qs-btn qs-btn-soft" data-action="learn">' + ICONS.magic + '开始手动示范</button><button type="button" class="qs-btn qs-btn-primary" data-action="auto-run"' + (supported || rounds ? "" : " disabled") + ">" + ICONS.play + "自动答题</button>";
    }
    const error = !state.auto.running && state.auto.error ? '<div class="qs-error" style="margin-top:9px"><div class="qs-error-title">自动答题已暂停</div>' + esc(state.auto.error) + "</div>" : "";
    const steps = '<div class="qs-steps"><span>示范 → 学习 → 自动执行</span><span class="qs-step-dot ' + (state.auto.learning ? "qs-active" : state.auto.running || rounds || supported ? "qs-done" : "") + '">1</span><span>选择与下一题</span><span class="qs-step-dot ' + (state.auto.running ? "qs-active" : state.auto.completed ? "qs-done" : "") + '">2</span><span>自动作答</span><span class="qs-step-dot ' + (state.auto.completed ? "qs-done" : "") + '">3</span></div>';
    return (
      '<div class="qs-section qs-auto-card" id="qs-auto-card"><div class="qs-auto-head"><div class="qs-auto-title">' +
      ICONS.magic +
      '自动答题（可选）</div>' +
      badge +
      '</div><div class="qs-auto-status">' +
      status +
      "</div>" +
      steps +
      error +
      '<div class="qs-auto-actions">' +
      actions +
      "</div></div>"
    );
  }

  function renderFooterNote() {
    return '<div class="qs-footer-note">' + ICONS.shield + "<span>自动答题只操作选项和“下一题”，不会自动提交试卷。</span></div>";
  }

  function renderWelcome() {
    return (
      '<div class="qs-hero"><div class="qs-hero-title">截图即问，解析即得</div><div class="qs-hero-desc">框选题目区域，答案、选项和解析会显示在这里。选项顺序被打乱也没关系，自动选择按内容匹配。</div></div>' +
      '<button type="button" class="qs-btn qs-btn-primary qs-capture" data-action="capture">' +
      ICONS.camera +
      "<span>截图解题</span><span class=\"qs-kbd\">" +
      esc(hotkeyLabel("capture-question")) +
      "</span></button>" +
      '<div class="qs-tip">快捷键后拖动框选；在选区界面直接按 <b>Enter</b> 可识别当前题目区域。</div>' +
      providerWarning() +
      '<div class="qs-section"><div class="qs-section-title">' +
      ICONS.bolt +
      '解题偏好</div><div class="qs-goal-card">' +
      toggleRow("autoSelect", "答案出来后自动选择", "按选项内容匹配，不依赖随机字母顺序") +
      toggleRow("autoNext", "答完后自动点击“下一题”", "仅选择题；最后一题不会自动提交") +
      "</div></div>" +
      renderAutoCard() +
      renderFooterNote()
    );
  }

  function renderSolving() {
    const preview = state.lastPreview ? '<div class="qs-preview"><img src="' + state.lastPreview + '" alt="题目截图预览"></div>' : "";
    return (
      preview +
      '<div class="qs-status-card"><div class="qs-spinner"></div><div><div class="qs-status-title" id="qs-progress-title">' +
      esc(state.progressText || "正在处理…") +
      '</div><div class="qs-status-sub">通常需要几秒到二十几秒 · 已用时 <span data-qs-elapsed>0</span> 秒</div></div></div>' +
      '<div class="qs-tip">可以切换到其他窗口，但不要切换当前答题标签页。</div>'
    );
  }

  function renderAnswerContent(result, options) {
    const settings = options || {};
    const r = result;
    const meta = state.lastMeta || {};
    const confidence = r.confidence != null ? Math.round(r.confidence * 100) + "%" : "";
    let answerHtml = "";
    const hasAnswers = r.answers && r.answers.length;
    if (hasAnswers) {
      const longText = r.answers.some((a) => clean(a.text).length > 65);
      answerHtml = '<div class="qs-answer-main' + (longText ? " qs-answer-long" : "") + '">' + r.answers
        .map((a) => '<span class="qs-answer-letter">' + esc(a.label || "答") + '</span><span class="qs-answer-text">' + esc(a.text || "见截图选项") + "</span>")
        .join("<br>") + "</div>";
    } else {
      answerHtml = '<div class="qs-answer-main qs-answer-long">' + esc(r.answer_text || "模型没有给出明确答案") + "</div>";
    }
    let matchHtml = "";
    if (hasAnswers && state.lastMatches && state.lastMatches.length) {
      matchHtml = '<div class="qs-matchbox">' + state.lastMatches.map((m) => "<div class=\"qs-match\"><b>" + esc(m.label) + ".</b><span>" + esc(m.text) + "</span></div>").join("") + "</div>";
    }
    const unresolvedChip = hasAnswers && state.lastMatches && state.lastMatches.length < r.answers.length && !state.auto.running ? '<span class="qs-chip qs-chip-warn">部分未匹配</span>' : "";
    const low = r.confidence != null && r.confidence < 0.55 ? '<span class="qs-chip qs-chip-warn">把握较低</span>' : "";
    const status = state.applyStatus
      ? '<div class="qs-row qs-row-wrap" style="margin-top:9px"><span class="qs-chip ' + (state.applyStatus.ok ? "qs-chip-success" : "qs-chip-warn") + '">' + (state.applyStatus.ok ? ICONS.check : "") + esc(state.applyStatus.text) + "</span></div>"
      : "";
    const explain = r.explanation ? '<div class="qs-explain">' + esc(r.explanation) + "</div>" : "";
    const metaChips = '<div class="qs-result-meta"><span class="qs-chip">' + esc(QS.typeLabel(r.type)) + "</span>" + (confidence ? '<span class="qs-chip qs-chip-neutral">把握 ' + esc(confidence) + "</span>" : "") + (meta.model ? '<span class="qs-chip qs-chip-neutral">' + esc(meta.model) + "</span>" : "") + (meta.elapsedMs ? '<span class="qs-chip qs-chip-neutral">' + (meta.elapsedMs / 1000).toFixed(1) + " 秒</span>" : "") + unresolvedChip + low + "</div>";
    const question = r.question ? '<div class="qs-question">' + esc(r.question) + "</div>" : "";
    const actions = settings.actions
      ? '<div class="qs-action-row"><button type="button" class="qs-btn qs-btn-primary" data-action="apply-answer">' + ICONS.check + '填入页面</button><button type="button" class="qs-btn qs-btn-ghost" data-action="copy-answer">' + ICONS.copy + '复制答案</button><button type="button" class="qs-btn qs-btn-ghost" data-action="capture">' + ICONS.refresh + "换一题</button></div>"
      : "";
    return metaChips + question + answerHtml + matchHtml + explain + status + actions;
  }

  function renderResult() {
    const r = state.lastResult || QS.normalizeResult("");
    const preview = state.lastPreview ? '<div class="qs-preview"><img src="' + state.lastPreview + '" alt="题目截图预览"></div>' : "";
    return '<div class="qs-result">' + preview + '<div class="qs-result-card">' + renderAnswerContent(r, { actions: true }) + "</div></div>" + renderAutoCard() + renderFooterNote();
  }

  function renderError() {
    const e = state.error || { message: "操作失败", code: "", detail: "" };
    const detail = e.detail ? '<div class="qs-error-detail">' + esc(e.detail) + "</div>" : "";
    return (
      '<div class="qs-error"><div class="qs-error-title">' +
      esc(e.message || "操作失败") +
      "</div>" +
      (e.code ? '<div class="qs-error-detail">错误码：' + esc(e.code) + "</div>" : "") +
      detail +
      '</div><div class="qs-action-row"><button type="button" class="qs-btn qs-btn-primary" data-action="capture">' +
      ICONS.refresh +
      '重新截图</button><button type="button" class="qs-btn qs-btn-ghost" data-action="open-options">' +
      ICONS.gear +
      "打开设置</button></div>" +
      (state.settings.provider === "web"
        ? '<div class="qs-tip">网页版模式需要保持 chat.deepseek.com 已登录。若界面临时改版，可在设置切换到自带 API Key 的模式。</div>'
        : "") +
      renderAutoCard() +
      renderFooterNote()
    );
  }

  function renderAutoView() {
    let html = "";
    if (state.lastPreview) html += '<div class="qs-preview"><img src="' + state.lastPreview + '" alt="当前题目预览"></div>';
    if (state.auto.running) {
      html +=
        '<div class="qs-status-card"><div class="qs-spinner"></div><div><div class="qs-status-title">' +
        esc(state.auto.liveText || "正在自动答题…") +
        '</div><div class="qs-status-sub">第 ' + state.auto.current + " 题 · 已自动完成 " + state.auto.completed + " 题 · 已用时 <span data-qs-elapsed>0</span> 秒</div></div></div>";
    }
    if (state.auto.error && !state.auto.running) {
      html += '<div class="qs-error" style="margin-top:10px"><div class="qs-error-title">自动答题已暂停</div>' + esc(state.auto.error) + "</div>";
    }
    if (state.lastResult) {
      html += '<div class="qs-result" style="margin-top:10px"><div class="qs-result-card">' + renderAnswerContent(state.lastResult, { actions: !state.auto.running }) + "</div></div>";
    }
    html += renderAutoCard() + renderFooterNote();
    return html;
  }

  function renderPanel() {
    if (!state.panel) return;
    const scrollEl = state.panel.querySelector(".qs-body");
    const previousScroll = scrollEl ? scrollEl.scrollTop : 0;
    let body = "";
    if (state.view === "solving") body = renderSolving();
    else if (state.view === "result") body = renderResult();
    else if (state.view === "error") body = renderError();
    else if (state.view === "auto") body = renderAutoView();
    else body = renderWelcome();
    state.panel.innerHTML =
      '<div class="qs-header"><div class="qs-logo">' +
      ICONS.bolt +
      '</div><div class="qs-heading"><div class="qs-title">截图速解</div><div class="qs-subtitle">' +
      esc(providerSubtitle()) +
      '</div></div><button type="button" class="qs-icon-btn" title="设置" aria-label="打开设置" data-action="open-options">' +
      ICONS.gear +
      '</button><button type="button" class="qs-icon-btn" title="收起助手" aria-label="收起助手" data-action="close-panel">' +
      ICONS.close +
      '</button></div><div class="qs-body">' +
      body +
      "</div>";
    const newBody = state.panel.querySelector(".qs-body");
    if (newBody) newBody.scrollTop = previousScroll;
  }

  function answerForClipboard() {
    const r = state.lastResult;
    if (!r) return "";
    let text = "";
    if (r.answers && r.answers.length) text = r.answers.map((a) => (a.label ? a.label + ". " : "") + (a.text || "")).join("\n");
    if (r.answer_text) text += (text ? "\n" : "") + r.answer_text;
    return text.trim();
  }

  async function copyAnswer() {
    const text = answerForClipboard();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      showToast("答案已复制", "success");
    } catch (_) {
      const area = document.createElement("textarea");
      area.value = text;
      area.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0";
      document.documentElement.appendChild(area);
      area.select();
      try {
        document.execCommand("copy");
        showToast("答案已复制", "success");
      } catch (error) {
        showToast("复制失败，请手动选择文本");
      }
      area.remove();
    }
  }

  async function onShadowClick(event) {
    const button = event.target && event.target.closest ? event.target.closest("[data-action],[data-overlay]") : null;
    if (!button) return;
    const overlayAction = button.getAttribute("data-overlay");
    if (overlayAction === "cancel") {
      cancelSelection();
      return;
    }
    if (overlayAction === "auto") {
      const adapter = getAutoAdapter();
      const q = adapter && adapter.getQuestion();
      finishSelection(autoQuestionRect(adapter, q));
      return;
    }
    const action = button.getAttribute("data-action");
    if (action === "capture") {
      startSelection().catch(showManualError);
    } else if (action === "close-panel") {
      state.panelOpen = false;
      updateChromeVisibility();
    } else if (action === "open-options") {
      bgSend({ type: "QS_OPEN_OPTIONS" }).catch(() => {});
    } else if (action === "toggle-setting") {
      const key = button.getAttribute("data-key");
      if (key !== "autoSelect" && key !== "autoNext") return;
      let value = !state.settings[key];
      const patch = { [key]: value };
      if (key === "autoNext" && value) patch.autoSelect = true;
      if (key === "autoSelect" && !value) patch.autoNext = false;
      button.disabled = true;
      await patchSettings(patch);
      renderPanel();
    } else if (action === "copy-answer") {
      await copyAnswer();
    } else if (action === "apply-answer") {
      if (state.busy) return;
      state.busy = true;
      button.disabled = true;
      try {
        await applyResultToPage(false);
      } finally {
        state.busy = false;
        renderPanel();
      }
    } else if (action === "learn") {
      await startLearning();
    } else if (action === "cancel-learn") {
      cancelLearning();
    } else if (action === "finish-learn") {
      await finishLearningAndRun();
    } else if (action === "auto-run") {
      await runAuto();
    } else if (action === "auto-stop") {
      stopAuto();
    }
  }

  async function buildUi() {
    const cssUrl = chrome.runtime.getURL("content/quiz.css");
    let cssText = "";
    try {
      cssText = await (await fetch(cssUrl)).text();
    } catch (_) {
      cssText = ".qs-hidden{display:none!important}.qs-panel{position:fixed;top:80px;right:20px;width:380px;z-index:2147483647;background:#fff;color:#111;padding:16px;border-radius:16px;box-shadow:0 10px 40px #0004}";
    }
    // Remove a stale host left behind if the extension was reloaded while this page stayed open.
    document.querySelectorAll("#qs-quiz-solver-host").forEach((el) => el.remove());
    const host = document.createElement("div");
    host.id = "qs-quiz-solver-host";
    host.style.cssText = "all: initial; position: fixed; inset: 0; pointer-events: none; z-index: 2147483647; visibility: visible;";
    host.style.setProperty("position", "fixed", "important");
    host.style.setProperty("inset", "0", "important");
    host.style.setProperty("pointer-events", "none", "important");
    host.style.setProperty("z-index", "2147483647", "important");
    const shadow = host.attachShadow({ mode: "open" });
    shadow.innerHTML =
      "<style>" +
      cssText +
      '</style><div class="qs-ui"><section class="qs-panel qs-hidden" aria-label="截图速解助手"></section><button type="button" class="qs-orb qs-hidden" title="打开截图速解" aria-label="打开截图速解">' +
      ICONS.bolt +
      '<span class="qs-orb-badge qs-hidden">1</span></button><div class="qs-overlay qs-hidden" tabindex="0"><div class="qs-select-tip"><span>拖动框选题目区域</span><span class="qs-tip-extra">· <kbd>Esc</kbd> 取消</span><button type="button" data-overlay="auto">识别当前题</button><button type="button" data-overlay="cancel">取消</button></div><div class="qs-select-box"><span class="qs-select-size"></span></div></div><div class="qs-toast qs-hidden" role="status"></div></div>';
    document.documentElement.appendChild(host);
    state.host = host;
    state.shadow = shadow;
    state.panel = shadow.querySelector(".qs-panel");
    state.orb = shadow.querySelector(".qs-orb");
    state.overlay = shadow.querySelector(".qs-overlay");
    state.toast = shadow.querySelector(".qs-toast");
    shadow.addEventListener("click", (event) => {
      onShadowClick(event).catch((error) => showToast(QS.naturalError(error)));
    });
    state.orb.addEventListener("click", () => {
      state.panelOpen = true;
      updateChromeVisibility();
      renderPanel();
    });
    state.overlay.addEventListener("pointerdown", onOverlayPointerDown);
    state.overlay.addEventListener("pointermove", onOverlayPointerMove);
    state.overlay.addEventListener("pointerup", onOverlayPointerUp);
    state.overlay.addEventListener("pointercancel", () => {
      state.selection.active = false;
      setOverlayBox(null);
    });
  }

  async function handleRuntimeMessage(message, sender, sendResponse) {
    if (!message || typeof message.type !== "string") return false;
    if (message.type === "QS_PING") {
      sendResponse({ ready: true, version: "1.0.5", adapter: getAutoAdapter() ? getAutoAdapter().id : null, autoRunning: state.auto.running });
      return false;
    }
    if (message.type === "QS_PROGRESS") {
      if (message.jobId && state.activeJobId === message.jobId) {
        state.progressText = message.text || state.progressText;
        if (state.view === "solving") {
          const title = state.shadow.querySelector("#qs-progress-title");
          if (title) title.textContent = state.progressText;
          else renderPanel();
        } else if (state.auto.running) {
          state.auto.liveText = state.progressText;
          renderPanel();
        }
      }
      sendResponse({ ok: true });
      return false;
    }
    initPromise
      .then(async () => {
        if (message.type === "QS_START_CAPTURE") {
          sendResponse({ ok: true });
          startSelection().catch(showManualError);
        } else if (message.type === "QS_TOGGLE_PANEL") {
          state.panelOpen = !state.panelOpen;
          if (state.panelOpen) {
            await refreshSettings();
            await refreshHotkeys();
            renderPanel();
          }
          updateChromeVisibility();
          sendResponse({ ok: true });
        } else if (message.type === "QS_SHOW_AUTO") {
          state.panelOpen = true;
          updateChromeVisibility();
          renderPanel();
          const card = state.shadow.querySelector("#qs-auto-card");
          if (card && card.scrollIntoView) card.scrollIntoView({ block: "nearest", behavior: "smooth" });
          sendResponse({ ok: true });
        } else if (message.type === "QS_START_LEARN") {
          state.panelOpen = true;
          updateChromeVisibility();
          await startLearning();
          sendResponse({ ok: true });
        } else {
          sendResponse({ ok: false, error: "unknown_message" });
        }
      })
      .catch((error) => sendResponse({ ok: false, error: QS.naturalError(error) }));
    return true;
  }

  chrome.runtime.onMessage.addListener(handleRuntimeMessage);

  async function init() {
    await buildUi();
    await Promise.all([refreshSettings(), refreshHotkeys()]);
    state.recipe = await loadRecipe();
    document.addEventListener("click", onDocumentClick, true);
    state.ready = true;
  }

  const initPromise = init().catch((error) => {
    console.error("[截图速解] 初始化失败", error);
  });
})();
