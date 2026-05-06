const mongoose = require("mongoose");

const userSchema = new mongoose.Schema({
  // ===== Basic Auth Info =====
  name: {
    type: String,
    required: true
  },
  
  email: {
    type: String,
    required: true,
    unique: true
  },
  
  password: {
    type: String,
    required: true
  },

  // ===== Personal Info =====
  gender: String,
  age: Number,

  // ===== Body Data =====
  weight: Number,
  height: Number,
  waterIntake: Number, // litres/day

  // ===== Medical History =====
  diabetes: {
    type: String,
    enum: ["Yes", "No"]
  },

  diabetesYears: Number,

  bloodPressure: {
    type: String,
    enum: ["Yes", "No"]
  },

  bpYears: Number,


  // ===== Lifestyle =====
  alcohol: {
    type: String,
    enum: ["Yes", "No"]
  },

  alcoholFrequency: {
    type: String,
    enum: ["Occasional", "Weekly", "Daily"]
  },

  smoking: {
    type: String,
    enum: ["Yes", "No"]
  },

  smokingYears: Number,


}, { timestamps: true });

module.exports = mongoose.model("User", userSchema);
