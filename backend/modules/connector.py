"""
Active connection holder.

Single global connection per backend process. Stores the connection alongside
its driver type so the right identifier-quoting rules and quirks can be applied
in other modules.
"""
import logging

from . import db_types


logger = logging.getLogger(__name__)

# Two slots so we can tell "we've never connected" from "we connected and
# disconnected cleanly". `conn` may be None while `type` is still set, briefly,
# during disconnect().
_state = {"type": None, "conn": None}


def connect(config):
    """
    Open a database connection.

    config = {
        "db_type": "postgres" | "mysql" | "sqlite",
        "host": ..., "port": ..., "database": ..., "user": ..., "password": ...
    }

    Returns {"status": "connected", "database": ...} on success.
    Raises ValueError on bad config; lets the driver's native error propagate
    for connection failures.
    """
    global _state

    errors = db_types.validate_config(config)
    if errors:
        raise ValueError("; ".join(errors))

    cleaned = dict(config)
    try:
        db_type, conn = db_types.connect(cleaned)
    except Exception as e:
        logger.warning("Database connection failed: %s", e)
        raise

    # Close any existing connection first
    disconnect()

    _state = {"type": db_type, "conn": conn}

    return {"status": "connected", "database": cleaned.get("database"), "type": db_type}


def get_connection():
    """Return the live DB-API connection. Raises ConnectionError if none."""
    conn = _state.get("conn")
    if conn is None:
        raise ConnectionError("No active database connection. Connect first.")
    return conn


def get_db_type():
    """Return the active driver's type, or None."""
    return _state.get("type")


def is_connection_alive():
    """Return True if the current DB-API connection can execute a trivial query."""
    try:
        conn = get_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT 1")
        cursor.close()
        return True
    except Exception as e:
        logger.warning("Connection health check failed: %s", e)
        return False


def get_status():
    """Snapshot of current connection for the /api/status endpoint."""
    db_type = _state.get("type")
    conn = _state.get("conn")
    if conn is None:
        return {"connected": False, "type": None, "database": None, "host": None}
    if not is_connection_alive():
        reconnect = auto_reconnect()
        if reconnect.get("connected"):
            return get_status()
        disconnect()
        return {"connected": False, "type": None, "database": None, "host": None}
    # We don't store host/port/password by design (we don't want secrets
    # lingering in module state). Best-effort: ask the connection.
    info = {"connected": True, "type": db_type, "database": None, "host": None}
    try:
        ds = conn.get_dsn_parameters() if db_type == "postgres" else None
        if ds:
            info["database"] = ds.get("dbname")
            info["host"] = ds.get("host")
    except Exception:
        pass
    return info


def disconnect():
    """Close the active connection cleanly."""
    global _state
    conn = _state.get("conn")
    if conn is not None:
        try:
            conn.close()
        except Exception as e:
            logger.warning("Failed to close database connection cleanly: %s", e)
    _state = {"type": None, "conn": None}
    return {"status": "disconnected"}


def save_connection(config):
    """Save connection config to ~/.querylens/connections.json."""
    import os
    import json
    path = os.path.expanduser("~/.querylens/connections.json")
    try:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        # Filter config keys that are strings/ints/bools
        cleaned = {k: v for k, v in config.items() if isinstance(v, (str, int, float, bool))}
        with open(path, "w") as f:
            json.dump(cleaned, f, indent=2)
        return {"status": "saved"}
    except Exception as e:
        return {"status": "error", "message": str(e)}


def load_saved_connection():
    """Read saved connection config from ~/.querylens/connections.json."""
    import os
    import json
    path = os.path.expanduser("~/.querylens/connections.json")
    try:
        if os.path.exists(path):
            with open(path, "r") as f:
                return json.load(f)
        return {}
    except Exception as e:
        logger.warning("Failed to load saved connection: %s", e)
        return {}


def auto_reconnect():
    """On app start, attempt to reconnect using the saved config silently."""
    config = load_saved_connection()
    if not config or "db_type" not in config:
        return {"connected": False, "error": "No saved connection config found"}
    try:
        result = connect(config)
        return {"connected": True, "database": result.get("database"), "type": result.get("type")}
    except Exception as e:
        return {"connected": False, "error": str(e)}
