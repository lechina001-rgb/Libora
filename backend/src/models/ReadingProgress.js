const mongoose = require('mongoose');

const progressSchema = new mongoose.Schema({
  user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  book_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Book', required: true },
  last_page: { type: Number, default: 1 },
  finished: { type: Boolean, default: false },
}, { timestamps: true });
progressSchema.index({ user_id: 1, book_id: 1 }, { unique: true });

module.exports = mongoose.model('ReadingProgress', progressSchema, 'reading_progress');
