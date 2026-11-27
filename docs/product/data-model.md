# 資料模型

```
Vehicle 1 ──< FuelLog
        1 ──< ServiceRecord 1 ──< ServiceItem
Expense (發票/消費) ── 可選連結 ──> FuelLog 或 ServiceRecord
Category 1 ──< Expense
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
| expenseId | string? | 連結的發票 |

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
| expenseId | string? | 連結的發票 |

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
| categoryId | string | |
| source | `csv` \| `manual` \| `qr` | |
| linkedType / linkedId | ? | 連結到加油或工單 |

## 計算公式

- **油耗（滿油法）**：兩次「加滿」之間
  `km/L = (本次加滿里程 − 上次加滿里程) ÷ (期間所有加油公升數總和，含本次、不含上次)`
- **每公里油費** = 期間油費總和 ÷ 期間里程
- **加油週期** = 相鄰兩筆的天數差、里程差
- **月花費** = 該月 Expense 總和 + 未連結發票的 FuelLog/ServiceRecord 金額（已連結者只算 Expense 那筆）
