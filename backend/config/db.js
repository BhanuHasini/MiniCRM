const mongoose = require('mongoose');

async function connectDB(options = {}) {
  const { MONGODB_URI } = process.env;

  if (!MONGODB_URI) {
    throw new Error('MONGODB_URI is missing. Set it in backend/.env.');
  }

  await mongoose.connect(MONGODB_URI, options);
  console.log('Connected to MongoDB.');
}

module.exports = connectDB;
