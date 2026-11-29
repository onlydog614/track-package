import * as repo from '../../db/repo';
import { daysSinceBackup } from '../backupInfo';
import { useData, useStore } from '../store';

/** 超過 30 天沒備份（或從沒備份過）時，在主畫面提醒一行 */
export function BackupReminder() {
  const { toggleSettings, tab } = useStore();
  const hasData = useData(async () => (await repo.listVehicles()).length + (await repo.listExpenses()).length > 0);
  const days = daysSinceBackup();
  if (!hasData || tab === 'settings' || (days !== null && days <= 30)) return null;
  return (
    <button className="backup-reminder" onClick={toggleSettings}>
      <span>{days === null ? '還沒備份過資料' : `已經 ${days} 天沒備份`}，建議備份到 iCloud 或 Google 雲端硬碟</span>
      <strong>去備份 ›</strong>
    </button>
  );
}
