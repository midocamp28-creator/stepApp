const STORAGE_KEY = "babystep_app_v2";
const MAX_GOALS = 30;
const MAX_FOCUS = 5;
const WEEKDAY_NAMES = ["日", "月", "火", "水", "木", "金", "土"];

const defaultState = {
  geminiApiKey: "",
  moodFilter: "normal",
  selectedDate: todayStr(),
  viewYear: new Date().getFullYear(),
  viewMonth: new Date().getMonth(), // 0-11
  goals: [
    {
      id: "g-1",
      title: "基本情報技術者試験に合格する",
      period: "3ヶ月",
      seriousness: "ガチ・最短最速",
      isFocus: true,
      steps: [
        { id: "s-1", title: "試験のシラバスと出題比率を5分で確認する", minutes: 5, week: true, done: true },
        { id: "s-2", title: "2進数・16進数の基数変換問題を5問解く", minutes: 10, week: true, done: false },
        { id: "s-3", title: "アルゴリズムのトレース基礎を1テーマ読む", minutes: 15, week: true, done: false },
        { id: "s-4", title: "過去問10問を時間を測らずに解いてみる", minutes: 25, week: false, done: false }
      ]
    },
    {
      id: "g-2",
      title: "週3回の軽い筋トレとストレッチを習慣化する",
      period: "1ヶ月",
      seriousness: "ゆるめ",
      isFocus: true,
      steps: [
        { id: "s-5", title: "寝る前に肩・股関節のストレッチを3分やる", minutes: 5, week: true, done: false },
        { id: "s-6", title: "自重スクワットを15回×2セットだけやる", minutes: 10, week: true, done: false }
      ]
    }
  ],
  // 単発予定: { "2026-12-10": [{ id, start, end, title }] }
  singleEvents: {},
  // くり返し予定: [{ id, repeat: "weekly" | "biweekly", weekday: 0-6, startDate: "YYYY-MM-DD", start, end, title }]
  recurringEvents: [],
  messages: [
    {
      role: "ai",
      text: "こんにちは！今の気分や予定の状況を教えてくれたら、今週のベビーステップの順番や負荷を調整するよ。例えば「今日は疲れてるから5分だけ」みたいに送ってみてね。"
    }
  ]
};

let state = loadState();

function todayStr() {
  const now = new Date();
  return formatDate(now.getFullYear(), now.getMonth(), now.getDate());
}

function formatDate(year, monthIndex, day) {
  const m = String(monthIndex + 1).padStart(2, "0");
  const d = String(day).padStart(2, "0");
  return `${year}-${m}-${d}`;
}

function parseDate(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function diffDays(dateStrA, dateStrB) {
  const a = parseDate(dateStrA);
  const b = parseDate(dateStrB);
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((utcB - utcA) / (1000 * 60 * 60 * 24));
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(defaultState);
    const parsed = JSON.parse(raw);
    return {
      ...structuredClone(defaultState),
      ...parsed,
      selectedDate: parsed.selectedDate || todayStr(),
      viewYear: typeof parsed.viewYear === "number" ? parsed.viewYear : new Date().getFullYear(),
      viewMonth: typeof parsed.viewMonth === "number" ? parsed.viewMonth : new Date().getMonth()
    };
  } catch {
    return structuredClone(defaultState);
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function calcGoalProgress(goal) {
  if (!goal.steps || goal.steps.length === 0) return 0;
  const doneCount = goal.steps.filter((s) => s.done).length;
  return Math.round((doneCount / goal.steps.length) * 100);
}

async function generateBabySteps(title, period, seriousness) {
  if (state.geminiApiKey) {
    try {
      const prompt = `目標「${title}」（期間：${period}、本気度：${seriousness}）を達成するための最短ルートのベビーステップを4〜5個作ってください。
必ず次のJSON配列形式のみで出力してください（マークダウン不要）：
[{"title":"具体的な最小行動","minutes":10,"week":true}]`;

      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(state.geminiApiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }]
          })
        }
      );
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
      const cleaned = text.replace(/```json|```/g, "").trim();
      const parsed = JSON.parse(cleaned);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.slice(0, 6).map((item, idx) => ({
          id: `s-${Date.now()}-${idx}`,
          title: String(item.title || "最初の1歩を踏み出す"),
          minutes: Number(item.minutes) || 10,
          week: idx < 3,
          done: false
        }));
      }
    } catch (e) {
      console.warn("Gemini API fallback:", e);
    }
  }

  const baseMinutes = seriousness === "ゆるめ" ? 5 : seriousness === "ガチ・最短最速" ? 15 : 10;
  return [
    {
      id: `s-${Date.now()}-1`,
      title: `「${title}」の全体像と最初のチェックポイントを書き出す`,
      minutes: 5,
      week: true,
      done: false
    },
    {
      id: `s-${Date.now()}-2`,
      title: `「${title}」に必要な教材・環境を1つ開いて準備する`,
      minutes: baseMinutes,
      week: true,
      done: false
    },
    {
      id: `s-${Date.now()}-3`,
      title: `「${title}」の基礎問題を1セットだけ解く・試す`,
      minutes: baseMinutes,
      week: true,
      done: false
    },
    {
      id: `s-${Date.now()}-4`,
      title: `「${title}」の振り返りメモを3行残して次を決める`,
      minutes: 10,
      week: false,
      done: false
    }
  ];
}

// 指定日に該当する予定（単発 + 毎週 + 隔週）を取得
function getEventsForDate(dateStr) {
  const dow = parseDate(dateStr).getDay();
  const result = [];

  for (const rec of state.recurringEvents) {
    if (rec.weekday !== dow) continue;
    if (rec.repeat === "weekly") {
      result.push({ ...rec, kind: "weekly" });
    } else if (rec.repeat === "biweekly") {
      const delta = diffDays(rec.startDate, dateStr);
      if (delta >= 0 && delta % 14 === 0) {
        result.push({ ...rec, kind: "biweekly" });
      }
    }
  }

  const singles = state.singleEvents[dateStr] || [];
  singles.forEach((ev, idx) => {
    result.push({ ...ev, kind: "single", singleIndex: idx });
  });

  return result.sort((a, b) => a.start.localeCompare(b.start));
}

function getFreeSlotsForDate(dateStr) {
  const events = getEventsForDate(dateStr);
  const toMin = (hhmm) => {
    const [h, m] = hhmm.split(":").map(Number);
    return h * 60 + m;
  };
  const toStr = (mins) => {
    const h = String(Math.floor(mins / 60)).padStart(2, "0");
    const m = String(mins % 60).padStart(2, "0");
    return `${h}:${m}`;
  };

  const dayStart = 8 * 60; // 08:00
  const dayEnd = 23 * 60; // 23:00
  let cursor = dayStart;
  const slots = [];

  for (const ev of events) {
    const s = Math.max(dayStart, toMin(ev.start));
    const e = Math.min(dayEnd, toMin(ev.end));
    if (s > cursor) {
      slots.push({ start: toStr(cursor), end: toStr(s), minutes: s - cursor });
    }
    cursor = Math.max(cursor, e);
  }
  if (dayEnd > cursor) {
    slots.push({ start: toStr(cursor), end: toStr(dayEnd), minutes: dayEnd - cursor });
  }
  return slots.filter((sl) => sl.minutes >= 5);
}

function getAllActiveSteps() {
  const focusGoals = state.goals.filter((g) => g.isFocus);
  const list = [];
  for (const g of focusGoals) {
    for (const st of g.steps) {
      if (!st.done) {
        list.push({ ...st, goalTitle: g.title, goalId: g.id, seriousness: g.seriousness });
      }
    }
  }
  if (state.moodFilter === "light") {
    list.sort((a, b) => a.minutes - b.minutes);
  } else if (state.moodFilter === "focused") {
    list.sort((a, b) => b.minutes - a.minutes);
  }
  return list;
}

function renderAll() {
  renderHome();
  renderGoals();
  renderCalendarTab();
  renderChat();
  saveState();
}

function renderHome() {
  const focusGoals = state.goals.filter((g) => g.isFocus);
  document.getElementById("focus-count-label").textContent = `${focusGoals.length} / ${MAX_FOCUS}`;
  document.getElementById("total-goals-label").textContent = `${state.goals.length} / ${MAX_GOALS}個`;

  const slots = getFreeSlotsForDate(todayStr());
  const maxFree = slots.reduce((acc, s) => Math.max(acc, s.minutes), 0);
  document.getElementById("free-minutes-pill").textContent = `最大空き枠: ${maxFree}分`;

  const candidates = getAllActiveSteps();
  const nextBox = document.getElementById("next-action-box");
  if (candidates.length === 0) {
    nextBox.innerHTML = `<div><div class="next-action-title">今の集中ステップはすべて完了！</div><div class="step-sub">目標タブから新しいベビーステップを追加しよう</div></div>`;
  } else {
    const top = candidates[0];
    nextBox.innerHTML = `
      <div>
        <div class="step-sub">${escapeHtml(top.goalTitle)}</div>
        <div class="next-action-title">${escapeHtml(top.title)}</div>
        <div class="step-sub">目安 ${top.minutes}分</div>
      </div>
      <button class="btn btn-primary btn-sm" onclick="toggleStep('${top.goalId}', '${top.id}')">完了にする</button>
    `;
  }

  const focusContainer = document.getElementById("focus-goals-list");
  focusContainer.innerHTML = focusGoals.length === 0
    ? `<p class="muted">集中枠が空です。「目標(30)」タブから最大5個まで選んでね。</p>`
    : focusGoals.map((g) => {
        const pct = calcGoalProgress(g);
        return `
          <div class="goal-item">
            <div class="goal-item-top">
              <div class="goal-name">${escapeHtml(g.title)}</div>
              <span class="minutes-tag">${pct}%</span>
            </div>
            <div class="goal-meta">期間: ${escapeHtml(g.period)} / 本気度: ${escapeHtml(g.seriousness)}</div>
            <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
          </div>
        `;
      }).join("");

  const allSteps = focusGoals.flatMap((g) => g.steps.filter((s) => s.week));
  const doneWeek = allSteps.filter((s) => s.done).length;
  const weekPct = allSteps.length === 0 ? 0 : Math.round((doneWeek / allSteps.length) * 100);
  document.getElementById("weekly-progress-label").textContent = `${doneWeek}/${allSteps.length} (${weekPct}%)`;

  const adviceEl = document.getElementById("coach-advice-text");
  if (allSteps.length === 0) {
    adviceEl.textContent = "今週のベビーステップを登録すると、進捗に合わせたアドバイスが表示されます。";
  } else if (weekPct === 100) {
    adviceEl.textContent = "今週のベビーステップを100%達成！この調子なら来週のステップも無理なく進められます。";
  } else if (weekPct >= 50) {
    adviceEl.textContent = `半分以上クリア中（${weekPct}%）！残りは5〜10分で終わるものから1つ片づけると勢いが続きます。`;
  } else {
    adviceEl.textContent = `まずは一番ハードルの低いステップを1つだけ触ってみよう。完璧に終わらせなくても「着手」だけで前進です。`;
  }

  const weeklyList = document.getElementById("weekly-steps-list");
  const sortedWeekSteps = focusGoals.flatMap((g) =>
    g.steps.filter((s) => s.week).map((s) => ({ ...s, goalTitle: g.title, goalId: g.id }))
  );
  if (state.moodFilter === "light") {
    sortedWeekSteps.sort((a, b) => Number(a.done) - Number(b.done) || a.minutes - b.minutes);
  }

  weeklyList.innerHTML = sortedWeekSteps.length === 0
    ? `<p class="muted">今週のタスクはありません。</p>`
    : sortedWeekSteps.map((st) => `
        <div class="step-item ${st.done ? "done" : ""}">
          <div class="step-left">
            <input type="checkbox" ${st.done ? "checked" : ""} onchange="toggleStep('${st.goalId}', '${st.id}')" />
            <div>
              <div class="step-text">${escapeHtml(st.title)}</div>
              <div class="step-sub">${escapeHtml(st.goalTitle)}</div>
            </div>
          </div>
          <span class="minutes-tag">${st.minutes}分</span>
        </div>
      `).join("");
}

function renderGoals() {
  const focusGoals = state.goals.filter((g) => g.isFocus);
  const stockGoals = state.goals.filter((g) => !g.isFocus);

  const renderCard = (g) => {
    const pct = calcGoalProgress(g);
    const canPromote = focusGoals.length < MAX_FOCUS;
    return `
      <div class="goal-item">
        <div class="goal-item-top">
          <div>
            <div class="goal-name">${escapeHtml(g.title)}</div>
            <div class="goal-meta">期間: ${escapeHtml(g.period)} ｜ 本気度: ${escapeHtml(g.seriousness)} ｜ 進捗: ${pct}%</div>
          </div>
          <button class="btn-ghost" onclick="deleteGoal('${g.id}')">削除</button>
        </div>
        <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
        <div class="goal-actions">
          ${
            g.isFocus
              ? `<button class="btn btn-secondary btn-sm" onclick="toggleFocus('${g.id}', false)">待機ストックへ戻す</button>`
              : `<button class="btn btn-primary btn-sm" ${canPromote ? "" : "disabled"} onclick="toggleFocus('${g.id}', true)">${canPromote ? "集中枠(5個)に入れる" : "集中枠が満杯(5/5)"}</button>`
          }
          <button class="btn btn-secondary btn-sm" onclick="addQuickStep('${g.id}')">＋ ステップ追加</button>
        </div>
      </div>
    `;
  };

  document.getElementById("goals-focus-manage").innerHTML =
    focusGoals.length === 0 ? `<p class="muted">集中枠に目標がありません。</p>` : focusGoals.map(renderCard).join("");

  document.getElementById("goals-stock-manage").innerHTML =
    stockGoals.length === 0 ? `<p class="muted">待機ストックの目標はありません。</p>` : stockGoals.map(renderCard).join("");
}

function renderCalendarTab() {
  renderMonthGrid();
  renderSelectedDateDetail();
  renderRecurringList();
}

function renderMonthGrid() {
  const y = state.viewYear;
  const m = state.viewMonth;
  document.getElementById("cal-month-title").textContent = `${y}年${m + 1}月`;

  const firstDay = new Date(y, m, 1);
  const startDow = firstDay.getDay();
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const prevMonthDays = new Date(y, m, 0).getDate();
  const today = todayStr();

  const cells = [];

  // 前月分
  for (let i = startDow - 1; i >= 0; i--) {
    const dNum = prevMonthDays - i;
    const prevY = m === 0 ? y - 1 : y;
    const prevM = m === 0 ? 11 : m - 1;
    const ds = formatDate(prevY, prevM, dNum);
    cells.push(buildCellHtml(ds, dNum, true, false, ds === state.selectedDate));
  }

  // 当月分
  for (let dNum = 1; dNum <= daysInMonth; dNum++) {
    const ds = formatDate(y, m, dNum);
    cells.push(buildCellHtml(ds, dNum, false, ds === today, ds === state.selectedDate));
  }

  // 翌月分（42マスになるように埋める）
  const remainder = 42 - cells.length;
  for (let dNum = 1; dNum <= remainder; dNum++) {
    const nextY = m === 11 ? y + 1 : y;
    const nextM = m === 11 ? 0 : m + 1;
    const ds = formatDate(nextY, nextM, dNum);
    cells.push(buildCellHtml(ds, dNum, true, false, ds === state.selectedDate));
  }

  document.getElementById("cal-grid").innerHTML = cells.join("");
}

function buildCellHtml(dateStr, dayNum, isOutside, isToday, isSelected) {
  const events = getEventsForDate(dateStr);
  const slots = getFreeSlotsForDate(dateStr);
  const maxFree = slots.reduce((acc, s) => Math.max(acc, s.minutes), 0);

  const dotsHtml = events.slice(0, 4).map((ev) => {
    const cls = ev.kind === "biweekly" ? "biweekly" : ev.kind === "weekly" ? "fixed" : "";
    return `<span class="cal-dot ${cls}"></span>`;
  }).join("");

  const classes = ["cal-cell"];
  if (isOutside) classes.push("outside");
  if (isToday) classes.push("today");
  if (isSelected) classes.push("selected");

  return `
    <button type="button" class="${classes.join(" ")}" onclick="selectCalendarDate('${dateStr}')">
      <span class="cal-day-num">${dayNum}</span>
      <div class="cal-dots">${dotsHtml}</div>
      ${maxFree >= 15 ? `<span class="cal-free-mini">${maxFree}分空</span>` : ""}
    </button>
  `;
}

function renderSelectedDateDetail() {
  const d = state.selectedDate || todayStr();
  const dt = parseDate(d);
  const dowLabel = WEEKDAY_NAMES[dt.getDay()];
  document.getElementById("selected-date-heading").textContent = `📅 ${d}（${dowLabel}）の予定と空き時間`;

  const events = getEventsForDate(d);
  const slots = getFreeSlotsForDate(d);

  document.getElementById("free-slot-summary").innerHTML =
    slots.length === 0
      ? `この日は予定がぎっしりです。5分以内の超ミニ行動だけ狙うのがおすすめです。`
      : `<strong>空き時間枠（08:00〜23:00のうち）：</strong><br>` +
        slots.map((s) => `・${s.start}〜${s.end}（<strong>${s.minutes}分</strong>）`).join("<br>");

  document.getElementById("event-list").innerHTML =
    events.length === 0
      ? `<p class="muted">この日の予定はありません。上のフォームから追加できます。</p>`
      : events.map((ev) => {
          let badge = `<span class="tag-single">単発</span>`;
          let actionBtn = `<button class="btn-ghost" onclick="deleteSingleEvent('${d}', ${ev.singleIndex})">削除</button>`;
          if (ev.kind === "weekly") {
            badge = `<span class="tag-fixed">毎週${dowLabel}</span>`;
            actionBtn = `<button class="btn-ghost" onclick="deleteRecurringEvent('${ev.id}')">固定解除</button>`;
          } else if (ev.kind === "biweekly") {
            badge = `<span class="tag-biweekly">隔週${dowLabel}</span>`;
            actionBtn = `<button class="btn-ghost" onclick="deleteRecurringEvent('${ev.id}')">隔週解除</button>`;
          }
          return `
            <div class="step-item">
              <div class="step-text">${badge}${escapeHtml(ev.start)}〜${escapeHtml(ev.end)} ${escapeHtml(ev.title)}</div>
              ${actionBtn}
            </div>
          `;
        }).join("");

  const maxSlot = slots.reduce((m, s) => Math.max(m, s.minutes), 0);
  const fittingSteps = getAllActiveSteps().filter((st) => st.minutes <= maxSlot);
  document.getElementById("slot-matched-steps").innerHTML =
    fittingSteps.length === 0
      ? `<p class="muted">この日の空き時間枠に収まる未完了ステップはありません。</p>`
      : fittingSteps.map((st) => `
          <div class="step-item">
            <div>
              <div class="step-text">${escapeHtml(st.title)}</div>
              <div class="step-sub">${escapeHtml(st.goalTitle)}</div>
            </div>
            <span class="minutes-tag">${st.minutes}分以内</span>
          </div>
        `).join("");
}

function renderRecurringList() {
  const container = document.getElementById("recurring-list");
  if (!state.recurringEvents || state.recurringEvents.length === 0) {
    container.innerHTML = `<p class="muted">毎週・隔週の予定はまだ登録されていません。カレンダーで日を選び、「くり返し」から追加できます。</p>`;
    return;
  }

  container.innerHTML = state.recurringEvents.map((rec) => {
    const dowLabel = WEEKDAY_NAMES[rec.weekday];
    const label = rec.repeat === "biweekly"
      ? `<span class="tag-biweekly">隔週（${rec.startDate}〜）</span>`
      : `<span class="tag-fixed">毎週${dowLabel}</span>`;
    return `
      <div class="step-item">
        <div>
          <div class="step-text">${label}${escapeHtml(rec.start)}〜${escapeHtml(rec.end)} ${escapeHtml(rec.title)}</div>
        </div>
        <button class="btn-ghost" onclick="deleteRecurringEvent('${rec.id}')">削除</button>
      </div>
    `;
  }).join("");
}

function renderChat() {
  const box = document.getElementById("chat-messages");
  box.innerHTML = state.messages.map((m) => `
    <div class="msg ${m.role === "user" ? "msg-user" : "msg-ai"}">${escapeHtml(m.text)}</div>
  `).join("");
  box.scrollTop = box.scrollHeight;
}

window.selectCalendarDate = function (dateStr) {
  state.selectedDate = dateStr;
  const dt = parseDate(dateStr);
  state.viewYear = dt.getFullYear();
  state.viewMonth = dt.getMonth();
  renderAll();
};

window.toggleStep = function (goalId, stepId) {
  const goal = state.goals.find((g) => g.id === goalId);
  if (!goal) return;
  const step = goal.steps.find((s) => s.id === stepId);
  if (!step) return;
  step.done = !step.done;
  renderAll();
};

window.toggleFocus = function (goalId, toFocus) {
  const focusCount = state.goals.filter((g) => g.isFocus).length;
  if (toFocus && focusCount >= MAX_FOCUS) {
    alert(`集中目標は最大${MAX_FOCUS}個までです。どれか1つを待機ストックに戻してから追加してください。`);
    return;
  }
  const goal = state.goals.find((g) => g.id === goalId);
  if (goal) {
    goal.isFocus = toFocus;
    renderAll();
  }
};

window.deleteGoal = function (goalId) {
  state.goals = state.goals.filter((g) => g.id !== goalId);
  renderAll();
};

window.addQuickStep = function (goalId) {
  const text = prompt("追加するベビーステップ（5〜15分でできる行動）を入力してください");
  if (!text || !text.trim()) return;
  const mins = Number(prompt("所要時間（分）を入力してください", "10")) || 10;
  const goal = state.goals.find((g) => g.id === goalId);
  if (goal) {
    goal.steps.push({
      id: `s-${Date.now()}`,
      title: text.trim(),
      minutes: mins,
      week: true,
      done: false
    });
    renderAll();
  }
};

window.deleteSingleEvent = function (dateStr, idx) {
  if (!state.singleEvents[dateStr]) return;
  state.singleEvents[dateStr].splice(idx, 1);
  renderAll();
};

window.deleteRecurringEvent = function (id) {
  state.recurringEvents = state.recurringEvents.filter((rec) => rec.id !== id);
  renderAll();
};

// 月切り替え
document.getElementById("prev-month-btn").addEventListener("click", () => {
  if (state.viewMonth === 0) {
    state.viewYear -= 1;
    state.viewMonth = 11;
  } else {
    state.viewMonth -= 1;
  }
  renderCalendarTab();
  saveState();
});

document.getElementById("next-month-btn").addEventListener("click", () => {
  if (state.viewMonth === 11) {
    state.viewYear += 1;
    state.viewMonth = 0;
  } else {
    state.viewMonth += 1;
  }
  renderCalendarTab();
  saveState();
});

document.getElementById("jump-today-btn").addEventListener("click", () => {
  const now = new Date();
  state.selectedDate = todayStr();
  state.viewYear = now.getFullYear();
  state.viewMonth = now.getMonth();
  renderAll();
});

// カレンダー予定追加（単発 / 毎週 / 隔週）
document.getElementById("cal-event-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const d = state.selectedDate || todayStr();
  const repeat = document.getElementById("cal-repeat-type").value;
  const start = document.getElementById("cal-start").value;
  const end = document.getElementById("cal-end").value;
  const title = document.getElementById("cal-title").value.trim();
  if (!title) return;

  if (repeat === "single") {
    if (!state.singleEvents[d]) state.singleEvents[d] = [];
    state.singleEvents[d].push({ id: `ev-${Date.now()}`, start, end, title });
  } else {
    const weekday = parseDate(d).getDay();
    state.recurringEvents.push({
      id: `rec-${Date.now()}`,
      repeat,
      weekday,
      startDate: d,
      start,
      end,
      title
    });
  }

  document.getElementById("cal-title").value = "";
  renderAll();
});

// 目標追加フォーム
document.getElementById("goal-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (state.goals.length >= MAX_GOALS) {
    alert(`目標の保存上限（${MAX_GOALS}個）に達しています。不要な目標を削除してください。`);
    return;
  }
  const title = document.getElementById("goal-title").value.trim();
  const period = document.getElementById("goal-period").value;
  const seriousness = document.getElementById("goal-seriousness").value;
  let wantFocus = document.getElementById("goal-add-to-focus").checked;

  const currentFocus = state.goals.filter((g) => g.isFocus).length;
  if (wantFocus && currentFocus >= MAX_FOCUS) {
    alert(`集中枠は最大${MAX_FOCUS}個までなので、今回は「待機ストック」に追加します。`);
    wantFocus = false;
  }

  const steps = await generateBabySteps(title, period, seriousness);
  state.goals.unshift({
    id: `g-${Date.now()}`,
    title,
    period,
    seriousness,
    isFocus: wantFocus,
    steps
  });
  e.target.reset();
  document.getElementById("goal-add-to-focus").checked = true;
  renderAll();
});

async function handleMoodMessage(userText) {
  state.messages.push({ role: "user", text: userText });
  let reply = "";

  if (/疲|眠|だる|5分|軽/.test(userText)) {
    state.moodFilter = "light";
    reply = "了解、今日は省エネモードに切り替えたよ！所要時間が短いベビーステップを優先して上に並べたから、5分だけ触ってみよう。";
  } else if (/調子|やる気|ガチ|集中|進め/.test(userText)) {
    state.moodFilter = "focused";
    reply = "いい流れだね！しっかり進められるステップを優先表示にしたよ。まずは1つ目のタスクに集中しよう。";
  } else if (/15分|スキマ|空き/.test(userText)) {
    state.moodFilter = "light";
    const slots = getFreeSlotsForDate(todayStr());
    const maxFree = slots.reduce((m, s) => Math.max(m, s.minutes), 0);
    reply = `今日の最大空き枠は${maxFree}分だよ。15分以内で終わるベビーステップを優先表示にしたから、サクッと1つ終わらせよう！`;
  } else {
    reply = "受け取ったよ！今の状況に合わせて今週のステップを見直しやすくしたから、ホームや予定・空きタブもチェックしてみてね。";
  }

  state.messages.push({ role: "ai", text: reply });
  renderAll();
}

document.getElementById("chat-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const input = document.getElementById("chat-input");
  const text = input.value.trim();
  if (!text) return;
  input.value = "";
  await handleMoodMessage(text);
});

document.querySelectorAll(".chip[data-mood]").forEach((btn) => {
  btn.addEventListener("click", () => handleMoodMessage(btn.dataset.mood));
});

document.getElementById("reset-mood-btn").addEventListener("click", () => {
  state.moodFilter = "normal";
  state.messages.push({ role: "ai", text: "表示順を通常モードに戻したよ。" });
  renderAll();
});

// タブ切り替え
document.querySelectorAll(".nav-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".nav-btn").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(btn.dataset.tab).classList.add("active");
  });
});

// 設定モーダル・バックアップ
const modal = document.getElementById("settings-modal");
document.getElementById("open-settings-btn").addEventListener("click", () => {
  document.getElementById("gemini-api-key").value = state.geminiApiKey || "";
  modal.classList.remove("hidden");
});
document.getElementById("close-settings-btn").addEventListener("click", () => modal.classList.add("hidden"));
document.getElementById("save-settings-btn").addEventListener("click", () => {
  state.geminiApiKey = document.getElementById("gemini-api-key").value.trim();
  saveState();
  modal.classList.add("hidden");
  alert("設定を保存しました。");
});

document.getElementById("export-json-btn").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `babystep-backup-${todayStr()}.json`;
  a.click();
  URL.revokeObjectURL(url);
});

document.getElementById("import-json-input").addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    const imported = JSON.parse(text);
    state = { ...structuredClone(defaultState), ...imported };
    renderAll();
    alert("バックアップを読み込みました。");
  } catch {
    alert("JSONファイルの読み込みに失敗しました。");
  }
});

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

renderAll();