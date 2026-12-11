const mongoose = require('mongoose');
const Book = require('../models/Book');
const BookPage = require('../models/BookPage');
const Recommendation = require('../models/Recommendation');
const { extractChapters, stripChapterMarkers } = require('../chapterParser');

const GUEST_FREE_PAGES = 3;
const validId = (id) => mongoose.Types.ObjectId.isValid(id);

// GET /api/books?q=&genre=&form=&author=&page=1&limit=20&sort=newest|rating|title
exports.list = async (req, res) => {
  const { q, genre, form, author, sort = 'newest' } = req.query;
  const query = typeof q === 'string' ? q.trim() : '';
  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(parseInt(req.query.limit) || 20, 50);

  const filter = {};
  if (query) filter.$text = { $search: query };
  if (genre) filter.genres = genre;
  if (form) filter.form = form;
  if (author) filter.author = author;

  const sorts = {
    newest: { book_no: -1 },
    rating: { rating_avg: -1, rating_count: -1, _id: 1 },
    title: { title: 1, _id: 1 },
  };
  const selectedSort = sorts[sort] || sorts.newest;
  const sortOrder = query
    ? { score: { $meta: 'textScore' }, ...selectedSort }
    : selectedSort;

  const [items, total] = await Promise.all([
    Book.find(filter).sort(sortOrder)
      .skip((page - 1) * limit).limit(limit).lean(),
    Book.countDocuments(filter),
  ]);
  res.json({ items, total, page, pages: Math.ceil(total / limit) });
};

// GET /api/books/:id
exports.detail = async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ message: 'ID sách không hợp lệ' });
  const book = await Book.findById(req.params.id).lean();
  if (!book) return res.status(404).json({ message: 'Không tìm thấy sách' });
  res.json(book);
};

// GET /api/books/:id/pages/:n  (khách chỉ đọc thử GUEST_FREE_PAGES trang)
exports.readPage = async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ message: 'ID sách không hợp lệ' });

  const book = await Book.findById(req.params.id).lean();
  if (!book || !book.reading_enabled)
    return res.status(404).json({ message: 'Sách chưa có nội dung để đọc' });

  const n = parseInt(req.params.n) || 1;
  if (n < 1 || n > book.page_count)
    return res.status(404).json({ message: 'Không có trang này' });

  if (!req.user && n > GUEST_FREE_PAGES)
    return res.status(401).json({ message: 'Đăng nhập để đọc tiếp', need_login: true });

  const page = await BookPage.findOne({ book_id: book._id, page: n }).lean();
  if (!page) return res.status(404).json({ message: 'Không có trang này' });

  res.json({
    page: n,
    total: book.page_count,
    text: stripChapterMarkers(page.text),
    guest_limit: req.user ? null : GUEST_FREE_PAGES,
  });
};

// GET /api/books/:id/chapters
exports.listChapters = async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ message: 'ID sách không hợp lệ' });

  const book = await Book.findById(req.params.id).select('reading_enabled').lean();
  if (!book) return res.status(404).json({ message: 'Không tìm thấy sách' });
  if (!book.reading_enabled) return res.json([]);

  const pages = await BookPage.find({ book_id: book._id }).select('page text').sort({ page: 1 }).lean();
  const chapters = extractChapters(pages).map(({ number, title, start_page, end_page, page_count }) => ({
    number, title, start_page, end_page, page_count,
  }));
  res.json(chapters);
};

// GET /api/books/:id/chapters/:n
exports.readChapter = async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ message: 'ID sách không hợp lệ' });

  const chapterNumber = Number(req.params.n);
  if (!Number.isInteger(chapterNumber) || chapterNumber < 1)
    return res.status(400).json({ message: 'Số chương không hợp lệ' });

  const book = await Book.findById(req.params.id).select('reading_enabled').lean();
  if (!book || !book.reading_enabled)
    return res.status(404).json({ message: 'Sách chưa có nội dung để đọc' });

  const pages = await BookPage.find({ book_id: book._id }).select('page text').sort({ page: 1 }).lean();
  const chapter = extractChapters(pages).find((item) => item.number === chapterNumber);
  if (!chapter) return res.status(404).json({ message: 'Không tìm thấy chương này' });

  const lines = req.user
    ? chapter.lines
    : chapter.lines.filter((line) => line.page <= GUEST_FREE_PAGES);
  if (!req.user && lines.length === 0)
    return res.status(401).json({ message: 'Đăng nhập để đọc chương này', need_login: true });

  res.json({
    number: chapter.number,
    title: chapter.title,
    start_page: chapter.start_page,
    end_page: chapter.end_page,
    page_count: chapter.page_count,
    text: lines.map((line) => line.text).join('\n'),
    line_pages: lines.map((line) => line.page),
    guest_limit: req.user ? null : GUEST_FREE_PAGES,
    is_preview: !req.user && chapter.end_page > GUEST_FREE_PAGES,
  });
};

// GET /api/books/meta/genres
exports.genres = async (req, res) => {
  const rows = await Book.aggregate([
    { $unwind: '$genres' },
    { $group: { _id: '$genres', count: { $sum: 1 } } },
    { $sort: { count: -1 } },
  ]);
  res.json(rows.map((r) => ({ name: r._id, count: r.count })));
};

// GET /api/books/:id/similar?limit=10
exports.similar = async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ message: 'ID sách không hợp lệ' });

  const limit = Math.min(parseInt(req.query.limit) || 10, 12);
  const rec = await Recommendation.findOne({ book_id: req.params.id }).lean();
  if (!rec) return res.json([]);

  const picked = rec.similar.slice(0, limit);
  const books = await Book.find({ _id: { $in: picked.map((s) => s.book_id) } })
    .select('title author genres cover_url rating_avg page_count reading_enabled')
    .lean();
  const byId = new Map(books.map((b) => [String(b._id), b]));

  res.json(
    picked.map((s) => ({ ...byId.get(String(s.book_id)), score: s.score })).filter((b) => b._id)
  );
};
