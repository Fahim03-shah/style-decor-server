const express = require("express");
const Stripe = require("stripe");
const { getCollections } = require("../config/db");
const { verifyToken, verifyAdmin } = require("../middleware/auth");
const { toObjectId, getPaging, asyncHandler } = require("../utils/helpers");

const router = express.Router();
const stripe = Stripe(process.env.STRIPE_SECRET_KEY || "sk_test_placeholder");

const allowedOrigins = (process.env.CLIENT_URLS || "http://localhost:5173").split(",").map((s) => s.trim());

// Creates a Stripe Checkout session for an unpaid booking
router.post(
  "/payments/checkout-session",
  verifyToken,
  asyncHandler(async (req, res) => {
    const { bookings } = await getCollections();
    const _id = toObjectId(req.body.bookingId);
    if (!_id) return res.status(400).send({ message: "Invalid booking id" });
    const booking = await bookings.findOne({ _id, userEmail: req.decoded.email });
    if (!booking) return res.status(404).send({ message: "Booking not found" });
    if (booking.paymentStatus === "paid") return res.status(400).send({ message: "Booking already paid" });
    if (booking.status === "cancelled") return res.status(400).send({ message: "Booking is cancelled" });

    const origin = allowedOrigins.includes(req.headers.origin) ? req.headers.origin : allowedOrigins[0];

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      customer_email: booking.userEmail,
      line_items: [
        {
          price_data: {
            currency: "bdt",
            unit_amount: Math.round(booking.totalCost * 100),
            product_data: {
              name: booking.serviceName,
              description: `${booking.serviceMode} • ${booking.bookingDate} • ${booking.timeSlot}`,
            },
          },
          quantity: 1,
        },
      ],
      metadata: { bookingId: booking._id.toString(), userEmail: booking.userEmail },
      success_url: `${origin}/dashboard/payment-success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/payment/${booking._id}?cancelled=true`,
    });

    res.send({ url: session.url });
  })
);

// Verifies the Stripe session and stores the transaction (idempotent)
router.patch(
  "/payments/confirm",
  verifyToken,
  asyncHandler(async (req, res) => {
    const { bookings, payments } = await getCollections();
    const sessionId = req.query.session_id || req.body.sessionId;
    if (!sessionId) return res.status(400).send({ message: "session_id required" });

    const session = await stripe.checkout.sessions.retrieve(sessionId);
    if (session.payment_status !== "paid") {
      return res.status(400).send({ message: "Payment not completed" });
    }
    const transactionId = session.payment_intent;
    const existing = await payments.findOne({ transactionId });
    if (existing) return res.send({ success: true, alreadyProcessed: true, payment: existing });

    const bookingId = session.metadata.bookingId;
    const booking = await bookings.findOne({ _id: toObjectId(bookingId) });
    if (!booking) return res.status(404).send({ message: "Booking not found" });
    if (booking.userEmail !== req.decoded.email) return res.status(403).send({ message: "Forbidden access" });

    const paidAt = new Date();
    const payment = {
      bookingId,
      transactionId,
      userEmail: booking.userEmail,
      userName: booking.userName,
      serviceName: booking.serviceName,
      serviceCategory: booking.serviceCategory,
      serviceMode: booking.serviceMode,
      bookingDate: booking.bookingDate,
      amount: session.amount_total / 100,
      currency: session.currency,
      paymentMethod: "card (Stripe)",
      paidAt,
    };

    try {
      await payments.insertOne(payment);
    } catch (err) {
      // duplicate key → another request already stored it
      if (err.code === 11000) return res.send({ success: true, alreadyProcessed: true });
      throw err;
    }

    await bookings.updateOne(
      { _id: booking._id },
      {
        $set: { paymentStatus: "paid", status: "confirmed", transactionId, paidAt },
        $push: { statusHistory: { status: "Payment received", at: paidAt } },
      }
    );

    res.send({ success: true, payment });
  })
);

// Logged in user's payment history (receipts)
router.get(
  "/payments/my",
  verifyToken,
  asyncHandler(async (req, res) => {
    const { payments } = await getCollections();
    const { page, limit, skip } = getPaging(req.query, 10);
    const query = { userEmail: req.decoded.email };
    const [items, total] = await Promise.all([
      payments.find(query).sort({ paidAt: -1 }).skip(skip).limit(limit).toArray(),
      payments.countDocuments(query),
    ]);
    res.send({ items, total, page, pages: Math.ceil(total / limit) || 1 });
  })
);

// Admin: every transaction
router.get(
  "/admin/payments",
  verifyToken,
  verifyAdmin,
  asyncHandler(async (req, res) => {
    const { payments } = await getCollections();
    const { page, limit, skip } = getPaging(req.query, 10);
    const [items, total] = await Promise.all([
      payments.find().sort({ paidAt: -1 }).skip(skip).limit(limit).toArray(),
      payments.countDocuments(),
    ]);
    res.send({ items, total, page, pages: Math.ceil(total / limit) || 1 });
  })
);

module.exports = router;
