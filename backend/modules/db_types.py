"""
Database driver strategy.

Each supported database type maps to a DB-API 2.0 connection. The rest of the
backend (inspector, crud, query_runner) talks to the connection generically.
"""
import os
import sqlite3

import psycopg2
import pymysql


SUPPORTED_TYPES = ("postgres", "mysql", "sqlite")


def _validate_common(config):
    """Fields every database type needs (in some form)."""
    errors = []
    if "db_type" not in config:
        errors.append("Missing field: db_type")
    if config.get("db_type") not in SUPPORTED_TYPES:
        errors.append(f"Unsupported db_type: {config.get('db_type')!r}. Must be one of {SUPPORTED_TYPES}.")
    return errors


def _validate_postgres(config):
    errors = []
    for field in ("host", "database", "user"):
        if not config.get(field):
            errors.append(f"Missing field: {field}")
    if errors:
        return errors
    try:
        port = int(config.get("port", 5432))
    except (TypeError, ValueError):
        return [f"Invalid port: {config.get('port')!r}"]
    config["port"] = port
    return []


def _validate_mysql(config):
    errors = []
    for field in ("host", "database", "user"):
        if not config.get(field):
            errors.append(f"Missing field: {field}")
    if errors:
        return errors
    try:
        port = int(config.get("port", 3306))
    except (TypeError, ValueError):
        return [f"Invalid port: {config.get('port')!r}"]
    config["port"] = port
    return []


def _validate_sqlite(config):
    errors = []
    db = config.get("database")
    if db is None or db == "":
        config["database"] = ":memory:"
    return errors


def validate_config(config):
    """Return a list of error strings. Empty list means OK.

    Mutates `config` in place to coerce types (e.g. port → int).
    """
    if config is None:
        return ["No config provided"]
    config = dict(config)  # don't mutate caller's dict during validation
    errors = _validate_common(config)
    if errors:
        return errors
    db_type = config["db_type"]
    if db_type == "postgres":
        return _validate_postgres(config)
    if db_type == "mysql":
        return _validate_mysql(config)
    if db_type == "sqlite":
        return _validate_sqlite(config)
    return [f"Unsupported db_type: {db_type}"]


def connect(config):
    """Open a connection. Returns (db_type, conn).

    Raises the driver's native error if connection fails. Caller is responsible
    for surfacing that as a useful error message.
    """
    db_type = config["db_type"]
    if db_type == "postgres":
        host = config["host"]
        port = int(config.get("port", 5432))
        password = config.get("password", "")

        def _connect(candidate_host):
            return psycopg2.connect(
                host=candidate_host,
                port=port,
                dbname=config["database"],
                user=config["user"],
                password=password,
                connect_timeout=5,
            )

        try_hosts = [host]
        if host in {"localhost", "127.0.0.1", "::1"}:
            for candidate in (
                os.environ.get("QUERYLENS_PG_SOCKET_DIR"),
                "/var/run/postgresql",
                "/tmp",
            ):
                if candidate and candidate not in try_hosts:
                    try_hosts.append(candidate)

        last_error = None
        for candidate_host in try_hosts:
            try:
                conn = _connect(candidate_host)
                break
            except psycopg2.OperationalError as e:
                last_error = e
        else:
            raise last_error

        conn.autocommit = True
        return db_type, conn

    if db_type == "mysql":
        conn = pymysql.connect(
            host=config["host"],
            port=int(config.get("port", 3306)),
            database=config["database"],
            user=config["user"],
            password=config.get("password", ""),
            connect_timeout=5,
            autocommit=True,
            cursorclass=pymysql.cursors.DictCursor,  # not used here, but harmless
        )
        return db_type, conn

    if db_type == "sqlite":
        # :memory: or a filesystem path
        path = config.get("database") or ":memory:"
        conn = sqlite3.connect(path, timeout=5, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        # sqlite3 needs an explicit commit/rollback; the existing code calls
        # conn.rollback() in run_query's except branch — that's a no-op if no
        # transaction is open, which is fine.
        return db_type, conn

    raise ValueError(f"Unsupported db_type: {db_type!r}")


def quote_identifier(name, db_type):
    """Quote a table/column identifier for the given driver.

    The crud module already sanitises names down to alnum + underscore; this
    function adds the per-driver quoting on top.
    """
    if db_type == "mysql":
        return f"`{name}`"
    # postgres and sqlite both accept double-quoted identifiers
    return f'"{name}"'
