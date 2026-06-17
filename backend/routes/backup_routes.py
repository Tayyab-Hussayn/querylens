import base64
import os
from flask import Blueprint, request, jsonify
from modules.backup import BACKUP_DIR, create_backup, list_backups, restore_backup, delete_backup
from modules.connector import get_status, load_saved_connection

backup_bp = Blueprint('backup', __name__)


def _connection_info(payload):
    saved = load_saved_connection() or {}
    supplied = payload.get("connection_info") or {}
    info = {**saved, **supplied}
    status = get_status()
    if status.get("database") and not info.get("database"):
        info["database"] = status["database"]
    if status.get("host") and not info.get("host"):
        info["host"] = status["host"]
    if status.get("type") and not info.get("db_type"):
        info["db_type"] = status["type"]
    return info


@backup_bp.route('/api/backups', methods=['GET'])
def handle_list_backups():
    database = request.args.get("database")
    try:
        return jsonify({"backups": list_backups(database)}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@backup_bp.route('/api/backups/create', methods=['POST'])
def handle_create_backup():
    try:
        payload = request.get_json(silent=True) or {}
        info = _connection_info(payload)
        engine = payload.get("engine") or info.get("db_type")
        database = payload.get("database") or info.get("database")
        result = create_backup(engine, database, info)
        return jsonify(result), 200 if not result.get("success") is False else 400
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@backup_bp.route('/api/backups/restore', methods=['POST'])
def handle_restore_backup():
    try:
        payload = request.get_json(silent=True) or {}
        info = _connection_info(payload)
        engine = payload.get("engine") or info.get("db_type")
        backup_path = payload.get("path") or payload.get("backup_path") or payload.get("filename")
        if payload.get("content_base64") and payload.get("filename"):
            os.makedirs(BACKUP_DIR, exist_ok=True)
            backup_path = os.path.join(BACKUP_DIR, os.path.basename(payload["filename"]))
            with open(backup_path, "wb") as f:
                f.write(base64.b64decode(payload["content_base64"]))
        result = restore_backup(backup_path, engine, info)
        return jsonify(result), 200 if result.get("success") else 400
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@backup_bp.route('/api/backups/<filename>', methods=['DELETE'])
def handle_delete_backup(filename):
    try:
        return jsonify(delete_backup(os.path.basename(filename))), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500
