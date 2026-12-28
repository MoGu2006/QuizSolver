(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.QSCommon = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const SETTINGS_KEY = "qs_settings_v1";
  const DEFAULT_SETTINGS = Object.freeze({
    provider: "web",
    apiBaseUrl: "https://api.deepseek.com",
    apiModel: "deepseek-flash",
    apiKey: "",
    autoSelect: false,
    autoNext: false,
    maxSteps: 20,
    webTimeoutSec: 180,
    extraInstruction: "",
  });

  function normalizeSettings(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    let base = String(src.apiBaseUrl || DEFAULT_SETTINGS.apiBaseUrl).trim().replace(/\/+$/, "");
    if (base && !/^https?:\/\//i.test(base)) base = "https://" + base;
    const steps = Number.parseInt(src.maxSteps, 10);
    const timeout = Number.parseInt(src.webTimeoutSec, 10);
    return {
      provider: src.provider === "api" ? "api" : "web",
      apiBaseUrl: base || DEFAULT_SETTINGS.apiBaseUrl,
      apiModel: String(src.apiModel || DEFAULT_SETTINGS.apiModel).trim() || DEFAULT_SETTINGS.apiModel,
      apiKey: String(src.apiKey || "").trim(),
      autoSelect: src.autoSelect === true,
      autoNext: src.autoNext === true,
      maxSteps: Number.isFinite(steps) ? Math.min(100, Math.max(1, steps)) : DEFAULT_SETTINGS.maxSteps,
      webTimeoutSec: Number.isFinite(timeout) ? Math.min(300, Math.max(45, timeout)) : DEFAULT_SETTINGS.webTimeoutSec,
      extraInstruction: String(src.extraInstruction || "").trim().slice(0, 600),
    };
  }

  function cleanText(value) {
    return String(value == null ? "" : value)
      .replace(/\u00a0/g, " ")
      .replace(/[\u200b-\u200d\ufeff]/g, "")
      .replace(/[ \t]+/g, " ")
      .replace(/\s*\n\s*/g, "\n")
      .trim();
  }

  function normalizeLabel(value) {
    const m = cleanText(value).normalize("NFKC").match(/^([A-Ha-h])(?:[.、．:：)）])?/);
    return m ? m[1].toUpperCase() : "";
  }

  function normalizeForMatch(value) {
    return cleanText(value)
      .normalize("NFKC")
      .replace(/^\s*[A-Ha-h]\s*[.、．:：)）]\s*/, "")
      .toLowerCase()
      .replace(/[\s\u3000]+/g, "")
      .replace(/[，。；：、,.!?！？;:'"“”‘’（）()\[\]【】《》<>〈〉—\-_/\\|~·]/g, "");
  }

  function diceSimilarity(a, b) {
    if (!a || !b) return 0;
    if (a === b) return 1;
    if (a.length < 2 || b.length < 2) return a === b ? 1 : 0;
    const grams = new Map();
    for (let i = 0; i < a.length - 1; i++) {
      const g = a.slice(i, i + 2);
      grams.set(g, (grams.get(g) || 0) + 1);
    }
    let hits = 0;
    for (let i = 0; i < b.length - 1; i++) {
      const g = b.slice(i, i + 2);
      const n = grams.get(g) || 0;
      if (n > 0) {
        hits++;
        grams.set(g, n - 1);
      }
    }
    return (2 * hits) / (a.length - 1 + b.length - 1);
  }

  function buildWebPrompt(extraInstruction) {
    const extra = cleanText(extraInstruction).slice(0, 600);
    return [
      "你是一个严谨的答题助手。请先仔细识别截图中的题目和全部可见选项，再独立推理并给出答案。",
      '只输出一个合法 JSON 对象，不要 Markdown 代码块，不要额外说明。格式：{"type":"single|multiple|judge|fill|short|unknown","question":"题干（可简短）","answers":[{"label":"A","text":"截图中该选项的完整原文"}],"answer_text":"非选择题的答案；选择题留空","explanation":"简洁的中文解析","confidence":0.9}',
      "规则：",
      "1. 单选 single、多选 multiple、判断 judge、填空 fill、简答/计算/论述 short；不是可回答的题目才用 unknown。",
      "2. answers 是最终正确答案列表，只放正确项，绝不能把截图里所有可见选项都写进 answers。单选 single：必须且只能有 1 个对象；多选 multiple：列出全部且仅列出正确项，通常为 2 个或以上。",
      "3. 判断 judge 只有一个答案，answers 必须且只能包含 1 个对象。先判断题干陈述本身是对还是错，再只返回代表正确结论的那一个选项：题干正确只返回“对/正确/√”对应项；题干错误只返回“错/错误/×”对应项。绝对禁止同时返回“对”和“错”两个对象，禁止把两个判断选项都列入 answers。",
      "4. answers 中每个对象的 label 是截图上显示的字母，text 是对应选项的完整原文；截图中的选项顺序可能被打乱，必须按选项内容作答，不能凭固定字母顺序猜。",
      "5. 非选择题把最终答案放在 answer_text，计算/证明/简答给出足够但精炼的步骤。",
      "6. 看不清、被截断或没有把握时降低 confidence 并在 explanation 说明，不要编造不存在的选项。",
      "7. explanation 用中文，直接给结论依据，不要输出冗长内心独白。",
      "8. 输出前自查 answers 的数量：type=single 或 type=judge 时必须恰好 1 个；只有 type=multiple 才允许 2 个及以上。示例：若判断题的“错”是选项 B，则正确输出只能是 {\"type\":\"judge\",\"answers\":[{\"label\":\"B\",\"text\":\"错\"}],...}；若“对”是选项 A 且题干正确，则只能输出 {\"type\":\"judge\",\"answers\":[{\"label\":\"A\",\"text\":\"对\"}],...}。",
      '9. JSON 字符串值内引用词语时优先使用中文引号“”；如果必须使用英文双引号，必须在每个内层引号前加反斜杠转义（写成 \\"），不能输出裸的英文双引号；字符串内不能出现原始换行。最终回答必须能被 JSON.parse 严格解析。',
      extra ? "用户附加要求：" + extra : "",
    ]
      .filter(Boolean)
      .join("\n");
  }

  function findFirstJsonObject(text) {
    const s = String(text || "");
    let start = -1;
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (start === -1) {
        if (ch === "{") {
          start = i;
          depth = 1;
          inString = false;
          escaped = false;
        }
        continue;
      }
      if (inString) {
        if (escaped) escaped = false;
        else if (ch === "\\") escaped = true;
        else if (ch === '"') inString = false;
        continue;
      }
      if (ch === '"') inString = true;
      else if (ch === "{") depth++;
      else if (ch === "}") {
        depth--;
        if (depth === 0) return s.slice(start, i + 1);
      }
    }
    return "";
  }

  // DeepSeek occasionally forgets to escape quotes inside Chinese string values, e.g.
  //   "question":""属性"面板会变化。"
  // Strict JSON.parse rejects that even though the intended object is unambiguous.
  // Repair only unescaped quotes/control characters; never evaluate model output as code.
  function repairLooseJsonStrings(text) {
    const s = String(text || "");
    let out = "";
    let inString = false;
    let escaped = false;
    let content = "";
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (!inString) {
        out += ch;
        if (ch === '"') {
          inString = true;
          escaped = false;
          content = "";
        }
        continue;
      }
      if (escaped) {
        out += ch;
        content += ch;
        escaped = false;
        continue;
      }
      if (ch === "\\") {
        out += ch;
        content += ch;
        escaped = true;
        continue;
      }
      if (ch === '"') {
        let j = i + 1;
        while (j < s.length && /\s/.test(s[j])) j++;
        const next = s[j] || "";
        const closesKey = next === ":" && /^[A-Za-z_][A-Za-z0-9_]*$/.test(content);
        const closesValue = next === "," || next === "}" || next === "]" || j >= s.length;
        if (closesKey || closesValue) {
          out += '"';
          inString = false;
          content = "";
        } else {
          // This quote belongs to the text inside the string, not to JSON syntax.
          out += '\\"';
          content += '"';
        }
        continue;
      }
      if (ch === "\n") {
        out += "\\n";
        content += "\n";
        continue;
      }
      if (ch === "\r") {
        out += "\\r";
        content += "\r";
        continue;
      }
      if (ch === "\t") {
        out += "\\t";
        content += "\t";
        continue;
      }
      if (ch.charCodeAt(0) < 0x20) {
        out += "\\u" + ch.charCodeAt(0).toString(16).padStart(4, "0");
        content += ch;
        continue;
      }
      out += ch;
      content += ch;
    }
    return out;
  }

  function parseModelJson(rawText) {
    if (rawText && typeof rawText === "object") return rawText;
    let text = cleanText(rawText);
    if (!text) return null;
    text = text
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();
    const attempts = [text];
    const obj = findFirstJsonObject(text);
    if (obj && obj !== text) attempts.push(obj);
    const repaired = repairLooseJsonStrings(text);
    if (repaired && !attempts.includes(repaired)) attempts.push(repaired);
    const repairedObj = findFirstJsonObject(repaired);
    if (repairedObj && !attempts.includes(repairedObj)) attempts.push(repairedObj);
    for (const candidate of attempts) {
      try {
        const parsed = JSON.parse(candidate);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
      } catch (_) {
        // Try the next extraction strategy.
      }
    }
    return null;
  }

  function normalizeType(value) {
    const s = cleanText(value).toLowerCase();
    if (["single", "single_choice", "single-choice", "radio", "单选", "单选题", "单项选择"].includes(s)) return "single";
    if (["multiple", "multi", "multiple_choice", "multiple-choice", "multi_choice", "checkbox", "多选", "多选题", "多项选择", "不定项"].includes(s)) return "multiple";
    if (["judge", "true_false", "truefalse", "boolean", "判断", "判断题"].includes(s)) return "judge";
    if (["fill", "blank", "填空", "填空题"].includes(s)) return "fill";
    if (["short", "essay", "answer", "calculation", "简答", "简答题", "问答", "计算", "解答", "论述"].includes(s)) return "short";
    return "unknown";
  }

  function normalizeConfidence(value) {
    if (value == null || value === "") return null;
    const s = cleanText(value);
    let n = Number.parseFloat(s);
    if (!Number.isFinite(n)) return null;
    if (s.endsWith("%") || n > 1) n /= 100;
    return Math.max(0, Math.min(1, n));
  }

  function normalizeResult(raw) {
    let r = raw;
    let parsedOk = true;
    if (typeof raw === "string") {
      r = parseModelJson(raw);
      if (!r) parsedOk = false;
    } else if (!r || typeof r !== "object") {
      parsedOk = false;
    }
    if (!parsedOk) {
      return {
        type: "unknown",
        question: "",
        answers: [],
        answer_text: cleanText(raw),
        explanation: "",
        confidence: null,
        rawText: cleanText(raw),
        parsedOk: false,
      };
    }

    let answers = [];
    const sourceAnswers = Array.isArray(r.answers) ? r.answers : r.answer != null && typeof r.answer !== "string" ? r.answer : [];
    for (const item of Array.isArray(sourceAnswers) ? sourceAnswers : []) {
      if (item == null) continue;
      if (typeof item === "string") {
        const s = cleanText(item);
        if (/^[A-Ha-h]$/.test(s) || /^[A-Ha-h][.、．:：)）]/.test(s)) {
          const parts = s.match(/^([A-Ha-h])(?:[.、．:：)）]\s*(.*))?$/);
          answers.push({ label: parts ? parts[1].toUpperCase() : "", text: parts && parts[2] ? cleanText(parts[2]) : "" });
        } else if (s) {
          answers.push({ label: "", text: s });
        }
      } else if (typeof item === "object") {
        const label = normalizeLabel(item.label ?? item.letter ?? item.key ?? item.option ?? item.id ?? "");
        const text = cleanText(item.text ?? item.content ?? item.value ?? item.answer ?? item.option_text ?? "");
        if (label || text) answers.push({ label, text });
      }
    }

    let answerText = cleanText(r.answer_text ?? r.answerText ?? r.text_answer ?? r.textAnswer ?? "");
    if (!answers.length && typeof r.answer === "string") {
      const a = cleanText(r.answer);
      if (/^[A-H](?:\s*[,，、]\s*[A-H])+$/.test(a) || /^[A-H]$/.test(a)) {
        answers = a.split(/[,，、\s]+/).filter(Boolean).map((label) => ({ label: label.toUpperCase(), text: "" }));
      } else if (a) {
        answerText = a;
      }
    }
    if (!answers.length && typeof r.option === "string" && cleanText(r.option)) {
      answers.push({ label: normalizeLabel(r.option), text: cleanText(r.option) });
    }
    const type = normalizeType(r.type ?? r.question_type ?? r.questionType);
    return {
      type,
      question: cleanText(r.question ?? r.stem ?? r.title ?? ""),
      answers,
      answer_text: answerText,
      explanation: cleanText(r.explanation ?? r.reason ?? r.analysis ?? r.rationale ?? ""),
      confidence: normalizeConfidence(r.confidence),
      rawText: typeof raw === "string" ? cleanText(raw) : "",
      parsedOk: true,
    };
  }

  function isChoiceType(type) {
    return ["single", "multiple", "judge", "unknown"].includes(type);
  }

  function typeLabel(type) {
    return (
      {
        single: "单选题",
        multiple: "多选题",
        judge: "判断题",
        fill: "填空题",
        short: "简答题",
        unknown: "待确认",
      }[type] || "待确认"
    );
  }

  function matchAnswers(result, options) {
    const opts = Array.isArray(options) ? options : [];
    const answers = result && Array.isArray(result.answers) ? result.answers : [];
    const matches = [];
    const unresolved = [];
    const used = new Set();
    for (const ans of answers) {
      const at = normalizeForMatch(ans.text || "");
      const al = normalizeLabel(ans.label || "");
      let best = null;
      let second = null;
      for (const opt of opts) {
        const ot = normalizeForMatch(opt.text || "");
        const ol = normalizeLabel(opt.label || "");
        let score = 0;
        if (at && ot) {
          if (at === ot) score = 100;
          else if ((ot.includes(at) && at.length >= 2) || (at.includes(ot) && ot.length >= 2)) {
            const ratio = Math.min(at.length, ot.length) / Math.max(at.length, ot.length);
            if (ratio >= 0.55) score = 86 + Math.round(ratio * 8);
          } else {
            const sim = diceSimilarity(at, ot);
            if (sim >= 0.68) score = Math.round(sim * 82);
          }
        }
        if (al && ol && al === ol) score = Math.max(score, at ? 55 : 68);
        if (!best || score > best.score) {
          second = best;
          best = { option: opt, score, answer: ans };
        } else if (!second || score > second.score) {
          second = { option: opt, score, answer: ans };
        }
      }
      const threshold = at ? 72 : 68;
      const clearWinner = best && best.score >= threshold && (!second || best.score - second.score >= 3 || best.score === 100);
      const duplicate = best && used.has(best.option.label || best.option.text);
      if (clearWinner && !duplicate) {
        used.add(best.option.label || best.option.text);
        matches.push({ answer: ans, option: best.option, score: best.score });
      } else {
        unresolved.push(ans);
      }
    }
    return { matches, unresolved };
  }

  function naturalError(err) {
    if (!err) return "未知错误";
    if (typeof err === "string") return err;
    return cleanText(err.message || err.error || err.errstr || String(err));
  }

  function uid(prefix) {
    const rand = Math.random().toString(36).slice(2, 9);
    return (prefix || "id") + "-" + Date.now().toString(36) + "-" + rand;
  }

  return {
    SETTINGS_KEY,
    DEFAULT_SETTINGS,
    normalizeSettings,
    cleanText,
    normalizeLabel,
    normalizeForMatch,
    diceSimilarity,
    buildWebPrompt,
    parseModelJson,
    normalizeType,
    normalizeResult,
    isChoiceType,
    typeLabel,
    matchAnswers,
    naturalError,
    uid,
  };
});
