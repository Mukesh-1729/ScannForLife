const express = require("express");
const router = express.Router();
const bcrypt = require("bcryptjs");          
const User = require("../models/user");


// show register page
router.get("/register", (req, res) => {
  res.render("register");
});

// show login page
router.get("/login", (req, res) => {
  res.render("login", { error: null });
});


// handle register
router.post("/register", async (req, res) => {
  try {
    const { name, email, password, confirmPassword,  gender } = req.body;

    if (password !== confirmPassword) {
      return res.send("Passwords do not match");
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.send("User already exists");
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const newUser = new User({
      name,
      email,
      password: hashedPassword,
      gender
    });

    await newUser.save();   // ✅ THIS creates DB

    console.log("User saved to database");

    res.redirect("/auth/login");

  } catch (error) {
    console.log("REGISTER ERROR:", error);
    res.send("Error in registration");
  }
});

// handle login (we’ll improve later)
router.post("/login", async (req, res) => {
  const { email, password } = req.body;

  try {
    // 1. Find user by email
    const user = await User.findOne({ email });

    if (!user) {
      return res.render("login", { error: "User not found" });
    }

    // 2. Compare passwords
    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      return res.render("login", { error: "Invalid password" });
    }
    req.session.userId = user._id;
    // 3. Success → redirect
    res.redirect("/user/dashboard");

  } catch (err) {
    console.log(err);
    res.render("login", { error: "Something went wrong" });
  }
});

router.get("/logout", (req, res) => {
  if (req.session) {
    req.session.destroy(err => {
      if (err) {
        console.error("Logout error:", err);
        return res.send("Error logging out");
      }
      res.redirect("/"); // redirect to home page
    });
  } else {
    res.redirect("/"); // no session → go home
  }
});

module.exports = router;
