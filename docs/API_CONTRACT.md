# Hợp đồng API giữa web và backend (v1)

Web gọi backend qua tiền tố `/api/v1`. Mọi body là JSON UTF-8.
Khi chạy dev, Vite chuyển `/api` sang `http://127.0.0.1:8000`, nên backend **không cần bật CORS** lúc dev.
Kiểu TypeScript tương ứng nằm ở `frontend/src/features/solver-job/api/types.ts`. Đổi gì ở đây thì đổi cả ở đó.

## Kiểu dữ liệu dùng chung

`Instance` và `Placement` giữ **đúng định dạng của đề thi**, không đổi tên trường:

```jsonc
// Instance: chính là file đầu vào của đề
{ "L": 6000, "W": 1500, "pieces": [
  { "id": "R1", "quantity": 2, "vertices": [[0,0],[60,0],[60,80],[0,80]] },
  { "id": "C1", "quantity": 1, "radius": 50 } ] }

// Placement: một phần tử trong "placements" của file nộp bài
{ "set_id": 1, "piece_id": "R1", "vertices": [[x,y], ...] }   // đa giác
{ "set_id": 1, "piece_id": "C1", "center": [x, y] }            // hình tròn
```

`Job`:

| Trường | Kiểu | Ghi chú |
|---|---|---|
| `job_id` | string | |
| `status` | `"queued" \| "running" \| "succeeded" \| "failed"` | |
| `mode` | `"baseline" \| "optimized"` | |
| `label` | string, tuỳ chọn | Tên file đầu vào, hiện trong lịch sử |
| `created_at`, `started_at`, `finished_at` | ISO 8601 hoặc `null` | |
| `progress` | 0..1 hoặc `null` | Không bắt buộc; nếu không có, web tự ước lượng theo thời gian |
| `best_n` | int hoặc `null` | Số bộ tốt nhất hiện tại khi đang chạy (không bắt buộc) |
| `metrics` | object hoặc `null` | Có khi `succeeded`: `{ n, wa, utilization, runtime_s, valid, upper_bound? }` |
| `error` | string hoặc `null` | Có khi `failed`; câu ngắn, người dùng đọc hiểu được |
| `solver_version` | string, tuỳ chọn | |

## Endpoint

### `GET /api/v1/health`
`200 {"status": "ok", "solver_version": "0.3.1"}`. Web gọi 15 giây một lần để hiện chấm trạng thái máy chủ.

### `POST /api/v1/jobs`
```json
{ "instance": { ... }, "mode": "optimized", "time_limit_s": 60, "seed": 42, "label": "set_000002.json" }
```
Trả `201` hoặc `200` kèm `Job` có `status: "queued"`.
- `seed` không gửi thì backend mặc định `42`, đúng cấu hình solver đã benchmark.
- `time_limit_s` nằm trong khoảng 5–120. Backend nên kill tiến trình CLI khi quá hạn và trả về nghiệm hợp lệ tốt nhất đã lưu.
- Nếu input sai, trả `422 {"detail": "mô tả lỗi"}`. Web hiện nguyên chuỗi `detail`.

### `GET /api/v1/jobs/{job_id}`
Trả `Job`. Web hỏi lại 0,7 giây một lần khi job còn ở trạng thái `queued` hoặc `running`.
Không có job thì trả `404 {"detail": "..."}`.

### `GET /api/v1/jobs/{job_id}/placements`
Trả `200 {"placements": [...]}` khi job đã `succeeded`; nếu chưa xong thì trả `409`.
Nên in tọa độ với ít nhất 9 chữ số thập phân.

### `GET /api/v1/jobs`
Danh sách `Job`, job mới nhất đứng đầu. Không bắt buộc ở bản đầu.

## Phần web tự làm, backend không cần làm

- Kiểm tra hình học (khe 1 mm, biên, phép quay và dời, định mức từng bộ) chạy ngay trong trình duyệt bằng Web Worker. Backend vẫn nên tự kiểm tra trước khi ghi file, và trả `metrics.valid`.
- Tính n, WA, tỉ lệ sử dụng vải, cận trên và phần ONE MORE LIFE (phụ kiện từ vải dư).

## Kho vải dư (Digital Fabric Passport)

- GET /api/v1/remnants: danh sách hồ sơ.
- POST /api/v1/remnants: tạo hồ sơ, gồm name, material, color, location, length, width, source.
- GET /api/v1/remnants/{id}: tra cứu theo mã QR.
- PATCH /api/v1/remnants/{id}: cập nhật status (available, reserved, used). used là trạng thái cuối.
- length/width là kích thước vùng chữ nhật đo xác nhận (mm), lưu SQLite cùng thư mục DATA_DIR. Không sửa placements hay điểm thi.

### Tìm vải dư

POST /api/v1/remnants/search nhận instance theo định dạng BTC, requested từ 1 đến 500, material và color tùy chọn. Trả từng mảnh available có thể xếp ít nhất một bộ, kèm placements đã kiểm tra. Mỗi mảnh được đánh giá độc lập bằng heuristic hộp bao; số sản phẩm là kết quả tìm được, không phải cận tối đa. Lọc tối đa 100 mảnh mỗi lần.

Kết quả có thêm `plan`: `allocations` (`remnant_id`, `products`), `products` và `shortfall`. Kế hoạch giải bài toán cái túi 0/1 trên số sản phẩm (cắt ở mức nhu cầu), mỗi mảnh dùng tối đa một lần: trong các tổ hợp đủ nhu cầu chọn tổng diện tích mảnh nhỏ nhất (`area`, mm²), rồi ít mảnh nhất; nếu không đủ thì tối đa số sản phẩm. Kết quả tối ưu với số sản phẩm đã tìm được ở từng mảnh; bản thân số đó vẫn là heuristic. Placements của một allocation là các dòng có `set_id <= products`.

### Ghi nhận phần dư

POST /api/v1/remnants/{id}/offcuts nhận `length`, `width` (mm, đo thực tế) và `location` tùy chọn. Tạo hồ sơ con `available` cùng chất liệu, màu, có `parent_id` trỏ về mảnh gốc; mảnh gốc chuyển `used`. Trả 404 nếu không có mảnh gốc, 422 nếu phần dư lớn hơn mảnh gốc (kể cả khi xoay 90°). Nếu mảnh gốc có sơ đồ cắt đã lưu, phần dư (một trong hai chiều xoay) phải nằm ở một trong bốn góc mảnh gốc mà không chồng lên vùng đã xếp rập, không thì trả 422; trường `check` của kết quả là `layout`. Mảnh chưa có sơ đồ chỉ kiểm kích thước, `check` là `size`. Mọi hồ sơ có thêm `parent_id` (null nếu không có mảnh gốc) và `has_layout`; CSDL cũ được thêm cột tự động.`n`n### Giữ chỗ theo kế hoạch`n`nPOST /api/v1/remnants/reserve nhận `instance` và `allocations` (`remnant_id`, `products`, `placements`). Trong một giao dịch: mọi mảnh phải còn `available` (không thì 409), mỗi sơ đồ phải qua `solver.checker.validate` với `n >= products` (không thì 422). Lỗi thì không giữ chỗ mảnh nào. Thành công thì mọi mảnh chuyển `reserved` và lưu sơ đồ cắt; trả về danh sách hồ sơ. Đổi một mảnh về `available` sẽ xóa sơ đồ đã lưu.
