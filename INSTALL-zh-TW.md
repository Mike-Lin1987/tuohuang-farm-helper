# 安裝拓荒之地刷圖助手 v0.2.21

## 另一台 Windows 10／11 要自動更新

已啟用自動更新的 v0.2.20 電腦會自行下載 v0.2.21。等本場結束並關閉所有 Chrome 程序，待排程套用新版後再開啟。首次安裝請依下列步驟操作。

1. 從 [v0.2.21 發布頁](https://github.com/Mike-Lin1987/tuohuang-farm-helper/releases/tag/v0.2.21) 下載 `tuohuang-farm-helper-windows-v0.2.21.zip`，解壓縮整個 ZIP。
2. 開啟 `updater` 資料夾，雙擊 `Enable-Updates.cmd`。它會在目前 Windows 帳戶建立 `TuohuangFarmHelperUpdate` 排程，並顯示這台電腦的安裝路徑。如果 Windows 提示指令碼已被封鎖，請參閱同包的 `README.md`。
3. 在 Chrome 開啟 `chrome://extensions`，打開「開發人員模式」，按「載入未封裝項目」，選取 `%LOCALAPPDATA%\TuohuangFarmHelper\extension`。如果這台電腦已載入另一份刷圖助手，先停用舊的那份，再回到遊戲重新整理。
4. 以後更新器每 3 小時查看原 GitHub 儲存庫的正式版。下載新版後，請在這場打完時關閉全部 Chrome 視窗及背景程序。排程每分鐘檢查一次，套用後重開 Chrome 即可使用新版。要停用排程，雙擊 `updater\Disable-Updates.cmd`。

## 已有助手，要繼續手動更新

1. 在助手面板點「檢查並下載更新」。v0.2.20 的按鈕在場次控制下方。從 v0.2.21 起，請展開「職業、技能與關卡」，捲到「補充技能清單」下方。也可從同一發布頁直接下載 `tuohuang-farm-helper-v0.2.21.zip`。
2. 等目前這場結束，解壓縮 ZIP，將內層 `manifest.json` 和所有 `.js` 檔複製到原本載入的擴充功能資料夾。
3. 開啟 `chrome://extensions`，在「拓荒之地刷圖助手」按重新載入，然後重新整理營地頁面。

## 確認拓荒委託

結算回營後，面板會顯示九格中已蓋星的數量及本場交付件數。助手只交付遊戲列為可上交的單件未鎖綠裝或藍裝，會在「再點一次」前重看候選，交付後確認同格已蓋星。刷 Reboot 戒指時會接著核對上鎖，再到摩根賣掉其餘符合設定的綠藍裝。
