# 安裝拓荒之地刷圖助手 v0.2.34

請在正式發布頁的 Assets 下載所需檔案。[v0.2.34 正式發布頁](https://github.com/Mike-Lin1987/tuohuang-farm-helper/releases/tag/v0.2.34)

- Windows 安裝包為 `tuohuang-farm-helper-windows-v0.2.34.zip`，內含擴充功能及 Windows 更新器。
- 手動安裝或更新請使用 `tuohuang-farm-helper-v0.2.34.zip`。

## Windows 10／11 電腦已啟用自動更新

更新器每 3 小時檢查 GitHub 正式版，下載後會核對 SHA-256。等本場結束，關閉所有 Chrome 視窗及背景程序。排程每分鐘檢查一次能否套用已下載的版本。可用同包 `README.md` 的狀態指令確認已套用 v0.2.34，再重開 Chrome。

## Windows 10／11 首次安裝並啟用自動更新

1. 解壓縮整份 Windows 安裝 ZIP，確認同時看到 `chrome-extension` 和 `updater` 資料夾。
2. 雙擊 `updater\Enable-Updates.cmd`。它會在目前 Windows 帳戶建立 `TuohuangFarmHelperUpdate` 排程，並顯示擴充功能安裝路徑。如果 Windows 封鎖指令碼，請參閱同包的 `README.md`。
3. 在 Chrome 開啟 `chrome://extensions`，啟用「開發人員模式」，按「載入未封裝項目」，選取 `%LOCALAPPDATA%\TuohuangFarmHelper\extension`。如果這台電腦已載入另一份刷圖助手，請停用舊的那份。
4. 回到遊戲營地後重新整理分頁。日後要停用更新排程，可雙擊 `updater\Disable-Updates.cmd`。

## 手動安裝或更新 Chrome 擴充功能

1. 從發布頁下載擴充功能 ZIP。已有助手也可展開「職業、技能與關卡」，在「補充技能清單」下方按「檢查並下載更新」。
2. 首次安裝時，解壓縮 ZIP 後，在 `chrome://extensions` 啟用「開發人員模式」，按「載入未封裝項目」，選取解壓後含 `manifest.json` 的內層資料夾。
3. 更新既有安裝時，建議等本場結束。將 `manifest.json` 所在資料夾內的檔案全部複製到原先載入的擴充功能資料夾，確認覆蓋同名檔案，再在 `chrome://extensions` 點刷圖助手的「重新載入」。
4. 在營地可重新整理遊戲頁。人在副本時，保留原遊戲分頁，切回該分頁後點 Chrome 工具列的刷圖助手圖示，即可載入新版面板。圖示可在 Chrome 工具列的「擴充功能」選單找到。
