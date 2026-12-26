(function () {
  "use strict";

  var STORAGE_KEY = "halas-dzien-v1";
  var LEVELS = [80, 83, 85, 88, 91, 94, 97, 100, 103, 106, 109, 112, 115];
  var PRESETS = [
    { name: "Odkurzacz", db: 75, hours: 20 / 60 },
    { name: "Ulica", db: 75, hours: 0.5 },
    { name: "Restauracja", db: 80, hours: 2 },
    { name: "Kosiarka", db: 90, hours: 0.75 },
    { name: "Słuchawki", db: 90, hours: 1 },
    { name: "Wiertarka", db: 95, hours: 10 / 60 },
    { name: "Klub", db: 96, hours: 3 },
    { name: "Koncert", db: 100, hours: 2 },
    { name: "Szlifierka", db: 105, hours: 0.25 }
  ];

  function energyOf(segments) {
    var total = 0;
    for (var i = 0; i < segments.length; i++) {
      total += (segments[i].hours / 8) * Math.pow(2, (segments[i].db - 85) / 3);
    }
    return total;
  }

  function lexFromEnergy(dose) {
    if (!(dose > 0)) return null;
    return 85 + 3 * Math.log2(dose);
  }

  function dosePct(lex) {
    if (lex === null || !isFinite(lex)) return 0;
    return 100 * Math.pow(2, (lex - 85) / 3);
  }

  function partialDose(segment) {
    return 100 * (segment.hours / 8) * Math.pow(2, (segment.db - 85) / 3);
  }

  function hoursUntil(doseNow, levelDb, targetLex) {
    var target = Math.pow(2, (targetLex - 85) / 3);
    var remain = target - doseNow;
    if (remain <= 1e-9) return 0;
    var rate = (1 / 8) * Math.pow(2, (levelDb - 85) / 3);
    if (!(rate > 0)) return Infinity;
    return remain / rate;
  }

  function applySnr(segments, snr) {
    if (!(snr > 0)) return segments.slice();
    return segments.map(function (segment) {
      return {
        id: segment.id,
        name: segment.name,
        db: segment.db - snr,
        hours: segment.hours
      };
    });
  }

  function verdict(lex) {
    if (lex === null || !isFinite(lex)) return "";
    var shown = Math.round(lex * 10) / 10;
    if (shown < 80) return "Poniżej dolnej wartości działania (80 dB).";
    if (shown < 85) return "Między 80 a 85 dB. Przy stałej pracy ochrona słuchu powinna być dostępna.";
    if (shown < 87) return "Górna wartość działania (85 dB) jest osiągnięta. Ochrona słuchu jest obowiązkowa.";
    if (shown === 87) return "To dokładnie wartość graniczna 87 dB. Dłuższy albo głośniejszy hałas już ją przekroczy.";
    return "Wartość graniczna 87 dB jest przekroczona. Skróć czas albo wytłum źródło.";
  }

  function formatDb(value) {
    return new Intl.NumberFormat("pl-PL", {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1
    }).format(value);
  }

  function formatPct(value) {
    if (value > 0 && value < 0.05) return "poniżej 0,1%";
    var digits = value >= 10 ? 0 : 1;
    return new Intl.NumberFormat("pl-PL", {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits
    }).format(value) + "%";
  }

  function formatDuration(hours, cap) {
    if (!isFinite(hours) || hours >= 48) return "ponad 48 godz.";
    if (cap && hours >= 24) return "ponad 24 godz.";
    if (!(hours > 0)) return "już osiągnięty";
    var totalSeconds = Math.round(hours * 3600);
    if (totalSeconds < 60) return Math.max(1, totalSeconds) + " s";
    var totalMinutes = Math.round(hours * 60);
    if (totalMinutes < 60) return totalMinutes + " min";
    var h = Math.floor(totalMinutes / 60);
    var m = totalMinutes % 60;
    if (m === 0) return h + " godz.";
    return h + " godz. " + m + " min";
  }

  function uid() {
    if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
    return String(Date.now()) + Math.random().toString(16).slice(2);
  }

  var api = {
    energyOf: energyOf,
    lexFromEnergy: lexFromEnergy,
    dosePct: dosePct,
    partialDose: partialDose,
    hoursUntil: hoursUntil,
    applySnr: applySnr,
    verdict: verdict,
    formatDuration: formatDuration,
    formatDb: formatDb,
    formatPct: formatPct
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof document === "undefined") return;

  var state = load();
  var announce = document.getElementById("announce");
  var form = document.getElementById("dodaj");
  var formError = document.getElementById("form-error");
  var list = document.getElementById("list");
  var listEmpty = document.getElementById("list-empty");
  var clearBtn = document.getElementById("clear");
  var empty = document.getElementById("empty");
  var result = document.getElementById("result");
  var nextInput = document.getElementById("next-db");
  var snrInput = document.getElementById("snr");
  var halfInput = document.getElementById("half");
  var canStore = true;

  nextInput.value = String(state.nextDb);
  snrInput.value = String(state.snr);
  halfInput.checked = state.half;

  buildPresets();
  buildTable();
  render();

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    var parsed = readForm();
    if (parsed.error) {
      formError.hidden = false;
      formError.textContent = parsed.error;
      return;
    }
    formError.hidden = true;
    formError.textContent = "";
    state.segments.push(parsed.segment);
    document.getElementById("name").value = "";
    document.getElementById("amount").value = "";
    commit("Dodano: " + parsed.segment.name + ".");
    document.getElementById("name").focus();
  });

  document.getElementById("presets").addEventListener("click", function (event) {
    var button = event.target.closest("button");
    if (!button) return;
    var index = Number(button.getAttribute("data-i"));
    var preset = PRESETS[index];
    state.segments.push({
      id: uid(),
      name: preset.name,
      db: preset.db,
      hours: preset.hours
    });
    commit("Dodano przykład: " + preset.name + ".");
  });

  list.addEventListener("click", function (event) {
    var button = event.target.closest("button");
    if (!button) return;
    var id = button.getAttribute("data-id");
    var removed = null;
    state.segments = state.segments.filter(function (segment) {
      if (segment.id === id) {
        removed = segment;
        return false;
      }
      return true;
    });
    commit(removed ? "Usunięto: " + removed.name + "." : "");
  });

  clearBtn.addEventListener("click", function () {
    if (!state.segments.length) return;
    if (!window.confirm("Usunąć wszystkie odcinki z tego dnia?")) return;
    state.segments = [];
    commit("Dzień wyczyszczony.");
    document.getElementById("name").focus();
  });

  nextInput.addEventListener("input", function () {
    var value = nextInput.valueAsNumber;
    if (isFinite(value)) state.nextDb = clamp(value, 0, 160);
    save();
    renderLimits();
  });

  nextInput.addEventListener("change", function () {
    if (isFinite(state.nextDb)) nextInput.value = String(state.nextDb);
  });

  snrInput.addEventListener("input", function () {
    var value = snrInput.valueAsNumber;
    state.snr = isFinite(value) ? clamp(value, 0, 45) : 0;
    save();
    renderResult();
  });

  halfInput.addEventListener("change", function () {
    state.half = halfInput.checked;
    save();
    renderResult();
  });

  snrInput.addEventListener("change", function () {
    snrInput.value = String(state.snr);
  });

  function readForm() {
    var name = document.getElementById("name").value.trim();
    var db = document.getElementById("db").valueAsNumber;
    var amount = document.getElementById("amount").valueAsNumber;
    var unit = document.getElementById("unit").value;
    if (!isFinite(db) || db < 0 || db > 160) {
      return { error: "Podaj poziom od 0 do 160 dB." };
    }
    if (!isFinite(amount) || amount <= 0) {
      return { error: "Podaj czas większy od zera." };
    }
    var hours = unit === "h" ? amount : amount / 60;
    if (hours > 24) return { error: "Jeden odcinek może trwać najwyżej 24 godziny." };
    return {
      segment: {
        id: uid(),
        name: name || "Bez nazwy",
        db: db,
        hours: hours
      }
    };
  }

  function buildPresets() {
    var root = document.getElementById("presets");
    PRESETS.forEach(function (preset, index) {
      var button = document.createElement("button");
      button.type = "button";
      button.setAttribute("data-i", String(index));
      button.textContent = preset.name + " · " + preset.db + " dB · " + formatDuration(preset.hours, false);
      root.appendChild(button);
    });
  }

  function buildTable() {
    var body = document.getElementById("table-body");
    LEVELS.forEach(function (level) {
      var row = document.createElement("tr");
      [level + " dB", formatDuration(hoursUntil(0, level, 85), false), formatDuration(hoursUntil(0, level, 87), false)].forEach(function (text, index) {
        var cell = document.createElement(index === 0 ? "th" : "td");
        if (index === 0) cell.scope = "row";
        cell.textContent = text;
        row.appendChild(cell);
      });
      body.appendChild(row);
    });
  }

  function render() {
    renderList();
    renderResult();
    renderLimits();
  }

  function renderList() {
    list.textContent = "";
    var has = state.segments.length > 0;
    listEmpty.hidden = has;
    clearBtn.disabled = !has;
    state.segments.forEach(function (segment) {
      var item = document.createElement("li");
      var text = document.createElement("div");
      var name = document.createElement("p");
      name.className = "item-name";
      name.textContent = segment.name;
      var meta = document.createElement("p");
      meta.className = "item-meta";
      meta.textContent = formatDb(segment.db) + " dB · " + formatDuration(segment.hours, false) + " · " + formatPct(partialDose(segment)) + " limitu 85 dB";
      text.appendChild(name);
      text.appendChild(meta);
      var button = document.createElement("button");
      button.type = "button";
      button.textContent = "Usuń";
      button.setAttribute("data-id", segment.id);
      button.setAttribute("aria-label", "Usuń odcinek " + segment.name);
      item.appendChild(text);
      item.appendChild(button);
      list.appendChild(item);
    });
  }

  function renderResult() {
    var has = state.segments.length > 0;
    empty.hidden = has;
    result.hidden = !has;
    if (!has) {
      document.getElementById("ear").hidden = true;
      return;
    }
    var energy = energyOf(state.segments);
    var lex = lexFromEnergy(energy);
    var dose = dosePct(lex);
    var hours = state.segments.reduce(function (sum, segment) { return sum + segment.hours; }, 0);
    document.getElementById("lex-num").textContent = formatDb(lex);
    document.getElementById("lex-caption").textContent = "Poziom równoważny LEX,8h w otoczeniu";
    var fill = Math.max(0, Math.min(100, dose));
    document.getElementById("meter-fill").style.width = fill + "%";
    var meter = document.getElementById("meter");
    meter.setAttribute("aria-valuemax", "100");
    meter.setAttribute("aria-valuenow", String(Math.round(Math.min(100, Math.max(0, dose)))));
    meter.setAttribute("aria-valuetext", formatPct(dose) + " dawki względem 85 dB przez 8 godzin");
    document.getElementById("dose-line").textContent = "Dawka względem 85 dB / 8 h: " + formatPct(dose) + ".";
    document.getElementById("verdict").textContent = verdict(lex);
    document.getElementById("day-meta").textContent = state.segments.length + " " + odcinki(state.segments.length) + " · łącznie " + formatDuration(hours, false);
    renderEar(lex);
  }

  function renderEar(lex) {
    var ear = document.getElementById("ear");
    var snr = effectiveSnr();
    if (!(snr > 0)) {
      ear.hidden = true;
      ear.textContent = "";
      return;
    }
    var protectedLex = lex - snr;
    var label = state.half
      ? "połowa z " + formatDb(state.snr) + " dB SNR"
      : "SNR " + formatDb(state.snr) + " dB";
    ear.hidden = false;
    ear.textContent = "Pod ochronnikiem (" + label + "): " + formatDb(protectedLex) + " dB. " + verdict(protectedLex);
  }

  function renderLimits() {
    var root = document.getElementById("limits");
    root.textContent = "";
    var level = isFinite(nextInput.valueAsNumber) ? nextInput.valueAsNumber : state.nextDb;
    if (!isFinite(level) || level < 0 || level > 160) {
      var warn = document.createElement("li");
      warn.textContent = "Podaj poziom od 0 do 160 dB.";
      root.appendChild(warn);
      return;
    }
    var energy = energyOf(state.segments);
    [
      ["Do 80 dB", 80],
      ["Do 85 dB", 85],
      ["Do 87 dB", 87]
    ].forEach(function (row) {
      var item = document.createElement("li");
      var label = document.createElement("span");
      label.textContent = row[0];
      var value = document.createElement("strong");
      value.textContent = formatDuration(hoursUntil(energy, level, row[1]), true);
      item.appendChild(label);
      item.appendChild(value);
      root.appendChild(item);
    });
  }

  function effectiveSnr() {
    var snr = isFinite(state.snr) ? state.snr : 0;
    if (snr <= 0) return 0;
    return state.half ? snr / 2 : snr;
  }

  function commit(message) {
    save();
    render();
    if (message) announce.textContent = message + " " + summary();
  }

  function summary() {
    if (!state.segments.length) return "Dzień jest pusty.";
    var lex = lexFromEnergy(energyOf(state.segments));
    return "Poziom równoważny " + formatDb(lex) + " dB, dawka " + formatPct(dosePct(lex)) + ".";
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        segments: state.segments,
        snr: state.snr,
        half: state.half,
        nextDb: state.nextDb
      }));
      canStore = true;
      var note = document.getElementById("store-note");
      if (note) note.hidden = true;
    } catch (error) {
      if (canStore) {
        canStore = false;
        var note = document.getElementById("store-note");
        if (note) {
          note.hidden = false;
          note.textContent = "Nie udało się zapisać dnia na tym urządzeniu. Wynik zniknie po odświeżeniu.";
        }
        announce.textContent = "Nie udało się zapisać dnia na tym urządzeniu.";
      }
    }
  }

  function load() {
    var fresh = { segments: [], snr: 0, half: false, nextDb: 90 };
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return fresh;
      var data = JSON.parse(raw);
      if (!data || !Array.isArray(data.segments)) return fresh;
      fresh.segments = data.segments.filter(validSegment).map(function (segment) {
        return {
          id: String(segment.id || uid()),
          name: String(segment.name || "Bez nazwy").slice(0, 48),
          db: Number(segment.db),
          hours: Number(segment.hours)
        };
      });
      if (isFinite(Number(data.snr))) fresh.snr = clamp(Number(data.snr), 0, 45);
      if (isFinite(Number(data.nextDb))) fresh.nextDb = clamp(Number(data.nextDb), 0, 160);
      fresh.half = Boolean(data.half);
    } catch (error) {
      return fresh;
    }
    return fresh;
  }

  function validSegment(segment) {
    return segment && isFinite(Number(segment.db)) && isFinite(Number(segment.hours)) && Number(segment.hours) > 0 && Number(segment.db) >= 0 && Number(segment.db) <= 160 && Number(segment.hours) <= 24;
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function odcinki(count) {
    if (count === 1) return "odcinek";
    var mod10 = count % 10;
    var mod100 = count % 100;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "odcinki";
    return "odcinków";
  }
})();
