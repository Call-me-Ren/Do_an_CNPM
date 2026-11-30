# Bộ File Test Chức Năng Admin (Âm thanh, Phụ đề & Dịch Tự Động)

## 1. 3 File MP3 (Test tải lên ở mục Quản lý Hiện vật / Tệp Âm Thanh & Sub)
- `01_am_thanh_mau_vi.mp3` — File MP3 tiếng Việt (`~201 KB`)
- `02_am_thanh_mau_en.mp3` — File MP3 tiếng Anh (`~155 KB`)
- `03_am_thanh_mau_ja.mp3` — File MP3 tiếng Nhật (`~186 KB`)

## 2. 3 File Định Dạng Khác Nhau & Ngôn Ngữ Khác Nhau (Test Dịch Tự Động)
- `Dong_Son_Bronze_Drum.txt` (**`.txt` — Tiếng Anh `en`**): Tự động nhận tiêu đề `Dong Son Bronze Drum` và toàn bộ đoạn mô tả tiếng Anh để dịch sang 5 ngôn ngữ (`vi, en, zh, ko, ja`).
- `Peace_White_Dove_JA.srt` (**`.srt` — Tiếng Nhật `ja`**): Tự động tách phụ đề có mốc thời gian (`SubtitleCue[]`), nhận tiêu đề `Peace White Dove JA` và dịch toàn bộ lời thoại tiếng Nhật sang 5 ngôn ngữ.
- `M48A3_Patton_Tank_KO.json` (**`.json` — Tiếng Hàn `ko`**): Tự động nạp mảng JSON các mốc phụ đề (`start`, `end`, `text`) và dịch lời thoại tiếng Hàn sang 5 ngôn ngữ.
