const express = require("express");
const { getDatabase } = require("../database");

const router = express.Router();

router.get("/", async (req, res) => {
  const categories = await getDatabase().collection("categories")
    .find({}, { projection: { _id: 0 } })
    .sort({ id: 1 })
    .toArray();
  return res.json({ categories });
});

module.exports = router;
