from .connector import get_connection, get_db_type
from .query_runner import run_query


def sanitize_identifier(name):
    safe = "".join(c for c in str(name or "") if c.isalnum() or c == "_")
    if not safe or safe != str(name):
        raise ValueError("Identifiers can only contain letters, numbers, and underscores.")
    return safe


def quoted_identifier(name):
    from .db_types import quote_identifier
    return quote_identifier(sanitize_identifier(name), get_db_type())


def normalize_column_type(col_type):
    allowed = {
        "TEXT", "VARCHAR(255)", "INTEGER", "BIGINT", "BOOLEAN", "DATE",
        "TIMESTAMP", "SERIAL", "FLOAT", "JSON", "UUID"
    }
    normalized = str(col_type or "TEXT").upper()
    if normalized not in allowed:
        raise ValueError(f"Unsupported column type: {col_type}")
    db_type = get_db_type()
    if db_type == "sqlite":
        return {
            "VARCHAR(255)": "TEXT",
            "BIGINT": "INTEGER",
            "BOOLEAN": "INTEGER",
            "TIMESTAMP": "TEXT",
            "SERIAL": "INTEGER",
            "FLOAT": "REAL",
            "JSON": "TEXT",
            "UUID": "TEXT",
        }.get(normalized, normalized)
    if db_type == "mysql" and normalized == "SERIAL":
        return "BIGINT UNSIGNED NOT NULL AUTO_INCREMENT"
    return normalized


def metadata_success(message):
    return {"type": "modify", "status": "success", "message": message}


def insert_row(table_name, data: dict):
    """
    Inserts a new row into a table.
    
    data = {"name": "Alice", "email": "alice@test.com", "age": 28}
    Builds → INSERT INTO users (name, email, age) VALUES (%s, %s, %s)
    """
    safe_table = quoted_identifier(table_name)

    columns = [quoted_identifier(col) for col in data.keys()]
    values  = list(data.values())

    # Build column list string:  "name, email, age"
    col_str = ", ".join(columns)

    # Build placeholders string: "%s, %s, %s"
    placeholders = ", ".join(["%s"] * len(columns))

    sql = f"INSERT INTO {safe_table} ({col_str}) VALUES ({placeholders}) RETURNING *"
    #                                                                     ↑
    #                                RETURNING * gives us back the inserted row
    #                                including auto-generated id, timestamps etc

    return run_query(sql, values)


def update_row(table_name, row_id, data: dict, id_column="id"):
    """
    Updates specific columns of a row by its ID.

    data = {"name": "Alice Updated", "age": 30}
    Builds → UPDATE users SET name = %s, age = %s WHERE id = %s
    """
    safe_table = quoted_identifier(table_name)
    safe_id_col = quoted_identifier(id_column)

    columns = [quoted_identifier(col) for col in data.keys()]
    values  = list(data.values())

    # Build SET clause: "name = %s, age = %s"
    set_clause = ", ".join([f"{col} = %s" for col in columns])

    sql = f"UPDATE {safe_table} SET {set_clause} WHERE {safe_id_col} = %s RETURNING *"

    # Append the id value at the end for the WHERE clause
    values.append(row_id)

    return run_query(sql, values)


def delete_row(table_name, row_id, id_column="id"):
    """
    Deletes a single row by its ID.
    RETURNING * gives back the deleted row so UI can confirm what was removed.
    """
    safe_table = quoted_identifier(table_name)
    safe_id_col = quoted_identifier(id_column)

    sql = f"DELETE FROM {safe_table} WHERE {safe_id_col} = %s RETURNING *"

    return run_query(sql, (row_id,))


def delete_all_rows(table_name):
    """
    Deletes ALL rows from a table but keeps the table structure.
    Equivalent to TRUNCATE but uses DELETE so we get rowcount back.
    """
    safe_table = quoted_identifier(table_name)
    sql = f"DELETE FROM {safe_table}"
    return run_query(sql)


def create_table(table_name: str, columns: list) -> dict:
    safe_table = quoted_identifier(table_name)
    if not columns:
        raise ValueError("At least one column is required.")

    col_defs = []
    for col in columns:
        name = quoted_identifier(col.get("name"))
        col_type = normalize_column_type(col.get("type"))
        parts = [name, col_type]
        if col.get("primary_key"):
            parts.append("PRIMARY KEY")
        if col.get("not_null"):
            parts.append("NOT NULL")
        if col.get("unique"):
            parts.append("UNIQUE")
        default = col.get("default")
        if default not in (None, ""):
            parts.append("DEFAULT %s")
        col_defs.append((" ".join(parts), default))

    sql = f"CREATE TABLE {safe_table} ({', '.join(defn for defn, _ in col_defs)})"
    params = [default for _, default in col_defs if default not in (None, "")]
    result = run_query(sql, params)
    if result.get("type") == "error":
        return result
    return metadata_success(f"Table '{table_name}' created.")


def rename_table(old_name, new_name):
    sql = f"ALTER TABLE {quoted_identifier(old_name)} RENAME TO {quoted_identifier(new_name)}"
    result = run_query(sql)
    if result.get("type") == "error":
        return result
    return metadata_success(f"Table '{old_name}' renamed to '{new_name}'.")


def delete_table(table_name):
    result = run_query(f"DROP TABLE {quoted_identifier(table_name)}")
    if result.get("type") == "error":
        return result
    return metadata_success(f"Table '{table_name}' deleted.")


def duplicate_table(source, target, include_data):
    source_id = quoted_identifier(source)
    target_id = quoted_identifier(target)
    db_type = get_db_type()
    if db_type == "postgres":
        if include_data:
            sql = f"CREATE TABLE {target_id} AS TABLE {source_id}"
        else:
            sql = f"CREATE TABLE {target_id} (LIKE {source_id} INCLUDING DEFAULTS INCLUDING CONSTRAINTS)"
    else:
        condition = "" if include_data else " WHERE 1 = 0"
        sql = f"CREATE TABLE {target_id} AS SELECT * FROM {source_id}{condition}"
    result = run_query(sql)
    if result.get("type") == "error":
        return result
    return metadata_success(f"Table '{source}' duplicated.")


def delete_rows_bulk(table_name, ids, id_column="id"):
    if not ids:
        raise ValueError("No row ids provided.")
    safe_table = quoted_identifier(table_name)
    safe_id_col = quoted_identifier(id_column)
    db_type = get_db_type()
    if db_type == "postgres":
        sql = f"DELETE FROM {safe_table} WHERE {safe_id_col} = ANY(%s) RETURNING *"
        return run_query(sql, (ids,))
    placeholders = ", ".join(["%s"] * len(ids))
    sql = f"DELETE FROM {safe_table} WHERE {safe_id_col} IN ({placeholders})"
    return run_query(sql, tuple(ids))


def add_column(table_name, col_name, col_type, not_null=False, default_val=None):
    parts = [
        "ALTER TABLE",
        quoted_identifier(table_name),
        "ADD COLUMN",
        quoted_identifier(col_name),
        normalize_column_type(col_type),
    ]
    params = []
    if not_null:
        parts.append("NOT NULL")
    if default_val not in (None, ""):
        parts.append("DEFAULT %s")
        params.append(default_val)
    result = run_query(" ".join(parts), params)
    if result.get("type") == "error":
        return result
    return metadata_success(f"Column '{col_name}' added.")


def drop_column(table_name, col_name):
    result = run_query(
        f"ALTER TABLE {quoted_identifier(table_name)} DROP COLUMN {quoted_identifier(col_name)}"
    )
    if result.get("type") == "error":
        return result
    return metadata_success(f"Column '{col_name}' dropped.")


def rename_column(table_name, old_col, new_col):
    result = run_query(
        f"ALTER TABLE {quoted_identifier(table_name)} RENAME COLUMN {quoted_identifier(old_col)} TO {quoted_identifier(new_col)}"
    )
    if result.get("type") == "error":
        return result
    return metadata_success(f"Column '{old_col}' renamed.")


def alter_column_type(table_name, col_name, new_type):
    if get_db_type() == "sqlite":
        return {"type": "error", "message": "ALTER COLUMN TYPE is not supported for SQLite."}
    if get_db_type() == "mysql":
        sql = f"ALTER TABLE {quoted_identifier(table_name)} MODIFY COLUMN {quoted_identifier(col_name)} {normalize_column_type(new_type)}"
    else:
        sql = f"ALTER TABLE {quoted_identifier(table_name)} ALTER COLUMN {quoted_identifier(col_name)} TYPE {normalize_column_type(new_type)}"
    result = run_query(sql)
    if result.get("type") == "error":
        return result
    return metadata_success(f"Column '{col_name}' type changed.")


def create_index(table_name, index_name, columns, unique=False):
    if not columns:
        raise ValueError("At least one index column is required.")
    unique_sql = "UNIQUE " if unique else ""
    cols = ", ".join(quoted_identifier(col) for col in columns)
    sql = f"CREATE {unique_sql}INDEX {quoted_identifier(index_name)} ON {quoted_identifier(table_name)} ({cols})"
    result = run_query(sql)
    if result.get("type") == "error":
        return result
    return metadata_success(f"Index '{index_name}' created.")


def drop_index(index_name, table_name):
    if get_db_type() == "mysql":
        sql = f"DROP INDEX {quoted_identifier(index_name)} ON {quoted_identifier(table_name)}"
    else:
        sql = f"DROP INDEX {quoted_identifier(index_name)}"
    result = run_query(sql)
    if result.get("type") == "error":
        return result
    return metadata_success(f"Index '{index_name}' dropped.")


def add_foreign_key(table, column, ref_table, ref_column, constraint_name):
    if get_db_type() == "sqlite":
        return {"type": "error", "message": "SQLite does not support adding foreign keys to existing tables."}
    sql = (
        f"ALTER TABLE {quoted_identifier(table)} "
        f"ADD CONSTRAINT {quoted_identifier(constraint_name)} "
        f"FOREIGN KEY ({quoted_identifier(column)}) "
        f"REFERENCES {quoted_identifier(ref_table)} ({quoted_identifier(ref_column)})"
    )
    result = run_query(sql)
    if result.get("type") == "error":
        return result
    return metadata_success(f"Foreign key '{constraint_name}' added.")


def drop_foreign_key(table, constraint_name):
    if get_db_type() == "sqlite":
        return {"type": "error", "message": "SQLite does not support dropping foreign keys with ALTER TABLE."}
    if get_db_type() == "mysql":
        sql = f"ALTER TABLE {quoted_identifier(table)} DROP FOREIGN KEY {quoted_identifier(constraint_name)}"
    else:
        sql = f"ALTER TABLE {quoted_identifier(table)} DROP CONSTRAINT {quoted_identifier(constraint_name)}"
    result = run_query(sql)
    if result.get("type") == "error":
        return result
    return metadata_success(f"Foreign key '{constraint_name}' dropped.")
