require("dotenv").config();
const express = require("express");
const cors = require("cors");

const usersRoutes = require("./routes/users");
const decoratorRoutes = require("./routes/decorators");
const serviceRoutes = require("./routes/services");
const bookingRoutes = require("./routes/bookings");
const paymentRoutes = require("./routes/payments");
const analyticsRoutes = require("./routes/analytics");

const app = express();
const port = process.env.PORT || 5000;

const allowedOrigins = (process.env.CLIENT_URLS || "http://localhost:5173")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins,
    methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);
app.use(express.json());

app.get("/", (req, res) => {
  res.send({ name: "StyleDecor API", status: "running" });
});

app.use(usersRoutes);
app.use(decoratorRoutes);
app.use(serviceRoutes);
app.use(bookingRoutes);
app.use(paymentRoutes);
app.use(analyticsRoutes);

// 404
app.use((req, res) => res.status(404).send({ message: "Route not found" }));

// Central error handler
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).send({ message: err.message || "Internal server error" });
});

if (require.main === module) {
  app.listen(port, () => console.log(`StyleDecor server running on port ${port}`));
}

module.exports = app;
