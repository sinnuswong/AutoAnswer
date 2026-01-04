const DEFAULT_SETTINGS = {
  apiKey: "",
  baseUrl: "https://api.openai.com",
  model: "gpt-4o-mini",
  temperature: 0,
  autoRun: false
};

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.sync.get(DEFAULT_SETTINGS, (existing) => {
    chrome.storage.sync.set(existing);
  });
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "answerQuestions") {
    answerQuestions(message.questions)
      .then((result) => sendResponse({ ok: true, result }))
      .catch((error) => {
        sendResponse({ ok: false, error: error?.message || String(error) });
      });
    return true;
  }
});

async function answerQuestions(questions) {
  const settings = await chrome.storage.sync.get(DEFAULT_SETTINGS);
  if (!settings.apiKey) {
    throw new Error("Missing API key. Set it in extension options.");
  }

  const results = [];
  for (const question of questions) {
    const response = await callModel(settings, question);
    results.push({ id: question.id, ...response });
  }
  return results;
}

async function callModel(settings, question) {
  const prompt = buildPrompt(question);
  const body = {
    model: settings.model,
    temperature: settings.temperature,
    messages: [
      {
        role: "system",
        content:
          "You answer multiple-choice questions. Respond only with valid JSON."
      },
      {
        role: "user",
        content: prompt
      }
    ]
  };

  const url = settings.baseUrl.replace(/\/$/, "") + "/v1/chat/completions";
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${settings.apiKey}`
    },
    body: JSON.stringify(body)
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`API error ${response.status}: ${text}`);
  }

  const data = await response.json();
  const content = data?.choices?.[0]?.message?.content || "";
  return parseAnswer(content, question.options.length, question.multi);
}

function buildPrompt(question) {
  const lines = question.options.map((option, idx) => `${idx + 1}. ${option}`);
  const responseSchema = question.multi
    ? "{\"answer_indices\":[0,2]}"
    : "{\"answer_index\":0}";
  return [
    `Question: ${question.question}`,
    "Options:",
    ...lines,
    "Return JSON only.",
    `Response format: ${responseSchema}`
  ].join("\n");
}

function parseAnswer(content, optionCount, multi) {
  const extracted = extractJson(content);
  if (extracted) {
    try {
      const parsed = JSON.parse(extracted);
      if (multi && Array.isArray(parsed.answer_indices)) {
        return { answer_indices: normalizeIndices(parsed.answer_indices, optionCount) };
      }
      if (!multi && Number.isInteger(parsed.answer_index)) {
        return { answer_index: normalizeIndex(parsed.answer_index, optionCount) };
      }
    } catch (error) {
      // Fall through to heuristic parsing.
    }
  }

  const fallback = heuristicAnswer(content, optionCount, multi);
  if (multi) {
    return { answer_indices: fallback };
  }
  return { answer_index: fallback[0] ?? 0 };
}

function extractJson(content) {
  const cleaned = content.replace(/```[\s\S]*?```/g, (match) => match.replace(/```/g, ""));
  const match = cleaned.match(/\{[\s\S]*\}/);
  return match ? match[0] : null;
}

function normalizeIndex(index, optionCount) {
  if (index >= 1 && index <= optionCount) {
    return index - 1;
  }
  if (index >= 0 && index < optionCount) {
    return index;
  }
  return 0;
}

function normalizeIndices(indices, optionCount) {
  const normalized = indices
    .map((value) => normalizeIndex(Number(value), optionCount))
    .filter((value) => Number.isInteger(value));
  return Array.from(new Set(normalized));
}

function heuristicAnswer(content, optionCount, multi) {
  const numbers = Array.from(content.matchAll(/(?:^|\D)(\d+)(?:\D|$)/g))
    .map((match) => Number(match[1]))
    .filter((value) => value >= 1 && value <= optionCount)
    .map((value) => value - 1);

  if (numbers.length) {
    return multi ? Array.from(new Set(numbers)) : [numbers[0]];
  }

  const letters = Array.from(content.matchAll(/\b([A-Za-z])\b/g))
    .map((match) => match[1].toUpperCase())
    .filter((letter) => letter >= "A" && letter < String.fromCharCode(65 + optionCount))
    .map((letter) => letter.charCodeAt(0) - 65);

  if (letters.length) {
    return multi ? Array.from(new Set(letters)) : [letters[0]];
  }

  return [0];
}
