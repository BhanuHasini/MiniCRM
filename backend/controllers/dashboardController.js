const Customer = require('../models/Customer');

async function getDashboardStats(req, res, next) {
  try {
    const [aggregatedStats, recentCustomers, recentFollowUps] =
      await Promise.all([
        Customer.aggregate([
          {
            $group: {
              _id: null,
              totalCustomers: { $sum: 1 },
              newLeads: {
                $sum: { $cond: [{ $eq: ['$status', 'New'] }, 1, 0] }
              },
              contactedLeads: {
                $sum: { $cond: [{ $eq: ['$status', 'Contacted'] }, 1, 0] }
              },
              convertedLeads: {
                $sum: { $cond: [{ $eq: ['$status', 'Converted'] }, 1, 0] }
              },
              lostLeads: {
                $sum: { $cond: [{ $eq: ['$status', 'Lost'] }, 1, 0] }
              }
            }
          },
          { $project: { _id: 0 } }
        ]),
        Customer.find()
          .select('_id name email phone company service status createdAt')
          .sort({ createdAt: -1, _id: -1 })
          .limit(5)
          .lean(),
        Customer.aggregate([
          { $unwind: '$notes' },
          { $sort: { 'notes.createdAt': -1, 'notes._id': -1 } },
          { $limit: 5 },
          {
            $project: {
              _id: '$notes._id',
              customerId: '$_id',
              customerName: '$name',
              description: {
                $ifNull: ['$notes.description', '$notes.message']
              },
              followUpDate: { $ifNull: ['$notes.followUpDate', null] },
              createdAt: '$notes.createdAt'
            }
          }
        ])
      ]);

    const counts = aggregatedStats[0] || {
      totalCustomers: 0,
      newLeads: 0,
      contactedLeads: 0,
      convertedLeads: 0,
      lostLeads: 0
    };
    const conversionRate =
      counts.totalCustomers === 0
        ? 0
        : Math.round(
            (counts.convertedLeads / counts.totalCustomers) * 10000
          ) / 100;

    return res.json({
      stats: { ...counts, conversionRate },
      recentCustomers,
      recentFollowUps
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = { getDashboardStats };
