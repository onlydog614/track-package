# 資料模型

```
Vehicle 1 ──< FuelLog
        1 ──< ServiceRecord 1 ──< ServiceItem

Expense (發票/消費) ──< Category        ← 獨立，不與車輛資料連結
```

## Vehicle 車輛
| 欄位 | 型別 | 說明 |
|---|---|---|
| id | string | |
| name | string | 暱稱，如「小白」 |
| type | `car` \| `scooter` | 決定預設保養項目 |
| plate | string? | 車牌 |
| fuelType | `92` \| `95` \| `98` \| `diesel` \| `ev` | |
| initialOdometer | number | 開始記錄時的里程 |

## FuelLog 加油
| 欄位 | 型別 | 說明 |
|---|---|---|
| id, vehicleId | string | |
| date | date | |
| odometer | number | 公里 |
| liters | number | |
| pricePerLiter | number | |
| total | number | 預設 = liters × pricePerLiter，可改 |
| isFull | boolean | 是否加滿 |
| station | string? | |
| payment | string? | 付款方式備註（中油 Pay、現金、信用卡），僅記錄用 |

## ServiceRecord 保養工單
| 欄位 | 型別 | 說明 |
|---|---|---|
| id, vehicleId | string | |
| date | date | |
| odometer | number | |
| shop | string | 店家 |
| total | number | |
| photos | blob[] | 工單照片 |
| note | string? | |

## ServiceItem 工單品項
| 欄位 | 型別 | 說明 |
|---|---|---|
| name | string | 正規化名稱，如「機油」「齒輪油」「工資」 |
| spec | string? | 規格，如「5W-30 1L」 |
| qty | number | |
| unitPrice | number | |

## Expense 消費
| 欄位 | 型別 | 說明 |
|---|---|---|
| id | string | |
| date | date | |
| amount | number | |
| merchant | string | |
| invoiceNo | string? | 發票號碼（去重用） |
| carrier | string? | 載具名稱（手機條碼、全聯福利卡…） |
| sellerTaxId | string? | 商店統編 |
| status | string | 開立 / 作廢 / 折讓 |
| items | {name, subtotal}[] | 發票明細；僅供查詢，金額以 amount 為準 |
| categoryId | string | |
| source | `csv` \| `manual` \| `qr` | |

## 計算公式

- **油耗（滿油法）**：兩次「加滿」之間
  `km/L = (本次加滿里程 − 上次加滿里程) ÷ (期間所有加油公升數總和，含本次、不含上次)`
- **每公里油費** = 期間油費總和 ÷ 期間里程
- **加油週期** = 相鄰兩筆的天數差、里程差
- **發票月花費** = 該月 Expense（狀態「開立」）總和
- **汽機車月費用** = 該月 FuelLog.total + ServiceRecord.total（各車分開、可合計）
- 兩者**不相加**：加油/保養若有開發票，會同時出現在兩本帳，這是刻意設計
