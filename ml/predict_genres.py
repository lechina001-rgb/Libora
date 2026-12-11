import os, sys
import numpy as np
from dotenv import load_dotenv
from pymongo import MongoClient, UpdateOne
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import cross_val_score

APPLY = "--apply" in sys.argv
CONF = 0.5   # chỉ nhận dự đoán khi mô hình đủ tự tin
for a in sys.argv[1:]:
    if a.startswith("--conf="):
        CONF = float(a.split("=")[1])

load_dotenv("../data/.env")
db = MongoClient(os.environ["MONGO_URI"])["libora-v2"]

books = list(db.books.find({}, {"title": 1, "genres": 1, "description": 1}))
first = {p["book_id"]: p["text"]
         for p in db.book_pages.find({"page": 1}, {"book_id": 1, "text": 1})}

docs = [f'{b["title"]} {b.get("description", "")} {first.get(b["_id"], "")[:3000]}'.lower()
        for b in books]
label = np.array([(b.get("genres") or ["Khác"])[0] for b in books])

known = (label != "Khác") & (label != "Kịch - Thơ")      # nhóm chỉ có 1 sách thì bỏ
unknown = label == "Khác"
print(f"Đã có nhãn: {known.sum()} | Chưa có nhãn: {unknown.sum()}")

vec = TfidfVectorizer(ngram_range=(1, 2), min_df=3, max_df=0.5,
                      max_features=60000, sublinear_tf=True)
X = vec.fit_transform(docs)

clf = LogisticRegression(max_iter=2000, class_weight="balanced", C=10)
acc = cross_val_score(clf, X[known], label[known], cv=5)
print(f"Độ chính xác (5-fold CV): {acc.mean():.3f}")

clf.fit(X[known], label[known])
proba = clf.predict_proba(X[unknown])
pred = clf.classes_[proba.argmax(axis=1)]
conf = proba.max(axis=1)
idx = np.where(unknown)[0]

print("Phân vị độ tự tin (10/25/50/75/90%):",
      np.round(np.percentile(conf, [10, 25, 50, 75, 90]), 2))

ok = conf >= CONF
print(f"Ngưỡng {CONF}: dự đoán đủ tự tin {ok.sum()} / {len(idx)}")

# 15 sách tự tin nhất trong số được nhận
print("\n--- 15 sách tự tin nhất ---")
order = np.argsort(-conf)
shown = 0
for i in order:
    if not ok[i]:
        break
    print(f"  {conf[i]:.2f}  {pred[i]:<32} {books[idx[i]]['title']}")
    shown += 1
    if shown >= 15:
        break

# 10 sách ngẫu nhiên trong số được nhận (để đánh giá khách quan hơn)
if ok.sum() > 0:
    print("\n--- 10 sách ngẫu nhiên trong số được nhận ---")
    rng = np.random.default_rng(42)
    pick = rng.choice(np.where(ok)[0], size=min(10, ok.sum()), replace=False)
    for i in pick:
        print(f"  {conf[i]:.2f}  {pred[i]:<32} {books[idx[i]]['title']}")

if APPLY:
    ops = [UpdateOne({"_id": books[idx[i]]["_id"]},
                     {"$set": {"genres": [str(pred[i])], "genre": str(pred[i]),
                               "genre_source": "predicted"}})
           for i in np.where(ok)[0]]
    if ops:
        db.books.bulk_write(ops)
    print("\nĐã ghi", len(ops), "sách vào MongoDB")
else:
    print("\n(Chưa ghi gì. Chạy lại với --apply nếu kết quả hợp lý)")