import { useEffect, useRef, useState } from 'react';
import * as repo from '../../db/repo';
import type { Expense, InvoiceItem } from '../../db/types';
import { CATEGORIES, categorize, shortMerchant } from '../../domain/categorize';
import { isLeftQr, parseEinvoiceQr, type EinvoiceQr } from '../../domain/einvoiceQr';
import { LiveScanner, cameraMaybeAvailable } from '../components/LiveScanner';
import { readQrCodes, shrinkForAi } from '../scan';
import { aiCategory, aiReadReceipt, getSample } from '../claude';
import { fmtDate, money, today } from '../../domain/dates';
import { useStore } from '../store';
import { Chips, Field, NumInput, PageHeader, SaveBar, Toggle, toNum } from '../components/ui';

export function ExpenseForm({ id, scan }: { id?: string; scan?: boolean }) {
  const { pop, bump, toast, confirm } = useStore();
  const [e, setE] = useState<Expense>();
  const [date, setDate] = useState(today());
  const [amount, setAmount] = useState('');
  const [merchant, setMerchant] = useState('');
  const [category, setCategory] = useState('其他');
  const [catTouched, setCatTouched] = useState(!!id);
  const [catSource, setCatSource] = useState<'rule' | 'ai' | 'scan' | null>(null);
  const [note, setNote] = useState('');
  const [applyAll, setApplyAll] = useState(false);
  const [reimbursed, setReimbursed] = useState(false);
  const [sameCount, setSameCount] = useState(0);
  const [loaded, setLoaded] = useState(!id);
  // 拍照辨識得到的資料
  const [items, setItems] = useState<InvoiceItem[]>([]);
  const [invoiceNo, setInvoiceNo] = useState('');
  const [sellerTaxId, setSellerTaxId] = useState('');
  const [buyerId, setBuyerId] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [aiOk, setAiOk] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const merchantRef = useRef<HTMLInputElement>(null);
  const [scanning, setScanning] = useState(!!scan && cameraMaybeAvailable());
  const [camOk] = useState(cameraMaybeAvailable);
  const aiSeq = useRef(0);

  useEffect(() => {
    getSample().then((s) => setAiOk(!!s));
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
      setItems(x.items);
      setInvoiceNo(x.invoiceNo ?? '');
      setSellerTaxId(x.sellerTaxId ?? '');
      if (x.source === 'csv') repo.sameMerchantExpenses(shortMerchant(x.merchant), x.category).then((a) => setSameCount(a.length));
      setLoaded(true);
    });
  }, [id]);

  // 自動判斷分類：使用者沒自己點過分類時，依店家與品項即時套規則
  useEffect(() => {
    if (catTouched || catSource === 'ai' || catSource === 'scan') return;
    if (!merchant.trim() && !items.length && !note.trim()) return;
    repo.listRules().then((rules) => {
      setCategory(categorize(merchant, [...items, ...(note ? [{ name: note, subtotal: 0 }] : [])], rules));
      setCatSource('rule');
    });
  }, [merchant, items, note, catTouched, catSource]);

  // 規則判斷不出來（其他）時，停止輸入 0.8 秒後請 Claude 判斷
  useEffect(() => {
    if (catTouched || category !== '其他' || !merchant.trim() || !aiOk || catSource === 'scan') return;
    const seq = ++aiSeq.current;
    const t = setTimeout(async () => {
      setBusy('Claude 判斷分類中…');
      const c = await aiCategory(merchant, items.map((i) => i.name), note);
      if (seq !== aiSeq.current) return;
      setBusy(null);
      if (c && !catTouched) {
        setCategory(c);
        setCatSource('ai');
      }
    }, 800);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [merchant, note, category, aiOk, catTouched]);

  const pickCategory = (c: string) => {
    setCategory(c);
    setCatTouched(true);
  };

  /** 套用電子發票 QR 內容；回傳 { ok, name }（ok=false 代表重複，已提示） */
  const applyQr = async (qr: EinvoiceQr) => {
    if (await repo.findByInvoiceNo(qr.invoiceNo)) {
      toast(`發票 ${qr.invoiceNo} 已經記過了`);
      return { ok: false, name: '' };
    }
    setInvoiceNo(qr.invoiceNo);
    setDate(qr.date);
    setAmount(String(qr.totalAmount));
    setSellerTaxId(qr.sellerId);
    setBuyerId(qr.buyerId);
    if (qr.buyerId) setReimbursed(true);
    setItems(qr.items.map((i) => ({ name: i.name, subtotal: i.subtotal })));
    const name = (await repo.merchantByTaxId(qr.sellerId)) ?? '';
    if (name) setMerchant(name);
    return { ok: true, name };
  };

  const onLiveResult = async (left: string, right: string) => {
    setScanning(false);
    const qr = parseEinvoiceQr(left, right);
    if (!qr) return toast('讀不到發票內容，請再試一次');
    const r = await applyQr(qr);
    if (!r.ok) return;
    toast(r.name ? '已讀取電子發票，請確認後儲存' : '已讀取電子發票，第一次遇到這家店，請輸入店名');
    if (!r.name) setTimeout(() => merchantRef.current?.focus(), 100);
  };

  const onPhoto = async (file?: File) => {
    if (!file) return;
    setBusy('讀取 QR Code…');
    try {
      const codes = await readQrCodes(file);
      const left = codes.find(isLeftQr);
      const right = codes.find((c) => c.startsWith('**')) ?? '';
      const qr = left ? parseEinvoiceQr(left, right) : null;
      let filled = false;
      let name = '';
      if (qr) {
        const r = await applyQr(qr);
        if (!r.ok) {
          setBusy(null);
          return;
        }
        name = r.name;
        filled = true;
      }
      // 傳統發票、收據，或 QR 沒有店名時，請 Claude 看照片
      if ((!qr || !name) && aiOk) {
        setBusy(qr ? 'Claude 讀取店名中…' : '沒有找到電子發票 QR，請 Claude 辨識照片中…');
        const r = await aiReadReceipt(await shrinkForAi(file), today());
        if (r) {
          if (r.merchant && !name) setMerchant(r.merchant);
          if (!qr) {
            if (r.date && /^\d{4}-\d{2}-\d{2}$/.test(r.date)) setDate(r.date);
            if (r.amount && r.amount > 0) setAmount(String(Math.round(r.amount)));
            if (r.invoiceNo && /^[A-Z]{2}\d{8}$/.test(r.invoiceNo)) {
              if (await repo.findByInvoiceNo(r.invoiceNo)) {
                setBusy(null);
                toast(`發票 ${r.invoiceNo} 已經記過了`);
                return;
              }
              setInvoiceNo(r.invoiceNo);
            }
            if (r.items?.length) setItems(r.items.filter((i) => i.name).map((i) => ({ name: i.name, subtotal: Number(i.subtotal) || 0 })));
            if (r.sellerTaxId && /^\d{8}$/.test(r.sellerTaxId)) setSellerTaxId(r.sellerTaxId);
            if (r.buyerTaxId && /^\d{8}$/.test(r.buyerTaxId)) {
              setBuyerId(r.buyerTaxId);
              setReimbursed(true);
            }
          }
          if (r.category && (CATEGORIES as readonly string[]).includes(r.category) && !catTouched) {
            setCategory(r.category);
            setCatSource('scan');
          }
          filled = true;
        }
      }
      setBusy(null);
      if (!filled) toast(aiOk ? '辨識不出內容，請手動輸入' : '找不到電子發票 QR Code，請拍清楚左下角的 QR，或手動輸入');
      else toast(qr ? '已讀取電子發票，請確認後儲存' : '已辨識，請確認金額後儲存');
    } catch (err) {
      setBusy(null);
      toast('照片讀取失敗：' + (err as Error).message);
    }
  };

  const isCsv = e?.source === 'csv';
  const keyword = shortMerchant(merchant);

  const save = async () => {
    const A = toNum(amount);
    if (!isCsv) {
      if (!Number.isFinite(A) || A <= 0) return toast('請輸入金額');
      if (!merchant.trim()) return toast('請輸入店家或用途');
      if (!id && invoiceNo && (await repo.findByInvoiceNo(invoiceNo))) return toast(`發票 ${invoiceNo} 已經記過了`);
    }
    if (isCsv && e && category !== e.category && applyAll) {
      const n = await repo.setMerchantCategory(keyword, category, e.category);
      await repo.saveExpense({ ...e, category, note: note.trim() || undefined, reimbursed: reimbursed || undefined });
      bump();
      toast(`已把「${keyword}」的 ${n} 張發票改成 ${category}，之後匯入也會套用`);
      pop();
      return;
    }
    // 新增時分類全部自動判斷：規則 → 判斷不出來再問 Claude
    let finalCat = category;
    if (!id && !catTouched) {
      if (catSource !== 'ai' && catSource !== 'scan') {
        const rules = await repo.listRules();
        finalCat = categorize(merchant, [...items, ...(note ? [{ name: note, subtotal: 0 }] : [])], rules);
      }
      if (finalCat === '其他' && aiOk) finalCat = (await aiCategory(merchant, items.map((i) => i.name), note)) ?? '其他';
    }
    window.dispatchEvent(new CustomEvent('tp:month', { detail: date.slice(0, 7) }));
    await repo.saveExpense({
      ...(e ?? { status: '開立', source: 'manual' as const }),
      id,
      date,
      amount: A,
      merchant: merchant.trim(),
      category: finalCat,
      items,
      invoiceNo: invoiceNo || e?.invoiceNo || undefined,
      sellerTaxId: sellerTaxId || e?.sellerTaxId || undefined,
      note: note.trim() || undefined,
      reimbursed: reimbursed || undefined,
    });
    bump();
    toast(reimbursed ? `已儲存・${finalCat}・標記為報帳，不算進花費` : `已儲存・分類：${finalCat}`);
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
      <PageHeader title={id ? (isCsv ? '發票明細' : '消費紀錄') : '記一筆'} right={id && <button className="icon-btn" onClick={remove} aria-label="刪除">🗑</button>} />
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
            {!id && (
              <>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  hidden
                  aria-label="選擇發票照片"
                  onChange={(ev) => {
                    onPhoto(ev.target.files?.[0]);
                    ev.target.value = '';
                  }}
                />
                <div className={camOk ? 'scan-row' : ''}>
                  {camOk && (
                    <button className="scan-btn" onClick={() => setScanning(true)} disabled={!!busy && busy !== 'Claude 判斷分類中…'}>
                      <span aria-hidden>⌗</span>
                      <span>
                        <strong>即時掃描 QR</strong>
                        <small>電子發票對準就讀</small>
                      </span>
                    </button>
                  )}
                  <button className={camOk ? 'scan-btn secondary' : 'scan-btn'} onClick={() => fileRef.current?.click()} disabled={!!busy && busy !== 'Claude 判斷分類中…'}>
                    <span aria-hidden>📷</span>
                    <span>
                      <strong>{camOk ? '拍照／選照片' : '拍發票／收據自動填入'}</strong>
                      <small>{aiOk ? '傳統發票、收據由 Claude 辨識' : '讀取照片中的電子發票 QR'}</small>
                    </span>
                  </button>
                </div>
                {busy && busy !== 'Claude 判斷分類中…' && <p className="busy" role="status">{busy}</p>}
              </>
            )}
            <div className="two">
              <Field label="金額">
                <NumInput value={amount} onChange={setAmount} placeholder="元" ariaLabel="金額" />
              </Field>
              <Field label="日期">
                <input className="input" type="date" value={date} onChange={(ev) => setDate(ev.target.value)} />
              </Field>
            </div>
            <Field label="店家 / 用途">
              <input
                ref={merchantRef}
                className="input"
                value={merchant}
                onChange={(ev) => {
                  setMerchant(ev.target.value);
                  if (catSource === 'ai') setCatSource(null);
                }}
                placeholder="例如：早餐店、紅包"
              />
            </Field>
            {(invoiceNo || items.length > 0) && (
              <section className="card inset">
                {invoiceNo && <div className="kv"><span>發票號碼</span><strong>{invoiceNo}</strong></div>}
                {sellerTaxId && <div className="kv"><span>賣方統編</span><strong>{sellerTaxId}</strong></div>}
                {buyerId && <div className="kv"><span>買方統編</span><strong>{buyerId}（已設為報帳）</strong></div>}
                {items.length > 0 && (
                  <ul className="inv-items">
                    {items.map((i, k) => (
                      <li key={k}>
                        <span>{i.name}</span>
                        <span>{money(i.subtotal)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}
          </>
        )}
        {/* 新增時不顯示分類，全部自動判斷；已存的紀錄才可修正分類 */}
        {id && (
          <Field group label="分類" hint="判斷錯了可以點選修正">
            <Chips name="分類" value={category} onChange={pickCategory} options={CATEGORIES.map((c) => ({ value: c, label: c }))} />
          </Field>
        )}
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
      {scanning && (
        <LiveScanner
          onResult={onLiveResult}
          onClose={(err) => {
            setScanning(false);
            if (err) toast(err);
          }}
        />
      )}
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
