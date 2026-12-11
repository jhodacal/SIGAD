import os
from datetime import timedelta
from pathlib import Path
from urllib.parse import urlparse
from flask import Flask, jsonify, request, send_from_directory
from flask_cors import CORS
from sqlalchemy import event
from sqlalchemy.engine import Engine
from sqlalchemy.exc import IntegrityError
from werkzeug.exceptions import HTTPException

from .extensions import db, migrate
from .routes import api_bp


def _parse_allowed_origins() -> list[str]:
    raw = os.environ.get(
        'CORS_ORIGINS',
        'http://127.0.0.1:5000,http://localhost:5000,http://127.0.0.1:5173,http://localhost:5173',
    )
    return [origin.strip().rstrip('/') for origin in raw.split(',') if origin.strip()]


def _extract_origin(header_value: str) -> str:
    parsed = urlparse(header_value.strip())
    if not parsed.scheme or not parsed.netloc:
        return ''
    return f'{parsed.scheme}://{parsed.netloc}'.rstrip('/')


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

    is_production = os.environ.get('FLASK_ENV', '').lower() == 'production'
    secret_key = os.environ.get('SIGAD_SECRET_KEY')
    if is_production and not secret_key and not (test_config and test_config.get('TESTING')):
        raise RuntimeError('SIGAD_SECRET_KEY debe configurarse explícitamente en producción.')

    db_path = instance_dir / 'sigad_unaj.db'
    allowed_origins = _parse_allowed_origins()
    app.config.update(
        SECRET_KEY=secret_key or 'unaj-sigad-dev-secret-2026',
        SQLALCHEMY_DATABASE_URI=os.environ.get('DATABASE_URL', f'sqlite:///{db_path.as_posix()}'),
        SQLALCHEMY_TRACK_MODIFICATIONS=False,
        SESSION_COOKIE_HTTPONLY=True,
        SESSION_COOKIE_SAMESITE='Lax',
        SESSION_COOKIE_SECURE=os.environ.get('SESSION_COOKIE_SECURE', '1' if is_production else '0') == '1',
        PERMANENT_SESSION_LIFETIME=timedelta(hours=8),
        MAX_CONTENT_LENGTH=12 * 1024 * 1024,
    )
    if test_config:
        app.config.update(test_config)

    CORS(
        app,
        resources={r'/api/*': {'origins': allowed_origins}},
        supports_credentials=True,
    )
    db.init_app(app)
    migrate.init_app(app, db)
    app.register_blueprint(api_bp)

    @app.before_request
    def _csrf_origin_guard():
        if not request.path.startswith('/api/'):
            return None
        if request.method not in ('POST', 'PUT', 'PATCH', 'DELETE'):
            return None
        origin_header = request.headers.get('Origin') or request.headers.get('Referer')
        if not origin_header:
            return None
        req_origin = _extract_origin(origin_header)
        host_origin = _extract_origin(request.host_url)
        valid_origins = set(allowed_origins)
        if host_origin:
            valid_origins.add(host_origin)
        if not req_origin or req_origin not in valid_origins:
            return jsonify({'error': 'Origen de solicitud no autorizado (protección CSRF).'}), 403
        return None

    @app.errorhandler(IntegrityError)
    def handle_integrity_error(_err):
        db.session.rollback()
        if request.path.startswith('/api/'):
            return jsonify({'error': 'Conflicto de integridad de datos. Verifica códigos, correos o relaciones duplicadas.'}), 400
        return 'Error de integridad de datos', 400

    @app.errorhandler(HTTPException)
    def handle_http_exception(err):
        if request.path.startswith('/api/'):
            return jsonify({'error': err.description or 'Error al procesar la solicitud.'}), err.code or 400
        return err

    @app.errorhandler(Exception)
    def handle_unexpected_exception(err):
        db.session.rollback()
        app.logger.exception('Unhandled exception: %s', err)
        if request.path.startswith('/api/'):
            return jsonify({'error': 'Error interno del servidor. Intenta nuevamente.'}), 500
        return 'Error interno del servidor', 500

    with app.app_context():
        from . import models  # noqa: F401
        if os.environ.get('SIGAD_SKIP_AUTO_CREATE') != '1':
            db.create_all()
        if not app.config.get('TESTING') and os.environ.get('SIGAD_SKIP_AUTO_CREATE') != '1':
            from seed import seed_database
            from .models import AcademicPeriod, Act, CourseSection, Syllabus
            seed_database(reset=False)
            old_first = AcademicPeriod.query.filter_by(code='2026-I').first()
            second = AcademicPeriod.query.filter_by(code='2026-II').first()
            if old_first and second and second.start_date == '2027-03-15':
                old_first.start_date, old_first.end_date, old_first.status = '2026-03-15', '2026-07-16', 'Cerrado'
                second.start_date, second.end_date, second.status = '2026-08-17', '2026-12-18', 'Activo'
                demo_section_ids = {'sec-prog1', 'sec-mat', 'sec-est', 'sec-met', 'sec-bd'}
                sections = CourseSection.query.filter(CourseSection.id.in_(demo_section_ids)).all()
                for section in sections:
                    section.period_id = second.id
                Syllabus.query.filter(Syllabus.section_id.in_(demo_section_ids)).update(
                    {Syllabus.period_code: '2026-II'}, synchronize_session=False
                )
                Act.query.filter(Act.section_id.in_(demo_section_ids)).update(
                    {Act.period_code: '2026-II'}, synchronize_session=False
                )
                db.session.commit()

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
