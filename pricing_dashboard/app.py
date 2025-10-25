from flask import Flask, render_template, request, jsonify
import random, time, uuid, re
from datetime import datetime

app = Flask(__name__)

# ---- in-memory DB (per run) ----
DB = {}  # { product_id: {meta, history, last_tick} }

# helpers
def infer_from_url(url: str):
    url = url.strip()
    site = "Amazon" if "amazon" in url.lower() else ("Flipkart" if "flipkart" in url.lower() else "Unknown")
    # try to guess a "name" from slug
    slug = re.sub(r"https?://(www\.)?", "", url).split("?")[0]
    slug = slug.rsplit("/", 1)[-1]
    slug = slug.replace("-", " ").replace("_", " ")
    name_guess = slug.title() if slug else ("Product from " + site)

    words = url.lower()

    if any(k in words for k in ["laptop", "notebook", "macbook"]):
        ptype = "Laptop"
    elif any(k in words for k in ["phone", "mobile", "smartphone", "iphone", "android"]):
        ptype = "Mobile"
    elif any(k in words for k in ["headphone", "earbud", "earphone", "headset"]):
        ptype = "Headphones"
    elif any(k in words for k in ["tv", "television", "oled", "ledtv"]):
        ptype = "Television"
    elif any(k in words for k in ["watch", "smartwatch", "wristwatch"]):
        ptype = "Watch"
    elif any(k in words for k in ["shoe", "sneaker", "sandals", "boots"]):
        ptype = "Shoes"
    elif any(k in words for k in ["camera", "dslr", "mirrorless", "gopro"]):
        ptype = "Camera"
    elif any(k in words for k in ["fridge", "refrigerator", "freezer"]):
        ptype = "Refrigerator"
    elif any(k in words for k in ["ac", "airconditioner", "cooler"]):
        ptype = "Air Conditioner"
    elif any(k in words for k in ["washingmachine", "laundry"]):
        ptype = "Washing Machine"
    elif any(k in words for k in ["book", "novel", "textbook", "magazine"]):
        ptype = "Book"
    elif any(k in words for k in ["furniture", "sofa", "chair", "table", "bed"]):
        ptype = "Furniture"
    elif any(k in words for k in ["bag", "backpack", "handbag", "luggage"]):
        ptype = "Bag"
    elif any(k in words for k in ["toy", "lego", "doll", "game"]):
        ptype = "Toy"
    elif any(k in words for k in ["jewel", "ring", "necklace", "bracelet"]):
        ptype = "Jewellery"
    elif any(k in words for k in ["shirt", "tshirt", "jeans", "pant", "dress", "clothing"]):
        ptype = "Clothing"
    else:
        ptype = "General"

    return site, name_guess, ptype


def make_seed_prices():
    base = random.randint(999, 59999)
    offer = max(int(base * random.uniform(0.8, 0.97)), 499)
    return base, offer

def init_history():
    # 12 months sales + price series to start
    months = list(range(1, 13))
    sold = [random.randint(60, 120) for _ in months]
    # time series for charts (last 30 ticks)
    times = [datetime.now().strftime("%H:%M:%S")]
    sales_time = [random.randint(10, 50)]
    price_time = [random.randint(1000, 50000)]
    return {
        "months": months,          # 1..12
        "sold_per_month": sold,    # monthly units
        "times": times,            # HH:MM:SS
        "sales_over_time": sales_time,
        "price_over_time": price_time
    }

def tick(product):
    """ mutate a product a little on each poll to simulate 'real time' """
    now = time.time()
    if now - product["last_tick"] < 5:
        return

    product["last_tick"] = now
    drift = random.randint(-3, 3)
    product["price"] = max(product["price"] + drift, 99)

    if random.random() < 0.3:
        offer_drift = random.randint(-10, 0)
        product["offer_price"] = max(product["price"] + offer_drift, 49)

    product["min_price"] = min(product["min_price"], product["offer_price"])
    product["max_price"] = max(product["max_price"], product["price"])

    h = product["history"]
    h["times"].append(datetime.now().strftime("%H:%M:%S"))
    sdelta = max(0, int(random.gauss(12, 7)))
    h["sales_over_time"].append(sdelta)
    h["price_over_time"].append(product["offer_price"])

    for key in ("times","sales_over_time","price_over_time"):
        if len(h[key]) > 50:
            h[key] = h[key][-50:]

    idx = datetime.now().month - 1
    h["sold_per_month"][idx] += random.randint(0, 6)

@app.route("/")
def home():
    return render_template("index.html")

@app.route("/api/track", methods=["POST"])
def api_track():
    data = request.get_json() or {}
    url = data.get("url", "").strip()
    if not url:
        return jsonify({"error":"No URL provided"}), 400

    site, name, ptype = infer_from_url(url)
    price, offer = make_seed_prices()
    pid = str(uuid.uuid4())
    history = init_history()
    history["price_over_time"][0] = offer

    DB[pid] = {
        "id": pid,
        "url": url,
        "site": site,
        "name": name,
        "type": ptype,
        "price": price,
        "offer_price": offer,
        "min_price": offer,
        "max_price": price,
        "history": history,
        "last_tick": time.time()
    }
    return jsonify(DB[pid])

@app.route("/api/poll/<pid>")
def api_poll(pid):
    product = DB.get(pid)
    if not product:
        return jsonify({"error":"Unknown product"}), 404
    tick(product)
    return jsonify(product)

if __name__ == "__main__":
    app.run(debug=True)
