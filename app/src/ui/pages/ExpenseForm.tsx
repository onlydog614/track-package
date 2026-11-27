import { useEffect, useState } from 'react';
import * as repo from '../../db/repo';
import type { Expense } from '../../db/types';
import { CATEGORIES, shortMerchant } from '../../domain/categorize';
import { fmtDate, money, today } from '../../domain/dates';
import { useStore } from '../store';
import { Chips, Field, NumInput, PageHeader, SaveBar, Toggle, toNum } from '../components/ui';

export function ExpenseForm({ id }: { id?: string }) {
  const { pop, bump, toast, confirm } = useStore();
  const [e, setE] = useState<Expense>();
  const [date, setDate] = useState(today());
  const [amount, setAmount] = useState('');
  const [merchant, setMerchant] = useState('');
  const [category, setCategory] = useState('餐飲');
  const [note, setNote] = useState('');
  const [applyAll, setApplyAll] = useState(false);
  const [reimbursed, setReimbursed] = useState(false);
  const [sameCount, setSameCount] = useState(0);
  const [loaded, setLoaded] = useState(!id);

  useEffect(() => {
    if (!id) return;
    repo.listExpenses().then((all) => {
      const x = all.find((y) => y.id === id);
      if (!x) return;
      setE(x);
      setDate(x.date);
      setAmount(String(x.amount));
      setMerchant(x.merchant);
      setCategory(x.category);
      setNote(x.note ?? '');
      setReimbursed(!!x.reimbursed);
      if (x.source === 'csv') repo.sameMerchantExpenses(shortMerchant(x.merchant), x.category).then((a) => setSameCount(a.length));
      setLoaded(true);
    });
  }, [id]);

  const isCsv = e?.source === 'csv';
  const keyword = shortMerchant(merchant);

  const save = async () => {
    const A = toNum(amount);
    if (!isCsv) {
      if (!Number.isFinite(A) || A <= 0) return toast('請輸入金額');
      if (!merchant.trim()) return toast('請輸入店家或用途');
    }
    if (isCsv && e && category !== e.category && applyAll) {
      const n = await repo.setMerchantCategory(keyword, category, e.category);
      await repo.saveExpense({ ...e, category, note: note.trim() || undefined, reimbursed: reimbursed || undefined });
      bump();
      toast(`已把「${keyword}」的 ${n} 張發票改成 ${category}，之後匯入也會套用`);
      pop();
      return;
    }
    window.dispatchEvent(new CustomEvent('tp:month', { detail: date.slice(0, 7) }));
    await repo.saveExpense({
      ...(e ?? { status: '開立', items: [], source: 'manual' as const }),
      id,
      date,
      amount: A,
      merchant: merchant.trim(),
      category,
      note: note.trim() || undefined,
      reimbursed: reimbursed || undefined,
    });
    bump();
    toast(reimbursed ? '已儲存・標記為報帳，不算進花費' : '已儲存');
    pop();
  };

  const remove = async () => {
    if (!id) return;
    const msg = isCsv ? '刪除這張發票？（重新匯入同一個檔案時會再出現）' : '刪除這筆紀錄？';
    if (!(await confirm(msg, { okText: '刪除', danger: true }))) return;
    await repo.deleteExpense(id);
    bump();
    toast('已刪除');
    pop();
  };

  if (!loaded) return null;
  return (
    <div className="page">
      <PageHeader title={id ? (isCsv ? '發票明細' : '消費紀錄') : '手動記一筆'} right={id && <button className="icon-btn" onClick={remove} aria-label="刪除">🗑</button>} />
      <div className="form">
        {isCsv && e ? (
          <section className="card inset">
            <div className="kv"><span>店家</span><strong>{e.merchant}</strong></div>
            <div className="kv"><span>日期</span><strong>{fmtDate(e.date)}</strong></div>
            <div className="kv"><span>總金額</span><strong>{money(e.amount)}</strong></div>
            <div className="kv"><span>發票號碼</span><strong>{e.invoiceNo}</strong></div>
            <div className="kv"><span>載具</span><strong>{e.carrier}</strong></div>
            <div className="kv"><span>狀態</span><strong>{e.status}</strong></div>
            {e.items.length > 0 && (
              <ul className="inv-items">
                {e.items.map((i, k) => (
                  <li key={k}>
                    <span>{i.name}</span>
                    <span>{money(i.subtotal)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ) : (
          <>
            <div className="two">
              <Field label="金額">
                <NumInput value={amount} onChange={setAmount} placeholder="元" ariaLabel="金額" autoFocus={!id} />
              </Field>
              <Field label="日期">
                <input className="input" type="date" value={date} onChange={(ev) => setDate(ev.target.value)} />
              </Field>
            </div>
            <Field label="店家 / 用途">
              <input className="input" value={merchant} onChange={(ev) => setMerchant(ev.target.value)} placeholder="例如：早餐店、紅包" />
            </Field>
          </>
        )}
        <Field group label="分類">
          <Chips name="分類" value={category} onChange={setCategory} options={CATEGORIES.map((c) => ({ value: c, label: c }))} />
        </Field>
        {isCsv && e && category !== e.category && (
          <Toggle
            checked={applyAll}
            onChange={setApplyAll}
            label={`「${keyword}」原本是「${e.category}」的 ${sameCount} 張發票都改，之後匯入也套用`}
          />
        )}
        <Toggle checked={reimbursed} onChange={setReimbursed} label="報帳／不算我的花費（例如打統編）" />
        <Field label="備註（選填）">
          <input className="input" value={note} onChange={(ev) => setNote(ev.target.value)} />
        </Field>
      </div>
      <SaveBar onSave={save} />
    </div>
  );
}

export function ImportHelp() {
  return (
    <div className="page">
      <PageHeader title="如何取得發票 CSV" />
      <div className="form prose">
        <h3>方法一：財政部定期寄到信箱（推薦）</h3>
        <ol>
          <li>到「財政部電子發票整合服務平台」登入手機條碼</li>
          <li>找到「寄送消費資訊」設定，填入你的 Email</li>
          <li>之後平台會定期寄出消費明細附件</li>
          <li>在 iPhone 郵件中把附件「儲存到檔案」，再回到這裡按「匯入發票 CSV」選它</li>
        </ol>
        <h3>方法二：平台網站手動下載</h3>
        <p>登入平台後，在載具消費明細查詢頁面下載 CSV。</p>
        <h3>方法三：發票存摺「資料匯出」</h3>
        <p>匯出的 invoice_export CSV（一行一個品項）也可以直接匯入。</p>
        <h3>小提醒</h3>
        <ul>
          <li>同一個檔案匯入多次、或不同來源的檔案混著匯入，都不會重複（以發票號碼判斷）</li>
          <li>匯入後點任一張發票可以改分類，勾選「都用這個分類」會套用到同店家</li>
          <li>中油「油品等(加值)」是中油 Pay 儲值，會分在「交通-加油儲值」</li>
        </ul>
      </div>
    </div>
  );
}
