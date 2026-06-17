from flask import Blueprint, request, jsonify
from modules.query_runner import run_query, get_table_data, get_row_count
from modules.crud import (
    insert_row,
    update_row,
    delete_row,
    create_table,
    rename_table,
    delete_table,
    duplicate_table,
    delete_rows_bulk,
    add_column,
    drop_column,
    rename_column,
    alter_column_type,
    create_index,
    drop_index,
)
from modules.inspector import get_indexes

data_bp = Blueprint('data', __name__)


@data_bp.route('/api/tables/<table_name>/rows', methods=['GET'])
def handle_get_rows(table_name):
    # Read pagination params from URL: /api/tables/users/rows?limit=50&offset=0
    limit = request.args.get('limit', 100, type=int)
    offset = request.args.get('offset', 0, type=int)
    sort_col = request.args.get('sort_col')
    sort_dir = request.args.get('sort_dir', 'ASC')
    filters = request.args.get('filters')

    try:
        data = get_table_data(table_name, limit, offset, sort_col, sort_dir, filters)
        total = get_row_count(table_name, filters)
        data["total"] = total
        return jsonify(data), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@data_bp.route('/api/tables/create', methods=['POST'])
def handle_create_table():
    payload = request.get_json(silent=True) or {}
    try:
        return jsonify(create_table(payload.get("table_name"), payload.get("columns", []))), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@data_bp.route('/api/tables/rename', methods=['POST'])
def handle_rename_table():
    payload = request.get_json(silent=True) or {}
    try:
        return jsonify(rename_table(payload.get("old_name"), payload.get("new_name"))), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@data_bp.route('/api/tables/duplicate', methods=['POST'])
def handle_duplicate_table():
    payload = request.get_json(silent=True) or {}
    try:
        return jsonify(duplicate_table(
            payload.get("source"),
            payload.get("target"),
            bool(payload.get("include_data")),
        )), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@data_bp.route('/api/tables/<table_name>/columns/add', methods=['POST'])
def handle_add_column(table_name):
    payload = request.get_json(silent=True) or {}
    try:
        return jsonify(add_column(
            table_name,
            payload.get("name"),
            payload.get("type"),
            bool(payload.get("not_null")),
            payload.get("default"),
        )), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@data_bp.route('/api/tables/<table_name>/columns/drop', methods=['POST'])
def handle_drop_column(table_name):
    payload = request.get_json(silent=True) or {}
    try:
        return jsonify(drop_column(table_name, payload.get("name"))), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@data_bp.route('/api/tables/<table_name>/columns/rename', methods=['POST'])
def handle_rename_column(table_name):
    payload = request.get_json(silent=True) or {}
    try:
        return jsonify(rename_column(table_name, payload.get("old_name"), payload.get("new_name"))), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@data_bp.route('/api/tables/<table_name>/columns/alter-type', methods=['POST'])
def handle_alter_column_type(table_name):
    payload = request.get_json(silent=True) or {}
    try:
        return jsonify(alter_column_type(table_name, payload.get("name"), payload.get("type"))), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@data_bp.route('/api/tables/<table_name>/indexes', methods=['GET'])
def handle_get_indexes(table_name):
    try:
        return jsonify({"indexes": get_indexes(table_name)}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@data_bp.route('/api/tables/<table_name>/indexes/create', methods=['POST'])
def handle_create_index(table_name):
    payload = request.get_json(silent=True) or {}
    try:
        return jsonify(create_index(
            table_name,
            payload.get("index_name"),
            payload.get("columns", []),
            bool(payload.get("unique")),
        )), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@data_bp.route('/api/tables/<table_name>/indexes/<index_name>', methods=['DELETE'])
def handle_drop_index(table_name, index_name):
    try:
        return jsonify(drop_index(index_name, table_name)), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@data_bp.route('/api/tables/<table_name>/rows', methods=['POST'])
def handle_insert_row(table_name):
    # Request body contains the new row data as JSON
    row_data = request.get_json(silent=True) or {}
    try:
        return jsonify(insert_row(table_name, row_data)), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@data_bp.route('/api/tables/<table_name>/rows/<row_id>', methods=['PUT'])
def handle_update_row(table_name, row_id):
    payload = request.get_json(silent=True) or {}
    try:
        return jsonify(
            update_row(
                table_name,
                row_id,
                payload.get("data", {}),
                payload.get("id_column", "id"),
            )
        ), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@data_bp.route('/api/tables/<table_name>/rows/<row_id>', methods=['DELETE'])
def handle_delete_row(table_name, row_id):
    try:
        payload = request.get_json(silent=True) or {}
        return jsonify(delete_row(table_name, row_id, payload.get("id_column", "id"))), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@data_bp.route('/api/tables/<table_name>', methods=['DELETE'])
def handle_delete_table(table_name):
    try:
        return jsonify(delete_table(table_name)), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@data_bp.route('/api/tables/<table_name>/rows/bulk', methods=['DELETE'])
def handle_delete_rows_bulk(table_name):
    payload = request.get_json(silent=True) or {}
    try:
        return jsonify(delete_rows_bulk(
            table_name,
            payload.get("ids", []),
            payload.get("id_column", "id"),
        )), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@data_bp.route('/api/query', methods=['POST'])
def handle_run_query():
    # Raw SQL execution endpoint
    try:
        body = request.get_json(silent=True) or {}

        if "sql" not in body:
            return jsonify({"error": "Missing 'sql' field"}), 400

        result = run_query(body["sql"])
        return jsonify(result), 200
    except Exception as e:
        return jsonify({"type": "error", "message": str(e), "error": str(e)}), 200
