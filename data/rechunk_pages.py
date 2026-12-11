import argparse
import csv
import gzip
import math
import os
import sys
from collections import Counter, defaultdict
from pathlib import Path

import pandas as pd
from bson.json_util import dumps, loads
from dotenv import load_dotenv
from pymongo import MongoClient

from page_splitting import PAGE_SIZE, split_pages


DATA_DIR = Path(__file__).resolve().parent
DATABASE = "libora-v2"
OLD_PAGE_SIZE = 3000


def build_plan(db, dataset):
    books = list(db.books.find({"book_no": {"$type": "number"}}))
    books_by_number = defaultdict(list)
    for book in books:
        books_by_number[int(book["book_no"])].append(book)

    book_ids = [book["_id"] for book in books]
    pages_by_book = defaultdict(list)
    for page in db.book_pages.find({"book_id": {"$in": book_ids}}).sort([("book_id", 1), ("page", 1)]):
        pages_by_book[page["book_id"]].append(page)

    plans = []
    skipped = Counter()
    for number, row in enumerate(dataset.itertuples(index=False), start=1):
        matches = books_by_number.get(number, [])
        if len(matches) != 1:
            skipped["missing_or_duplicate_book_no"] += 1
            continue

        book = matches[0]
        content = row.content
        if not isinstance(content, str) or not content.strip():
            skipped["empty_source_content"] += 1
            continue

        old_pages = pages_by_book.get(book["_id"], [])
        old_texts = [page.get("text", "") for page in old_pages]
        expected_old_texts = split_pages(content, OLD_PAGE_SIZE)
        expected_numbers = list(range(1, len(expected_old_texts) + 1))
        actual_numbers = [page.get("page") for page in old_pages]
        if (
            old_texts != expected_old_texts
            or actual_numbers != expected_numbers
            or int(book.get("page_count") or 0) != len(expected_old_texts)
        ):
            skipped["existing_content_mismatch"] += 1
            continue

        new_texts = split_pages(content, PAGE_SIZE)
        if new_texts == old_texts:
            skipped["already_at_target_size"] += 1
            continue

        plans.append({
            "book": book,
            "old_pages": old_pages,
            "old_texts": old_texts,
            "new_texts": new_texts,
            "old_page_count": len(old_texts),
            "new_page_count": len(new_texts),
        })

    progress_by_book = defaultdict(list)
    target_ids = [plan["book"]["_id"] for plan in plans]
    for progress in db.reading_progress.find({"book_id": {"$in": target_ids}}):
        progress_by_book[progress["book_id"]].append(progress)
    for plan in plans:
        plan["old_progress"] = progress_by_book.get(plan["book"]["_id"], [])

    return plans, skipped, len(books)


def write_report(path, plans):
    if not path:
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("x", encoding="utf-8-sig", newline="") as output:
        writer = csv.DictWriter(output, fieldnames=[
            "book_no", "title", "author", "old_pages", "new_pages", "progress_records",
        ])
        writer.writeheader()
        for plan in plans:
            book = plan["book"]
            writer.writerow({
                "book_no": book["book_no"],
                "title": book.get("title", ""),
                "author": book.get("author", ""),
                "old_pages": plan["old_page_count"],
                "new_pages": plan["new_page_count"],
                "progress_records": len(plan["old_progress"]),
            })


def write_and_verify_backup(path, plans):
    if path.exists():
        raise FileExistsError(f"Backup already exists: {path}")
    path.parent.mkdir(parents=True, exist_ok=True)

    expected = Counter()
    with gzip.open(path, "wt", encoding="utf-8") as backup:
        for plan in plans:
            backup.write(dumps({"collection": "books", "document": plan["book"]}) + "\n")
            expected["books"] += 1
            for page in plan["old_pages"]:
                backup.write(dumps({"collection": "book_pages", "document": page}) + "\n")
                expected["book_pages"] += 1
            for progress in plan["old_progress"]:
                backup.write(dumps({"collection": "reading_progress", "document": progress}) + "\n")
                expected["reading_progress"] += 1

    actual = Counter()
    with gzip.open(path, "rt", encoding="utf-8") as backup:
        for line in backup:
            actual[loads(line)["collection"]] += 1
    if actual != expected:
        raise RuntimeError(f"Backup verification failed: expected {expected}, read {actual}")
    return expected


def ensure_transaction_support(client, db):
    with client.start_session() as session:
        with session.start_transaction():
            db.book_pages.find_one({}, {"_id": 1}, session=session)


def remap_progress(progress, old_page_count, new_page_count):
    if progress.get("finished"):
        return new_page_count, True

    old_page = max(1, int(progress.get("last_page") or 1))
    mapped_page = math.ceil(min(old_page, old_page_count) * new_page_count / old_page_count)
    if old_page < old_page_count and new_page_count > 1:
        mapped_page = min(mapped_page, new_page_count - 1)
    return max(1, min(mapped_page, new_page_count)), False


def replace_book_pages(db, session, plan):
    book_id = plan["book"]["_id"]
    db.book_pages.delete_many({"book_id": book_id}, session=session)
    new_documents = [
        {"book_id": book_id, "page": number, "text": text}
        for number, text in enumerate(plan["new_texts"], start=1)
    ]
    if new_documents:
        db.book_pages.insert_many(new_documents, ordered=True, session=session)

    result = db.books.update_one(
        {"_id": book_id, "page_count": plan["old_page_count"]},
        {"$set": {"page_count": plan["new_page_count"]}},
        session=session,
    )
    if result.matched_count != 1:
        raise RuntimeError(f"Book changed during migration: {book_id}")

    for progress in plan["old_progress"]:
        last_page, finished = remap_progress(
            progress, plan["old_page_count"], plan["new_page_count"]
        )
        result = db.reading_progress.update_one(
            {"_id": progress["_id"]},
            {"$set": {"last_page": last_page, "finished": finished}},
            session=session,
        )
        if result.matched_count != 1:
            raise RuntimeError(f"Reading progress changed during migration: {progress['_id']}")


def restore_plan(db, session, plan):
    book_id = plan["book"]["_id"]
    db.book_pages.delete_many({"book_id": book_id}, session=session)
    if plan["old_pages"]:
        db.book_pages.insert_many(plan["old_pages"], ordered=True, session=session)
    db.books.update_one(
        {"_id": book_id},
        {"$set": {"page_count": plan["old_page_count"]}},
        session=session,
    )
    for progress in plan["old_progress"]:
        db.reading_progress.replace_one(
            {"_id": progress["_id"]}, progress, upsert=True, session=session
        )


def verify_migration(db, plans):
    book_ids = [plan["book"]["_id"] for plan in plans]
    actual_pages = defaultdict(list)
    for page in db.book_pages.find(
        {"book_id": {"$in": book_ids}}, {"book_id": 1, "page": 1, "text": 1}
    ).sort([("book_id", 1), ("page", 1)]):
        actual_pages[page["book_id"]].append(page)

    actual_books = {
        book["_id"]: book["page_count"]
        for book in db.books.find({"_id": {"$in": book_ids}}, {"page_count": 1})
    }
    progress_ids = [
        progress["_id"]
        for plan in plans
        for progress in plan["old_progress"]
    ]
    actual_progress = {
        progress["_id"]: progress
        for progress in db.reading_progress.find({"_id": {"$in": progress_ids}})
    }
    for plan in plans:
        book_id = plan["book"]["_id"]
        pages = actual_pages.get(book_id, [])
        if [page["text"] for page in pages] != plan["new_texts"]:
            raise RuntimeError(f"Page text verification failed for book {book_id}")
        if [page["page"] for page in pages] != list(range(1, plan["new_page_count"] + 1)):
            raise RuntimeError(f"Page numbering verification failed for book {book_id}")
        if actual_books.get(book_id) != plan["new_page_count"]:
            raise RuntimeError(f"Book page_count verification failed for book {book_id}")
        for old_progress in plan["old_progress"]:
            last_page, finished = remap_progress(
                old_progress, plan["old_page_count"], plan["new_page_count"]
            )
            updated = actual_progress.get(old_progress["_id"])
            if (
                updated is None
                or updated.get("last_page") != last_page
                or updated.get("finished") != finished
            ):
                raise RuntimeError(
                    f"Reading progress verification failed for {old_progress['_id']}"
                )


def execute_migration(client, db, plans, backup_path):
    backup_counts = write_and_verify_backup(backup_path, plans)
    print(f"Verified backup: {backup_path} ({dict(backup_counts)})")
    ensure_transaction_support(client, db)

    completed = []
    try:
        with client.start_session() as session:
            for plan in plans:
                with session.start_transaction():
                    replace_book_pages(db, session, plan)
                completed.append(plan)
            verify_migration(db, plans)
    except Exception:
        if completed:
            try:
                with client.start_session() as session:
                    for plan in reversed(completed):
                        with session.start_transaction():
                            restore_plan(db, session, plan)
            except Exception as rollback_error:
                raise RuntimeError(
                    f"Migration failed and automatic rollback also failed. "
                    f"Restore from backup: {backup_path}. {rollback_error}"
                )
        raise


def main():
    parser = argparse.ArgumentParser(description="Safely re-chunk existing book pages.")
    parser.add_argument("--execute", action="store_true", help="Apply changes after creating a verified backup.")
    parser.add_argument("--backup", type=Path, help="Required backup JSONL.GZ path when using --execute.")
    parser.add_argument("--report", type=Path, help="Optional CSV plan report path.")
    args = parser.parse_args()
    if args.execute and not args.backup:
        parser.error("--backup is required with --execute")

    load_dotenv(DATA_DIR / ".env", override=True)
    mongo_uri = os.environ.get("MONGO_URI")
    if not mongo_uri:
        parser.error("MONGO_URI is not configured in data/.env")

    client = MongoClient(mongo_uri, serverSelectionTimeoutMS=10000)
    try:
        client.admin.command("ping")
        db = client[DATABASE]
        dataset = pd.read_parquet(DATA_DIR / "libora_books_clean.parquet")
        plans, skipped, book_count = build_plan(db, dataset)
        write_report(args.report, plans)

        old_pages = sum(plan["old_page_count"] for plan in plans)
        new_pages = sum(plan["new_page_count"] for plan in plans)
        print(f"Books in database: {book_count}")
        print(f"Books safe to re-chunk: {len(plans)}")
        print(f"Pages: {old_pages} -> {new_pages} at {PAGE_SIZE} characters per page")
        print(f"Reading-progress records to remap: {sum(len(plan['old_progress']) for plan in plans)}")
        print(f"Skipped records: {dict(skipped)}")
        if args.report:
            print(f"Plan report: {args.report}")

        if not args.execute:
            print("Dry run only; MongoDB was not modified.")
            return
        if not plans:
            print("No eligible pages to update.")
            return

        execute_migration(client, db, plans, args.backup)
        print("Migration and post-update verification completed.")
    finally:
        client.close()


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print(f"Page re-chunking failed: {error}", file=sys.stderr)
        raise SystemExit(1)
