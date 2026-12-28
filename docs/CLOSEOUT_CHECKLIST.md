# Checklist đóng dự án

## Bảo mật (làm trước)
- [ ] Đổi mật khẩu Neon (chuỗi kết nối từng xuất hiện dạng plaintext trong output terminal) → cập nhật `DATABASE_URL` trên Render.
- [ ] Xác nhận `ADMIN_WRITE_ENABLED` KHÔNG tồn tại trên Render; `curl -X DELETE https://t1-analytics-backend.onrender.com/api/admin/champions/1` → 403.
- [ ] (Khuyến nghị) Tạo role Neon chỉ-đọc cho agent.
- [ ] Không có `.env` / key nào trong git: `git log --all -p -S"GROQ_API_KEY=" | head`.

## Dữ liệu
- [ ] `UPDATE players SET position = NULL WHERE position IN ('NaN','nan');` (local rồi Neon).
- [ ] Kiểm tra số cứng trên Overview (số champion, số meta shift event, số lần vô địch Worlds trong dataset): `SELECT name, year FROM tournaments WHERE ist1winner='YES' AND name ILIKE '%Worlds%';`
- [x] Kiểm tra `/api/model1/info`: metrics và nhãn per-fold/period/note là default cứng trong `backend/app/api/model1.py`, không lấy từ artifact.

## Repo
- [ ] Thay README.md, thêm `docs/`, `backend/.env.example`, `frontend/.env.example`.
- [ ] `pip freeze` → ghim `requirements.txt`; redeploy Render, xem log không còn cảnh báo sklearn.
- [ ] `frontend/dist` không nằm trong git.
- [ ] Tag: `git tag -a v1.0.0 -m "T1 Performance Analytics v1.0.0" && git push origin v1.0.0`
- [ ] GitHub: thêm description, topics (`fastapi`, `react`, `machine-learning`, `lightgbm`, `text-to-sql`, `data-analytics`), link demo.
- [ ] Thêm ảnh chụp màn hình vào README (tuỳ chọn).
