const express = require("express");
const { getCollections } = require("../config/db");
const { verifyToken, verifyAdmin, verifyDecorator } = require("../middleware/auth");
const {
  toObjectId,
  escapeRegex,
  getPaging,
  asyncHandler,
  PROJECT_STEPS,
  TIME_SLOTS,
  DECORATOR_SHARE,
} = require("../utils/helpers");

const router = express.Router();

const SORTS = {
  date_asc: { bookingDate: 1, createdAt: 1 },
  date_desc: { bookingDate: -1, createdAt: -1 },
  status: { status: 1, bookingDate: 1 },
  newest: { createdAt: -1 },
};

const isValidDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || "");

// ---------- User ----------
router.post(
  "/bookings",
  verifyToken,
  asyncHandler(async (req, res) => {
    const { bookings, services } = await getCollections();
    const { serviceId, bookingDate, timeSlot, location, serviceMode, quantity, notes, phone, userName } = req.body;

    const service = await services.findOne({ _id: toObjectId(serviceId) });
    if (!service) return res.status(404).send({ message: "Service not found" });
    if (!isValidDate(bookingDate)) return res.status(400).send({ message: "Valid booking date is required" });
    if (!TIME_SLOTS.includes(timeSlot)) return res.status(400).send({ message: "Choose a valid time slot" });
    if (!location || !String(location).trim()) return res.status(400).send({ message: "Location is required" });

    const qty = Math.max(Number(quantity) || 1, 1);
    const now = new Date();
    const doc = {
      serviceId: service._id.toString(),
      serviceName: service.service_name,
      serviceCategory: service.service_category,
      serviceImage: service.image || "",
      unit: service.unit,
      unitCost: service.cost,
      quantity: qty,
      totalCost: Math.round(service.cost * qty),
      userEmail: req.decoded.email,
      userName: userName || req.decoded.name || "",
      phone: phone || "",
      bookingDate,
      timeSlot,
      location: String(location).trim(),
      serviceMode: serviceMode === "consultation" ? "consultation" : "on-site",
      notes: notes || "",
      paymentStatus: "unpaid",
      status: "pending",
      projectStatus: null,
      decoratorEmail: null,
      decoratorName: null,
      statusHistory: [{ status: "Booking placed", at: now }],
      createdAt: now,
    };
    const result = await bookings.insertOne(doc);
    res.send(result);
  })
);

router.get(
  "/bookings/my",
  verifyToken,
  asyncHandler(async (req, res) => {
    const { bookings } = await getCollections();
    const { status, sort } = req.query;
    const { page, limit, skip } = getPaging(req.query, 6);
    const query = { userEmail: req.decoded.email };
    if (status && status !== "all") query.status = status;
    const [items, total] = await Promise.all([
      bookings.find(query).sort(SORTS[sort] || SORTS.newest).skip(skip).limit(limit).toArray(),
      bookings.countDocuments(query),
    ]);
    res.send({ items, total, page, pages: Math.ceil(total / limit) || 1 });
  })
);

router.get(
  "/bookings/:id",
  verifyToken,
  asyncHandler(async (req, res) => {
    const { bookings, users } = await getCollections();
    const _id = toObjectId(req.params.id);
    if (!_id) return res.status(400).send({ message: "Invalid id" });
    const booking = await bookings.findOne({ _id });
    if (!booking) return res.status(404).send({ message: "Booking not found" });
    const me = await users.findOne({ email: req.decoded.email });
    const allowed =
      booking.userEmail === req.decoded.email ||
      me?.role === "admin" ||
      booking.decoratorEmail === req.decoded.email;
    if (!allowed) return res.status(403).send({ message: "Forbidden access" });
    res.send(booking);
  })
);

// User: update an unpaid, pending booking
router.patch(
  "/bookings/:id",
  verifyToken,
  asyncHandler(async (req, res) => {
    const { bookings } = await getCollections();
    const _id = toObjectId(req.params.id);
    if (!_id) return res.status(400).send({ message: "Invalid id" });
    const booking = await bookings.findOne({ _id, userEmail: req.decoded.email });
    if (!booking) return res.status(404).send({ message: "Booking not found" });
    if (booking.paymentStatus === "paid" || booking.status !== "pending") {
      return res.status(400).send({ message: "Only unpaid pending bookings can be updated" });
    }
    const { bookingDate, timeSlot, location, quantity, notes, phone, serviceMode } = req.body;
    const update = {};
    if (bookingDate) {
      if (!isValidDate(bookingDate)) return res.status(400).send({ message: "Invalid date" });
      update.bookingDate = bookingDate;
    }
    if (timeSlot) {
      if (!TIME_SLOTS.includes(timeSlot)) return res.status(400).send({ message: "Invalid time slot" });
      update.timeSlot = timeSlot;
    }
    if (location) update.location = String(location).trim();
    if (notes !== undefined) update.notes = notes;
    if (phone !== undefined) update.phone = phone;
    if (serviceMode) update.serviceMode = serviceMode === "consultation" ? "consultation" : "on-site";
    if (quantity) {
      update.quantity = Math.max(Number(quantity) || 1, 1);
      update.totalCost = Math.round(booking.unitCost * update.quantity);
    }
    update.updatedAt = new Date();
    const result = await bookings.updateOne({ _id }, { $set: update });
    res.send(result);
  })
);

// User: cancel booking (only before a decorator starts working)
router.patch(
  "/bookings/:id/cancel",
  verifyToken,
  asyncHandler(async (req, res) => {
    const { bookings } = await getCollections();
    const _id = toObjectId(req.params.id);
    if (!_id) return res.status(400).send({ message: "Invalid id" });
    const booking = await bookings.findOne({ _id, userEmail: req.decoded.email });
    if (!booking) return res.status(404).send({ message: "Booking not found" });
    if (!["pending", "confirmed"].includes(booking.status)) {
      return res.status(400).send({ message: "This booking can no longer be cancelled" });
    }
    const result = await bookings.updateOne(
      { _id },
      {
        $set: {
          status: "cancelled",
          cancelledAt: new Date(),
          cancelReason: req.body?.reason || "",
          refundStatus: booking.paymentStatus === "paid" ? "requested" : null,
        },
        $push: { statusHistory: { status: "Cancelled by user", at: new Date() } },
      }
    );
    res.send(result);
  })
);

// ---------- Admin ----------
router.get(
  "/admin/bookings",
  verifyToken,
  verifyAdmin,
  asyncHandler(async (req, res) => {
    const { bookings } = await getCollections();
    const { search = "", status, paymentStatus, serviceMode, sort } = req.query;
    const { page, limit, skip } = getPaging(req.query, 10);
    const query = {};
    if (status && status !== "all") query.status = status;
    if (paymentStatus && paymentStatus !== "all") query.paymentStatus = paymentStatus;
    if (serviceMode && serviceMode !== "all") query.serviceMode = serviceMode;
    if (search) {
      const rx = { $regex: escapeRegex(search), $options: "i" };
      query.$or = [{ userEmail: rx }, { userName: rx }, { serviceName: rx }, { location: rx }];
    }
    const [items, total] = await Promise.all([
      bookings.find(query).sort(SORTS[sort] || SORTS.newest).skip(skip).limit(limit).toArray(),
      bookings.countDocuments(query),
    ]);
    res.send({ items, total, page, pages: Math.ceil(total / limit) || 1 });
  })
);

// Admin: assign decorator – only allowed when the booking is paid
router.patch(
  "/admin/bookings/:id/assign",
  verifyToken,
  verifyAdmin,
  asyncHandler(async (req, res) => {
    const { bookings, users } = await getCollections();
    const _id = toObjectId(req.params.id);
    if (!_id) return res.status(400).send({ message: "Invalid id" });
    const booking = await bookings.findOne({ _id });
    if (!booking) return res.status(404).send({ message: "Booking not found" });
    if (booking.paymentStatus !== "paid") {
      return res.status(400).send({ message: "Decorator can be assigned only after payment" });
    }
    if (["cancelled", "completed"].includes(booking.status)) {
      return res.status(400).send({ message: `Booking is already ${booking.status}` });
    }
    const decorator = await users.findOne({
      email: req.body.decoratorEmail,
      role: "decorator",
      decoratorStatus: "active",
    });
    if (!decorator) return res.status(404).send({ message: "Active decorator not found" });

    // availability check: same decorator, same date & slot
    const clash = await bookings.findOne({
      _id: { $ne: _id },
      decoratorEmail: decorator.email,
      bookingDate: booking.bookingDate,
      timeSlot: booking.timeSlot,
      status: { $nin: ["cancelled", "completed"] },
    });
    if (clash) {
      return res.status(409).send({ message: `${decorator.name} is already booked for this slot` });
    }

    const result = await bookings.updateOne(
      { _id },
      {
        $set: {
          decoratorEmail: decorator.email,
          decoratorName: decorator.name,
          decoratorPhoto: decorator.photoURL || "",
          status: "in-progress",
          projectStatus: PROJECT_STEPS[0],
          assignedAt: new Date(),
        },
        $push: { statusHistory: { status: `Assigned to ${decorator.name}`, at: new Date() } },
      }
    );
    res.send(result);
  })
);

// ---------- Decorator ----------
router.get(
  "/decorator/projects",
  verifyToken,
  verifyDecorator,
  asyncHandler(async (req, res) => {
    const { bookings } = await getCollections();
    const { status, sort } = req.query;
    const { page, limit, skip } = getPaging(req.query, 8);
    const query = { decoratorEmail: req.decoded.email };
    if (status === "active") query.status = "in-progress";
    if (status === "completed") query.status = "completed";
    const [items, total] = await Promise.all([
      bookings.find(query).sort(SORTS[sort] || SORTS.date_asc).skip(skip).limit(limit).toArray(),
      bookings.countDocuments(query),
    ]);
    res.send({ items, total, page, pages: Math.ceil(total / limit) || 1 });
  })
);

router.get(
  "/decorator/today",
  verifyToken,
  verifyDecorator,
  asyncHandler(async (req, res) => {
    const { bookings } = await getCollections();
    const date = isValidDate(req.query.date) ? req.query.date : new Date().toISOString().slice(0, 10);
    const items = await bookings
      .find({ decoratorEmail: req.decoded.email, bookingDate: date, status: { $ne: "cancelled" } })
      .toArray();
    items.sort((a, b) => TIME_SLOTS.indexOf(a.timeSlot) - TIME_SLOTS.indexOf(b.timeSlot));
    res.send({ date, items });
  })
);

// Decorator: move project to the next step (step-by-step only)
router.patch(
  "/decorator/projects/:id/status",
  verifyToken,
  verifyDecorator,
  asyncHandler(async (req, res) => {
    const { bookings, users } = await getCollections();
    const _id = toObjectId(req.params.id);
    if (!_id) return res.status(400).send({ message: "Invalid id" });
    const booking = await bookings.findOne({ _id, decoratorEmail: req.decoded.email });
    if (!booking) return res.status(404).send({ message: "Project not found" });
    const currentIndex = PROJECT_STEPS.indexOf(booking.projectStatus);
    const nextStatus = PROJECT_STEPS[currentIndex + 1];
    if (!nextStatus) return res.status(400).send({ message: "Project already completed" });
    if (req.body.status && req.body.status !== nextStatus) {
      return res.status(400).send({ message: `Next allowed status is "${nextStatus}"` });
    }
    const now = new Date();
    const set = { projectStatus: nextStatus, updatedAt: now };
    if (nextStatus === "Completed") {
      set.status = "completed";
      set.completedAt = now;
      set.decoratorEarning = Math.round(booking.totalCost * DECORATOR_SHARE);
    }
    const result = await bookings.updateOne(
      { _id },
      { $set: set, $push: { statusHistory: { status: nextStatus, at: now } } }
    );
    if (nextStatus === "Completed") {
      await users.updateOne({ email: req.decoded.email }, { $inc: { completedProjects: 1 } });
    }
    res.send({ ...result, projectStatus: nextStatus });
  })
);

router.get(
  "/decorator/earnings",
  verifyToken,
  verifyDecorator,
  asyncHandler(async (req, res) => {
    const { bookings } = await getCollections();
    const email = req.decoded.email;
    const all = await bookings
      .find({ decoratorEmail: email, paymentStatus: "paid" })
      .sort({ bookingDate: -1 })
      .toArray();
    const completed = all.filter((b) => b.status === "completed");
    const active = all.filter((b) => b.status === "in-progress");
    const totalEarned = completed.reduce((s, b) => s + (b.decoratorEarning || b.totalCost * DECORATOR_SHARE), 0);
    const pendingEarning = active.reduce((s, b) => s + b.totalCost * DECORATOR_SHARE, 0);

    const monthly = {};
    completed.forEach((b) => {
      const key = (b.completedAt ? new Date(b.completedAt).toISOString() : b.bookingDate).slice(0, 7);
      monthly[key] = (monthly[key] || 0) + (b.decoratorEarning || b.totalCost * DECORATOR_SHARE);
    });

    res.send({
      share: DECORATOR_SHARE,
      totalEarned: Math.round(totalEarned),
      pendingEarning: Math.round(pendingEarning),
      completedCount: completed.length,
      activeCount: active.length,
      monthly: Object.entries(monthly)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([month, amount]) => ({ month, amount: Math.round(amount) })),
      history: all.map((b) => ({
        _id: b._id,
        serviceName: b.serviceName,
        userName: b.userName,
        bookingDate: b.bookingDate,
        totalCost: b.totalCost,
        transactionId: b.transactionId,
        paidAt: b.paidAt,
        status: b.status,
        earning: Math.round(b.decoratorEarning || b.totalCost * DECORATOR_SHARE),
      })),
    });
  })
);

module.exports = router;
