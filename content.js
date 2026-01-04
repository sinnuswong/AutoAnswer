const SETTINGS_DEFAULTS = {
  autoRun: false
};

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "scanPage") {
    runScan()
      .then((result) => sendResponse(result))
      .catch((error) => {
        sendResponse({ ok: false, error: error?.message || String(error) });
      });
    return true;
  }
});

chrome.storage.sync.get(SETTINGS_DEFAULTS, (settings) => {
  if (settings.autoRun) {
    setTimeout(() => {
      runScan().catch(() => {
        // Silent failure for auto-run.
      });
    }, 600);
  }
});

async function runScan() {
  const questions = collectQuestions();
  if (!questions.length) {
    return { ok: true, found: 0, answered: 0, message: "No quiz inputs found." };
  }

  const response = await chrome.runtime.sendMessage({
    type: "answerQuestions",
    questions: questions.map((q) => ({
      id: q.id,
      question: q.question,
      options: q.options,
      multi: q.multi
    }))
  });

  if (!response?.ok) {
    return { ok: false, error: response?.error || "API error" };
  }

  const answers = response.result || [];
  let answered = 0;
  for (const answer of answers) {
    const question = questions.find((q) => q.id === answer.id);
    if (!question) continue;
    const applied = applyAnswer(question, answer);
    if (applied) answered += 1;
  }

  return { ok: true, found: questions.length, answered };
}

function collectQuestions() {
  const inputs = Array.from(
    document.querySelectorAll('input[type="radio"], input[type="checkbox"]')
  ).filter((input) => isVisible(input));

  const containerIds = new WeakMap();
  let containerCounter = 0;
  const groupMap = new Map();

  for (const input of inputs) {
    const groupKey = getGroupKey(input, containerIds, () => {
      containerCounter += 1;
      return `container_${containerCounter}`;
    });

    if (!groupMap.has(groupKey)) {
      groupMap.set(groupKey, []);
    }
    groupMap.get(groupKey).push(input);
  }

  const questions = [];
  let index = 0;

  for (const [key, groupInputs] of groupMap.entries()) {
    if (groupInputs.length < 2) continue;
    const options = groupInputs
      .map((input) => ({ input, text: getOptionText(input) }))
      .filter((option) => option.text);

    if (options.length < 2) continue;

    const questionText = getQuestionText(groupInputs[0], options.map((opt) => opt.text));
    const multi = groupInputs.some((input) => input.type === "checkbox");

    questions.push({
      id: `q_${index}_${key}`,
      question: questionText || "Select the best answer.",
      options: options.map((option) => option.text),
      optionInputs: options.map((option) => option.input),
      multi
    });
    index += 1;
  }

  return questions;
}

function getGroupKey(input, containerIds, nextContainerId) {
  const name = input.getAttribute("name");
  if (name) return `name_${name}`;

  const container = input.closest(
    "fieldset, [role='group'], [role='radiogroup'], .question, .quiz, .options, .answers, ul, ol, table"
  );
  if (container) {
    if (!containerIds.has(container)) {
      containerIds.set(container, nextContainerId());
    }
    return containerIds.get(container);
  }

  if (input.parentElement) {
    if (!containerIds.has(input.parentElement)) {
      containerIds.set(input.parentElement, nextContainerId());
    }
    return containerIds.get(input.parentElement);
  }

  return `input_${input.dataset.group || input.id || Math.random().toString(36).slice(2)}`;
}

function getOptionText(input) {
  let label = null;
  if (input.id) {
    label = document.querySelector(`label[for="${CSS.escape(input.id)}"]`);
  }
  if (!label) {
    label = input.closest("label");
  }

  let text = "";
  if (label) {
    text = label.textContent || "";
  } else if (input.getAttribute("aria-label")) {
    text = input.getAttribute("aria-label");
  } else if (input.parentElement) {
    text = input.parentElement.textContent || "";
  }

  return cleanText(text);
}

function getQuestionText(input, optionTexts) {
  const container = input.closest("fieldset, [role='group'], [role='radiogroup'], .question, .quiz");
  if (container) {
    const legend = container.querySelector("legend");
    if (legend) {
      return cleanText(legend.textContent || "");
    }

    const candidate = container.querySelector(
      ".question, .prompt, [data-question], h1, h2, h3, h4, h5, h6, p"
    );
    if (candidate) {
      const candidateText = cleanText(candidate.textContent || "");
      if (candidateText) return candidateText;
    }

    const textBefore = extractTextBeforeInput(container, input);
    if (textBefore) return textBefore;
  }

  const label = input.closest("label");
  if (label) {
    const labelText = cleanText(label.textContent || "");
    if (labelText && !optionTexts.includes(labelText)) {
      return labelText;
    }
  }

  return "";
}

function extractTextBeforeInput(container, input) {
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, null);
  let text = "";
  let node = walker.nextNode();
  while (node) {
    const position = node.compareDocumentPosition(input);
    if (position & Node.DOCUMENT_POSITION_PRECEDING) {
      break;
    }
    const snippet = cleanText(node.textContent || "");
    if (snippet) {
      text += `${snippet} `;
    }
    node = walker.nextNode();
  }
  return cleanText(text);
}

function cleanText(text) {
  return text.replace(/\s+/g, " ").trim();
}

function isVisible(element) {
  if (!element) return false;
  const rect = element.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function applyAnswer(question, answer) {
  const indices = question.multi
    ? answer.answer_indices || []
    : [answer.answer_index];

  if (!indices.length) return false;

  indices.forEach((idx) => {
    const input = question.optionInputs[idx];
    if (!input) return;
    input.checked = true;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });

  return true;
}
