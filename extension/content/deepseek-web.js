(function () {
  if (globalThis.__qsDeepSeekWebBridge && globalThis.__qsDeepSeekWebBridge.version === "1.1.0") return;
  globalThis.__qsDeepSeekWebBridge = { version: "1.1.0" };

  // This bridge is intentionally stateless between ticks. The service worker owns the
  // job clock and calls QS_DS_TICK; minimized/occluded tabs throttle their own timers,
  // so no setTimeout / requestAnimationFrame is used for orchestration here.
  let session = null;

  function visible(el) {
    if (!el) return false;
    const rect = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    return rect.width > 0 && rect.height > 0 && style.display !== "none" && style.visibility !== "hidden";
  }

  function getTextarea() {
    const areas = Array.from(document.querySelectorAll("textarea"));
    return areas.find((el) => visible(el) && /DeepSeek|发送消息/i.test(el.placeholder || "")) || areas.find(visible) || areas[0] || null;
  }

  function getComposerRoot(ta) {
    let node = ta;
    for (let i = 0; i < 8 && node; i++) {
      node = node.parentElement;
      if (node && node.querySelector('input[type="file"]') && node.querySelector('[role="button"]')) return node;
    }
    return ta ? ta.parentElement.parentElement.parentElement : null;
  }

  function getSendButton(ta) {
    const root = getComposerRoot(ta);
    if (!root) return null;
    const buttons = Array.from(root.querySelectorAll('[role="button"],button'));
    return buttons.find((el) => /(?:^|\s)ds-button--primary(?:\s|$)/.test(el.className || "")) || null;
  }

  function isDisabled(button) {
    return !button || button.disabled || /ds-button--disabled/.test(button.className || "") || button.getAttribute("aria-disabled") === "true";
  }

  function fail(code, error) {
    session = null;
    return { status: "error", code: code || "DEEPSEEK_WEB_FAILED", error: error || "DeepSeek 网页版操作失败" };
  }

  function working(stage) {
    return { status: "working", stage };
  }

  function clickNewChat() {
    const nodes = Array.from(document.querySelectorAll("span,div,button"));
    const label = nodes.find((el) => {
      if (el.children.length > 0) return false;
      const text = (el.textContent || "").replace(/\s+/g, "");
      return text === "开启新对话" || text === "新建对话" || text === "开始新对话";
    });
    if (!label) return false;
    label.click();
    return true;
  }

  function dataUrlToFile(dataUrl) {
    const match = /^data:(image\/[a-z+.-]+);base64,(.+)$/i.exec(dataUrl || "");
    if (!match) throw new Error("截图格式无效");
    const mime = match[1].toLowerCase();
    const binary = atob(match[2]);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const extension = mime.includes("png") ? "png" : mime.includes("webp") ? "webp" : "jpg";
    return new File([bytes], "question-screenshot." + extension, { type: mime });
  }

  function setPrompt(ta, prompt) {
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set;
    setter.call(ta, prompt);
    ta.dispatchEvent(new Event("input", { bubbles: true }));
    ta.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function attachScreenshot(current) {
    const ta = getTextarea();
    if (!ta) return fail("DEEPSEEK_WEB_NOT_READY", "DeepSeek 输入框不可用，请刷新网页后重试");
    const root = getComposerRoot(ta);
    const input = root && root.querySelector('input[type="file"]');
    if (!input) return fail("DEEPSEEK_WEB_UPLOAD", "找不到 DeepSeek 的图片上传控件，网页界面可能已更新");
    let file;
    try {
      file = dataUrlToFile(current.imageDataUrl);
    } catch (error) {
      return fail("INVALID_IMAGE", error.message || "截图数据无法转换为图片");
    }
    const dt = new DataTransfer();
    dt.items.add(file);
    input.files = dt.files;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
    current.stage = "upload-settle";
    current.notBefore = Date.now() + 1100;
    return working("attaching");
  }

  function begin(payload) {
    session = null;
    const timeoutMs = Math.max(30000, Number(payload.timeoutMs) || 180000);
    session = {
      jobId: payload.jobId,
      prompt: payload.prompt || "",
      imageDataUrl: payload.imageDataUrl,
      startedAt: Date.now(),
      deadline: Date.now() + timeoutMs,
      stage: "preparing",
      notBefore: 0,
      beforeCount: 0,
      lastText: "",
      appearedAt: 0,
      lastChangeAt: 0,
      stageDeadline: 0,
    };
    try {
      const ta = getTextarea();
      if (!ta) {
        const pageText = (document.body && document.body.innerText) || "";
        const needLogin = /登录|注册|验证码|扫码/.test(pageText);
        return fail(needLogin ? "DEEPSEEK_WEB_LOGIN" : "DEEPSEEK_WEB_NOT_READY", needLogin ? "请先在 chat.deepseek.com 登录你的 DeepSeek 账号" : "DeepSeek 网页版尚未就绪，请确认页面能正常打开");
      }
      const existing = document.querySelectorAll(".ds-assistant-message-main-content").length;
      if (/\/a\/chat\/s\//.test(location.pathname) || existing > 0) {
        if (!clickNewChat()) return fail("DEEPSEEK_WEB_NEW_CHAT", "找不到 DeepSeek 的“开启新对话”按钮，请确认页面仍在正常登录状态");
        session.stage = "waiting-new-chat";
        session.notBefore = Date.now() + 220;
        session.stageDeadline = Date.now() + 12000;
        return working("preparing");
      }
      return attachScreenshot(session);
    } catch (error) {
      return fail(error.code, error.message || String(error));
    }
  }

  function tick(jobId) {
    if (!session || session.jobId !== jobId) return fail("STALE_JOB", "解题任务已失效，请重新截图");
    const s = session;
    const now = Date.now();
    try {
      if (now > s.deadline && s.stage !== "waiting-answer") {
        return fail("DEEPSEEK_WEB_TIMEOUT", "等待 DeepSeek 网页版响应超时，请查看网页是否正常或改用 API 模式");
      }
      switch (s.stage) {
        case "waiting-new-chat": {
          if (now < s.notBefore) return working("preparing");
          if (!document.querySelector(".ds-assistant-message-main-content") && getTextarea()) {
            s.stage = "new-chat-ready";
            s.notBefore = now + 420;
          } else if (now > s.stageDeadline) {
            return fail("DEEPSEEK_WEB_NEW_CHAT", "DeepSeek 新对话没有打开，请刷新网页后重试");
          }
          return working("preparing");
        }
        case "new-chat-ready": {
          if (now < s.notBefore) return working("preparing");
          return attachScreenshot(s);
        }
        case "upload-settle": {
          if (now < s.notBefore) return working("attaching");
          const ta = getTextarea();
          if (!ta) return fail("DEEPSEEK_WEB_NOT_READY", "DeepSeek 输入框不可用，请重试");
          setPrompt(ta, s.prompt);
          s.stage = "compose-ready";
          s.notBefore = now + 240;
          s.stageDeadline = now + 8000;
          return working("submitting");
        }
        case "compose-ready": {
          if (now < s.notBefore) return working("submitting");
          const ta = getTextarea();
          const button = getSendButton(ta);
          if (button && !isDisabled(button)) {
            s.beforeCount = document.querySelectorAll(".ds-assistant-message-main-content").length;
            button.click();
            s.stage = "checking-send";
            s.notBefore = now + 240;
            s.stageDeadline = now + 7000;
            return working("checking");
          }
          if (now > s.stageDeadline) return fail("DEEPSEEK_WEB_SEND", "DeepSeek 发送按钮不可用，截图可能没有上传成功，请重试");
          return working("submitting");
        }
        case "checking-send": {
          if (now < s.notBefore) return working("checking");
          const count = document.querySelectorAll(".ds-assistant-message-main-content").length;
          const ta = getTextarea();
          const emptied = !ta || (ta.value || "").trim() === "";
          if (count > s.beforeCount || emptied) {
            s.stage = "waiting-answer";
            s.lastText = "";
            s.appearedAt = 0;
            s.lastChangeAt = now;
            return working("waiting");
          }
          if (now > s.stageDeadline) return fail("DEEPSEEK_WEB_SEND", "消息没有发送出去，请检查 DeepSeek 网页是否正常");
          return working("checking");
        }
        case "waiting-answer": {
          const nodes = Array.from(document.querySelectorAll(".ds-assistant-message-main-content"));
          const node = nodes[nodes.length - 1];
          const text = node ? (node.innerText || "").trim() : "";
          if (text) {
            if (!s.appearedAt) s.appearedAt = now;
            if (text !== s.lastText) {
              s.lastText = text;
              s.lastChangeAt = now;
            }
            const nowSend = getSendButton(getTextarea());
            const settled = !nowSend || isDisabled(nowSend);
            if (settled && now - s.appearedAt > 1100 && now - s.lastChangeAt > 2200) {
              const result = { status: "done", rawText: text, elapsedMs: now - s.startedAt };
              session = null;
              return result;
            }
          }
          if (now > s.deadline) {
            if (s.lastText) {
              const result = { status: "done", rawText: s.lastText, elapsedMs: now - s.startedAt, partial: true };
              session = null;
              return result;
            }
            return fail("DEEPSEEK_WEB_TIMEOUT", "等待 DeepSeek 回答超时，请查看 DeepSeek 网页是否仍在生成，或改用 API 模式");
          }
          return working(s.appearedAt ? "answering" : "waiting");
        }
        default:
          return fail("DEEPSEEK_WEB_STATE", "DeepSeek 自动化状态异常，请重试");
      }
    } catch (error) {
      return fail(error.code, error.message || String(error));
    }
  }

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!message || typeof message.type !== "string") return false;
    if (message.type === "QS_DS_PING") {
      const ta = getTextarea();
      sendResponse({ ready: Boolean(ta), loggedIn: Boolean(ta), url: location.href, version: "1.1.0" });
      return false;
    }
    if (message.type === "QS_DS_BEGIN") {
      sendResponse(begin(message.payload || {}));
      return false;
    }
    if (message.type === "QS_DS_TICK") {
      sendResponse(tick(message.jobId));
      return false;
    }
    if (message.type === "QS_DS_ABORT") {
      session = null;
      sendResponse({ ok: true });
      return false;
    }
    return false;
  });
})();
