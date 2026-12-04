const { MongoClient, ServerApiVersion } = require("mongodb");

const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@${process.env.DB_CLUSTER}/?retryWrites=true&w=majority&appName=StyleDecor`;

const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: false,
    deprecationErrors: true,
  },
});

let collections = null;
let connecting = null;

/**
 * Lazily connects (works on serverless hosts such as Vercel) and
 * returns every collection the API uses.
 */
async function getCollections() {
  if (collections) return collections;
  if (!connecting) {
    connecting = client.connect().then(async () => {
      const db = client.db(process.env.DB_NAME || "styleDecorDB");
      collections = {
        users: db.collection("users"),
        services: db.collection("services"),
        bookings: db.collection("bookings"),
        payments: db.collection("payments"),
      };
      // Indexes (idempotent)
      await Promise.all([
        collections.users.createIndex({ email: 1 }, { unique: true }),
        collections.payments.createIndex({ transactionId: 1 }, { unique: true }),
        collections.bookings.createIndex({ userEmail: 1 }),
        collections.bookings.createIndex({ decoratorEmail: 1 }),
      ]).catch((err) => console.warn("Index creation warning:", err.message));
      console.log("MongoDB connected");
      return collections;
    });
  }
  try {
    return await connecting;
  } catch (err) {
    connecting = null; // allow retry on next request
    throw err;
  }
}

module.exports = { getCollections, client };
