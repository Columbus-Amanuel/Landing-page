import {
  createUserWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  collection,
  doc,
  documentId,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  startAfter,
  updateDoc,
  writeBatch,
  serverTimestamp,
} from 'firebase/firestore';
import { db, getSecondaryAuth } from './firebase';
import { normalizeAgeGroup } from '@/lib/ageGroup';
import { ASSIGNABLE_ROLES, ROLES } from '@/lib/roles';

/** Lightweight directory docs for paginated admin lists (minimal fields). */
export const USER_INDEX_COLLECTION = 'userIndex';

export const USER_DIRECTORY_PAGE_SIZE = 40;

/**
 * One page of directory rows (super-admin only). Ordered by display name, then doc id.
 *
 * @param {number} [pageSize]
 * @param {import('firebase/firestore').QueryDocumentSnapshot | null} [cursor] last doc from previous page
 * @returns {Promise<{ items: Array<{ id: string, displayName?: string, email?: string, role?: string }>, lastDoc: import('firebase/firestore').QueryDocumentSnapshot | null, hasMore: boolean }>}
 */
export async function fetchUserDirectoryPage(pageSize = USER_DIRECTORY_PAGE_SIZE, cursor = null) {
  const constraints = [
    orderBy('displayName'),
    orderBy(documentId()),
    limit(pageSize),
  ];
  if (cursor) constraints.push(startAfter(cursor));
  const q = query(collection(db, USER_INDEX_COLLECTION), ...constraints);
  const snap = await getDocs(q);
  const items = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
  const lastDoc = snap.docs.length ? snap.docs[snap.docs.length - 1] : null;
  const hasMore = snap.docs.length === pageSize;
  return { items, lastDoc, hasMore };
}

/**
 * Load userIndex rows for admin pickers (family links, etc.). Caps total rows.
 * @param {number} [max]
 */
export async function fetchAllUserIndexEntries(max = 500) {
  const items = [];
  let cursor = null;
  while (items.length < max) {
    const pageSize = Math.min(100, max - items.length);
    const { items: pageItems, lastDoc, hasMore } = await fetchUserDirectoryPage(pageSize, cursor);
    items.push(...pageItems);
    if (!hasMore || !lastDoc) break;
    cursor = lastDoc;
  }
  return items;
}

/**
 * Create a Firebase Auth account + Firestore profile without signing out the admin.
 * New accounts always start as `member`; change access level afterward if needed.
 *
 * @param {{ email: string, password: string, displayName: string }} input
 * @returns {Promise<{ id: string, email: string, displayName: string, role: string }>}
 */
export async function createMemberAccount({ email, password, displayName }) {
  const trimmedEmail = (email || '').trim().toLowerCase();
  const name = (displayName || '').trim() || (trimmedEmail.includes('@') ? trimmedEmail.split('@')[0] : 'Member');
  const secondaryAuth = getSecondaryAuth();

  try {
    const credential = await createUserWithEmailAndPassword(secondaryAuth, trimmedEmail, password);
    await updateProfile(credential.user, { displayName: name });
    const uid = credential.user.uid;
    const ts = serverTimestamp();

    const batch = writeBatch(db);
    batch.set(doc(db, 'users', uid), {
      uid,
      email: trimmedEmail,
      displayName: name,
      role: ROLES.MEMBER,
      createdAt: ts,
    });
    batch.set(doc(db, USER_INDEX_COLLECTION, uid), {
      displayName: name,
      email: trimmedEmail,
      role: ROLES.MEMBER,
      createdAt: ts,
    });
    await batch.commit();

    return { id: uid, email: trimmedEmail, displayName: name, role: ROLES.MEMBER };
  } finally {
    await signOut(secondaryAuth).catch(() => {});
  }
}

/**
 * Full profile from `users/{uid}` (super-admin or owner via existing user rules).
 * @param {string} uid
 */
export async function fetchUserDetail(uid) {
  const snap = await getDoc(doc(db, 'users', uid));
  if (!snap.exists()) return null;
  return { ...snap.data(), id: snap.id };
}

function trimOrNull(value) {
  if (value == null || typeof value !== 'string') return null;
  const s = value.trim();
  return s.length ? s : null;
}

/**
 * Super-admin update of a member's extended profile (Firestore only; does not touch Auth).
 * @param {string} uid
 * @param {Record<string, string>} fields
 */
export async function updateUserProfile(uid, fields) {
  const userRef = doc(db, 'users', uid);
  const idxRef = doc(db, USER_INDEX_COLLECTION, uid);
  const userSnap = await getDoc(userRef);
  if (!userSnap.exists()) {
    throw new Error('User not found');
  }

  const u = userSnap.data();
  const displayName = (fields.displayName || '').trim() || u.displayName || 'Member';

  const dateOfBirth = trimOrNull(fields.dateOfBirth);
  const ageGroup = normalizeAgeGroup(fields.ageGroup);

  await updateDoc(userRef, {
    displayName,
    phone: trimOrNull(fields.phone),
    address: trimOrNull(fields.address),
    city: trimOrNull(fields.city),
    state: trimOrNull(fields.state),
    zip: trimOrNull(fields.zip),
    dateOfBirth,
    ageGroup,
    occupation: trimOrNull(fields.occupation),
    ministryInterests: trimOrNull(fields.ministryInterests),
    bio: trimOrNull(fields.bio),
    emergencyContactName: trimOrNull(fields.emergencyContactName),
    emergencyContactPhone: trimOrNull(fields.emergencyContactPhone),
    updatedAt: serverTimestamp(),
  });

  await setDoc(
    idxRef,
    {
      displayName,
      email: u.email || '',
      role: u.role || 'member',
      ageGroup,
    },
    { merge: true },
  );
}

/** @param {string} uid @param {'member' | 'admin' | 'super-admin'} role */
export async function updateUserRole(uid, role) {
  if (!ASSIGNABLE_ROLES.includes(role)) {
    throw new Error('Invalid role');
  }
  const uSnap = await getDoc(doc(db, 'users', uid));
  if (!uSnap.exists()) {
    throw new Error('User not found');
  }
  const u = uSnap.data();
  const batch = writeBatch(db);
  const ts = serverTimestamp();
  batch.update(doc(db, 'users', uid), { role, updatedAt: ts });
  batch.set(
    doc(db, USER_INDEX_COLLECTION, uid),
    {
      displayName: (u.displayName && String(u.displayName).trim()) || '',
      email: u.email || '',
      role,
      createdAt: u.createdAt || ts,
    },
    { merge: true },
  );
  await batch.commit();
}

/**
 * Rebuild `userIndex` from `users` in chunks (super-admin only). Call once if the
 * directory is empty or out of date after older accounts were created.
 * @param {(processed: number) => void} [onProgress]
 * @returns {Promise<number>} total rows written
 */
export async function rebuildUserDirectoryIndex(onProgress) {
  const CHUNK = 400;
  let lastDoc = null;
  let total = 0;
  // Stable scan: every `users` doc has an id; avoids excluding docs missing `displayName`.
  while (true) {
    const constraints = [orderBy(documentId()), limit(CHUNK)];
    if (lastDoc) constraints.push(startAfter(lastDoc));
    const snap = await getDocs(query(collection(db, 'users'), ...constraints));
    if (snap.empty) break;

    const batch = writeBatch(db);
    snap.docs.forEach((d) => {
      const u = d.data();
      batch.set(
        doc(db, USER_INDEX_COLLECTION, d.id),
        {
          displayName: (u.displayName && String(u.displayName).trim()) || '',
          email: u.email || '',
          role: u.role || 'member',
          ageGroup: u.ageGroup ?? null,
          createdAt: u.createdAt || serverTimestamp(),
        },
        { merge: true },
      );
    });
    await batch.commit();
    total += snap.docs.length;
    onProgress?.(total);
    lastDoc = snap.docs[snap.docs.length - 1];
    if (snap.size < CHUNK) break;
  }
  return total;
}
