const mongoose = require('mongoose');

const readerHighlightSchema = new mongoose.Schema({
  user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  book_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Book', required: true },
  location_type: { type: String, enum: ['page', 'chapter'], required: true },
  location_number: { type: Number, min: 1, required: true },
  start_offset: { type: Number, min: 0, required: true },
  end_offset: { type: Number, min: 1, required: true },
  quote: { type: String, required: true, maxlength: 5000 },
}, { timestamps: true });

readerHighlightSchema.index({
  user_id: 1,
  book_id: 1,
  location_type: 1,
  location_number: 1,
  start_offset: 1,
});

module.exports = mongoose.model('ReaderHighlight', readerHighlightSchema);
