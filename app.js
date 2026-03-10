const THEME_KEY = "taskflow_theme";
const AUTH_TOKEN_KEY = "taskflow_auth_token";
const API_BASE = "/api";

const Columns = {
  TODO: "todo",
  DOING: "doing",
  DONE: "done",
};

let tasks = [];
let lists = [];
let activeFilter = "all";
let activeListId = null;
let editingTaskId = null;
let authToken = null;
let currentUser = null;

const els = {
  navItems: document.querySelectorAll(".nav-item"),
  countAll: document.getElementById("countAll"),
  countToday: document.getElementById("countToday"),
  countUpcoming: document.getElementById("countUpcoming"),
  countDone: document.getElementById("countDone"),
  todoColumn: document.getElementById("todoColumn"),
  doingColumn: document.getElementById("doingColumn"),
  doneColumn: document.getElementById("doneColumn"),
  countTodoColumn: document.getElementById("countTodoColumn"),
  countDoingColumn: document.getElementById("countDoingColumn"),
  countDoneColumn: document.getElementById("countDoneColumn"),
  quickTaskInput: document.getElementById("quickTaskInput"),
  addQuickTaskBtn: document.getElementById("addQuickTaskBtn"),
  addTaskBtn: document.getElementById("addTaskBtn"),
  clearDoneBtn: document.getElementById("clearDoneBtn"),
  viewTitle: document.getElementById("viewTitle"),
  viewSubtitle: document.getElementById("viewSubtitle"),
  userArea: document.getElementById("userArea"),
  taskModalBackdrop: document.getElementById("taskModalBackdrop"),
  modalTitle: document.getElementById("modalTitle"),
  taskForm: document.getElementById("taskForm"),
  taskTitleInput: document.getElementById("taskTitleInput"),
  taskDescriptionInput: document.getElementById("taskDescriptionInput"),
  taskDueDateInput: document.getElementById("taskDueDateInput"),
  taskPriorityInput: document.getElementById("taskPriorityInput"),
  taskListInput: document.getElementById("taskListInput"),
  closeModalBtn: document.getElementById("closeModalBtn"),
  cancelModalBtn: document.getElementById("cancelModalBtn"),
  listChips: document.getElementById("listChips"),
  addListBtn: document.getElementById("addListBtn"),
  toggleThemeBtn: document.getElementById("toggleThemeBtn"),
  template: document.getElementById("taskCardTemplate"),
  authModalBackdrop: document.getElementById("authModalBackdrop"),
  authModalTitle: document.getElementById("authModalTitle"),
  authForm: document.getElementById("authForm"),
  authEmail: document.getElementById("authEmail"),
  authNameField: document.getElementById("authNameField"),
  authName: document.getElementById("authName"),
  authPassword: document.getElementById("authPassword"),
  closeAuthModalBtn: document.getElementById("closeAuthModalBtn"),
  switchAuthModeBtn: document.getElementById("switchAuthModeBtn"),
  authSubmitBtn: document.getElementById("authSubmitBtn"),
};

function loadTheme() {
  try {
    const storedTheme = localStorage.getItem(THEME_KEY);
    if (storedTheme === "light") {
      document.body.classList.add("light");
    }
  } catch (e) {
    console.error("Errore caricando il tema", e);
  }
}

function loadAuth() {
  authToken = localStorage.getItem(AUTH_TOKEN_KEY);
  if (!authToken) {
    updateUserArea();
    return;
  }
  apiFetch("/auth/me")
    .then((data) => {
      currentUser = data.user;
      updateUserArea();
      loadData();
    })
    .catch(() => {
      authToken = null;
      localStorage.removeItem(AUTH_TOKEN_KEY);
      currentUser = null;
      updateUserArea();
    });
}

function apiFetch(path, options = {}) {
  const headers = options.headers ? { ...options.headers } : {};
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }
  return fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  }).then((res) => {
    if (!res.ok) {
      return res.json().then((body) => {
        const error = new Error(body.error || "Errore API");
        error.status = res.status;
        throw error;
      });
    }
    return res.json();
  });
}

function showToast(message) {
  let toast = document.querySelector(".toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.className = "toast";
    toast.innerHTML = `<span class="toast-pill"></span><span class="toast-message"></span>`;
    document.body.appendChild(toast);
  }
  toast.querySelector(".toast-message").textContent = message;
  toast.classList.remove("hidden");
  setTimeout(() => toast.classList.add("hidden"), 2000);
}

function openModal(taskId = null) {
  editingTaskId = taskId;
  if (taskId) {
    const t = tasks.find((x) => x.id === taskId);
    if (!t) return;
    els.modalTitle.textContent = "Modifica task";
    els.taskTitleInput.value = t.title;
    els.taskDescriptionInput.value = t.description || "";
    els.taskDueDateInput.value = t.dueDate || "";
    els.taskPriorityInput.value = t.priority || "medium";
    els.taskListInput.value = t.listId || "inbox";
  } else {
    els.modalTitle.textContent = "Nuovo task";
    els.taskForm.reset();
    els.taskPriorityInput.value = "medium";
    els.taskListInput.value = activeListId || "inbox";
  }
  els.taskModalBackdrop.classList.remove("hidden");
  setTimeout(() => els.taskTitleInput.focus(), 10);
}

function closeModal() {
  els.taskModalBackdrop.classList.add("hidden");
  editingTaskId = null;
}

function ensureColumnsEmptyClasses() {
  [els.todoColumn, els.doingColumn, els.doneColumn].forEach((col) => {
    if (!col.children.length) {
      col.classList.add("empty");
    } else {
      col.classList.remove("empty");
    }
  });
}

function updateCounts() {
  const todayStr = new Date().toISOString().slice(0, 10);
  const now = new Date(todayStr);

  const all = tasks.length;
  const today = tasks.filter((t) => t.dueDate === todayStr).length;
  const upcoming = tasks.filter((t) => {
    if (!t.dueDate) return false;
    const d = new Date(t.dueDate);
    return d > now;
  }).length;
  const done = tasks.filter((t) => t.column === Columns.DONE).length;

  els.countAll.textContent = all;
  els.countToday.textContent = today;
  els.countUpcoming.textContent = upcoming;
  els.countDone.textContent = done;

  const todoCol = tasks.filter((t) => t.column === Columns.TODO).length;
  const doingCol = tasks.filter((t) => t.column === Columns.DOING).length;
  const doneCol = done;

  els.countTodoColumn.textContent = todoCol;
  els.countDoingColumn.textContent = doingCol;
  els.countDoneColumn.textContent = doneCol;
}

function createTaskCard(task) {
  const node = els.template.content.firstElementChild.cloneNode(true);
  node.dataset.id = task.id;
  node.dataset.column = task.column;

  const checkbox = node.querySelector(".task-done");
  const titleEl = node.querySelector(".task-title");
  const descEl = node.querySelector(".task-desc");
  const metaDate = node.querySelector(".meta-date");
  const metaList = node.querySelector(".meta-list");
  const badge = node.querySelector(".badge");
  const btnEdit = node.querySelector(".btn-edit");
  const btnDelete = node.querySelector(".btn-delete");

  titleEl.textContent = task.title;
  descEl.textContent = task.description || "Nessuna descrizione";

  if (task.dueDate) {
    const d = new Date(task.dueDate + "T00:00:00");
    metaDate.textContent = d.toLocaleDateString("it-IT", {
      day: "2-digit",
      month: "short",
    });
  } else {
    metaDate.textContent = "Senza scadenza";
  }

  const list = lists.find((l) => l.id === task.listId) || lists[0];
  metaList.textContent = list ? list.name : "Inbox";

  checkbox.checked = task.column === Columns.DONE;
  if (task.column === Columns.DONE) {
    node.classList.add("done");
  }

  if (task.priority === "high") {
    badge.textContent = "Alta";
    badge.classList.add("badge-high");
  } else if (task.priority === "medium") {
    badge.textContent = "Media";
    badge.classList.add("badge-medium");
  } else {
    badge.textContent = "Bassa";
    badge.classList.add("badge-low");
  }

  checkbox.addEventListener("change", () => {
    if (checkbox.checked) {
      moveTaskToColumn(task.id, Columns.DONE);
    } else {
      moveTaskToColumn(task.id, Columns.TODO);
    }
  });

  btnEdit.addEventListener("click", () => openModal(task.id));
  btnDelete.addEventListener("click", () => {
    if (confirm("Vuoi eliminare questo task?")) {
      deleteTask(task.id);
    }
  });

  node.addEventListener("dblclick", () => openModal(task.id));

  node.addEventListener("dragstart", (e) => {
    node.classList.add("dragging");
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", task.id);
  });

  node.addEventListener("dragend", () => {
    node.classList.remove("dragging");
  });

  return node;
}

function moveTaskToColumn(taskId, column) {
  const t = tasks.find((x) => x.id === taskId);
  if (!t) return;
  updateTask(taskId, { column });
}

function renderLists() {
  els.listChips.innerHTML = "";
  els.taskListInput.innerHTML = "";

  lists.forEach((list) => {
    const chip = document.createElement("button");
    chip.className = "chip" + (activeListId === list.id ? " active" : "");
    chip.dataset.id = list.id;
    chip.innerHTML = `
      <span class="chip-dot" style="background:${list.color}"></span>
      <span>${list.name}</span>
      ${list.id !== "inbox" ? '<span class="chip-remove">×</span>' : ""}
    `;
    chip.addEventListener("click", (e) => {
      if (
        e.target.classList.contains("chip-remove") &&
        list.id !== "inbox"
      ) {
        if (confirm("Eliminare questa lista? I task resteranno in Inbox.")) {
          tasks = tasks.map((t) =>
            t.listId === list.id ? { ...t, listId: "inbox" } : t
          );
          lists = lists.filter((l) => l.id !== list.id);
          activeListId = "inbox";
          saveState();
          render();
        }
      } else {
        activeListId = activeListId === list.id ? null : list.id;
        render();
      }
    });
    els.listChips.appendChild(chip);

    const opt = document.createElement("option");
    opt.value = list.id;
    opt.textContent = list.name;
    els.taskListInput.appendChild(opt);
  });
}

function render() {
  els.todoColumn.innerHTML = "";
  els.doingColumn.innerHTML = "";
  els.doneColumn.innerHTML = "";

  let visible = tasks;

  const todayStr = new Date().toISOString().slice(0, 10);
  const todayDate = new Date(todayStr);

  if (activeFilter === "today") {
    visible = visible.filter((t) => t.dueDate === todayStr);
  } else if (activeFilter === "upcoming") {
    visible = visible.filter((t) => {
      if (!t.dueDate) return false;
      const d = new Date(t.dueDate);
      return d > todayDate;
    });
  } else if (activeFilter === "done") {
    visible = visible.filter((t) => t.column === Columns.DONE);
  }

  if (activeListId) {
    visible = visible.filter((t) => t.listId === activeListId);
  }

  visible
    .sort((a, b) => {
      const pOrder = { high: 0, medium: 1, low: 2 };
      if (pOrder[a.priority] !== pOrder[b.priority]) {
        return pOrder[a.priority] - pOrder[b.priority];
      }
      if (a.dueDate && b.dueDate) {
        return a.dueDate.localeCompare(b.dueDate);
      }
      if (a.dueDate && !b.dueDate) return -1;
      if (!a.dueDate && b.dueDate) return 1;
      return 0;
    })
    .forEach((task) => {
      const card = createTaskCard(task);
      if (task.column === Columns.TODO) {
        els.todoColumn.appendChild(card);
      } else if (task.column === Columns.DOING) {
        els.doingColumn.appendChild(card);
      } else {
        els.doneColumn.appendChild(card);
      }
    });

  ensureColumnsEmptyClasses();
  updateCounts();
  renderLists();
  updateViewHeader();
}

function updateViewHeader() {
  let title = "Tutti i task";
  let subtitle =
    "Gestisci le attività per oggi e per i prossimi giorni.";

  if (activeFilter === "today") {
    title = "Oggi";
    subtitle = "Solo i task con scadenza oggi.";
  } else if (activeFilter === "upcoming") {
    title = "Prossimi giorni";
    subtitle = "Task programmati dopo oggi.";
  } else if (activeFilter === "done") {
    title = "Completati";
    subtitle = "Tutti i task che hai già chiuso.";
  }

  if (activeListId) {
    const list = lists.find((l) => l.id === activeListId);
    if (list) {
      title += ` · ${list.name}`;
    }
  }

  els.viewTitle.textContent = title;
  els.viewSubtitle.textContent = subtitle;
}

function handleCreateOrUpdateTask(e) {
  e.preventDefault();
  const title = els.taskTitleInput.value.trim();
  if (!title) return;

  const payload = {
    title,
    description: els.taskDescriptionInput.value.trim(),
    dueDate: els.taskDueDateInput.value || null,
    priority: els.taskPriorityInput.value || "medium",
    listId: els.taskListInput.value || "inbox",
  };

  if (editingTaskId) {
    updateTask(editingTaskId, payload, () => {
      showToast("Task aggiornato");
      closeModal();
    });
  } else {
    createTask(payload, () => {
      showToast("Task creato");
      closeModal();
    });
  }
}

function handleQuickAdd() {
  const value = els.quickTaskInput.value.trim();
  if (!value) return;
  els.quickTaskInput.value = "";
  createTask(
    {
      title: value,
      description: "",
      dueDate: null,
      priority: "medium",
      listId: activeListId || "inbox",
    },
    () => {
      showToast("Task aggiunto");
    }
  );
}

function clearDoneTasks() {
  const count = tasks.filter((t) => t.column === Columns.DONE).length;
  if (!count) {
    showToast("Nessun task completato da pulire");
    return;
  }
  if (!confirm(`Rimuovere ${count} task completati?`)) return;
  apiFetch("/tasks", {
    method: "DELETE",
  })
    .then(() => {
      showToast("Task completati rimossi");
      loadData();
    })
    .catch((err) => {
      console.error(err);
      showToast("Errore nel rimuovere i task");
    });
}

function setupNav() {
  els.navItems.forEach((btn) => {
    btn.addEventListener("click", () => {
      els.navItems.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      activeFilter = btn.dataset.filter || "all";
      render();
    });
  });
}

function setupModalEvents() {
  els.addTaskBtn.addEventListener("click", () => openModal());
  els.addQuickTaskBtn.addEventListener("click", () => openModal());

  els.closeModalBtn.addEventListener("click", closeModal);
  els.cancelModalBtn.addEventListener("click", closeModal);

  els.taskModalBackdrop.addEventListener("click", (e) => {
    if (e.target === els.taskModalBackdrop) {
      closeModal();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (!els.taskModalBackdrop.classList.contains("hidden")) {
        closeModal();
      }
    }
  });

  els.taskForm.addEventListener("submit", handleCreateOrUpdateTask);
}

function setupQuickAddEvents() {
  els.quickTaskInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleQuickAdd();
    }
  });
}

function setupClearDone() {
  els.clearDoneBtn.addEventListener("click", clearDoneTasks);
}

function setupLists() {
  els.addListBtn.addEventListener("click", () => {
    const name = prompt("Nome della nuova lista:");
    if (!name) return;
    apiFetch("/lists", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: name.trim() }),
    })
      .then((list) => {
        lists.push(list);
        activeListId = list.id;
        render();
        showToast("Lista creata");
      })
      .catch((err) => {
        console.error(err);
        showToast("Errore nel creare la lista");
      });
  });
}

function setupThemeToggle() {
  els.toggleThemeBtn.addEventListener("click", () => {
    document.body.classList.toggle("light");
    const theme = document.body.classList.contains("light")
      ? "light"
      : "dark";
    localStorage.setItem(THEME_KEY, theme);
  });
}

function setupDragAndDrop() {
  const columnMap = new Map([
    [els.todoColumn, Columns.TODO],
    [els.doingColumn, Columns.DOING],
    [els.doneColumn, Columns.DONE],
  ]);

  columnMap.forEach((columnType, columnEl) => {
    columnEl.addEventListener("dragover", (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
    });

    columnEl.addEventListener("drop", (e) => {
      e.preventDefault();
      const id = e.dataTransfer.getData("text/plain");
      moveTaskToColumn(id, columnType);
    });
  });
}

function init() {
  loadTheme();
  setupAuth();
  setupNav();
  setupModalEvents();
  setupQuickAddEvents();
  setupClearDone();
  setupLists();
  setupThemeToggle();
  setupDragAndDrop();
  loadAuth();
}

function loadData() {
  if (!authToken) return;
  Promise.all([apiFetch("/lists"), apiFetch("/tasks")])
    .then(([listsData, tasksData]) => {
      lists = listsData;
      tasks = tasksData;
      if (!lists.find((l) => l.id === "inbox")) {
        lists.unshift({
          id: "inbox",
          name: "Inbox",
          color: "#6366f1",
        });
      }
      render();
    })
    .catch((err) => {
      console.error(err);
      showToast("Errore nel caricare i dati dal server");
    });
}

function createTask(payload, cb) {
  apiFetch("/tasks", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  })
    .then((task) => {
      tasks.unshift(task);
      render();
      if (cb) cb(task);
    })
    .catch((err) => {
      console.error(err);
      showToast("Errore nel creare il task");
    });
}

function updateTask(id, partial, cb) {
  apiFetch(`/tasks/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(partial),
  })
    .then((updated) => {
      const idx = tasks.findIndex((t) => t.id === id);
      if (idx !== -1) {
        tasks[idx] = updated;
      }
      render();
      if (cb) cb(updated);
    })
    .catch((err) => {
      console.error(err);
      showToast("Errore nel salvare il task");
    });
}

function deleteTask(id) {
  apiFetch(`/tasks/${id}`, {
    method: "DELETE",
  })
    .then(() => {
      tasks = tasks.filter((t) => t.id !== id);
      render();
      showToast("Task eliminato");
    })
    .catch((err) => {
      console.error(err);
      showToast("Errore nell'eliminare il task");
    });
}

function setupAuth() {
  updateUserArea();

  els.userArea.addEventListener("click", (e) => {
    const target = e.target;
    if (target.matches("[data-action='login']")) {
      openAuthModal("login");
    } else if (target.matches("[data-action='register']")) {
      openAuthModal("register");
    } else if (target.matches("[data-action='logout']")) {
      logout();
    }
  });

  els.switchAuthModeBtn.addEventListener("click", () => {
    const mode =
      els.authModalTitle.textContent === "Accedi" ? "register" : "login";
    openAuthModal(mode);
  });

  els.closeAuthModalBtn.addEventListener("click", closeAuthModal);
  els.authModalBackdrop.addEventListener("click", (e) => {
    if (e.target === els.authModalBackdrop) closeAuthModal();
  });

  els.authForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const mode =
      els.authModalTitle.textContent === "Accedi" ? "login" : "register";
    const email = els.authEmail.value.trim();
    const password = els.authPassword.value.trim();
    const name =
      mode === "register" ? els.authName.value.trim() || email : undefined;

    if (!email || !password) {
      showToast("Compila email e password");
      return;
    }

    const payload =
      mode === "register"
        ? { email, password, name }
        : { email, password };

    apiFetch(`/auth/${mode}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
      .then((data) => {
        authToken = data.token;
        localStorage.setItem(AUTH_TOKEN_KEY, authToken);
        currentUser = data.user;
        closeAuthModal();
        updateUserArea();
        loadData();
        showToast(
          mode === "register"
            ? "Registrazione completata"
            : "Accesso effettuato"
        );
      })
      .catch((err) => {
        console.error(err);
        showToast(err.message || "Errore autenticazione");
      });
  });
}

function updateUserArea() {
  if (!els.userArea) return;
  if (!currentUser) {
    els.userArea.innerHTML =
      '<button class="ghost-btn" data-action="login">Accedi</button><button class="secondary-btn" data-action="register">Registrati</button>';
  } else {
    els.userArea.innerHTML = `<span class="hint">Ciao, ${currentUser.name}</span><button class="ghost-btn" data-action="logout">Logout</button>`;
  }
}

function openAuthModal(mode) {
  els.authForm.reset();
  if (mode === "register") {
    els.authModalTitle.textContent = "Registrati";
    els.authNameField.style.display = "";
    els.authSubmitBtn.textContent = "Registrati";
    els.switchAuthModeBtn.textContent = "Hai già un account? Accedi";
  } else {
    els.authModalTitle.textContent = "Accedi";
    els.authNameField.style.display = "none";
    els.authSubmitBtn.textContent = "Accedi";
    els.switchAuthModeBtn.textContent = "Non hai un account? Registrati";
  }
  els.authModalBackdrop.classList.remove("hidden");
  setTimeout(() => els.authEmail.focus(), 10);
}

function closeAuthModal() {
  els.authModalBackdrop.classList.add("hidden");
}

function logout() {
  apiFetch("/auth/logout", {
    method: "POST",
  })
    .finally(() => {
      authToken = null;
      currentUser = null;
      localStorage.removeItem(AUTH_TOKEN_KEY);
      tasks = [];
      lists = [];
      render();
      updateUserArea();
      showToast("Logout effettuato");
    });
}

document.addEventListener("DOMContentLoaded", init);

