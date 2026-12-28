# Mô hình ML — phương pháp, kết quả, hạn chế

Baseline chung: luôn đoán T1 thắng = 582/903 = 64,45%.

## Model 1 — Win Prediction
- LightGBM + XGBoost, 314 feature, `TimeSeriesSplit` 5 fold.
- Feature: rolling window 84 ngày, Bayesian smoothing α=3.
- Kết quả: LightGBM AUC ≈ 0,533, accuracy 55,7%; XGBoost AUC 0,523, accuracy 54,7%.
- Diễn giải đúng: accuracy thấp hơn baseline 8,75 điểm %. AUC 0,53 so với 0,50 (ngẫu nhiên) — chỉ so AUC với AUC, không so với accuracy.
- Kết luận: tín hiệu trong dữ liệu quá yếu để dự đoán thắng/thua; dùng SHAP để xem feature nào được mô hình dùng, không dùng để dự đoán thực tế.
- Đã kiểm tra: `model1_lgbm.pkl` chỉ chứa `model`, `feature_columns`, `shap_importance`. Vì vậy metrics và nhãn per-fold / period / note trong `/api/model1/info` là giá trị mặc định cứng ở `backend/app/api/model1.py`, không đọc từ artifact.

## Model 2 — Meta Shift
- Bucket 2 tuần theo champion; composite = √(z_winrate² + z_presence²) so với 6 bucket trước.
- Lọc volume: ≥5 pick+ban trong bucket, baseline ≥15. Ngưỡng > 2,0; các sự kiện liên tiếp được gộp.
- ~5 178 điểm → 302 sự kiện → 254 sau gộp.
- Hạn chế: chưa đối chiếu patch notes; không phân biệt buff/nerf; ngưỡng chọn thủ công.

## Model 3 — Career Clustering
- RobustScaler → PCA 2D → KMeans K=3 trên 26 feature; loại bỏ feature loại champion (`pct_*`) và one-hot vị trí vì không đổi cụm.
- `min_games=25` → 13 tuyển thủ; silhouette ≈ 0,7575.
- Cụm: Core Roster (10), Veteran (Effort, Doran), Outlier (Smash).
- Hạn chế: mẫu nhỏ, cụm phản ánh số trận/độ dài sự nghiệp hơn là lối chơi.

## Model 4 — Champion Synergy
- Cặp từ `itertools.combinations` trên 5 pick của T1; synergy win rate làm mượt Bayesian α=3; lift = synergy_wr / 64,45%.
- 527 cặp toàn thời gian (≥5 trận), 204 cặp theo năm. Top: Azir+Varus (lift 1,269; 16 trận, 15 thắng). Thấp nhất: Kindred+Nautilus (0,423; 5 trận).
- `is_cross_lane` thực chất là `type_a != type_b` theo `champion_types.json` (mapping thủ công, 151 champion).
- Hạn chế: lift không tách hiệu ứng cặp khỏi sức mạnh từng champion; cặp top có ít trận.
