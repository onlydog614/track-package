import { useEffect, useRef, useState } from 'react';
import * as repo from '../../db/repo';
import { decodeCsv, isCounted, parseInvoiceCsv } from '../../domain/invoiceCsv';
import { shortMerchant } from '../../domain/categorize';
import { fmtDate, fmtMonth, money, shiftMonth, thisMonth } from '../../domain/dates';
import { useData, useStore } from '../store';
import { Empty, HeroTitle, MonthPicker } from '../components/ui';
import { Icon } from '../components/icons';
import { BackupReminder } from '../components/BackupReminder';

export function InvoiceHome() {
  const { push, bump, toast } = useStore();
  const months = useData(repo.expenseMonths);
  const [month, setMonth] = useState<string>();
  const [cat, setCat] = useState<string>();
  const fileRef = useRef<HTMLInputElement>(null);
  // 手動記一筆後，跳到該筆所在月份
  useEffect(() => {
    const on = (ev: Event) => {
      setMonth((ev as CustomEvent<string>).detail);
      setCat(undefined);
    };
    window.addEventListener('tp:month', on);
    return () => window.removeEventListener('tp:month', on);
  }, []);
  const m = month ?? months?.[0] ?? thisMonth();

  const data = useData(async () => {
    const [cur, prev] = await Promise.all([repo.listExpenses(m), repo.listExpenses(shiftMonth(m, -1))]);
    return { cur, prev };
  }, [m]);

  const onImport = async (file?: File) => {
    if (!file) return;
    try {
      const text = decodeCsv(await file.arrayBuffer());
      const { invoices, badDates, format } = parseInvoiceCsv(text);
      if (!invoices.length) {
        toast('檔案裡找不到發票資料，請確認是財政部消費明細 CSV');
        return;
      }
      const r = await repo.importInvoices(invoices, format);
      const latest = invoices.map((i) => i.date).sort().pop()!;
      setMonth(latest.slice(0, 7));
      setCat(undefined);
      bump();
      toast(
        `匯入完成：新增 ${r.added} 張${r.updated ? `、更新 ${r.updated} 張` : ''}${r.skipped ? `、重複略過 ${r.skipped} 張` : ''}${
          badDates ? `；${badDates} 張日期無法辨識已略過` : ''
        }`,
      );
    } catch (e) {
      toast('匯入失敗：' + (e as Error).message);
    }
  };

  const importBtn = (
    <>
      <input ref={fileRef} type="file" accept=".csv,.txt,text/csv,text/plain" hidden onChange={(e) => { onImport(e.target.files?.[0]); e.target.value = ''; }} aria-label="選擇 CSV 檔" />
      <button onClick={() => fileRef.current?.click()}>
        <span className="round">{Icon.import()}</span>匯入 CSV
      </button>
    </>
  );

  if (!data) return <p className="muted center">讀取中…</p>;
  const monthList = months ?? [];

  const counted = data.cur.filter(isCounted);
  const reimb = data.cur.filter((e) => e.reimbursed);
  const candidates = repo.reimbursementCandidates(data.cur);
  const mark = async (id: string, yes: boolean) => {
    await repo.setReimbursed(id, yes);
    bump();
    toast(yes ? '已標記報帳，不算進花費' : '已確認不是報帳');
  };
  const total = counted.reduce((a, e) => a + e.amount, 0);
  const prevTotal = data.prev.filter(isCounted).reduce((a, e) => a + e.amount, 0);
  const diff = total - prevTotal;
  const byCat = new Map<string, number>();
  counted.forEach((e) => byCat.set(e.category, (byCat.get(e.category) ?? 0) + e.amount));
  const cats = [...byCat.entries()].sort((a, b) => b[1] - a[1]);
  const maxCat = cats[0]?.[1] ?? 1;
  const list = data.cur.filter((e) => !cat || e.category === cat);
  const groups = new Map<string, typeof list>();
  list.forEach((e) => groups.set(e.date, [...(groups.get(e.date) ?? []), e]));

  return (
    <div className="screen">
      <section className="hero">
        <HeroTitle title="發票" />
        <MonthPicker month={m} onChange={(x) => { setMonth(x); setCat(undefined); }} label={fmtMonth(m)} />
      </section>

      <BackupReminder />
      <section className="card total-card lift">
        <span className="muted">本月發票花費</span>
        <strong className="big-num">{money(total)}</strong>
        {prevTotal > 0 && (
          <span className={diff > 0 ? 'up' : 'down'}>
            比上月 {diff > 0 ? '多' : '少'} {money(Math.abs(diff))}（上月 {money(prevTotal)}）
          </span>
        )}
        <span className="muted small">
          {counted.length} 張發票
          {reimb.length > 0 && `・另有報帳 ${reimb.length} 張 ${money(reimb.reduce((a, e) => a + e.amount, 0))} 不計入`}
        </span>
      </section>

      {candidates.length > 0 && (
        <section className="card notice">
          <h2>可能是報帳的發票（{candidates.length} 張）</h2>
          <p className="muted small">這些發票只出現在財政部的檔案、不在發票存摺匯出裡。發票存摺會排除打統編的發票，所以可能是報帳用的。</p>
          <ul className="list compact">
            {candidates.map((e) => (
              <li key={e.id} className="cand">
                <span className="row-main">
                  <strong>{shortMerchant(e.merchant)} {money(e.amount)}</strong>
                  <small>{fmtDate(e.date)}{e.items[0] ? ` · ${e.items[0].name}` : ''}</small>
                </span>
                <span className="cand-actions">
                  <button className="btn small primary" onClick={() => mark(e.id, true)}>是報帳</button>
                  <button className="btn small" onClick={() => mark(e.id, false)}>不是</button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="round-actions four">
        <button onClick={() => push({ name: 'expenseForm', scan: true })}>
          <span className="round">{Icon.scan()}</span>掃發票
        </button>
        <button onClick={() => push({ name: 'expenseForm' })}>
          <span className="round">{Icon.camera()}</span>記一筆
        </button>
        {importBtn}
        <button onClick={() => push({ name: 'importHelp' })}>
          <span className="round">{Icon.help()}</span>CSV 說明
        </button>
      </div>

      {!data.cur.length ? (
        <Empty icon="🧾" text={monthList.length ? '這個月沒有發票。' : '匯入財政部寄來的消費明細 CSV，就會自動分類統計。'} />
      ) : (
        <>
          <section className="card">
            <div className="card-title"><h2>分類</h2>{cat && <button className="link" onClick={() => setCat(undefined)}>顯示全部</button>}</div>
            <ul className="bars">
              {cats.map(([c, amt]) => (
                <li key={c}>
                  <button className={cat === c ? 'bar on' : 'bar'} onClick={() => setCat(cat === c ? undefined : c)}>
                    <span className="bar-label">{c}</span>
                    <span className="bar-track">
                      <span className="bar-fill" style={{ width: `${(amt / maxCat) * 100}%` }} />
                    </span>
                    <span className="bar-amt">{money(amt)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>

          {[...groups.entries()].map(([d, arr]) => (
            <section key={d}>
              <h3 className="date-head">
                {fmtDate(d)}
                <span>{money(arr.filter(isCounted).reduce((a, e) => a + e.amount, 0))}</span>
              </h3>
              <ul className="list">
                {arr.map((e) => (
                  <li key={e.id}>
                    <button className={isCounted(e) ? 'row' : 'row void'} onClick={() => push({ name: 'expenseForm', id: e.id })}>
                      <span className="row-main">
                        <strong>{shortMerchant(e.merchant)}</strong>
                        <small>
                          <em className="tag cat">{e.category}</em>
                          {!isCounted(e) && <em className="tag">{e.reimbursed ? '報帳' : e.status}</em>}
                          {e.items.length ? ` ${e.items[0].name}${e.items.length > 1 ? ` 等 ${e.items.length} 項` : ''}` : e.note ? ` ${e.note}` : ''}
                        </small>
                      </span>
                      <span className="row-amt">{money(e.amount)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </>
      )}
    </div>
  );
}
