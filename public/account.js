"use strict";
const recovery = location.hash.includes("type=recovery");
const client = supabase.createClient(
  "https://mnrdnhwgmmgmencwgyuo.supabase.co",
  "sb_publishable_5yFdi6saA82_cNcHT310oQ_NdjgoqAk",
);
let account, cacheKey, state, ready = false, syncing = false, syncMessage = "";
const dirty = () => state && state.revision !== state.base;

function gate(title, body) {
  main.innerHTML = '<div class="gate">' + panel(title, body) + "</div>";
}

// Keep the pre-account storage key available until the athlete chooses to migrate.
function openDeviceLog() {
  try {
    const local = JSON.parse(localStorage.getItem(key)) || db;
    local.avatar ??= localStorage.avatar;
    cacheKey = key;
    state = {snapshot:local};
    displayLog();
    report("This browser only · Sign in from Profile to sync", true);
  } catch {
    toast("Could not open browser storage. Your log has not been changed.");
  }
}

function authForm(mode = "signIn") {
  const signup = mode === "signup", reset = mode === "reset", recover = mode === "recover";
  const label = signup ? "Create account" : reset ? "Send reset link" : recover ? "Save password" : "Sign in";
  gate(recover || reset ? "Reset password" : "Your training log", `
    <form class="stack">
      ${recover ? "" : '<label>Email<input name="email" type="email" required autocomplete="email"></label>'}
      ${reset ? "" : `<label>${recover ? "New password" : "Password"}
        <input name="password" type="password" required ${signup || recover ? 'minlength="12" autocomplete="new-password"' : 'autocomplete="current-password"'}>
        ${signup || recover ? "<small>Use at least 12 characters.</small>" : ""}</label>`}
      <button class="primary">${label}</button>
      <span role="status"></span>
    </form>
    ${recover ? "" : signup || reset ? '<button id="back">Back to sign in</button>' :
      '<button id="signup">Create account</button><button id="reset">Forgot password?</button>'}`);
  if (!recover && !reset && !signup) {
    const local = document.createElement("button");
    local.textContent = hasLegacy() ? "Open existing browser log" : "Continue on this device";
    local.onclick = openDeviceLog;
    $(".gate section").append(local);
  }
  for (const id of ["back", "signup", "reset"]) {
    const button = $("#" + id);
    if (button) button.onclick = () => authForm(id);
  }
  const form = $("main form"), status = form.querySelector("span");
  form.onsubmit = async (e) => {
    e.preventDefault();
    const data = new FormData(form), email = data.get("email")?.trim(), password = data.get("password");
    const redirectTo = location.origin + "/";
    form.querySelector("button").disabled = true;
    status.textContent = "Please wait…";
    try {
      const {error} = recover ? await client.auth.updateUser({password})
        : reset ? await client.auth.resetPasswordForEmail(email, {redirectTo})
        : signup ? await client.auth.signUp({email, password, options:{emailRedirectTo:redirectTo}})
        : await client.auth.signInWithPassword({email, password});
      if (error) throw error;
      if (recover) location.replace("/");
      status.textContent = reset ? "Check your email for a reset link." : signup ? "Check your email to confirm your account." : "Opening training log…";
    } catch (error) {
      status.textContent = error.message;
    } finally {
      form.querySelector("button").disabled = false;
    }
  };
}

function report(message, warning = false) {
  syncMessage = message;
  if ($("#sync")) $("#sync").textContent = message;
  $("#pending").hidden = !warning;
  $("#pending").textContent = message;
}

function remember(next) {
  if (state && JSON.parse(localStorage.getItem(cacheKey))?.revision !== state.revision)
    throw Error("This tab is out of date");
  localStorage.setItem(cacheKey, JSON.stringify(next));
  state = next;
}

function queueSave(snapshot) {
  if (!ready)
    throw Error("This tab is out of date");
  if (!account) {
    localStorage.setItem(key, JSON.stringify(snapshot));
    state.snapshot = snapshot;
    return;
  }
  remember({snapshot, base:state.base, revision:uid()});
  void sync();
}

function displayLog() {
  db = state.snapshot;
  p = db.profile;
  logs = db.workoutLogs;
  ready = true;
  route();
}

async function readCloud() {
  const {data, error} = await client.from("training_logs")
    .select("snapshot,revision").eq("user_id", account.id).maybeSingle();
  if (error) throw error;
  return data;
}

function useCloud(row) {
  remember({...row, base: row.revision});
  displayLog();
  report("Saved to your account");
}

function resolveConflict(row) {
  report("Another device saved changes. Check for updates in Profile to choose a copy.", true);
  if (modal.open) return;
  modal.innerHTML = panel("Choose a training log",
    "<p>Both copies changed. Choosing one replaces the other, including the profile and workouts.</p>" +
    '<button id="cloud">Use account copy · ' + row.snapshot.workoutLogs.length + ' lifts</button>' +
    '<button id="local">Use this device · ' + logs.length + ' lifts</button>' +
    '<button id="later">Decide later</button>');
  modal.showModal();
  $("#later").onclick = () => modal.close();
  $("#cloud").onclick = () => {
    modal.close();
    useCloud(row);
  };
  $("#local").onclick = () => {
    modal.close();
    remember({...state, base:row.revision});
    void sync();
  };
}

// A conditional write protects other devices. Keep newer local edits queued
// if the athlete saves again while the previous request is in flight.
async function sync(refresh = false) {
  if (!ready || !account || syncing) return;
  syncing = true;
  try {
    if (refresh && !dirty()) {
      const row = await readCloud();
      if (!dirty() && row && row.revision !== state.revision) {
        if (modal.open) return;
        if (page === "Profile" || page === "Log") {
          if (!confirm("Load newer account data? Unsaved form changes will be lost.")) return;
        }
        useCloud(row);
      }
    }
    while (dirty()) {
      report("Saving…");
      const {snapshot, revision, base} = state;
      const table = client.from("training_logs");
      const request = base
        ? table.update({snapshot, revision}).eq("user_id", account.id).eq("revision", base)
        : table.insert({user_id:account.id, snapshot, revision});
      const {data,error} = await request.select("revision").maybeSingle();
      if (error && error.code !== "23505") throw error;
      if (!data) {
        const row = await readCloud();
        if (!row) throw Error("Unavailable");
        // A lost response can leave the same revision already committed.
        if (row.revision !== revision) return resolveConflict(row);
      }
      remember({...state, base:revision});
    }
    report("Saved to your account");
  } catch {
    report(dirty() ? "Saved on this device. Sync pending." : "Offline · showing the last saved copy", true);
  } finally {
    syncing = false;
  }
}

async function logout() {
  if (!account) return location.replace("/");
  if (ready && (dirty() || syncing)) return toast("Finish syncing before signing out.");
  const {error} = await client.auth.signOut({scope:"local"});
  if (error) return toast(error.message);
  if (cacheKey) localStorage.removeItem(cacheKey);
}

const hasLegacy = () => !!(localStorage.getItem(key) || localStorage.avatar);

function migrateLegacy(row) {
  const legacy = localStorage.getItem(key);
  const old = legacy ? JSON.parse(legacy) : db;
  const warning = row ? " This replaces the account profile and its " +
    row.snapshot.workoutLogs.length + " lifts." : "";
  if (!confirm("Move this browser’s profile and " + old.workoutLogs.length +
    " lifts to " + account.email + "?" + warning +
    " Cancel to leave the original on this device.")) return false;
  remember({snapshot:{...old, avatar:old.avatar ?? localStorage.avatar}, base:row?.revision ?? null, revision:uid()});
  localStorage.removeItem(key);
  localStorage.removeItem("avatar");
  displayLog();
  void sync();
  return true;
}

async function openAccount() {
  cacheKey = key + ":" + account.id;
  try {
    state = JSON.parse(localStorage.getItem(cacheKey));
    if (state) {
      displayLog();
      return sync(true);
    }
    const row = await readCloud();
    if (hasLegacy() && migrateLegacy(row)) return;
    if (row) return useCloud(row);
    remember({snapshot:db, base:null, revision:uid()});
    displayLog();
    await sync();
  } catch {
    gate("Couldn’t open your log", '<p>Check your connection and browser storage. Your saved log has not been replaced.</p><button id="retry">Try again</button><button id="logout">Sign out</button>');
    $("#retry").onclick = () => location.reload();
    $("#logout").onclick = logout;
  }
}

client.auth.onAuthStateChange((event, session) => {
  if (!session) {
    if (!account && ready) return;
    if (account) return location.replace("/");
    return authForm();
  }
  if (ready && !account) return location.replace("/");
  if (account && account.id !== session.user.id) return location.replace("/");
  if (event === "PASSWORD_RECOVERY" || recovery) {
    account = session.user;
    return authForm("recover");
  }
  if (account) return;
  account = session.user;
  setTimeout(openAccount, 0);
});
window.addEventListener("online", () => sync(true));
window.addEventListener("focus", () => {
  if (dirty() || ["Home", "History", "Progress"].includes(page)) void sync(true);
});
window.addEventListener("storage", e => {
  if (e.key === cacheKey && ready) {
    ready = false;
    modal.close();
    $("nav").innerHTML = "";
    gate("Your log changed in another tab", '<button id="reload">Reload training log</button>');
    $("#reload").onclick = () => location.reload();
  }
});
setInterval(() => {
  if (dirty() && navigator.onLine && !modal.open) void sync();
}, 30000);
