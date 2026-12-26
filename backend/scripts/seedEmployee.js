const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const mongoose = require('mongoose');
const connectDB = require('../config/db');
const Employee = require('../models/Employee');

async function seedEmployee() {
  const name = process.env.EMPLOYEE_SEED_NAME;
  const email = process.env.EMPLOYEE_SEED_EMAIL;
  const password = process.env.EMPLOYEE_SEED_PASSWORD;

  if (!name || !email || !password) {
    throw new Error(
      'Set EMPLOYEE_SEED_NAME, EMPLOYEE_SEED_EMAIL, and EMPLOYEE_SEED_PASSWORD in backend/.env.'
    );
  }

  if (password.length < 12) {
    throw new Error('EMPLOYEE_SEED_PASSWORD must be at least 12 characters long.');
  }

  await connectDB();

  const normalizedEmail = email.trim().toLowerCase();
  const existingEmployee = await Employee.findOne({ email: normalizedEmail });

  if (existingEmployee) {
    console.log('An employee with the configured email already exists; no changes made.');
    return;
  }

  await Employee.create({ name, email: normalizedEmail, password });
  console.log('Created the initial employee account.');
}

seedEmployee()
  .catch((error) => {
    console.error(
      `Unable to seed employee (${error.name || 'Error'}). Check seed configuration and database connectivity.`
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
