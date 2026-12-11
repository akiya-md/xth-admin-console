import { XTH_CONFIG } from "./js/config.js";
import { getMostWatchedFilms } from "./js/media-api.js";
import { getEffectiveSiteControl, saveEffectiveSiteControl } from "./js/shell.js";

const USERS_KEY = "xth_admin_users_directory";
const GLOBAL_MSGS_KEY = "xth_global_messages";
let uploadedPhotoDataUrl = "";

function getUsersDirectory() {
  const seed = [
    {
      uid: "google_user_001",
      name: "Kusal Perera",
      handle: "@kusal_xth",
      email: "kusal.perera@gmail.com",
      photoURL: "https://api.dicebear.com/9.x/avataaars/svg?seed=Kusal",
      isVerified: false,
      verifiedUntil: null
    },
    {
      uid: "u_cinema",
      name: "Nimal Silva",
      handle: "@nimal_xth",
      email: "nimal.silva@gmail.com",
      photoURL: "https://api.dicebear.com/9.x/avataaars/svg?seed=Nimal",
      isVerified: true,
      verifiedUntil: null
    },
    {
      uid: "u_anime",
      name: "Aya Takahashi",
      handle: "@aya_anime",
      email: "aya.takahashi@gmail.com",
      photoURL: "https://api.dicebear.com/9.x/avataaars/svg?seed=Aya",
      isVerified: false,
      verifiedUntil: null
    }
  ];

  let list = [];
  try {
    list = JSON.parse(localStorage.getItem(USERS_KEY) || "null") || seed;
  } catch {
    list = seed;
  }

  try {
    const sessionUser = JSON.parse(localStorage.getItem("xth_current_user") || "null");
    if (sessionUser && !list.some((u) => u.email === sessionUser.email)) {
      list.unshift(sessionUser);
    }
  } catch {}

  const nowMs = Date.now();
  let changed = false;
  const normalized = list.map((u) => {
    if (u.isVerified && u.verifiedUntil && nowMs > new Date(u.verifiedUntil).getTime()) {
      changed = true;
      return { ...u, isVerified: false, verifiedUntil: null };
    }
    return u;
  });

  if (changed || !localStorage.getItem(USERS_KEY)) {
    localStorage.setItem(USERS_KEY, JSON.stringify(normalized));
  }
  syncSessionUserBadge(normalized);
  return normalized;
}

function saveUsersDirectory(list) {
  localStorage.setItem(USERS_KEY, JSON.stringify(list));
  syncSessionUserBadge(list);
}

function syncSessionUserBadge(list) {
  try {
    const sessionUser = JSON.parse(localStorage.getItem("xth_current_user") || "null");
    if (!sessionUser) return;
    const match = list.find((u) => u.email === sessionUser.email || u.uid === sessionUser.uid);
    if (match) {
      sessionUser.isVerified = Boolean(match.isVerified);
      sessionUser.verifiedUntil = match.verifiedUntil || null;
      localStorage.setItem("xth_current_user", JSON.stringify(sessionUser));
    }
  } catch {}
}

function renderUsersAndSelect() {
  const users = getUsersDirectory();
  const tbody = document.getElementById("admin-users-tbody");
  const targetSelect = document.getElementById("admin-target-user-select");

  tbody.innerHTML = users
    .map((u) => {
      const expText = u.verifiedUntil
        ? `<div style="font-size:0.7rem;color:var(--text-secondary);margin-top:3px;">Expires: ${new Date(u.verifiedUntil).toLocaleString()}</div>`
        : "";
      return `
        <tr data-pick-user="${u.name}">
          <td>
            <div style="display:flex;align-items:center;gap:8px;cursor:pointer;">
              <img src="${u.photoURL || XTH_CONFIG.brand.defaultAvatarFallback}" alt="${u.name}" style="width:28px;height:28px;border-radius:50%;object-fit:cover;" />
              <div>
                <div style="font-weight:700;">${u.name}</div>
                <div style="font-size:0.73rem;color:var(--text-muted);">${u.handle || ""}</div>
              </div>
            </div>
          </td>
          <td style="color:var(--text-secondary);">${u.email}</td>
          <td>
            ${u.isVerified ? '<span class="badge-verified">Verified</span>' : '<span style="font-size:0.76rem;color:var(--text-muted);">Standard</span>'}
            ${expText}
          </td>
        </tr>
      `;
    })
    .join("");

  tbody.querySelectorAll("[data-pick-user]").forEach((row) => {
    row.addEventListener("click", () => {
      const picked = row.getAttribute("data-pick-user") || "";
      document.getElementById("verify-username-input").value = picked;
    });
  });

  const prevSelected = targetSelect.value;
  targetSelect.innerHTML = users
    .map((u) => `<option value="${u.uid}">${u.name} (${u.email})</option>`)
    .join("");
  if (prevSelected && [...targetSelect.options].some((o) => o.value === prevSelected)) {
    targetSelect.value = prevSelected;
  }
}

function findUserIndexByInput(users, rawQuery) {
  const q = rawQuery.trim().toLowerCase();
  return users.findIndex(
    (u) =>
      u.name.toLowerCase() === q ||
      (u.handle || "").toLowerCase() === q ||
      u.email.toLowerCase() === q
  );
}

document.getElementById("verify-badge-form")?.addEventListener("submit", (e) => {
  e.preventDefault();
  const rawName = document.getElementById("verify-username-input").value;
  const expiryRaw = document.getElementById("verify-expiry-input").value;
  const users = getUsersDirectory();
  const idx = findUserIndexByInput(users, rawName);
  if (idx === -1) {
    alert("User not found in directory.");
    return;
  }
  users[idx].isVerified = true;
  users[idx].verifiedUntil = expiryRaw ? new Date(expiryRaw).toISOString() : null;
  saveUsersDirectory(users);
  renderUsersAndSelect();
  renderAdminGlobalFeed();
  alert(`Green Verification Badge granted to ${users[idx].name}.`);
});

document.getElementById("remove-badge-btn")?.addEventListener("click", () => {
  const rawName = document.getElementById("verify-username-input").value;
  const users = getUsersDirectory();
  const idx = findUserIndexByInput(users, rawName);
  if (idx === -1) {
    alert("User not found.");
    return;
  }
  users[idx].isVerified = false;
  users[idx].verifiedUntil = null;
  saveUsersDirectory(users);
  renderUsersAndSelect();
  renderAdminGlobalFeed();
  alert(`Removed Green Verification Badge from ${users[idx].name}.`);
});

function renderAdminGlobalFeed() {
  const feed = document.getElementById("admin-global-feed");
  let msgs = [];
  try {
    msgs = JSON.parse(localStorage.getItem(GLOBAL_MSGS_KEY) || "[]");
  } catch {
    msgs = [];
  }

  if (!msgs.length) {
    feed.innerHTML = `<div style="color:var(--text-muted);font-size:0.82rem;margin:auto;">No global messages right now.</div>`;
    return;
  }

  feed.innerHTML = msgs
    .map(
      (m) => `
      <div class="msg-bubble msg-bubble--blue" style="max-width:100%;display:flex;justify-content:space-between;gap:10px;align-items:flex-start;">
        <div>
          <div style="font-size:0.74rem;color:#93c5fd;margin-bottom:2px;">
            <strong>${m.senderName}</strong> ${m.isVerified ? '<span class="badge-verified">Verified</span>' : ""}
          </div>
          <div style="font-size:0.84rem;">${(m.text || "").replace(/</g, "&lt;").replace(/>/g, "&gt;")}</div>
        </div>
        <button type="button" class="btn btn-ghost" data-del-gm="${m.id}" style="padding:3px 8px;font-size:0.7rem;">Delete</button>
      </div>
    `
    )
    .join("");

  feed.querySelectorAll("[data-del-gm]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const mid = btn.getAttribute("data-del-gm");
      const next = msgs.filter((x) => x.id !== mid);
      localStorage.setItem(GLOBAL_MSGS_KEY, JSON.stringify(next));
      renderAdminGlobalFeed();
    });
  });
}

document.getElementById("admin-clear-global-btn")?.addEventListener("click", () => {
  localStorage.setItem(GLOBAL_MSGS_KEY, JSON.stringify([]));
  renderAdminGlobalFeed();
});

function renderLast24hDms() {
  const feed = document.getElementById("admin-24h-dm-feed");
  const cutoff24h = Date.now() - XTH_CONFIG.messaging.autoClear.adminPrivateMonitorHours * 60 * 60 * 1000;
  const collected = [];

  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key || !key.startsWith("xth_dm_thread_")) continue;
    const threadId = key.replace("xth_dm_thread_", "");
    try {
      const list = JSON.parse(localStorage.getItem(key) || "[]");
      list.forEach((m) => {
        if (new Date(m.createdAt).getTime() >= cutoff24h) {
          collected.push({ ...m, threadId });
        }
      });
    } catch {}
  }

  collected.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));

  if (!collected.length) {
    feed.innerHTML = `<div style="color:var(--text-muted);font-size:0.82rem;margin:auto;">No private/support messages in the last 24 hours.</div>`;
    return;
  }

  feed.innerHTML = collected
    .map(
      (m) => `
      <div class="msg-bubble msg-bubble--gold" style="max-width:100%;">
        <div style="font-size:0.72rem;color:var(--accent-gold);margin-bottom:2px;">
          Thread: ${m.threadId} • <strong>${m.senderName}</strong> • ${new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
        </div>
        <div style="font-size:0.84rem;">${(m.text || "").replace(/</g, "&lt;").replace(/>/g, "&gt;")}</div>
      </div>
    `
    )
    .join("");
}

function formatRichAdminMessage(msg) {
  const safeText = (msg.text || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/(https?:\/\/[^\s]+)/g, '<a href="$1" target="_blank" rel="noopener noreferrer" style="color:#93c5fd;text-decoration:underline;">$1</a>');

  const photoHtml = msg.photoSrc
    ? `<img src="${msg.photoSrc}" alt="Admin Attachment" style="margin-top:8px;max-height:180px;border-radius:8px;border:1px solid var(--border-subtle);" />`
    : "";

  return `${safeText ? `<div style="font-size:0.85rem;">${safeText}</div>` : ""}${photoHtml}`;
}

function getAdminDirectThread(userUid) {
  try {
    return JSON.parse(localStorage.getItem(`xth_admin_dm_${userUid}`) || "[]");
  } catch {
    return [];
  }
}

function renderAdminDirectFeed() {
  const uid = document.getElementById("admin-target-user-select").value;
  const feed = document.getElementById("admin-direct-feed");
  const list = getAdminDirectThread(uid);

  if (!list.length) {
    feed.innerHTML = `<div style="color:var(--text-muted);font-size:0.82rem;margin:auto;">No admin messages sent to this user yet.</div>`;
    return;
  }

  feed.innerHTML = list
    .map(
      (m) => `
      <div class="msg-bubble msg-bubble--gold" style="max-width:92%;">
        <div style="font-size:0.72rem;color:var(--accent-gold);margin-bottom:3px;">
          <strong>Admin Support</strong> • ${new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
        </div>
        ${formatRichAdminMessage(m)}
      </div>
    `
    )
    .join("");

  feed.scrollTop = feed.scrollHeight;
}

document.getElementById("admin-target-user-select")?.addEventListener("change", renderAdminDirectFeed);

document.querySelectorAll("#admin-emoji-strip .emoji-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const input = document.getElementById("admin-direct-text");
    input.value = `${input.value}${btn.getAttribute("data-emoji")}`;
    input.focus();
  });
});

document.getElementById("admin-photo-file")?.addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    uploadedPhotoDataUrl = String(reader.result || "");
    document.getElementById("admin-photo-preview-note").textContent = `Photo attached: ${file.name}`;
  };
  reader.readAsDataURL(file);
});

document.getElementById("admin-direct-form")?.addEventListener("submit", (e) => {
  e.preventDefault();
  const uid = document.getElementById("admin-target-user-select").value;
  const textInput = document.getElementById("admin-direct-text");
  const urlInput = document.getElementById("admin-photo-url");

  const text = (textInput.value || "").trim();
  const photoSrc = uploadedPhotoDataUrl || (urlInput.value || "").trim();

  if (!text && !photoSrc) return;

  const list = getAdminDirectThread(uid);
  list.push({
    id: `adm_${Date.now()}`,
    text,
    photoSrc,
    createdAt: new Date().toISOString()
  });
  localStorage.setItem(`xth_admin_dm_${uid}`, JSON.stringify(list));

  const supportKey = `xth_dm_thread_admin_support`;
  const supportList = JSON.parse(localStorage.getItem(supportKey) || "[]");
  supportList.push({
    id: `adm_sup_${Date.now()}`,
    senderUid: "admin_support",
    senderName: "Admin Support",
    text: text || "[Photo Attachment]",
    createdAt: new Date().toISOString()
  });
  localStorage.setItem(supportKey, JSON.stringify(supportList));
  localStorage.setItem("xth_unread_dm_dot", "1");

  textInput.value = "";
  urlInput.value = "";
  uploadedPhotoDataUrl = "";
  document.getElementById("admin-photo-file").value = "";
  document.getElementById("admin-photo-preview-note").textContent = "";

  renderAdminDirectFeed();
  renderLast24hDms();
});

// Maintenance Kill-Switch, Announcement, Banner & Effects Controls
function bindSiteControlSection() {
  const ctrl = getEffectiveSiteControl();
  const maintToggle = document.getElementById("admin-maint-enabled");
  const maintMsg = document.getElementById("admin-maint-msg");
  const annTitle = document.getElementById("admin-ann-title");
  const annMsg = document.getElementById("admin-ann-msg");

  if (maintToggle) maintToggle.checked = Boolean(ctrl.maintenanceEnabled);
  if (maintMsg) maintMsg.value = ctrl.maintenanceMessage || "";
  if (annTitle) annTitle.value = ctrl.announcement?.title || "";
  if (annMsg) annMsg.value = ctrl.announcement?.message || "";

  document.getElementById("admin-save-maint-btn")?.addEventListener("click", () => {
    const next = getEffectiveSiteControl();
    next.maintenanceEnabled = Boolean(maintToggle?.checked);
    next.maintenanceMessage = (maintMsg?.value || "").trim() || next.maintenanceMessage;
    saveEffectiveSiteControl(next);
    alert(next.maintenanceEnabled ? "Site Kill-Switch ENABLED (Site blocked)." : "Site Kill-Switch DISABLED (Site live).");
  });

  document.getElementById("admin-save-ann-btn")?.addEventListener("click", () => {
    const tVal = (annTitle?.value || "").trim();
    const mVal = (annMsg?.value || "").trim();
    const next = getEffectiveSiteControl();
    if (!tVal && !mVal) {
      next.announcement = null;
    } else {
      next.announcement = { id: `ann_${Date.now()}`, title: tVal, message: mVal, createdAt: new Date().toISOString() };
    }
    saveEffectiveSiteControl(next);
    alert("Announcement saved.");
  });

  document.getElementById("admin-delete-ann-btn")?.addEventListener("click", () => {
    const next = getEffectiveSiteControl();
    next.announcement = null;
    saveEffectiveSiteControl(next);
    if (annTitle) annTitle.value = "";
    if (annMsg) annMsg.value = "";
    alert("Announcement deleted; layout restored.");
  });

  document.getElementById("admin-banner-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const title = document.getElementById("admin-ban-title").value.trim();
    const desc = document.getElementById("admin-ban-desc").value.trim();
    const rating = document.getElementById("admin-ban-imdb").value.trim() || "8.7";
    const category = document.getElementById("admin-ban-cat").value.trim() || "Sinhala • Action";
    const poster =
      document.getElementById("admin-ban-poster").value.trim() ||
      "https://images.unsplash.com/photo-1536440136628-849c177e76a1?w=1400&q=85";
    const url = document.getElementById("admin-ban-url").value.trim() || "watch.html";

    if (!title) return;
    const next = getEffectiveSiteControl();
    const existing = Array.isArray(next.customBanners) ? next.customBanners : [];
    existing.unshift({ tag: "ADMIN SPOTLIGHT • 2026", title, desc, rating, category, poster, url });
    next.customBanners = existing.slice(0, 6);
    saveEffectiveSiteControl(next);
    alert("Custom Trending Banner added.");
  });

  document.getElementById("admin-clear-custom-banners")?.addEventListener("click", () => {
    const next = getEffectiveSiteControl();
    next.customBanners = [];
    saveEffectiveSiteControl(next);
    alert("Custom banners cleared; using weekly top picks.");
  });

  const fxSnow = document.getElementById("admin-fx-snow");
  const fxFire = document.getElementById("admin-fx-fire");
  const fxIce = document.getElementById("admin-fx-ice");
  const fx2027 = document.getElementById("admin-fx-2027");

  if (fxSnow) fxSnow.checked = Boolean(ctrl.effects?.snow);
  if (fxFire) fxFire.checked = Boolean(ctrl.effects?.fire);
  if (fxIce) fxIce.checked = Boolean(ctrl.effects?.iceShards);
  if (fx2027) fx2027.checked = Boolean(ctrl.effects?.year2027);

  document.getElementById("admin-save-fx-btn")?.addEventListener("click", () => {
    const next = getEffectiveSiteControl();
    next.effects = {
      snow: Boolean(fxSnow?.checked),
      fire: Boolean(fxFire?.checked),
      iceShards: Boolean(fxIce?.checked),
      year2027: Boolean(fx2027?.checked)
    };
    saveEffectiveSiteControl(next);
    alert("Admin visual effects updated.");
  });

  const mostWatchedBody = document.getElementById("admin-most-watched-tbody");
  if (mostWatchedBody) {
    const rows = getMostWatchedFilms();
    mostWatchedBody.innerHTML = rows.length
      ? rows
          .slice(0, 12)
          .map(
            (r) => `
            <tr>
              <td style="font-weight:700;">${r.title}</td>
              <td>${r.type} • ${r.category}</td>
              <td><span class="xth-imdb-pill">★ ${r.rating}</span></td>
              <td style="color:var(--accent-gold);font-weight:800;">${r.views}</td>
            </tr>
          `
          )
          .join("")
      : `<tr><td colspan="4" style="color:var(--text-muted);">No watch events recorded yet.</td></tr>`;
  }
}

renderUsersAndSelect();
renderAdminGlobalFeed();
renderLast24hDms();
renderAdminDirectFeed();
bindSiteControlSection();
