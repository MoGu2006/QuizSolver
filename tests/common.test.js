const assert = require("node:assert/strict");
const QS = require("../extension/shared/common.js");

// Settings normalization and key handling.
const normalized = QS.normalizeSettings({
  provider: "api",
  apiBaseUrl: "https://api.deepseek.com/",
  apiKey: "  sk-test-secret  ",
  autoNext: true,
  maxSteps: "200",
  webTimeoutSec: "5",
});
assert.equal(normalized.provider, "api");
assert.equal(normalized.apiBaseUrl, "https://api.deepseek.com");
assert.equal(normalized.apiKey, "sk-test-secret");
assert.equal(normalized.maxSteps, 100);
assert.equal(normalized.webTimeoutSec, 45);
assert.equal(QS.normalizeSettings({ provider: "evil" }).provider, "web");

// Prompt contract.
const prompt = QS.buildWebPrompt("解析简短一点");
assert.match(prompt, /只输出一个合法 JSON 对象/);
assert.match(prompt, /不要 Markdown 代码块/);
assert.match(prompt, /标签顺序|选项顺序可能被打乱/);
assert.match(prompt, /解析简短一点/);
assert.match(prompt, /判断 judge 只有一个答案/);
assert.match(prompt, /必须且只能包含 1 个对象/);
assert.match(prompt, /绝对禁止同时返回“对”和“错”/);
assert.match(prompt, /必须恰好 1 个/);
assert.match(prompt, /type=multiple 才允许 2 个及以上/);
assert.match(prompt, /内层引号前加反斜杠转义/);

// Standard single-choice JSON response parsing (synthetic example).
const sampleSingleReply = `{"type":"single","question":"在 HTTP 协议中，用于表示请求资源未找到的状态码是（ ）。","answers":[{"label":"B","text":"404 Not Found"}],"answer_text":"","explanation":"HTTP 404 表示服务器无法找到请求的资源。","confidence":0.95}`;
const parsedSingle = QS.normalizeResult(sampleSingleReply);
assert.equal(parsedSingle.parsedOk, true);
assert.equal(parsedSingle.type, "single");
assert.equal(parsedSingle.answers[0].label, "B");
assert.equal(parsedSingle.answers[0].text, "404 Not Found");
assert.equal(parsedSingle.confidence, 0.95);
assert.match(parsedSingle.explanation, /404/);

// Loose JSON repair: inner unescaped quotes must be repaired into a valid judge result,
// rather than falling back to raw "unknown" text.
const unescapedQuotesReply = `{"type":"judge","question":"在常见编辑器中，"撤销"功能通常对应快捷键 Ctrl+Z。","answers":[{"label":"对","text":"对"}],"answer_text":"","explanation":"大多数桌面编辑器将"撤销"操作默认绑定到 Ctrl+Z（macOS 为 Cmd+Z），因此陈述正确。","confidence":0.95}`;
assert.throws(() => JSON.parse(unescapedQuotesReply));
const repairedJudge = QS.normalizeResult(unescapedQuotesReply);
assert.equal(repairedJudge.parsedOk, true);
assert.equal(repairedJudge.type, "judge");
assert.equal(repairedJudge.answers.length, 1);
assert.equal(repairedJudge.answers[0].text, "对");
assert.match(repairedJudge.explanation, /"撤销"操作/);
assert.equal(repairedJudge.confidence, 0.95);
const repairedMatch = QS.matchAnswers(repairedJudge, [{ label: "A", text: "对" }, { label: "B", text: "错" }]);
assert.equal(repairedMatch.matches.length, 1);
assert.equal(repairedMatch.matches[0].option.label, "A");
assert.equal(repairedMatch.unresolved.length, 0);

// Raw newlines inside an explanation string are tolerated too.
const multilineReply = '{"type":"judge","answers":[{"label":"B","text":"错"}],"explanation":"第一行\n第二行"}';
const repairedMultiline = QS.normalizeResult(multilineReply);
assert.equal(repairedMultiline.parsedOk, true);
assert.equal(repairedMultiline.answers[0].text, "错");
assert.match(repairedMultiline.explanation, /第一行\n第二行/);

// Code fences and surrounding prose are tolerated.
const fenced = QS.normalizeResult('好的，解答如下：\n```json\n{"type":"多选题","answers":[{"label":"A","text":"甲"},{"label":"C","text":"丙"}],"confidence":"80%"}\n```');
assert.equal(fenced.parsedOk, true);
assert.equal(fenced.type, "multiple");
assert.equal(fenced.answers.length, 2);
assert.equal(fenced.confidence, 0.8);

// Matching is based on option content, not positional letters.
const shuffledOptions = [
  { label: "A", text: "200 OK" },
  { label: "B", text: "404 Not Found" },
  { label: "C", text: "500 Internal Server Error" },
  { label: "D", text: "301 Moved Permanently" },
];
let match = QS.matchAnswers(parsedSingle, shuffledOptions);
assert.equal(match.unresolved.length, 0);
assert.equal(match.matches[0].option.label, "B");
assert.equal(match.matches[0].score, 100);

// Even if the screenshot letter differs because DOM order changed, exact text still wins.
const reordered = [
  { label: "A", text: "404 Not Found" },
  { label: "B", text: "200 OK" },
  { label: "C", text: "301 Moved Permanently" },
  { label: "D", text: "500 Internal Server Error" },
];
match = QS.matchAnswers(parsedSingle, reordered);
assert.equal(match.matches[0].option.label, "A");
assert.equal(match.unresolved.length, 0);

// Whitespace, full-width spacing and punctuation do not defeat matching.
const noisy = [{ label: "C", text: " 200 OK，请求\u00a0成功 " }, { label: "D", text: "404 Not Found。" }];
match = QS.matchAnswers({ type: "single", answers: [{ label: "D", text: "404 Not Found" }] }, noisy);
assert.equal(match.matches[0].option.label, "D");

// Multiple choice matches every correct item by text.
const multi = QS.normalizeResult('{"type":"multiple","answers":[{"label":"B","text":"支持版本回退与分支管理"},{"label":"D","text":"采用分布式本地仓库架构"}]}');
const multiOptions = [
  { label: "A", text: "支持版本回退与分支管理" },
  { label: "B", text: "必须全程联网才能提交代码" },
  { label: "C", text: "采用分布式本地仓库架构" },
  { label: "D", text: "仅支持单人本地文本编辑" },
];
match = QS.matchAnswers(multi, multiOptions);
assert.equal(match.matches.length, 2);
assert.deepEqual(match.matches.map((m) => m.option.label), ["A", "C"]);

// Text without an answer object falls back cleanly and is never treated as a choice selection.
const raw = QS.normalizeResult("模型只返回了一段普通文字");
assert.equal(raw.parsedOk, false);
assert.equal(raw.answers.length, 0);
assert.equal(raw.type, "unknown");
assert.equal(raw.answer_text, "模型只返回了一段普通文字");

// No option is selected when the answer text is unrelated.
match = QS.matchAnswers({ type: "single", answers: [{ label: "", text: "完全无关的选项" }] }, shuffledOptions);
assert.equal(match.matches.length, 0);
assert.equal(match.unresolved.length, 1);

console.log("common.test.js: all assertions passed");
