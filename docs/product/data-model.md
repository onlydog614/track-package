# 資料模型

```
Vehicle 1 ──< FuelLog
        1 ──< ServiceRecord 1 ──< ServiceItem
        1 ──< VehicleExpense


Expense (發票/消費) ──< Category        ← 獨立，不與車輛資料連結
```

## Vehicle 車輛
| 欄位 | 型別 | 說明 |
|---|---|---|
| id | string | |
| name | string | 暱稱，如「小白」 |
| type | `car` \| `scooter` | 決定預設保養項目 |
| plate | string? | 車牌 |
| vin | string? | 車身號碼（現用 App 以 VIN 當車輛標題） |
| fuelType | `92` \| `95` \| `98` \| `diesel` \| `ev` | |
| brand / model | string? | 廠牌、車型 |
| manualOdometer | number? | 手動輸入的目前里程 |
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
| missedPrevious | boolean? | 上次加油忘記記錄：這段不算油耗，從這筆重新起算（參考愛車99） |
| station | string? | |
| payment | string? | 付款方式備註（中油 Pay、現金、信用卡），僅記錄用 |

## ServiceRecord 保養工單
| 欄位 | 型別 | 說明 |
|---|---|---|
| id, vehicleId | string | |
| date | datetime | 日期＋時間 |
| odometer | number | 公里 |
| title | string? | 做了什麼，如「基本保養」「鼓風機更換」 |
| shop | string? | 店家，如「鑫源」（列表優先顯示 title，沒有則 shop） |
| total | number | 預設 = 品項金額加總，可手改 |
| payment | string? | 現金 / 信用卡 / 轉帳 |
| photos | blob[] | 工單照片 |
| note | string? | |

## ServiceItem 工單品項
| 欄位 | 型別 | 說明 |
|---|---|---|
| name | string | 固定名稱，如「機油」「機油芯」「工資」（清單見 usage/habits.md） |
| kind | `part` \| `fluid` \| `labor` \| `other` | 零件 / 油液 / 工資 / 其他，決定圖示 |
| spec | string? | 品牌或規格，如「正廠」「Bosch」「5W-30」 |
| price | number | **該行金額**（現用 App 只記一行一個金額） |
| qty | number? | 選填，預設 1；有填才算單價 = price ÷ qty |

## VehicleExpense 其他車輛費用
| 欄位 | 型別 | 說明 |
|---|---|---|
| id, vehicleId | string | |
| date | date | |
| type | `insurance` \| `tax` \| `parking` \| `wash` \| `other` | 保險、稅金、停車、洗車、其他 |
| amount | number | |
| note | string? | |

## 提醒（v0.1 直接存在 Vehicle 上）
| 欄位 | 型別 | 說明 |
|---|---|---|
| insuranceDue | date? | 保險到期日 → 顯示「剩 N 天 / 逾期 N 天」 |
| inspectionDue | date? | 驗車日期 |
| serviceDueOdometer | number? | 下次保養里程 → 「剩 N km / 超過 N km」 |
| serviceDueDate | date? | 下次保養日期（與里程取較急者） |

30 天內／500 km 內顯示黃色，逾期顯示紅色。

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
| reimbursed | boolean? | 報帳（打統編等），不計入月花費；重新匯入會保留 |
| seenInItems | boolean? | 出現在發票存摺匯出檔；該月有此標記、但某張發票沒有 → 列為「可能是報帳」 |
| reimbReviewed | boolean? | 使用者已確認過（是/不是報帳），不再提示 |
| items | {name, subtotal}[] | 發票明細；僅供查詢，金額以 amount 為準 |
| categoryId | string | |
| source | `csv` \| `manual` \| `qr` | |

## 計算公式

- **油耗（滿油法）**：兩次「加滿」之間
  `km/L = (本次加滿里程 − 上次加滿里程) ÷ (期間所有加油公升數總和，含本次、不含上次)`
- **每公里油費** = 期間油費總和 ÷ 期間里程
- **加油週期** = 相鄰兩筆的天數差、里程差
- **加油量**（某期間）= 該期間 FuelLog.liters 總和（實際加進去的）
- **用油量**（某期間）= 該期間行駛里程 ÷ 該期間平均油耗（實際消耗的）
- **每月最佳/最差/平均油耗** = 該月各段滿油區間油耗的最大/最小/加權平均（平均 = 總里程 ÷ 總公升）
- **目前里程** = max(最新紀錄里程, 手動輸入里程)
- **發票月花費** = 該月 Expense（狀態「開立」）總和
- **汽機車月費用** = 該月 FuelLog.total + ServiceRecord.total + VehicleExpense.amount（各車分開、可合計）
- 兩者**不相加**：加油/保養若有開發票，會同時出現在兩本帳，這是刻意設計
