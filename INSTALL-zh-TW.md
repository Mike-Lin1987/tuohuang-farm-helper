# 安裝拓荒之地刷圖助手 v0.3.00

Chrome 和更新器顯示的 **0.3.0** 就是 v0.3.00。

**使用前請留意帳號風險。** 開發者在 [2026 年 12 月 20 日的官方公告](https://discord.com/channels/1558863007164010648/1574271757592952924/1583878234007666749) 表明輔助掛機會遭封號。請只在獲准的環境中測試。

## 先選安裝方式

| 你的情況 | 使用方式 |
| --- | --- |
| 首次安裝，或想自行更新 | 下載 [Chrome 擴充功能 ZIP](https://github.com/Mike-Lin1987/tuohuang-farm-helper/releases/download/v0.3.0/tuohuang-farm-helper-v0.3.0.zip)。 |
| Windows 10／11，想讓電腦自動更新 | 下載 [Windows 安裝包](https://github.com/Mike-Lin1987/tuohuang-farm-helper/releases/download/v0.3.0/tuohuang-farm-helper-windows-v0.3.0.zip)，內含擴充功能、更新器及繁中說明。 |
| Windows 已啟用更新器 | 確認 Chrome 載入下方的更新器管理路徑，等更新器下載後關閉所有 Chrome 程序。無須重裝。 |

[正式發布頁](https://github.com/Mike-Lin1987/tuohuang-farm-helper/releases/tag/v0.3.0) · [在 GitHub 閱讀本說明](https://github.com/Mike-Lin1987/tuohuang-farm-helper/blob/v0.3.0/INSTALL-zh-TW.md)

## 手動安裝或更新 Chrome 擴充功能

1. 等這場結束，回到營地後按 **F8** 停止助手。將擴充功能 ZIP 完整解壓到空資料夾。
2. 在 Chrome 開啟 `chrome://extensions`，打開「開發人員模式」。
3. 首次安裝請按「載入未封裝項目」，選擇包含 `manifest.json` 的內層資料夾。日後請保留這個資料夾。
4. 更新既有版本時，將解壓後與 `manifest.json` 同層的 **8 個檔案**全部複製到原先載入的資料夾，覆蓋同名檔案。請一併更新 `commission.js`。回到擴充功能頁，按助手的「重新載入」。
5. 確認版本為 **0.3.0**，再重新整理遊戲分頁。如果面板出現兩次，請停用重複載入的舊助手。

助手內「職業、技能與關卡」底部的「檢查並下載更新」只會下載手動安裝 ZIP。下載後仍須執行步驟 4、5。

## Windows 10／11 自動更新

### 首次安裝

1. 將整份 Windows 安裝包解壓到固定位置，確認同時看到 `chrome-extension` 和 `updater`。保留解壓目錄供日後查詢狀態或停用排程。
2. 關閉 Chrome 後，雙擊 `updater\Enable-Updates.cmd`。安裝程式會為目前的 Windows 帳戶建立 `TuohuangFarmHelperUpdate` 排程並顯示安裝路徑。若出現指令碼封鎖提示，請核對下載來源並參閱同包的 `README.md`。
3. 開啟 Chrome，前往 `chrome://extensions`，啟用「開發人員模式」。按「載入未封裝項目」，選擇安裝程式顯示的路徑，預設為 `%LOCALAPPDATA%\TuohuangFarmHelper\extension`。
4. 停用先前手動載入的舊副本。要取消排程，可執行 `updater\Disable-Updates.cmd`。

### 已啟用排程

更新器每 3 小時檢查 GitHub 最新正式版。下載並核對 SHA-256 後，若 Chrome 還在執行，更新器會暫存新版，每分鐘檢查一次能否套用。請先回到營地並儲存其他分頁的工作，再完全關閉 Chrome，包含背景程序。

想立即檢查更新，請在解壓後的 Windows 安裝包目錄開啟 PowerShell，執行第一行。待 Chrome 完全關閉並套用更新後，執行第二行確認已是 0.3.0，再開啟 Chrome。

```powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\updater\Update-Tuohuang.ps1 -Action Check
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\updater\Update-Tuohuang.ps1 -Action Status
```

若版本仍未更新，先確認 Chrome 載入的是更新器管理的資料夾。更新器只會更新這個目錄中的擴充功能。

## 更新後的進場倍率

一般地圖及 Reboot 目標為 1.6 倍，單人普通龍王與皮卡啾自動戰鬥為 2.4 倍。畫面受限時以遊戲實際可用倍率為準。要自己調倍率，按遊戲小地圖的加減鍵即可。若已手動接管，本場不會自動調回。

## 更新後請先核對委託和賣裝

展開「職業、技能與關卡」，先確認職業、技能、關卡、難度、走位及「出售品階上限」。請一併確認下方的 **檢查拓荒委託** 是否符合你的需求。

| 設定 | 每場結束後 |
| --- | --- |
| 一般刷圖，關閉委託 | 結算右側賣本場可售裝備。有下一場就等 10 秒再按「再打一場」，最後一場回營。選金色以下時可能出售本場可賣的金色 R 戒。 |
| 刷 Reboot 戒指，關閉委託 | 回營核對並鎖定可辨識的背包 R 戒，再到摩根出售背包裝備。 |
| 開啟委託 | 每場先回營檢查九格，交付後依設定鎖戒，再到摩根一鍵賣。關店並確認到營地後，有下一場才等 10 秒出發。 |

**請先鎖好想保留的裝備。** 委託會消耗符合條件的未鎖綠、藍、紫裝，同名候選優先最低品階。即使出售上限選藍色，也可能交紫裝。摩根會依上限出售整個裝備背包內符合條件的裝備，包含先前持有和帶詞條的裝備。刷戒模式一律核對並鎖戒。一般刷圖勾選委託且出售上限為紫或金時，也會先鎖可辨識的 R 戒。紅裝不會自動上交或出售。

- 開啟委託板後至少觀察 8 秒，可先交付已確認的物品。每次都會等待同格「再點一次」和完成標記。若頁面有錯誤、上交不明或鎖戒未確認，助手會停止販售。
- 遊戲只顯示一件候選時，可能無法區分同名、同圖、同品階的不同裝備。若資料超過 8 秒仍未更新且沒有載入提示，仍可能漏交並賣掉委託品。
- 按 F8 可停止。中斷後請先自行檢查委託與背包，再回營按「開始」。待核對記號只限同一分頁，另開分頁或清除網站資料時請重新核對。
- 組隊或選擇「三王自動選卡」時由玩家走位。單人普通龍王及皮卡啾可使用各自的自動戰鬥模式。特殊副本的獎勵及結算由玩家自行處理。

更多職業、技能與路線設定請參閱 [操作說明](https://github.com/Mike-Lin1987/tuohuang-farm-helper/blob/v0.3.0/README.md)。
