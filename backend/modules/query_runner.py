"""
Query execution: SELECT, INSERT, UPDATE, DELETE, DDL.

Returns a uniform dict envelope so the frontend can branch on `type`.
"""
import datetime
import decimal
import json
from .connector import get_connection, get_db_type


def _sanitize_identifier(name):
    safe = "".join(c for c in str(name or "") if c.isalnum() or c == "_")
    if not safe or safe != str(name):
        raise ValueError("Identifiers can only contain letters, numbers, and underscores.")
    return safe


def _quote_identifier(name):
    from .db_types import quote_identifier
    return quote_identifier(_sanitize_identifier(name), get_db_type())


def _serialise_value(v):
    """Coerce values that aren't JSON-serialisable into strings/datetimes.

    Called when assembling the row dicts in run_query's SELECT branch.
    """
    if v is None or isinstance(v, (str, int, float, bool)):
        return v
    if isinstance(v, datetime.datetime):
        return v.isoformat()
    if isinstance(v, datetime.date):
        return v.isoformat()
    if isinstance(v, datetime.time):
        return v.isoformat()
    if isinstance(v, datetime.timedelta):
        return str(v)
    if isinstance(v, decimal.Decimal):
        return str(v)
    if isinstance(v, (bytes, bytearray, memoryview)):
        return f"<bytes: {len(bytes(v))}>"
    if isinstance(v, (set, frozenset)):
        return list(v)
    return str(v)


def run_query(sql, params=None):
    """
    Executes any SQL query and returns results as a dict.

    - SELECT queries  → returns columns + rows
    - INSERT/UPDATE/DELETE → returns affected row count
    - CREATE/DROP etc → returns success message
    """
    from .connector import get_db_type
    conn = get_connection()
    db_type = get_db_type()
    # All our drivers use the qmark (?) placeholder style except psycopg2,
    # which uses pyformat (%s). We rewrite %s → ? for sqlite so the same SQL
    # works across drivers. mysql/pymysql accepts both, but to be safe we
    # only rewrite for sqlite.
    if db_type == "sqlite" and params:
        sql = sql.replace("%s", "?")
    cursor = conn.cursor()

    try:
        cursor.execute(sql, params or ())

        if cursor.description:
            columns = [desc[0] for desc in cursor.description]
            rows = cursor.fetchall()
            result_rows = [
                {col: _serialise_value(row[idx]) for idx, col in enumerate(columns)}
                for row in rows
            ]
            return {
                "type": "select",
                "columns": columns,
                "rows": result_rows,
                "row_count": len(result_rows),
            }

        affected = cursor.rowcount
        try:
            conn.commit()
        except Exception:
            pass
        return {
            "type": "modify",
            "affected_rows": affected,
            "status": "success",
        }

    except Exception as e:
        try:
            conn.rollback()
        except Exception:
            pass
        return {
            "type": "error",
            "message": str(e),
        }

    finally:
        cursor.close()


def get_table_data(table_name, limit=100, offset=0, sort_col=None, sort_dir="ASC", filters=None):
    """Fetches rows from a table with pagination."""
    safe_name = _quote_identifier(table_name)
    params = []
    where_clauses = []

    parsed_filters = []
    if filters:
        parsed_filters = json.loads(filters) if isinstance(filters, str) else filters
    for flt in parsed_filters or []:
        column = _quote_identifier(flt.get("column"))
        operator = str(flt.get("operator") or "=").upper()
        if operator not in {"=", "!=", ">", "<", "LIKE", "IS NULL", "IS NOT NULL"}:
            raise ValueError(f"Unsupported filter operator: {operator}")
        if operator in {"IS NULL", "IS NOT NULL"}:
            where_clauses.append(f"{column} {operator}")
        else:
            where_clauses.append(f"{column} {operator} %s")
            params.append(flt.get("value"))

    sql = f"SELECT * FROM {safe_name}"
    if where_clauses:
        sql += " WHERE " + " AND ".join(where_clauses)

    if sort_col:
        direction = str(sort_dir or "ASC").upper()
        if direction not in {"ASC", "DESC"}:
            direction = "ASC"
        sql += f" ORDER BY {_quote_identifier(sort_col)} {direction}"

    sql += " LIMIT %s OFFSET %s"
    params.extend([limit, offset])
    return run_query(sql, tuple(params))


def get_row_count(table_name, filters=None):
    """Returns total number of rows in a table."""
    safe_name = _quote_identifier(table_name)
    params = []
    where_clauses = []
    parsed_filters = []
    if filters:
        parsed_filters = json.loads(filters) if isinstance(filters, str) else filters
    for flt in parsed_filters or []:
        column = _quote_identifier(flt.get("column"))
        operator = str(flt.get("operator") or "=").upper()
        if operator not in {"=", "!=", ">", "<", "LIKE", "IS NULL", "IS NOT NULL"}:
            raise ValueError(f"Unsupported filter operator: {operator}")
        if operator in {"IS NULL", "IS NOT NULL"}:
            where_clauses.append(f"{column} {operator}")
        else:
            where_clauses.append(f"{column} {operator} %s")
            params.append(flt.get("value"))
    sql = f"SELECT COUNT(*) as total FROM {safe_name}"
    if where_clauses:
        sql += " WHERE " + " AND ".join(where_clauses)
    result = run_query(sql, tuple(params))
    if result["type"] == "select":
        return result["rows"][0]["total"]
    return 0
