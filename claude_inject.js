// Работает на claude.ai: вставляет подготовленный промпт в поле ввода и (если включено) отправляет.
(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));

  let pending = null;
  for (let i = 0; i < 3 && !pending; i++) {
    try { pending = await chrome.runtime.sendMessage({ type: "getPending" }); } catch (e) { return; }
    if (!pending) await sleep(400);
  }
  if (!pending || !pending.prompt) return;

  async function waitFor(selector, timeout = 20000) {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      const el = document.querySelector(selector);
      if (el) return el;
      await sleep(200);
    }
    return null;
  }

  const editor = await waitFor('div[contenteditable="true"], textarea');
  if (!editor) {
    await navigator.clipboard?.writeText(pending.prompt).catch(() => {});
    alert("Send to Claude: не нашёл поле ввода. Текст скопирован в буфер — вставьте его вручную (Cmd+V).");
    return;
  }

  await sleep(300);
  editor.focus();

  // 1) Имитируем вставку — редактор claude.ai корректно обрабатывает переносы строк,
  //    а длинный текст сам превращает во вложение «Pasted content».
  let inserted = false;
  try {
    const dt = new DataTransfer();
    dt.setData("text/plain", pending.prompt);
    const ev = new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true });
    editor.dispatchEvent(ev);
    await sleep(300);
    inserted = (editor.innerText || editor.value || "").trim().length > 0 ||
               !!document.querySelector('[data-testid*="file"], [data-testid*="attachment"]');
  } catch (e) {}

  // 2) Запасной вариант.
  if (!inserted) {
    if (editor.tagName === "TEXTAREA") {
      editor.value = pending.prompt;
      editor.dispatchEvent(new Event("input", { bubbles: true }));
    } else {
      document.execCommand("insertText", false, pending.prompt);
    }
  }

  // Курсор в конец — чтобы сразу дописать вопрос.
  try {
    const sel = window.getSelection();
    sel.selectAllChildren(editor);
    sel.collapseToEnd();
  } catch (e) {}

  if (!pending.autoSend) return;

  const start = Date.now();
  while (Date.now() - start < 10000) {
    const btn = document.querySelector(
      'button[aria-label="Send message"], button[aria-label*="Send"], button[aria-label*="Отправ"]'
    );
    if (btn && !btn.disabled) { btn.click(); return; }
    await sleep(250);
  }
})();
