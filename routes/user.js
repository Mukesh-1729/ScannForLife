const express = require("express");
const router = express.Router();
const multer = require("multer");
const PDFDocument = require("pdfkit");
const fs = require("fs");
const path = require("path");
const axios = require("axios");
const FormData = require("form-data");

const User = require("../models/user");
const Report = require("../models/report");

// multer config (store image in memory)
const upload = multer({ storage: multer.memoryStorage() });

/* ================= DASHBOARD ================= */
router.get("/dashboard", async (req, res) => {
  if (!req.session.userId) return res.redirect("/auth/login");

  try {
    const user = await User.findById(req.session.userId);
    res.render("dashboard", { user });
  } catch (err) {
    console.error(err);
    res.send("Error loading dashboard");
  }
});

//* ================= PROFILE PAGE ================= */
 router.get("/profile", async (req, res) => { if (!req.session.userId) return res.redirect("/auth/login"); try { const user = await User.findById(req.session.userId); res.render("profile", { user }); } catch (err) { console.log(err); res.send("Error loading profile"); } }); 
 /* ================= UPDATE PROFILE ================= */
  router.post("/profile", async (req, res) => { if (!req.session.userId) return res.redirect("/auth/login"); try { await User.findByIdAndUpdate(req.session.userId, req.body); res.redirect("/user/profile"); } catch (err) { console.log(err); res.send("Profile update failed"); } });

/* ================= UPLOAD PAGE ================= */
router.get("/upload", (req, res) => {
  if (!req.session.userId) return res.redirect("/auth/login");
  res.render("upload");
});

/* ================= HANDLE UPLOAD ================= */
router.post("/upload", upload.single("stripImage"), async (req, res) => {
  if (!req.session.userId) return res.redirect("/auth/login");

  try {
    const user = await User.findById(req.session.userId);
    if (!req.file) return res.send("No file uploaded");

    // Save report with image + user snapshot
    const newReport = new Report({
      userId: req.session.userId,
      image: { data: req.file.buffer, contentType: req.file.mimetype },
      profileSnapshot: {
        name: user.name,
        email: user.email,
        age: user.age,
        weight: user.weight,
        height: user.height,
        waterIntake: user.waterIntake,
        diabetes: user.diabetes,
        diabetesYears: user.diabetesYears,
        bloodPressure: user.bloodPressure,
        bpYears: user.bpYears,
        alcohol: user.alcohol,
        alcoholFrequency: user.alcoholFrequency,
        smoking: user.smoking,
        smokingYears: user.smokingYears
      },
      createdAt: new Date()
    });

    await newReport.save();

    // ================= CALL FLASK ML API =================
    const formData = new FormData();
    formData.append("image", req.file.buffer, req.file.originalname);

    ["diabetes","bloodPressure","alcohol","smoking"].forEach(field => {
      if(user[field]) formData.append(field, user[field]);
    });

    let flaskRes;
    try {
      flaskRes = await axios.post("http://127.0.0.1:5000/analyze", formData, {
        headers: formData.getHeaders(),
        timeout: 15000 // 15s timeout
      });
    } catch (axiosErr) {
      console.error("Flask API Error:", axiosErr.response?.data || axiosErr.message);
      return res.send(`ML Analysis Failed: ${axiosErr.response?.data?.error || axiosErr.message}`);
    }

    // Save ML results in report
    newReport.strip_parameter = flaskRes.data.strip_parameter;
    newReport.confidence = flaskRes.data.confidence;
    newReport.disease = flaskRes.data.disease;
    await newReport.save();

    res.redirect("/user/analyze/" + newReport._id);

  } catch (err) {
    console.error("Upload Handler Error:", err);
    res.send("Image upload or analysis failed: " + err.message);
  }
});

/* ================= ANALYZE SINGLE REPORT ================= */
// ✅ Removed analyze/:id page. Now redirect to reports with flash message
router.get("/analyze/:id", async (req, res) => {
  if (!req.session.userId) return res.redirect("/auth/login");

  try {
    // Optional: you could check if report exists, but we'll just redirect
    req.session.message = "Analysis completed! Check your reports below.";
    res.redirect("/user/reports");
  } catch (err) {
    console.error(err);
    res.send("Error redirecting to reports");
  }
});

/* ================= ALL REPORTS PAGE ================= */
router.get("/reports", async (req, res) => {
  if (!req.session.userId) return res.redirect("/auth/login");

  try {
    // Fetch logged-in user info
    const user = await User.findById(req.session.userId);

    // Fetch all reports for this user
    const reports = await Report.find({ userId: req.session.userId }).sort({ createdAt: -1 });

    // Pass both user and reports to the template
    res.render("reports", { user, reports });
  } catch (err) {
    console.error(err);
    res.send("Error loading reports");
  }
});

/* ================= DOWNLOAD REPORT AS PDF ================= */
router.get("/reports/download/:id", async (req, res) => {
  if (!req.session.userId) return res.redirect("/auth/login");

  try {
    const report = await Report.findById(req.params.id);
    if (!report) return res.send("Report not found");

    const doc = new PDFDocument();
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=report_${report._id}.pdf`);
    doc.pipe(res);

    // ================= USER DATA =================
    const p = report.profileSnapshot;
    doc.fontSize(20).text("Urine Strip Report", { align: 'center' });
    doc.moveDown();
    doc.fontSize(16).text("User Data", { underline: true });
    doc.fontSize(12)
      .text(`Name: ${p.name}`)
      .text(`Age: ${p.age} yrs`)
      .text(`Diabetes: ${p.diabetes} (${p.diabetesYears || 0} yrs)`)
      .text(`Blood Pressure: ${p.bloodPressure} (${p.bpYears || 0} yrs)`)
      .text(`Alcohol: ${p.alcohol} (${p.alcoholFrequency || 'N/A'})`)
      .text(`Smoking: ${p.smoking} (${p.smokingYears || 0} yrs)`);

    doc.moveDown();

    // ================= ML ANALYSIS =================
    doc.fontSize(16).text("ML Analysis Results", { underline: true });
    doc.fontSize(12)
      .text(`Detected Parameter: ${report.strip_parameter || "N/A"}`)
      .text(`Confidence: ${report.confidence || 0} %`)
      .text(`Predicted Disease: ${report.disease || "N/A"}`);

    doc.moveDown();

    // ================= DIET & MEDICATION =================
    const disease = report.disease || "N/A";

    const recommendations = {
      "Diabetic Nephropathy": {
        diet: "Low sugar diet, high fiber, avoid processed foods. Increase water intake.",
        medication: "Consult doctor for insulin management or anti-diabetic drugs."
      },
      "Glomerulonephritis": {
        diet: "Reduce salt intake, balanced protein, avoid high-fat foods.",
        medication: "Diuretics, immunosuppressants as per doctor prescription."
      },
      "Nephrotic Syndrome": {
        diet: "Low salt, moderate protein, avoid saturated fats.",
        medication: "Corticosteroids and immunosuppressive drugs under medical supervision."
      },
      "Chronic Kidney Disease (CKD)": {
        diet: "Low protein, low sodium, avoid high potassium foods.",
        medication: "ACE inhibitors, blood pressure control, follow nephrologist advice."
      },
      "Hematuria (Blood in urine)": {
        diet: "Hydrate well, avoid alcohol and spicy foods.",
        medication: "Depends on underlying cause, consult a doctor."
      },
      "No strong disease indication": {
        diet: `For veg people: apples, potato, cucumber, grapes, seeds (might be allergenic), dry seeds, pickles.\n
For non-veg people: fish, hot dog, bacon, prawns, boiled eggs.\n
Proper water intake, proper sleep schedule, proper salt intake, vitamins tablets`,

        medication: "No medication needed."
      }
    };

    const rec = recommendations[disease] || recommendations["No strong disease indication"];
    // Add lifestyle habits if present
let lifestyleAdvice = "";
if (p.alcohol && p.alcohol.toLowerCase() === "yes") {
  lifestyleAdvice += "Limit alcohol consumption.\n";
}
if (p.smoking && p.smoking.toLowerCase() === "yes") {
  lifestyleAdvice += "Avoid smoking.\n";
}
if (lifestyleAdvice) {
  rec.diet += "\n" + lifestyleAdvice.trim();
}
    doc.fontSize(16).text("Diet & Medication Recommendations", { underline: true });
    doc.fontSize(12)
      .text(`Diet & Lifestyle: ${rec.diet}`)
      .text(`Medication: ${rec.medication}`);

    doc.moveDown();

    // ================= IMAGE =================
    if (report.image?.data) {
      const tempDir = path.join(__dirname, "..", "temp");
      fs.mkdirSync(tempDir, { recursive: true });

      const imgPath = path.join(tempDir, `${report._id}.png`);
      fs.writeFileSync(imgPath, report.image.data);

      doc.addPage();
      doc.fontSize(16).text("Uploaded Urine Strip", { align: "center" });
      doc.image(imgPath, { fit: [400, 400], align: 'center', valign: 'center' });

      fs.unlinkSync(imgPath);
    }

    doc.end();

  } catch (err) {
    console.error(err);
    res.send("Error generating PDF");
  }
});





module.exports = router;
