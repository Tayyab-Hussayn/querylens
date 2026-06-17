from flask import Blueprint, request, jsonify
from modules.connector import (
    connect, disconnect, get_status,
    save_connection, load_saved_connection, auto_reconnect
)

connection_bp = Blueprint('connection', __name__)



@connection_bp.route('/api/connect', methods=['POST'])
def handle_connect():
    """
    Expects JSON body:
    {
        "db_type": "postgres" | "mysql" | "sqlite",
        "host": "localhost",
        "port": 5432,
        "database": "querylens_db",
        "user": "postgres",
        "password": ""
    }
    """
    data = request.get_json() or {}

    if "db_type" not in data:
        data["db_type"] = "postgres"  # default for the dropdown-less form

    try:
        result = connect(data)
        return jsonify(result), 200
    except ValueError as e:
        return jsonify({"error": str(e)}), 400
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@connection_bp.route('/api/disconnect', methods=['POST'])
def handle_disconnect():
    try:
        return jsonify(disconnect()), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@connection_bp.route('/api/status', methods=['GET'])
def handle_status():
    try:
        return jsonify(get_status()), 200
    except Exception as e:
        return jsonify({"error": str(e), "connected": False}), 200


@connection_bp.route('/api/connections/save', methods=['POST'])
def handle_save_connection():
    try:
        data = request.get_json(silent=True) or {}
        return jsonify(save_connection(data)), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@connection_bp.route('/api/connections/saved', methods=['GET'])
def handle_load_saved_connection():
    try:
        config = load_saved_connection()
        return jsonify(config), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@connection_bp.route('/api/connections/auto-reconnect', methods=['POST'])
def handle_auto_reconnect():
    try:
        return jsonify(auto_reconnect()), 200
    except Exception as e:
        return jsonify({"connected": False, "error": str(e)}), 200
