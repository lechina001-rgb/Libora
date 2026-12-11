const mongoose = require('mongoose');
const Book = require('../models/Book');
const BookPage = require('../models/BookPage');
const Favorite = require('../models/Favorite');
const ReaderHighlight = require('../models/ReaderHighlight');
const ReadingProgress = require('../models/ReadingProgress');
const Recommendation = require('../models/Recommendation');
const { extractChapters, stripChapterMarkers } = require('../chapterParser');
const { MAX_HIGHLIGHT_LENGTH, isValidHighlightSelection } = require('../readerHighlightUtils');

const validId = (id) => mongoose.Types.ObjectId.isValid(id);
const CARD = 'title author genres cover_url rating_avg rating_count page_count reading_enabled';
const validHighlightLocation = (type, number) => (
  ['page', 'chapter'].includes(type) && Number.isInteger(number) && number >= 1
);

async function getHighlightSourceText(bookId, locationType, locationNumber) {
  if (locationType === 'page') {
    const page = await BookPage.findOne({ book_id: bookId, page: locationNumber }).select('text').lean();
    return page ? stripChapterMarkers(page.text) : null;
  }

  const pages = await BookPage.find({ book_id: bookId }).select('page text').sort({ page: 1 }).lean();
  return extractChapters(pages)[locationNumber - 1]?.text ?? null;
}

async function booksInOrder(ids) {
  const books = await Book.find({ _id: { $in: ids } }).select(CARD).lean();
  const m = new Map(books.map((b) => [String(b._id), b]));
  return ids.map((id) => m.get(String(id))).filter(Boolean);
}

/* ---------- Yêu thích ---------- */
exports.listFavorites = async (req, res) => {
  const favs = await Favorite.find({ user_id: req.user._id }).sort({ createdAt: -1 }).lean();
  res.json(await booksInOrder(favs.map((f) => f.book_id)));
};

exports.favoriteIds = async (req, res) => {
  const favs = await Favorite.find({ user_id: req.user._id }).select('book_id').lean();
  res.json(favs.map((f) => String(f.book_id)));
};

exports.addFavorite = async (req, res) => {
  const { bookId } = req.params;
  if (!validId(bookId)) return res.status(400).json({ message: 'ID sách không hợp lệ' });
  if (!(await Book.exists({ _id: bookId })))
    return res.status(404).json({ message: 'Không tìm thấy sách' });

  await Favorite.updateOne(
    { user_id: req.user._id, book_id: bookId },
    { $setOnInsert: { user_id: req.user._id, book_id: bookId } },
    { upsert: true }
  );
  res.status(201).json({ favorited: true });
};

exports.removeFavorite = async (req, res) => {
  const { bookId } = req.params;
  if (!validId(bookId)) return res.status(400).json({ message: 'ID sách không hợp lệ' });
  await Favorite.deleteOne({ user_id: req.user._id, book_id: bookId });
  res.json({ favorited: false });
};

/* ---------- Tiến độ đọc ---------- */
exports.listProgress = async (req, res) => {
  const rows = await ReadingProgress.find({ user_id: req.user._id })
    .sort({ updatedAt: -1 }).limit(30).lean();
  const books = await booksInOrder(rows.map((r) => r.book_id));
  const byId = new Map(rows.map((r) => [String(r.book_id), r]));
  res.json(books.map((b) => ({
    ...b,
    last_page: byId.get(String(b._id)).last_page,
    finished: byId.get(String(b._id)).finished,
  })));
};

exports.getProgress = async (req, res) => {
  const { bookId } = req.params;
  if (!validId(bookId)) return res.status(400).json({ message: 'ID sách không hợp lệ' });
  const p = await ReadingProgress.findOne({ user_id: req.user._id, book_id: bookId }).lean();
  res.json(p ? { last_page: p.last_page, finished: p.finished } : { last_page: 1, finished: false });
};

exports.saveProgress = async (req, res) => {
  const { bookId } = req.params;
  if (!validId(bookId)) return res.status(400).json({ message: 'ID sách không hợp lệ' });
  const book = await Book.findById(bookId).select('page_count').lean();
  if (!book) return res.status(404).json({ message: 'Không tìm thấy sách' });

  const last_page = Math.min(Math.max(parseInt(req.body?.last_page) || 1, 1), book.page_count || 1);
  const finished = last_page >= (book.page_count || 1);

  const p = await ReadingProgress.findOneAndUpdate(
    { user_id: req.user._id, book_id: bookId },
    { $set: { last_page, finished } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  ).lean();
  res.json({ last_page: p.last_page, finished: p.finished });
};

exports.removeProgress = async (req, res) => {
  const { bookId } = req.params;
  if (!validId(bookId)) return res.status(400).json({ message: 'ID sách không hợp lệ' });
  await ReadingProgress.deleteOne({ user_id: req.user._id, book_id: bookId });
  res.json({ removed: true });
};

/* ---------- Dấu đánh dấu khi đọc ---------- */
exports.listHighlights = async (req, res) => {
  const { bookId, locationType } = req.params;
  const locationNumber = Number(req.params.locationNumber);
  if (!validId(bookId) || !validHighlightLocation(locationType, locationNumber))
    return res.status(400).json({ message: 'Vị trí đánh dấu không hợp lệ' });

  const rows = await ReaderHighlight.find({
    user_id: req.user._id,
    book_id: bookId,
    location_type: locationType,
    location_number: locationNumber,
  }).sort({ start_offset: 1 }).lean();
  res.json(rows);
};

exports.createHighlight = async (req, res) => {
  const {
    book_id,
    location_type,
    location_number,
    start_offset,
    end_offset,
    quote,
  } = req.body || {};
  if (
    !validId(book_id)
    || !validHighlightLocation(location_type, location_number)
    || !Number.isInteger(start_offset)
    || !Number.isInteger(end_offset)
    || typeof quote !== 'string'
    || !quote.trim()
    || quote.length > MAX_HIGHLIGHT_LENGTH
  ) {
    return res.status(400).json({ message: 'Đoạn đánh dấu không hợp lệ' });
  }

  const sourceText = await getHighlightSourceText(book_id, location_type, location_number);
  if (sourceText === null)
    return res.status(404).json({ message: 'Không tìm thấy trang hoặc chương này' });

  if (!isValidHighlightSelection(sourceText, start_offset, end_offset, quote))
    return res.status(400).json({ message: 'Đoạn văn bản đã thay đổi, hãy chọn lại đoạn cần đánh dấu' });

  const highlight = await ReaderHighlight.create({
    user_id: req.user._id,
    book_id,
    location_type,
    location_number,
    start_offset,
    end_offset,
    quote,
  });
  res.status(201).json(highlight);
};

exports.removeHighlight = async (req, res) => {
  if (!validId(req.params.highlightId))
    return res.status(400).json({ message: 'Dấu đánh dấu không hợp lệ' });

  const result = await ReaderHighlight.deleteOne({
    _id: req.params.highlightId,
    user_id: req.user._id,
  });
  if (!result.deletedCount)
    return res.status(404).json({ message: 'Không tìm thấy dấu đánh dấu này' });
  res.status(204).end();
};

/* ---------- Gợi ý "Dành cho bạn" ---------- */
exports.recommendations = async (req, res) => {
  const limit = Math.min(parseInt(req.query.limit) || 12, 30);
  const uid = req.user._id;

  const [favs, progs] = await Promise.all([
    Favorite.find({ user_id: uid }).sort({ createdAt: -1 }).limit(30).lean(),
    ReadingProgress.find({ user_id: uid }).sort({ updatedAt: -1 }).limit(30).lean(),
  ]);
  const seedIds = [...new Set([...favs, ...progs].map((x) => String(x.book_id)))];
  const known = new Set(seedIds);

  // 1) Cộng điểm các sách tương tự của sách đã yêu thích / đã đọc
  const scores = new Map();
  if (seedIds.length) {
    const recs = await Recommendation.find({ book_id: { $in: seedIds } }).lean();
    for (const r of recs) {
      for (const s of r.similar) {
        const k = String(s.book_id);
        if (known.has(k)) continue;
        scores.set(k, (scores.get(k) || 0) + s.score);
      }
    }
  }
  let ids = [...scores.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit).map((e) => e[0]);
  const fromActivity = ids.length;

  // 2) Chưa đủ thì bù bằng thể loại người dùng đã chọn (ngẫu nhiên)
  if (ids.length < limit) {
    const filter = { _id: { $nin: [...known, ...ids] }, reading_enabled: true };
    const genres = req.user.favorite_genres || [];
    if (genres.length) filter.genres = { $in: genres };
    const pool = await Book.find(filter).limit(300).select('_id').lean();
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    ids = ids.concat(pool.slice(0, limit - ids.length).map((b) => String(b._id)));
  }

  res.json({
    reason: fromActivity ? 'based_on_activity' : 'based_on_genres',
    items: await booksInOrder(ids),
  });
};
