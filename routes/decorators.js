const express = require("express");
const { getCollections } = require("../config/db");
const { verifyToken, verifyAdmin } = require("../middleware/auth");
const { toObjectId, escapeRegex, getPaging, asyncHandler, TIME_SLOTS } = require("../utils/helpers");

const router = express.Router();

const publicProjection = {
  name: 1,
  email: 1,
  photoURL: 1,
  specialties: 1,
  rating: 1,
  ratingCount: 1,
  experience: 1,
  bio: 1,
  district: 1,
  decoratorStatus: 1,
  completedProjects: 1,
};

// Public: active decorators with search by name/specialty + pagination
router.get(
  "/decorators",
  asyncHandler(async (req, res) => {
    const { users } = await getCollections();
    const { search = "", specialty } = req.query;
    const { page, limit, skip } = getPaging(req.query, 8);
    const query = { role: "decorator", decoratorStatus: "active" };
    if (search) {
      const rx = { $regex: escapeRegex(search), $options: "i" };
      query.$or = [{ name: rx }, { specialties: rx }];
    }
    if (specialty) query.specialties = specialty;
    const [items, total] = await Promise.all([
      users
        .find(query, { projection: publicProjection })
        .sort({ rating: -1 })
        .skip(skip)
        .limit(limit)
        .toArray(),
      users.countDocuments(query),
    ]);
    res.send({ items, total, page, pages: Math.ceil(total / limit) || 1 });
  })
);

// Public: top rated decorators for home page
router.get(
  "/decorators/top",
  asyncHandler(async (req, res) => {
    const { users } = await getCollections();
    const items = await users
      .find({ role: "decorator", decoratorStatus: "active" }, { projection: publicProjection })
      .sort({ rating: -1, completedProjects: -1 })
      .limit(6)
      .toArray();
    res.send(items);
  })
);

// Public: slot availability for a date (number of free decorators per slot)
router.get(
  "/availability",
  asyncHandler(async (req, res) => {
    const { users, bookings } = await getCollections();
    const { date } = req.query;
    if (!date) return res.status(400).send({ message: "date is required" });
    const activeDecorators = await users.countDocuments({
      role: "decorator",
      decoratorStatus: "active",
    });
    const sameDay = await bookings
      .aggregate([
        { $match: { bookingDate: date, status: { $ne: "cancelled" } } },
        { $group: { _id: "$timeSlot", count: { $sum: 1 } } },
      ])
      .toArray();
    const counts = Object.fromEntries(sameDay.map((s) => [s._id, s.count]));
    const capacity = Math.max(activeDecorators, 1);
    const slots = TIME_SLOTS.map((slot) => {
      const booked = counts[slot] || 0;
      return { slot, booked, free: Math.max(capacity - booked, 0), available: booked < capacity };
    });
    res.send({ date, activeDecorators, slots });
  })
);

// ---------- Admin decorator management ----------
router.get(
  "/admin/decorators",
  verifyToken,
  verifyAdmin,
  asyncHandler(async (req, res) => {
    const { users } = await getCollections();
    const { search = "", status } = req.query;
    const { page, limit, skip } = getPaging(req.query, 8);
    const query = { role: "decorator" };
    if (status) query.decoratorStatus = status;
    if (search) {
      const rx = { $regex: escapeRegex(search), $options: "i" };
      query.$or = [{ name: rx }, { email: rx }, { specialties: rx }];
    }
    const [items, total] = await Promise.all([
      users.find(query).sort({ decoratorSince: -1 }).skip(skip).limit(limit).toArray(),
      users.countDocuments(query),
    ]);
    res.send({ items, total, page, pages: Math.ceil(total / limit) || 1 });
  })
);

// Admin: create decorator by email (user must have registered)
router.post(
  "/admin/decorators",
  verifyToken,
  verifyAdmin,
  asyncHandler(async (req, res) => {
    const { users } = await getCollections();
    const { email, specialties = [], experience = 0, phone = "", bio = "", district = "" } = req.body;
    const user = await users.findOne({ email });
    if (!user) return res.status(404).send({ message: "No registered user with this email" });
    if (user.role === "admin") return res.status(400).send({ message: "Admin cannot be a decorator" });
    if (user.role === "decorator") return res.status(400).send({ message: "Already a decorator" });
    const result = await users.updateOne(
      { email },
      {
        $set: {
          role: "decorator",
          decoratorStatus: "active",
          specialties,
          experience: Number(experience) || 0,
          phone,
          bio,
          district,
          rating: 4.5,
          ratingCount: 0,
          decoratorSince: new Date(),
        },
      }
    );
    res.send(result);
  })
);

router.patch(
  "/admin/decorators/:id",
  verifyToken,
  verifyAdmin,
  asyncHandler(async (req, res) => {
    const { users } = await getCollections();
    const _id = toObjectId(req.params.id);
    if (!_id) return res.status(400).send({ message: "Invalid id" });
    const { specialties, experience, phone, bio, district, rating } = req.body;
    const update = {};
    if (Array.isArray(specialties)) update.specialties = specialties;
    if (experience !== undefined) update.experience = Number(experience) || 0;
    if (phone !== undefined) update.phone = phone;
    if (bio !== undefined) update.bio = bio;
    if (district !== undefined) update.district = district;
    if (rating !== undefined) update.rating = Math.min(Math.max(Number(rating) || 0, 0), 5);
    const result = await users.updateOne({ _id, role: "decorator" }, { $set: update });
    res.send(result);
  })
);

// Admin: approve / disable decorator account
router.patch(
  "/admin/decorators/:id/status",
  verifyToken,
  verifyAdmin,
  asyncHandler(async (req, res) => {
    const { users } = await getCollections();
    const _id = toObjectId(req.params.id);
    const { status } = req.body;
    if (!_id || !["active", "disabled"].includes(status)) {
      return res.status(400).send({ message: "Invalid request" });
    }
    const result = await users.updateOne({ _id, role: "decorator" }, { $set: { decoratorStatus: status } });
    res.send(result);
  })
);

// Admin: remove decorator role (back to normal user)
router.delete(
  "/admin/decorators/:id",
  verifyToken,
  verifyAdmin,
  asyncHandler(async (req, res) => {
    const { users } = await getCollections();
    const _id = toObjectId(req.params.id);
    if (!_id) return res.status(400).send({ message: "Invalid id" });
    const result = await users.updateOne(
      { _id, role: "decorator" },
      {
        $set: { role: "user" },
        $unset: { decoratorStatus: "", specialties: "", decoratorSince: "" },
      }
    );
    res.send(result);
  })
);

module.exports = router;
