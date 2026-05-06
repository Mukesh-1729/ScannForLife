from flask import Flask, request, jsonify
import numpy as np
import cv2
import pickle
import tensorflow as tf

app = Flask(__name__)

# ================= LOAD MODEL =================
model = tf.keras.models.load_model("urine_strip_model.h5")
with open("strip_label_encoder.pkl", "rb") as f:
    label_encoder = pickle.load(f)

IMG_SIZE = 128

# ================= PREDICTION FUNCTION =================
def predict_strip_parameter(image):
    """
    Predict which parameter is present in the urine strip image.
    Returns:
        label (str) - one of glucose/protein/ketone/blood
        confidence (float) - % confidence
    """
    img = cv2.resize(image, (IMG_SIZE, IMG_SIZE))
    img = img / 255.0
    img = np.expand_dims(img, axis=0)

    preds = model.predict(img)  # shape: (1, num_classes)
    class_index = np.argmax(preds)
    label = label_encoder.inverse_transform([class_index])[0]
    confidence = float(np.max(preds) * 100)

    return label, confidence

# ================= DISEASE LOGIC =================
def map_to_disease(params, user_profile):
    glucose = params.get("glucose", False)
    protein = params.get("protein", False)
    ketone = params.get("ketone", False)
    blood = params.get("blood", False)

    diabetes = user_profile.get("diabetes") == "Yes"
    bp = user_profile.get("bloodPressure") == "Yes"
    alcohol = user_profile.get("alcohol") == "Yes"
    smoking = user_profile.get("smoking") == "Yes"

    # New logic for 4 parameters
    if glucose and protein and (ketone or diabetes):
        return "Diabetic Nephropathy"
    if protein and blood:
        return "Glomerulonephritis"
    if protein and not blood:
        return "Nephrotic Syndrome"
    if protein and (bp or smoking or alcohol):
        return "Chronic Kidney Disease (CKD)"
    if blood and not protein:
        return "Hematuria (Blood in urine)"
    
    return "No strong disease indication"

# ================= ROUTES =================
@app.route("/")
def home():
    return "ML API Running"

@app.route("/analyze", methods=["POST"])
def analyze_strip():
    if "image" not in request.files:
        return jsonify({"error": "No image uploaded"}), 400

    file = request.files["image"]
    user_profile = request.form.to_dict()

    # Read image
    img_bytes = np.frombuffer(file.read(), np.uint8)
    img = cv2.imdecode(img_bytes, cv2.IMREAD_COLOR)

    # Predict
    label, confidence = predict_strip_parameter(img)

    # Build params dictionary
    params_detected = {
        "glucose": label == "glucose",
        "protein": label == "protein",
        "ketone": label == "ketone",
        "blood": label == "blood"
    }

    # Map to disease
    disease = map_to_disease(params_detected, user_profile)

    # Make JSON-safe
    params_serializable = {k: bool(v) for k, v in params_detected.items()}

    return jsonify({
        "strip_parameter": str(label),
        "confidence": float(round(confidence, 2)),
        "params_detected": params_serializable,
        "disease": str(disease)
    })


if __name__ == "__main__":
    app.run(port=5000, debug=True)
