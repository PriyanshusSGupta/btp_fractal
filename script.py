import requests
import json5   # pip install json5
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

# 🔹 Fetch HTML
res = requests.post(url, data=payload, headers=headers)
html = res.text

# 🔹 Find JSON start
start = html.find("var json_")
if start == -1:
    print("❌ JSON variable not found in response")
    print(html[:1000])
    exit()

start = html.find("{", start)

# 🔹 Brace matching to extract full JS object
brace_count = 0
end = start

for i in range(start, len(html)):
    if html[i] == "{":
        brace_count += 1
    elif html[i] == "}":
        brace_count -= 1
        if brace_count == 0:
            end = i + 1
            break

json_str = html[start:end]

# 🔹 Parse using json5 (handles JS-style objects)
try:
    data = json5.loads(json_str)
except Exception as e:
    print("❌ Failed to parse JSON")
    print("Error:", e)
    print(json_str[:1000])
    exit()

# 🔹 Extract earthquake data
rows = []
for f in data.get("features", []):
    props = f.get("properties", {})
    coords = f.get("geometry", {}).get("coordinates", [None, None])

    rows.append({
        "date": props.get("date"),
        "time": props.get("time"),
        "lat": coords[1],
        "lon": coords[0],
        "depth": props.get("depth"),
        "magnitude": props.get("magnitude")
    })

# 🔹 Convert to DataFrame
df = pd.DataFrame(rows)

# 🔹 Save CSV
df.to_csv("earthquakes.csv", index=False)

print("✅ Done. Rows extracted:", len(df))
print(df.head())
