(function () {
  const QS = QSCommon;
  const $ = (id) => document.getElementById(id);
  let current = QS.normalizeSettings(null);
  let dirty = false;

  function setStatus(text, kind) {
    const el = $("saveStatus");
    el.textContent = text;
    el.className = "save-status" + (kind ? " " + kind : "");
  }

  function markDirty() {
    dirty = true;
    setStatus("有未保存的修改，点击右侧“保存设置”生效。", "dirty");
  }

  function setProviderUi(provider) {
    $("providerWebCard").classList.toggle("selected", provider === "web");
    $("providerApiCard").classList.toggle("selected", provider === "api");
    $("apiPanel").classList.toggle("disabled", provider !== "api");
    document.querySelectorAll('input[name="provider"]').forEach((el) => {
      el.checked = el.value === provider;
    });
    current.provider = provider;
  }

  function fillForm(settings) {
    current = QS.normalizeSettings(settings);
    setProviderUi(current.provider);
    $("apiBaseUrl").value = current.apiBaseUrl;
    $("apiModel").value = current.apiModel;
    $("apiKey").value = current.apiKey;
    $("apiKey").type = "password";
    $("toggleKey").textContent = "显示";
    $("autoSelect").checked = current.autoSelect;
    $("autoNext").checked = current.autoNext;
    $("maxSteps").value = String(current.maxSteps);
    $("webTimeoutSec").value = String(current.webTimeoutSec);
    $("extraInstruction").value = current.extraInstruction;
  }

  function readForm() {
    const provider = document.querySelector('input[name="provider"]:checked')?.value === "api" ? "api" : "web";
    const raw = {
      provider,
      apiBaseUrl: $("apiBaseUrl").value,
      apiModel: $("apiModel").value,
      apiKey: $("apiKey").value,
      autoSelect: $("autoSelect").checked,
      autoNext: $("autoNext").checked,
      maxSteps: $("maxSteps").value,
      webTimeoutSec: $("webTimeoutSec").value,
      extraInstruction: $("extraInstruction").value,
    };
    if (raw.autoNext) raw.autoSelect = true;
    return QS.normalizeSettings(raw);
  }

  async function loadHotkeys() {
    try {
      const commands = await chrome.commands.getAll();
      for (const item of commands || []) {
        if (item.name === "capture-question") $("hkCapture").textContent = item.shortcut || "未设置";
        if (item.name === "toggle-panel") $("hkToggle").textContent = item.shortcut || "未设置";
      }
    } catch (_) {}
  }

  async function load() {
    const stored = await chrome.storage.local.get(QS.SETTINGS_KEY);
    fillForm(stored[QS.SETTINGS_KEY] || QS.DEFAULT_SETTINGS);
    dirty = false;
    setStatus("设置已加载。修改后记得保存。", "");
    await loadHotkeys();
  }

  async function save() {
    const settings = readForm();
    if (settings.provider === "api" && !/^https?:\/\//i.test(settings.apiBaseUrl)) {
      setStatus("API Base URL 需要以 https:// 或 http:// 开头。", "err");
      return;
    }
    await chrome.storage.local.set({ [QS.SETTINGS_KEY]: settings });
    fillForm(settings);
    dirty = false;
    setStatus("已保存。新设置会在下一次解题时生效。", "ok");
  }

  async function testApi() {
    const settings = readForm();
    if (!settings.apiKey) {
      $("testStatus").textContent = "请先填写 API Key";
      $("testStatus").className = "inline-status err";
      return;
    }
    const btn = $("testApiBtn");
    btn.disabled = true;
    btn.textContent = "正在测试…";
    $("testStatus").textContent = "正在请求 " + settings.apiModel + "…";
    $("testStatus").className = "inline-status";
    try {
      const response = await chrome.runtime.sendMessage({
        type: "QS_TEST_API",
        settings: { ...settings, provider: "api" },
      });
      if (response && response.ok) {
        const d = response.data;
        $("testStatus").textContent = "连接成功 · " + d.model + " · " + (d.elapsedMs / 1000).toFixed(1) + " 秒";
        $("testStatus").className = "inline-status ok";
      } else {
        $("testStatus").textContent = QS.naturalError(response && response.error) || "测试失败";
        $("testStatus").className = "inline-status err";
      }
    } catch (error) {
      $("testStatus").textContent = QS.naturalError(error);
      $("testStatus").className = "inline-status err";
    } finally {
      btn.disabled = false;
      btn.textContent = "测试 API 连接";
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    load().catch((error) => setStatus("加载失败：" + QS.naturalError(error), "err"));
    document.querySelectorAll('input[name="provider"]').forEach((el) => {
      el.addEventListener("change", () => {
        if (el.checked) {
          setProviderUi(el.value);
          markDirty();
        }
      });
    });
    ["apiBaseUrl", "apiModel", "apiKey", "maxSteps", "webTimeoutSec", "extraInstruction"].forEach((id) => {
      $(id).addEventListener("input", markDirty);
    });
    $("autoSelect").addEventListener("change", () => {
      if (!$("autoSelect").checked) $("autoNext").checked = false;
      markDirty();
    });
    $("autoNext").addEventListener("change", () => {
      if ($("autoNext").checked) $("autoSelect").checked = true;
      markDirty();
    });
    $("toggleKey").addEventListener("click", () => {
      const input = $("apiKey");
      const reveal = input.type === "password";
      input.type = reveal ? "text" : "password";
      $("toggleKey").textContent = reveal ? "隐藏" : "显示";
    });
    $("saveBtn").addEventListener("click", () => save().catch((error) => setStatus("保存失败：" + QS.naturalError(error), "err")));
    $("testApiBtn").addEventListener("click", testApi);
    $("resetBtn").addEventListener("click", () => {
      if (!window.confirm("恢复默认值？当前表单里尚未保存的修改会被覆盖，API Key 也会被清空。")) return;
      fillForm(QS.DEFAULT_SETTINGS);
      dirty = true;
      setStatus("已恢复默认值，请点击“保存设置”。", "dirty");
    });
    $("shortcutBtn").addEventListener("click", () => {
      chrome.runtime.sendMessage({ type: "QS_OPEN_SHORTCUTS" }).catch(() => {});
    });
    window.addEventListener("beforeunload", (event) => {
      if (dirty) {
        event.preventDefault();
        event.returnValue = "";
      }
    });
  });
})();
