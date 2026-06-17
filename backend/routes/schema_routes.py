from flask import Blueprint, jsonify, request
from modules.inspector import get_tables, get_columns, get_full_schema, get_db_stats, get_relationships, get_table_sizes, search_all_tables
from modules.crud import add_foreign_key, drop_foreign_key

schema_bp = Blueprint('schema', __name__)


@schema_bp.route('/api/tables', methods=['GET'])
def handle_get_tables():
    try:
        return jsonify({"tables": get_tables()}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@schema_bp.route('/api/tables/<table_name>/columns', methods=['GET'])
def handle_get_columns(table_name):
    # table_name comes from the URL: /api/tables/users/columns
    try:
        return jsonify({"columns": get_columns(table_name)}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@schema_bp.route('/api/schema', methods=['GET'])
def handle_get_schema():
    try:
        return jsonify({"schema": get_full_schema()}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@schema_bp.route('/api/stats', methods=['GET'])
def handle_get_stats():
    try:
        return jsonify(get_db_stats()), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@schema_bp.route('/api/tables/sizes', methods=['GET'])
def handle_get_table_sizes():
    try:
        return jsonify({"sizes": get_table_sizes()}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@schema_bp.route('/api/relationships', methods=['GET'])
def handle_get_relationships():
    try:
        return jsonify({"relationships": get_relationships()}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@schema_bp.route('/api/relationships/add', methods=['POST'])
def handle_add_relationship():
    payload = request.get_json(silent=True) or {}
    try:
        return jsonify(add_foreign_key(
            payload.get("table"),
            payload.get("column"),
            payload.get("ref_table"),
            payload.get("ref_column"),
            payload.get("constraint_name"),
        )), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@schema_bp.route('/api/relationships/<constraint_name>', methods=['DELETE'])
def handle_drop_relationship(constraint_name):
    payload = request.get_json(silent=True) or {}
    try:
        return jsonify(drop_foreign_key(payload.get("table"), constraint_name)), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@schema_bp.route('/api/search', methods=['GET'])
def handle_search():
    query = request.args.get('q', '')
    try:
        return jsonify({"results": search_all_tables(query, get_tables())}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500
