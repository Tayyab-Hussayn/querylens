import logging

from flask import Flask, jsonify, request
from flask_cors import CORS
from werkzeug.exceptions import HTTPException

from modules.discovery import ensure_engine_dir
from routes.backup_routes import backup_bp
from routes.connection_routes import connection_bp
from routes.data_routes import data_bp
from routes.discovery_routes import discovery_bp
from routes.schema_routes import schema_bp


logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)


class StatusLogFilter(logging.Filter):
    def filter(self, record):
        return "/api/status" not in record.getMessage()


logging.getLogger("werkzeug").addFilter(StatusLogFilter())

app = Flask(__name__)
app.secret_key = "querylens-dev-secret"
CORS(app)

for engine in ["sqlite", "postgresql", "mysql", "mongodb"]:
    ensure_engine_dir(engine)

app.register_blueprint(connection_bp)
app.register_blueprint(schema_bp)
app.register_blueprint(data_bp)
app.register_blueprint(discovery_bp)
app.register_blueprint(backup_bp)


@app.route("/")
def health():
    return jsonify({"status": "ok", "service": "querylens-backend"}), 200


@app.errorhandler(404)
def not_found(e):
    return jsonify({"error": "Route not found"}), 404


@app.errorhandler(405)
def method_not_allowed(e):
    return jsonify({"error": "Method not allowed"}), 405


@app.errorhandler(Exception)
def handle_exception(e):
    if isinstance(e, HTTPException):
        return jsonify({"error": e.description, "type": type(e).__name__}), e.code
    app.logger.error(f"Unhandled exception on {request.path}: {str(e)}", exc_info=True)
    return jsonify({
        "error": str(e),
        "type": type(e).__name__,
    }), 500


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=False)
