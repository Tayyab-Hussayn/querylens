from flask import Blueprint, request, jsonify
from modules.connector import disconnect
from modules.discovery import (
    detect_installed_engines,
    discover_databases,
    get_connection_defaults,
    create_database,
    delete_database,
)

discovery_bp = Blueprint('discovery', __name__)


@discovery_bp.route('/api/discovery/engines', methods=['GET'])
def handle_get_engines():
    try:
        engines = detect_installed_engines()
        return jsonify(engines), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@discovery_bp.route('/api/discovery/databases', methods=['GET'])
def handle_get_databases():
    engine = request.args.get('engine')
    if not engine:
        return jsonify({"error": "Missing required parameter: engine"}), 400
    try:
        databases = discover_databases(engine)
        return jsonify(databases), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@discovery_bp.route('/api/discovery/create-database', methods=['POST'])
def handle_create_database():
    data = request.get_json(silent=True) or {}
    engine = data.get('engine')
    name = data.get('name')
    if not engine or not name:
        return jsonify({"success": False, "message": "Missing required fields: engine, name"}), 400
    try:
        result = create_database(engine, name)
        return jsonify(result), 200 if result.get("success") else 400
    except Exception as e:
        return jsonify({"success": False, "message": str(e)}), 500


@discovery_bp.route('/api/discovery/delete-database', methods=['DELETE'])
def handle_delete_database():
    data = request.get_json(silent=True) or {}
    engine = data.get('engine')
    name = data.get('name')
    if not engine or not name:
        return jsonify({"success": False, "message": "Missing required fields: engine, name"}), 400
    try:
        result = delete_database(engine, name)
        return jsonify(result), 200 if result.get("success") else 400
    except Exception as e:
        return jsonify({"success": False, "message": str(e)}), 500


@discovery_bp.route('/api/connections/disconnect', methods=['POST'])
def handle_connections_disconnect():
    try:
        return jsonify(disconnect()), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@discovery_bp.route('/api/discovery/defaults', methods=['GET'])
def handle_get_defaults():
    engine = request.args.get('engine')
    database = request.args.get('database')
    if not engine or not database:
        return jsonify({"error": "Missing required parameters: engine, database"}), 400
    try:
        defaults = get_connection_defaults(engine, database)
        return jsonify(defaults), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500
