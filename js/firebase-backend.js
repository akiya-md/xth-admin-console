/**
 * X Treme HUB - Firebase Auth & Cloud Firestore Wiring Module
 * Uses Firebase Modular Web SDK (v11+) via ESM CDN.
 */

import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  addDoc,
  query,
  where,
  orderBy,
  onSnapshot,
  getDocs,
  serverTimestamp,
  Timestamp
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";

import { XTH_CONFIG, getTodayKey } from "./config.js";

const app = initializeApp(XTH_CONFIG.firebase);
export const auth = getAuth(app);
export const db = getFirestore(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

export function isAdminEmail(email = "") {
  const admins = (XTH_CONFIG.firebase.adminEmails || []).map((e) => e.toLowerCase());
  return Boolean(email && admins.includes(email.toLowerCase()));
}

export function isBadgeActive(userDoc) {
  if (!userDoc?.isVerified) return false;
  if (!userDoc.verifiedUntil) return true;
  const expiryMs =
    typeof userDoc.verifiedUntil?.toMillis === "function"
      ? userDoc.verifiedUntil.toMillis()
      : new Date(userDoc.verifiedUntil).getTime();
  return Date.now() < expiryMs;
}

/**
 * Signs in with Google and upserts user profile (Email, Name, Google DP).
 */
export async function loginWithGoogle() {
  const result = await signInWithPopup(auth, googleProvider);
  const gUser = result.user;
  const userRef = doc(db, "users", gUser.uid);
  const existingSnap = await getDoc(userRef);

  const baseProfile = {
    uid: gUser.uid,
    name: gUser.displayName || "XTH Member",
    handle: `@${(gUser.displayName || "member").toLowerCase().replace(/[^a-z0-9_]/g, "_")}`,
    email: gUser.email || "",
    photoURL: gUser.photoURL || XTH_CONFIG.brand.defaultAvatarFallback,
    role: isAdminEmail(gUser.email) ? "admin" : "member",
    joinedGlobalCommunity: true,
    lastLoginAt: serverTimestamp()
  };

  if (!existingSnap.exists()) {
    await setDoc(userRef, {
      ...baseProfile,
      isVerified: false,
      verifiedUntil: null,
      xp: 0,
      createdAt: serverTimestamp()
    });
  } else {
    await updateDoc(userRef, baseProfile);
  }

  const updatedSnap = await getDoc(userRef);
  return { id: updatedSnap.id, ...updatedSnap.data() };
}

export async function logoutUser() {
  await signOut(auth);
}

export function observeAuthUser(callback) {
  return onAuthStateChanged(auth, async (gUser) => {
    if (!gUser) {
      callback(null);
      return;
    }
    const snap = await getDoc(doc(db, "users", gUser.uid));
    callback(snap.exists() ? { id: snap.id, ...snap.data() } : null);
  });
}

/**
 * Admin: Grant or schedule-expire Green Verification Badge by username, handle, or email.
 */
export async function setUserVerificationByQuery(userQuery, grantBadge, expiryIsoString = null) {
  const qLower = userQuery.trim().toLowerCase();
  const snap = await getDocs(collection(db, "users"));
  let targetDoc = null;

  snap.forEach((d) => {
    const data = d.data();
    if (
      (data.name || "").toLowerCase() === qLower ||
      (data.handle || "").toLowerCase() === qLower ||
      (data.email || "").toLowerCase() === qLower
    ) {
      targetDoc = d;
    }
  });

  if (!targetDoc) {
    throw new Error("User not found in Firestore users collection.");
  }

  await updateDoc(doc(db, "users", targetDoc.id), {
    isVerified: Boolean(grantBadge),
    verifiedUntil: grantBadge && expiryIsoString ? Timestamp.fromDate(new Date(expiryIsoString)) : null
  });

  return { uid: targetDoc.id, ...targetDoc.data(), isVerified: Boolean(grantBadge) };
}

/**
 * Global Chat with 12:00 PM Daily Auto-Clear.
 */
function getLatest12PMCycleDate(now = new Date()) {
  const cycle = new Date(now);
  cycle.setHours(12, 0, 0, 0);
  if (now < cycle) {
    cycle.setDate(cycle.getDate() - 1);
  }
  return cycle;
}

export async function purgeExpiredGlobalMessages() {
  const cycleStart = Timestamp.fromDate(getLatest12PMCycleDate());
  const oldQuery = query(collection(db, "global_messages"), where("createdAt", "<", cycleStart));
  const snap = await getDocs(oldQuery);
  await Promise.all(snap.docs.map((d) => deleteDoc(doc(db, "global_messages", d.id))));
}

export function subscribeGlobalMessages(onMessages) {
  purgeExpiredGlobalMessages().catch(() => {});
  const q = query(collection(db, "global_messages"), orderBy("createdAt", "asc"));
  return onSnapshot(q, (snap) => {
    const cycleStartMs = getLatest12PMCycleDate().getTime();
    const msgs = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((m) => {
        const ms = m.createdAt?.toMillis ? m.createdAt.toMillis() : Date.now();
        return ms >= cycleStartMs;
      });
    onMessages(msgs);
  });
}

export async function sendGlobalMessage(user, text, isAdminMsg = false) {
  if (!user) throw new Error("Login required");
  await addDoc(collection(db, "global_messages"), {
    senderUid: user.uid,
    senderName: user.name,
    handle: user.handle,
    photoURL: user.photoURL,
    isVerified: isBadgeActive(user),
    isAdmin: Boolean(isAdminMsg),
    text,
    createdAt: serverTimestamp()
  });
}

/**
 * Private / Admin Support Messages:
 * - Normal users limited to 100 messages/day
 * - Admin has unlimited messages & can attach photoSrc + links + emojis
 * - Auto-deletes messages older than 14 days
 */
export async function purgeOldPrivateMessages(threadId) {
  const cutoffDate = new Date(Date.now() - XTH_CONFIG.messaging.autoClear.privateChatRetentionDays * 86400000);
  const q = query(
    collection(db, "dm_threads", threadId, "messages"),
    where("createdAt", "<", Timestamp.fromDate(cutoffDate))
  );
  const snap = await getDocs(q);
  await Promise.all(snap.docs.map((d) => deleteDoc(doc(db, "dm_threads", threadId, "messages", d.id))));
}

export async function sendPrivateOrSupportMessage(sender, threadId, payload = {}) {
  if (!sender) throw new Error("Login required");
  const adminSender = isAdminEmail(sender.email) || payload.forceAdmin;

  if (!adminSender) {
    const quotaDocRef = doc(db, "users", sender.uid, "daily_quotas", getTodayKey());
    const quotaSnap = await getDoc(quotaDocRef);
    const usedToday = quotaSnap.exists() ? quotaSnap.data().dmCount || 0 : 0;

    if (usedToday >= XTH_CONFIG.messaging.normalUserDailyPrivateLimit) {
      throw new Error(`Daily private/inbox limit (${XTH_CONFIG.messaging.normalUserDailyPrivateLimit}) reached.`);
    }

    await setDoc(quotaDocRef, { dmCount: usedToday + 1 }, { merge: true });
  }

  await addDoc(collection(db, "dm_threads", threadId, "messages"), {
    senderUid: sender.uid,
    senderName: adminSender ? "Admin Support" : sender.name,
    isAdmin: adminSender,
    text: payload.text || "",
    photoSrc: adminSender ? payload.photoSrc || "" : "", // Photo attachments restricted to Admin
    createdAt: serverTimestamp()
  });
}

export function subscribeThreadMessages(threadId, onMessages) {
  purgeOldPrivateMessages(threadId).catch(() => {});
  const q = query(collection(db, "dm_threads", threadId, "messages"), orderBy("createdAt", "asc"));
  return onSnapshot(q, (snap) => {
    const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    onMessages(items);
  });
}
