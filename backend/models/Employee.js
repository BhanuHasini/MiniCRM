const bcrypt = require('bcrypt');
const mongoose = require('mongoose');

const employeeSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
      maxlength: 254
    },
    password: {
      type: String,
      required: true,
      minlength: 12,
      select: false
    },
    authVersion: {
      type: Number,
      default: 0,
      min: 0,
      select: false
    }
  },
  {
    toJSON: {
      transform(document, returnedObject) {
        delete returnedObject.password;
        return returnedObject;
      }
    }
  }
);

employeeSchema.pre('save', async function hashPassword() {
  if (this.isModified('password')) {
    this.password = await bcrypt.hash(this.password, 12);
  }
});

employeeSchema.methods.comparePassword = function comparePassword(candidate) {
  return bcrypt.compare(candidate, this.password);
};

module.exports = mongoose.model('Employee', employeeSchema);
