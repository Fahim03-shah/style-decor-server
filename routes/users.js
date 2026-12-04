const express = require("express");
const { getCollections } = require("../config/db");
const { verifyToken, verifyAdmin } = require("../middleware/auth");
const { toObjectId, escapeRegex, getPaging, asyncHandler } = require("../utils/helpers");

const router = express.Router();

// Save a user on register / first social login (idempotent)
router.post(
  "/users",
  verifyToken,
  asyncHandler(async (req, res) => {
    const { users } = await getCollections();
    const email = req.decoded.email;
    const { name, photoURL } = req.body;
    const existing = await users.findOne({ email });
    if (existing) {
      await users.updateOne({ email }, { $set: { lastLoginAt: new Date() } });
      return res.send({ message: "User already exists", inserted: false });
    }
    const result = await users.insertOne({
      name: name || req.decoded.name || "Anonymous",
      email,
      photoURL: photoURL || req.decoded.picture || "",
      role: "user",
      createdAt: new Date(),
      lastLoginAt: new Date(),
    });
    res.send({ ...result, inserted: true });
  })
);

// Role of the logged in user
router.get(
  "/users/role",
  verifyToken,
  asyncHandler(async (req, res) => {
    const { users } = await getCollections();
    const user = await users.findOne(
      { email: req.decoded.email },
      { projection: { role: 1, decoratorStatus: 1 } }
    );
    res.send({ role: user?.role || "user", decoratorStatus: user?.decoratorStatus || null });
  })
);

// Profile of the logged in user
router.get(
  "/users/profile",
  verifyToken,
  asyncHandler(async (req, res) => {
    const { users } = await getCollections();
    const user = await users.findOne({ email: req.decoded.email });
    res.send(user || {});
  })
);

router.patch(
  "/users/profile",
  verifyToken,
  asyncHandler(async (req, res) => {
    const { users } = await getCollections();
    const { name, photoURL, phone, address } = req.body;
    const update = {};
    if (name) update.name = name;
    if (photoURL) update.photoURL = photoURL;
    if (phone !== undefined) update.phone = phone;
    if (address !== undefined) update.address = address;
    const result = await users.updateOne({ email: req.decoded.email }, { $set: update });
    res.send(result);
  })
);

// ---------- Admin: all users (search + pagination) ----------
router.get(
  "/users",
  verifyToken,
  verifyAdmin,
  asyncHandler(async (req, res) => {
    const { users } = await getCollections();
    const { search = "", role } = req.query;
    const { page, limit, skip } = getPaging(req.query, 10);
    const query = {};
    if (search) {
      const rx = { $regex: escapeRegex(search), $options: "i" };
      query.$or = [{ name: rx }, { email: rx }];
    }
    if (role) query.role = role;
    const [items, total] = await Promise.all([
      users.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit).toArray(),
      users.countDocuments(query),
    ]);
    res.send({ items, total, page, pages: Math.ceil(total / limit) || 1 });
  })
);

// Admin: make a user a decorator (role assignment)
router.patch(
  "/users/:id/make-decorator",
  verifyToken,
  verifyAdmin,
  asyncHandler(async (req, res) => {
    const { users } = await getCollections();
    const _id = toObjectId(req.params.id);
    if (!_id) return res.status(400).send({ message: "Invalid id" });
    const { specialties = [], experience = 0, phone = "", bio = "", district = "" } = req.body;
    const result = await users.updateOne(
      { _id, role: { $ne: "admin" } },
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

module.exports = router;
