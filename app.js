/* Жизнь — еда и режим. Vanilla JS, без сборок. Состояние в localStorage. */
(function () {
  "use strict";
  var D = window.APP_DATA;
  if (!D) { document.getElementById("view").innerHTML = "<div class='empty'>Нет данных (data.js не загрузился)</div>"; return; }

  var WD = D.weekdays;
  var planByDay = {}; D.plan.forEach(function (d) { planByDay[d.day] = d; });

  /* ---------- state ---------- */
  var LS = "lifeos_v1";
  var state = load();
  function load() {
    var base = { section: "food", tabFood: "today", tabLife: "routine",
      checks: {}, routine: {}, shop: {}, weights: [], viewDay: null };
    try { var s = JSON.parse(localStorage.getItem(LS)); if (s) return Object.assign(base, s); } catch (e) {}
    return base;
  }
  var saveTimer = null;
  function save() { clearTimeout(saveTimer); saveTimer = setTimeout(function () {
    try { localStorage.setItem(LS, JSON.stringify(state)); } catch (e) {}
  }, 120); }

  /* ---------- date helpers ---------- */
  function pad(n) { return n < 10 ? "0" + n : "" + n; }
  function iso(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function todayDate() { return new Date(); }
  function todayISO() { return iso(todayDate()); }
  function weekdayIdx(d) { return (d.getDay() + 6) % 7; }      // 0=Mon
  function todayName() { return WD[weekdayIdx(todayDate())]; }
  function mondayISO(d) { var x = new Date(d); x.setDate(x.getDate() - weekdayIdx(x)); return iso(x); }
  function weekKey() { return mondayISO(todayDate()); }
  var RU_DATE = ["воскресенье","понедельник","вторник","среда","четверг","пятница","суббота"];
  function humanToday() { var d = todayDate(); return RU_DATE[d.getDay()][0].toUpperCase() + RU_DATE[d.getDay()].slice(1) + ", " + d.getDate() + " " +
    ["янв","фев","мар","апр","мая","июн","июл","авг","сен","окт","ноя","дек"][d.getMonth()]; }

  /* ---------- format ---------- */
  function r0(n) { return Math.round(n || 0); }
  function fmt(n) { return r0(n).toLocaleString("ru-RU"); }
  function rub(n) { return fmt(n) + " ₽"; }
  function esc(s) { return ("" + (s == null ? "" : s)).replace(/[&<>"']/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]; }); }

  /* ---------- checks ---------- */
  function isChecked(map, dateKey, id) { return !!(map[dateKey] && map[dateKey][id]); }
  function toggleCheck(map, dateKey, id) {
    if (!map[dateKey]) map[dateKey] = {};
    if (map[dateKey][id]) delete map[dateKey][id]; else map[dateKey][id] = 1;
    save();
  }

  /* ---------- targets ---------- */
  function dayTarget(day) {
    var t = D.targets;
    // прогресс «Сегодня» считаем от фактического плана дня, а не от общих таргетов:
    // меню осознанно даёт больше белка (203-232 г), бары должны сходиться к 100% при съеденном дне
    if (day && day.totals && day.totals.kcal) {
      return { kcal: day.totals.kcal, protein: day.totals.protein, fat: day.totals.fat, carb: day.totals.carb };
    }
    var kc = day && day.training_day ? t.training_day_kcal : t.rest_day_kcal;
    return { kcal: kc || t.kcal, protein: t.protein_g, fat: t.fat_g, carb: t.carb_g };
  }

  /* ====================================================== RENDER ROUTER */
  var TABS = {
    food: [["today", "Сегодня"], ["week", "Неделя"], ["shop", "Покупки"], ["health", "Здоровье"], ["weight", "Вес"]],
    life: [["routine", "Режим дня"], ["advice", "Советы"]]
  };
  // deep-link: #food/health, #life/routine — открыть нужный экран по ссылке
  (function () {
    var h = (location.hash || "").replace(/^#/, "").split("/");
    if (h[0] === "food" || h[0] === "life") {
      state.section = h[0];
      var known = TABS[h[0]].some(function (t) { return t[0] === h[1]; });
      if (h[1] && known) { if (h[0] === "food") state.tabFood = h[1]; else state.tabLife = h[1]; }
    }
    // битый таб из старого localStorage не должен давать пустой экран
    if (!TABS.food.some(function (t) { return t[0] === state.tabFood; })) state.tabFood = "today";
    if (!TABS.life.some(function (t) { return t[0] === state.tabLife; })) state.tabLife = "routine";
  })();
  function curTab() { return state.section === "food" ? state.tabFood : state.tabLife; }
  function setTab(t) { if (state.section === "food") state.tabFood = t; else state.tabLife = t; state.viewDay = null; save(); render(); }

  function renderSubnav() {
    var nav = document.getElementById("subnav");
    var tabs = TABS[state.section];
    nav.innerHTML = tabs.map(function (t) {
      return "<button class='tab" + (curTab() === t[0] ? " active" : "") + "' data-tab='" + t[0] + "'>" + t[1] + "</button>";
    }).join("");
  }

  var lastRenderISO = null; // дата, на которую отрисован экран (сторож смены дня через полночь)
  function render(keepScroll) {
    lastRenderISO = todayISO();
    document.getElementById("todayLabel").textContent = humanToday();
    Array.prototype.forEach.call(document.querySelectorAll(".seg"), function (b) {
      b.classList.toggle("active", b.dataset.section === state.section);
    });
    renderSubnav();
    var v = document.getElementById("view");
    var t = curTab();
    if (state.section === "food") {
      if (state.viewDay && t === "week") v.innerHTML = viewDayDetail(state.viewDay);
      else if (t === "today") v.innerHTML = viewToday();
      else if (t === "week") v.innerHTML = viewWeek();
      else if (t === "shop") v.innerHTML = viewShop();
      else if (t === "health") v.innerHTML = viewHealth();
      else if (t === "weight") v.innerHTML = viewWeight();
    } else {
      if (t === "routine") v.innerHTML = viewRoutine();
      else if (t === "advice") v.innerHTML = viewAdvice();
    }
    if (t === "weight") drawSpark();
    if (!keepScroll) window.scrollTo({ top: 0 });
  }

  /* ====================================================== FOOD: TODAY */
  function macroBlock(consumed, target) {
    function m(label, key, unit, cls) {
      var c = consumed[key], tg = target[key], pct = tg ? Math.min(100, (c / tg) * 100) : 0;
      return "<div class='macro'><div class='v'>" + r0(c) + "<span class='dim' style='font-size:11px'>/" + r0(tg) + "</span></div>" +
        "<div class='l'>" + label + "</div><div class='bar " + cls + "'><i style='width:" + pct + "%'></i></div></div>";
    }
    return "<div class='macros'>" +
      m("ккал", "kcal", "", "b-kcal") +
      m("белок", "protein", "г", "b-prot") +
      m("жиры", "fat", "г", "b-fat") +
      m("углев", "carb", "г", "b-carb") + "</div>";
  }

  function sumChecked(day, dateKey) {
    var s = { kcal: 0, protein: 0, fat: 0, carb: 0 };
    day.meals.forEach(function (meal, mi) {
      meal.items.forEach(function (it, ii) {
        var id = day.day + "|" + mi + "|" + ii;
        if (isChecked(state.checks, dateKey, id)) {
          s.kcal += it.kcal || 0; s.protein += it.protein || 0; s.fat += it.fat || 0; s.carb += it.carb || 0;
        }
      });
    });
    return s;
  }

  function mealHTML(day, meal, mi, dateKey, interactive) {
    var done = 0, tot = meal.items.length;
    var rows = meal.items.map(function (it, ii) {
      var id = day.day + "|" + mi + "|" + ii;
      var on = interactive && isChecked(state.checks, dateKey, id);
      if (on) done++;
      return "<div class='item" + (on ? " done" : "") + "'" + (interactive ? " data-act='meal' data-id='" + id + "'" : "") + ">" +
        (interactive ? "<div class='chk" + (on ? " on" : "") + "'>" + (on ? "✓" : "") + "</div>" : "<div class='chk' style='visibility:hidden'></div>") +
        "<div style='flex:1'><div class='iname'>" + esc(it.product) + "</div>" +
        "<div class='imeta'><span class='igrams'>" + r0(it.grams) + " г</span> · " + r0(it.kcal) + " ккал · Б " + r0(it.protein) + " Ж " + r0(it.fat) + " У " + r0(it.carb) +
        "</div><div class='istore'>" + esc(it.store || "") + "</div></div></div>";
    }).join("");
    return "<div class='meal'><div class='meal-h'><div><div class='mt'>" + esc(meal.name) +
      (meal.time ? " <span class='time'>" + esc(meal.time) + "</span>" : "") + "</div>" +
      "<div class='mk'>" + r0(meal.meal_kcal || meal.items.reduce(function (a, b) { return a + (b.kcal || 0); }, 0)) + " ккал" +
      (interactive ? " · " + done + "/" + tot : "") + "</div></div></div>" +
      "<div class='items'>" + rows + "</div></div>";
  }

  function viewToday() {
    var name = todayName(), day = planByDay[name], dateKey = todayISO();
    if (!day) return "<div class='empty'>Нет плана на сегодня</div>";
    var tg = dayTarget(day), cons = sumChecked(day, dateKey);
    var h = "<div class='card'><div class='dayhero'><div><div class='d'>" + esc(name) + "</div>" +
      "<div class='focus'>" + esc(day.health_focus || "") + "</div></div>" +
      "<span class='pill " + (day.training_day ? "tren'>Тренировка" : "rest'>Отдых") + "</span></div>" +
      macroBlock(cons, tg) +
      "<div class='small muted' style='margin-top:10px'>План дня: " + fmt(tg.kcal) + " ккал · Б " + r0(tg.protein) + " Ж " + r0(tg.fat) + " У " + r0(tg.carb) + " г. Отмечай съеденное.</div></div>";
    h += day.meals.map(function (meal, mi) { return mealHTML(day, meal, mi, dateKey, true); }).join("");
    h += installFoot();
    return h;
  }

  function viewDayDetail(name) {
    var day = planByDay[name]; if (!day) return "<div class='empty'>Нет дня</div>";
    // здесь «Цель» — общий таргет трен/отдых, не day.totals (иначе тавтология с «Итого»)
    var goalKcal = day.training_day ? D.targets.training_day_kcal : D.targets.rest_day_kcal;
    var tot = day.totals || {};
    var h = "<div class='card'><button class='btn ghost sm' data-act='backweek' style='margin-bottom:12px'>‹ К неделе</button>" +
      "<div class='dayhero'><div><div class='d'>" + esc(name) + "</div><div class='focus'>" + esc(day.health_focus || "") + "</div></div>" +
      "<span class='pill " + (day.training_day ? "tren'>Тренировка" : "rest'>Отдых") + "</span></div>" +
      "<div class='small muted' style='margin-top:8px'>Итого: <b style='color:var(--txt)'>" + fmt(tot.kcal) + " ккал</b> · Б " + r0(tot.protein) + " Ж " + r0(tot.fat) + " У " + r0(tot.carb) + " г" +
      (tot.cost_rub ? " · ~" + rub(tot.cost_rub) : "") + ". Цель " + fmt(goalKcal) + " ккал.</div></div>";
    h += day.meals.map(function (meal, mi) { return mealHTML(day, meal, mi, null, false); }).join("");
    return h;
  }

  /* ====================================================== FOOD: WEEK */
  function viewWeek() {
    var tn = todayName();
    var h = "<div class='card tight'><div class='small muted'>7 дней под набор массы. Тренировочные дни ~" + fmt(D.targets.training_day_kcal) +
      " ккал, дни отдыха ~" + fmt(D.targets.rest_day_kcal) + ". Нажми день для состава.</div></div>";
    h += D.planSummary.map(function (d) {
      return "<div class='weekrow" + (d.day === tn ? " today" : "") + "' data-act='openday' data-day='" + esc(d.day) + "'>" +
        "<div style='min-width:0'><div class='wd'>" + esc(d.day) + " " +
        "<span class='pill " + (d.training_day ? "tren'>трен" : "rest'>отдых") + "</span>" + (d.day === tn ? " <span class='tiny' style='color:var(--accent)'>• сегодня</span>" : "") + "</div>" +
        "<div class='wf'>" + esc((d.health_focus || "").split(":")[0]) + "</div></div>" +
        "<div class='wk'><b>" + fmt(d.kcal) + "</b> ккал<br>Б " + r0(d.protein) + " г" + (d.cost_rub ? "<br>~" + rub(d.cost_rub) : "") + "</div></div>";
    }).join("");
    return h;
  }

  /* ====================================================== FOOD: SHOPPING */
  function viewShop() {
    var wk = weekKey(), sh = D.shopping, cap = D.profile.budget_week_cap_rub;
    var bought = 0, total = 0, boughtCnt = 0, totCnt = 0;
    sh.stores.forEach(function (st) { (st.items || []).forEach(function (it) {
      total += it.line_cost_rub || 0; totCnt++;
      if (isChecked(state.shop, wk, st.store + "|" + it.product)) { bought += it.line_cost_rub || 0; boughtCnt++; }
    }); });
    var overCap = sh.weekly_total_rub > cap;
    var h = "<div class='card'><div class='card-h'><h2>Список покупок</h2>" +
      "<span class='badge " + (overCap ? "over'>номинал выше потолка" : "ok'>в бюджете") + "</span></div>" +
      "<div class='kpi'>" +
      "<div class='k'><div class='v'>" + fmt(sh.weekly_total_rub) + "</div><div class='l'>₽ корзина/нед</div></div>" +
      "<div class='k'><div class='v'>" + fmt(sh.daily_avg_rub) + "</div><div class='l'>₽ в день (с запасом)</div></div>" +
      "<div class='k'><div class='v small'>" + boughtCnt + "/" + totCnt + "</div><div class='l'>куплено позиций</div></div></div>" +
      "<div class='spread small' style='margin-top:12px'><span class='muted'>Куплено на " + rub(bought) + "</span><span class='muted'>Потолок " + rub(cap) + "</span></div>" +
      "<div class='bar b-cost'><i style='width:" + Math.min(100, (sh.weekly_total_rub / cap) * 100) + "%'></i></div>" +
      "</div>";

    h += "<details class='acc'><summary>Почему корзина выше 14000 и как ужать <span class='chev'>›</span></summary><div class='body'><div class='note'>" + esc(sh.notes) + "</div></div></details>";

    sh.stores.forEach(function (st) {
      if (!st.items || !st.items.length) return;
      h += "<div class='card'><div class='shopstore'><span>" + esc(st.store) + "</span><span class='muted'>" + rub(st.store_total_rub) + "</span></div>";
      h += st.items.map(function (it) {
        var id = st.store + "|" + it.product, on = isChecked(state.shop, wk, id);
        return "<div class='shopitem" + (on ? " done" : "") + "' data-act='shop' data-id='" + esc(id) + "'>" +
          "<div class='chk" + (on ? " on" : "") + "'>" + (on ? "✓" : "") + "</div>" +
          "<div style='min-width:0;flex:1'><div class='sname'>" + esc(it.product) +
          (it.url ? " <a class='lnk' href='" + esc(it.url) + "' target='_blank' rel='noopener' data-stop='1'>открыть</a>" : "") +
          "</div><div class='sqty'>" + esc(it.qty || "") + "</div></div>" +
          "<div class='scost'>" + rub(it.line_cost_rub) + "</div></div>";
      }).join("");
      h += "</div>";
    });
    h += "<button class='btn ghost' data-act='resetshop' style='width:100%'>Сбросить отметки покупок недели</button>";
    h += "<div class='foot'>Цены ВкусВилла на 25.06.2026, ориентир. Проверяй при заказе.</div>";
    return h;
  }

  /* ====================================================== FOOD: HEALTH */
  function viewHealth() {
    var t = D.targets, n = D.nutrition;
    var h = "<div class='card'><div class='card-h'><h2>Цель по нутриентам</h2></div><div class='kpi'>" +
      "<div class='k'><div class='v'>" + fmt(t.kcal) + "</div><div class='l'>ккал/день (сред.)</div></div>" +
      "<div class='k'><div class='v'>" + t.protein_g + "</div><div class='l'>белок, г</div></div>" +
      "<div class='k'><div class='v'>" + t.fat_g + "</div><div class='l'>жиры, г</div></div></div>" +
      "<div class='kpi' style='margin-top:9px'>" +
      "<div class='k'><div class='v'>" + t.carb_g + "</div><div class='l'>углеводы, г</div></div>" +
      "<div class='k'><div class='v small'>" + fmt(t.training_day_kcal) + "</div><div class='l'>трен. день</div></div>" +
      "<div class='k'><div class='v small'>" + fmt(t.rest_day_kcal) + "</div><div class='l'>день отдыха</div></div></div></div>";

    if (n.supplements && n.supplements.length) {
      h += "<details class='acc'><summary>Добавки <span class='chev'>›</span></summary><div class='body'>" +
        n.supplements.map(function (s) { return "<div class='fline'><div class='fw' style='color:var(--txt2)'>• " + esc(s) + "</div></div>"; }).join("") + "</div></details>";
    }

    h += "<div class='grouplabel'>Линзы здоровья — что добавить и что убрать</div>";
    D.health.forEach(function (L) {
      var inc = (L.include || []).map(function (f) {
        return "<div class='fline'><div class='fn'><span class='tag inc'>есть</span>" + esc(f.food) + (f.nutrient ? " <span class='nut'>" + esc(f.nutrient) + "</span>" : "") + "</div><div class='fw'>" + esc(f.why) + "</div></div>";
      }).join("");
      var avo = (L.avoid || []).map(function (f) {
        return "<div class='fline'><div class='fn'><span class='tag avo'>убрать</span>" + esc(f.food) + "</div><div class='fw'>" + esc(f.why) + "</div></div>";
      }).join("");
      h += "<details class='acc'><summary>" + esc(L.lens) + " <span class='chev'>›</span></summary><div class='body'>" +
        (L.summary ? "<p class='lens-sum'>" + esc(L.summary) + "</p>" : "") + inc + avo + "</div></details>";
    });

    if (n.notes) h += "<details class='acc'><summary>Как считались калории и контроль набора <span class='chev'>›</span></summary><div class='body'><div class='note'>" + esc(n.notes) + "</div></div></details>";
    return h;
  }

  /* ====================================================== FOOD: WEIGHT */
  function viewWeight() {
    var ws = state.weights.slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    var cur = ws.length ? ws[ws.length - 1].kg : null;
    var first = ws.length ? ws[0].kg : null;
    var delta = (cur != null && first != null) ? (cur - first) : 0;
    var h = "<div class='card'><div class='card-h'><h2>Вес</h2><span class='small muted'>цель 95-100 кг</span></div>" +
      "<div class='kpi'>" +
      "<div class='k'><div class='v'>" + (cur != null ? cur : "—") + "</div><div class='l'>сейчас, кг</div></div>" +
      "<div class='k'><div class='v small " + (delta >= 0 ? "wdelta up" : "wdelta down") + "'>" + (delta >= 0 ? "+" : "") + (Math.round(delta * 10) / 10) + "</div><div class='l'>с начала, кг</div></div>" +
      "<div class='k'><div class='v small'>" + (cur != null ? Math.max(0, Math.round((95 - cur) * 10) / 10) : "—") + "</div><div class='l'>до 95, кг</div></div></div>" +
      "<svg class='spark' id='spark' viewBox='0 0 300 84' preserveAspectRatio='none'></svg>" +
      "<div class='winput' style='margin-top:8px'><input id='wkg' type='number' inputmode='decimal' step='0.1' placeholder='кг, напр. 85.4'>" +
      "<input id='wdate' type='date' value='" + todayISO() + "' style='width:150px'>" +
      "<button class='btn' data-act='addw'>Записать</button></div>" +
      "<div class='small dim' style='margin-top:8px'>Взвешивайся 2-4 раза в неделю утром натощак, ориентируйся на среднее за неделю.</div></div>";
    h += "<div class='card'><div class='wlist'>" + (ws.length ? ws.slice().reverse().map(function (w, i, arr) {
      var prev = arr[i + 1]; var dd = prev ? Math.round((w.kg - prev.kg) * 10) / 10 : null;
      return "<div class='wrow'><span>" + esc(w.date) + "</span><span><b>" + w.kg + "</b> кг " +
        (dd != null ? "<span class='small " + (dd >= 0 ? "wdelta up" : "wdelta down") + "'>" + (dd >= 0 ? "+" : "") + dd + "</span>" : "") +
        " <button class='del' data-act='delw' data-date='" + esc(w.date) + "'>✕</button></span></div>";
    }).join("") : "<div class='empty'>Пока нет записей</div>") + "</div></div>";
    return h;
  }

  function drawSpark() {
    var svg = document.getElementById("spark"); if (!svg) return;
    var ws = state.weights.slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    if (ws.length < 2) { svg.innerHTML = "<text x='150' y='46' fill='#6b7686' font-size='11' text-anchor='middle'>нужно 2+ записи для графика</text>"; return; }
    var vals = ws.map(function (w) { return w.kg; });
    var min = Math.min.apply(null, vals) - 0.5, max = Math.max.apply(null, vals) + 0.5;
    var W = 300, H = 84, pad = 6;
    function X(i) { return pad + (W - 2 * pad) * (i / (ws.length - 1)); }
    function Y(v) { return H - pad - (H - 2 * pad) * ((v - min) / (max - min || 1)); }
    var pts = ws.map(function (w, i) { return X(i) + "," + Y(w.kg); }).join(" ");
    var dots = ws.map(function (w, i) { return "<circle cx='" + X(i) + "' cy='" + Y(w.kg) + "' r='2.6' fill='#34c759'/>"; }).join("");
    svg.innerHTML = "<polyline points='" + pts + "' fill='none' stroke='#34c759' stroke-width='2' stroke-linejoin='round'/>" + dots;
  }

  /* ====================================================== LIFE: ROUTINE */
  function viewRoutine() {
    var area = D.life[0]; var dateKey = todayISO();
    var done = 0, tot = (area.routine || []).length;
    var nodes = (area.routine || []).map(function (n, i) {
      var id = "r" + i, on = isChecked(state.routine, dateKey, id); if (on) done++;
      return "<div class='tnode" + (on ? " done" : "") + "' data-act='routine' data-id='" + id + "'>" +
        "<div class='tm'>" + esc(n.time) + "</div>" +
        "<div class='tcard'><div class='chk" + (on ? " on" : "") + "'>" + (on ? "✓" : "") + "</div>" +
        "<div style='flex:1'><div class='tact'>" + esc(n.action) + "</div><div class='twhy'>" + esc(n.why) + "</div></div></div></div>";
    }).join("");
    return "<div class='card'><div class='card-h'><h2>Режим дня</h2><span class='small muted'>" + done + "/" + tot + " сегодня</span></div>" +
      "<div class='small muted'>" + esc(area.area) + ". Отмечай по ходу дня, сбрасывается каждый день.</div></div>" +
      "<div class='tline'>" + nodes + "</div>";
  }

  /* ====================================================== LIFE: ADVICE */
  function adviceAcc(title, list, kind) {
    if (!list || !list.length) return "";
    var rows = list.map(function (a) {
      return "<div class='fline'><div class='fn'><span class='tag " + (kind === "do" ? "inc'>+" : "avo'>–") + "</span>" + esc(a.advice) + "</div><div class='fw'>" + esc(a.why) + "</div></div>";
    }).join("");
    return "<details class='acc'><summary>" + esc(title) + " <span class='chev'>›</span></summary><div class='body'>" + rows + "</div></details>";
  }
  function routineRefAcc(title, routine) {
    if (!routine || !routine.length) return "";
    var rows = routine.map(function (n) {
      return "<div class='fline'><div class='fn'><span class='nut'>" + esc(n.time) + "</span> " + esc(n.action) + "</div><div class='fw'>" + esc(n.why) + "</div></div>";
    }).join("");
    return "<details class='acc'><summary>" + esc(title) + " <span class='chev'>›</span></summary><div class='body'>" + rows + "</div></details>";
  }
  function viewAdvice() {
    var h = "<div class='card tight'><div class='small muted'>Доказательные советы по сну, утру и продуктивности. Раздел «по жизни»: что делать и чего не делать.</div></div>";
    var a0 = D.life[0], a1 = D.life[1];
    h += "<div class='grouplabel'>Сон и утро</div>";
    h += adviceAcc("Делать", a0.do_list, "do");
    h += adviceAcc("Не делать", a0.dont_list, "dont");
    if (a1) {
      h += "<div class='grouplabel'>Продуктивность и энергия дня</div>";
      h += adviceAcc("Делать", a1.do_list, "do");
      h += adviceAcc("Не делать", a1.dont_list, "dont");
      h += routineRefAcc("Продуктивный день по часам", a1.routine);
    }
    return h;
  }

  /* ====================================================== INSTALL */
  var deferredPrompt = null;
  window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); deferredPrompt = e; });
  var IS_IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1); // iPadOS 13+ маскируется под Mac
  function isStandalone() {
    return navigator.standalone === true || (window.matchMedia && matchMedia("(display-mode: standalone)").matches);
  }
  function installFoot() {
    var foot = "<div class='foot'>Сгенерировано " + esc(D.generatedAt) + " · данные ВкусВилла ориентировочные</div>";
    if (deferredPrompt) {
      return "<button class='btn' data-act='install' style='width:100%;margin-top:4px'>Установить на телефон</button>" + foot;
    }
    // beforeinstallprompt есть только в Chromium; на iOS ставится руками через Safari
    if (IS_IOS && !isStandalone() && location.protocol.indexOf("http") === 0) {
      return "<div class='foot'>Поставить как приложение: в Safari нажми «Поделиться», затем «На экран Домой»</div>" + foot;
    }
    return foot;
  }

  /* ====================================================== EVENTS */
  function toast(msg) { var t = document.getElementById("toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(t._t); t._t = setTimeout(function () { t.classList.remove("show"); }, 1600); }

  document.getElementById("sectionSwitch").addEventListener("click", function (e) {
    var b = e.target.closest(".seg"); if (!b) return;
    state.section = b.dataset.section; state.viewDay = null; save(); render();
  });
  document.getElementById("subnav").addEventListener("click", function (e) {
    var b = e.target.closest(".tab"); if (!b) return; setTab(b.dataset.tab);
  });

  document.getElementById("view").addEventListener("click", function (e) {
    if (e.target.closest("[data-stop]")) return; // let links work
    var el = e.target.closest("[data-act]"); if (!el) return;
    var act = el.dataset.act;
    // экран отрисован до полуночи, тап уже в новом дне: не пишем чек в чужую дату, просто обновляем экран
    if ((act === "meal" || act === "routine" || act === "shop" || act === "resetshop") && lastRenderISO !== todayISO()) {
      render(); toast("Наступил новый день, экран обновлён"); return;
    }
    if (act === "meal") { toggleCheck(state.checks, todayISO(), el.dataset.id); render(true); }
    else if (act === "routine") { toggleCheck(state.routine, todayISO(), el.dataset.id); render(true); }
    else if (act === "shop") { toggleCheck(state.shop, weekKey(), el.dataset.id); render(true); }
    else if (act === "openday") { state.viewDay = el.dataset.day; save(); render(); }
    else if (act === "backweek") { state.viewDay = null; save(); render(); }
    else if (act === "resetshop") { state.shop[weekKey()] = {}; save(); render(true); toast("Отметки покупок сброшены"); }
    else if (act === "addw") { addWeight(); }
    else if (act === "delw") { state.weights = state.weights.filter(function (w) { return w.date !== el.dataset.date; }); save(); render(); }
    else if (act === "install") { if (deferredPrompt) { deferredPrompt.prompt(); deferredPrompt = null; } }
  });

  function addWeight() {
    var kg = parseFloat((document.getElementById("wkg").value || "").replace(",", "."));
    var date = document.getElementById("wdate").value || todayISO();
    if (!kg || kg < 30 || kg > 250) { toast("Введи вес в кг"); return; }
    state.weights = state.weights.filter(function (w) { return w.date !== date; });
    state.weights.push({ date: date, kg: Math.round(kg * 10) / 10 });
    save(); render(); toast("Записано: " + (Math.round(kg * 10) / 10) + " кг");
  }

  /* ====================================================== SW + INIT */
  if ("serviceWorker" in navigator && location.protocol.indexOf("http") === 0) {
    window.addEventListener("load", function () { navigator.serviceWorker.register("sw.js").catch(function () {}); });
  }
  render();
})();
