import requests
from bs4 import BeautifulSoup

def fetch_earthquake_data():
    url = "https://riseq.seismo.gov.in/riseq/Earthquake/archive"

    payload = {
        "region": "I",
        "days": "C",
        "start_time": "22-03-2026",
        "end_time": "22-04-2026",
        "mag_type": "All",
        "magnitude-min": "0",
        "magnitude-max": "10",
        "depth-min": "0",
        "depth-max": "1000",
        "timezone": "2",
        "submit": "Apply"
    }

    headers = {
        "User-Agent": "Mozilla/5.0"
    }

    res = requests.post(url, data=payload, headers=headers)

    soup = BeautifulSoup(res.text, "html.parser")
    table = soup.find("table", {"id": "archive_eqs"})

    if not table:
        return []

    data = []

    for tr in table.find("tbody").find_all("tr"):
        cols = [td.text.strip() for td in tr.find_all("td")]

        if len(cols) < 6:
            continue

        data.append({
            "datetime": cols[0],
            "lat": float(cols[1]),
            "lon": float(cols[2]),
            "depth": float(cols[3]),
            "magnitude": cols[4],
            "location": cols[5]
        })

    return data


# 🔹 Example usage
if __name__ == "__main__":
    earthquakes = fetch_earthquake_data()
    
    print("Total events:", len(earthquakes))
    for eq in earthquakes[:5]:
        print(eq)
