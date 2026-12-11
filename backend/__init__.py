import os
from pathlib import Path
from flask import Flask, send_from_directory
from flask_cors import CORS
from sqlalchemy import event
from sqlalchemy.engine import Engine

from .extensions import db
from .routes import api_bp


@event.listens_for(Engine, 'connect')
def _set_sqlite_pragma(dbapi_connection, _connection_record):
    cursor = dbapi_connection.cursor()
    cursor.execute('PRAGMA foreign_keys=ON')
    cursor.close()


def create_app(test_config: dict | None = None) -> Flask:
    root_dir = Path(__file__).resolve().parent.parent
    dist_dir = root_dir / 'dist'
    instance_dir = root_dir / 'instance'
    instance_dir.mkdir(parents=True, exist_ok=True)

    app = Flask(
        __name__,
        static_folder=str(dist_dir / 'assets') if dist_dir.exists() else None,
        instance_path=str(instance_dir),
    )

    db_path = instance_dir / 'sigad_unaj.db'
    app.config.update(
        SECRET_KEY=os.environ.get('SIGAD_SECRET_KEY', 'unaj-sigad-dev-secret-2026'),
        SQLALCHEMY_DATABASE_URI=os.environ.get('DATABASE_URL', f'sqlite:///{db_path.as_posix()}'),
        SQLALCHEMY_TRACK_MODIFICATIONS=False,
        SESSION_COOKIE_HTTPONLY=True,
        SESSION_COOKIE_SAMESITE='Lax',
    )
    if test_config:
        app.config.update(test_config)

    CORS(app, supports_credentials=True)
    db.init_app(app)
    app.register_blueprint(api_bp)

    with app.app_context():
        from . import models  # noqa: F401
        db.create_all()
        if not app.config.get('TESTING'):
            from seed import seed_database
            seed_database(reset=False)

    @app.get('/')
    @app.get('/<path:path>')
    def serve_spa(path: str = ''):
        if path.startswith('api/'):
            return {'error': 'Recurso no encontrado'}, 404
        if dist_dir.exists():
            candidate = dist_dir / path
            if path and candidate.is_file():
                return send_from_directory(dist_dir, path)
            index_file = dist_dir / 'index.html'
            if index_file.exists():
                return send_from_directory(dist_dir, 'index.html')
        return (
            '<h2>SIGAD UNAJ Backend activo</h2>'
            '<p>Ejecuta <code>npm run build</code> para servir la interfaz compilada desde Flask '
            'o inicia <code>npm run dev</code> para desarrollo.</p>',
            200,
        )

    return app
