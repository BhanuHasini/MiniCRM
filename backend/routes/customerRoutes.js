const express = require('express');
const {
  createCustomer,
  getCustomers,
  getCustomerById,
  updateCustomer,
  deleteCustomer,
  getFollowUpNotes,
  createFollowUpNote,
  updateFollowUpNote,
  deleteFollowUpNote
} = require('../controllers/customerController');
const { authenticate } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticate);
router.route('/').get(getCustomers).post(createCustomer);
router
  .route('/:id/notes')
  .get(getFollowUpNotes)
  .post(createFollowUpNote);
router
  .route('/:id/notes/:noteId')
  .put(updateFollowUpNote)
  .delete(deleteFollowUpNote);
router
  .route('/:id')
  .get(getCustomerById)
  .put(updateCustomer)
  .delete(deleteCustomer);

module.exports = router;
