const express = require("express");
const { getCollections } = require("../config/db");
const { verifyToken, verifyAdmin } = require("../middleware/auth");
const { toObjectId, escapeRegex, getPaging, asyncHandler } = require("../utils/helpers");

const router = express.Router();

const CATEGORIES = ["home", "wedding", "office", "seminar", "meeting", "birthday"];

// Public: list with search (name), filters (category, min/max budget), sort and pagination
router.get(
  "/services",
  asyncHandler(async (req, res) => {
    const { services } = await getCollections();
    const { search = "", category, min, max, sort } = req.query;
    const { page, limit, skip } = getPaging(req.query, 9);

    const query = {};
    if (search) query.service_name = { $regex: escapeRegex(search), $options: "i" };
    if (category && category !== "all") query.service_category = category;
    if (min || max) {
      query.cost = {};
      if (min) query.cost.$gte = Number(min);
      if (max) query.cost.$lte = Number(max);
    }

    const sortMap = {
      price_asc: { cost: 1 },
      price_desc: { cost: -1 },
      newest: { createdAt: -1 },
      rating: { rating: -1 },
    };

    const [items, total] = await Promise.all([
      services
        .find(query)
        .sort(sortMap[sort] || { createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .toArray(),
      services.countDocuments(query),
    ]);
    res.send({ items, total, page, pages: Math.ceil(total / limit) || 1 });
  })
);

router.get(
  "/services/categories",
  asyncHandler(async (req, res) => {
    const { services } = await getCollections();
    const used = await services.distinct("service_category");
    res.send([...new Set([...CATEGORIES, ...used])]);
  })
);

// Public: featured services for home page
router.get(
  "/services/featured",
  asyncHandler(async (req, res) => {
    const { services } = await getCollections();
    const items = await services.find().sort({ rating: -1, createdAt: -1 }).limit(8).toArray();
    res.send(items);
  })
);

router.get(
  "/services/:id",
  asyncHandler(async (req, res) => {
    const { services } = await getCollections();
    const _id = toObjectId(req.params.id);
    if (!_id) return res.status(400).send({ message: "Invalid id" });
    const service = await services.findOne({ _id });
    if (!service) return res.status(404).send({ message: "Service not found" });
    res.send(service);
  })
);

const pickServiceFields = (body) => {
  const doc = {};
  if (body.service_name !== undefined) doc.service_name = String(body.service_name).trim();
  if (body.cost !== undefined) doc.cost = Number(body.cost);
  if (body.unit !== undefined) doc.unit = body.unit;
  if (body.service_category !== undefined) doc.service_category = String(body.service_category).toLowerCase();
  if (body.description !== undefined) doc.description = body.description;
  if (body.image !== undefined) doc.image = body.image;
  if (body.duration !== undefined) doc.duration = body.duration;
  if (Array.isArray(body.features)) doc.features = body.features;
  return doc;
};

// Admin CRUD
router.post(
  "/services",
  verifyToken,
  verifyAdmin,
  asyncHandler(async (req, res) => {
    const { services } = await getCollections();
    const doc = pickServiceFields(req.body);
    if (!doc.service_name || !doc.cost || !doc.unit || !doc.service_category) {
      return res.status(400).send({ message: "service_name, cost, unit and service_category are required" });
    }
    doc.createdByEmail = req.decoded.email; // auto filled
    doc.rating = 4.6;
    doc.createdAt = new Date();
    const result = await services.insertOne(doc);
    res.send(result);
  })
);

router.patch(
  "/services/:id",
  verifyToken,
  verifyAdmin,
  asyncHandler(async (req, res) => {
    const { services } = await getCollections();
    const _id = toObjectId(req.params.id);
    if (!_id) return res.status(400).send({ message: "Invalid id" });
    const doc = pickServiceFields(req.body);
    doc.updatedAt = new Date();
    const result = await services.updateOne({ _id }, { $set: doc });
    res.send(result);
  })
);

router.delete(
  "/services/:id",
  verifyToken,
  verifyAdmin,
  asyncHandler(async (req, res) => {
    const { services } = await getCollections();
    const _id = toObjectId(req.params.id);
    if (!_id) return res.status(400).send({ message: "Invalid id" });
    const result = await services.deleteOne({ _id });
    res.send(result);
  })
);

module.exports = router;
