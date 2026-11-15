from datetime import date, datetime
from decimal import Decimal

from flask import Flask, jsonify, render_template, request

from load.db_connection import get_connection

app = Flask(__name__)


def query_filters():
    """Return SQL conditions and values shared by dashboard endpoints."""
    conditions = []
    values = []
    filters = {
        "city_name": request.args.get("city", ""),
        "market_name": request.args.get("market", ""),
        "category_name": request.args.get("category", ""),
        "price_date": request.args.get("date", ""),
    }
    for column, value in filters.items():
        if value:
            conditions.append(f"{column} = %s")
            values.append(value)
    return (" WHERE " + " AND ".join(conditions)) if conditions else "", values


def json_value(value):
    if isinstance(value, (date, datetime)):
        return value.isoformat()
    if isinstance(value, Decimal):
        return float(value)
    return value


def rows_as_json(rows):
    return [{key: json_value(value) for key, value in row.items()} for row in rows]


def run_query(query, values=()):
    connection = get_connection()
    cursor = connection.cursor(dictionary=True)
    try:
        cursor.execute(query, values)
        return cursor.fetchall()
    finally:
        cursor.close()
        connection.close()


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/filters")
def api_filters():
    try:
        dates = run_query("SELECT DISTINCT price_date FROM vw_price_analysis ORDER BY price_date DESC")
        cities = run_query("SELECT DISTINCT city_name FROM vw_price_analysis ORDER BY city_name")
        markets = run_query("SELECT DISTINCT market_name FROM vw_price_analysis ORDER BY market_name")
        categories = run_query("SELECT DISTINCT category_name FROM vw_price_analysis ORDER BY category_name")
        return jsonify({
            "dates": [json_value(row["price_date"]) for row in dates],
            "cities": [row["city_name"] for row in cities],
            "markets": [row["market_name"] for row in markets],
            "categories": [row["category_name"] for row in categories],
        })
    except Exception as error:
        return jsonify({"error": str(error)}), 500


@app.route("/api/prices")
def api_prices():
    try:
        where, values = query_filters()
        query = f"""
            SELECT item_name, specification, category_name, city_name, market_name,
                   price_date, price_average, currency
            FROM vw_price_analysis{where}
            ORDER BY price_date DESC, item_name
        """
        return jsonify(rows_as_json(run_query(query, values)))
    except Exception as error:
        return jsonify({"error": str(error)}), 500


@app.route("/api/summary")
def api_summary():
    try:
        where, values = query_filters()
        query = f"""
            SELECT AVG(price_average) AS overall_average_price,
                   COUNT(DISTINCT market_name) AS total_markets,
                   COUNT(DISTINCT item_name) AS total_items,
                   COUNT(*) AS total_price_records
            FROM vw_price_analysis{where}
        """
        result = run_query(query, values)[0]
        return jsonify({
            "overall_average_price": json_value(result["overall_average_price"]) or 0,
            "total_markets": result["total_markets"] or 0,
            "total_items": result["total_items"] or 0,
            "total_price_records": result["total_price_records"] or 0,
            "currency": "PHP",
        })
    except Exception as error:
        return jsonify({"error": str(error)}), 500


@app.route("/api/market-averages")
def api_market_averages():
    try:
        where, values = query_filters()
        query = f"""
            SELECT market_name, AVG(price_average) AS average_price, COUNT(*) AS price_count
            FROM vw_price_analysis{where}
            GROUP BY market_name ORDER BY average_price DESC
        """
        return jsonify(rows_as_json(run_query(query, values)))
    except Exception as error:
        return jsonify({"error": str(error)}), 500


@app.route("/api/price-trend")
def api_price_trend():
    try:
        where, values = query_filters()
        query = f"""
            SELECT price_date, AVG(price_average) AS average_price
            FROM vw_price_analysis{where}
            GROUP BY price_date ORDER BY price_date
        """
        rows = rows_as_json(run_query(query, values))
        return jsonify({
            "labels": [row["price_date"] for row in rows],
            "prices": [row["average_price"] or 0 for row in rows],
        })
    except Exception as error:
        return jsonify({"error": str(error)}), 500


if __name__ == "__main__":
    app.run(debug=True, host="0.0.0.0", port=5000)
