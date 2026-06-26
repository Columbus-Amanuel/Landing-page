import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { db } from './firebase';
import { buildPath, ROUTES } from '@/constants/routes';

export const BROADCASTS_COLLECTION = 'ministryBroadcasts';

const MIN_RESPONSE_OPTIONS = 2;
const MAX_RESPONSE_OPTIONS = 6;

function trimRequired(value, label) {
  const s = typeof value === 'string' ? value.trim() : '';
  if (!s) throw new Error(`${label} is required.`);
  return s;
}

function normalizeOptionRows(rows) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return { responseOptions: [], responseOptionsAm: [] };
  }

  const responseOptions = rows.map((row) => trimRequired(row?.en, 'Response option (English)'));
  const responseOptionsAm = rows.map((row) => trimRequired(row?.am, 'Response option (Amharic)'));

  if (responseOptions.length < MIN_RESPONSE_OPTIONS) {
    throw new Error(`At least ${MIN_RESPONSE_OPTIONS} response options are required.`);
  }
  if (responseOptions.length > MAX_RESPONSE_OPTIONS) {
    throw new Error(`At most ${MAX_RESPONSE_OPTIONS} response options are allowed.`);
  }

  return { responseOptions, responseOptionsAm };
}

/**
 * @param {import('firebase/firestore').DocumentSnapshot} d
 */
function mapBroadcastDoc(d) {
  const data = d.data() || {};
  return {
    id: d.id,
    title: data.title ?? '',
    titleAm: data.titleAm ?? '',
    body: data.body ?? '',
    bodyAm: data.bodyAm ?? '',
    ministryIds: Array.isArray(data.ministryIds) ? data.ministryIds : [],
    responseOptions: Array.isArray(data.responseOptions) ? data.responseOptions : [],
    responseOptionsAm: Array.isArray(data.responseOptionsAm) ? data.responseOptionsAm : [],
    createdByUid: data.createdByUid ?? '',
    createdByName: data.createdByName ?? '',
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };
}

/**
 * @param {import('firebase/firestore').DocumentSnapshot} d
 */
function mapResponseDoc(d) {
  const data = d.data() || {};
  return {
    id: d.id,
    uid: data.uid ?? d.id,
    displayName: data.displayName ?? '',
    email: data.email ?? '',
    optionIndex: typeof data.optionIndex === 'number' ? data.optionIndex : -1,
    optionLabelEn: data.optionLabelEn ?? '',
    optionLabelAm: data.optionLabelAm ?? '',
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };
}

/**
 * @param {string} broadcastId
 */
export function buildNotificationReaderUrl(broadcastId) {
  if (typeof window === 'undefined') {
    return buildPath(ROUTES.notificationReader, { id: broadcastId });
  }
  return `${window.location.origin}${buildPath(ROUTES.notificationReader, { id: broadcastId })}`;
}

/**
 * @param {{
 *   title: string,
 *   titleAm: string,
 *   body: string,
 *   bodyAm: string,
 *   ministryIds: string[],
 *   includeResponses?: boolean,
 *   responseOptionRows?: Array<{ en: string, am: string }>,
 * }} data
 * @param {{ uid?: string, displayName?: string }} actor
 */
export const createBroadcastMessage = async (data, actor) => {
  const title = trimRequired(data.title, 'Title');
  const titleAm = trimRequired(data.titleAm, 'Title (Amharic)');
  const body = trimRequired(data.body, 'Body');
  const bodyAm = trimRequired(data.bodyAm, 'Body (Amharic)');

  const ministryIds = Array.isArray(data.ministryIds)
    ? [...new Set(data.ministryIds.filter(Boolean))]
    : [];

  if (ministryIds.length === 0) {
    throw new Error('Select at least one ministry.');
  }

  const responseFields = data.includeResponses
    ? normalizeOptionRows(data.responseOptionRows)
    : { responseOptions: [], responseOptionsAm: [] };

  const ref = await addDoc(collection(db, BROADCASTS_COLLECTION), {
    title,
    titleAm,
    body,
    bodyAm,
    ministryIds,
    ...responseFields,
    createdByUid: actor?.uid ?? '',
    createdByName: actor?.displayName ?? 'Staff',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  return { id: ref.id, ...responseFields, title, titleAm, body, bodyAm, ministryIds };
};

export const listBroadcastMessages = async () => {
  const q = query(collection(db, BROADCASTS_COLLECTION), orderBy('createdAt', 'desc'));
  const snap = await getDocs(q);
  return snap.docs.map(mapBroadcastDoc);
};

/**
 * @param {string} id
 */
export const getBroadcastMessageById = async (id) => {
  const snap = await getDoc(doc(db, BROADCASTS_COLLECTION, id));
  return snap.exists() ? mapBroadcastDoc(snap) : null;
};

/**
 * @param {string} broadcastId
 * @param {string} uid
 */
export const getMyBroadcastResponse = async (broadcastId, uid) => {
  const snap = await getDoc(doc(db, BROADCASTS_COLLECTION, broadcastId, 'responses', uid));
  return snap.exists() ? mapResponseDoc(snap) : null;
};

/**
 * @param {string} broadcastId
 * @param {{
 *   optionIndex: number,
 *   optionLabelEn: string,
 *   optionLabelAm: string,
 *   actor: { uid: string, displayName?: string, email?: string },
 * }} payload
 */
export const submitBroadcastResponse = async (broadcastId, payload) => {
  const { optionIndex, optionLabelEn, optionLabelAm, actor } = payload;
  if (!actor?.uid) throw new Error('You must be signed in to respond.');
  if (typeof optionIndex !== 'number' || optionIndex < 0) {
    throw new Error('Invalid response option.');
  }

  const responseRef = doc(db, BROADCASTS_COLLECTION, broadcastId, 'responses', actor.uid);
  const existing = await getDoc(responseRef);
  const isNew = !existing.exists();

  await setDoc(
    responseRef,
    {
      uid: actor.uid,
      displayName: actor.displayName || actor.email || 'Member',
      email: actor.email ?? '',
      optionIndex,
      optionLabelEn,
      optionLabelAm,
      ...(isNew ? { createdAt: serverTimestamp() } : {}),
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );
};

/**
 * @param {string} broadcastId
 */
export const listBroadcastResponses = async (broadcastId) => {
  const q = query(
    collection(db, BROADCASTS_COLLECTION, broadcastId, 'responses'),
    orderBy('updatedAt', 'desc'),
  );
  const snap = await getDocs(q);
  return snap.docs.map(mapResponseDoc);
};

export function hasResponseOptions(message) {
  return Array.isArray(message?.responseOptions) && message.responseOptions.length >= MIN_RESPONSE_OPTIONS;
}

/**
 * Localized labels for response option buttons.
 * @param {{ responseOptions?: string[], responseOptionsAm?: string[] }} message
 * @param {'en' | 'am'} language
 */
export function getLocalizedResponseOptions(message, language) {
  const en = message?.responseOptions ?? [];
  const am = message?.responseOptionsAm ?? [];
  if (language === 'am' && am.length === en.length && am.length > 0) return am;
  return en;
}

/**
 * @param {{ optionLabelEn?: string, optionLabelAm?: string }} response
 * @param {'en' | 'am'} language
 */
export function getLocalizedResponseLabel(response, language) {
  if (!response) return '';
  if (language === 'am' && response.optionLabelAm) return response.optionLabelAm;
  return response.optionLabelEn ?? '';
}

/**
 * @param {Array<{ optionIndex: number }>} responses
 * @param {string[]} optionLabels
 */
export function summarizeResponseCounts(responses, optionLabels) {
  const counts = optionLabels.map(() => 0);
  responses.forEach((r) => {
    if (r.optionIndex >= 0 && r.optionIndex < counts.length) {
      counts[r.optionIndex] += 1;
    }
  });
  return counts;
}
