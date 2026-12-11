import os
from datetime import datetime, timezone
import numpy as np
from dotenv import load_dotenv
from pymongo import MongoClient, UpdateOne
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import linear_kernel

load_dotenv("../data/.env")
db = MongoClient(os.environ["MONGO_URI"])["libora-v2"]
TOP_K = 12

books = list(db.books.find({}, {"title": 1, "author": 1, "genres": 1, "description": 1}))
first = {p["book_id"]: p["text"]
         for p in db.book_pages.find({"page": 1}, {"book_id": 1, "text": 1})}
print("Số sách:", len(books))

def tok(s):                      # "Nguyễn Ngọc Tư" -> "Nguyễn_Ngọc_Tư" (1 token)
    return "_".join(s.strip().split())

docs = []
for b in books:
    genres = [tok(g) for g in b.get("genres", []) if g != "Khác"]
    docs.append(" ".join([
        (b["title"] + " ") * 2,
        (tok(b["author"]) + " ") * 3,        # cùng tác giả -> giống nhau hơn
        (" ".join(genres) + " ") * 3,        # cùng thể loại -> giống nhau hơn
        b.get("description", ""),
        first.get(b["_id"], "")[:3000],
    ]).lower())

vec = TfidfVectorizer(ngram_range=(1, 2), min_df=2, max_df=0.5,
                      sublinear_tf=True, max_features=100000)
X = vec.fit_transform(docs)
print("Ma trận TF-IDF:", X.shape)

now = datetime.now(timezone.utc)
ops, neighbors = [], []
for i, b in enumerate(books):
    sims = linear_kernel(X[i], X).ravel()
    sims[i] = -1                                   # bỏ chính nó
    top = np.argpartition(-sims, TOP_K)[:TOP_K]
    top = top[np.argsort(-sims[top])]
    neighbors.append(top)
    ops.append(UpdateOne(
        {"book_id": b["_id"]},
        {"$set": {"similar": [{"book_id": books[j]["_id"], "score": round(float(sims[j]), 4)} for j in top],
                  "updatedAt": now},
         "$setOnInsert": {"createdAt": now}},
        upsert=True))
    if len(ops) >= 500:
        db.recommendations.bulk_write(ops); ops = []
if ops:
    db.recommendations.bulk_write(ops)
db.recommendations.create_index("book_id", unique=True)
print("Đã ghi gợi ý cho", db.recommendations.count_documents({}), "sách")

# ---- Đánh giá nhanh (số liệu cho báo cáo) ----
K = 5
same_author = same_genre = n_genre = 0
for i, b in enumerate(books):
    g = set(b.get("genres", [])) - {"Khác"}
    for j in neighbors[i][:K]:
        same_author += books[j]["author"] == b["author"]
        if g:
            n_genre += 1
            same_genre += bool(g & set(books[j].get("genres", [])))
total = len(books) * K
print(f"Top-{K}: cùng tác giả {same_author/total:.1%} | cùng thể loại {same_genre/max(n_genre,1):.1%}")

# ---- Xem thử vài sách ----
title = {b["_id"]: b["title"] for b in books}
for i in (0, 100, 500):
    print("\nSách:", books[i]["title"], "-", books[i]["author"])
    for j in neighbors[i][:5]:
        print("   ->", books[j]["title"], "-", books[j]["author"])