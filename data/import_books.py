import os, re
import pandas as pd
from pymongo import MongoClient
from dotenv import load_dotenv
from page_splitting import PAGE_SIZE, split_pages

load_dotenv()
db = MongoClient(os.environ["MONGO_URI"])["libora-v2"]

# Windows:  "D:/libora_books_clean.parquet"
# WSL:      "/mnt/d/libora_books_clean.parquet"
df = pd.read_parquet("libora_books_clean.parquet")

def complete_description(description, content, limit=300, extended_limit=1000):
    description = str(description or "").strip()
    content = str(content or "").strip()
    if not content.startswith(description):
        return description

    search_end = min(len(content), extended_limit)
    sentence_matches = [
        match.end()
        for match in re.finditer(r"[.!?](?=\s|$)", content[:search_end])
        if match.end() >= limit
    ]
    if sentence_matches:
        return content[:sentence_matches[0]].rstrip()

    if len(content) <= search_end:
        return content.rstrip()

    end = content.rfind(" ", 0, search_end)
    return content[:end if end > 0 else search_end].rstrip()


# Chỉ xóa trong database MỚI này
db.books.drop()
db.book_pages.drop()

page_buf = []
for i, r in enumerate(df.itertuples(index=False), start=1):
    pages = split_pages(r.content, PAGE_SIZE)
    genres = list(r.genres) if r.genres is not None else ["Khác"]
    book = {
        "book_no": i,
        "title": r.title,
        "author": r.author,
        "form": r.form,
        "genres": genres,
        "genre": getattr(r, "genre", genres[0]),
        "description": complete_description(r.description, r.content),
        "source_url": r.source_url,
        "cover_url": None,
        "length": int(r.length),
        "page_count": len(pages),
        "reading_enabled": bool(r.reading_enabled),
        "rating_avg": 0,
        "rating_count": 0,
    }
    book_id = db.books.insert_one(book).inserted_id
    page_buf += [{"book_id": book_id, "page": n, "text": t}
                 for n, t in enumerate(pages, start=1)]
    if len(page_buf) >= 2000:
        db.book_pages.insert_many(page_buf)
        page_buf = []
    if i % 200 == 0:
        print("Đã nạp", i, "sách")

if page_buf:
    db.book_pages.insert_many(page_buf)

db.book_pages.create_index([("book_id", 1), ("page", 1)], unique=True)
db.books.create_index([("title", "text"), ("author", "text")])
db.books.create_index("genres")
db.books.create_index("author")

print("Số sách:", db.books.count_documents({}))
print("Số trang:", db.book_pages.count_documents({}))
stats = db.command("dbstats")
print("Dung lượng dữ liệu (MB):", round(stats["dataSize"] / 1e6), "| trên đĩa (MB):", round(stats["storageSize"] / 1e6))