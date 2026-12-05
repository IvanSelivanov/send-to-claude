importScripts("defaults.js");

const PARENT_ID = "send-to-claude";

async function buildMenus() {
  await chrome.contextMenus.removeAll();
  const settings = await loadSettings();
  chrome.contextMenus.create({ id: PARENT_ID, title: "Claude", contexts: ["selection"] });
  for (const a of settings.actions) {
    chrome.contextMenus.create({
      id: "act:" + a.id,
      parentId: PARENT_ID,
      title: a.title,
      contexts: ["selection"]
    });
  }
  chrome.contextMenus.create({ id: "sep", parentId: PARENT_ID, type: "separator", contexts: ["selection"] });
  chrome.contextMenus.create({ id: "options", parentId: PARENT_ID, title: "Настройки…", contexts: ["selection"] });
}

chrome.runtime.onInstalled.addListener(buildMenus);
chrome.runtime.onStartup.addListener(buildMenus);
chrome.storage.onChanged.addListener((changes) => { if (changes.settings) buildMenus(); });

// Собираем со страницы выделение (с переносами строк) и окружающий контекст.
// info.selectionText Chrome отдаёт без переносов — используем его только как запасной вариант.
function collectFromPage(maxChars) {
  const clip = (t, n) => (t || "").replace(/\n{3,}/g, "\n\n").trim().slice(0, n);
  let text = "", anchor = null;
  const el = document.activeElement;
  if (el && (el.tagName === "TEXTAREA" || (el.tagName === "INPUT" && /^(text|search|url)$/i.test(el.type)))) {
    text = el.value.substring(el.selectionStart, el.selectionEnd);
    anchor = el;
  }
  if (!text && window.getSelection) {
    const sel = window.getSelection();
    text = sel.toString();
    if (sel.rangeCount) {
      const n = sel.getRangeAt(0).commonAncestorContainer;
      anchor = n.nodeType === 1 ? n : n.parentElement;
    }
  }
  if (!text) return null;

  // Блок вокруг: поднимаемся по DOM, пока текста не станет достаточно.
  let around = "";
  if (anchor) {
    let node = anchor;
    const want = Math.max(text.length * 3, 1500);
    while (node && node !== document.body) {
      const t = node.innerText || node.value || "";
      if (t.length >= want || /^(PRE|TABLE|ARTICLE|SECTION|MAIN)$/.test(node.tagName)) { around = t; break; }
      node = node.parentElement;
    }
    if (around.length > 12000) {
      const i = around.indexOf(text.slice(0, 200));
      const from = Math.max(0, (i < 0 ? 0 : i) - 5000);
      around = around.slice(from, from + 12000);
    }
  }

  // Подсказки, специфичные для GitHub и похожих сайтов.
  const meta = [];
  if (location.hostname.endsWith("github.com")) {
    const t = document.querySelector(".js-issue-title, [data-testid='issue-title'], bdi.markdown-title");
    if (t) meta.push("Заголовок: " + t.innerText.trim());
    let n = anchor;
    while (n && n !== document.body) {
      const path = n.getAttribute && (n.getAttribute("data-path") || n.getAttribute("data-tagsearch-path"));
      if (path) { meta.push("Файл: " + path); break; }
      const hdr = n.querySelector && n.querySelector(".file-info a[title], [data-testid='file-name'], .file-header [title]");
      if (hdr && n.tagName !== "BODY" && (n.className || "").toString().includes("file")) {
        meta.push("Файл: " + (hdr.getAttribute("title") || hdr.innerText).trim()); break;
      }
      n = n.parentElement;
    }
    const bc = document.querySelector("#file-name-id, [data-testid='breadcrumbs-filename']");
    if (bc && !meta.some(m => m.startsWith("Файл"))) meta.push("Файл: " + bc.innerText.trim());
  }

  const main = document.querySelector("main, article, [role=main]") || document.body;
  return {
    text,
    around: clip(around, 12000),
    page: clip(main.innerText, maxChars),
    meta: meta.join("\n")
  };
}

async function getSelectionFromTab(tabId, frameId, maxChars) {
  try {
    const results = await chrome.scripting.executeScript({
      target: frameId != null ? { tabId, frameIds: [frameId] } : { tabId, allFrames: true },
      func: collectFromPage,
      args: [maxChars]
    });
    const found = results.map(r => r.result).filter(Boolean);
    return found.sort((a, b) => b.text.length - a.text.length)[0] || null;
  } catch (e) {
    return null; // chrome://, встроенный PDF-просмотрщик и т. п.
  }
}

function fill(template, vars) {
  return template.replace(/\{(text|url|title|around|page|meta)\}/g, (_, k) => vars[k] ?? "");
}

function contextBlock(mode, data, tab) {
  if (mode === "none" || !data) return "";
  const head = `\n\n---\nКонтекст: страница «${tab?.title || ""}» (${tab?.url || ""})` + (data.meta ? "\n" + data.meta : "");
  if (mode === "around" && data.around && data.around.length > data.text.length + 20)
    return head + "\nОкружающий фрагмент, в котором находится выделенное:\n<context>\n" + data.around + "\n</context>";
  if (mode === "page" && data.page)
    return head + "\nТекст страницы:\n<page>\n" + data.page + "\n</page>";
  return data.meta ? head : "";
}

async function sendToClaude(actionId, tab, fallbackText, frameId) {
  const settings = await loadSettings();
  const action = settings.actions.find(a => a.id === actionId);
  if (!action) return;

  const data = (tab && tab.id != null) ? await getSelectionFromTab(tab.id, frameId, settings.maxChars || 40000) : null;
  const text = ((data && data.text) || fallbackText || "").trim();
  if (!text) return;
  if (data) data.text = text;

  const vars = { text, url: tab?.url || "", title: tab?.title || "",
                 around: data?.around || "", page: data?.page || "", meta: data?.meta || "" };
  let prompt = fill(action.template, vars);
  const usesCtx = /\{(around|page)\}/.test(action.template);
  if (!usesCtx) prompt += contextBlock(action.context || "none", data, tab);
  const autoSend = settings.autoSend || !!action.autoSend;

  const newTab = await chrome.tabs.create({
    url: "https://claude.ai/new",
    index: tab ? tab.index + 1 : undefined
  });
  await chrome.storage.session.set({ ["pending:" + newTab.id]: { prompt, autoSend, ts: Date.now() } });
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === "options") return chrome.runtime.openOptionsPage();
  if (typeof info.menuItemId === "string" && info.menuItemId.startsWith("act:")) {
    sendToClaude(info.menuItemId.slice(4), tab, info.selectionText, info.frameId);
  }
});

chrome.commands.onCommand.addListener(async (command, tab) => {
  if (!tab) [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (command === "ask-claude") sendToClaude("ask", tab);
  if (command === "review-code") sendToClaude("review", tab);
});

// Скрипт на claude.ai забирает подготовленный промпт для своей вкладки.
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.type !== "getPending" || !sender.tab) return;
  const key = "pending:" + sender.tab.id;
  chrome.storage.session.get(key).then(async (data) => {
    const p = data[key];
    if (p) await chrome.storage.session.remove(key);
    sendResponse(p && Date.now() - p.ts < 120000 ? p : null);
  });
  return true;
});
