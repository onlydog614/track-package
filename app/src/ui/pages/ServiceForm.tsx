import { useEffect, useState } from 'react';
import * as repo from '../../db/repo';
import type { ServiceItem, ServiceItemKind, ServiceRecord } from '../../db/types';
import { fmtDate, money, nowTime, num, today } from '../../domain/dates';
import { useStore } from '../store';
import { Chips, Field, NumInput, PageHeader, SaveBar, toNum } from '../components/ui';

/** 預設品項名稱（依使用者習慣，見 docs/usage/habits.md） */
const CAR_ITEMS = ['機油', '機油芯', '空氣濾芯', '冷氣濾芯', '汽油濾芯', '汽油精', '齒輪油', '煞車油', '冷卻水', '火星塞', '輪胎', '電瓶', '皮帶', '雨刷', '工資'];
const SCOOTER_ITEMS = ['機油', '齒輪油', '空氣濾芯', '煞車油', '火星塞', '輪胎', '電瓶', '皮帶', '普利珠', '煞車皮', '工資'];
const PAYMENTS = ['現金', '信用卡', '轉帳', '其他'];

export function guessKind(name: string): ServiceItemKind {
  if (/工資|工錢|檢查|施工/.test(name)) return 'labor';
  if (/油|水|精|液/.test(name) && !/芯|濾/.test(name)) return 'fluid';
  if (!name) return 'other';
  return 'part';
}
const KIND_ICON: Record<ServiceItemKind, string> = { part: '⚙️', fluid: '🛢️', labor: '🧰', other: '📦' };

interface ItemDraft {
  name: string;
  spec: string;
  price: string;
}
const emptyItem = (): ItemDraft => ({ name: '', spec: '', price: '' });

/** 縮小照片，避免資料庫太大 */
async function resizeImage(file: File, max = 1280): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = url;
    });
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * scale);
    c.height = Math.round(img.height * scale);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.8);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function ServiceForm({ vehicleId, id }: { vehicleId: string; id?: string }) {
  const { pop, bump, toast, confirm } = useStore();
  const [date, setDate] = useState(today());
  const [time, setTime] = useState(nowTime());
  const [odo, setOdo] = useState('');
  const [title, setTitle] = useState('');
  const [shop, setShop] = useState('');
  const [payment, setPayment] = useState<string>('現金');
  const [items, setItems] = useState<ItemDraft[]>([emptyItem()]);
  const [totalOverride, setTotalOverride] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [names, setNames] = useState<string[]>(CAR_ITEMS);
  const [shops, setShops] = useState<string[]>([]);
  const [prev, setPrev] = useState<ServiceRecord>();
  const [lastOdo, setLastOdo] = useState<number>();
  const [hist, setHist] = useState<Record<string, { price: number; date: string; shop: string }>>({});
  const [viewPhoto, setViewPhoto] = useState<string>();
  const [loaded, setLoaded] = useState(!id);

  useEffect(() => {
    (async () => {
      const v = await repo.getVehicle(vehicleId);
      const all = await repo.listServices(vehicleId);
      const known = await repo.knownItemNames();
      const base = v?.type === 'scooter' ? SCOOTER_ITEMS : CAR_ITEMS;
      setNames([...new Set([...base, ...known])]);
      setShops([...new Set(all.map((s) => s.shop).filter(Boolean) as string[])]);
      const sorted = [...all].sort((a, b) => b.date.localeCompare(a.date));
      if (id) {
        const s = all.find((x) => x.id === id);
        if (!s) return;
        setDate(s.date);
        setTime(s.time ?? '');
        setOdo(String(s.odometer));
        setTitle(s.title ?? '');
        setShop(s.shop ?? '');
        setPayment(s.payment ?? '現金');
        setItems(s.items.length ? s.items.map((i) => ({ name: i.name, spec: i.spec ?? '', price: String(i.price) })) : [emptyItem()]);
        const sum = s.items.reduce((a, i) => a + i.price, 0);
        setTotalOverride(sum === s.total ? '' : String(s.total));
        setPhotos(s.photos);
        setNote(s.note ?? '');
        setLoaded(true);
      } else {
        setPrev(sorted[0]);
        if (v) setLastOdo(await repo.currentOdometer(v));
      }
    })();
  }, [vehicleId, id]);

  const lookupHistory = async (name: string) => {
    if (!name || hist[name]) return;
    const h = await repo.itemPriceHistory(name, vehicleId);
    if (h[0]) setHist((p) => ({ ...p, [name]: { price: h[0].price, date: h[0].date, shop: h[0].shop } }));
  };

  const sum = items.reduce((a, i) => a + (Number.isFinite(toNum(i.price)) ? toNum(i.price) : 0), 0);
  const total = totalOverride !== '' ? toNum(totalOverride) : sum;
  const mismatch = totalOverride !== '' && sum > 0 && toNum(totalOverride) !== sum;

  const setItem = (i: number, patch: Partial<ItemDraft>) => setItems((arr) => arr.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  const copyPrev = () => {
    if (!prev) return;
    setTitle(prev.title ?? '');
    setShop(prev.shop ?? '');
    setPayment(prev.payment ?? '現金');
    setItems(prev.items.map((i) => ({ name: i.name, spec: i.spec ?? '', price: String(i.price) })));
    setTotalOverride('');
    toast('已複製上一張工單的品項，記得改里程與金額');
  };

  const addPhotos = async (files: FileList | null) => {
    if (!files) return;
    const out: string[] = [];
    for (const f of Array.from(files)) {
      try {
        out.push(await resizeImage(f));
      } catch {
        toast('有照片無法讀取');
      }
    }
    setPhotos((p) => [...p, ...out]);
  };

  const save = async () => {
    const O = toNum(odo);
    if (!Number.isFinite(O)) return toast('請輸入里程');
    if (!id && lastOdo && O < lastOdo && !(await confirm(`里程 ${num(O)} 比目前 ${num(lastOdo)} 少，確定要儲存嗎？`))) return;
    const clean: ServiceItem[] = items
      .filter((i) => i.name.trim() || i.price)
      .map((i) => ({
        name: i.name.trim() || '其他',
        kind: guessKind(i.name.trim()),
        spec: i.spec.trim() || undefined,
        price: Number.isFinite(toNum(i.price)) ? toNum(i.price) : 0,
      }));
    if (!clean.length && !(total > 0)) return toast('請至少輸入一個品項或總額');
    if (!Number.isFinite(total)) return toast('總額格式不正確');
    await repo.saveService({
      id,
      vehicleId,
      date,
      time: time || undefined,
      odometer: O,
      title: title.trim() || undefined,
      shop: shop.trim() || undefined,
      total,
      payment,
      items: clean,
      photos,
      note: note.trim() || undefined,
    });
    bump();
    toast('已儲存工單');
    pop();
  };

  const remove = async () => {
    if (!id || !(await confirm('刪除這張工單？', { okText: '刪除', danger: true }))) return;
    await repo.deleteService(id);
    bump();
    toast('已刪除');
    pop();
  };

  if (!loaded) return null;
  return (
    <div className="page">
      <PageHeader title={id ? '保養工單' : '記保養維修'} right={id && <button className="icon-btn" onClick={remove} aria-label="刪除">🗑</button>} />
      <div className="form">
        {!id && prev && (
          <button className="btn ghost" onClick={copyPrev}>
            ⧉ 複製上一張（{fmtDate(prev.date)} {prev.title || prev.shop || ''}）
          </button>
        )}
        <div className="two">
          <Field label="日期">
            <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="時間">
            <input className="input" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </Field>
        </div>
        <Field label="里程（公里）" hint={lastOdo ? `目前約 ${num(lastOdo)}` : undefined}>
          <NumInput value={odo} onChange={setOdo} placeholder={lastOdo ? String(lastOdo) : '目前里程'} ariaLabel="里程" />
        </Field>
        <div className="two">
          <Field label="店家">
            <input className="input" list="shops" value={shop} onChange={(e) => setShop(e.target.value)} placeholder="例如：鑫源" />
            <datalist id="shops">
              {shops.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </Field>
          <Field label="標題（選填）">
            <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="基本保養" />
          </Field>
        </div>

        <h3 className="form-section">零件 / 保養項目</h3>
        <datalist id="item-names">
          {names.map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
        <ul className="items">
          {items.map((it, i) => (
            <li key={i} className="item-row">
              <span className="item-icon" aria-hidden>
                {KIND_ICON[guessKind(it.name)]}
              </span>
              <div className="item-fields">
                <input
                  className="input"
                  list="item-names"
                  aria-label={`品項 ${i + 1} 名稱`}
                  placeholder="品項，例如 機油"
                  value={it.name}
                  onChange={(e) => setItem(i, { name: e.target.value })}
                  onBlur={() => lookupHistory(it.name.trim())}
                />
                <div className="item-sub">
                  <input className="input" aria-label={`品項 ${i + 1} 規格`} placeholder="品牌/規格" value={it.spec} onChange={(e) => setItem(i, { spec: e.target.value })} />
                  <NumInput value={it.price} onChange={(p) => setItem(i, { price: p })} placeholder="$ 金額" ariaLabel={`品項 ${i + 1} 金額`} />
                </div>
                {hist[it.name.trim()] && (
                  <small className="field-hint">
                    上次 {money(hist[it.name.trim()].price)}（{[fmtDate(hist[it.name.trim()].date), hist[it.name.trim()].shop].filter(Boolean).join(' ')}）
                  </small>
                )}
              </div>
              <button
                className="icon-btn"
                aria-label={`刪除品項 ${i + 1}`}
                onClick={() => setItems((arr) => (arr.length > 1 ? arr.filter((_, j) => j !== i) : [emptyItem()]))}
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
        <button className="btn ghost" onClick={() => setItems((a) => [...a, emptyItem()])}>
          ＋ 新增項目
        </button>

        <div className="total-row">
          <span>總額</span>
          <NumInput value={totalOverride !== '' ? totalOverride : sum ? String(sum) : ''} onChange={(v) => setTotalOverride(v === String(sum) ? '' : v)} placeholder="自動加總" ariaLabel="總額" />
        </div>
        {mismatch && (
          <p className="field-hint">
            品項加總 {money(sum)}，與總額不同 <button className="link" onClick={() => setTotalOverride('')}>改回加總</button>
          </p>
        )}
        <Field group label="付款方式">
          <Chips name="付款方式" value={payment} onChange={setPayment} options={PAYMENTS.map((p) => ({ value: p, label: p }))} />
        </Field>

        <h3 className="form-section">工單照片</h3>
        <div className="photos">
          {photos.map((p, i) => (
            <div key={i} className="photo">
              <img src={p} alt={`工單照片 ${i + 1}`} onClick={() => setViewPhoto(p)} />
              <button className="photo-del" aria-label={`刪除照片 ${i + 1}`} onClick={() => setPhotos((arr) => arr.filter((_, j) => j !== i))}>
                ✕
              </button>
            </div>
          ))}
          <label className="photo add">
            <input type="file" accept="image/*" multiple onChange={(e) => { addPhotos(e.target.files); e.target.value = ''; }} hidden />
            📷<span>加照片</span>
          </label>
        </div>
        <Field label="備註（選填）">
          <textarea className="input" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
      <SaveBar onSave={save} label={`儲存${total > 0 ? `・${money(total)}` : ''}`} />
      {viewPhoto && (
        <div className="modal-bg" onClick={() => setViewPhoto(undefined)}>
          <img className="photo-full" src={viewPhoto} alt="工單照片" />
        </div>
      )}
    </div>
  );
}
