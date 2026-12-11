#!/bin/bash
set -e
cd ~/Libora-v2/backend

# Sao lưu code cũ (nếu có) rồi tạo thư mục
[ -d src ] && cp -r src "src_backup_$(date +%H%M%S)"
mkdir -p src/{config,models,controllers,routes,middleware}

########## config/db.js ##########
cat > src/config/db.js <<'EOF'
const mongoose = require('mongoose');

module.exports = async function connectDB() {
  await mongoose.connect(process.env.MONGO_URI);
  console.log('Đã kết nối MongoDB:', mongoose.connection.name);
};
EOF

########## models ##########
cat > src/models/Book.js <<'EOF'
const mongoose = require('mongoose');

const bookSchema = new mongoose.Schema({
  book_no: Number,
  title: { type: String, required: true },
  author: { type: String, required: true },
  form: String,
  genres: [String],
  genre: String,
  genre_source: String,
  description: String,
  source_url: String,
  cover_url: String,
  length: Number,
  page_count: Number,
  reading_enabled: { type: Boolean, default: true },
  rating_avg: { type: Number, default: 0 },
  rating_count: { type: Number, default: 0 },
}, { timestamps: true });

bookSchema.index({ title: 'text', author: 'text' });
bookSchema.index({ genres: 1 });
bookSchema.index({ author: 1 });

module.exports = mongoose.model('Book', bookSchema);
EOF

cat > src/models/BookPage.js <<'EOF'
const mongoose = require('mongoose');

const bookPageSchema = new mongoose.Schema({
  book_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Book', required: true },
  page: { type: Number, required: true },
  text: { type: String, required: true },
});
bookPageSchema.index({ book_id: 1, page: 1 }, { unique: true });

module.exports = mongoose.model('BookPage', bookPageSchema, 'book_pages');
EOF

cat > src/models/User.js <<'EOF'
const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password_hash: { type: String, required: true },
  role: { type: String, enum: ['user', 'admin'], default: 'user' },
  favorite_genres: [String],
  is_active: { type: Boolean, default: true },
}, { timestamps: true });

module.exports = mongoose.model('User', userSchema);
EOF

cat > src/models/Review.js <<'EOF'
const mongoose = require('mongoose');

const reviewSchema = new mongoose.Schema({
  user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  book_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Book', required: true },
  rating: { type: Number, min: 1, max: 5, required: true },
  comment: { type: String, maxlength: 2000, default: '' },
  is_hidden: { type: Boolean, default: false },
}, { timestamps: true });
reviewSchema.index({ user_id: 1, book_id: 1 }, { unique: true });
reviewSchema.index({ book_id: 1, createdAt: -1 });

module.exports = mongoose.model('Review', reviewSchema);
EOF

cat > src/models/Favorite.js <<'EOF'
const mongoose = require('mongoose');

const favoriteSchema = new mongoose.Schema({
  user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  book_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Book', required: true },
}, { timestamps: true });
favoriteSchema.index({ user_id: 1, book_id: 1 }, { unique: true });

module.exports = mongoose.model('Favorite', favoriteSchema);
EOF

cat > src/models/ReadingProgress.js <<'EOF'
const mongoose = require('mongoose');

const progressSchema = new mongoose.Schema({
  user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  book_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Book', required: true },
  last_page: { type: Number, default: 1 },
  finished: { type: Boolean, default: false },
}, { timestamps: true });
progressSchema.index({ user_id: 1, book_id: 1 }, { unique: true });

module.exports = mongoose.model('ReadingProgress', progressSchema, 'reading_progress');
EOF

cat > src/models/Recommendation.js <<'EOF'
const mongoose = require('mongoose');

const recSchema = new mongoose.Schema({
  book_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Book', required: true, unique: true },
  similar: [{
    _id: false,
    book_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Book' },
    score: Number,
  }],
}, { timestamps: true });

module.exports = mongoose.model('Recommendation', recSchema);
EOF

########## middleware/auth.js ##########
cat > src/middleware/auth.js <<'EOF'
const jwt = require('jsonwebtoken');
const User = require('../models/User');

const getToken = (req) => {
  const h = req.headers.authorization || '';
  return h.startsWith('Bearer ') ? h.slice(7) : null;
};

async function loadUser(token) {
  const { id } = jwt.verify(token, process.env.JWT_SECRET);
  const user = await User.findById(id).select('-password_hash');
  return user && user.is_active ? user : null;
}

// Khách vẫn đi qua; có token hợp lệ thì gắn req.user
async function optionalAuth(req, res, next) {
  const token = getToken(req);
  if (token) {
    try { req.user = await loadUser(token); } catch (_) { /* coi như khách */ }
  }
  next();
}

async function requireAuth(req, res, next) {
  const token = getToken(req);
  if (!token) return res.status(401).json({ message: 'Bạn cần đăng nhập' });
  try {
    const user = await loadUser(token);
    if (!user) return res.status(403).json({ message: 'Tài khoản không khả dụng' });
    req.user = user;
    next();
  } catch (_) {
    res.status(401).json({ message: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn' });
  }
}

const requireRole = (...roles) => (req, res, next) =>
  roles.includes(req.user?.role)
    ? next()
    : res.status(403).json({ message: 'Bạn không có quyền thực hiện thao tác này' });

module.exports = { optionalAuth, requireAuth, requireRole };
EOF

########## controllers ##########
cat > src/controllers/authController.js <<'EOF'
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');

const sign = (user) =>
  jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });

const publicUser = (u) => ({
  id: u._id, name: u.name, email: u.email, role: u.role, favorite_genres: u.favorite_genres,
});

exports.register = async (req, res) => {
  const { name, email, password, favorite_genres } = req.body || {};
  if (!name || !email || !password || password.length < 6)
    return res.status(400).json({ message: 'Thông tin chưa hợp lệ (mật khẩu tối thiểu 6 ký tự)' });
  if (await User.findOne({ email: email.toLowerCase() }))
    return res.status(409).json({ message: 'Email đã được sử dụng' });

  const user = await User.create({
    name,
    email,
    password_hash: await bcrypt.hash(password, 10),
    favorite_genres: Array.isArray(favorite_genres) ? favorite_genres : [],
    role: 'user', // không bao giờ nhận role từ client
  });
  res.status(201).json({ token: sign(user), user: publicUser(user) });
};

exports.login = async (req, res) => {
  const { email = '', password = '' } = req.body || {};
  const user = await User.findOne({ email: String(email).toLowerCase() });
  const ok = user && (await bcrypt.compare(String(password), user.password_hash));
  if (!ok) return res.status(401).json({ message: 'Email hoặc mật khẩu không đúng' });
  if (!user.is_active) return res.status(403).json({ message: 'Tài khoản đã bị khóa' });
  res.json({ token: sign(user), user: publicUser(user) });
};

exports.me = (req, res) => res.json(publicUser(req.user));

exports.updateMe = async (req, res) => {
  const { name, favorite_genres } = req.body || {};
  if (name) req.user.name = String(name).trim();
  if (Array.isArray(favorite_genres)) req.user.favorite_genres = favorite_genres;
  await req.user.save();
  res.json(publicUser(req.user));
};
EOF

cat > src/controllers/bookController.js <<'EOF'
const mongoose = require('mongoose');
const Book = require('../models/Book');
const BookPage = require('../models/BookPage');
const Recommendation = require('../models/Recommendation');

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
    text: page.text,
    guest_limit: req.user ? null : GUEST_FREE_PAGES,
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
EOF

cat > src/controllers/meController.js <<'EOF'
const mongoose = require('mongoose');
const Book = require('../models/Book');
const Favorite = require('../models/Favorite');
const ReadingProgress = require('../models/ReadingProgress');
const Recommendation = require('../models/Recommendation');

const validId = (id) => mongoose.Types.ObjectId.isValid(id);
const CARD = 'title author genres cover_url rating_avg rating_count page_count reading_enabled';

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
EOF

cat > src/controllers/reviewController.js <<'EOF'
const mongoose = require('mongoose');
const Book = require('../models/Book');
const Review = require('../models/Review');

const validId = (id) => mongoose.Types.ObjectId.isValid(id);

async function recalc(bookId) {
  const [agg] = await Review.aggregate([
    { $match: { book_id: new mongoose.Types.ObjectId(String(bookId)), is_hidden: false } },
    { $group: { _id: null, avg: { $avg: '$rating' }, count: { $sum: 1 } } },
  ]);
  await Book.updateOne(
    { _id: bookId },
    { rating_avg: agg ? Math.round(agg.avg * 10) / 10 : 0, rating_count: agg ? agg.count : 0 }
  );
}

// GET /api/reviews/book/:bookId?page=1&limit=10
exports.listByBook = async (req, res) => {
  const { bookId } = req.params;
  if (!validId(bookId)) return res.status(400).json({ message: 'ID sách không hợp lệ' });
  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(parseInt(req.query.limit) || 10, 50);

  const filter = { book_id: bookId, is_hidden: false };
  const [rows, total] = await Promise.all([
    Review.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit)
      .populate('user_id', 'name').lean(),
    Review.countDocuments(filter),
  ]);

  let mine = null;
  if (req.user) {
    mine = await Review.findOne({ book_id: bookId, user_id: req.user._id }).lean();
  }
  res.json({
    items: rows.map((r) => ({
      _id: r._id, rating: r.rating, comment: r.comment, createdAt: r.createdAt,
      user: { name: r.user_id?.name || 'Ẩn danh' },
    })),
    total, page, pages: Math.ceil(total / limit), mine,
  });
};

// POST /api/reviews/book/:bookId  { rating, comment }  (tạo mới hoặc sửa review của mình)
exports.createOrUpdate = async (req, res) => {
  const { bookId } = req.params;
  if (!validId(bookId)) return res.status(400).json({ message: 'ID sách không hợp lệ' });
  if (!(await Book.exists({ _id: bookId })))
    return res.status(404).json({ message: 'Không tìm thấy sách' });

  const rating = parseInt(req.body?.rating);
  if (!(rating >= 1 && rating <= 5))
    return res.status(400).json({ message: 'Điểm đánh giá phải từ 1 đến 5' });
  const comment = String(req.body?.comment || '').trim().slice(0, 2000);

  const review = await Review.findOneAndUpdate(
    { user_id: req.user._id, book_id: bookId },
    { $set: { rating, comment, is_hidden: false } },
    { upsert: true, new: true, setDefaultsOnInsert: true, runValidators: true }
  ).lean();
  await recalc(bookId);
  res.status(201).json(review);
};

// DELETE /api/reviews/:id  (chủ review hoặc admin)
exports.remove = async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ message: 'ID không hợp lệ' });
  const review = await Review.findById(req.params.id);
  if (!review) return res.status(404).json({ message: 'Không tìm thấy đánh giá' });
  if (!review.user_id.equals(req.user._id) && req.user.role !== 'admin')
    return res.status(403).json({ message: 'Bạn không có quyền xóa đánh giá này' });
  await review.deleteOne();
  await recalc(review.book_id);
  res.json({ deleted: true });
};

// PATCH /api/reviews/:id/hide  { hidden: true|false }  (admin)
exports.hide = async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ message: 'ID không hợp lệ' });
  const hidden = req.body?.hidden !== false;
  const review = await Review.findByIdAndUpdate(req.params.id, { is_hidden: hidden }, { new: true });
  if (!review) return res.status(404).json({ message: 'Không tìm thấy đánh giá' });
  await recalc(review.book_id);
  res.json({ _id: review._id, is_hidden: review.is_hidden });
};
EOF

cat > src/controllers/adminController.js <<'EOF'
const mongoose = require('mongoose');
const User = require('../models/User');
const Book = require('../models/Book');
const Review = require('../models/Review');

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
  const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
  const author = typeof req.body?.author === 'string' ? req.body.author.trim() : '';
  if (!title || !author)
    return res.status(400).json({ message: 'Tên sách và tác giả là bắt buộc' });
  if (req.body?.genres !== undefined &&
      (!Array.isArray(req.body.genres) || req.body.genres.some((genre) => typeof genre !== 'string')))
    return res.status(400).json({ message: 'Thể loại sách không hợp lệ' });
  if (['form', 'description'].some((field) => req.body?.[field] !== undefined && typeof req.body[field] !== 'string'))
    return res.status(400).json({ message: 'Thông tin sách không hợp lệ' });
  if (req.body?.reading_enabled !== undefined && typeof req.body.reading_enabled !== 'boolean')
    return res.status(400).json({ message: 'Trạng thái đọc sách không hợp lệ' });

  const cover = req.body?.cover_url === undefined
    ? { value: null }
    : normalizeCoverUrl(req.body.cover_url);
  if (cover.error) return res.status(400).json({ message: cover.error });

  const lastBook = await Book.findOne({ book_no: { $type: 'number' } })
    .sort({ book_no: -1 }).select('book_no').lean();
  const book = await Book.create({
    book_no: (lastBook?.book_no || 0) + 1,
    title,
    author,
    form: typeof req.body.form === 'string' ? req.body.form.trim() : '',
    description: typeof req.body.description === 'string' ? req.body.description.trim() : '',
    genres: req.body.genres || [],
    cover_url: cover.value,
    page_count: 0,
    reading_enabled: req.body.reading_enabled === true,
  });
  res.status(201).json(book);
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
EOF

########## routes ##########
cat > src/routes/authRoutes.js <<'EOF'
const router = require('express').Router();
const c = require('../controllers/authController');
const { requireAuth } = require('../middleware/auth');

router.post('/register', c.register);
router.post('/login', c.login);
router.get('/me', requireAuth, c.me);
router.patch('/me', requireAuth, c.updateMe);

module.exports = router;
EOF

cat > src/routes/bookRoutes.js <<'EOF'
const router = require('express').Router();
const c = require('../controllers/bookController');
const { optionalAuth } = require('../middleware/auth');

router.get('/', c.list);
router.get('/meta/genres', c.genres);            // phải đặt trước '/:id'
router.get('/:id', c.detail);
router.get('/:id/pages/:n', optionalAuth, c.readPage);
router.get('/:id/similar', c.similar);

module.exports = router;
EOF

cat > src/routes/meRoutes.js <<'EOF'
const router = require('express').Router();
const c = require('../controllers/meController');
const { requireAuth } = require('../middleware/auth');

router.use(requireAuth);

router.get('/favorites', c.listFavorites);
router.get('/favorites/ids', c.favoriteIds);
router.post('/favorites/:bookId', c.addFavorite);
router.delete('/favorites/:bookId', c.removeFavorite);

router.get('/progress', c.listProgress);
router.get('/progress/:bookId', c.getProgress);
router.put('/progress/:bookId', c.saveProgress);

router.get('/recommendations', c.recommendations);

module.exports = router;
EOF

cat > src/routes/reviewRoutes.js <<'EOF'
const router = require('express').Router();
const c = require('../controllers/reviewController');
const { optionalAuth, requireAuth, requireRole } = require('../middleware/auth');

router.get('/book/:bookId', optionalAuth, c.listByBook);
router.post('/book/:bookId', requireAuth, c.createOrUpdate);
router.delete('/:id', requireAuth, c.remove);
router.patch('/:id/hide', requireAuth, requireRole('admin'), c.hide);

module.exports = router;
EOF

cat > src/routes/adminRoutes.js <<'EOF'
const router = require('express').Router();
const c = require('../controllers/adminController');
const { requireAuth, requireRole } = require('../middleware/auth');

router.use(requireAuth, requireRole('admin'));

router.get('/stats', c.stats);
router.get('/users', c.listUsers);
router.get('/books', c.listBooks);
router.patch('/users/:id/active', c.setActive);
router.post('/books', c.createBook);
router.patch('/books/:id', c.updateBook);
router.get('/reviews', c.listReviews);

module.exports = router;
EOF

########## server.js ##########
cat > src/server.js <<'EOF'
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const connectDB = require('./config/db');

const app = express();
app.use(cors());
app.use(express.json({ limit: '1mb' }));

app.use('/api/covers', express.static(require('path').join(__dirname, '../public/covers')));

app.get('/api/health', (req, res) => res.json({ ok: true }));
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/books', require('./routes/bookRoutes'));
app.use('/api/me', require('./routes/meRoutes'));
app.use('/api/reviews', require('./routes/reviewRoutes'));
app.use('/api/admin', require('./routes/adminRoutes'));

app.use((req, res) => res.status(404).json({ message: 'Không tìm thấy đường dẫn' }));

app.use((err, req, res, next) => {
  if (err.name === 'CastError') return res.status(400).json({ message: 'Dữ liệu không hợp lệ' });
  if (err.code === 11000) return res.status(409).json({ message: 'Dữ liệu đã tồn tại' });
  console.error(err);
  res.status(500).json({ message: 'Lỗi máy chủ' });
});

const PORT = process.env.PORT || 5000;
connectDB()
  .then(() => app.listen(PORT, () => console.log(`API chạy ở http://localhost:${PORT}`)))
  .catch((e) => { console.error('Không kết nối được DB:', e.message); process.exit(1); });
EOF

########## seedAdmin.js ##########
cat > src/seedAdmin.js <<'EOF'
require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const User = require('./models/User');

(async () => {
  if (!process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD) {
    console.error('Thiếu ADMIN_EMAIL hoặc ADMIN_PASSWORD trong .env');
    process.exit(1);
  }
  await mongoose.connect(process.env.MONGO_URI);
  const email = process.env.ADMIN_EMAIL.toLowerCase();
  if (await User.findOne({ email })) {
    console.log('Admin đã tồn tại:', email);
  } else {
    await User.create({
      name: 'Quản trị viên',
      email,
      password_hash: await bcrypt.hash(process.env.ADMIN_PASSWORD, 10),
      role: 'admin',
    });
    console.log('Đã tạo admin:', email);
  }
  process.exit(0);
})();
EOF

echo "XONG. Các file đã được tạo trong $(pwd)/src"
find src -name "*.js" -not -path "src_backup*" | sort

