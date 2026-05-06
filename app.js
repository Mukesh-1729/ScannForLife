const express = require("express");
const path = require("path");
const session = require("express-session");
require("dotenv").config();

const connectDB = require("./config/db");

const app = express();

// connect to MongoDB
connectDB();

// middleware
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static("public"));

app.use(session({
  secret: "urinecare_secret_key",
  resave: false,
  saveUninitialized: false
}));


// view engine
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

// routes
app.use("/", require("./routes/index"));
app.use("/auth", require("./routes/auth"));
app.use("/user", require("./routes/user"));





const PORT = 3000;
app.listen(PORT, () => {
  console.log("Server running on port " + PORT);
});
