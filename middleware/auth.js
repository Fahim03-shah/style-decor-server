const admin = require("firebase-admin");
const { getCollections } = require("../config/db");

// Initialise Firebase Admin once using a base64 encoded service account.
if (!admin.apps.length && process.env.FB_SERVICE_KEY) {
  const decoded = Buffer.from(process.env.FB_SERVICE_KEY, "base64").toString("utf8");
  admin.initializeApp({ credential: admin.credential.cert(JSON.parse(decoded)) });
}

/**
 * Verifies the Firebase ID token (a signed JWT) sent in the
 * `Authorization: Bearer <token>` header. Attaches `req.decoded`.
 */
const verifyToken = async (req, res, next) => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    return res.status(401).send({ message: "Unauthorized access" });
  }
  const token = header.split(" ")[1];
  try {
    const decoded = await admin.auth().verifyIdToken(token);
    req.decoded = decoded; // { email, uid, name, picture, ... }
    next();
  } catch (err) {
    return res.status(401).send({ message: "Unauthorized access" });
  }
};

const requireRole = (role) => async (req, res, next) => {
  try {
    const { users } = await getCollections();
    const user = await users.findOne({ email: req.decoded?.email });
    if (!user || user.role !== role) {
      return res.status(403).send({ message: "Forbidden access" });
    }
    if (role === "decorator" && user.decoratorStatus === "disabled") {
      return res.status(403).send({ message: "Decorator account is disabled" });
    }
    req.currentUser = user;
    next();
  } catch (err) {
    next(err);
  }
};

const verifyAdmin = requireRole("admin");
const verifyDecorator = requireRole("decorator");

module.exports = { verifyToken, verifyAdmin, verifyDecorator };
