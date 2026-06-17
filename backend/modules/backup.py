import os
import shutil
import subprocess
from datetime import datetime

BACKUP_DIR = os.path.join(os.path.expanduser("~/.querylens"), "backups")


def _ensure_backup_dir():
    os.makedirs(BACKUP_DIR, exist_ok=True)


def _safe_name(name):
    return "".join(c if c.isalnum() or c in ("_", "-") else "_" for c in str(name or "database"))


def _size(path):
    if os.path.isdir(path):
        total = 0
        for root, _, files in os.walk(path):
            for filename in files:
                total += os.path.getsize(os.path.join(root, filename))
        return total
    return os.path.getsize(path)


def _metadata(path):
    stat = os.stat(path)
    return {
        "filename": os.path.basename(path),
        "path": path,
        "size": _size(path),
        "created_at": datetime.fromtimestamp(stat.st_mtime).isoformat(),
    }


def create_backup(engine, database, connection_info=None):
    _ensure_backup_dir()
    connection_info = connection_info or {}
    engine = engine or connection_info.get("db_type")
    database = database or connection_info.get("database")
    timestamp = datetime.utcnow().strftime("%Y%m%d%H%M%S")
    base = f"{_safe_name(database)}_{timestamp}"

    try:
        if engine == "postgres":
            path = os.path.join(BACKUP_DIR, f"{base}.sql")
            cmd = ["pg_dump", "-f", path]
            if connection_info.get("host"):
                cmd.extend(["-h", str(connection_info["host"])])
            if connection_info.get("port"):
                cmd.extend(["-p", str(connection_info["port"])])
            if connection_info.get("user"):
                cmd.extend(["-U", str(connection_info["user"])])
            cmd.append(str(database))
            env = os.environ.copy()
            if connection_info.get("password"):
                env["PGPASSWORD"] = str(connection_info["password"])
            subprocess.run(cmd, check=True, capture_output=True, text=True, env=env)
            return _metadata(path)

        if engine == "mysql":
            path = os.path.join(BACKUP_DIR, f"{base}.sql")
            cmd = ["mysqldump"]
            if connection_info.get("host"):
                cmd.extend(["-h", str(connection_info["host"])])
            if connection_info.get("port"):
                cmd.extend(["-P", str(connection_info["port"])])
            if connection_info.get("user"):
                cmd.extend(["-u", str(connection_info["user"])])
            if connection_info.get("password"):
                cmd.append(f"-p{connection_info['password']}")
            cmd.append(str(database))
            with open(path, "w", encoding="utf-8") as f:
                subprocess.run(cmd, check=True, stdout=f, stderr=subprocess.PIPE, text=True)
            return _metadata(path)

        if engine == "sqlite":
            path = os.path.join(BACKUP_DIR, f"{base}.db")
            shutil.copy(str(database), path)
            return _metadata(path)

        if engine == "mongodb":
            path = os.path.join(BACKUP_DIR, base)
            cmd = ["mongodump", "--db", str(database), "--out", path]
            subprocess.run(cmd, check=True, capture_output=True, text=True)
            return _metadata(path)

        return {"success": False, "message": f"Unsupported backup engine: {engine}"}
    except FileNotFoundError as e:
        return {"success": False, "message": f"Backup tool not found: {e.filename}"}
    except subprocess.CalledProcessError as e:
        return {"success": False, "message": e.stderr or e.stdout or str(e)}
    except Exception as e:
        return {"success": False, "message": str(e)}


def list_backups(database=None):
    _ensure_backup_dir()
    prefix = _safe_name(database) if database else ""
    backups = []
    for item in os.listdir(BACKUP_DIR):
        if prefix and not item.startswith(f"{prefix}_"):
            continue
        path = os.path.join(BACKUP_DIR, item)
        if os.path.isfile(path) or os.path.isdir(path):
            backups.append(_metadata(path))
    return sorted(backups, key=lambda b: b["created_at"], reverse=True)


def restore_backup(backup_path, engine, connection_info=None):
    connection_info = connection_info or {}
    try:
        if not backup_path:
            return {"success": False, "message": "Missing backup path."}
        if not os.path.isabs(backup_path):
            backup_path = os.path.join(BACKUP_DIR, os.path.basename(backup_path))

        if engine == "postgres":
            cmd = ["psql", "-f", backup_path]
            if connection_info.get("host"):
                cmd.extend(["-h", str(connection_info["host"])])
            if connection_info.get("port"):
                cmd.extend(["-p", str(connection_info["port"])])
            if connection_info.get("user"):
                cmd.extend(["-U", str(connection_info["user"])])
            if connection_info.get("database"):
                cmd.append(str(connection_info["database"]))
            env = os.environ.copy()
            if connection_info.get("password"):
                env["PGPASSWORD"] = str(connection_info["password"])
            subprocess.run(cmd, check=True, capture_output=True, text=True, env=env)
            return {"success": True, "message": "Backup restored."}

        if engine == "mysql":
            cmd = ["mysql"]
            if connection_info.get("host"):
                cmd.extend(["-h", str(connection_info["host"])])
            if connection_info.get("port"):
                cmd.extend(["-P", str(connection_info["port"])])
            if connection_info.get("user"):
                cmd.extend(["-u", str(connection_info["user"])])
            if connection_info.get("password"):
                cmd.append(f"-p{connection_info['password']}")
            if connection_info.get("database"):
                cmd.append(str(connection_info["database"]))
            with open(backup_path, "r", encoding="utf-8") as f:
                subprocess.run(cmd, check=True, stdin=f, stderr=subprocess.PIPE, text=True)
            return {"success": True, "message": "Backup restored."}

        if engine == "sqlite":
            target = connection_info.get("database")
            if not target:
                return {"success": False, "message": "Missing SQLite target database path."}
            shutil.copy(backup_path, target)
            return {"success": True, "message": "Backup restored."}

        return {"success": False, "message": f"Unsupported restore engine: {engine}"}
    except FileNotFoundError as e:
        return {"success": False, "message": f"Restore tool not found: {e.filename}"}
    except subprocess.CalledProcessError as e:
        return {"success": False, "message": e.stderr or e.stdout or str(e)}
    except Exception as e:
        return {"success": False, "message": str(e)}


def delete_backup(backup_path):
    if not os.path.isabs(backup_path):
        backup_path = os.path.join(BACKUP_DIR, os.path.basename(backup_path))
    if os.path.isdir(backup_path):
        shutil.rmtree(backup_path)
    elif os.path.exists(backup_path):
        os.remove(backup_path)
    return {"success": True, "message": "Backup deleted."}
