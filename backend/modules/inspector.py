"""
Schema inspection: list tables and their columns.

Uses driver-specific system tables:
- Postgres: information_schema
- MySQL:    information_schema (different columns)
- SQLite:   sqlite_master + PRAGMA table_info
"""
from .connector import get_connection, get_db_type


def _safe_identifier(name):
    return "".join(c for c in str(name or "") if c.isalnum() or c == "_")


def _format_size(size_bytes):
    size = float(size_bytes or 0)
    for unit in ["B", "KB", "MB", "GB"]:
        if size < 1024:
            return f"{size:.1f} {unit}"
        size /= 1024
    return f"{size:.1f} TB"


def get_tables():
    """List user-created base tables in the connected database."""
    conn = get_connection()
    db_type = get_db_type()
    cursor = conn.cursor()

    if db_type == "postgres":
        cursor.execute("""
            SELECT table_name
            FROM information_schema.tables
            WHERE table_schema = 'public'
              AND table_type = 'BASE TABLE'
            ORDER BY table_name;
        """)
    elif db_type == "mysql":
        cursor.execute("""
            SELECT table_name
            FROM information_schema.tables
            WHERE table_schema = DATABASE()
              AND table_type = 'BASE TABLE'
            ORDER BY table_name;
        """)
    elif db_type == "sqlite":
        cursor.execute("""
            SELECT name
            FROM sqlite_master
            WHERE type = 'table'
              AND name NOT LIKE 'sqlite_%'
            ORDER BY name;
        """)
    else:
        cursor.close()
        raise RuntimeError(f"Unsupported db_type: {db_type}")

    rows = cursor.fetchall()
    cursor.close()
    return [row[0] for row in rows]


def get_columns(table_name):
    """Return columns: column_name, data_type, is_nullable, default."""
    conn = get_connection()
    db_type = get_db_type()
    cursor = conn.cursor()

    if db_type == "postgres":
        cursor.execute("""
            SELECT
                column_name,
                data_type,
                is_nullable,
                column_default
            FROM information_schema.columns
            WHERE table_schema = 'public'
              AND table_name = %s
            ORDER BY ordinal_position;
        """, (table_name,))
        rows = cursor.fetchall()
        cursor.close()
        return [
            {
                "column_name": r[0],
                "data_type": r[1],
                "is_nullable": r[2],
                "default": r[3],
            }
            for r in rows
        ]

    if db_type == "mysql":
        cursor.execute("""
            SELECT
                column_name,
                data_type,
                is_nullable,
                column_default
            FROM information_schema.columns
            WHERE table_schema = DATABASE()
              AND table_name = %s
            ORDER BY ordinal_position;
        """, (table_name,))
        rows = cursor.fetchall()
        cursor.close()
        return [
            {
                "column_name": r[0],
                "data_type": r[1],
                "is_nullable": r[2],
                "default": r[3],
            }
            for r in rows
        ]

    if db_type == "sqlite":
        # PRAGMA can't be parametrised — sanitise manually (alnum + _ only)
        safe = "".join(c for c in table_name if c.isalnum() or c == "_")
        cursor.execute(f"PRAGMA table_info({safe})")
        rows = cursor.fetchall()
        cursor.close()
        # PRAGMA table_info: (cid, name, type, notnull, dflt_value, pk)
        return [
            {
                "column_name": r[1],
                "data_type": r[2] or "TEXT",
                "is_nullable": "NO" if r[3] else "YES",
                "default": r[4],
            }
            for r in rows
        ]

    cursor.close()
    raise RuntimeError(f"Unsupported db_type: {db_type}")


def get_full_schema():
    """Return {table_name: [columns...]} — drives the sidebar."""
    tables = get_tables()
    schema = {}
    for t in tables:
        schema[t] = get_columns(t)
    return schema


def get_db_stats():
    """Get database statistics for PostgreSQL with fallbacks."""
    from .connector import get_connection, get_db_type
    conn = get_connection()
    db_type = get_db_type()
    cursor = conn.cursor()

    if db_type == "postgres":
        # Database size
        cursor.execute("SELECT pg_size_pretty(pg_database_size(current_database())) AS db_size;")
        db_size = cursor.fetchone()[0]

        # Postgres version
        cursor.execute("SELECT version();")
        version_str = cursor.fetchone()[0]

        # Total tables count
        cursor.execute("""
            SELECT COUNT(*) 
            FROM information_schema.tables 
            WHERE table_schema = 'public' AND table_type = 'BASE TABLE';
        """)
        tables_count = cursor.fetchone()[0]

        # Total columns count
        cursor.execute("""
            SELECT COUNT(*) 
            FROM information_schema.columns 
            WHERE table_schema = 'public';
        """)
        columns_count = cursor.fetchone()[0]

        # Get list of public tables to count total rows
        cursor.execute("""
            SELECT table_name 
            FROM information_schema.tables 
            WHERE table_schema = 'public' AND table_type = 'BASE TABLE';
        """)
        tables = [r[0] for r in cursor.fetchall()]

        total_rows = 0
        for t in tables:
            # Quote identifier safely (alnum + _)
            safe_name = "".join(c for c in t if c.isalnum() or c == "_")
            cursor.execute(f'SELECT COUNT(*) FROM "{safe_name}"')
            total_rows += cursor.fetchone()[0]

        cursor.close()

        # Extract name
        cursor_status = conn.get_dsn_parameters() if hasattr(conn, 'get_dsn_parameters') else {}
        db_name = cursor_status.get('dbname', 'postgres')

        return {
            "total_tables": tables_count,
            "total_rows": total_rows,
            "total_columns": columns_count,
            "database_name": db_name,
            "postgres_version": version_str,
            "database_size": db_size
        }
    else:
        # Fallback for mysql or sqlite
        tables = get_tables()
        tables_count = len(tables)

        total_columns = 0
        total_rows = 0
        for t in tables:
            cols = get_columns(t)
            total_columns += len(cols)
            safe_name = "".join(c for c in t if c.isalnum() or c == "_")
            if db_type == "mysql":
                cursor.execute(f"SELECT COUNT(*) FROM `{safe_name}`")
            else:
                cursor.execute(f'SELECT COUNT(*) FROM "{safe_name}"')
            total_rows += cursor.fetchone()[0]

        if db_type == "mysql":
            cursor.execute("SELECT version();")
            version_str = cursor.fetchone()[0]
            cursor.execute("SELECT DATABASE();")
            db_name = cursor.fetchone()[0]
            cursor.execute("""
                SELECT SUM(data_length + index_length) 
                FROM information_schema.tables 
                WHERE table_schema = DATABASE();
            """)
            size_bytes = cursor.fetchone()[0] or 0
            if size_bytes > 1024 * 1024:
                db_size = f"{round(size_bytes / (1024 * 1024), 2)} MB"
            else:
                db_size = f"{round(size_bytes / 1024, 2)} KB"
        else:  # sqlite
            cursor.execute("SELECT sqlite_version();")
            version_str = f"SQLite {cursor.fetchone()[0]}"
            db_name = "sqlite_db"
            cursor.execute("PRAGMA page_count;")
            page_count = cursor.fetchone()[0]
            cursor.execute("PRAGMA page_size;")
            page_size = cursor.fetchone()[0]
            size_bytes = page_count * page_size
            if size_bytes > 1024 * 1024:
                db_size = f"{round(size_bytes / (1024 * 1024), 2)} MB"
            else:
                db_size = f"{round(size_bytes / 1024, 2)} KB"

        cursor.close()
        return {
            "total_tables": tables_count,
            "total_rows": total_rows,
            "total_columns": total_columns,
            "database_name": db_name,
            "postgres_version": version_str,
            "database_size": db_size
        }


def get_relationships():
    """Get foreign key relationships."""
    from .connector import get_connection, get_db_type
    conn = get_connection()
    db_type = get_db_type()
    cursor = conn.cursor()

    if db_type == "mongodb":
        cursor.close()
        return []

    if db_type == "postgres":
        cursor.execute("""
            SELECT
                kcu.table_name,
                kcu.column_name,
                ccu.table_name,
                ccu.column_name,
                tc.constraint_name
            FROM information_schema.table_constraints AS tc
            JOIN information_schema.key_column_usage AS kcu
              ON tc.constraint_name = kcu.constraint_name
             AND tc.table_schema = kcu.table_schema
            JOIN information_schema.constraint_column_usage AS ccu
              ON ccu.constraint_name = tc.constraint_name
             AND ccu.table_schema = tc.table_schema
            WHERE tc.constraint_type = 'FOREIGN KEY'
              AND tc.table_schema = 'public';
        """)
        rows = cursor.fetchall()
        cursor.close()
        return [
            {
                "from_table": r[0],
                "from_column": r[1],
                "to_table": r[2],
                "to_column": r[3],
                "constraint_name": r[4],
                "source_table": r[0],
                "source_column": r[1],
                "target_table": r[2],
                "target_column": r[3],
            }
            for r in rows
        ]
    elif db_type == "mysql":
        cursor.execute("""
            SELECT 
                TABLE_NAME AS source_table, 
                COLUMN_NAME AS source_column, 
                REFERENCED_TABLE_NAME AS target_table, 
                REFERENCED_COLUMN_NAME AS target_column,
                CONSTRAINT_NAME AS constraint_name
            FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
            WHERE TABLE_SCHEMA = DATABASE() 
                AND REFERENCED_TABLE_NAME IS NOT NULL;
        """)
        rows = cursor.fetchall()
        cursor.close()
        return [
            {
                "from_table": r[0],
                "from_column": r[1],
                "to_table": r[2],
                "to_column": r[3],
                "constraint_name": r[4],
                "source_table": r[0],
                "source_column": r[1],
                "target_table": r[2],
                "target_column": r[3],
            }
            for r in rows
        ]
    else:
        # SQLite
        tables = get_tables()
        relations = []
        for t in tables:
            safe_name = "".join(c for c in t if c.isalnum() or c == "_")
            cursor.execute(f"PRAGMA foreign_key_list({safe_name})")
            rows = cursor.fetchall()
            for r in rows:
                constraint_name = f"fk_{t}_{r[3]}"
                relations.append({
                    "from_table": t,
                    "from_column": r[3],
                    "to_table": r[2],
                    "to_column": r[4],
                    "constraint_name": constraint_name,
                    "source_table": t,
                    "source_column": r[3],
                    "target_table": r[2],
                    "target_column": r[4],
                })
        cursor.close()
        return relations


def search_all_tables(query, tables=None):
    from .query_runner import run_query
    from .db_types import quote_identifier

    q = str(query or "").strip()
    if not q:
        return {}

    db_type = get_db_type()
    if db_type == "mongodb":
        return {}

    selected_tables = tables or get_tables()
    results = {}
    for table in selected_tables:
        try:
            columns = get_columns(table)
            text_cols = [
                col["column_name"]
                for col in columns
                if any(token in str(col.get("data_type", "")).lower() for token in ["text", "char", "varchar", "json"])
            ]
            if not text_cols:
                continue
            safe_table = quote_identifier(_safe_identifier(table), db_type)
            clauses = []
            params = []
            for col in text_cols:
                safe_col = quote_identifier(_safe_identifier(col), db_type)
                if db_type == "postgres":
                    clauses.append(f"{safe_col} ILIKE %s")
                else:
                    clauses.append(f"{safe_col} LIKE %s")
                params.append(f"%{q}%")
            result = run_query(f"SELECT * FROM {safe_table} WHERE {' OR '.join(clauses)} LIMIT 10", tuple(params))
            if result.get("type") == "select" and result.get("rows"):
                results[table] = result["rows"]
        except Exception:
            continue
    return results


def get_indexes(table_name):
    conn = get_connection()
    db_type = get_db_type()
    cursor = conn.cursor()

    if db_type == "postgres":
        cursor.execute("""
            SELECT indexname, indexdef
            FROM pg_indexes
            WHERE schemaname = 'public'
              AND tablename = %s
            ORDER BY indexname;
        """, (table_name,))
        rows = cursor.fetchall()
        cursor.close()
        indexes = []
        for name, definition in rows:
            cols = []
            if "(" in definition and ")" in definition:
                cols = [c.strip().strip('"') for c in definition.split("(", 1)[1].rsplit(")", 1)[0].split(",")]
            indexes.append({
                "name": name,
                "columns": cols,
                "unique": "CREATE UNIQUE INDEX" in definition.upper(),
                "definition": definition,
            })
        return indexes

    if db_type == "sqlite":
        safe_table = _safe_identifier(table_name)
        cursor.execute(f"PRAGMA index_list({safe_table})")
        rows = cursor.fetchall()
        indexes = []
        for row in rows:
            index_name = row[1]
            unique = bool(row[2])
            cursor.execute(f"PRAGMA index_info({_safe_identifier(index_name)})")
            col_rows = cursor.fetchall()
            indexes.append({
                "name": index_name,
                "columns": [r[2] for r in col_rows],
                "unique": unique,
                "definition": "",
            })
        cursor.close()
        return indexes

    if db_type == "mysql":
        safe_table = _safe_identifier(table_name)
        cursor.execute(f"SHOW INDEX FROM `{safe_table}`")
        rows = cursor.fetchall()
        cursor.close()
        grouped = {}
        for row in rows:
            key_name = row.get("Key_name") if isinstance(row, dict) else row[2]
            non_unique = row.get("Non_unique") if isinstance(row, dict) else row[1]
            col_name = row.get("Column_name") if isinstance(row, dict) else row[4]
            grouped.setdefault(key_name, {"name": key_name, "columns": [], "unique": not bool(non_unique), "definition": ""})
            grouped[key_name]["columns"].append(col_name)
        return list(grouped.values())

    cursor.close()
    return []


def get_table_sizes():
    conn = get_connection()
    db_type = get_db_type()
    cursor = conn.cursor()

    if db_type == "postgres":
        cursor.execute("""
            SELECT relname, pg_total_relation_size(relid)
            FROM pg_stat_user_tables
            ORDER BY relname;
        """)
        rows = cursor.fetchall()
        cursor.close()
        return [
            {"table_name": r[0], "size_bytes": r[1], "display_size": _format_size(r[1])}
            for r in rows
        ]

    if db_type == "mysql":
        cursor.execute("""
            SELECT table_name, data_length + index_length
            FROM information_schema.tables
            WHERE table_schema = DATABASE()
              AND table_type = 'BASE TABLE'
            ORDER BY table_name;
        """)
        rows = cursor.fetchall()
        cursor.close()
        result = []
        for row in rows:
            name = row.get("table_name") if isinstance(row, dict) else row[0]
            size = row.get("data_length + index_length") if isinstance(row, dict) else row[1]
            result.append({"table_name": name, "size_bytes": size or 0, "display_size": _format_size(size or 0)})
        return result

    if db_type == "sqlite":
        cursor.execute("PRAGMA page_count;")
        page_count = cursor.fetchone()[0]
        cursor.execute("PRAGMA page_size;")
        page_size = cursor.fetchone()[0]
        total_size = page_count * page_size
        tables = get_tables()
        cursor.close()
        per_table = int(total_size / len(tables)) if tables else 0
        return [
            {"table_name": table, "size_bytes": per_table, "display_size": _format_size(per_table)}
            for table in tables
        ]

    cursor.close()
    return []
