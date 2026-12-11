const mongoose = require('mongoose');
const path = require('node:path');
const User = require('../models/User');
const Book = require('../models/Book');
const BookPage = require('../models/BookPage');
const Favorite = require('../models/Favorite');
const ReaderHighlight = require('../models/ReaderHighlight');
const ReadingProgress = require('../models/ReadingProgress');
const Recommendation = require('../models/Recommendation');
const Review = require('../models/Review');
const { splitBookText, decodeBookText } = require('../bookContent');

const validId = (id) => mongoose.Types.ObjectId.isValid(id);

exports.stats = async (req, res) => {
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const [users, books, reviews, readable, missingCovers, otherGenreBooks, hiddenReviews, newUsers, booksByGenre] = await Promise.all([
    User.countDocuments(), Book.countDocuments(), Review.countDocuments(),
    Book.countDocuments({ reading_enabled: true }),
    Book.countDocuments({ $or: [{ cover_url: { $exists: false } }, { cover_url: null }, { cover_url: '' }] }),
    Book.countDocuments({ $or: [{ genres: 'Khác' }, { genre: 'Khác' }] }),
    Review.countDocuments({ is_hidden: true }),
    User.countDocuments({ createdAt: { $gte: sevenDaysAgo } }),
    Book.aggregate([
      { $unwind: '$genres' },
      { $match: { genres: { $nin: [null, ''] } } },
      { $group: { _id: '$genres', count: { $sum: 1 } } },
      { $sort: { count: -1, _id: 1 } },
    ]),
  ]);
  res.json({
    users,
    books,
    reviews,
    readable_books: readable,
    missing_cover_books: missingCovers,
    other_genre_books: otherGenreBooks,
    hidden_reviews: hiddenReviews,
    new_users_7d: newUsers,
    books_by_genre: booksByGenre.map((item) => ({ name: item._id, count: item.count })),
  });
};

exports.listUsers = async (req, res) => {
  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(parseInt(req.query.limit) || 20, 100);
  const filter = {};
  if (req.query.q) {
    const rx = new RegExp(String(req.query.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: rx }, { email: rx }];
  }
  const [items, total] = await Promise.all([
    User.find(filter).select('-password_hash').sort({ createdAt: -1 })
      .skip((page - 1) * limit).limit(limit).lean(),
    User.countDocuments(filter),
  ]);
  res.json({ items, total, page, pages: Math.ceil(total / limit) });
};

exports.listBooks = async (req, res) => {
  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(parseInt(req.query.limit) || 20, 50);
  const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const filterType = typeof req.query.filter === 'string' ? req.query.filter : 'all';
  const validFilters = ['all', 'missing-cover', 'missing-content', 'other-genre'];
  if (!validFilters.includes(filterType))
    return res.status(400).json({ message: 'Bộ lọc sách không hợp lệ' });

  const filter = {};
  if (query) {
    const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const match = new RegExp(escaped, 'i');
    filter.$or = [{ title: match }, { author: match }];
  }
  if (filterType === 'missing-cover') {
    filter.$or = [{ cover_url: { $exists: false } }, { cover_url: null }, { cover_url: '' }];
  } else if (filterType === 'missing-content') {
    filter.$or = [
      { page_count: { $exists: false } },
      { page_count: null },
      { page_count: { $lte: 0 } },
    ];
  } else if (filterType === 'other-genre') {
    filter.$or = [{ genres: 'Khác' }, { genre: 'Khác' }];
  }

  const [items, total] = await Promise.all([
    Book.find(filter).sort({ book_no: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Book.countDocuments(filter),
  ]);
  res.json({ items, total, page, pages: Math.ceil(total / limit) });
};

function normalizeCoverUrl(value) {
  if (typeof value !== 'string') return { error: 'URL ảnh bìa không hợp lệ' };
  const coverUrl = value.trim();
  const isWebUrl = /^https?:\/\/\S+$/i.test(coverUrl);
  const isLocalCover = /^\/api\/covers\/[A-Za-z0-9._-]+$/.test(coverUrl);
  if (coverUrl && !isWebUrl && !isLocalCover)
    return { error: 'URL ảnh bìa phải là liên kết HTTP(S) hợp lệ' };
  return { value: coverUrl || null };
}

exports.createBook = async (req, res) => {
  const body = req.body || {};
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const author = typeof body.author === 'string' ? body.author.trim() : '';
  if (!title || !author)
    return res.status(400).json({ message: 'Tên sách và tác giả là bắt buộc' });
  let genres = body.genres;
  if (typeof genres === 'string') {
    try {
      const parsed = JSON.parse(genres);
      genres = Array.isArray(parsed) ? parsed : genres.split(',');
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      genres = genres.split(',');
    }
  }
  if (genres === undefined) genres = [];
  if (!Array.isArray(genres) || genres.some((genre) => typeof genre !== 'string'))
    return res.status(400).json({ message: 'Thể loại sách không hợp lệ' });
  genres = genres.map((genre) => genre.trim()).filter(Boolean);

  if (['form', 'description'].some((field) => body[field] !== undefined && typeof body[field] !== 'string'))
    return res.status(400).json({ message: 'Thông tin sách không hợp lệ' });
  let requestedReadingEnabled = body.reading_enabled;
  if (requestedReadingEnabled === 'true') requestedReadingEnabled = true;
  if (requestedReadingEnabled === 'false') requestedReadingEnabled = false;
  if (requestedReadingEnabled !== undefined && typeof requestedReadingEnabled !== 'boolean')
    return res.status(400).json({ message: 'Trạng thái đọc sách không hợp lệ' });

  const cover = body.cover_url === undefined
    ? { value: null }
    : normalizeCoverUrl(body.cover_url);
  if (cover.error) return res.status(400).json({ message: cover.error });

  let pages = [];
  if (req.file) {
    if (path.extname(req.file.originalname).toLowerCase() !== '.txt' ||
        !['text/plain', 'application/octet-stream'].includes(req.file.mimetype))
      return res.status(415).json({ message: 'Chỉ chấp nhận tệp văn bản .txt' });

    let text;
    try {
      text = decodeBookText(req.file.buffer);
    } catch (error) {
      if (error instanceof TypeError)
        return res.status(400).json({ message: 'Tệp không phải văn bản UTF-8 hợp lệ' });
      throw error;
    }
    pages = splitBookText(text);
    if (!pages.length) return res.status(400).json({ message: 'Tệp không có nội dung để nhập' });
  }

  const lastBook = await Book.findOne({ book_no: { $type: 'number' } })
    .sort({ book_no: -1 }).select('book_no').lean();
  const book = await Book.create({
    book_no: (lastBook?.book_no || 0) + 1,
    title,
    author,
    form: typeof body.form === 'string' ? body.form.trim() : '',
    description: typeof body.description === 'string' ? body.description.trim() : '',
    genres,
    cover_url: cover.value,
    page_count: 0,
    reading_enabled: false,
  });

  if (!pages.length) return res.status(201).json(book);

  try {
    await BookPage.insertMany(pages.map((text, index) => ({
      book_id: book._id,
      page: index + 1,
      text,
    })), { ordered: true });

    const updatedBook = await Book.findByIdAndUpdate(book._id, {
      page_count: pages.length,
      reading_enabled: requestedReadingEnabled !== false,
    }, { new: true, runValidators: true });
    if (!updatedBook) throw new Error('Không thể cập nhật trạng thái nội dung sách');
    return res.status(201).json(updatedBook);
  } catch (error) {
    try {
      await BookPage.deleteMany({ book_id: book._id });
      await Book.deleteOne({ _id: book._id });
    } catch (cleanupError) {
      console.error(`Không thể hoàn tác sách ${book._id} sau khi nhập nội dung thất bại`, cleanupError);
      throw cleanupError;
    }
    throw error;
  }
};

// PATCH /api/admin/users/:id/active  { active: true|false }
exports.setActive = async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ message: 'ID không hợp lệ' });
  if (String(req.user._id) === req.params.id)
    return res.status(400).json({ message: 'Không thể tự khóa tài khoản của mình' });
  const target = await User.findById(req.params.id).select('role');
  if (!target) return res.status(404).json({ message: 'Không tìm thấy người dùng' });
  if (target.role === 'admin')
    return res.status(400).json({ message: 'Không thể khóa tài khoản quản trị viên' });
  const user = await User.findByIdAndUpdate(
    req.params.id, { is_active: req.body?.active !== false }, { new: true }
  ).select('-password_hash');
  if (!user) return res.status(404).json({ message: 'Không tìm thấy người dùng' });
  res.json(user);
};

// PATCH /api/admin/books/:id  (chỉ cho sửa các trường an toàn)
exports.updateBook = async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ message: 'ID sách không hợp lệ' });
  const allowed = ['title', 'author', 'description', 'genres', 'form', 'cover_url', 'reading_enabled'];
  const update = {};
  for (const k of allowed) if (req.body && k in req.body) update[k] = req.body[k];
  if (!Object.keys(update).length) return res.status(400).json({ message: 'Không có gì để cập nhật' });
  if ('cover_url' in update) {
    const cover = normalizeCoverUrl(update.cover_url);
    if (cover.error) return res.status(400).json({ message: cover.error });
    update.cover_url = cover.value;
  }
  const book = await Book.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true });
  if (!book) return res.status(404).json({ message: 'Không tìm thấy sách' });
  res.json(book);
};

exports.deleteBook = async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ message: 'ID sách không hợp lệ' });
  const book = await Book.findById(req.params.id).select('_id').lean();
  if (!book) return res.status(404).json({ message: 'Không tìm thấy sách' });

  await Promise.all([
    BookPage.deleteMany({ book_id: book._id }),
    Favorite.deleteMany({ book_id: book._id }),
    ReaderHighlight.deleteMany({ book_id: book._id }),
    ReadingProgress.deleteMany({ book_id: book._id }),
    Recommendation.updateMany(
      { 'similar.book_id': book._id },
      { $pull: { similar: { book_id: book._id } } }
    ),
    Recommendation.deleteMany({ book_id: book._id }),
    Review.deleteMany({ book_id: book._id }),
  ]);
  await Book.deleteOne({ _id: book._id });

  res.json({ message: 'Sách đã được xóa' });
};

// GET /api/admin/reviews  (mới nhất, kể cả đã ẩn)
exports.listReviews = async (req, res) => {
  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(parseInt(req.query.limit) || 20, 100);
  const [rows, total] = await Promise.all([
    Review.find().sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit)
      .populate('user_id', 'name email').populate('book_id', 'title').lean(),
    Review.countDocuments(),
  ]);
  res.json({ items: rows, total, page, pages: Math.ceil(total / limit) });
};
