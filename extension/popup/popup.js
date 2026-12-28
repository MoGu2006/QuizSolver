(function () {
  const QS = QSCommon;
  const $ = (id) => document.getElementById(id);
  let settings = null;

  function showError(message) {
    const el = $("errorLine");
    el.textContent = message || "";
    el.classList.toggle("hidden", !message);
  }

  function shortcutFor(commands, name, fallback) {
    const item = (commands || []).find((c) => c.name === name);
    return (item && item.shortcut) || fallback;
  }

  async function sendAndClose(message) {
    showError("");
    try {
      const response = await chrome.runtime.sendMessage(message);
      if (!response || !response.ok) throw new Error((response && response.error && response.error.message) || "当前页面暂时不可用");
      window.close();
    } catch (error) {
      showError(QS.naturalError(error));
    }
  }

  async function init() {
    try {
      const [commands, settingsResponse, tabs] = await Promise.all([
        chrome.commands.getAll(),
        chrome.runtime.sendMessage({ type: "QS_GET_PUBLIC_SETTINGS" }),
        chrome.tabs.query({ active: true, currentWindow: true }),
      ]);
      settings = QS.normalizeSettings(settingsResponse && settingsResponse.settings);
      settings.hasApiKey = Boolean(settingsResponse && settingsResponse.settings && settingsResponse.settings.hasApiKey);
      $("captureHotkey").textContent = shortcutFor(commands, "capture-question", "未设置");
      if (settings.provider === "web") {
        $("providerLine").textContent = "DeepSeek 网页版 · 无需 API Key";
      } else {
        $("providerLine").textContent = settings.hasApiKey
          ? settings.apiModel + " · 已配置自有 Key"
          : settings.apiModel + " · 尚未配置 API Key";
      }
      const tab = tabs && tabs[0];
      const url = (tab && tab.url) || "";
      const dot = $("pageDot");
      if (!/^https?:/i.test(url)) {
        dot.classList.add("warn");
        $("pageLine").textContent = "当前不是普通网页，请先切到答题或题目页面";
        $("captureBtn").disabled = true;
        $("panelBtn").disabled = true;
        $("autoBtn").disabled = true;
      } else if (/^https:\/\/(?:onlineexamh5new|wisdom-mooc|hiexam)\.zhihuishu\.com\//i.test(url)) {
        dot.classList.add("ready");
        $("pageLine").textContent = "已识别智慧树页面：支持截图解题、选项匹配与自动下一题";
      } else {
        dot.classList.add("ready");
        $("pageLine").textContent = "当前页面可用：截图解题；部分页面支持示范学习自动答题";
      }
    } catch (error) {
      $("providerLine").textContent = "读取配置失败";
      showError(QS.naturalError(error));
    }
  }

  $("captureBtn").addEventListener("click", () => sendAndClose({ type: "QS_TRIGGER_CAPTURE" }));
  $("panelBtn").addEventListener("click", () => sendAndClose({ type: "QS_TOGGLE_PANEL" }));
  $("autoBtn").addEventListener("click", () => sendAndClose({ type: "QS_SHOW_AUTO" }));
  $("openOptionsIcon").addEventListener("click", () => {
    chrome.runtime.openOptionsPage();
    window.close();
  });
  $("openOptions").addEventListener("click", () => {
    chrome.runtime.openOptionsPage();
    window.close();
  });
  document.addEventListener("DOMContentLoaded", init);
})();
