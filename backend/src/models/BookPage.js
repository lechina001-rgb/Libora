const mongoose = require('mongoose');

const bookPageSchema = new mongoose.Schema({
  book_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Book', required: true },
  page: { type: Number, required: true },
  text: { type: String, required: true },
});
bookPageSchema.index({ book_id: 1, page: 1 }, { unique: true });

module.exports = mongoose.model('BookPage', bookPageSchema, 'book_pages');
