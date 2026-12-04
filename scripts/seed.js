/**
 * Seeds sample decoration services.
 *   node scripts/seed.js            -> inserts services if collection is empty
 *   node scripts/seed.js --force    -> clears services first
 */
require("dotenv").config();
const { getCollections, client } = require("../config/db");

const img = (id) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=900&q=70`;
const ADMIN = process.env.SEED_ADMIN_EMAIL || "admin@styledecor.com";

const services = [
  { service_name: "Royal Wedding Stage Decor", cost: 85000, unit: "per event", service_category: "wedding", image: img("photo-1519741497674-611481863552"), duration: "2 days setup", features: ["Floral stage backdrop", "Fairy lights canopy", "Bride & groom seating"], description: "A grand stage design with fresh flowers, draped fabrics and warm lighting that turns any hall into a royal wedding venue." },
  { service_name: "Holud Night Marigold Setup", cost: 35000, unit: "per event", service_category: "wedding", image: img("photo-1583939003579-730e3918a45a"), duration: "1 day setup", features: ["Marigold garlands", "Floor seating with cushions", "Traditional props"], description: "Bright yellow and orange marigold themes with traditional props, perfect for a gaye holud celebration." },
  { service_name: "Living Room Makeover", cost: 120, unit: "per sq-ft", service_category: "home", image: img("photo-1586023492125-27b2c045efd7"), duration: "3-5 days", features: ["Color consultation", "Furniture layout", "Wall art styling"], description: "Full styling of your living space — layout, wall art, soft furnishing and accent lighting that fit your taste and budget." },
  { service_name: "Festive Home Lighting", cost: 8000, unit: "per floor", service_category: "home", image: img("photo-1513151233558-d860c5398176"), duration: "Same day", features: ["Fairy & curtain lights", "Balcony lighting", "Safe wiring"], description: "Eid, Puja or New Year — we light up balconies, stairs and rooms with safe, energy-efficient decorative lighting." },
  { service_name: "Birthday Balloon Theme", cost: 12000, unit: "per event", service_category: "birthday", image: img("photo-1530103862676-de8c9debad1d"), duration: "4 hours setup", features: ["Balloon arch", "Theme backdrop", "Cake table styling"], description: "Themed balloon arches, backdrops and cake tables for kids and adults, delivered and set up at your home or venue." },
  { service_name: "Corporate Office Interior Styling", cost: 95, unit: "per sq-ft", service_category: "office", image: img("photo-1497366216548-37526070297c"), duration: "1-2 weeks", features: ["Brand color accents", "Indoor plants", "Reception styling"], description: "Make the office a place people like to work in — brand-aligned accents, greenery and a welcoming reception area." },
  { service_name: "Seminar Hall Stage & Backdrop", cost: 25000, unit: "per event", service_category: "seminar", image: img("photo-1540575467063-178a50c2df87"), duration: "1 day setup", features: ["Branded backdrop", "Podium decor", "Stage lighting"], description: "Professional stage, branded backdrop and podium arrangement for seminars, conferences and product launches." },
  { service_name: "Boardroom Meeting Setup", cost: 6000, unit: "per meeting", service_category: "meeting", image: img("photo-1517502884422-41eaead166d4"), duration: "3 hours", features: ["Table centerpieces", "Name cards", "Refreshment corner"], description: "Clean, elegant table arrangements and refreshment styling for important meetings and client visits." },
  { service_name: "Reception Floral Arrangement", cost: 1500, unit: "per meter", service_category: "wedding", image: img("photo-1478146896981-b80fe463b330"), duration: "1 day", features: ["Fresh flower runners", "Entrance arch", "Centerpieces"], description: "Fresh flower runners, entrance arches and table centerpieces, priced by the running meter of decoration." },
  { service_name: "Bedroom Cozy Corner Design", cost: 18000, unit: "per room", service_category: "home", image: img("photo-1505693416388-ac5ce068fe85"), duration: "2 days", features: ["Bedding styling", "Reading nook", "Warm lighting"], description: "A calm and cozy bedroom with layered bedding, a reading nook and warm ambient lighting." },
  { service_name: "Anniversary Surprise Decor", cost: 9500, unit: "per event", service_category: "birthday", image: img("photo-1464349095431-e9a21285b5f3"), duration: "3 hours setup", features: ["Rose petals", "Candle path", "Photo wall"], description: "Rose petals, candle paths and a personal photo wall to surprise someone special at home or a rooftop." },
  { service_name: "In-Studio Design Consultation", cost: 2000, unit: "per session", service_category: "home", image: img("photo-1618221195710-dd6b41faaea6"), duration: "1 hour", features: ["Mood board", "Budget planning", "Material samples"], description: "Sit with our senior designer in our studio to plan your decor with mood boards, budget plans and material samples." },
];

(async () => {
  try {
    const { services: col } = await getCollections();
    if (process.argv.includes("--force")) await col.deleteMany({});
    const count = await col.countDocuments();
    if (count > 0) {
      console.log(`Services collection already has ${count} docs. Use --force to reseed.`);
    } else {
      const now = Date.now();
      const docs = services.map((s, i) => ({
        ...s,
        rating: Number((4.3 + (i % 7) / 10).toFixed(1)),
        createdByEmail: ADMIN,
        createdAt: new Date(now - i * 60000),
      }));
      const res = await col.insertMany(docs);
      console.log(`Inserted ${res.insertedCount} services`);
    }
  } catch (err) {
    console.error(err);
  } finally {
    await client.close();
  }
})();
