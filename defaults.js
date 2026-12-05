// Шаблоны промптов. {text} — выделенный фрагмент, {url} — адрес страницы, {title} — заголовок,
// {around} — блок вокруг выделения, {page} — текст страницы, {meta} — файл/заголовок PR на GitHub.
// context: "none" | "around" | "page" — что дописать в конец промпта, если в шаблоне нет {around}/{page}.
const DEFAULT_SETTINGS = {
  autoSend: false,
  maxChars: 40000,
  actions: [
    {
      id: "ask",
      context: "page",
      title: "Спросить про выделенное…",
      template: "Вопрос про выделенный фрагмент. Ниже есть контекст страницы — учитывай его.\n\nВыделено:\n```\n{text}\n```\n\nМой вопрос: ",
      autoSend: false
    },
    {
      id: "explain",
      context: "around",
      title: "Объяснить",
      template: "Объясни простыми словами, что здесь написано/происходит:\n\n```\n{text}\n```",
      autoSend: true
    },
    {
      id: "review",
      context: "around",
      title: "Ревью кода",
      template: "Сделай код-ревью этого фрагмента. Найди баги, потенциальные проблемы (безопасность, производительность, граничные случаи), плохие практики и предложи исправленный вариант:\n\n```\n{text}\n```",
      autoSend: true
    },
    {
      id: "gh-reply",
      context: "page",
      title: "Черновик ответа (GitHub/почта/чат)",
      template: "Помоги написать ответ на это сообщение. Учитывай всю переписку/обсуждение со страницы ниже. Дай готовый текст ответа (на языке обсуждения), без лишних пояснений.\n\nСообщение, на которое отвечаю:\n> {text}",
      autoSend: true
    },
    {
      id: "translate",
      context: "none",
      title: "Перевести на русский",
      template: "Переведи на русский язык, сохранив смысл и форматирование:\n\n{text}",
      autoSend: true
    },
    {
      id: "summarize",
      context: "none",
      title: "Кратко пересказать",
      template: "Перескажи кратко, главные мысли списком:\n\n{text}",
      autoSend: true
    }
  ]
};

async function loadSettings() {
  const { settings } = await chrome.storage.sync.get("settings");
  return settings && Array.isArray(settings.actions) ? settings : DEFAULT_SETTINGS;
}
