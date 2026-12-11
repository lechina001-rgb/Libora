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
