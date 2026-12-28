/* global QSCommon */
importScripts("shared/common.js");

const QS = QSCommon;
const jobs = new Map();
let solvingLock = false;

chrome.runtime.onInstalled.addListener(async () => {
  try {
    const stored = await chrome.storage.local.get(QS.SETTINGS_KEY);
    if (!stored[QS.SETTINGS_KEY]) {
      await chrome.storage.local.set({ [QS.SETTINGS_KEY]: QS.DEFAULT_SETTINGS });
    }
  } catch (error) {
    console.warn("[截图速解] 初始化设置失败", error);
  }
});

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function getSettings() {
  const stored = await chrome.storage.local.get(QS.SETTINGS_KEY);
  return QS.normalizeSettings(stored[QS.SETTINGS_KEY]);
}

function publicSettings(settings) {
  const copy = { ...settings };
  copy.hasApiKey = Boolean(settings.apiKey);
  delete copy.apiKey;
  return copy;
}

function normalizeError(error, fallbackCode) {
  if (error && error.__qsError) return error;
  const wrapped = new Error(QS.naturalError(error) || "操作失败");
  wrapped.code = (error && error.code) || fallbackCode || "QS_ERROR";
  wrapped.detail = error && error.detail ? String(error.detail) : "";
  wrapped.__qsError = true;
  return wrapped;
}

function qsError(code, message, detail) {
  const error = new Error(message);
  error.code = code;
  error.detail = detail || "";
  error.__qsError = true;
  return error;
}

function serializeError(error) {
  const e = normalizeError(error);
  return { code: e.code || "QS_ERROR", message: e.message || String(e), detail: e.detail || "" };
}

async function getActiveTab() {
  const tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (!tabs[0] || !tabs[0].id) throw qsError("NO_ACTIVE_TAB", "没有找到当前标签页");
  return tabs[0];
}

async function ensureQuizContent(tabId) {
  try {
    const pong = await chrome.tabs.sendMessage(tabId, { type: "QS_PING" });
    if (pong && pong.ready) return;
  } catch (_) {
    // Not injected yet.
  }
  await chrome.scripting.executeScript({
    target: { tabId },
    files: ["shared/common.js", "content/quiz.js"],
  });
  await sleep(80);
  const pong = await chrome.tabs.sendMessage(tabId, { type: "QS_PING" });
  if (!pong || !pong.ready) throw qsError("INJECT_FAILED", "无法在当前页面启动解题助手");
}

async function sendToTab(tabId, message) {
  try {
    return await chrome.tabs.sendMessage(tabId, message);
  } catch (error) {
    throw qsError("TAB_UNAVAILABLE", "当前页面不可用，请刷新页面后重试", QS.naturalError(error));
  }
}

async function triggerOnActiveTab(command) {
  const tab = await getActiveTab();
  if (!/^https?:/i.test(tab.url || "")) {
    throw qsError("UNSUPPORTED_PAGE", "请在普通网页或答题页面上使用");
  }
  await ensureQuizContent(tab.id);
  if (command === "capture") return sendToTab(tab.id, { type: "QS_START_CAPTURE" });
  if (command === "toggle") return sendToTab(tab.id, { type: "QS_TOGGLE_PANEL" });
  if (command === "auto") return sendToTab(tab.id, { type: "QS_SHOW_AUTO" });
  if (command === "learn") return sendToTab(tab.id, { type: "QS_START_LEARN" });
  return { ok: false };
}

chrome.commands.onCommand.addListener((command) => {
  if (command === "capture-question") {
    triggerOnActiveTab("capture").catch(async (error) => {
      console.warn("[截图速解] 快捷键调用失败", QS.naturalError(error));
      // If the command is pressed on a restricted page, there is no content-script panel to notify.
    });
  } else if (command === "toggle-panel") {
    triggerOnActiveTab("toggle").catch(() => {});
  }
});

async function captureVisibleTab(sender) {
  const tab = sender && sender.tab;
  if (!tab || !tab.id || !tab.windowId) throw qsError("NO_TAB_CONTEXT", "找不到截图来源标签页");
  const current = await chrome.tabs.get(tab.id);
  const active = await chrome.tabs.query({ active: true, windowId: tab.windowId });
  if (!active[0] || active[0].id !== tab.id) {
    throw qsError("TAB_NOT_ACTIVE", "请保持答题标签页在最前面，再重新截图");
  }
  try {
    const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: "png" });
    if (!dataUrl) throw new Error("浏览器没有返回截图");
    return { ok: true, dataUrl };
  } catch (error) {
    throw qsError("CAPTURE_FAILED", "截图失败，请点击一下答题页面后重试", QS.naturalError(error));
  }
}

async function sendProgress(jobId, stage, text) {
  const job = jobs.get(jobId);
  if (!job || !job.tabId) return;
  try {
    await chrome.tabs.sendMessage(job.tabId, { type: "QS_PROGRESS", jobId, stage, text });
  } catch (_) {
    // The page may have navigated or the panel may have been closed.
  }
}

async function findOrCreateDeepSeekTab() {
  // Keep a dedicated, visible helper window. Chromium heavily throttles timers and
  // rendering in minimized windows / hidden tabs, which can delay DOM automation by
  // a minute or more. A small unfocused popup stays responsive and never steals focus.
  try {
    const saved = await chrome.storage.session.get("qs_deepseek_helper_window");
    const windowId = saved && saved.qs_deepseek_helper_window;
    if (windowId) {
      try {
        const win = await chrome.windows.get(windowId, { populate: true });
        const tab = (win.tabs || []).find((item) => item.url && item.url.startsWith("https://chat.deepseek.com/"));
        if (tab && tab.id) return tab;
      } catch (_) {
        // The helper window was closed; create a new one below.
      }
    }
  } catch (_) {
    // storage.session is unavailable only on very old Chromium versions.
  }
  const createdWindow = await chrome.windows.create({
    url: "https://chat.deepseek.com/",
    type: "popup",
    focused: false,
    width: 520,
    height: 760,
  });
  try {
    await chrome.storage.session.set({ qs_deepseek_helper_window: createdWindow.id });
  } catch (_) {}
  let tabs = createdWindow.tabs || [];
  if (!tabs.length) tabs = await chrome.tabs.query({ windowId: createdWindow.id });
  const tab = tabs.find((item) => item.url && item.url.startsWith("https://chat.deepseek.com/")) || tabs[0];
  if (!tab || !tab.id) throw qsError("DEEPSEEK_WEB_NOT_READY", "无法打开 DeepSeek 网页版辅助窗口");
  return tab;
}

async function waitForTabReady(tabId, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const tab = await chrome.tabs.get(tabId);
      if (tab.status === "complete" && tab.url && tab.url.startsWith("https://chat.deepseek.com/")) return tab;
    } catch (_) {
      // Tab might still be initializing.
    }
    await sleep(350);
  }
  throw qsError("DEEPSEEK_WEB_TIMEOUT", "DeepSeek 网页版加载超时，请确认网络连接");
}

async function ensureDeepSeekContent(tabId) {
  try {
    const pong = await chrome.tabs.sendMessage(tabId, { type: "QS_DS_PING" });
    if (pong && pong.ready && pong.version === "1.1.0") return pong;
  } catch (_) {
    // Inject below.
  }
  await chrome.scripting.executeScript({ target: { tabId }, files: ["content/deepseek-web.js"] });
  await sleep(180);
  let lastError;
  for (let i = 0; i < 3; i++) {
    try {
      const pong = await chrome.tabs.sendMessage(tabId, { type: "QS_DS_PING" });
      if (pong && pong.ready && pong.version === "1.1.0") return pong;
    } catch (error) {
      lastError = error;
    }
    await sleep(250);
  }
  throw qsError("DEEPSEEK_WEB_NOT_READY", "请先在 Edge 打开 chat.deepseek.com 并登录，再重试", QS.naturalError(lastError));
}

async function solveWithDeepSeekWeb(job, settings) {
  await sendProgress(job.id, "web-open", "正在连接 DeepSeek 网页版…");
  const tab = await findOrCreateDeepSeekTab();
  let ready;
  try {
    ready = await ensureDeepSeekContent(tab.id);
  } catch (error) {
    throw normalizeError(error, "DEEPSEEK_WEB_NOT_READY");
  }
  if (!ready.loggedIn) {
    throw qsError("DEEPSEEK_WEB_LOGIN", "请先在 chat.deepseek.com 登录你的 DeepSeek 账号");
  }
  await sendProgress(job.id, "web-upload", "正在上传题目截图到 DeepSeek…");
  const timeoutMs = settings.webTimeoutSec * 1000;
  const stageText = {
    preparing: "正在新建 DeepSeek 对话…",
    attaching: "正在上传题目截图到 DeepSeek…",
    submitting: "截图已附加，正在提交问题…",
    checking: "问题已发送，等待 DeepSeek 接收…",
    waiting: "DeepSeek 正在阅读并解答，请稍候…",
    answering: "已收到回答，正在等待输出完成…",
  };
  let begin;
  try {
    begin = await chrome.tabs.sendMessage(tab.id, {
      type: "QS_DS_BEGIN",
      payload: {
        jobId: job.id,
        prompt: QS.buildWebPrompt(settings.extraInstruction),
        imageDataUrl: job.imageDataUrl,
        timeoutMs,
      },
    });
  } catch (error) {
    throw qsError("DEEPSEEK_WEB_BRIDGE", "无法连接 DeepSeek 网页桥接，请刷新 chat.deepseek.com 后重试", QS.naturalError(error));
  }
  if (!begin || begin.status === "error") {
    throw qsError((begin && begin.code) || "DEEPSEEK_WEB_FAILED", (begin && begin.error) || "DeepSeek 网页版没有开始处理请求");
  }
  if (begin.status === "done" && begin.rawText) {
    return { rawText: begin.rawText, model: "DeepSeek 网页版", elapsedMs: begin.elapsedMs || 0 };
  }
  let lastStage = "";
  if (begin.stage) {
    lastStage = begin.stage;
    if (stageText[begin.stage]) await sendProgress(job.id, "web-" + begin.stage, stageText[begin.stage]);
  }
  const deadline = Date.now() + timeoutMs + 15000;
  while (Date.now() < deadline) {
    // The clock lives in the service worker, not in the possibly minimized helper tab.
    await sleep(280);
    let tick;
    try {
      tick = await chrome.tabs.sendMessage(tab.id, { type: "QS_DS_TICK", jobId: job.id });
    } catch (error) {
      await chrome.tabs.sendMessage(tab.id, { type: "QS_DS_ABORT", jobId: job.id }).catch(() => {});
      throw qsError("DEEPSEEK_WEB_BRIDGE", "与 DeepSeek 网页的连接中断，请保持该标签页打开后重试", QS.naturalError(error));
    }
    if (!tick) continue;
    if (tick.status === "done") {
      if (!tick.rawText || !QS.cleanText(tick.rawText)) throw qsError("EMPTY_WEB_ANSWER", "DeepSeek 网页版返回了空内容，请重试");
      return { rawText: tick.rawText, model: "DeepSeek 网页版", elapsedMs: tick.elapsedMs || Date.now() - job.startedAt };
    }
    if (tick.status === "error") {
      throw qsError(tick.code || "DEEPSEEK_WEB_FAILED", tick.error || "DeepSeek 网页版没有返回答案");
    }
    if (tick.stage && tick.stage !== lastStage) {
      lastStage = tick.stage;
      if (stageText[tick.stage]) await sendProgress(job.id, "web-" + tick.stage, stageText[tick.stage]);
    }
  }
  await chrome.tabs.sendMessage(tab.id, { type: "QS_DS_ABORT", jobId: job.id }).catch(() => {});
  throw qsError("DEEPSEEK_WEB_TIMEOUT", "等待 DeepSeek 网页版响应超时，请查看该网页是否仍在生成，或改用 API 模式");
}

function extractApiText(data) {
  const message = data && data.choices && data.choices[0] && data.choices[0].message;
  if (!message) return "";
  const content = message.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part === "string" ? part : part && (part.text || part.content || "")))
      .join("");
  }
  return "";
}

async function apiFetch(settings, body, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(settings.apiBaseUrl + "/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + settings.apiKey,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const raw = await response.text();
    let data = null;
    try {
      data = JSON.parse(raw);
    } catch (_) {
      data = null;
    }
    if (!response.ok) {
      const msg =
        (data && data.error && (data.error.message || data.error.code || data.error.type)) ||
        (data && (data.message || data.msg || data.errstr)) ||
        raw.slice(0, 400) ||
        response.statusText;
      const error = qsError("API_HTTP_" + response.status, "API 请求失败（HTTP " + response.status + "）：" + msg, raw.slice(0, 1200));
      error.httpStatus = response.status;
      throw error;
    }
    if (!data) throw qsError("API_INVALID_RESPONSE", "API 返回的不是 JSON，请检查 API 地址是否正确");
    return data;
  } catch (error) {
    if (error && error.name === "AbortError") {
      throw qsError("API_TIMEOUT", "API 请求超时，请检查网络或更换更快的模型");
    }
    if (error && error.__qsError) throw error;
    throw qsError("API_NETWORK_ERROR", "无法连接 API：" + QS.naturalError(error));
  } finally {
    clearTimeout(timer);
  }
}

async function callCompatibleApi(settings, options) {
  const isOfficial = /^https:\/\/api\.deepseek\.com(?:\/|$)/i.test(settings.apiBaseUrl);
  const messages = [];
  if (options.system) messages.push({ role: "system", content: options.system });
  let userContent = options.prompt;
  if (options.imageDataUrl) {
    userContent = [
      { type: "text", text: options.prompt },
      { type: "image_url", image_url: { url: options.imageDataUrl, detail: "high" } },
    ];
  }
  messages.push({ role: "user", content: userContent });
  const baseBody = {
    model: settings.apiModel,
    messages,
    stream: false,
    temperature: 0.1,
    max_tokens: options.maxTokens || 4096,
  };
  const firstBody = { ...baseBody };
  if (isOfficial) {
    firstBody.thinking = { type: "disabled" };
    if (options.jsonMode) firstBody.response_format = { type: "json_object" };
  } else if (options.jsonMode) {
    firstBody.response_format = { type: "json_object" };
  }
  let data;
  try {
    data = await apiFetch(settings, firstBody, options.timeoutMs || 120000);
  } catch (error) {
    if (error.httpStatus === 400 && (firstBody.thinking || firstBody.response_format)) {
      // Some OpenAI-compatible gateways reject optional DeepSeek / JSON-mode fields.
      data = await apiFetch(settings, baseBody, options.timeoutMs || 120000);
    } else {
      throw error;
    }
  }
  const text = extractApiText(data);
  if (!text || !QS.cleanText(text)) {
    const finish = data && data.choices && data.choices[0] && data.choices[0].finish_reason;
    throw qsError("API_EMPTY_RESPONSE", "模型没有返回文本" + (finish ? "（finish_reason: " + finish + "）" : ""));
  }
  return { rawText: text, model: data.model || settings.apiModel, usage: data.usage || null };
}

async function solveWithApi(job, settings) {
  if (!settings.apiKey) throw qsError("API_KEY_MISSING", "还没有配置 API Key，请打开扩展设置填写");
  await sendProgress(job.id, "api-request", "正在请求 " + settings.apiModel + " 解题…");
  const response = await callCompatibleApi(settings, {
    system: "你是一个严谨的答题助手。严格遵守用户要求的输出格式，只输出一个 JSON 对象。",
    prompt: QS.buildWebPrompt(settings.extraInstruction),
    imageDataUrl: job.imageDataUrl,
    jsonMode: true,
    maxTokens: 4096,
    timeoutMs: 120000,
  });
  return response;
}

async function handleSolve(message, sender) {
  if (!sender.tab || !sender.tab.id) throw qsError("NO_TAB_CONTEXT", "找不到请求来源");
  if (solvingLock) throw qsError("SOLVER_BUSY", "上一条题目还在解答中，请稍等");
  if (!message.imageDataUrl || !/^data:image\/(png|jpeg|webp);base64,/i.test(message.imageDataUrl)) {
    throw qsError("INVALID_IMAGE", "截图数据无效，请重新框选");
  }
  const job = {
    id: message.jobId || QS.uid("job"),
    tabId: sender.tab.id,
    startedAt: Date.now(),
    imageDataUrl: message.imageDataUrl,
  };
  solvingLock = true;
  jobs.set(job.id, job);
  try {
    const settings = await getSettings();
    let solved;
    if (settings.provider === "api") solved = await solveWithApi(job, settings);
    else solved = await solveWithDeepSeekWeb(job, settings);
    await sendProgress(job.id, "parse", "正在整理答案…");
    const result = QS.normalizeResult(solved.rawText);
    const elapsedMs = Date.now() - job.startedAt;
    return {
      ok: true,
      result,
      meta: {
        provider: settings.provider,
        model: solved.model || (settings.provider === "api" ? settings.apiModel : "DeepSeek 网页版"),
        elapsedMs,
        usage: solved.usage || null,
      },
    };
  } finally {
    jobs.delete(job.id);
    solvingLock = false;
  }
}

async function testApiConnection(candidate) {
  const settings = QS.normalizeSettings(candidate);
  if (!settings.apiKey) throw qsError("API_KEY_MISSING", "请先填写 API Key");
  const started = Date.now();
  const response = await callCompatibleApi(settings, {
    system: "",
    prompt: "请只回复：连接成功",
    jsonMode: false,
    maxTokens: 24,
    timeoutMs: 45000,
  });
  return { ok: true, reply: response.rawText.slice(0, 120), model: response.model, elapsedMs: Date.now() - started };
}

async function handleMessage(message, sender) {
  switch (message && message.type) {
    case "QS_TRIGGER_CAPTURE":
      return { ok: true, data: await triggerOnActiveTab("capture") };
    case "QS_TOGGLE_PANEL":
      return { ok: true, data: await triggerOnActiveTab("toggle") };
    case "QS_SHOW_AUTO":
      return { ok: true, data: await triggerOnActiveTab("auto") };
    case "QS_START_LEARN_FROM_POPUP":
      return { ok: true, data: await triggerOnActiveTab("learn") };
    case "QS_CAPTURE_VISIBLE":
      return await captureVisibleTab(sender);
    case "QS_SOLVE":
      return await handleSolve(message, sender);
    case "QS_GET_PUBLIC_SETTINGS":
      return { ok: true, settings: publicSettings(await getSettings()) };
    case "QS_PATCH_SETTINGS": {
      const settings = await getSettings();
      const next = QS.normalizeSettings({ ...settings, ...(message.patch || {}) });
      await chrome.storage.local.set({ [QS.SETTINGS_KEY]: next });
      return { ok: true, settings: publicSettings(next) };
    }
    case "QS_OPEN_OPTIONS":
      await chrome.runtime.openOptionsPage();
      return { ok: true };
    case "QS_TEST_API": {
      const started = Date.now();
      try {
        return { ok: true, data: await testApiConnection(message.settings) };
      } catch (error) {
        return { ok: false, error: serializeError(error), elapsedMs: Date.now() - started };
      }
    }
    case "QS_DS_PROGRESS": {
      if (message.jobId) await sendProgress(message.jobId, message.stage, message.text);
      return { ok: true };
    }
    case "QS_OPEN_SHORTCUTS": {
      const isEdge = /Edg\//i.test(navigator.userAgent || "");
      const url = (isEdge ? "edge://extensions/shortcuts" : "chrome://extensions/shortcuts");
      await chrome.tabs.create({ url });
      return { ok: true };
    }
    default:
      return undefined;
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message.type !== "string" || !message.type.startsWith("QS_")) return false;
  if (message.type === "QS_PING" || message.type === "QS_DS_PING") return false;
  handleMessage(message, sender)
    .then((response) => sendResponse(response))
    .catch((error) => sendResponse({ ok: false, error: serializeError(error) }));
  return true;
});
