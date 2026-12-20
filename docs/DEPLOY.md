# Deploy lên Hugging Face Spaces

App chạy trong một container gồm web đã build, FastAPI và solver, nghe ở cổng 7860. Cấu hình nằm ở `Dockerfile`. Workflow `docker.yml` chạy trên mọi PR: build image, chạy container, gọi thử API, web và một job solver.

## Thiết lập một lần

1. Đăng nhập https://huggingface.co, chọn **New Space**:
   - SDK: **Docker**, template **Blank**.
   - Phần cứng: **CPU basic** (miễn phí).
   - Đặt Space là **Public** nếu muốn ai có link cũng xem được.
2. Vào **Settings → Access Tokens** của tài khoản Hugging Face, tạo một token loại **Write**.
3. Trên GitHub, mở repo **Settings → Secrets and variables → Actions**:
   - Thêm secret `HF_TOKEN` với giá trị là token vừa tạo.
   - Thêm variable `HF_SPACE` với giá trị `<tên-tài-khoản>/<tên-space>`, ví dụ `onemore-team/one-more`.
4. Mở **Actions → hf-space → Run workflow**. Từ đó trở đi, mỗi lần merge vào `main`, Space tự cập nhật.

Workflow `hf-space.yml` đẩy toàn bộ snapshot của `main` sang Space và thay README bằng `deploy/hf-space/README.md`, vì Space cần phần khai báo `sdk: docker`. Khi chưa đặt secret hoặc variable, workflow chỉ ghi "bỏ qua" và kết thúc.

## Biến môi trường

| Biến | Mặc định trong image | Ý nghĩa |
| --- | --- | --- |
| `STATIC_DIR` | `/app/web` | Thư mục web đã build mà FastAPI phục vụ; đường dẫn lạ trả về `index.html` |
| `DATA_DIR` | `/app/data` | Nơi lưu job và kho vải (SQLite) |
| `SEED_DEMO` | `1` | Kho đang trống thì tạo 13 hồ sơ "Dữ liệu mẫu demo" qua chính API |
| `PORT` | `7860` | Cổng uvicorn |

## Giới hạn

- Space miễn phí ngủ khi lâu không có người vào. Lần mở đầu tiên sau đó phải chờ khởi động.
- Ổ đĩa của Space không lưu lại sau khi khởi động lại, nên kho vải trở về dữ liệu mẫu. Muốn giữ dữ liệu thì phải mua persistent storage và đặt `DATA_DIR=/data`.
- Kết quả trên web là của checker trong app, chưa phải kết quả của checker BTC.

## Chạy thử container trên máy

```
docker build -t onemore .
docker run --rm -p 7860:7860 onemore
```

Sau đó mở http://localhost:7860.
