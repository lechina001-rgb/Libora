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
