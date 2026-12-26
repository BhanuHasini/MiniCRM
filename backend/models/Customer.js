const mongoose = require('mongoose');

const noteSchema = new mongoose.Schema(
  {
    description: {
      type: String,
      trim: true,
      maxlength: 2000
    },
    followUpDate: {
      type: Date
    },
    message: {
      type: String,
      trim: true,
      maxlength: 2000
    },
    createdAt: {
      type: Date,
      default: Date.now
    }
  },
  { _id: true }
);

noteSchema.pre('validate', function validateDescription() {
  if (!this.description && !this.message) {
    this.invalidate('description', 'A note description is required.');
  }
});

const customerSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
      maxlength: 254
    },
    phone: {
      type: String,
      required: true,
      trim: true,
      validate: {
        validator(value) {
          const digits = value.replace(/\D/g, '');
          return /^\+?[0-9\s().-]+$/.test(value) &&
            digits.length >= 7 &&
            digits.length <= 15;
        },
        message: 'Enter a valid phone number.'
      },
      maxlength: 30
    },
    company: {
      type: String,
      trim: true,
      maxlength: 120,
      default: ''
    },
    service: {
      type: String,
      trim: true,
      maxlength: 120,
      default: ''
    },
    status: {
      type: String,
      enum: ['New', 'Contacted', 'Converted', 'Lost'],
      default: 'New',
      required: true
    },
    notes: {
      type: [noteSchema],
      default: []
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model('Customer', customerSchema);
