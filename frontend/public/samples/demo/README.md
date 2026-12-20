# Sơ đồ demo

Hai file placements cho `../de-bai-vi-du.json`. Khi phiên chưa có sơ đồ nào, các trang Impact, X-Ray, So sánh, LIFE và LIFE Pro sẽ tự nạp hai file này.

Hai file được sinh bằng solver thật trong `backend` (solver `one-more-hybrid-1`, seed 42):

```
python -m solver.cli ../frontend/public/samples/de-bai-vi-du.json de-bai-vi-du.baseline.json --mode baseline --time-limit 10
python -m solver.cli ../frontend/public/samples/de-bai-vi-du.json de-bai-vi-du.optimized.json --mode optimized --time-limit 30
```

Kết quả kiểm bằng `solver.checker.validate`:

| File | Số mảnh | Số bộ | Hợp lệ |
| --- | --- | --- | --- |
| baseline | 1002 | 334 | có |
| optimized | 1404 | 468 | có |

Khi nạp, web vẫn kiểm lại hai file này bằng checker trong trình duyệt. Đây là kết quả của checker nội bộ, chưa phải kết quả của checker BTC.
