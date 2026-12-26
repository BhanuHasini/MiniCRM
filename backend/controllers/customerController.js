const mongoose = require('mongoose');
const Customer = require('../models/Customer');

const LEAD_STATUSES = ['New', 'Contacted', 'Converted', 'Lost'];
const EDITABLE_FIELDS = ['name', 'email', 'phone', 'company', 'service', 'status'];
const REQUIRED_FIELDS = ['name', 'email', 'phone'];
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^\+?[0-9\s().-]+$/;

function createRequestError(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function parseCustomerFields(body, requireAllFields = false) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw createRequestError('Send customer details as a JSON object.');
  }

  const unexpectedFields = Object.keys(body).filter(
    (field) => !EDITABLE_FIELDS.includes(field)
  );

  if (unexpectedFields.length > 0) {
    throw createRequestError(
      `Unexpected customer field: ${unexpectedFields.join(', ')}.`
    );
  }

  const fields = {};

  for (const field of EDITABLE_FIELDS) {
    if (!Object.prototype.hasOwnProperty.call(body, field)) {
      continue;
    }

    if (typeof body[field] !== 'string') {
      throw createRequestError(`${field} must be a string.`);
    }

    const value = body[field].trim();

    if (field === 'name' && !value) {
      throw createRequestError('Customer name is required.');
    }

    if (field === 'email') {
      const normalizedEmail = value.toLowerCase();
      if (!EMAIL_PATTERN.test(normalizedEmail)) {
        throw createRequestError('Enter a valid email address.');
      }
      fields.email = normalizedEmail;
      continue;
    }

    if (field === 'phone') {
      const digits = value.replace(/\D/g, '');
      if (
        !PHONE_PATTERN.test(value) ||
        digits.length < 7 ||
        digits.length > 15
      ) {
        throw createRequestError('Enter a valid phone number.');
      }
    }

    if (field === 'status' && !LEAD_STATUSES.includes(value)) {
      throw createRequestError(
        `Status must be one of: ${LEAD_STATUSES.join(', ')}.`
      );
    }

    fields[field] = value;
  }

  if (requireAllFields) {
    const missingFields = REQUIRED_FIELDS.filter(
      (field) => !fields[field]
    );
    if (missingFields.length > 0) {
      throw createRequestError(
        `Required customer fields: ${missingFields.join(', ')}.`
      );
    }
  } else if (Object.keys(fields).length === 0) {
    throw createRequestError('Provide at least one customer field to update.');
  }

  return fields;
}

function forwardCustomerError(error, next) {
  if (error.name === 'ValidationError') {
    error.statusCode = 400;
    error.message = Object.values(error.errors)
      .map((validationError) => validationError.message)
      .join(' ');
  }

  return next(error);
}

function isValidCustomerId(id) {
  return /^[a-f\d]{24}$/i.test(id) && mongoose.Types.ObjectId.isValid(id);
}

function parsePositiveInteger(value, fieldName, fallback, maximum) {
  if (value === undefined) {
    return fallback;
  }

  if (
    typeof value !== 'string' ||
    !/^[1-9]\d*$/.test(value) ||
    !Number.isSafeInteger(Number(value)) ||
    Number(value) > maximum
  ) {
    throw createRequestError(
      `${fieldName} must be an integer between 1 and ${maximum}.`
    );
  }

  return Number(value);
}

function parseFollowUpNoteFields(body, requireDescription = false) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw createRequestError('Send note details as a JSON object.');
  }

  const allowedFields = ['description', 'followUpDate'];
  const unexpectedFields = Object.keys(body).filter(
    (field) => !allowedFields.includes(field)
  );

  if (unexpectedFields.length > 0) {
    throw createRequestError(
      `Unexpected note field: ${unexpectedFields.join(', ')}.`
    );
  }

  const fields = {};

  if (Object.prototype.hasOwnProperty.call(body, 'description')) {
    if (typeof body.description !== 'string' || !body.description.trim()) {
      throw createRequestError('A note description is required.');
    }
    fields.description = body.description.trim();
  } else if (requireDescription) {
    throw createRequestError('A note description is required.');
  }

  if (Object.prototype.hasOwnProperty.call(body, 'followUpDate')) {
    if (body.followUpDate === null || body.followUpDate === '') {
      fields.followUpDate = null;
    } else if (typeof body.followUpDate === 'string') {
      const followUpDate = new Date(body.followUpDate);
      if (Number.isNaN(followUpDate.getTime())) {
        throw createRequestError('Enter a valid follow-up date.');
      }
      fields.followUpDate = followUpDate;
    } else {
      throw createRequestError('Follow-up date must be a date string or null.');
    }
  }

  if (!requireDescription && Object.keys(fields).length === 0) {
    throw createRequestError('Provide at least one note field to update.');
  }

  return fields;
}

function noteDetails(note) {
  return {
    _id: note._id,
    description: note.description || note.message,
    followUpDate: note.followUpDate || null,
    createdAt: note.createdAt
  };
}

async function createCustomer(req, res, next) {
  try {
    const fields = parseCustomerFields(req.body, true);
    const customer = await Customer.create({
      ...fields,
      status: fields.status || 'New'
    });

    return res.status(201).json({ customer });
  } catch (error) {
    return forwardCustomerError(error, next);
  }
}

async function getCustomers(req, res, next) {
  try {
    const filters = {};
    const { search, status } = req.query;
    const requestedPage = parsePositiveInteger(req.query.page, 'Page', 1, 1000000);
    const limit = parsePositiveInteger(req.query.limit, 'Limit', 25, 100);

    if (search !== undefined) {
      if (typeof search !== 'string' || search.length > 100) {
        throw createRequestError('Search must be text of at most 100 characters.');
      }
      if (search.trim()) {
        const escapedSearch = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const searchPattern = { $regex: escapedSearch, $options: 'i' };
        filters.$or = [
          { name: searchPattern },
          { email: searchPattern },
          { company: searchPattern }
        ];
      }
    }

    if (status !== undefined) {
      if (typeof status !== 'string' || !LEAD_STATUSES.includes(status)) {
        throw createRequestError(
          `Status must be one of: ${LEAD_STATUSES.join(', ')}.`
        );
      }
      filters.status = status;
    }

    const totalCustomers = await Customer.countDocuments(filters);
    const totalPages = Math.ceil(totalCustomers / limit);
    const page = Math.min(requestedPage, Math.max(totalPages, 1));
    const customers = await Customer.find(filters)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit);

    return res.json({
      customers,
      pagination: { page, limit, totalCustomers, totalPages }
    });
  } catch (error) {
    return forwardCustomerError(error, next);
  }
}

async function getCustomerById(req, res, next) {
  try {
    if (!isValidCustomerId(req.params.id)) {
      throw createRequestError('Invalid customer ID.');
    }

    const customer = await Customer.findById(req.params.id);
    if (!customer) {
      throw createRequestError('Customer not found.', 404);
    }

    return res.json({ customer });
  } catch (error) {
    return forwardCustomerError(error, next);
  }
}

async function updateCustomer(req, res, next) {
  try {
    if (!isValidCustomerId(req.params.id)) {
      throw createRequestError('Invalid customer ID.');
    }

    const fields = parseCustomerFields(req.body);
    const customer = await Customer.findById(req.params.id);

    if (!customer) {
      throw createRequestError('Customer not found.', 404);
    }

    Object.assign(customer, fields);
    await customer.save();

    return res.json({ customer });
  } catch (error) {
    return forwardCustomerError(error, next);
  }
}

async function deleteCustomer(req, res, next) {
  try {
    if (!isValidCustomerId(req.params.id)) {
      throw createRequestError('Invalid customer ID.');
    }

    const customer = await Customer.findByIdAndDelete(req.params.id);
    if (!customer) {
      throw createRequestError('Customer not found.', 404);
    }

    return res.json({
      message: 'Customer deleted successfully.',
      customerId: customer._id
    });
  } catch (error) {
    return forwardCustomerError(error, next);
  }
}

async function getFollowUpNotes(req, res, next) {
  try {
    if (!isValidCustomerId(req.params.id)) {
      throw createRequestError('Invalid customer ID.');
    }

    const customer = await Customer.findById(req.params.id);
    if (!customer) {
      throw createRequestError('Customer not found.', 404);
    }

    return res.json({
      customerId: customer._id,
      notes: customer.notes.map(noteDetails)
    });
  } catch (error) {
    return forwardCustomerError(error, next);
  }
}

async function createFollowUpNote(req, res, next) {
  try {
    if (!isValidCustomerId(req.params.id)) {
      throw createRequestError('Invalid customer ID.');
    }

    const fields = parseFollowUpNoteFields(req.body, true);
    const customer = await Customer.findById(req.params.id);
    if (!customer) {
      throw createRequestError('Customer not found.', 404);
    }

    customer.notes.push(fields);
    await customer.save();

    return res.status(201).json({
      customerId: customer._id,
      note: noteDetails(customer.notes[customer.notes.length - 1])
    });
  } catch (error) {
    return forwardCustomerError(error, next);
  }
}

async function updateFollowUpNote(req, res, next) {
  try {
    if (!isValidCustomerId(req.params.id)) {
      throw createRequestError('Invalid customer ID.');
    }
    if (!isValidCustomerId(req.params.noteId)) {
      throw createRequestError('Invalid note ID.');
    }

    const fields = parseFollowUpNoteFields(req.body);
    const customer = await Customer.findById(req.params.id);
    if (!customer) {
      throw createRequestError('Customer not found.', 404);
    }

    const note = customer.notes.id(req.params.noteId);
    if (!note) {
      throw createRequestError('Follow-up note not found.', 404);
    }

    Object.assign(note, fields);
    await customer.save();

    return res.json({ note: noteDetails(note) });
  } catch (error) {
    return forwardCustomerError(error, next);
  }
}

async function deleteFollowUpNote(req, res, next) {
  try {
    if (!isValidCustomerId(req.params.id)) {
      throw createRequestError('Invalid customer ID.');
    }
    if (!isValidCustomerId(req.params.noteId)) {
      throw createRequestError('Invalid note ID.');
    }

    const customer = await Customer.findById(req.params.id);
    if (!customer) {
      throw createRequestError('Customer not found.', 404);
    }

    const note = customer.notes.id(req.params.noteId);
    if (!note) {
      throw createRequestError('Follow-up note not found.', 404);
    }

    customer.notes.pull(req.params.noteId);
    await customer.save();

    return res.json({ message: 'Follow-up note deleted successfully.' });
  } catch (error) {
    return forwardCustomerError(error, next);
  }
}

module.exports = {
  createCustomer,
  getCustomers,
  getCustomerById,
  updateCustomer,
  deleteCustomer,
  getFollowUpNotes,
  createFollowUpNote,
  updateFollowUpNote,
  deleteFollowUpNote
};
