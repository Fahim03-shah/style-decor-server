const express = require("express");
const { getCollections } = require("../config/db");
const { verifyToken, verifyAdmin } = require("../middleware/auth");
const { asyncHandler } = require("../utils/helpers");

const router = express.Router();

// Admin: revenue monitoring + chart data
router.get(
  "/admin/stats",
  verifyToken,
  verifyAdmin,
  asyncHandler(async (req, res) => {
    const { users, services, bookings, payments } = await getCollections();

    const [
      totalUsers,
      totalDecorators,
      totalServices,
      totalBookings,
      revenueAgg,
      statusAgg,
      demandAgg,
      categoryAgg,
      monthlyAgg,
    ] = await Promise.all([
      users.countDocuments({ role: "user" }),
      users.countDocuments({ role: "decorator" }),
      services.countDocuments(),
      bookings.countDocuments(),
      payments.aggregate([{ $group: { _id: null, total: { $sum: "$amount" }, count: { $sum: 1 } } }]).toArray(),
      bookings.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]).toArray(),
      // Service demand: number of times each service was booked
      bookings
        .aggregate([
          { $match: { status: { $ne: "cancelled" } } },
          { $group: { _id: "$serviceName", count: { $sum: 1 } } },
          { $sort: { count: -1 } },
          { $limit: 10 },
        ])
        .toArray(),
      bookings
        .aggregate([
          { $match: { status: { $ne: "cancelled" } } },
          { $group: { _id: "$serviceCategory", count: { $sum: 1 } } },
          { $sort: { count: -1 } },
        ])
        .toArray(),
      payments
        .aggregate([
          {
            $group: {
              _id: { $dateToString: { format: "%Y-%m", date: "$paidAt" } },
              revenue: { $sum: "$amount" },
              orders: { $sum: 1 },
            },
          },
          { $sort: { _id: 1 } },
          { $limit: 12 },
        ])
        .toArray(),
    ]);

    res.send({
      totals: {
        users: totalUsers,
        decorators: totalDecorators,
        services: totalServices,
        bookings: totalBookings,
        revenue: revenueAgg[0]?.total || 0,
        paidOrders: revenueAgg[0]?.count || 0,
      },
      statusBreakdown: statusAgg.map((s) => ({ status: s._id, count: s.count })),
      serviceDemand: demandAgg.map((d) => ({ service: d._id, count: d.count })),
      categoryDemand: categoryAgg.map((c) => ({ category: c._id, count: c.count })),
      monthlyRevenue: monthlyAgg.map((m) => ({ month: m._id, revenue: m.revenue, orders: m.orders })),
    });
  })
);

// Public: small numbers for the home page
router.get(
  "/stats/public",
  asyncHandler(async (req, res) => {
    const { users, services, bookings } = await getCollections();
    const [decorators, servicesCount, completed, clients] = await Promise.all([
      users.countDocuments({ role: "decorator", decoratorStatus: "active" }),
      services.countDocuments(),
      bookings.countDocuments({ status: "completed" }),
      users.countDocuments({ role: "user" }),
    ]);
    res.send({ decorators, services: servicesCount, completed, clients });
  })
);

module.exports = router;
