# 安裝拓荒之地刷圖助手 v0.2.51

[遊戲用戶端](https://tuohuang.app/game/gd88e6a0/e-FAXM4J66.js)明列注入腳本違反使用條款。此助手會在遊戲頁面載入腳本，請只在獲准的環境測試。

請在 [v0.2.51 正式發布頁](https://github.com/Mike-Lin1987/tuohuang-farm-helper/releases/tag/v0.2.51) 的 Assets 下載所需檔案。

- Windows 安裝包為 [tuohuang-farm-helper-windows-v0.2.51.zip](https://github.com/Mike-Lin1987/tuohuang-farm-helper/releases/download/v0.2.51/tuohuang-farm-helper-windows-v0.2.51.zip)，內含擴充功能及 Windows 更新器。
- 手動安裝或更新請使用 [tuohuang-farm-helper-v0.2.51.zip](https://github.com/Mike-Lin1987/tuohuang-farm-helper/releases/download/v0.2.51/tuohuang-farm-helper-v0.2.51.zip)。

## Windows 10／11 電腦已啟用自動更新

更新器每 3 小時檢查 GitHub 正式版，下載後會核對 SHA-256。等本場結束，關閉所有 Chrome 視窗及背景程序。排程每分鐘檢查一次能否套用已下載的版本。如要立刻檢查，可在解壓後的 Windows 安裝包目錄開啟 PowerShell，執行下列第一行。關閉 Chrome 後，用第二行確認版本已變成 0.2.51，再重開 Chrome。

```powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\updater\Update-Tuohuang.ps1 -Action Check
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\updater\Update-Tuohuang.ps1 -Action Status
```

## Windows 10／11 首次安裝並啟用自動更新

1. 解壓縮整份 Windows 安裝 ZIP，確認同時看到 `chrome-extension` 和 `updater` 資料夾。
2. 雙擊 `updater\Enable-Updates.cmd`。它會在目前 Windows 帳戶建立 `TuohuangFarmHelperUpdate` 排程，並顯示擴充功能安裝路徑。如果 Windows 封鎖指令碼，請參閱同包的 `README.md`。
3. 在 Chrome 開啟 `chrome://extensions`，啟用「開發人員模式」，按「載入未封裝項目」，選取 `%LOCALAPPDATA%\TuohuangFarmHelper\extension`。如果這台電腦已載入另一份刷圖助手，請停用舊的那份。
4. 回到遊戲營地後重新整理分頁。日後要停用更新排程，可雙擊 `updater\Disable-Updates.cmd`。

## 手動安裝或更新 Chrome 擴充功能

1. 從發布頁下載擴充功能 ZIP。已有助手也可展開「職業、技能與關卡」，在「補充技能清單」下方按「檢查並下載更新」。
2. 首次安裝時，解壓縮 ZIP 後，在 `chrome://extensions` 啟用「開發人員模式」，按「載入未封裝項目」，選取解壓後含 `manifest.json` 的內層資料夾。
3. 「檢查並下載更新」只會下載 ZIP。請等本場結束並回營，再解壓縮，將 `manifest.json` 所在資料夾內的 8 個檔案全部複製到原先載入的擴充功能資料夾。確認覆蓋同名檔案，再到 `chrome://extensions` 點刷圖助手的「重新載入」。
4. 在營地可重新整理遊戲頁。人在副本時，保留原遊戲分頁，切回該分頁後點 Chrome 工具列的刷圖助手圖示，即可載入新版面板。圖示可在 Chrome 工具列的「擴充功能」選單找到。

## 更新後先核對設定

1. 在 `chrome://extensions` 確認版本為 **0.2.51**。若仍顯示舊版，請核對載入的資料夾。左下角的面板可以縮小，按「接續本場」可在副本內接手。
2. 確認目前職業與起手技能。現在可設定四格起手，之後依紅色、橙色、啟用 Lv.、紫色、冷卻減少、優先技能清單選卡。
3. 使用「一鍵掛網設定」後，走位模式會變成「原地站樁拾取」。要用「一般走位」請手動選回。保持遊戲分頁可見。助手不再閃避地面紅圈或紅帶，角色可能承受傷害。
4. 先鎖好要保留的裝備，核對「檢查拓荒委託」和「出售品階上限」，再以 1 場試跑。取消檢查委託仍會依設定鎖戒和賣裝，可交委託的物品也可能被賣掉。
5. 需要手動接手請按 **F8** 或「停止」。焦點在助手按鈕時，方向鍵或 WASD 可能無法停止走位。

## v0.2.51 出發按鈕

選好關卡和難度後，助手會在掉落面板右下角辨識戰鬥道具旁的「出發」。展開「全部」或縮窄視窗後也能出發。若助手顯示「等待關閉換戰鬥道具視窗」，請先完成道具選擇並關閉該視窗，助手就會繼續。

## 選卡與走位

- **移除卡片**　沿用「自動移除優先」清單。看到遊戲要求再次點擊時，助手會核對牌面、提示和高亮，只確認自己剛選定的同一張卡。若你已改選或牌面無法核對，請依提示手動處理。
- **撿取後不回原位**　所有地圖都取消自動折返。「一般走位」可以在拾取處附近小幅巡邏。「原地站樁拾取」會留在當地等下一件。若在冰原或露臺安全區外停住，按 F8 手動走進安全區，再按「接續本場」。
- **時間神殿**　三種模式都會前往前三位守關王的廣場，最後停在第三廣場，不進王座。如需繼續前往王座，請按 F8 接手。
- **未來之門**　三種模式都會前往寶物庫守衛和藍圈。確認開庫後留在當地。「站樁不拾取」依舊略過普通寶箱、裝備、藥水和磁鐵。

## 水世界

選「水世界」及「一般走位」或「原地站樁拾取」，按「開始」。東側海怒斯的血條出現就會出發，即使終王仍在倒數。最終海怒斯出現後會優先進洞，進入攻擊範圍就停步。「站樁不拾取」會留在原位。

## 少林寺與殘暴炎魔

單人與組隊都請自行入場。選「少林寺／炎魔自動戰鬥」，勾選「自動接續本場」或進場後按「接續本場」。助手會選卡和走位，領獎、開箱與結算由你處理。舊版使用「炎魔只選技能」的裝置，升級後請先檢查自動接續是否已開啟。
