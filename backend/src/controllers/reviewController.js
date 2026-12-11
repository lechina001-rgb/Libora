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
