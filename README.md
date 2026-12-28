# T1 Performance Analytics (2020–2025)

Dashboard full-stack phân tích 903 trận LCK của T1: ETL → 4 mô hình ML → FastAPI → React, kèm agent Text-to-SQL hỏi đáp bằng ngôn ngữ tự nhiên.

- **Frontend (Vercel):** https://t1-performance-analytics-2020-to-20.vercel.app
- **Backend (Render):** https://t1-analytics-backend.onrender.com (free tier, cold start 30–60 giây ở request đầu)
- **Trạng thái:** hoàn thành (v1.0.0), đã deploy ổn định.

---

## 1. Dữ liệu

PostgreSQL (Neon, Singapore). Số liệu đã đối chiếu bằng `COUNT(*)`:

| Bảng | Số dòng |
|---|---|
| games | 903 |
| series | 362 |
| players | 320 |
| champions | 175 |
| teams | 64 |
| tournaments | 45 |
| game_players | 9 030 |
| game_teams | 1 806 |
| bans | 9 020 |

T1 có `team_id = 1`. Baseline "luôn đoán T1 thắng" = 582/903 = **64,45%**.

## 2. Tính năng

| Trang | Nội dung |
|---|---|
| Overview | Hero, thống kê tổng quan, win rate theo patch/giải/side, bảng Head-to-Head |
| Players | 3 tab: Player Stats, Career Clustering (Model 3), Vs Opponent |
| Matches | Tournament → Series → Game (3 cấp mở rộng), lọc theo ngày và giải |
| Analytics → Meta Shifts | Phát hiện thay đổi meta theo champion (Model 2) |
| Analytics → Win Prediction | Chỉ số mô hình, SHAP (Model 1); chi tiết từng fold chưa được lưu trong artifact nên trang không hiển thị |
| Analytics → Synergy | Cặp champion cùng đội (Model 4) |
| Analytics → Agent | Hỏi đáp Text-to-SQL, hiển thị theo intent |
| Admin | CRUD + import dữ liệu. **Bị khoá ở bản demo** (modal "chức năng đang bị khoá") |

## 3. Mô hình ML (mô tả trung thực)

Chi tiết phương pháp và hạn chế: [`docs/MODELS.md`](docs/MODELS.md).

| Model | Mục tiêu | Kết quả chính | Lưu ý |
|---|---|---|---|
| 1. Win Prediction | Dự đoán T1 thắng/thua (LightGBM + XGBoost, 314 feature, TimeSeriesSplit 5 fold) | LightGBM: AUC ≈ 0,533; accuracy 55,7% (XGBoost: 0,523 / 54,7%) | **Không có giá trị dự đoán thực tế**: accuracy thấp hơn baseline 64,45% gần 8,75 điểm %, AUC chỉ nhỉnh hơn ngẫu nhiên (0,50) |
| 2. Meta Shift | Phát hiện bất thường win rate/presence của champion theo bucket 2 tuần | 254 sự kiện (sau gộp) | Chưa đối chiếu với patch notes; không cho biết buff hay nerf |
| 3. Career Clustering | KMeans K=3 trên PCA 2D (26 feature) | 13 tuyển thủ T1 (≥25 trận), silhouette ≈ 0,7575 | Phân nhóm theo *hồ sơ sự nghiệp*, không phải lối chơi; mẫu nhỏ |
| 4. Synergy | Lift của cặp champion cùng đội T1 | 527 cặp toàn thời gian (≥5 trận) | Lift không tách được hiệu ứng cặp khỏi sức mạnh từng champion; top cặp ít trận |

Model 3 (kết quả cuối):

| Cụm | Tuyển thủ | Ghi chú |
|---|---|---|
| Core Roster | Faker, Gumayusi, Canna, Ellim, Keria, Zeus, Oner, Teddy, Cuzz, Clozer | 10 người, ≈ 412 trận TB, win rate TB ≈ 64,2% |
| Veteran | Effort, Doran | ≈ 145,5 trận TB, win rate ≈ 64,2% |
| Outlier | Smash | 28 trận, win rate ≈ 53,6% |

## 4. Agent Text-to-SQL

- Một câu hỏi → một lần gọi LLM (không nhớ hội thoại). LLM trả về SQL hoặc JSON `{"intent": "IRRELEVANT" | "AMBIGUOUS", "message": ...}`.
- Response có `intent`: `CLEAR` / `AMBIGUOUS` / `IRRELEVANT` / `ERROR`.
- Provider trừu tượng hoá qua `AGENT_PROVIDER`: Groq (mặc định; đặt `GROQ_MODEL=llama-3.3-70b-versatile`, code không có model mặc định), Claude, OpenAI, OpenRouter, Ollama.
- An toàn: validator chỉ cho `SELECT` (kiểm tra bằng chuỗi, **không đủ mạnh**). Khuyến nghị dùng role Neon chỉ-đọc (xem `docs/DEPLOYMENT.md`).

## 5. Kiến trúc

```
CSV/nguồn dữ liệu ──ETL──▶ PostgreSQL (Neon)
                              │
              FastAPI (Render) ┤── ML artifacts (pkl/parquet, commit trong repo)
                              │── Agent Text-to-SQL ──▶ LLM provider
                              ▼
                  React + Vite + Tailwind + Recharts (Vercel)
```

Stack: PostgreSQL, FastAPI (Python 3.11.9), pandas/numpy, scikit-learn, LightGBM, XGBoost, SHAP, React 18, Vite, Tailwind CSS, Recharts, lucide-react.

Ảnh champion lấy từ Riot Data Dragon (`backend/data/riot_champion_keys.json`); ảnh tuyển thủ nằm ở `backend/static/players`.

## 6. Chạy local

```bash
# Cấu hình: backend và docker compose đều đọc file .env ở THƯ MỤC GỐC (không phải backend/.env)
cp backend/.env.example .env    # điền POSTGRES_*, DATABASE_URL, GROQ_API_KEY

# Database (cổng host 5433)
docker compose up postgres -d   # lần đầu tự nạp database/init/01_schema.sql (chỉ schema, chưa có dữ liệu)

# Backend
cd backend
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
# Nạp dữ liệu (file Excel không có trong repo)
python -m app.etl --file "../data/csv/T1MatchHistory_2020-2025.xlsx" --db-url "<DATABASE_URL local>"
uvicorn app.main:app --reload

# Frontend (terminal khác, từ thư mục gốc)
cd frontend
npm install
cp .env.example .env            # VITE_API_URL=http://localhost:8000 (không có dấu "/" cuối)
npm run dev
```

Biến môi trường: xem `backend/.env.example` và `frontend/.env.example`. Hướng dẫn deploy: [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

## 7. API chính

`/api/health` · `/api/champions` · `/api/model1/{info,shap-importance}` · `/api/model2/{timeseries/{id},shift-events,top-presence}` · `/api/matches{,/tournaments,/{series_id},/game/{game_id}}` · `/api/stats/{winrate-by-patch,winrate-by-tournament,winrate-by-side,player-winrates,player/{id},head-to-head,opponents,player/{id}/vs-opponent,player-clusters,synergy,synergy/top-pairs}` · `POST /api/agent/ask` · `/api/admin/*` · `POST /api/refresh-cache`

## 8. Hạn chế đã biết

1. Model 1 không thắng baseline — đây là kết quả trung thực, không phải lỗi pipeline.
2. Model 2 và 4 chưa được kiểm chứng ngoài dữ liệu (patch notes, A/B).
3. Model 3 chỉ có 13 điểm dữ liệu; kết luận mang tính mô tả.
4. Agent không có bộ nhớ hội thoại; validator SQL dựa trên chuỗi.
5. Admin API chỉ kiểm tra header `X-Admin-Key` khi có `ADMIN_API_KEY` hoặc `ENV=production`; nếu thiếu cả hai thì không có xác thực. Thao tác ghi còn được chặn bởi cờ `ADMIN_WRITE_ENABLED` (mặc định tắt) và UI bị khoá.
6. Render free tier: cold start; Neon free tier: giới hạn 10 kết nối (đặt `DB_POOL_SIZE=3`, `DB_MAX_OVERFLOW=5`; mặc định trong code là 10/20).
7. Một số ảnh tuyển thủ thiếu (UI dùng chữ cái đầu làm fallback).

## 9. Cấu trúc thư mục (rút gọn)

```
backend/   app/{api,agents,core,pipeline,utils}, app/etl.py, data/ (ML artifact), static/{champions,players}, requirements.txt, runtime.txt
frontend/  src/{pages,components,config,lib,styles}, vercel.json
docs/      DEPLOYMENT.md, MODELS.md, CLOSEOUT_CHECKLIST.md
database/  init/01_schema.sql
docker-compose.yml
```

## 10. Tác giả

Giang (K) — dự án portfolio đầu tiên, hướng AI Engineer.
