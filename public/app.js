"use strict";
const $ = (s) => document.querySelector(s),
  main = $("main"),
  modal = $("dialog");
const esc = (x) =>
  String(x ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;")
    .replaceAll(">", "&gt;");
const uid = () => crypto.randomUUID(),
  iso = (d) =>
    new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10),
  today = () => iso(new Date());
const pretty = (d) =>
  new Date(d + "T12:00").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
const catalog = (s) =>
  s.split("|").map((name) => ({ id: uid(), name, createdAt: Date.now() }));
const defaults = {
  displayName: "",
  preferredWeightUnit: "kg",
  preferredDistanceUnit: "m",
  preferredHeightUnit: "in",
  bodyweightUnit: "kg",
  isPremium: false,
};
const key = "implement-strength-v1";
let db = {
  schemaVersion: 1,
  profile: { ...defaults },
  implements: catalog(
    "Atlas Stone|Axle|Barbell|Circus Dumbbell|Farmers Handles|Frame|Husafell Stone|Keg|Log|Natural Stone|Power Stairs|Sandbag|Silver Dollar|Sled|Wagon Wheel|Yoke",
  ),
  exercises: catalog(
    "Carry|Clean & Press|Deadlift|Drag|Hold|Jerk|Load|Over Shoulder|Press|Pull|Row|Squat|To Shoulder|Toss",
  ),
  eventGroups: [],
  workoutLogs: [],
};
let p = db.profile,
  logs = db.workoutLogs,
  records = [],
  page,
  edit = null,
  filter = {},
  month = today().slice(0, 7),
  timerEnd = 0,
  notice;
function toast(s) {
  $("output").textContent = s;
  clearTimeout(notice);
  notice = setTimeout(() => ($("output").textContent = ""), 3500);
}
function save(next) {
  try {
    queueSave(next);
  } catch {
    alert("Could not save. Check browser storage and reload before trying again.");
    return false;
  }
  db = next;
  p = db.profile;
  logs = db.workoutLogs;
  return true;
}
const units = {
  weight: { kg: 1, lbs: 1 / 2.20462 },
  distance: { m: 1, ft: 0.3048, yd: 0.9144 },
  height: { in: 2.54, cm: 1, ft: 30.48 },
};
const metrics = {
  weight: "Weight",
  distance: "Distance",
  height: "Height",
  timeSeconds: "Fastest time",
  estimate: "Est. 1RM",
};
const pref = (k) => "preferred" + k[0].toUpperCase() + k.slice(1) + "Unit";
function score(l, k) {
  if (k === "timeSeconds") return l[k];
  if (k === "estimate")
    return score(l, "weight") * (l.reps > 1 ? 1 + l.reps / 30 : 1);
  const u = units[k],
    v = l[k] * u[l[k + "Unit"] || Object.keys(u)[0]];
  return +v.toFixed(k === "weight" ? 1 : 2);
}
const round = (n) => +n.toFixed(2);
function value(l, k) {
  if (k === "timeSeconds") return l[k] + " s";
  let m = k === "estimate" ? "weight" : k,
    u = p[pref(m)];
  return round(score(l, k) / units[m][u]) + " " + u;
}
function compute() {
  logs.sort(
    (a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt,
  );
  records = [];
  for (let k in metrics) {
    const best = new Map(),
      dir = k === "timeSeconds" ? 1 : -1;
    const sorted = logs
      .filter((l) => score(l, k) > 0)
      .sort(
        (a, b) =>
          dir * (score(a, k) - score(b, k)) ||
          (b.reps || 0) - (a.reps || 0) ||
          (b.sets || 0) - (a.sets || 0),
      );
    for (let l of sorted) {
      let id = JSON.stringify([l.implementId, l.exerciseId]);
      if (!best.has(id)) best.set(id, { l, k });
    }
    records.push(...best.values());
  }
}
const paths = {
  Home: "M3 10 12 3l9 7v11h-6v-7H9v7H3Z",
  Log: "M12 4v16M4 12h16",
  History: "M3 5h18v16H3ZM7 3v4m10-4v4M3 10h18M8 15h2m4 0h2",
  Progress: "M3 3v18h18M6 16l5-6 4 3 6-8",
  Profile: "M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0",
};
const icon = (n) =>
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' +
  paths[n] +
  '"/></svg>';
const btn = (label, action, cls = "") =>
  '<button type="button" class="' +
  cls +
  '" data-do="' +
  action +
  '">' +
  label +
  "</button>";
const add =
  '<a class="button primary" href="#Log">' + icon("Log") + "Log workout</a>";
const panel = (title, html) =>
  '<section class="panel stack"><h2>' + title + "</h2>" + html + "</section>";
const pageTitle = (title, extra = "") =>
  '<div class="top spread"><div><span class="tag">' +
  new Date().toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "short",
  }) +
  "</span><h1>" +
  esc(title) +
  "</h1></div>" +
  extra +
  "</div>";
const input = (label, k, v = "", type = "number", attrs = "") =>
  "<label>" +
  label +
  '<input name="' +
  k +
  '" type="' +
  type +
  '" value="' +
  esc(v) +
  '" ' +
  (type === "number" ? 'min="0" step="any" ' : "") +
  attrs +
  "></label>";
function select(label, k, list, v, placeholder = "") {
  return (
    "<label>" +
    label +
    '<select name="' +
    k +
    '">' +
    (placeholder ? '<option value="">' + placeholder + "</option>" : "") +
    list
      .map(
        (i) =>
          '<option value="' +
          esc(i.id ?? i) +
          '" ' +
          ((i.id ?? i) === v ? "selected" : "") +
          ">" +
          esc(i.name ?? i) +
          "</option>",
      )
      .join("") +
    "</select></label>"
  );
}
const measure = (label, k, l, m = k) =>
  '<div class="measure">' +
  input(label, k, l[k]) +
  select(
    "Unit",
    k + "Unit",
    Object.keys(units[m]),
    l[k + "Unit"] || p[pref(m)],
  ) +
  "</div>";
const movement = (l) => l.implementName + " · " + l.exerciseName;
const details = (l) =>
  [
    l.weight && l.weight + " " + l.weightUnit,
    l.sets && l.reps
      ? l.sets + " × " + l.reps
      : l.reps
        ? l.reps + " reps"
        : l.sets
          ? l.sets + " sets"
          : "",
    l.distance && l.distance + " " + (l.distanceUnit || "m"),
    l.height && l.height + " " + (l.heightUnit || "in"),
    l.timeSeconds && l.timeSeconds + " s",
    l.rpe && "RPE " + l.rpe,
  ]
    .filter(Boolean)
    .join("  ·  ");
function entry(l, k) {
  const i = logs.indexOf(l),
    pr = records.some((r) => r.l === l && r.k !== "estimate");
  return (
    '<article class="entry"><div class="spread"><h3>' +
    esc(movement(l)) +
    "</h3>" +
    (pr || k ? '<span class="badge">PR</span>' : "") +
    "</div><small>" +
    pretty(l.date) +
    "</small>" +
    (k
      ? '<p class="tag">' + metrics[k] + " &nbsp; " + value(l, k) + "</p>"
      : "<p>" +
        esc(details(l)) +
        "</p>" +
        (l.notes ? "<p>" + esc(l.notes) + "</p>" : "")) +
    '<div class="actions">' +
    btn("Share", "share:" + i + ":" + (k || "")) +
    (k
      ? ""
      : btn("Edit", "edit:" + i) +
        btn("Repeat", "repeat:" + i) +
        btn("Delete", "delete:" + i, "danger")) +
    "</div></article>"
  );
}
const empty = (s) => '<p class="empty">' + s + "</p>";
function home() {
  const days = new Set(logs.map((l) => l.date)),
    prs = records.filter((r) => r.k !== "estimate");
  return (
    pageTitle(
      p.displayName ? "Welcome, " + p.displayName : "Training dashboard",
      add,
    ) +
    '<div class="stats">' +
    [
      ["Training days", days.size],
      ["Lifts logged", logs.length],
      ["Records", prs.length],
    ]
      .map(
        ([t, n]) =>
          '<div class="panel"><small>' +
          t +
          "</small><strong>" +
          n +
          "</strong></div>",
      )
      .join("") +
    '</div><div class="grid">' +
    panel(
      "Personal records",
      prs.length
        ? prs
            .slice(0, 3)
            .map((r) => entry(r.l, r.k))
            .join("") + '<a class="tag" href="#Progress">View all records →</a>'
        : empty(
            "Your best weight, distance, height and time will appear here.",
          ),
    ) +
    panel(
      "Recent lifts",
      logs.length
        ? logs
            .slice(0, 5)
            .map((l) => entry(l))
            .join("") + '<a class="tag" href="#History">Full history →</a>'
        : empty(
            "Log your first lift to start tracking your records.",
          ) + '<a class="button" href="#Profile">Set up profile & import</a>',
    ) +
    "</div>"
  );
}
function fields(l, filters = false) {
  return (
    '<div class="pair">' +
    ["implements", "exercises"]
      .map((c, i) => {
        let k = i ? "exerciseId" : "implementId",
          name = i ? "Lift" : "Implement";
        return (
          select(
            name,
            k,
            [...db[c]].sort((a, b) => a.name.localeCompare(b.name)),
            l[k],
            filters ? "All " + name.toLowerCase() + "s" : "Choose…",
          ) + (filters ? "" : btn("+ Custom", "custom:" + c, "mini"))
        );
      })
      .map((s) => '<div class="stack">' + s + "</div>")
      .join("") +
    "</div>"
  );
}
function events(date, id) {
  return (
    select(
      "Medley / relay",
      "eventGroupId",
      db.eventGroups.filter((e) => e.date === date),
      id,
      "Individual lift",
    ) + btn("+ New event", "event")
  );
}
function logForm(l = {}) {
  let date = l.date || today();
  main.innerHTML =
    pageTitle(edit ? "Edit lift" : "Log workout") +
    '<form class="grid" id="lift"><div class="stack">' +
    panel(
      "Session",
      input("Training date", "date", date, "date", "required") +
        '<div class="stack" id="events">' +
        events(date, l.eventGroupId) +
        "</div>" +
        (logs.length && !edit ? btn("Repeat last lift", "last") : "") +
        (p.isPremium
          ? ""
          : "<small>Custom lifts and events require Pro preview in Profile.</small>"),
    ) +
    panel(
      "Rest timer",
      '<strong id="clock">00:00</strong><div class="actions">' +
        [60, 90, 120].map((n) => btn(n + "s", "rest:" + n)).join("") +
        btn("Clear", "rest:0") +
        "</div>",
    ) +
    "</div>" +
    panel(
      "Lift details",
      fields(l) +
        measure("Weight", "weight", l) +
        '<div class="pair">' +
        input("Sets", "sets", l.sets) +
        input("Reps", "reps", l.reps) +
        "</div>" +
        measure("Distance", "distance", l) +
        measure("Height", "height", l) +
        '<div class="pair">' +
        input("Time (seconds)", "timeSeconds", l.timeSeconds) +
        input("RPE (1–10)", "rpe", l.rpe, "number", 'max="10"') +
        '</div><label>Notes<textarea name="notes" rows="2">' +
        esc(l.notes) +
        '</textarea></label><button class="primary">' +
        (edit ? "Save changes" : "Save lift") +
        "</button>",
    ) +
    "</form>";
  const f = $("#lift"),
    el = f.elements;
  el.date.onchange = () => ($("#events").innerHTML = events(el.date.value));
  for (let k of ["sets", "reps", "timeSeconds"]) {
    el[k].step = 1;
    el[k].min = 1;
  }
  el.rpe.min = 1;
  f.onsubmit = (e) => {
    e.preventDefault();
    const a = Object.fromEntries(new FormData(f));
    for (let k of numbers) a[k] = a[k] ? +a[k] : null;
    if (
      !a.exerciseId ||
      !a.implementId ||
      !(a.weight || a.distance || a.height || a.timeSeconds || a.reps)
    )
      return toast(
        "Choose an implement, lift and at least one measurement or reps.",
      );
    a.eventGroupId = a.eventGroupId || null;
    const item = {
      ...a,
      id: edit?.id || uid(),
      createdAt: edit?.createdAt || Date.now(),
      implementName: db.implements.find((x) => x.id === a.implementId).name,
      exerciseName: db.exercises.find((x) => x.id === a.exerciseId).name,
    };
    if (
      save({ ...db, workoutLogs: [item, ...logs.filter((x) => x !== edit)] })
    ) {
      edit = null;
      location.hash = "Home";
      toast("Lift saved");
    }
  };
}
const numbers = [
  "weight",
  "distance",
  "height",
  "timeSeconds",
  "reps",
  "sets",
  "rpe",
];
setInterval(() => {
  let n = Math.ceil((timerEnd - Date.now()) / 1000);
  if (timerEnd && n <= 0) {
    timerEnd = 0;
    toast("Rest complete");
    navigator.vibrate?.(200);
  }
  if ($("#clock"))
    $("#clock").textContent =
      n > 0
        ? Math.floor(n / 60) + ":" + String(n % 60).padStart(2, "0")
        : "00:00";
}, 250);
function calendar() {
  const d = new Date(month + "-01T12:00"),
    days = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  let html =
    '<div class="spread">' +
    btn("‹", "month:-1") +
    "<b>" +
    d.toLocaleDateString("en", { month: "long", year: "numeric" }) +
    "</b>" +
    btn("›", "month:1") +
    '</div><div class="cal">' +
    [..."SMTWTFS"].map((x) => "<small>" + x + "</small>").join("") +
    "<i></i>".repeat(d.getDay());
  for (let n = 1; n <= days; n++) {
    let date = month + "-" + String(n).padStart(2, "0");
    html += btn(
      n,
      "day:" + date,
      (logs.some((l) => l.date === date) ? "trained " : "") +
        (filter.date === date ? "chosen" : ""),
    );
  }
  return html + "</div>" + btn("Show all dates", "day:");
}
function chart(list) {
  if (!p.isPremium)
    return "<p>Enable Pro preview in Profile for weight trends.</p>";
  if (!filter.implementId || !filter.exerciseId)
    return "<p>Choose an implement and lift to chart your heaviest weight per day.</p>";
  let data = new Map();
  for (let l of list)
    if (l.weight)
      data.set(l.date, Math.max(data.get(l.date) || 0, score(l, "weight")));
  if (data.size < 2)
    return empty("Log weights on two training days to see a trend.");
  let u = p.preferredWeightUnit,
    pts = [...data].reverse(),
    vals = pts.map((x) => round(x[1] / units.weight[u])),
    lo = Math.min(...vals),
    hi = Math.max(...vals);
  const xy = pts.map(([d], i) => [
    55 +
      (390 * (Date.parse(d) - Date.parse(pts[0][0]))) /
        (Date.parse(pts.at(-1)[0]) - Date.parse(pts[0][0])),
    hi === lo ? 85 : 145 - (115 * (vals[i] - lo)) / (hi - lo),
  ]);
  return (
    '<div class="tag">Daily best • ' +
    u +
    '</div><svg class="chart" viewBox="0 0 460 180"><path stroke="#555" d="M55 30H445M55 145H445"/><polyline stroke="#ff711f" stroke-width="3" points="' +
    xy.map((x) => x.join(",")).join(" ") +
    '"/>' +
    xy
      .map(
        ([x, y], i) =>
          '<circle cx="' +
          x +
          '" cy="' +
          y +
          '" r="4" fill="#ff711f" stroke="none"><title>' +
          pts[i][0] +
          " • " +
          vals[i] +
          " " +
          u +
          "</title></circle>",
      )
      .join("") +
    '<g fill="currentColor" stroke="none" font-size="13"><text y="34">' +
    hi +
    '</text><text y="149">' +
    lo +
    '</text><text x="55" y="175">' +
    pts[0][0] +
    '</text><text x="445" text-anchor="end" y="175">' +
    pts.at(-1)[0] +
    "</text></g></svg>"
  );
}
function browse(progress) {
  const match = (l) =>
    (!filter.implementId || l.implementId === filter.implementId) &&
    (!filter.exerciseId || l.exerciseId === filter.exerciseId) &&
    (!filter.date || l.date === filter.date);
  const list = logs.filter(match),
    done = new Set();
  let html = progress
    ? records
        .filter((r) => match(r.l) && (!filter.metric || filter.metric === r.k))
        .map((r) => entry(r.l, r.k))
        .join("")
    : list
        .map((l) => {
          const g = db.eventGroups.find((g) => g.id === l.eventGroupId);
          if (!g) return entry(l);
          if (done.has(g)) return "";
          done.add(g);
          return (
            "<details open><summary>" +
            esc(g.name) +
            " · " +
            pretty(g.date) +
            (g.timeSeconds ? " · " + g.timeSeconds + " s" : "") +
            "</summary>" +
            list
              .filter((a) => a.eventGroupId === g.id)
              .map((a) => entry(a))
              .join("") +
            "</details>"
          );
        })
        .join("");
  main.innerHTML =
    pageTitle(page, add) +
    '<div class="grid"><div class="stack">' +
    (!progress ? panel("Calendar", calendar()) : "") +
    panel(
      "Filter",
      '<form class="stack" id="filters">' +
        fields(filter, true) +
        (progress
          ? select(
              "Metric",
              "metric",
              Object.keys(metrics).map((id) => ({ id, name: metrics[id] })),
              filter.metric,
              "All metrics",
            )
          : "") +
        "</form>" +
        btn("Reset filters", "reset"),
    ) +
    '</div><div class="stack">' +
    (progress ? panel("Weight over time", chart(list)) : "") +
    panel(
      progress
        ? "Personal records"
        : filter.date
          ? pretty(filter.date)
          : "All dates",
      html || empty("No matching lifts."),
    ) +
    "</div></div>";
  $("#filters").onchange = (e) => {
    filter[e.target.name] = e.target.value;
    browse(progress);
  };
}
const download = (url, name) => {
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
};
function restore(raw) {
  const d = JSON.parse(raw),
    valid = (x) => typeof x === "string" && x.length > 0,
    date = (x) =>
      valid(x) && /^\d{4}-\d\d-\d\d$/.test(x) && Number.isFinite(Date.parse(x));
  if ((d.schemaVersion ?? 1) !== 1 || !Array.isArray(d.workoutLogs))
    throw Error();
  d.schemaVersion = 1;
  d.profile = { ...defaults, ...d.profile };
  d.eventGroups ??= [];
  for (const c of ["implements", "exercises", "eventGroups", "workoutLogs"]) {
    const list = d[c];
    if (
      !Array.isArray(list) ||
      new Set(list.map((x) => x.id)).size !== list.length ||
      list.some((x) => !valid(x.id) || (c !== "workoutLogs" && !valid(x.name)))
    )
      throw Error();
  }
  for (const c of ["implements", "exercises"])
    for (const item of db[c])
      if (!d[c].some((x) => x.id === item.id || x.name === item.name))
        d[c].push(item);
  for (let k in units)
    if (!Object.hasOwn(units[k], d.profile[pref(k)])) throw Error();
  for (let g of d.eventGroups)
    if (
      !date(g.date) ||
      (g.timeSeconds != null && !Number.isFinite(g.timeSeconds))
    )
      throw Error();
  for (let l of d.workoutLogs) {
    if (
      !date(l.date) ||
      numbers.some((k) => l[k] != null && (!Number.isFinite(l[k]) || l[k] < 0))
    )
      throw Error();
    l.implementName = d.implements.find((x) => x.id === l.implementId).name;
    l.exerciseName = d.exercises.find((x) => x.id === l.exerciseId).name;
    l.weightUnit ??= "kg";
    for (let k in units)
      if (l[k + "Unit"] != null && !Object.hasOwn(units[k], l[k + "Unit"]))
        throw Error();
  }
  if (
    confirm(
      (account ? "Replace your account’s" : "Replace this browser’s") + " profile and workouts with " +
        d.workoutLogs.length +
        " imported lifts? This cannot be undone.",
    ) &&
    save(d)
  ) {
    location.hash = "Home";
    toast("Backup imported");
  }
}
function profile() {
  main.innerHTML =
    pageTitle("Profile") +
    '<div class="grid">' +
    panel(
      "Athlete",
      '<form id="athlete" class="stack">' +
        (db.avatar
          ? '<img class="avatar" alt="Avatar" src="' +
            esc(db.avatar) +
            '">'
          : "") +
        '<label>Profile photo<input type="file" accept="image/*" id="avatar"></label>' +
        input(
          "Display name",
          "displayName",
          p.displayName,
          "text",
          'maxlength="50"',
        ) +
        measure("Bodyweight", "bodyweight", p, "weight") +
        Object.keys(units)
          .map((k) =>
            select(
              metrics[k] + " unit",
              pref(k),
              Object.keys(units[k]),
              p[pref(k)],
            ),
          )
          .join("") +
        '<label class="row"><input type="checkbox" name="isPremium" ' +
        (p.isPremium ? "checked" : "") +
        '> Enable Pro preview</label><small>Custom lifts, events and charts. No payment.</small><button class="primary">Save profile</button></form>',
    ) +
    panel(
      "Account",
      (account ? '<strong class="email">' + esc(account.email) + '</strong>' +
        '<span id="sync" role="status">' + esc(syncMessage) + '</span>' +
        '<button id="refresh">Check for updates</button>' +
        '<button id="logout">Sign out</button>'
        : '<p>Saved only in this browser. Sign in to move this log to your account.</p><button id="logout">Sign in to sync</button>') +
        (account && hasLegacy() ? '<button id="migrate">Move old browser data</button>' : "") +
        '<details><summary>Import an older backup</summary><label>Android or web backup<input type="file" id="restore" accept=".json,application/json"></label><small>This replaces your profile and workouts after confirmation.</small></details>',
    ) +
    "</div>";
  if ($("#migrate")) $("#migrate").onclick = () => {
    if (dirty() || syncing) return toast("Finish syncing first.");
    migrateLegacy(state);
  };
  $("#logout").onclick = logout;
  if (account) $("#refresh").onclick = () => sync(true);
  $("#athlete").onsubmit = async (e) => {
    e.preventDefault();
    let a = Object.fromEntries(new FormData(e.target));
    a.bodyweight = +a.bodyweight || null;
    a.isPremium = !!a.isPremium;
    const file = $("#avatar").files[0];
    let avatar = db.avatar;
    if (file)
      try {
        let img = await createImageBitmap(file),
          c = document.createElement("canvas");
        c.width = c.height = 192;
        cover(c.getContext("2d"), img);
        avatar = c.toDataURL("image/jpeg", 0.85);
        img.close();
      } catch {
        return toast("Unable to save this photo. Try a smaller JPEG.");
      }
    if (save({ ...db, avatar, profile: a })) {
      profile();
      toast("Profile saved");
    }
  };
  $("#restore").onchange = async (e) => {
    try {
      restore(await e.target.files[0].text());
    } catch {
      alert("Invalid or unsupported Implement Strength backup.");
    }
    e.target.value = "";
  };
}
function cover(ctx, img) {
  const { width: w, height: h } = ctx.canvas,
    iw = img.videoWidth || img.width,
    ih = img.videoHeight || img.height,
    s = Math.max(w / iw, h / ih);
  ctx.drawImage(img, (w - iw * s) / 2, (h - ih * s) / 2, iw * s, ih * s);
}
function studio(l, k) {
  modal.innerHTML =
    '<div class="stack"><div class="spread"><h2>Share story</h2>' +
    btn("Close", "close") +
    '</div><canvas width="1080" height="1920"></canvas><label>Optional photo or video<input id="media" type="file" accept="image/*,video/*"></label><small id="status">1080 × 1920 PNG</small><div class="pair"><button id="download">Download</button><button class="primary" id="send">Share</button></div></div>';
  modal.showModal();
  let c = $("canvas"),
    ctx = c.getContext("2d"),
    bg,
    url,
    frame,
    file,
    rec;
  const status = $("#status"),
    dl = $("#download"),
    send = $("#send");
  function draw() {
    ctx.fillStyle = "#18181b";
    ctx.fillRect(0, 0, 1080, 1920);
    if (bg) cover(ctx, bg);
    const grad = ctx.createLinearGradient(0, 0, 0, 1920);
    grad.addColorStop(0, "#000a");
    grad.addColorStop(0.4, "#0001");
    grad.addColorStop(0.72, "#000d");
    grad.addColorStop(1, "#000f");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1080, 1920);
    const logo = $("#logo");
    ctx.drawImage(logo, 245, 120, 590, (590 * logo.height) / logo.width);
    function line(text, y, size, color = "white", font = "Barlow") {
      ctx.fillStyle = color;
      ctx.font = "bold " + size + "px " + font;
      ctx.fillText(text, 72, y, 936);
    }
    ctx.fillStyle = "#ff711f";
    ctx.fillRect(72, 1060, 170, 14);
    line(
      k ? "PERSONAL RECORD  /  " + metrics[k].toUpperCase() : "TRAINING LOG",
      1150,
      44,
      "#ff711f",
      "Mono",
    );
    line(l.implementName.toUpperCase(), 1300, 146);
    line(l.exerciseName.toUpperCase(), 1440, 134);
    line(k ? value(l, k) : details(l), 1610, 112, "#ff711f");
    line(
      [p.displayName, pretty(l.date)].filter(Boolean).join("   /   "),
      1770,
      42,
      "#ddd",
      "Mono",
    );
  }
  function ready(blob, ext) {
    file = new File([blob], "implement-strength." + ext, { type: blob.type });
    dl.disabled = false;
    send.disabled = false;
    send.hidden = !navigator.canShare?.({ files: [file] });
    dl.parentElement.style.gridTemplateColumns = send.hidden
      ? "1fr"
      : "1fr 1fr";
    status.textContent = "1080 × 1920 " + ext.toUpperCase();
  }
  function still() {
    draw();
    c.toBlob((b) => ready(b, "png"));
  }
  function release() {
    cancelAnimationFrame(frame);
    if (rec?.state === "recording") rec.stop();
    bg?.pause?.();
    URL.revokeObjectURL(url);
    bg = null;
  }
  modal.onclose = release;
  dl.onclick = () => {
    let u = URL.createObjectURL(file);
    download(u, file.name);
    setTimeout(() => URL.revokeObjectURL(u), 30000);
  };
  send.onclick = () =>
    navigator.share({ files: [file] }).catch((e) => {
      if (e.name !== "AbortError")
        status.textContent = "Try downloading the file.";
    });
  still();
  $("#media").onchange = async (e) => {
    const src = e.target.files[0];
    if (!src) return;
    release();
    url = URL.createObjectURL(src);
    dl.disabled = send.disabled = true;
    try {
      if (src.type.startsWith("image")) {
        bg = await createImageBitmap(src);
        still();
        return;
      }
      if (!window.MediaRecorder || !c.captureStream) throw Error();
      const v = document.createElement("video");
      v.muted = true;
      v.playsInline = true;
      v.src = url;
      await v.play();
      bg = v;
      draw();
      const stream = c.captureStream(30),
        chunks = [];
      rec = new MediaRecorder(stream, { videoBitsPerSecond: 6500000 });
      rec.ondataavailable = (e) => chunks.push(e.data);
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        if (modal.open && bg === v) {
          ready(
            new Blob(chunks, { type: rec.mimeType.split(";")[0] }),
            rec.mimeType.includes("mp4") ? "mp4" : "webm",
          );
          e.target.disabled = false;
        }
      };
      rec.start();
      e.target.disabled = true;
      function tick() {
        draw();
        status.textContent =
          "Rendering silent video • " +
          Math.floor(v.currentTime) +
          " s (max 60 s)";
        if (v.ended || v.currentTime >= 60) {
          v.pause();
          rec.stop();
        } else frame = requestAnimationFrame(tick);
      }
      tick();
    } catch {
      release();
      still();
      alert(
        "This media could not be rendered here. Try a JPEG or another browser.",
      );
    }
  };
}
function route() {
  if (!ready) return;
  page = Object.hasOwn(paths, location.hash.slice(1))
    ? location.hash.slice(1)
    : "Home";
  if (page !== "Log") edit = null;
  filter = {};
  compute();
  $("nav").innerHTML = Object.keys(paths)
    .map(
      (n) =>
        '<a href="#' +
        n +
        '" class="' +
        (page === n ? "active" : "") +
        '">' +
        icon(n) +
        n +
        "</a>",
    )
    .join("");
  if (page === "Home") main.innerHTML = home();
  else if (page === "Log") logForm(edit || {});
  else if (page === "Profile") profile();
  else browse(page === "Progress");
  window.scrollTo(0, 0);
}
document.addEventListener("click", (e) => {
  const action = e.target.closest("[data-do]")?.dataset.do;
  if (!action) return;
  const [a, b, k] = action.split(":"),
    l = logs[b],
    f = $("#lift");
  if (a === "close") modal.close();
  if (a === "share") studio(l, k);
  if (a === "edit") {
    edit = l;
    location.hash = "Log";
  }
  if (a === "repeat" || a === "last") {
    const copy = { ...(l || logs[0]), date: today(), eventGroupId: null };
    edit = null;
    if (page === "Log") logForm(copy);
    else {
      window.addEventListener("hashchange", () => logForm(copy), {
        once: true,
      });
      location.hash = "Log";
    }
  }
  if (
    a === "delete" &&
    confirm("Delete this lift?") &&
    save({ ...db, workoutLogs: logs.filter((x) => x !== l) })
  ) {
    compute();
    if (page === "History") browse(false);
    else route();
  }
  if (a === "rest") timerEnd = +b ? Date.now() + b * 1000 : 0;

  if (a === "custom" || a === "event") {
    if (!p.isPremium) return toast("Enable Pro preview in Profile first.");
    const c = b || "eventGroups",
      name = prompt(
        a === "event"
          ? "Medley or relay name"
          : "New " + (c === "implements" ? "implement" : "lift") + " name",
      )?.trim();
    if (!name) return;
    let item = { name, id: uid(), createdAt: Date.now() },
      field =
        c === "implements"
          ? "implementId"
          : c === "exercises"
            ? "exerciseId"
            : "eventGroupId";
    if (a === "event") {
      item.date = f.elements.date.value;
      if (!item.date) return toast("Select a date first.");
      const time = prompt("Total event time in seconds (optional)");
      if (time === null) return;
      if (time && (!Number.isSafeInteger(+time) || +time <= 0))
        return toast("Use whole seconds.");
      item.timeSeconds = +time || null;
    }
    if (
      db[c].some(
        (x) =>
          x.name.toLowerCase() === name.toLowerCase() && x.date === item.date,
      )
    )
      return toast("Already in the list.");
    if (save({ ...db, [c]: [...db[c], item] }))
      f.elements[field].add(new Option(name, item.id, true, true));
  }
  if (["month", "day", "reset"].includes(a)) {
    if (a === "month") {
      let d = new Date(month + "-01T12:00");
      d.setMonth(d.getMonth() + Number(b));
      month = iso(d).slice(0, 7);
      filter.date = "";
    }
    if (a === "day") filter.date = b;
    if (a === "reset") filter = {};
    browse(page === "Progress");
  }
});
window.addEventListener("hashchange", route);
if ("serviceWorker" in navigator)
  navigator.serviceWorker
    .register("/sw.js")
    .catch(() => toast("Offline mode unavailable."));
