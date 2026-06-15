/** Stored on `users` and `userIndex` for fast ministry queries. */
export const AGE_GROUPS = {
  CHILDREN: 'children',
  YOUTH: 'youth',
  ADULT: 'adult',
};

/** @type {Array<'children' | 'youth' | 'adult'>} */
export const AGE_GROUP_VALUES = Object.values(AGE_GROUPS);

/**
 * @param {string | null | undefined} value
 * @returns {'children' | 'youth' | 'adult' | null}
 */
export function normalizeAgeGroup(value) {
  if (value == null || typeof value !== 'string') return null;
  const trimmed = value.trim();
  return AGE_GROUP_VALUES.includes(trimmed) ? trimmed : null;
}

/**
 * @param {'children' | 'youth' | 'adult' | null | undefined} ageGroup
 * @returns {string | null} i18n key under `ageGroup.*`
 */
export function ageGroupLabelKey(ageGroup) {
  if (ageGroup === AGE_GROUPS.CHILDREN) return 'ageGroup.children';
  if (ageGroup === AGE_GROUPS.YOUTH) return 'ageGroup.youth';
  if (ageGroup === AGE_GROUPS.ADULT) return 'ageGroup.adult';
  return null;
}
