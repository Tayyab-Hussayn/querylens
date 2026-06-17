import platform
import subprocess
import os
import socket
import getpass
import sqlite3
import re
import json
from datetime import datetime

system = platform.system()

QUERYLENS_HOME = os.path.expanduser("~/.querylens")

ENGINE_DIRS = {
    "sqlite": os.path.join(QUERYLENS_HOME, "databases", "sqlite"),
    "postgresql": os.path.join(QUERYLENS_HOME, "databases", "postgresql"),
    "mysql": os.path.join(QUERYLENS_HOME, "databases", "mysql"),
    "mongodb": os.path.join(QUERYLENS_HOME, "databases", "mongodb"),
}


def ensure_engine_dir(engine: str) -> str:
    """Creates the engine directory if needed and returns its path."""
    path = ENGINE_DIRS.get(engine)
    if path:
        os.makedirs(path, exist_ok=True)
    return path


def metadata_path(engine, name):
    return os.path.join(ensure_engine_dir(engine), f"{name}.json")


def write_database_metadata(engine, name, host, port):
    with open(metadata_path(engine, name), "w", encoding="utf-8") as f:
        json.dump({
            "name": name,
            "host": host,
            "port": port,
            "created_at": datetime.utcnow().isoformat() + "Z"
        }, f)


def merge_metadata_databases(engine, databases):
    path = ensure_engine_dir(engine)
    if not path:
        return databases

    existing = {db.get("name") for db in databases}
    merged = list(databases)
    try:
        for item in os.listdir(path):
            if not item.endswith(".json"):
                continue
            full_path = os.path.join(path, item)
            try:
                with open(full_path, "r", encoding="utf-8") as f:
                    metadata = json.load(f)
            except Exception:
                metadata = {}
            name = metadata.get("name") or item[:-5]
            if name not in existing:
                merged.append({
                    "name": name,
                    "size_bytes": None,
                    "display_size": "offline",
                    "offline": True
                })
                existing.add(name)
    except Exception:
        pass
    return merged

try:
    current_user = getpass.getuser()
except Exception:
    current_user = os.environ.get("USER", os.environ.get("USERNAME", "postgres"))


def check_port(port):
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            s.settimeout(0.3)
            s.connect(('127.0.0.1', port))
            return True
    except Exception:
        return False


def check_pg_socket():
    socket_dirs = ["/var/run/postgresql", "/tmp"]
    for d in socket_dirs:
        if os.path.isdir(d):
            try:
                for f in os.listdir(d):
                    if f.startswith(".s.PGSQL."):
                        return os.path.join(d, f)
            except Exception:
                pass
    return None


def check_mysql_socket():
    socket_paths = [
        "/var/run/mysqld/mysqld.sock",
        "/tmp/mysql.sock",
        "/var/lib/mysql/mysql.sock"
    ]
    for path in socket_paths:
        if os.path.exists(path):
            return path
    return None


def get_postgres_version():
    try:
        output = subprocess.check_output(['psql', '--version'], stderr=subprocess.STDOUT, text=True)
        return output.strip()
    except Exception:
        try:
            output = subprocess.check_output(['postgres', '--version'], stderr=subprocess.STDOUT, text=True)
            return output.strip()
        except Exception:
            return None


def get_mysql_version():
    try:
        output = subprocess.check_output(['mysql', '--version'], stderr=subprocess.STDOUT, text=True)
        return output.strip()
    except Exception:
        return None


def get_mongo_version():
    try:
        output = subprocess.check_output(['mongod', '--version'], stderr=subprocess.STDOUT, text=True)
        return output.split('\n')[0].strip()
    except Exception:
        return None


def format_size(size_bytes):
    if size_bytes is None:
        return None
    size = float(size_bytes)
    for unit in ['B', 'KB', 'MB', 'GB']:
        if size < 1024.0:
            return f"{size:.1f} {unit}"
        size /= 1024.0
    return f"{size:.1f} TB"


def detect_installed_engines():
    engines = []

    # 1. PostgreSQL
    pg_available = check_port(5432)
    pg_socket = None
    if system in ("Linux", "Darwin"):
        pg_socket = check_pg_socket()
        if pg_socket:
            pg_available = True
    pg_version = get_postgres_version()
    if pg_version:
        pg_available = True
    engines.append({
        "engine": "postgresql",
        "available": pg_available,
        "version": pg_version or ("Detected" if pg_available else None),
        "socket_path": pg_socket
    })

    # 2. MySQL/MariaDB
    mysql_available = check_port(3306)
    mysql_socket = None
    if system in ("Linux", "Darwin"):
        mysql_socket = check_mysql_socket()
        if mysql_socket:
            mysql_available = True
    mysql_version = get_mysql_version()
    if mysql_version:
        mysql_available = True
    engines.append({
        "engine": "mysql",
        "available": mysql_available,
        "version": mysql_version or ("Detected" if mysql_available else None),
        "socket_path": mysql_socket
    })

    # 3. MongoDB
    mongo_available = check_port(27017)
    mongo_version = get_mongo_version()
    if mongo_version:
        mongo_available = True
    engines.append({
        "engine": "mongodb",
        "available": mongo_available,
        "version": mongo_version or ("Detected" if mongo_available else None),
        "socket_path": None
    })

    # 4. SQLite
    engines.append({
        "engine": "sqlite",
        "available": True,
        "version": sqlite3.sqlite_version,
        "socket_path": None
    })

    return engines


def discover_databases(engine):
    eng = engine.lower()
    if eng == "postgresql":
        eng = "postgres"

    if eng == "postgres":
        try:
            import psycopg2
        except ImportError:
            return merge_metadata_databases("postgresql", [])
        dbs = []
        usernames = ["postgres", current_user]
        hosts = ["localhost", None]
        query = """
            SELECT datname, pg_database_size(datname)
            FROM pg_database
            WHERE datistemplate = false
        """
        def try_pg(conn_args):
            conn = psycopg2.connect(**conn_args)
            cursor = conn.cursor()
            cursor.execute(query)
            rows = cursor.fetchall()
            res = []
            for row in rows:
                name, size = row[0], row[1]
                res.append({
                    "name": name,
                    "size_bytes": size,
                    "display_size": format_size(size)
                })
            cursor.close()
            conn.close()
            return res

        # Try default environment connection
        try:
            return merge_metadata_databases("postgresql", try_pg({"dbname": "postgres", "connect_timeout": 2}))
        except Exception:
            pass

        for user in usernames:
            for host in hosts:
                try:
                    return merge_metadata_databases("postgresql", try_pg({
                        "dbname": "postgres",
                        "user": user,
                        "host": host,
                        "password": "",
                        "connect_timeout": 2
                    }))
                except Exception:
                    pass
        return merge_metadata_databases("postgresql", dbs)

    elif eng == "mysql":
        try:
            import pymysql
        except ImportError:
            return merge_metadata_databases("mysql", [])
        usernames = ["root", current_user]
        query = """
            SELECT table_schema, SUM(data_length + index_length)
            FROM information_schema.tables
            GROUP BY table_schema
        """
        def try_mysql(conn_args):
            conn = pymysql.connect(**conn_args)
            cursor = conn.cursor()
            cursor.execute("SHOW DATABASES")
            db_names = [row[0] for row in cursor.fetchall()]
            try:
                cursor.execute(query)
                size_map = {row[0]: row[1] for row in cursor.fetchall()}
            except Exception:
                size_map = {}
            res = []
            for name in db_names:
                size = size_map.get(name, 0) or 0
                res.append({
                    "name": name,
                    "size_bytes": size,
                    "display_size": format_size(size) if size else "0 B"
                })
            cursor.close()
            conn.close()
            return res

        for user in usernames:
            try:
                return merge_metadata_databases("mysql", try_mysql({
                    "host": "localhost",
                    "user": user,
                    "password": "",
                    "connect_timeout": 2
                }))
            except Exception:
                pass
        return merge_metadata_databases("mysql", [])

    elif eng == "sqlite":
        paths = [
            ensure_engine_dir("sqlite"),
            os.path.expanduser('~'),
            os.path.expanduser('~/Documents'),
            os.path.expanduser('~/Desktop')
        ]
        found = []
        seen = set()
        extensions = ('.db', '.sqlite', '.sqlite3')
        for p in paths:
            if os.path.exists(p) and os.path.isdir(p):
                try:
                    for item in os.listdir(p):
                        full_path = os.path.join(p, item)
                        if os.path.isfile(full_path) and item.endswith(extensions) and full_path not in seen:
                            try:
                                size = os.path.getsize(full_path)
                            except Exception:
                                size = 0
                            found.append({
                                "name": full_path,
                                "size_bytes": size,
                                "display_size": format_size(size)
                            })
                            seen.add(full_path)
                except Exception:
                    pass
        return found

    elif eng == "mongodb":
        try:
            import pymongo
            client = pymongo.MongoClient("mongodb://localhost:27017/", serverSelectionTimeoutMS=1000)
            dbs = client.list_database_names()
            res = []
            for name in dbs:
                try:
                    stats = client[name].command("dbStats")
                    size = stats.get("dataSize", 0)
                except Exception:
                    size = 0
                res.append({
                    "name": name,
                    "size_bytes": size,
                    "display_size": format_size(size) if size else "0 B"
                })
            client.close()
            return merge_metadata_databases("mongodb", res)
        except Exception:
            return merge_metadata_databases("mongodb", [])

    return []


def check_pg_passwordless(database, user):
    try:
        import psycopg2
        conn = psycopg2.connect(
            dbname=database,
            user=user,
            password="",
            host="localhost",
            connect_timeout=2
        )
        conn.close()
        return False
    except psycopg2.OperationalError as e:
        err_str = str(e).lower()
        if "password" in err_str or "md5" in err_str or "scram" in err_str:
            return True
        return True
    except Exception:
        return True


def check_mysql_passwordless(database, user):
    try:
        import pymysql
        conn = pymysql.connect(
            host="localhost",
            user=user,
            password="",
            database=database,
            connect_timeout=2
        )
        conn.close()
        return False
    except Exception:
        return True


def get_connection_defaults(engine, database):
    eng = engine.lower()
    if eng == "postgresql":
        eng = "postgres"

    defaults = {
        "db_type": eng,
        "host": "localhost",
        "port": 5432,
        "database": database,
        "user": "postgres",
        "requires_password": True
    }

    if eng == "postgres":
        usernames = ["postgres", current_user]
        for u in usernames:
            requires = check_pg_passwordless(database, u)
            if not requires:
                defaults["user"] = u
                defaults["requires_password"] = False
                break
        else:
            defaults["user"] = "postgres"
            defaults["requires_password"] = True

    elif eng == "mysql":
        defaults["port"] = 3306
        defaults["user"] = "root"
        usernames = ["root", current_user]
        for u in usernames:
            requires = check_mysql_passwordless(database, u)
            if not requires:
                defaults["user"] = u
                defaults["requires_password"] = False
                break
        else:
            defaults["user"] = "root"
            defaults["requires_password"] = True

    elif eng == "sqlite":
        defaults["host"] = ""
        defaults["port"] = ""
        defaults["user"] = ""
        defaults["requires_password"] = False

    elif eng == "mongodb":
        defaults["port"] = 27017
        defaults["user"] = ""
        defaults["requires_password"] = False

    return defaults


def create_database(engine: str, name: str) -> dict:
    """
    Creates a new database for the given engine with minimal safe defaults.
    Returns { success: bool, message: str }
    """
    if not name or not re.fullmatch(r"[A-Za-z0-9_]+", name):
        return {
            "success": False,
            "message": "Database name can only contain letters, numbers, and underscores."
        }

    eng = engine.lower()
    if eng == "postgresql":
        eng = "postgres"

    if eng == "postgres":
        ensure_engine_dir("postgresql")
        try:
            import psycopg2
            from psycopg2 import sql
        except ImportError:
            return {"success": False, "message": "psycopg2 is not installed."}

        attempts = [
            {"dbname": "postgres", "user": current_user, "password": "", "connect_timeout": 2},
            {"dbname": "postgres", "user": "postgres", "password": "", "connect_timeout": 2},
        ]
        last_error = None
        for conn_args in attempts:
            conn = None
            try:
                conn = psycopg2.connect(**conn_args)
                conn.autocommit = True
                cursor = conn.cursor()
                cursor.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(name)))
                cursor.close()
                conn.close()
                write_database_metadata(
                    "postgresql",
                    name,
                    conn_args.get("host") or os.environ.get("PGHOST", "localhost"),
                    int(os.environ.get("PGPORT", 5432))
                )
                return {"success": True, "message": f"Database '{name}' created."}
            except Exception as e:
                last_error = e
                try:
                    if conn:
                        conn.close()
                except Exception:
                    pass
        return {"success": False, "message": f"Failed to create PostgreSQL database: {last_error}"}

    if eng == "mysql":
        ensure_engine_dir("mysql")
        try:
            import pymysql
        except ImportError:
            return {"success": False, "message": "pymysql is not installed."}

        usernames = ["root", current_user]
        last_error = None
        for user in usernames:
            conn = None
            try:
                conn = pymysql.connect(
                    host="localhost",
                    user=user,
                    password="",
                    connect_timeout=2
                )
                cursor = conn.cursor()
                cursor.execute(
                    f"CREATE DATABASE `{name}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
                )
                cursor.close()
                conn.close()
                write_database_metadata("mysql", name, "localhost", 3306)
                return {"success": True, "message": f"Database '{name}' created."}
            except Exception as e:
                last_error = e
                try:
                    if conn:
                        conn.close()
                except Exception:
                    pass
        return {"success": False, "message": f"Failed to create MySQL database: {last_error}"}

    if eng == "mongodb":
        ensure_engine_dir("mongodb")
        try:
            import pymongo
        except ImportError:
            return {"success": False, "message": "pymongo is not installed."}

        try:
            client = pymongo.MongoClient("mongodb://localhost:27017/", serverSelectionTimeoutMS=1000)
            db = client[name]
            db["_init"].insert_one({"created": True})
            db["_init"].drop()
            client.close()
            write_database_metadata("mongodb", name, "localhost", 27017)
            return {"success": True, "message": f"Database '{name}' created."}
        except Exception as e:
            return {"success": False, "message": f"Failed to create MongoDB database: {e}"}

    if eng == "sqlite":
        path = os.path.join(ensure_engine_dir("sqlite"), f"{name}.db")
        try:
            conn = sqlite3.connect(path)
            conn.close()
            return {"success": True, "message": f"Database '{name}' created at {path}."}
        except Exception as e:
            return {"success": False, "message": f"Failed to create SQLite database: {e}"}

    return {"success": False, "message": f"Unsupported database engine: {engine}"}


def delete_database(engine: str, name: str) -> dict:
    """
    Completely removes a database and all its data.
    Returns { success: bool, message: str }
    """
    if not name or not re.fullmatch(r"[A-Za-z0-9_]+", name):
        return {
            "success": False,
            "message": "Database name can only contain letters, numbers, and underscores."
        }

    protected_names = {
        "postgres", "template0", "template1", "information_schema",
        "mysql", "sys", "performance_schema", "admin", "local", "config"
    }
    if name.lower() in protected_names:
        return {"success": False, "message": "System databases cannot be deleted."}

    eng = engine.lower()
    if eng == "postgresql":
        eng = "postgres"

    if eng == "sqlite":
        ensure_engine_dir("sqlite")
        paths = [
            os.path.join(ENGINE_DIRS["sqlite"], f"{name}.db"),
            os.path.expanduser(f"~/{name}.db"),
            os.path.expanduser(f"~/Documents/{name}.db"),
            os.path.expanduser(f"~/Desktop/{name}.db"),
        ]
        deleted = False
        for db_path in paths:
            if os.path.exists(db_path):
                os.remove(db_path)
                deleted = True
                for ext in ["-wal", "-shm"]:
                    side_file = db_path + ext
                    if os.path.exists(side_file):
                        os.remove(side_file)
        if deleted:
            return {"success": True, "message": f"Database '{name}' deleted."}
        return {"success": False, "message": f"SQLite database '{name}' was not found."}

    if eng == "postgres":
        ensure_engine_dir("postgresql")
        try:
            import psycopg2
            from psycopg2 import sql
        except ImportError:
            return {"success": False, "message": "psycopg2 is not installed."}

        attempts = [
            {"dbname": "postgres", "user": current_user, "password": "", "connect_timeout": 2},
            {"dbname": "postgres", "user": "postgres", "password": "", "connect_timeout": 2},
        ]
        last_error = None
        for conn_args in attempts:
            conn = None
            try:
                conn = psycopg2.connect(**conn_args)
                conn.autocommit = True
                cursor = conn.cursor()
                cursor.execute(
                    "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = %s",
                    (name,)
                )
                cursor.execute(sql.SQL("DROP DATABASE {}").format(sql.Identifier(name)))
                cursor.close()
                conn.close()
                meta_path = metadata_path("postgresql", name)
                if os.path.exists(meta_path):
                    os.remove(meta_path)
                return {"success": True, "message": f"Database '{name}' deleted."}
            except Exception as e:
                last_error = e
                try:
                    if conn:
                        conn.close()
                except Exception:
                    pass
        return {"success": False, "message": f"Failed to delete PostgreSQL database: {last_error}"}

    if eng == "mysql":
        ensure_engine_dir("mysql")
        try:
            import pymysql
        except ImportError:
            return {"success": False, "message": "pymysql is not installed."}

        usernames = ["root", current_user]
        last_error = None
        for user in usernames:
            conn = None
            try:
                conn = pymysql.connect(
                    host="localhost",
                    user=user,
                    password="",
                    connect_timeout=2
                )
                cursor = conn.cursor()
                cursor.execute(f"DROP DATABASE `{name}`")
                cursor.close()
                conn.close()
                meta_path = metadata_path("mysql", name)
                if os.path.exists(meta_path):
                    os.remove(meta_path)
                return {"success": True, "message": f"Database '{name}' deleted."}
            except Exception as e:
                last_error = e
                try:
                    if conn:
                        conn.close()
                except Exception:
                    pass
        return {"success": False, "message": f"Failed to delete MySQL database: {last_error}"}

    if eng == "mongodb":
        ensure_engine_dir("mongodb")
        try:
            import pymongo
        except ImportError:
            return {"success": False, "message": "pymongo is not installed."}

        try:
            client = pymongo.MongoClient("mongodb://localhost:27017/", serverSelectionTimeoutMS=1000)
            client.drop_database(name)
            client.close()
            meta_path = metadata_path("mongodb", name)
            if os.path.exists(meta_path):
                os.remove(meta_path)
            return {"success": True, "message": f"Database '{name}' deleted."}
        except Exception as e:
            return {"success": False, "message": f"Failed to delete MongoDB database: {e}"}

    return {"success": False, "message": f"Unsupported database engine: {engine}"}
