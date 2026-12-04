const { ObjectId } = require("mongodb");

const PROJECT_STEPS = [
  "Assigned",
  "Planning Phase",
  "Materials Prepared",
  "On the Way to Venue",
  "Setup in Progress",
  "Completed",
];

const TIME_SLOTS = [
  "09:00 AM - 11:00 AM",
  "11:00 AM - 01:00 PM",
  "02:00 PM - 04:00 PM",
  "04:00 PM - 06:00 PM",
  "06:00 PM - 08:00 PM",
];

// Share of a booking's total that goes to the assigned decorator
const DECORATOR_SHARE = 0.4;

const toObjectId = (id) => (ObjectId.isValid(id) ? new ObjectId(id) : null);

const escapeRegex = (text = "") => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const getPaging = (query, defaultLimit = 9) => {
  const page = Math.max(parseInt(query.page) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit) || defaultLimit, 1), 50);
  return { page, limit, skip: (page - 1) * limit };
};

// Wraps async route handlers so thrown errors reach the error middleware
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

module.exports = {
  PROJECT_STEPS,
  TIME_SLOTS,
  DECORATOR_SHARE,
  toObjectId,
  escapeRegex,
  getPaging,
  asyncHandler,
};
