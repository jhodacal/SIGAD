import uuid
from functools import wraps
from flask import g, jsonify, session
from werkzeug.security import check_password_hash, generate_password_hash

from .extensions import db
from .models import AuditLog, User, utc_now_iso


def hash_password(password: str) -> str:
    return generate_password_hash(password, method='pbkdf2:sha256')


def verify_password(password_hash: str, password: str) -> bool:
    return check_password_hash(password_hash, password)


def get_current_user() -> User | None:
    if hasattr(g, 'current_user'):
        return g.current_user
    user_id = session.get('user_id')
    if not user_id:
        g.current_user = None
        return None
    user = db.session.get(User, user_id)
    if not user or not user.is_active:
        session.clear()
        g.current_user = None
        return None
    g.current_user = user
    return user


def login_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        user = get_current_user()
        if not user:
            return jsonify({'error': 'Autenticación requerida. Inicia sesión para continuar.'}), 401
        return fn(*args, **kwargs)

    return wrapper


def role_required(*allowed_roles: str):
    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            user = get_current_user()
            if not user:
                return jsonify({'error': 'Autenticación requerida.'}), 401
            if user.role not in allowed_roles:
                return jsonify({
                    'error': f'Acceso denegado. Esta operación requiere el perfil: {", ".join(allowed_roles)}.'
                }), 403
            return fn(*args, **kwargs)

        return wrapper

    return decorator


def log_audit(
    action: str,
    entity_type: str,
    entity_id: str,
    detail: str,
    actor: User | None = None,
) -> None:
    user = actor or get_current_user()
    entry = AuditLog(
        id=f'aud-{uuid.uuid4().hex[:10]}',
        user_id=user.id if user else None,
        actor_name=user.full_name if user else 'Sistema SIGAD',
        actor_role=user.role if user else 'sistema',
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        detail=detail,
        created_at=utc_now_iso(),
    )
    db.session.add(entry)
