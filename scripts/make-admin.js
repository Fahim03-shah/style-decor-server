/**
 * Promote a registered user to admin.
 *   node scripts/make-admin.js admin@styledecor.com
 * (Register the account from the client first.)
 */
require("dotenv").config();
const { getCollections, client } = require("../config/db");

(async () => {
  const email = process.argv[2];
  if (!email) {
    console.log("Usage: node scripts/make-admin.js <email>");
    process.exit(1);
  }
  try {
    const { users } = await getCollections();
    const res = await users.updateOne(
      { email },
      { $set: { role: "admin" }, $setOnInsert: { name: "Admin", createdAt: new Date() } },
      { upsert: true }
    );
    console.log(res.upsertedCount ? `Created admin record for ${email}` : `Promoted ${email} to admin`);
  } catch (err) {
    console.error(err);
  } finally {
    await client.close();
  }
})();
