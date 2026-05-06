const mongoose = require("mongoose");

const reportSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  image: {
    data: Buffer,
    contentType: String
  },
  strip_parameter: String,  // ML detected parameter
  confidence: Number,       // ML confidence %
  disease: String,          // Predicted disease
  profileSnapshot: Object,  // Store user profile at time of upload
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model("Report", reportSchema);
