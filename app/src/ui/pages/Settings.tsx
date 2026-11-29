import { lastBackup, markBackedUp } from '../backupInfo';
import { Icon } from '../components/icons';
import { fmtDate } from '../../domain/dates';
import { STYLES, currentMode, currentStyle, saveAppearance, type ModeName, type StyleName } from '../appearance';
import { Chips, HeroTitle } from '../components/ui';
import { useRef, useState } from 'react';
import * as repo from '../../db/repo';
import { num } from '../../domain/dates';
import { useData, useStore } from '../store';

export function Settings() {
  const { push, bump, toast, confirm, setVehicleId } = useStore();
  const vehicles = useData(repo.listVehicles);
  const counts = useData(async () => {
    const b = await repo.exportAll();
    return { fuel: b.fuelLogs.length, svc: b.services.length, exp: b.expenses.length, other: b.vehicleExpenses.length };
  });
  const fileRef = useRef<HTMLInputElement>(null);
  const [style, setStyle] = useState<StyleName>(currentStyle);
  const [mode, setMode] = useState<ModeName>(currentMode);
  const [backupText, setBackupText] = useState<string>();
  const [last, setLast] = useState(lastBackup);
  const days = last ? Math.floor((Date.now() - last.getTime()) / 86400000) : null;
  const stale = !last || (days ?? 0) > 30;
  const backupRef = useRef<HTMLTextAreaElement>(null);

  const doExport = async () => {
    const data = JSON.stringify(await repo.exportAll());
    const name = `lifebook-backup-${new Date().toISOString().slice(0, 10)}.json`;
    try {
      const file = new File([data], name, { type: 'application/json' });
      const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean };
      if (nav.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: name });
        markBackedUp();
        setLast(lastBackup());
        toast('已備份，記得選「儲存到檔案」或雲端硬碟');
        return;
      }
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
    }
    // 一般瀏覽器：直接下載 .json；內嵌預覽不允許下載，改顯示文字讓使用者複製
    let embedded = true;
    try {
      embedded = window.self !== window.top;
    } catch {
      /* 跨網域內嵌 */
    }
    if (!embedded) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      markBackedUp();
      setLast(lastBackup());
      toast('已下載備份檔 ' + name);
    }
    setBackupText(data);
  };

  const copyBackup = async () => {
    try {
      await navigator.clipboard.writeText(backupText ?? '');
      markBackedUp();
      setLast(lastBackup());
      toast('已複製，可貼到備忘錄或傳給自己保存');
    } catch {
      backupRef.current?.select();
      toast('請長按文字框選取全部後複製');
    }
  };

  const [pasteText, setPasteText] = useState('');
  const doImport = async (file?: File) => {
    if (file) await restoreText(await file.text());
  };
  const restoreText = async (text: string) => {
    try {
      let b: repo.Backup;
      try {
        b = JSON.parse(text);
      } catch {
        toast('內容不是有效的備份（請確認整段都有貼上）');
        return;
      }
      const err = repo.validateBackup(b);
      if (err) {
        toast(err);
        return;
      }
      const msg = `還原會「取代」目前所有資料，改成：車輛 ${b.vehicles.length}、加油 ${b.fuelLogs.length}、保養 ${b.services.length}、其他費用 ${b.vehicleExpenses.length}、發票 ${b.expenses.length} 筆。確定嗎？`;
      if (!(await confirm(msg, { okText: '還原', danger: true }))) return;
      await repo.importAll(b);
      setBackupText(undefined);
      setVehicleId(null);
      bump();
      setPasteText('');
      toast('已還原備份');
    } catch (e) {
      toast('還原失敗：' + (e as Error).message);
    }
  };

  const doClear = async () => {
    if (!(await confirm('清除所有資料？建議先匯出備份。', { okText: '全部清除', danger: true }))) return;
    await repo.clearAll();
    setBackupText(undefined);
    setVehicleId(null);
    bump();
    toast('已清除');
  };

  return (
    <div className="screen">
      <section className="hero">
        <HeroTitle title="設定" />
        <p className="hero-sub">資料只存在這支手機，記得定期備份</p>
      </section>
      <section className="card lift">
        <div className="card-title">
          <h2>車輛</h2>
          <button className="btn small primary" onClick={() => push({ name: 'vehicleForm' })}>
            ＋ 新增車輛
          </button>
        </div>
        <ul className="list compact">
          {vehicles?.map((v) => (
            <li key={v.id}>
              <button className="row" onClick={() => push({ name: 'vehicleForm', id: v.id })}>
                <span className="row-icon" aria-hidden>{v.type === 'car' ? '🚗' : '🛵'}</span>
                <span className="row-main">
                  <strong>{v.name}</strong>
                  <small>{[v.brand, v.model, v.plate].filter(Boolean).join(' · ') || (v.type === 'car' ? '汽車' : '機車')}</small>
                </span>
                <span className="row-amt">編輯 ›</span>
              </button>
            </li>
          ))}
          {!vehicles?.length && <li className="muted">尚未新增車輛</li>}
        </ul>
      </section>

      <section className="card">
        <h2>外觀</h2>
        <div className="style-grid" role="radiogroup" aria-label="風格">
          {STYLES.map((st) => (
            <button
              key={st.value}
              role="radio"
              aria-checked={style === st.value}
              className="style-opt"
              onClick={() => {
                setStyle(st.value);
                saveAppearance(st.value, mode);
              }}
            >
              <i style={{ background: st.swatch }} />
              {st.label}
            </button>
          ))}
        </div>
        <Chips<ModeName>
          name="深淺色"
          value={mode}
          onChange={(m) => {
            setMode(m);
            saveAppearance(style, m);
          }}
          options={[
            { value: 'system', label: '跟隨系統' },
            { value: 'light', label: '淺色' },
            { value: 'dark', label: '深色' },
          ]}
        />
      </section>

      <section className="card">
        <h2>從其他 App 搬資料</h2>
        <p className="muted small">把愛車99、愛車小幫手的加油紀錄貼上或選 CSV 檔匯入，重複的會自動略過。</p>
        <button className="btn" onClick={() => push({ name: 'fuelImport' })}>⛽ 匯入加油紀錄</button>
      </section>

      <section className="card">
        <div className="card-title">
          <h2>資料備份</h2>
          <span className={stale ? 'tag warn' : 'tag'}>{last ? `上次 ${fmtDate(last.toISOString().slice(0, 10))}${days ? `（${days} 天前）` : '（今天）'}` : '還沒備份過'}</span>
        </div>
        <p className="muted small">
          資料存在這支手機裡。按「備份到雲端」會打開分享選單，選<strong>「儲存到檔案」</strong>，再選 <strong>iCloud 雲碟</strong>或 <strong>Google 雲端硬碟</strong>（需先裝 Google Drive App）即可；換手機或資料不見時，用「從雲端還原」選那個檔案。
          {counts && ` 目前：加油 ${num(counts.fuel)}、保養 ${num(counts.svc)}、其他費用 ${num(counts.other)}、發票 ${num(counts.exp)} 筆。`}
        </p>
        <div className="action-row">
          <button className="btn primary" onClick={doExport}>{Icon.import(18)} 備份到雲端／檔案</button>
          <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={(e) => { doImport(e.target.files?.[0]); e.target.value = ''; }} aria-label="選擇備份檔" />
          <button className="btn" onClick={() => fileRef.current?.click()}>從雲端／檔案還原</button>
        </div>
        {backupText && (
          <>
            <p className="muted small">備份內容如下，按「複製」後貼到備忘錄或傳給自己保存；還原時把內容存成 .json 檔，或直接貼上。</p>
            <textarea ref={backupRef} id="backup-text" className="input mono" rows={5} readOnly value={backupText} onFocus={(e) => e.target.select()} />
            <button className="btn" onClick={copyBackup}>📋 複製備份內容</button>
          </>
        )}
        <details>
          <summary className="link">用貼上的方式還原</summary>
          <textarea id="restore-text" className="input mono" rows={4} placeholder="把備份內容貼在這裡" value={pasteText} onChange={(e) => setPasteText(e.target.value)} />
          <button className="btn" disabled={!pasteText.trim()} onClick={() => restoreText(pasteText)}>還原貼上的備份</button>
        </details>
      </section>

      <section className="card">
        <h2>其他</h2>
        <button className="btn danger-outline" onClick={doClear}>清除所有資料</button>
        <p className="muted small">生活記帳本 v0.1・發票與汽機車分開記帳</p>
      </section>
    </div>
  );
}
