import requests
from bs4 import BeautifulSoup
import pandas as pd

url = "https://riseq.seismo.gov.in/riseq/Earthquake/archive"

payload = {
    "region": "I",
    "days": "C",
    "start_time": "22-04-2024",
    "end_time": "31-07-2024",
    "mag_type": "All",
    "magnitude-min": "5",
    "magnitude-max": "10",
    "depth-min": "0",
    "depth-max": "1000",
    "timezone": "2",
    "submit": "Apply"
}

headers = {
    "User-Agent": "Mozilla/5.0"
}

# 🔹 Fetch data
res = requests.post(url, data=payload, headers=headers)

if res.status_code != 200:
    print("❌ Request failed:", res.status_code)
    exit()

soup = BeautifulSoup(res.text, "html.parser")

# 🔹 Find table
table = soup.find("table", {"id": "archive_eqs"})

if not table:
    print("❌ Table not found — site structure changed")
    print(res.text[:1000])
    exit()

# 🔹 Extract rows
rows = []
for tr in table.find("tbody").find_all("tr"):
    cols = [td.text.strip() for td in tr.find_all("td")]

    # Skip malformed rows
    if len(cols) < 6:
        continue

    rows.append({
        "datetime": cols[0],
        "lat": float(cols[1]),
        "lon": float(cols[2]),
        "depth_km": float(cols[3]),
        "magnitude_raw": cols[4],
        "location": cols[5]
    })

# 🔹 Convert to DataFrame
df = pd.DataFrame(rows)

# 🔹 Optional: extract numeric magnitude (cleaning)
df["magnitude"] = df["magnitude_raw"].str.extract(r'(\d+\.\d+)').astype(float)

# 🔹 Save CSV
df.to_csv("earthquakes.csv", index=False)

# 🔹 Output
print("✅ Done. Rows:", len(df))
print(df.head())
