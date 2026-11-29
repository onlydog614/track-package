/** 記錄上次備份時間（存在這支手機），用來提醒定期備份 */
const KEY = 'tp.lastBackup';

export function markBackedUp() {
  try {
    localStorage.setItem(KEY, new Date().toISOString());
  } catch {
    /* 忽略 */
  }
}

export function lastBackup(): Date | null {
  try {
    const v = localStorage.getItem(KEY);
    return v ? new Date(v) : null;
  } catch {
    return null;
  }
}

export function daysSinceBackup(): number | null {
  const d = lastBackup();
  return d ? Math.floor((Date.now() - d.getTime()) / 86400000) : null;
}

/** 請瀏覽器把資料標成「持續保存」，降低空間不足時被清掉的機會 */
export async function requestPersistentStorage() {
  try {
    if (navigator.storage?.persisted && !(await navigator.storage.persisted())) await navigator.storage.persist?.();
  } catch {
    /* 不支援就算了 */
  }
}
