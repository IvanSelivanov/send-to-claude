const box = document.getElementById("actions");

function render(settings) {
  document.getElementById("autoSend").checked = !!settings.autoSend;
  document.getElementById("maxChars").value = settings.maxChars || 40000;
  box.innerHTML = "";
  settings.actions.forEach(addRow);
}

function addRow(a = { id: "custom" + Date.now(), title: "Новое действие", template: "{text}", autoSend: true }) {
  const div = document.createElement("div");
  div.className = "action";
  div.dataset.id = a.id;
  div.innerHTML = `
    <input type="text" class="title">
    <textarea class="template"></textarea>
    <div class="row">
      <label><input type="checkbox" class="auto"> отправлять сразу</label>
      <label>контекст: <select class="ctx">
        <option value="none">не добавлять</option>
        <option value="around">блок вокруг выделения</option>
        <option value="page">вся страница</option>
      </select></label>
      <button class="del">Удалить</button>
    </div>`;
  div.querySelector(".title").value = a.title;
  div.querySelector(".template").value = a.template;
  div.querySelector(".auto").checked = !!a.autoSend;
  div.querySelector(".ctx").value = a.context || "none";
  div.querySelector(".del").onclick = () => div.remove();
  box.appendChild(div);
}

function collect() {
  return {
    autoSend: document.getElementById("autoSend").checked,
    actions: [...box.querySelectorAll(".action")].map(d => ({
      id: d.dataset.id,
      title: d.querySelector(".title").value.trim() || "Без названия",
      template: d.querySelector(".template").value,
      autoSend: d.querySelector(".auto").checked,
      context: d.querySelector(".ctx").value
    })),
    maxChars: Math.max(2000, parseInt(document.getElementById("maxChars").value, 10) || 40000)
  };
}

function flash(msg) {
  const s = document.getElementById("status");
  s.textContent = msg;
  setTimeout(() => (s.textContent = ""), 2000);
}

document.getElementById("add").onclick = () => addRow();
document.getElementById("save").onclick = async () => {
  await chrome.storage.sync.set({ settings: collect() });
  flash("Сохранено");
};
document.getElementById("reset").onclick = async () => {
  await chrome.storage.sync.remove("settings");
  render(DEFAULT_SETTINGS);
  flash("Сброшено");
};

loadSettings().then(render);
