const STORAGE_KEY = "babystep_app_v1";
const MAX_GOALS = 30;
const MAX_FOCUS = 5;

const SERIOUSNESS_LABEL = {
  high: "🔥 かなり本気",
  medium: "⚡ そこそこ本気",
  low: "🌱 ゆるくやりたい",
};

const SERIOUSNESS_WEIGHT = {
  high: 3,
  medium: 2,
  low: 1,
};

function toDateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseDateKey(key) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function timeToMinutes(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

function minutesToTime(mins) {
  const h = String(Math.floor(mins / 60)).padStart(2, "0");
  const m = String(mins % 60).padStart(2, "0");
  return `${h}:${m}`;
}

function createSampleState() {
  const today = new Date();
  const todayKey = toDateKey(today);
  const dow = today.getDay();

  return {
    goals: [
      {
        id: "g1",
        title: "基本情報技術者試験の過去問を1日10問解く",
        seriousness: "high",
        deadline: "2027年春",
        isFocus: true,
        steps: [
          { id: "s1", title: "過去問サイトを1つ開いて科目Aを1問解く", minutes: 5, done: false },
          { id: "s2", title: "間違えた問題の解説を1つ読んでメモする", minutes: 10, done: false },
        ],
      },
      {
        id: "g2",
        title: "Pythonで小さなツールを作ってGitHubに上げる",
        seriousness: "medium",
        deadline: "春休み中",
        isFocus: true,
        steps: [
          { id: "s3", title: "作りたいミニツールの要件を3行メモする", minutes: 5, done: false },
          { id: "s4", title: "入力を受け取って結果を出す関数を1つ書く", minutes: 15, done: false },
        ],
      },
      {
        id: "g3",
        title: "毎日15分のストレッチと夜散歩を続ける",
        seriousness: "low",
        deadline: "習慣化",
        isFocus: true,
        steps: [
          { id: "s5", title: "靴を履いて外の空気を3分吸いに行く", minutes: 5, done: false },
        ],
      },
    ],
    events: [
      {
        id: "e1",
        title: "大学・作業タイム",
        start: "09:00",
        end: "12:00",
        repeat: "weekly",
        weekday: dow,
        anchorDate: todayKey,
      },
      {
        id: "e2",
        title: "隔週ミーティング・整理",
        start: "14:00",
        end: "15:30",
        repeat: "biweekly",
        weekday: (dow + 2) % 7,
        anchorDate: todayKey,
      },
    ],
    chat: [
      {
        role: "ai",
        text: "みどちゃん、おかえり！今の空き時間や気分に合わせて、今日すぐ動けるベビーステップを一緒に組もう。",
      },
    ],
    settings: {
      geminiApiKey: "",
    },
  };
}

let state = loadState();
let currentTab = "tab-home";
let viewYear = new Date().getFullYear();
let viewMonth = new Date().getMonth();
let selectedDateKey = toDateKey(new Date());
let pendingEventMode = "single";

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createSampleState();
    const parsed = JSON.parse(raw);
    return {
      ...createSampleState(),
      ...parsed,
      settings: { ...createSampleState().settings, ...(parsed.settings || {}) },
    };
  } catch {
    return createSampleState();
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function generateLocalSteps(title, seriousness) {
  const clean = title.trim();
  const baseMins = seriousness === "high" ? 10 : seriousness === "medium" ? 10 : 5;
  return [
    {
      id: "st_" + Date.now() + "_1",
      title: `「${clean}」の関連ページや資料を1つ開く`,
      minutes: 5,
      done: false,
    },
    {
      id: "st_" + Date.now() + "_2",
      title: `「${clean}」の最初の一手を小さくやってみる`,
      minutes: baseMins,
      done: false,
    },
    {
      id: "st_" + Date.now() + "_3",
      title: `やったことを1行メモして次に繋げる`,
      minutes: 5,
      done: false,
    },
  ];
}

async function generateStepsWithOptionalAI(goal) {
  const apiKey = state.settings.geminiApiKey?.trim();
  if (!apiKey) {
    return generateLocalSteps(goal.title, goal.seriousness);
  }

  try {
    const prompt = `目標「${goal.title}」（本気度: ${SERIOUSNESS_LABEL[goal.seriousness]}）を、初心者でも今すぐ始められる小さなベビーステップ3つに分解してください。各ステップは所要時間（5〜20分の整数）を付けてください。余計な前置きは省き、次のJSON配列形式のみで返してください:
[{"title":"ステップ内容","minutes":10}]`;

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
        }),
      }
    );
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    const match = text.match(/\[[\s\S]*\]/);
    if (match) {
      const list = JSON.parse(match[0]);
      if (Array.isArray(list) && list.length > 0) {
        return list.slice(0, 4).map((item, idx) => ({
          id: `st_${Date.now()}_${idx}`,
          title: String(item.title || `${goal.title} の一歩 ${idx + 1}`),
          minutes: Math.max(3, Math.min(60, Number(item.minutes) || 10)),
          done: false,
        }));
      }
    }
  } catch (e) {
    console.warn("Gemini API fallback:", e);
  }
  return generateLocalSteps(goal.title, goal.seriousness);
}

function getEventsForDate(dateKey) {
  const targetDate = parseDateKey(dateKey);
  const targetDow = targetDate.getDay();
  const msPerDay = 24 * 60 * 60 * 1000;

  return state.events.filter((ev) => {
    if (ev.repeat === "single") {
      return ev.date === dateKey;
    }
    if (ev.repeat === "weekly") {
      return ev.weekday === targetDow;
    }
    if (ev.repeat === "biweekly") {
      if (ev.weekday !== targetDow) return false;
      const anchor = parseDateKey(ev.anchorDate || dateKey);
      const diffWeeks = Math.round((targetDate - anchor) / (7 * msPerDay));
      return Math.abs(diffWeeks) % 2 === 0;
    }
    return false;
  });
}

function calculateFreeSlots(dateKey, dayStart = "08:00", dayEnd = "23:00") {
  const startMin = timeToMinutes(dayStart);
  const endMin = timeToMinutes(dayEnd);
  const events = getEventsForDate(dateKey)
    .map((ev) => ({
      s: Math.max(startMin, timeToMinutes(ev.start)),
      e: Math.min(endMin, timeToMinutes(ev.end)),
    }))
    .filter((item) => item.e > item.s)
    .sort((a, b) => a.s - b.s);

  const merged = [];
  for (const item of events) {
    if (!merged.length || item.s > merged[merged.length - 1].e) {
      merged.push({ ...item });
    } else {
      merged[merged.length - 1].e = Math.max(merged[merged.length - 1].e, item.e);
    }
  }

  const freeSlots = [];
  let cursor = startMin;
  for (const busy of merged) {
    if (busy.s > cursor) {
      freeSlots.push({
        start: minutesToTime(cursor),
        end: minutesToTime(busy.s),
        minutes: busy.s - cursor,
      });
    }
    cursor = Math.max(cursor, busy.e);
  }
  if (endMin > cursor) {
    freeSlots.push({
      start: minutesToTime(cursor),
      end: minutesToTime(endMin),
      minutes: endMin - cursor,
    });
  }

  const totalFreeMinutes = freeSlots.reduce((acc, s) => acc + s.minutes, 0);
  return { freeSlots, totalFreeMinutes };
}

function getGoalProgress(goal) {
  if (!goal.steps || goal.steps.length === 0) return 0;
  const doneCount = goal.steps.filter((s) => s.done).length;
  return Math.round((doneCount / goal.steps.length) * 100);
}

function getRecommendedAction(totalFreeMinutes) {
  const focusGoals = state.goals.filter((g) => g.isFocus);
  const pool = focusGoals.length > 0 ? focusGoals : state.goals;

  const candidates = [];
  for (const goal of pool) {
    for (const step of goal.steps || []) {
      if (!step.done) {
        candidates.push({
          goal,
          step,
          score: (SERIOUSNESS_WEIGHT[goal.seriousness] || 1) * 100 - step.minutes,
        });
      }
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.score - a.score);

  if (totalFreeMinutes > 0 && totalFreeMinutes <= 20) {
    const quick = candidates.find((c) => c.step.minutes <= totalFreeMinutes);
    if (quick) return quick;
  }
  return candidates[0];
}

function renderAll() {
  renderHome();
  renderGoals();
  renderCalendar();
  renderChat();
  saveState();
}

function renderHome() {
  const todayKey = toDateKey(new Date());
  const { freeSlots, totalFreeMinutes } = calculateFreeSlots(todayKey);

  const badge = document.getElementById("free-time-badge");
  const hours = Math.floor(totalFreeMinutes / 60);
  const mins = totalFreeMinutes % 60;
  badge.textContent = `空き時間: ${hours > 0 ? `${hours}時間` : ""}${mins}分`;

  const rec = getRecommendedAction(totalFreeMinutes);
  const nextBox = document.getElementById("next-action-box");
  if (!rec) {
    nextBox.innerHTML = `<p class="muted">未完了のベビーステップがありません。「目標(30)」タブから目標やステップを追加しよう！</p>`;
  } else {
    nextBox.innerHTML = `
      <div>
        <div class="muted">${escapeHtml(rec.goal.title)}（${SERIOUSNESS_LABEL[rec.goal.seriousness]}）</div>
        <div class="next-action-title">${escapeHtml(rec.step.title)}</div>
        <span class="minutes-tag">⏱️ 約${rec.step.minutes}分</span>
      </div>
      <button type="button" class="btn btn-primary btn-sm" onclick="toggleStepDone('${rec.goal.id}', '${rec.step.id}')">完了にする</button>
    `;
  }

  const focusGoals = state.goals.filter((g) => g.isFocus);
  document.getElementById("focus-count-label").textContent = `${focusGoals.length} / ${MAX_FOCUS}`;
  const focusList = document.getElementById("focus-goals-list");

  if (focusGoals.length === 0) {
    focusList.innerHTML = `<p class="muted">「集中5つ」に選ばれた目標はまだありません。</p>`;
  } else {
    focusList.innerHTML = focusGoals
      .map((g) => {
        const pct = getGoalProgress(g);
        return `
          <div class="goal-item">
            <div class="goal-item-top">
              <div>
                <div class="goal-name">${escapeHtml(g.title)}</div>
                <div class="goal-meta">${SERIOUSNESS_LABEL[g.seriousness]}${g.deadline ? ` ・ 期限: ${escapeHtml(g.deadline)}` : ""}</div>
              </div>
              <span class="pill">${pct}%</span>
            </div>
            <div class="progress-track">
              <div class="progress-fill" style="width:${pct}%"></div>
            </div>
          </div>
        `;
      })
      .join("");
  }

  const stepsList = document.getElementById("today-steps-list");
  const allSteps = [];
  for (const g of state.goals) {
    for (const s of g.steps || []) {
      allSteps.push({ goal: g, step: s });
    }
  }

  if (allSteps.length === 0) {
    stepsList.innerHTML = `<p class="muted">ステップがまだありません。</p>`;
  } else {
    stepsList.innerHTML = allSteps
      .map(
        ({ goal, step }) => `
        <div class="step-item ${step.done ? "done" : ""}">
          <div class="step-left">
            <input type="checkbox" ${step.done ? "checked" : ""} onchange="toggleStepDone('${goal.id}', '${step.id}')" />
            <div>
              <div class="step-text">${escapeHtml(step.title)}</div>
              <div class="step-sub">${escapeHtml(goal.title)}</div>
            </div>
          </div>
          <span class="minutes-tag">${step.minutes}分</span>
        </div>
      `
      )
      .join("");
  }

  if (freeSlots.length > 0 && currentTab === "tab-home") {
    document.getElementById("header-subtitle").textContent =
      `次の空き枠: ${freeSlots[0].start}〜${freeSlots[0].end}（${freeSlots[0].minutes}分）`;
  }
}

function renderGoals() {
  document.getElementById("total-goals-label").textContent = `${state.goals.length} / ${MAX_GOALS}個`;
  const listEl = document.getElementById("all-goals-list");

  if (state.goals.length === 0) {
    listEl.innerHTML = `<p class="muted">目標がまだ登録されていません。</p>`;
    return;
  }

  listEl.innerHTML = state.goals
    .map((g) => {
      const pct = getGoalProgress(g);
      return `
        <div class="goal-item">
          <div class="goal-item-top">
            <div>
              <div class="goal-name">${escapeHtml(g.title)}</div>
              <div class="goal-meta">${SERIOUSNESS_LABEL[g.seriousness]}${g.deadline ? ` ・ 期限: ${escapeHtml(g.deadline)}` : ""} ・ 進捗 ${pct}%</div>
            </div>
            <button type="button" class="btn-ghost" onclick="deleteGoal('${g.id}')">削除</button>
          </div>
          <div class="progress-track">
            <div class="progress-fill" style="width:${pct}%"></div>
          </div>
          <div class="goal-actions">
            <button type="button" class="btn btn-sm btn-secondary" onclick="toggleFocusGoal('${g.id}')">
              ${g.isFocus ? "★ 集中中（外す）" : "☆ 集中5つに入れる"}
            </button>
            <button type="button" class="btn btn-sm btn-primary" onclick="decomposeGoal('${g.id}')">
              ✨ ステップ分解
            </button>
          </div>
          <div class="stack mt-12">
            ${(g.steps || [])
              .map(
                (s) => `
              <div class="step-item ${s.done ? "done" : ""}">
                <div class="step-left">
                  <input type="checkbox" ${s.done ? "checked" : ""} onchange="toggleStepDone('${g.id}', '${s.id}')" />
                  <span class="step-text">${escapeHtml(s.title)}</span>
                </div>
                <span class="minutes-tag">${s.minutes}分</span>
              </div>
            `
              )
              .join("")}
          </div>
        </div>
      `;
    })
    .join("");
}

function renderCalendar() {
  const titleEl = document.getElementById("cal-month-title");
  titleEl.textContent = `${viewYear}年${viewMonth + 1}月`;

  const gridEl = document.getElementById("calendar-grid");
  const firstDay = new Date(viewYear, viewMonth, 1);
  const startDow = firstDay.getDay();
  const startDate = new Date(viewYear, viewMonth, 1 - startDow);
  const todayKey = toDateKey(new Date());

  const cells = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + i);
    const key = toDateKey(d);
    const isOutside = d.getMonth() !== viewMonth;
    const isToday = key === todayKey;
    const isSelected = key === selectedDateKey;
    const evs = getEventsForDate(key);
    const { totalFreeMinutes } = calculateFreeSlots(key);

    const dots = evs
      .slice(0, 3)
      .map((ev) => `<span class="cal-dot ${ev.repeat === "biweekly" ? "biweekly" : ev.repeat === "weekly" ? "fixed" : ""}"></span>`)
      .join("");

    const freeHours = Math.floor(totalFreeMinutes / 60);
    cells.push(`
      <button type="button" class="cal-cell ${isOutside ? "outside" : ""} ${isToday ? "today" : ""} ${isSelected ? "selected" : ""}" onclick="selectDate('${key}')">
        <span class="cal-day-num">${d.getDate()}</span>
        <div class="cal-dots">${dots}</div>
        <span class="cal-free-mini">${freeHours}h空</span>
      </button>
    `);
  }
  gridEl.innerHTML = cells.join("");

  const selDate = parseDateKey(selectedDateKey);
  const label = `${selDate.getMonth() + 1}/${selDate.getDate()}(${["日", "月", "火", "水", "木", "金", "土"][selDate.getDay()]})`;
  document.getElementById("selected-day-heading").textContent = `🗓️ ${label} の予定を追加`;
  document.getElementById("day-events-heading").textContent = `📌 ${label} の予定一覧`;

  const { freeSlots, totalFreeMinutes } = calculateFreeSlots(selectedDateKey);
  const summaryEl = document.getElementById("selected-day-summary");
  const slotText = freeSlots.length
    ? freeSlots.map((s) => `${s.start}〜${s.end}（${s.minutes}分）`).join(" / ")
    : "空き枠なし";
  summaryEl.innerHTML = `
    <strong>${label} の空き時間合計：${totalFreeMinutes}分</strong><br/>
    <span>${slotText}</span>
  `;

  const evs = getEventsForDate(selectedDateKey);
  const evListEl = document.getElementById("day-events-list");
  if (evs.length === 0) {
    evListEl.innerHTML = `<p class="muted">この日の予定はありません。</p>`;
  } else {
    evListEl.innerHTML = evs
      .map((ev) => {
        const tagClass =
          ev.repeat === "weekly" ? "tag-fixed" : ev.repeat === "biweekly" ? "tag-biweekly" : "tag-single";
        const tagName =
          ev.repeat === "weekly" ? "毎週" : ev.repeat === "biweekly" ? "隔週" : "単発";
        return `
          <div class="step-item">
            <div>
              <span class="${tagClass}">${tagName}</span>
              <span class="step-text">${escapeHtml(ev.title)}</span>
              <div class="step-sub">${ev.start} 〜 ${ev.end}</div>
            </div>
            <button type="button" class="btn-ghost" onclick="deleteEvent('${ev.id}')">削除</button>
          </div>
        `;
      })
      .join("");
  }
}

function renderChat() {
  const box = document.getElementById("chat-messages");
  box.innerHTML = state.chat
    .map(
      (m) => `
      <div class="msg ${m.role === "user" ? "msg-user" : "msg-ai"}">${escapeHtml(m.text)}</div>
    `
    )
    .join("");
  box.scrollTop = box.scrollHeight;
}

function buildLocalChatReply(userText) {
  const todayKey = toDateKey(new Date());
  const { totalFreeMinutes } = calculateFreeSlots(todayKey);
  const focusGoals = state.goals.filter((g) => g.isFocus);
  const topTitle = focusGoals[0]?.title || state.goals[0]?.title || "目標";

  if (userText.includes("疲れ") || userText.includes("眠") || userText.includes("しんど")) {
    return `今日は無理しなくてOK！空き時間は${totalFreeMinutes}分あるけれど、まずは「${topTitle}」を3〜5分だけ触るか、画面を閉じて休むだけでも十分前進だよ。`;
  }
  if (userText.includes("順番") || userText.includes("優先")) {
    const names = focusGoals.map((g, i) => `${i + 1}. ${g.title}（${SERIOUSNESS_LABEL[g.seriousness]}）`).join("\n");
    return `今日の空き時間は${totalFreeMinutes}分。本気度が高いものから順に進めるのがおすすめだよ：\n${names || "目標を登録すると順番を提案できるよ！"}`;
  }
  return `「${userText}」だね。今の空き時間は${totalFreeMinutes}分。「${topTitle}」を5分だけ進める小さな一歩から始めてみよう！`;
}

async function sendChatMessage(text) {
  const trimmed = text.trim();
  if (!trimmed) return;
  state.chat.push({ role: "user", text: trimmed });
  renderChat();

  let reply = "";
  const apiKey = state.settings.geminiApiKey?.trim();
  if (apiKey) {
    try {
      const contextSummary = state.goals
        .slice(0, 10)
        .map((g) => `- ${g.title} [${SERIOUSNESS_LABEL[g.seriousness]}] 進捗${getGoalProgress(g)}%`)
        .join("\n");
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text: `あなたは優しく実践的な目標達成コーチ「BabyStep」です。ユーザーの現在の目標:\n${contextSummary}\n\nユーザーの発言: ${trimmed}\n短く分かりやすく、今すぐできる小さな一歩を提案してください。`,
                  },
                ],
              },
            ],
          }),
        }
      );
      const data = await res.json();
      reply = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";
    } catch {
      reply = "";
    }
  }

  if (!reply) {
    reply = buildLocalChatReply(trimmed);
  }

  state.chat.push({ role: "ai", text: reply });
  renderAll();
}

window.toggleStepDone = function (goalId, stepId) {
  const goal = state.goals.find((g) => g.id === goalId);
  if (!goal) return;
  const step = (goal.steps || []).find((s) => s.id === stepId);
  if (!step) return;
  step.done = !step.done;
  renderAll();
};

window.toggleFocusGoal = function (goalId) {
  const goal = state.goals.find((g) => g.id === goalId);
  if (!goal) return;
  if (!goal.isFocus) {
    const focusCount = state.goals.filter((g) => g.isFocus).length;
    if (focusCount >= MAX_FOCUS) {
      alert(`「集中する目標」は最大${MAX_FOCUS}つまでです。どれか1つ外してから選んでね。`);
      return;
    }
  }
  goal.isFocus = !goal.isFocus;
  renderAll();
};

window.deleteGoal = function (goalId) {
  state.goals = state.goals.filter((g) => g.id !== goalId);
  renderAll();
};

window.decomposeGoal = async function (goalId) {
  const goal = state.goals.find((g) => g.id === goalId);
  if (!goal) return;
  goal.steps = await generateStepsWithOptionalAI(goal);
  renderAll();
};

window.selectDate = function (dateKey) {
  selectedDateKey = dateKey;
  const d = parseDateKey(dateKey);
  viewYear = d.getFullYear();
  viewMonth = d.getMonth();
  renderCalendar();
};

window.deleteEvent = function (eventId) {
  state.events = state.events.filter((e) => e.id !== eventId);
  renderAll();
};

function switchTab(tabId) {
  currentTab = tabId;
  document.querySelectorAll(".tab-panel").forEach((panel) => {
    panel.classList.toggle("active", panel.id === tabId);
  });
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === tabId);
  });

  const header = document.querySelector(".app-header");
  if (header) {
    header.classList.remove("theme-goals", "theme-cal", "theme-chat");
    if (tabId === "tab-goals") header.classList.add("theme-goals");
    if (tabId === "tab-calendar") header.classList.add("theme-cal");
    if (tabId === "tab-chat") header.classList.add("theme-chat");
  }
  renderHome();
}

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  document.getElementById("goal-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (state.goals.length >= MAX_GOALS) {
      alert(`目標は最大${MAX_GOALS}個まで登録できます。`);
      return;
    }
    const title = document.getElementById("goal-title-input").value.trim();
    const seriousness = document.getElementById("goal-seriousness-input").value;
    const deadline = document.getElementById("goal-deadline-input").value.trim();
    let isFocus = document.getElementById("goal-focus-input").checked;

    if (isFocus && state.goals.filter((g) => g.isFocus).length >= MAX_FOCUS) {
      alert(`集中目標は最大${MAX_FOCUS}つまでなので、一旦リストに追加します。`);
      isFocus = false;
    }

    const newGoal = {
      id: "g_" + Date.now(),
      title,
      seriousness,
      deadline,
      isFocus,
      steps: [],
    };
    newGoal.steps = await generateStepsWithOptionalAI(newGoal);

    state.goals.unshift(newGoal);
    e.target.reset();
    document.getElementById("goal-focus-input").checked = true;
    renderAll();
    switchTab("tab-home");
  });

  document.getElementById("regen-all-steps-btn").addEventListener("click", async () => {
    for (const g of state.goals) {
      if (!g.steps || g.steps.length === 0) {
        g.steps = await generateStepsWithOptionalAI(g);
      }
    }
    renderAll();
  });

  document.getElementById("prev-month-btn").addEventListener("click", () => {
    viewMonth -= 1;
    if (viewMonth < 0) {
      viewMonth = 11;
      viewYear -= 1;
    }
    renderCalendar();
  });

  document.getElementById("next-month-btn").addEventListener("click", () => {
    viewMonth += 1;
    if (viewMonth > 11) {
      viewMonth = 0;
      viewYear += 1;
    }
    renderCalendar();
  });

  document.querySelectorAll("#event-form button[data-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      pendingEventMode = btn.dataset.mode;
    });
  });

  document.getElementById("event-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const title = document.getElementById("event-title-input").value.trim();
    const start = document.getElementById("event-start-input").value;
    const end = document.getElementById("event-end-input").value;
    if (!title || !start || !end) return;
    if (timeToMinutes(end) <= timeToMinutes(start)) {
      alert("終了時刻は開始時刻より後に設定してね。");
      return;
    }

    const selDate = parseDateKey(selectedDateKey);
    state.events.push({
      id: "ev_" + Date.now(),
      title,
      start,
      end,
      repeat: pendingEventMode,
      date: selectedDateKey,
      weekday: selDate.getDay(),
      anchorDate: selectedDateKey,
    });

    document.getElementById("event-title-input").value = "";
    renderAll();
  });

  document.getElementById("chat-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const input = document.getElementById("chat-input");
    const val = input.value;
    input.value = "";
    sendChatMessage(val);
  });

  document.querySelectorAll(".mood-chips .chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      sendChatMessage(chip.dataset.prompt);
    });
  });

  document.getElementById("clear-chat-btn").addEventListener("click", () => {
    state.chat = [
      { role: "ai", text: "チャット履歴をリセットしたよ。今の気分や空き時間を教えてね！" },
    ];
    renderChat();
    saveState();
  });

  const modal = document.getElementById("settings-modal");
  document.getElementById("open-settings-btn").addEventListener("click", () => {
    document.getElementById("gemini-api-key-input").value = state.settings.geminiApiKey || "";
    modal.classList.remove("hidden");
  });
  document.getElementById("close-settings-btn").addEventListener("click", () => {
    modal.classList.add("hidden");
  });
  document.getElementById("save-api-key-btn").addEventListener("click", () => {
    state.settings.geminiApiKey = document.getElementById("gemini-api-key-input").value.trim();
    saveState();
    alert("APIキーを保存したよ！");
  });

  document.getElementById("export-data-btn").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `babystep-backup-${toDateKey(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });

  document.getElementById("import-data-input").addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const imported = JSON.parse(String(reader.result));
        state = { ...createSampleState(), ...imported };
        renderAll();
        alert("JSONデータを読み込んだよ！");
      } catch {
        alert("JSONの読み込みに失敗しました。");
      }
    };
    reader.readAsText(file);
  });

  document.getElementById("reset-sample-btn").addEventListener("click", () => {
    if (!confirm("サンプルデータに戻しますか？（現在のデータは上書きされます）")) return;
    state = createSampleState();
    renderAll();
  });

  renderAll();
});