(() => {
  "use strict";

  const STORAGE_KEY = "vitalsChart.entries.v1";
  const SETTINGS_KEY = "vitalsChart.settings.v1";

  /* ---------------- storage helpers ---------------- */

  function loadEntries() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      console.error("Could not read entries", e);
      return [];
    }
  }

  function saveEntries(entries) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  }

  function loadSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      return raw ? JSON.parse(raw) : { sugarUnit: "mgdl" };
    } catch (e) {
      return { sugarUnit: "mgdl" };
    }
  }

  function saveSettings(settings) {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  }

  let entries = loadEntries();
  let settings = loadSettings();

  /* ---------------- utilities ---------------- */

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function pad(n) { return n.toString().padStart(2, "0"); }

  function todayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  function nowTimeStr() {
    const d = new Date();
    return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function dtValue(entry) {
    // sortable timestamp
    return new Date(`${entry.date}T${entry.time || "00:00"}`).getTime();
  }

  function formatDateLabel(dateStr) {
    const d = new Date(`${dateStr}T00:00`);
    return d.toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });
  }

  function formatTimeLabel(timeStr) {
    if (!timeStr) return "";
    const [h, m] = timeStr.split(":").map(Number);
    const ampm = h >= 12 ? "PM" : "AM";
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}:${pad(m)} ${ampm}`;
  }

  const sugarContextLabel = {
    fasting: "Fasting",
    postmeal: "After meal",
    random: "Random",
  };

  /* ---------------- categorization ---------------- */

  function bpCategory(sys, dia) {
    if (sys == null || dia == null) return null;
    if (sys >= 180 || dia >= 120) return { label: "Crisis", cls: "tag-bad" };
    if (sys >= 140 || dia >= 90) return { label: "High (stage 2)", cls: "tag-bad" };
    if (sys >= 130 || dia >= 80) return { label: "High (stage 1)", cls: "tag-warn" };
    if (sys >= 120) return { label: "Elevated", cls: "tag-warn" };
    return { label: "Normal", cls: "tag-good" };
  }

  function sugarCategory(value, unit, context) {
    if (value == null) return null;
    const mg = unit === "mmol" ? value * 18 : value;
    const lowCutoff = 70;
    if (mg < lowCutoff) return { label: "Low", cls: "tag-bad" };

    if (context === "fasting") {
      if (mg < 100) return { label: "Normal", cls: "tag-good" };
      if (mg < 126) return { label: "Above target", cls: "tag-warn" };
      return { label: "High", cls: "tag-bad" };
    }
    if (context === "postmeal") {
      if (mg < 140) return { label: "Normal", cls: "tag-good" };
      if (mg < 200) return { label: "Above target", cls: "tag-warn" };
      return { label: "High", cls: "tag-bad" };
    }
    // random / other — broader bands
    if (mg < 140) return { label: "Normal", cls: "tag-good" };
    if (mg < 200) return { label: "Watch", cls: "tag-warn" };
    return { label: "High", cls: "tag-bad" };
  }

  function sugarUnitLabel() {
    return settings.sugarUnit === "mmol" ? "mmol/L" : "mg/dL";
  }

  /* ---------------- DOM refs ---------------- */

  const $ = (sel) => document.querySelector(sel);

  const form = $("#entryForm");
  const entryIdField = $("#entryId");
  const dateField = $("#entryDate");
  const timeField = $("#entryTime");
  const systolicField = $("#systolic");
  const diastolicField = $("#diastolic");
  const pulseField = $("#pulse");
  const sugarValueField = $("#sugarValue");
  const sugarContextField = $("#sugarContext");
  const notesField = $("#notes");
  const formError = $("#formError");
  const formTitle = $("#formTitle");
  const submitBtn = $("#submitBtn");
  const cancelEditBtn = $("#cancelEditBtn");
  const sugarUnitLabelEl = $("#sugarUnitLabel");

  const vitalsStrip = $("#vitalsStrip");
  const logTableBody = $("#logTableBody");
  const emptyState = $("#emptyState");
  const todayLabel = $("#todayLabel");

  const settingsBtn = $("#settingsBtn");
  const settingsDialog = $("#settingsDialog");
  const sugarUnitSelect = $("#sugarUnitSelect");
  const clearAllBtn = $("#clearAllBtn");

  const exportBtn = $("#exportBtn");
  const tabs = document.querySelectorAll(".tab");
  const tableView = $("#tableView");
  const chartView = $("#chartView");

  /* ---------------- init defaults ---------------- */

  todayLabel.textContent = new Date().toLocaleDateString(undefined, {
    weekday: "long", day: "numeric", month: "long", year: "numeric",
  });
  dateField.value = todayStr();
  timeField.value = nowTimeStr();
  sugarUnitLabelEl.textContent = sugarUnitLabel();
  sugarUnitSelect.value = settings.sugarUnit;

  /* ---------------- rendering: vitals strip ---------------- */

  function average(nums) {
    if (!nums.length) return null;
    return nums.reduce((a, b) => a + b, 0) / nums.length;
  }

  function renderVitalsStrip() {
    const sorted = [...entries].sort((a, b) => dtValue(b) - dtValue(a));
    const latestBp = sorted.find((e) => e.systolic != null && e.diastolic != null);
    const latestSugar = sorted.find((e) => e.sugarValue != null);

    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const recentBp = entries.filter((e) => e.systolic != null && dtValue(e) >= sevenDaysAgo);
    const recentSugar = entries.filter((e) => e.sugarValue != null && dtValue(e) >= sevenDaysAgo);

    const avgSys = average(recentBp.map((e) => e.systolic));
    const avgDia = average(recentBp.map((e) => e.diastolic));
    const avgSugar = average(recentSugar.map((e) => e.sugarValue));

    const cards = [];

    if (latestBp) {
      const cat = bpCategory(latestBp.systolic, latestBp.diastolic);
      cards.push(`
        <div class="vital">
          <div class="vital__label">Latest BP</div>
          <div class="vital__value">${latestBp.systolic}/${latestBp.diastolic}<span class="vital__sub">mmHg</span></div>
          <span class="vital__tag ${cat.cls}">${cat.label}</span>
        </div>`);
    } else {
      cards.push(emptyVitalCard("Latest BP"));
    }

    if (latestSugar) {
      const cat = sugarCategory(latestSugar.sugarValue, latestSugar.sugarUnit, latestSugar.sugarContext);
      cards.push(`
        <div class="vital">
          <div class="vital__label">Latest sugar</div>
          <div class="vital__value">${formatSugarValue(latestSugar.sugarValue)}<span class="vital__sub">${latestSugar.sugarUnit === "mmol" ? "mmol/L" : "mg/dL"}</span></div>
          <span class="vital__tag ${cat.cls}">${cat.label} · ${sugarContextLabel[latestSugar.sugarContext] || ""}</span>
        </div>`);
    } else {
      cards.push(emptyVitalCard("Latest sugar"));
    }

    if (avgSys != null) {
      cards.push(`
        <div class="vital">
          <div class="vital__label">7-day avg BP</div>
          <div class="vital__value">${Math.round(avgSys)}/${Math.round(avgDia)}<span class="vital__sub">mmHg</span></div>
          <span class="vital__tag tag-neutral">${recentBp.length} reading${recentBp.length === 1 ? "" : "s"}</span>
        </div>`);
    } else {
      cards.push(emptyVitalCard("7-day avg BP"));
    }

    if (avgSugar != null) {
      cards.push(`
        <div class="vital">
          <div class="vital__label">7-day avg sugar</div>
          <div class="vital__value">${formatSugarValue(avgSugar)}<span class="vital__sub">${sugarUnitLabel()}</span></div>
          <span class="vital__tag tag-neutral">${recentSugar.length} reading${recentSugar.length === 1 ? "" : "s"}</span>
        </div>`);
    } else {
      cards.push(emptyVitalCard("7-day avg sugar"));
    }

    vitalsStrip.innerHTML = cards.join("");
  }

  function emptyVitalCard(label) {
    return `
      <div class="vital">
        <div class="vital__label">${label}</div>
        <div class="vital__value" style="color:var(--ink-soft); font-size:18px;">—</div>
        <span class="vital__tag tag-neutral">No data</span>
      </div>`;
  }

  function formatSugarValue(v) {
    return settings.sugarUnit === "mmol" ? v.toFixed(1) : Math.round(v).toString();
  }

  /* ---------------- rendering: table ---------------- */

  function renderTable() {
    const sorted = [...entries].sort((a, b) => dtValue(b) - dtValue(a));
    logTableBody.innerHTML = "";
    emptyState.hidden = sorted.length !== 0;

    sorted.forEach((entry) => {
      const tr = document.createElement("tr");

      const dtCell = `
        <td class="cell-dt">
          <span class="dt-date">${formatDateLabel(entry.date)}</span>
          <span class="dt-time">${formatTimeLabel(entry.time)}</span>
        </td>`;

      let bpCell;
      if (entry.systolic != null && entry.diastolic != null) {
        const cat = bpCategory(entry.systolic, entry.diastolic);
        bpCell = `<td><span class="reading">${entry.systolic}/${entry.diastolic}<span class="pill ${cat.cls}">${cat.label}</span></span></td>`;
      } else {
        bpCell = `<td><span class="muted">—</span></td>`;
      }

      const pulseCell = entry.pulse != null
        ? `<td class="reading">${entry.pulse} bpm</td>`
        : `<td><span class="muted">—</span></td>`;

      let sugarCell;
      if (entry.sugarValue != null) {
        const cat = sugarCategory(entry.sugarValue, entry.sugarUnit, entry.sugarContext);
        const unitTxt = entry.sugarUnit === "mmol" ? "mmol/L" : "mg/dL";
        sugarCell = `<td><span class="reading">${entry.sugarUnit === "mmol" ? entry.sugarValue.toFixed(1) : Math.round(entry.sugarValue)} <span style="font-weight:400;font-size:11px;">${unitTxt}</span><span class="pill ${cat.cls}">${cat.label}</span></span><br><span class="muted">${sugarContextLabel[entry.sugarContext] || ""}</span></td>`;
      } else {
        sugarCell = `<td><span class="muted">—</span></td>`;
      }

      const notesCell = `<td class="notes-cell">${entry.notes ? escapeHtml(entry.notes) : ""}</td>`;

      const actionsCell = `
        <td class="col-actions">
          <div class="row-actions">
            <button type="button" data-action="edit" data-id="${entry.id}">Edit</button>
            <button type="button" data-action="delete" data-id="${entry.id}" class="danger">Delete</button>
          </div>
        </td>`;

      tr.innerHTML = dtCell + bpCell + pulseCell + sugarCell + notesCell + actionsCell;
      logTableBody.appendChild(tr);
    });
  }

  function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
  }

  /* ---------------- charts ---------------- */

  let bpChart = null;
  let sugarChart = null;

  function renderCharts() {
    if (typeof Chart === "undefined") return;
    const sorted = [...entries].sort((a, b) => dtValue(a) - dtValue(b));

    const bpEntries = sorted.filter((e) => e.systolic != null && e.diastolic != null);
    const sugarEntries = sorted.filter((e) => e.sugarValue != null);

    const bpLabels = bpEntries.map((e) => `${formatDateLabel(e.date)}`);
    const sugarLabels = sugarEntries.map((e) => `${formatDateLabel(e.date)}`);

    const bpCtx = document.getElementById("bpChart");
    const sugarCtx = document.getElementById("sugarChart");

    if (bpChart) bpChart.destroy();
    if (sugarChart) sugarChart.destroy();

    bpChart = new Chart(bpCtx, {
      type: "line",
      data: {
        labels: bpLabels,
        datasets: [
          {
            label: "Systolic",
            data: bpEntries.map((e) => e.systolic),
            borderColor: "#B8463A",
            backgroundColor: "#B8463A",
            tension: 0.25,
            pointRadius: 3,
          },
          {
            label: "Diastolic",
            data: bpEntries.map((e) => e.diastolic),
            borderColor: "#2F6F6B",
            backgroundColor: "#2F6F6B",
            tension: 0.25,
            pointRadius: 3,
          },
        ],
      },
      options: chartOptions("mmHg"),
    });

    sugarChart = new Chart(sugarCtx, {
      type: "line",
      data: {
        labels: sugarLabels,
        datasets: [
          {
            label: `Blood sugar (${sugarUnitLabel()})`,
            data: sugarEntries.map((e) => e.sugarValue),
            borderColor: "#B5790F",
            backgroundColor: "#B5790F",
            tension: 0.25,
            pointRadius: 3,
          },
        ],
      },
      options: chartOptions(sugarUnitLabel()),
    });
  }

  function chartOptions(unitLabel) {
    return {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: { position: "bottom", labels: { font: { family: "Inter", size: 11 } } },
      },
      scales: {
        y: { title: { display: true, text: unitLabel, font: { family: "Inter", size: 11 } } },
        x: { ticks: { font: { family: "IBM Plex Mono", size: 10 } } },
      },
    };
  }

  /* ---------------- render all ---------------- */

  function renderAll() {
    renderVitalsStrip();
    renderTable();
    if (!chartView.hidden) renderCharts();
  }

  /* ---------------- form handling ---------------- */

  function resetForm() {
    form.reset();
    entryIdField.value = "";
    dateField.value = todayStr();
    timeField.value = nowTimeStr();
    sugarContextField.value = "fasting";
    formTitle.textContent = "New entry";
    submitBtn.textContent = "Save entry";
    cancelEditBtn.hidden = true;
    formError.hidden = true;
  }

  function numOrNull(field) {
    const v = field.value.trim();
    return v === "" ? null : parseFloat(v);
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    formError.hidden = true;

    const date = dateField.value;
    const time = timeField.value;
    if (!date || !time) {
      showError("Please set both a date and a time.");
      return;
    }

    const systolic = numOrNull(systolicField);
    const diastolic = numOrNull(diastolicField);
    const pulse = numOrNull(pulseField);
    const sugarValue = numOrNull(sugarValueField);

    if ((systolic != null) !== (diastolic != null)) {
      showError("Enter both systolic and diastolic, or leave both blank.");
      return;
    }
    if (systolic == null && diastolic == null && sugarValue == null) {
      showError("Enter at least a blood pressure reading or a blood sugar reading.");
      return;
    }

    const id = entryIdField.value || uid();
    const entry = {
      id,
      date,
      time,
      systolic,
      diastolic,
      pulse,
      sugarValue,
      sugarUnit: sugarValue != null ? settings.sugarUnit : null,
      sugarContext: sugarValue != null ? sugarContextField.value : null,
      notes: notesField.value.trim(),
    };

    const existingIndex = entries.findIndex((en) => en.id === id);
    if (existingIndex >= 0) {
      entries[existingIndex] = entry;
    } else {
      entries.push(entry);
    }
    saveEntries(entries);
    resetForm();
    renderAll();
  });

  function showError(msg) {
    formError.textContent = msg;
    formError.hidden = false;
  }

  cancelEditBtn.addEventListener("click", () => resetForm());

  /* ---------------- table actions (edit / delete) ---------------- */

  logTableBody.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-action]");
    if (!btn) return;
    const id = btn.dataset.id;
    const entry = entries.find((en) => en.id === id);
    if (!entry) return;

    if (btn.dataset.action === "edit") {
      entryIdField.value = entry.id;
      dateField.value = entry.date;
      timeField.value = entry.time;
      systolicField.value = entry.systolic ?? "";
      diastolicField.value = entry.diastolic ?? "";
      pulseField.value = entry.pulse ?? "";
      sugarValueField.value = entry.sugarValue ?? "";
      sugarContextField.value = entry.sugarContext || "fasting";
      notesField.value = entry.notes || "";
      formTitle.textContent = "Edit entry";
      submitBtn.textContent = "Update entry";
      cancelEditBtn.hidden = false;
      window.scrollTo({ top: 0, behavior: "smooth" });
    }

    if (btn.dataset.action === "delete") {
      if (confirm("Delete this entry? This can't be undone.")) {
        entries = entries.filter((en) => en.id !== id);
        saveEntries(entries);
        renderAll();
      }
    }
  });

  /* ---------------- tabs ---------------- */

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      tabs.forEach((t) => { t.classList.remove("is-active"); t.setAttribute("aria-selected", "false"); });
      tab.classList.add("is-active");
      tab.setAttribute("aria-selected", "true");
      const view = tab.dataset.view;
      tableView.hidden = view !== "table";
      chartView.hidden = view !== "chart";
      if (view === "chart") renderCharts();
    });
  });

  /* ---------------- settings ---------------- */

  settingsBtn.addEventListener("click", () => settingsDialog.showModal());

  settingsDialog.addEventListener("close", () => {
    settings.sugarUnit = sugarUnitSelect.value;
    saveSettings(settings);
    sugarUnitLabelEl.textContent = sugarUnitLabel();
    renderAll();
  });

  clearAllBtn.addEventListener("click", () => {
    if (confirm("Delete ALL entries? This can't be undone.")) {
      entries = [];
      saveEntries(entries);
      settingsDialog.close();
      renderAll();
    }
  });

  /* ---------------- CSV export ---------------- */

  exportBtn.addEventListener("click", () => {
    const sorted = [...entries].sort((a, b) => dtValue(a) - dtValue(b));
    const header = ["Date", "Time", "Systolic (mmHg)", "Diastolic (mmHg)", "Pulse (bpm)", "Blood sugar", "Sugar unit", "Sugar context", "Notes"];
    const rows = sorted.map((e) => [
      e.date,
      e.time,
      e.systolic ?? "",
      e.diastolic ?? "",
      e.pulse ?? "",
      e.sugarValue ?? "",
      e.sugarUnit ? (e.sugarUnit === "mmol" ? "mmol/L" : "mg/dL") : "",
      e.sugarContext ? sugarContextLabel[e.sugarContext] : "",
      (e.notes || "").replace(/\n/g, " "),
    ]);
    const csv = [header, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
      .join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vitals-chart-export-${todayStr()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  });

  /* ---------------- go ---------------- */

  renderAll();
})();
