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
