# Deployment & Runbook

Kiến trúc: Neon (PostgreSQL) ← Render (FastAPI) ← Vercel (React).

## 1. Database (Neon)
1. Tạo project region Singapore.
2. Migrate từ local Docker: `pg_dump` local → `psql` vào Neon. Lỗi "role t1_user does not exist" là vô hại.
3. Kiểm tra số dòng: games 903, series 362, players 320, champions 175, teams 64, tournaments 45.
4. Khuyến nghị: tạo role chỉ-đọc cho agent. Code hiện **chưa** hỗ trợ biến riêng như `DATABASE_URL_READONLY` (agent dùng chung engine từ `DATABASE_URL`), nên cần sửa code trước khi dùng.

## 2. Backend (Render)
- Root: `backend`; build: `pip install -r requirements.txt`; start: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`.
- `runtime.txt` phải là `3.11.9` (không tiền tố `python-`). Render mặc định Python 3.14 sẽ hỏng pyarrow/psycopg2.
- Ghim phiên bản trong `requirements.txt` bằng `pip freeze` từ venv local (Render từng cài pandas 3.0.3 / sklearn 1.9.0 trong khi model pkl train bằng sklearn 1.5.2).
- ML artifact (parquet/pkl) phải được commit (không để trong `.gitignore`).
- Biến môi trường:

| Biến | Giá trị |
|---|---|
| `DATABASE_URL` | Chuỗi kết nối Neon |
| `AGENT_PROVIDER` | `groq` |
| `GROQ_API_KEY` | API key Groq |
| `GROQ_MODEL` | `llama-3.3-70b-versatile` |
| `CORS_ORIGINS` | URL Vercel production |
| `CORS_ORIGIN_REGEX` | mặc định `https://t1-performance-analytics[a-z0-9-]*\.vercel\.app` (cho preview) |
| `DB_POOL_SIZE` | `3` (mặc định trong code: 10) |
| `DB_MAX_OVERFLOW` | `5` (mặc định trong code: 20) |
| `ENV` | `production` (tuỳ chọn): khi đặt, bắt buộc có `CORS_ORIGINS`; admin API và refresh-cache cần `ADMIN_API_KEY` |
| `ADMIN_API_KEY` | Khoá gửi qua header `X-Admin-Key`; nếu không đặt và `ENV` khác production thì không có xác thực |
| `ADMIN_WRITE_ENABLED` | **KHÔNG đặt trên Render** (mặc định false → POST/PUT/DELETE admin trả 403) |

- Pool kết nối: phải đặt `DB_POOL_SIZE=3`, `DB_MAX_OVERFLOW=5` (Neon free giới hạn 10); không đặt thì code dùng 10/20.

## 3. Frontend (Vercel)
- Root: `frontend`; build `npm run build`; output `dist`.
- `VITE_API_URL` = URL backend, **không có dấu `/` cuối** (nếu có sẽ ra `//api/...` → 404).
- `VITE_ADMIN_UNLOCKED` không đặt (hoặc khác `"true"`) → Admin bị khoá.
- `vercel.json` có rewrite SPA để reload không 404.

## 4. Sự cố thường gặp
| Triệu chứng | Nguyên nhân / cách xử lý |
|---|---|
| Request đầu mất 30–60 giây | Render free tier cold start; frontend có retry cho GET |
| Lỗi CORS | Origin không khớp `CORS_ORIGINS`/`CORS_ORIGIN_REGEX` |
| 404 `//api/...` | `VITE_API_URL` có dấu `/` cuối |
| 500 "Out of range float values" | NaN trong JSON; dùng `app.utils.json_safe.df_to_records` |
| Neon báo hết kết nối | Giảm pool, đảm bảo dùng engine dùng chung `app/core/database.py` |
| Cảnh báo Groq về model/org policy | Chỉ là cảnh báo |
| Cảnh báo sklearn khi unpickle | Lệch phiên bản; ghim requirements |

## 5. Vận hành
- Làm mới cache: `POST /api/refresh-cache` (kèm header `X-Admin-Key` nếu có `ADMIN_API_KEY` hoặc `ENV=production`).
- Health: `GET /api/health`.
- Kiểm tra admin bị khoá: `curl -X DELETE <backend>/api/admin/champions/1` → phải trả **403**.
- Không chạy script training trên máy khi chưa sao lưu `model1_lgbm.pkl` (sẽ bị ghi đè).
