import json
import math
import os
import re
import uuid
from datetime import datetime
from flask import Blueprint, Response, current_app, jsonify, request, send_from_directory, session
from werkzeug.utils import secure_filename

from .extensions import db
from .models import (
    AcademicPeriod,
    Act,
    AttendanceDetail,
    AttendanceSession,
    AuditLog,
    Career,
    ClassSession,
    CourseSection,
    Enrollment,
    Evaluation,
    GradeRecord,
    Notification,
    SectionGradeMeta,
    Student,
    Subject,
    SupportTicket,
    Syllabus,
    Teacher,
    User,
    utc_now_iso,
)
from .reports_service import (
    build_report_data,
    build_student_boleta_data,
    export_report_pdf,
    export_report_xlsx,
)
from .security import (
    get_current_user,
    hash_password,
    log_audit,
    login_required,
    role_required,
    verify_password,
)
from .serializer import get_active_period_code, serialize_database
from .time_utils import (
    format_lima_date_es,
    format_lima_short_datetime_es,
    format_lima_timestamp,
    lima_today_iso,
)

api_bp = Blueprint('api', __name__, url_prefix='/api')


def _teacher_assigned_hours(teacher_id: str, period_id: str, exclude_section_id: str | None = None) -> int:
    sections = CourseSection.query.filter_by(
        teacher_id=teacher_id, period_id=period_id, is_active=True
    ).all()
    total = 0
    for sec in sections:
        if exclude_section_id and sec.id == exclude_section_id:
            continue
        if sec.subject:
            total += sec.subject.weekly_hours
    return total


def _get_teacher_for_user(user: User) -> Teacher | None:
    teacher = Teacher.query.filter_by(user_id=user.id, is_active=True).first()
    if teacher:
        return teacher
    return Teacher.query.filter(
        Teacher.is_active.is_(True),
        db.func.lower(Teacher.email) == user.email.lower(),
    ).first()


def _require_section_owner(user: User, sec: CourseSection | None):
    if not sec or not sec.is_active:
        return jsonify({'error': 'Sección no encontrada.'}), 404
    if user.role == 'docente':
        teacher = _get_teacher_for_user(user)
        if not teacher or sec.teacher_id != teacher.id:
            return jsonify({'error': 'No tienes permisos para acceder o modificar esta sección académica.'}), 403
    return None


VALID_PERIOD_STATUSES = {'Activo', 'Cerrado', 'Planificado'}
VALID_EVAL_TYPES = {'Práctica', 'Trabajo', 'Examen'}
VALID_TEACHER_CATEGORIES = {'Principal', 'Asociado', 'Auxiliar', 'Contratado'}
VALID_LABOR_CONDITIONS = {'Nombrado', 'Contratado'}


def _parse_int(raw, field_label: str, min_val: int | None = None, max_val: int | None = None, default: int | None = None) -> tuple[int | None, str | None]:
    if raw is None or raw == '':
        if default is not None:
            return default, None
        return None, f'El campo {field_label} es obligatorio.'
    if isinstance(raw, bool):
        return None, f'El campo {field_label} debe ser un número entero válido.'
    try:
        if isinstance(raw, str):
            raw_s = raw.strip()
            if not re.fullmatch(r'-?\d+', raw_s):
                return None, f'El campo {field_label} debe ser un número entero válido.'
            val = int(raw_s)
        elif isinstance(raw, int):
            val = raw
        elif isinstance(raw, float) and raw.is_integer():
            val = int(raw)
        else:
            return None, f'El campo {field_label} debe ser un número entero válido.'
    except (TypeError, ValueError):
        return None, f'El campo {field_label} debe ser un número entero válido.'
    if min_val is not None and val < min_val:
        return None, f'El campo {field_label} debe ser mayor o igual a {min_val}.'
    if max_val is not None and val > max_val:
        return None, f'El campo {field_label} debe ser menor o igual a {max_val}.'
    return val, None


def _parse_finite_float(raw, field_label: str, min_val: float | None = None, max_val: float | None = None) -> tuple[float | None, str | None]:
    if isinstance(raw, bool):
        return None, f'El campo {field_label} debe ser un número válido.'
    try:
        val = float(raw)
    except (TypeError, ValueError):
        return None, f'El campo {field_label} debe ser un número válido.'
    if not math.isfinite(val):
        return None, f'El campo {field_label} debe ser un número finito válido.'
    if min_val is not None and val < min_val:
        return None, f'El campo {field_label} debe estar entre {min_val:g} y {max_val:g}.' if max_val is not None else f'El campo {field_label} debe ser >= {min_val:g}.'
    if max_val is not None and val > max_val:
        return None, f'El campo {field_label} debe estar entre {min_val:g} y {max_val:g}.' if min_val is not None else f'El campo {field_label} debe ser <= {max_val:g}.'
    return val, None


def _parse_iso_date(raw: str, field_label: str) -> tuple[str | None, str | None]:
    val = (raw or '').strip()
    if not val:
        return None, f'El campo {field_label} es obligatorio.'
    try:
        datetime.strptime(val, '%Y-%m-%d')
    except ValueError:
        return None, f'El campo {field_label} debe tener el formato YYYY-MM-DD.'
    return val, None


def _validate_password(password: str) -> str | None:
    if len(password) < 8:
        return 'La contraseña debe tener al menos 8 caracteres.'
    if not any(ch.isupper() for ch in password) or not any(ch.islower() for ch in password) or not any(ch.isdigit() for ch in password):
        return 'La contraseña debe incluir al menos una mayúscula, una minúscula y un número.'
    return None


def _schedule_conflict(
    blocks: list[dict],
    period_id: str,
    teacher_id: str,
    room: str,
    exclude_section_id: str | None = None,
    check_room: bool = True,
) -> str | None:
    sections = CourseSection.query.filter_by(period_id=period_id, is_active=True).all()
    for block in blocks:
        day = int(block.get('dayIndex', -1))
        start = float(block.get('startHour', 0))
        end = start + float(block.get('durationHours', 0))
        block_room = (block.get('room') or room or '').strip().casefold()
        for existing in sections:
            if exclude_section_id and existing.id == exclude_section_id:
                continue
            same_teacher = existing.teacher_id == teacher_id
            try:
                existing_blocks = json.loads(existing.schedule_blocks_json or '[]')
            except (TypeError, json.JSONDecodeError):
                existing_blocks = []
            for other in existing_blocks:
                if int(other.get('dayIndex', -2)) != day:
                    continue
                other_start = float(other.get('startHour', 0))
                other_end = other_start + float(other.get('durationHours', 0))
                if not (start < other_end and other_start < end):
                    continue
                other_room = (other.get('room') or existing.room or '').strip().casefold()
                same_room = check_room and bool(block_room) and bool(other_room) and block_room == other_room
                if same_teacher:
                    return f'Conflicto de horario: el {block.get("dayName", "día seleccionado")} ese bloque ya está ocupado por el mismo docente.'
                if same_room:
                    return f'Conflicto de horario: el {block.get("dayName", "día seleccionado")} el ambiente {block.get("room") or room} ya está ocupado.'
    return None


@api_bp.get('/health')
def health():
    return jsonify({'status': 'ok', 'service': 'SIGAD UNAJ API'})


@api_bp.post('/auth/login')
def login():
    data = request.get_json(silent=True) or {}
    identifier = (data.get('username') or '').strip().lower()
    password = data.get('password') or ''
    remember = bool(data.get('remember', False))

    if not identifier or not password:
        return jsonify({'error': 'Ingresa tu usuario/correo institucional y contraseña.'}), 400

    user = User.query.filter(
        User.is_active.is_(True),
        db.or_(db.func.lower(User.username) == identifier, db.func.lower(User.email) == identifier),
    ).first()

    if not user or not verify_password(user.password_hash, password):
        return jsonify({'error': 'Credenciales incorrectas. Verifica tu usuario y contraseña.'}), 401

    session.clear()
    session['user_id'] = user.id
    session.permanent = remember
    log_audit('LOGIN', 'User', user.id, f'Inicio de sesión exitoso ({user.role})', actor=user)
    db.session.commit()

    return jsonify({'user': {'id': user.id, 'username': user.username, 'email': user.email, 'role': user.role, 'fullName': user.full_name}, 'db': serialize_database(user)})


@api_bp.post('/auth/logout')
def logout():
    user = get_current_user()
    if user:
        log_audit('LOGOUT', 'User', user.id, f'Cierre de sesión ({user.role})', actor=user)
        db.session.commit()
    session.clear()
    return jsonify({'ok': True})


@api_bp.get('/auth/me')
def auth_me():
    user = get_current_user()
    if not user:
        return jsonify({'authenticated': False}), 200
    return jsonify({'authenticated': True, 'db': serialize_database(user)})


@api_bp.patch('/auth/change-password')
@login_required
def change_password():
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    current_password = data.get('currentPassword') or ''
    new_password = data.get('newPassword') or ''

    if not current_password or not new_password:
        return jsonify({'error': 'Ingresa tu contraseña actual y la nueva contraseña.'}), 400
    if not verify_password(user.password_hash, current_password):
        return jsonify({'error': 'La contraseña actual es incorrecta.'}), 400
    if current_password == new_password:
        return jsonify({'error': 'La nueva contraseña debe ser distinta a la actual.'}), 400

    pw_error = _validate_password(new_password)
    if pw_error:
        return jsonify({'error': pw_error}), 400

    user.password_hash = hash_password(new_password)
    log_audit('UPDATE', 'User', user.id, f'Cambio de contraseña ({user.role})', actor=user)
    db.session.commit()
    return jsonify({'ok': True, 'message': 'Contraseña actualizada correctamente.'})


@api_bp.post('/auth/recovery-request')
def request_password_recovery():
    data = request.get_json(silent=True) or {}
    email = (data.get('email') or '').strip().lower()
    if not email or '@' not in email or not email.endswith('unaj.edu.pe'):
        return jsonify({'error': 'Ingresa un correo institucional válido (@unaj.edu.pe o @est.unaj.edu.pe).'}), 400

    matched_user = User.query.filter(
        User.is_active.is_(True),
        db.func.lower(User.email) == email,
    ).first()

    if matched_user:
        ticket = SupportTicket(
            id=f'tck-{uuid.uuid4().hex[:8]}',
            user_id=matched_user.id,
            subject=f'Solicitud de restablecimiento de contraseña ({matched_user.username})',
            category='Recuperación de contraseña',
            description=f'Solicitud registrada desde el portal de acceso para el correo {email}.',
            created_at=format_lima_short_datetime_es(),
        )
        db.session.add(ticket)
        log_audit('CREATE', 'SupportTicket', ticket.id, f'Solicitud de recuperación de contraseña para {email}', actor=matched_user)
        db.session.commit()

    return jsonify({
        'ok': True,
        'message': (
            'Si el correo pertenece a una cuenta institucional activa, se ha registrado una solicitud '
            'ante la Mesa de Ayuda TI de la UNAJ (soporte.sigad@unaj.edu.pe).'
        ),
    })


@api_bp.get('/bootstrap')
@login_required
def bootstrap():
    user = get_current_user()
    return jsonify(serialize_database(user))


# --- Docente Profile ---
@api_bp.patch('/teacher/contact')
@role_required('docente', 'admin')
def update_teacher_contact():
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    email = (data.get('email') or '').strip()
    phone = (data.get('phone') or '').strip()

    if user.role == 'docente':
        teacher = _get_teacher_for_user(user)
    else:
        teacher_id = (data.get('teacherId') or '').strip()
        if not teacher_id:
            return jsonify({'error': 'Debes indicar el identificador del docente.'}), 400
        teacher = db.session.get(Teacher, teacher_id)

    if not teacher or not teacher.is_active:
        return jsonify({'error': 'Docente no encontrado.'}), 404
    if not email or '@' not in email:
        return jsonify({'error': 'Ingresa un correo institucional válido.'}), 400

    email_lower = email.lower()
    conflict_teacher = Teacher.query.filter(
        db.func.lower(Teacher.email) == email_lower,
        Teacher.id != teacher.id,
    ).first()
    conflict_user = User.query.filter(
        db.func.lower(User.email) == email_lower,
        User.id != (teacher.user_id or ''),
    ).first()
    if conflict_teacher or conflict_user:
        return jsonify({'error': 'Ese correo institucional ya está asignado a otra cuenta.'}), 400

    teacher.email = email_lower
    teacher.phone = phone
    if teacher.user_id:
        linked_user = db.session.get(User, teacher.user_id)
        if linked_user:
            linked_user.email = email_lower

    log_audit('UPDATE', 'Teacher', teacher.id, f'Actualización de datos de contacto ({email}, {phone})', actor=user)
    db.session.commit()
    return jsonify(serialize_database(user))


# --- Admin: Periodos, Asignaturas, Docentes, Estudiantes, Matrícula ---
@api_bp.post('/careers')
@role_required('admin')
def create_career():
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    name = (data.get('name') or '').strip()
    faculty = (data.get('faculty') or 'Ingenierías').strip()
    if len(name) < 3:
        return jsonify({'error': 'Ingresa el nombre de la carrera (mínimo 3 caracteres).'}), 400
    existing = Career.query.filter(db.func.lower(Career.name) == name.lower()).first()
    if existing:
        if not existing.is_active:
            existing.is_active = True
            existing.faculty = faculty
            db.session.commit()
            return jsonify(serialize_database(user))
        return jsonify({'error': f'La carrera {name} ya está registrada.'}), 400
    career = Career(id=f'car-{uuid.uuid4().hex[:8]}', name=name, faculty=faculty, is_active=True)
    db.session.add(career)
    log_audit('CREATE', 'Career', career.id, f'Carrera profesional registrada: {name}', actor=user)
    db.session.commit()
    return jsonify(serialize_database(user)), 201


@api_bp.post('/periods')
@role_required('admin')
def create_period():
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    code = (data.get('code') or '').strip()
    name = (data.get('name') or '').strip()
    start_date = (data.get('startDate') or '').strip()
    end_date = (data.get('endDate') or '').strip()
    status = data.get('status') or 'Planificado'

    if not code or not name:
        return jsonify({'error': 'Completa todos los campos del periodo académico.'}), 400
    if status not in VALID_PERIOD_STATUSES:
        return jsonify({'error': 'Estado de periodo inválido. Usa Planificado, Activo o Cerrado.'}), 400
    start_date, err = _parse_iso_date(start_date, 'fecha de inicio')
    if err:
        return jsonify({'error': err}), 400
    end_date, err = _parse_iso_date(end_date, 'fecha de fin')
    if err:
        return jsonify({'error': err}), 400
    if start_date >= end_date:
        return jsonify({'error': 'La fecha de inicio debe ser anterior a la fecha de fin.'}), 400
    if AcademicPeriod.query.filter(db.func.lower(AcademicPeriod.code) == code.lower()).first():
        return jsonify({'error': f'El periodo {code} ya existe.'}), 400

    if status == 'Activo':
        AcademicPeriod.query.filter_by(status='Activo').update({'status': 'Cerrado'})

    period = AcademicPeriod(
        id=f'per-{uuid.uuid4().hex[:8]}',
        code=code,
        name=name,
        start_date=start_date,
        end_date=end_date,
        status=status,
        is_active=True,
    )
    db.session.add(period)
    log_audit('CREATE', 'AcademicPeriod', period.id, f'Registro de periodo académico {code} ({status})', actor=user)
    db.session.commit()
    return jsonify(serialize_database(user)), 201


@api_bp.post('/periods/<period_id>/activate')
@role_required('admin')
def activate_period(period_id: str):
    user = get_current_user()
    period = db.session.get(AcademicPeriod, period_id)
    if not period or not period.is_active:
        return jsonify({'error': 'Periodo no encontrado.'}), 404
    AcademicPeriod.query.filter_by(status='Activo').update({'status': 'Cerrado'})
    period.status = 'Activo'
    log_audit('UPDATE', 'AcademicPeriod', period.id, f'Activación del periodo académico {period.code}', actor=user)
    db.session.commit()
    return jsonify(serialize_database(user))


@api_bp.delete('/periods/<period_id>')
@role_required('admin')
def soft_delete_period(period_id: str):
    user = get_current_user()
    period = db.session.get(AcademicPeriod, period_id)
    if not period or not period.is_active:
        return jsonify({'error': 'Periodo no encontrado.'}), 404
    if period.status == 'Activo':
        return jsonify({'error': 'No se puede dar de baja al periodo activo actual.'}), 400
    period.is_active = False
    log_audit('SOFT_DELETE', 'AcademicPeriod', period.id, f'Baja lógica de periodo {period.code}', actor=user)
    db.session.commit()
    return jsonify(serialize_database(user))


@api_bp.post('/subjects')
@role_required('admin')
def create_subject():
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    code = (data.get('code') or '').strip().upper()
    name = (data.get('name') or '').strip()
    school = (data.get('school') or 'Ingeniería de Sistemas').strip()
    semester = (data.get('semester') or 'I').strip()
    credits, err = _parse_int(data.get('credits'), 'créditos', min_val=1, max_val=12, default=3)
    if err:
        return jsonify({'error': err}), 400
    weekly_hours, err = _parse_int(data.get('weeklyHours'), 'horas semanales', min_val=1, max_val=24, default=4)
    if err:
        return jsonify({'error': err}), 400

    if not code or not name:
        return jsonify({'error': 'Datos de asignatura inválidos.'}), 400
    if Subject.query.filter(db.func.lower(Subject.code) == code.lower()).first():
        return jsonify({'error': f'Ya existe una asignatura con código {code}.'}), 400

    subject = Subject(
        id=f'sub-{uuid.uuid4().hex[:8]}',
        code=code,
        name=name,
        school=school,
        faculty='Ingenierías',
        semester=semester,
        credits=credits,
        weekly_hours=weekly_hours,
        theory_hours=max(1, weekly_hours // 2),
        practice_hours=max(1, weekly_hours - max(1, weekly_hours // 2)),
        status='Activo',
        is_active=True,
    )
    db.session.add(subject)
    log_audit('CREATE', 'Subject', subject.id, f'Registro de asignatura {code} - {name}', actor=user)
    db.session.commit()
    return jsonify(serialize_database(user)), 201


@api_bp.delete('/subjects/<subject_id>')
@role_required('admin')
def soft_delete_subject(subject_id: str):
    user = get_current_user()
    subject = db.session.get(Subject, subject_id)
    if not subject or not subject.is_active:
        return jsonify({'error': 'Asignatura no encontrada.'}), 404
    active_section = CourseSection.query.filter_by(subject_id=subject.id, is_active=True, status='En curso').first()
    if active_section:
        return jsonify({'error': 'No se puede dar de baja una asignatura con secciones activas en curso.'}), 400
    subject.is_active = False
    subject.status = 'Inactivo'
    log_audit('SOFT_DELETE', 'Subject', subject.id, f'Baja lógica de asignatura {subject.code} - {subject.name}', actor=user)
    db.session.commit()
    return jsonify(serialize_database(user))


@api_bp.post('/teachers')
@role_required('admin')
def create_teacher():
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    code = (data.get('code') or '').strip().upper()
    full_name = (data.get('fullName') or '').strip()
    email = (data.get('email') or '').strip().lower()
    school = (data.get('school') or 'Ingeniería de Sistemas').strip()
    category = data.get('category') or 'Contratado'
    labor_condition = data.get('laborCondition') or 'Contratado'
    academic_degree = (data.get('academicDegree') or 'Magíster').strip()
    specialty = (data.get('specialty') or 'Docencia Universitaria').strip()
    raw_password = (data.get('password') or '').strip()

    max_weekly_hours, err = _parse_int(data.get('maxWeeklyHours'), 'horas máximas semanales', min_val=4, max_val=40, default=16)
    if err:
        return jsonify({'error': err}), 400
    if not code or not full_name or '@' not in email:
        return jsonify({'error': 'Completa código, nombre y correo institucional del docente.'}), 400
    if category not in VALID_TEACHER_CATEGORIES:
        return jsonify({'error': 'Categoría docente inválida.'}), 400
    if labor_condition not in VALID_LABOR_CONDITIONS:
        return jsonify({'error': 'Condición laboral inválida.'}), 400
    if raw_password:
        pw_err = _validate_password(raw_password)
        if pw_err:
            return jsonify({'error': pw_err}), 400
    if Teacher.query.filter(db.or_(db.func.lower(Teacher.code) == code.lower(), db.func.lower(Teacher.email) == email)).first():
        return jsonify({'error': 'El código o correo docente ya se encuentra registrado.'}), 400
    if User.query.filter(db.or_(db.func.lower(User.username) == code.lower(), db.func.lower(User.email) == email)).first():
        return jsonify({'error': 'El código o correo ya pertenece a una cuenta de usuario existente.'}), 400

    teacher_user = User(
        id=f'usr-{uuid.uuid4().hex[:8]}',
        username=code,
        email=email,
        password_hash=hash_password(raw_password or 'Docente2026!'),
        role='docente',
        full_name=full_name,
        is_active=True,
    )
    db.session.add(teacher_user)
    db.session.flush()

    teacher = Teacher(
        id=f'doc-{uuid.uuid4().hex[:8]}',
        user_id=teacher_user.id,
        code=code,
        full_name=full_name,
        short_name=' '.join(full_name.split()[:3]),
        email=email,
        phone=data.get('phone') or '+51 951 000 000',
        school=school,
        faculty='Ingenierías',
        category=category,
        labor_condition=labor_condition,
        academic_degree=academic_degree,
        specialty=specialty,
        max_weekly_hours=max_weekly_hours,
        account_status='Activa',
        is_active=True,
    )
    db.session.add(teacher)
    log_audit('CREATE', 'Teacher', teacher.id, f'Alta de docente {code} - {full_name} (tope {max_weekly_hours}h)', actor=user)
    db.session.commit()
    return jsonify(serialize_database(user)), 201


@api_bp.delete('/teachers/<teacher_id>')
@role_required('admin')
def soft_delete_teacher(teacher_id: str):
    user = get_current_user()
    teacher = db.session.get(Teacher, teacher_id)
    if not teacher or not teacher.is_active:
        return jsonify({'error': 'Docente no encontrado.'}), 404
    if teacher.id == 'doc-1':
        return jsonify({'error': 'No se puede dar de baja al docente demo principal.'}), 400
    active_section = CourseSection.query.filter_by(teacher_id=teacher.id, is_active=True, status='En curso').first()
    if active_section:
        return jsonify({'error': 'No se puede dar de baja al docente porque tiene secciones activas en curso. Reasigna primero su carga académica.'}), 400
    teacher.is_active = False
    teacher.account_status = 'Suspendida'
    if teacher.user_id:
        linked_user = db.session.get(User, teacher.user_id)
        if linked_user:
            linked_user.is_active = False
    log_audit('SOFT_DELETE', 'Teacher', teacher.id, f'Baja lógica de docente {teacher.code}', actor=user)
    db.session.commit()
    return jsonify(serialize_database(user))


@api_bp.post('/students')
@role_required('admin')
def create_student():
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    code = (data.get('code') or '').strip().upper()
    full_name = (data.get('fullName') or '').strip()
    email = (data.get('email') or '').strip().lower()
    school = (data.get('school') or 'Ingeniería de Sistemas').strip()
    semester = (data.get('semester') or 'III').strip()
    raw_password = (data.get('password') or '').strip()

    if not code or not full_name or '@' not in email:
        return jsonify({'error': 'Completa código, apellidos/nombres y correo del estudiante.'}), 400
    if raw_password:
        pw_err = _validate_password(raw_password)
        if pw_err:
            return jsonify({'error': pw_err}), 400
    if Student.query.filter(db.or_(db.func.lower(Student.code) == code.lower(), db.func.lower(Student.email) == email)).first():
        return jsonify({'error': 'El código o correo del estudiante ya está registrado.'}), 400
    if User.query.filter(db.or_(db.func.lower(User.username) == code.lower(), db.func.lower(User.email) == email)).first():
        return jsonify({'error': 'El código o correo ya pertenece a una cuenta de usuario existente.'}), 400

    st_user = User(
        id=f'usr-{uuid.uuid4().hex[:8]}',
        username=code,
        email=email,
        password_hash=hash_password(raw_password or 'Estudiante2026!'),
        role='estudiante',
        full_name=full_name,
        is_active=True,
    )
    db.session.add(st_user)
    db.session.flush()

    student = Student(
        id=f'est-{uuid.uuid4().hex[:8]}',
        user_id=st_user.id,
        code=code,
        full_name=full_name,
        email=email,
        school=school,
        semester=semester,
        status='Activo',
        is_active=True,
    )
    db.session.add(student)
    log_audit('CREATE', 'Student', student.id, f'Registro de estudiante {code} - {full_name}', actor=user)
    db.session.commit()
    return jsonify(serialize_database(user)), 201


@api_bp.delete('/students/<student_id>')
@role_required('admin')
def soft_delete_student(student_id: str):
    user = get_current_user()
    student = db.session.get(Student, student_id)
    if not student or not student.is_active:
        return jsonify({'error': 'Estudiante no encontrado.'}), 404
    if student.id == 'est-1':
        return jsonify({'error': 'No se puede dar de baja al estudiante demo principal.'}), 400
    student.is_active = False
    student.status = 'Retirado'
    if student.user_id:
        linked_user = db.session.get(User, student.user_id)
        if linked_user:
            linked_user.is_active = False
    log_audit('SOFT_DELETE', 'Student', student.id, f'Baja lógica de estudiante {student.code}', actor=user)
    db.session.commit()
    return jsonify(serialize_database(user))


@api_bp.post('/sections')
@role_required('admin', 'director')
def create_section():
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    period_code = data.get('periodCode') or get_active_period_code()
    subject_id = data.get('subjectId')
    teacher_id = data.get('teacherId')
    section_code = (data.get('section') or 'A').strip().upper()
    room = (data.get('room') or 'Aula 101').strip()
    schedule_text = (data.get('scheduleText') or '').strip()
    schedule_blocks = data.get('scheduleBlocks')
    max_capacity, err = _parse_int(data.get('maxCapacity'), 'cupo máximo', min_val=1, max_val=200, default=35)
    if err:
        return jsonify({'error': err}), 400

    period = AcademicPeriod.query.filter_by(code=period_code, is_active=True).first()
    subject = db.session.get(Subject, subject_id)
    teacher = db.session.get(Teacher, teacher_id)
    if not period or not subject or not subject.is_active or not teacher or not teacher.is_active:
        return jsonify({'error': 'Periodo, asignatura o docente inválido o dado de baja.'}), 400

    if not schedule_blocks:
        remaining_hours = subject.weekly_hours
        schedule_blocks = []
        for day_index in (4, 0, 2, 1, 3, 5):
            if remaining_hours <= 0:
                break
            duration = min(4, remaining_hours)
            schedule_blocks.append({
                'dayIndex': day_index,
                'dayName': ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'][day_index],
                'startHour': 8,
                'durationHours': duration,
                'room': room,
                'type': 'Teoría',
            })
            remaining_hours -= duration
    if not schedule_text:
        schedule_text = ' / '.join(
            f'{block.get("dayName", "")} {float(block.get("startHour", 8)):g}:00 · {float(block.get("durationHours", 0)):g} h'
            for block in schedule_blocks
        )

    if not isinstance(schedule_blocks, list) or not schedule_blocks:
        return jsonify({'error': 'Agrega al menos un bloque al horario semanal.'}), 400
    try:
        for block in schedule_blocks:
            day = int(block.get('dayIndex', -1))
            start = float(block.get('startHour', 0))
            duration = float(block.get('durationHours', 0))
            if day < 0 or day > 5 or start < 7 or start >= 22 or duration <= 0 or start + duration > 22:
                raise ValueError
            block['dayIndex'] = day
            block['dayName'] = block.get('dayName') or ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'][day]
            block['startHour'] = start
            block['durationHours'] = duration
            block['room'] = (block.get('room') or room).strip()
        if sum(float(block['durationHours']) for block in schedule_blocks) < subject.weekly_hours:
            return jsonify({'error': f'El horario suma menos de las {subject.weekly_hours} horas semanales de {subject.name}.'}), 400
        for index, block in enumerate(schedule_blocks):
            for other in schedule_blocks[index + 1:]:
                if int(block['dayIndex']) != int(other['dayIndex']):
                    continue
                start = float(block['startHour'])
                end = start + float(block['durationHours'])
                other_start = float(other['startHour'])
                other_end = other_start + float(other['durationHours'])
                if start < other_end and other_start < end:
                    return jsonify({'error': f'Hay dos bloques que se cruzan el {block["dayName"]}.'}), 400
    except (AttributeError, TypeError, ValueError, KeyError):
        return jsonify({'error': 'Revisa los días y horas del horario. Debe estar entre 07:00 y 22:00.'}), 400

    current_hours = _teacher_assigned_hours(teacher.id, period.id)
    if current_hours + subject.weekly_hours > teacher.max_weekly_hours:
        return jsonify({
            'error': (
                f'Control de horas máximas: {teacher.short_name} ya tiene {current_hours}h asignadas '
                f'y sumar {subject.weekly_hours}h ({subject.name}) excedería su tope de {teacher.max_weekly_hours}h semanales.'
            )
        }), 400

    conflict = _schedule_conflict(schedule_blocks, period.id, teacher.id, room)
    if conflict:
        return jsonify({'error': conflict}), 400

    if CourseSection.query.filter_by(period_id=period.id, subject_id=subject.id, section_code=section_code).first():
        return jsonify({'error': f'Ya existe la sección {section_code} de {subject.name} en {period.code}.'}), 400

    sec = CourseSection(
        id=f'sec-{uuid.uuid4().hex[:8]}',
        period_id=period.id,
        subject_id=subject.id,
        teacher_id=teacher.id,
        section_code=section_code,
        room=room,
        schedule_text=schedule_text,
        schedule_blocks_json=json.dumps(schedule_blocks, ensure_ascii=False),
        max_capacity=max_capacity,
        status='En curso',
        color='blue',
        total_planned_sessions=16,
        is_active=True,
    )
    db.session.add(sec)
    db.session.flush()
    db.session.add(Syllabus(
        id=f'syl-{uuid.uuid4().hex[:8]}',
        section_id=sec.id,
        period_code=period.code,
        status='Borrador',
        updated_at=lima_today_iso(),
        last_modified_label='Recién creado',
        sections_json=json.dumps({
            'generalData': f'{subject.name} ({subject.code}) · Sección {section_code}',
            'summary': '',
            'competencies': '',
            'learningOutcomes': '',
            'didacticUnits': '',
            'contents': '',
            'teachingStrategies': '',
            'evaluationSystem': '',
            'bibliography': '',
        }, ensure_ascii=False),
    ))
    db.session.add(Act(
        id=f'act-{uuid.uuid4().hex[:8]}',
        section_id=sec.id,
        period_code=period.code,
        generated_date='—',
        status='Pendiente de revisión',
    ))
    db.session.add(SectionGradeMeta(id=f'gm-{uuid.uuid4().hex[:8]}', section_id=sec.id, published=False))
    log_audit('CREATE', 'CourseSection', sec.id, f'Creación de sección {subject.code}-{section_code} asignada a {teacher.short_name}', actor=user)
    db.session.commit()
    return jsonify(serialize_database(user)), 201


@api_bp.patch('/sections/<section_id>/assign-teacher')
@role_required('admin', 'director')
def assign_teacher_to_section(section_id: str):
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    teacher_id = data.get('teacherId')

    sec = db.session.get(CourseSection, section_id)
    teacher = db.session.get(Teacher, teacher_id)
    if not sec or not sec.is_active or not teacher or not teacher.is_active:
        return jsonify({'error': 'Sección o docente no encontrado.'}), 404

    subject_hours = sec.subject.weekly_hours if sec.subject else 0
    current_hours = _teacher_assigned_hours(teacher.id, sec.period_id, exclude_section_id=sec.id)
    if current_hours + subject_hours > teacher.max_weekly_hours:
        return jsonify({
            'error': (
                f'Control de horas máximas excedido: {teacher.short_name} acumularía '
                f'{current_hours + subject_hours}h/{teacher.max_weekly_hours}h permitidas.'
            )
        }), 400

    try:
        sec_blocks = json.loads(sec.schedule_blocks_json or '[]')
    except (TypeError, json.JSONDecodeError):
        sec_blocks = []
    if sec_blocks:
        conflict = _schedule_conflict(
            sec_blocks, sec.period_id, teacher.id, sec.room, exclude_section_id=sec.id, check_room=False
        )
        if conflict:
            return jsonify({'error': conflict}), 400

    old_teacher = sec.teacher.short_name if sec.teacher else ''
    sec.teacher_id = teacher.id
    log_audit(
        'UPDATE',
        'CourseSection',
        sec.id,
        f'Reasignación de carga: {sec.subject.name if sec.subject else sec.id} Sec.{sec.section_code} de {old_teacher} a {teacher.short_name}',
        actor=user,
    )
    db.session.commit()
    return jsonify(serialize_database(user))


@api_bp.patch('/sections/<section_id>/schedule')
@role_required('admin', 'director')
def update_section_schedule(section_id: str):
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    sec = db.session.get(CourseSection, section_id)
    blocks = data.get('scheduleBlocks')
    room = (data.get('room') or (sec.room if sec else '')).strip()
    if not sec or not sec.is_active:
        return jsonify({'error': 'Sección no encontrada.'}), 404
    if not isinstance(blocks, list) or not blocks:
        return jsonify({'error': 'Agrega al menos un bloque de horario.'}), 400
    try:
        for block in blocks:
            day = int(block.get('dayIndex', -1))
            start = float(block.get('startHour', 0))
            duration = float(block.get('durationHours', 0))
            if day < 0 or day > 5 or start < 7 or start >= 22 or duration <= 0 or start + duration > 22:
                raise ValueError
            block['dayName'] = block.get('dayName') or ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'][day]
            block['room'] = room
            for other in blocks:
                if other is block or int(other.get('dayIndex', -2)) != day:
                    continue
                other_start = float(other.get('startHour', 0))
                other_end = other_start + float(other.get('durationHours', 0))
                if start < other_end and other_start < start + duration:
                    return jsonify({'error': f'Hay dos bloques que se cruzan el {block["dayName"]}.'}), 400
        required = sec.subject.weekly_hours if sec.subject else 0
        if sum(float(block['durationHours']) for block in blocks) < required:
            return jsonify({'error': f'El horario debe cubrir al menos {required} horas semanales.'}), 400
    except (AttributeError, TypeError, ValueError, KeyError):
        return jsonify({'error': 'Revisa los días y horas del horario. Usa bloques entre 07:00 y 22:00.'}), 400

    conflict = _schedule_conflict(blocks, sec.period_id, sec.teacher_id, room, exclude_section_id=sec.id)
    if conflict:
        return jsonify({'error': conflict}), 400
    sec.room = room
    sec.schedule_blocks_json = json.dumps(blocks, ensure_ascii=False)
    sec.schedule_text = (data.get('scheduleText') or '').strip() or ' / '.join(
        f'{block["dayName"]} {block["startHour"]:g}:00 · {block["durationHours"]:g} h' for block in blocks
    )
    log_audit('UPDATE', 'CourseSection', sec.id, f'Horario actualizado de {sec.subject.name if sec.subject else sec.id}', actor=user)
    db.session.commit()
    return jsonify(serialize_database(user))


@api_bp.post('/sections/<section_id>/enroll')
@role_required('admin')
def toggle_enrollment(section_id: str):
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    student_id = data.get('studentId')

    sec = db.session.get(CourseSection, section_id)
    student = db.session.get(Student, student_id)
    if not sec or not sec.is_active or not student or not student.is_active:
        return jsonify({'error': 'Sección o estudiante inválido.'}), 404

    existing = Enrollment.query.filter_by(section_id=sec.id, student_id=student.id).first()
    if existing and existing.is_active:
        existing.is_active = False
        log_audit('SOFT_DELETE', 'Enrollment', existing.id, f'Retiro de {student.code} en {sec.subject.name} Sec.{sec.section_code}', actor=user)
    else:
        active_count = Enrollment.query.filter_by(section_id=sec.id, is_active=True).count()
        if active_count >= sec.max_capacity:
            return jsonify({'error': f'Cupo máximo alcanzado ({sec.max_capacity} estudiantes).'}), 400
        if existing:
            existing.is_active = True
        else:
            existing = Enrollment(id=f'enr-{uuid.uuid4().hex[:8]}', section_id=sec.id, student_id=student.id, is_active=True)
            db.session.add(existing)
        log_audit('CREATE', 'Enrollment', existing.id, f'Matrícula de {student.code} en {sec.subject.name} Sec.{sec.section_code}', actor=user)

    db.session.commit()
    return jsonify(serialize_database(user))


# --- Sílabos ---
@api_bp.put('/syllabi/<section_id>')
@role_required('docente')
def save_syllabus(section_id: str):
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    sections_payload = data.get('sections') or {}
    uploaded_file_name = data.get('uploadedFileName')
    submit_for_review = bool(data.get('submitForReview', False))

    sec = db.session.get(CourseSection, section_id)
    owner_err = _require_section_owner(user, sec)
    if owner_err:
        return owner_err

    syl = Syllabus.query.filter_by(section_id=sec.id).first()
    if not syl:
        syl = Syllabus(
            id=f'syl-{uuid.uuid4().hex[:8]}',
            section_id=sec.id,
            period_code=sec.period.code if sec.period else '2026-I',
            status='Borrador',
            updated_at=lima_today_iso(),
            last_modified_label='Hoy',
            sections_json='{}',
        )
        db.session.add(syl)

    syl.sections_json = json.dumps(sections_payload, ensure_ascii=False)
    if uploaded_file_name is not None:
        syl.uploaded_file_name = uploaded_file_name
    syl.updated_at = lima_today_iso()
    syl.last_modified_label = format_lima_short_datetime_es()
    if submit_for_review:
        syl.status = 'Pendiente de revisión'
        syl.observations = None

    action_txt = 'Envío a revisión' if submit_for_review else 'Actualización de borrador'
    log_audit('UPDATE', 'Syllabus', syl.id, f'{action_txt} del sílabo {sec.subject.name if sec.subject else sec.id}', actor=user)
    db.session.commit()
    return jsonify(serialize_database(user))


@api_bp.patch('/syllabi/<syllabus_id>/review')
@role_required('director', 'admin')
def review_syllabus(syllabus_id: str):
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    decision = data.get('status')
    observations = (data.get('observations') or '').strip()

    if decision not in ('Aprobado', 'Observado'):
        return jsonify({'error': 'Estado de revisión inválido.'}), 400
    if decision == 'Observado' and not observations:
        return jsonify({'error': 'Ingresa las observaciones para devolver el sílabo al docente.'}), 400

    syl = db.session.get(Syllabus, syllabus_id)
    if not syl:
        return jsonify({'error': 'Sílabo no encontrado.'}), 404
    if syl.status != 'Pendiente de revisión':
        return jsonify({'error': 'Solo se pueden dictaminar sílabos enviados y pendientes de revisión.'}), 409

    syl.status = decision
    syl.observations = observations if decision == 'Observado' else None
    syl.last_modified_label = format_lima_short_datetime_es()

    sec = db.session.get(CourseSection, syl.section_id)
    course_name = sec.subject.name if sec and sec.subject else syl.section_id
    db.session.add(Notification(
        id=f'not-{uuid.uuid4().hex[:8]}',
        user_role='docente',
        text=f'Su sílabo de {course_name} fue {decision.lower()}',
        detail=observations if decision == 'Observado' else 'Aprobado por Dirección de Escuela',
        time_label='Ahora',
        kind='error' if decision == 'Observado' else 'success',
        read=False,
        target_page='Sílabos',
    ))
    log_audit('APPROVE' if decision == 'Aprobado' else 'UPDATE', 'Syllabus', syl.id, f'Sílabo {course_name} marcado como {decision}', actor=user)
    db.session.commit()
    return jsonify(serialize_database(user))


# --- Sesiones de clase ---
@api_bp.post('/sessions')
@role_required('docente')
def create_session():
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    section_id = data.get('sectionId')
    date_val = (data.get('date') or '').strip()
    unit = (data.get('unit') or '').strip()
    topic = (data.get('topic') or '').strip()
    activities = (data.get('activities') or '').strip()
    strategy = (data.get('strategy') or 'Clase magistral activa').strip()
    evidence = (data.get('evidence') or '').strip()
    observations = (data.get('observations') or '').strip()
    sec = db.session.get(CourseSection, section_id)
    owner_err = _require_section_owner(user, sec)
    if owner_err:
        return owner_err
    date_val, err = _parse_iso_date(date_val, 'fecha de sesión')
    if err:
        return jsonify({'error': err}), 400
    if not topic:
        return jsonify({'error': 'La fecha y el tema desarrollado son obligatorios.'}), 400
    progress_percent, err = _parse_int(data.get('progressPercent'), 'porcentaje de avance', min_val=0, max_val=100, default=0)
    if err:
        return jsonify({'error': err}), 400

    max_num = (
        db.session.query(db.func.max(ClassSession.session_number))
        .filter_by(section_id=sec.id, is_active=True)
        .scalar()
        or 0
    )
    next_num, err = _parse_int(data.get('sessionNumber'), 'número de sesión', min_val=1, max_val=200, default=max_num + 1)
    if err:
        return jsonify({'error': err}), 400

    ses = ClassSession(
        id=f'ses-{uuid.uuid4().hex[:8]}',
        section_id=sec.id,
        session_number=next_num,
        date=date_val,
        unit=unit or 'Unidad en curso',
        topic=topic,
        activities=activities,
        strategy=strategy,
        evidence=evidence,
        progress_percent=progress_percent,
        observations=observations,
        status='Completada',
        is_active=True,
    )
    db.session.add(ses)
    log_audit('CREATE', 'ClassSession', ses.id, f'Sesión #{next_num} registrada en {sec.subject.name}: {topic} ({progress_percent}%)', actor=user)
    db.session.commit()
    return jsonify(serialize_database(user)), 201


@api_bp.patch('/sessions/<session_id>')
@role_required('docente')
def update_session(session_id: str):
    user = get_current_user()
    ses = db.session.get(ClassSession, session_id)
    if not ses or not ses.is_active:
        return jsonify({'error': 'Sesión de clase no encontrada.'}), 404
    sec = db.session.get(CourseSection, ses.section_id)
    owner_err = _require_section_owner(user, sec)
    if owner_err:
        return owner_err

    data = request.get_json(silent=True) or {}
    if 'date' in data:
        date_val, err = _parse_iso_date((data.get('date') or '').strip(), 'fecha de sesión')
        if err:
            return jsonify({'error': err}), 400
        ses.date = date_val
    if 'topic' in data:
        topic = (data.get('topic') or '').strip()
        if not topic:
            return jsonify({'error': 'El tema desarrollado es obligatorio.'}), 400
        ses.topic = topic
    if 'unit' in data:
        ses.unit = (data.get('unit') or '').strip() or ses.unit
    if 'activities' in data:
        ses.activities = (data.get('activities') or '').strip()
    if 'strategy' in data:
        ses.strategy = (data.get('strategy') or '').strip()
    if 'evidence' in data:
        ses.evidence = (data.get('evidence') or '').strip()
    if 'observations' in data:
        ses.observations = (data.get('observations') or '').strip()
    if 'progressPercent' in data:
        prog, err = _parse_int(data.get('progressPercent'), 'porcentaje de avance', min_val=0, max_val=100)
        if err:
            return jsonify({'error': err}), 400
        ses.progress_percent = prog

    log_audit('UPDATE', 'ClassSession', ses.id, f'Edición de sesión #{ses.session_number}: {ses.topic}', actor=user)
    db.session.commit()
    return jsonify(serialize_database(user))


@api_bp.delete('/sessions/<session_id>')
@role_required('docente')
def delete_session(session_id: str):
    user = get_current_user()
    ses = db.session.get(ClassSession, session_id)
    if not ses or not ses.is_active:
        return jsonify({'error': 'Sesión de clase no encontrada.'}), 404
    sec = db.session.get(CourseSection, ses.section_id)
    owner_err = _require_section_owner(user, sec)
    if owner_err:
        return owner_err

    ses.is_active = False
    log_audit('SOFT_DELETE', 'ClassSession', ses.id, f'Baja lógica de sesión #{ses.session_number}: {ses.topic}', actor=user)
    db.session.commit()
    return jsonify(serialize_database(user))


# --- Subida y descarga real de archivos de sílabos (P2-7) ---
ALLOWED_SYLLABUS_EXTS = {'.pdf', '.doc', '.docx'}
ALLOWED_SYLLABUS_MIMES = {
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/octet-stream',
}
SYLLABUS_MAGIC_BYTES = {
    '.pdf': (b'%PDF-',),
    '.docx': (b'PK\x03\x04', b'PK\x05\x06', b'PK\x07\x08'),
    '.doc': (b'\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1',),
}
MAX_SYLLABUS_BYTES = 10 * 1024 * 1024  # 10 MB


def _has_valid_syllabus_magic(ext: str, file_bytes: bytes) -> bool:
    prefixes = SYLLABUS_MAGIC_BYTES.get(ext, ())
    return any(file_bytes.startswith(prefix) for prefix in prefixes)


@api_bp.post('/syllabi/<section_id>/upload')
@role_required('docente')
def upload_syllabus_file(section_id: str):
    user = get_current_user()
    sec = db.session.get(CourseSection, section_id)
    owner_err = _require_section_owner(user, sec)
    if owner_err:
        return owner_err

    uploaded = request.files.get('file')
    if not uploaded or not uploaded.filename:
        return jsonify({'error': 'Selecciona un archivo PDF o Word para subir.'}), 400

    orig_name = secure_filename(uploaded.filename)
    _, ext = os.path.splitext(orig_name.lower())
    if ext not in ALLOWED_SYLLABUS_EXTS:
        return jsonify({'error': 'Formato no permitido. Solo se aceptan archivos PDF, DOC o DOCX.'}), 400
    if uploaded.mimetype and uploaded.mimetype not in ALLOWED_SYLLABUS_MIMES:
        return jsonify({'error': f'Tipo MIME no permitido ({uploaded.mimetype}).'}), 400

    file_bytes = uploaded.read(MAX_SYLLABUS_BYTES + 1)
    if len(file_bytes) == 0:
        return jsonify({'error': 'El archivo está vacío.'}), 400
    if len(file_bytes) > MAX_SYLLABUS_BYTES:
        return jsonify({'error': 'El archivo supera el tamaño máximo permitido (10 MB).'}), 400
    if not _has_valid_syllabus_magic(ext, file_bytes):
        return jsonify({'error': 'El contenido del archivo no corresponde a un documento PDF, DOC o DOCX válido.'}), 400

    uploads_dir = os.path.join(current_app.instance_path, 'uploads')
    os.makedirs(uploads_dir, exist_ok=True)
    stored_name = f'syl_{sec.id}_{uuid.uuid4().hex[:8]}{ext}'
    stored_full = os.path.join(uploads_dir, stored_name)
    with open(stored_full, 'wb') as fh:
        fh.write(file_bytes)

    syl = Syllabus.query.filter_by(section_id=sec.id).first()
    if not syl:
        syl = Syllabus(
            id=f'syl-{uuid.uuid4().hex[:8]}',
            section_id=sec.id,
            period_code=sec.period.code if sec.period else get_active_period_code(),
            status='Borrador',
            updated_at=lima_today_iso(),
            last_modified_label=format_lima_short_datetime_es(),
            sections_json=json.dumps({}, ensure_ascii=False),
        )
        db.session.add(syl)

    if syl.uploaded_file_path:
        old_path = os.path.join(uploads_dir, os.path.basename(syl.uploaded_file_path))
        if os.path.isfile(old_path):
            try:
                os.remove(old_path)
            except OSError:
                pass

    syl.uploaded_file_name = orig_name
    syl.uploaded_file_path = stored_name
    syl.updated_at = lima_today_iso()
    syl.last_modified_label = format_lima_short_datetime_es()
    log_audit('UPLOAD', 'Syllabus', syl.id, f'Archivo de sílabo subido: {orig_name} ({len(file_bytes)} bytes)', actor=user)
    db.session.commit()
    return jsonify(serialize_database(user)), 200


@api_bp.get('/syllabi/<syllabus_id>/download')
@login_required
def download_syllabus_file(syllabus_id: str):
    user = get_current_user()
    syl = db.session.get(Syllabus, syllabus_id) or Syllabus.query.filter_by(section_id=syllabus_id).first()
    if not syl or not syl.uploaded_file_path:
        return jsonify({'error': 'Este sílabo no tiene un archivo adjunto almacenado.'}), 404

    sec = db.session.get(CourseSection, syl.section_id)
    if user.role == 'docente':
        owner_err = _require_section_owner(user, sec)
        if owner_err:
            return owner_err
    elif user.role == 'estudiante':
        student = Student.query.filter(
            Student.is_active.is_(True),
            db.or_(Student.user_id == user.id, db.func.lower(Student.email) == user.email.lower()),
        ).first()
        enrolled = (
            Enrollment.query.filter_by(section_id=syl.section_id, student_id=student.id, is_active=True).first()
            if student
            else None
        )
        if not enrolled or syl.status != 'Aprobado':
            return jsonify({'error': 'No tienes permisos para descargar este sílabo.'}), 403
    elif user.role not in ('admin', 'director'):
        return jsonify({'error': 'No tienes permisos para descargar este sílabo.'}), 403

    uploads_dir = os.path.join(current_app.instance_path, 'uploads')
    safe_stored = os.path.basename(syl.uploaded_file_path)
    if not os.path.isfile(os.path.join(uploads_dir, safe_stored)):
        return jsonify({'error': 'El archivo físico no se encuentra disponible en el servidor.'}), 404
    return send_from_directory(
        uploads_dir,
        safe_stored,
        as_attachment=True,
        download_name=syl.uploaded_file_name or safe_stored,
    )


# --- Asistencia ---
@api_bp.put('/attendance')
@role_required('docente')
def save_attendance():
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    section_id = data.get('sectionId')
    date_val = (data.get('date') or '').strip()
    entries = data.get('entries') or {}
    is_confirmed = bool(data.get('isConfirmed', True))

    sec = db.session.get(CourseSection, section_id)
    owner_err = _require_section_owner(user, sec)
    if owner_err:
        return owner_err
    date_val, err = _parse_iso_date(date_val, 'fecha de asistencia')
    if err:
        return jsonify({'error': err}), 400
    if not isinstance(entries, dict):
        return jsonify({'error': 'Formato de registros de asistencia inválido.'}), 400

    enrolled_ids = {
        enr.student_id
        for enr in Enrollment.query.filter_by(section_id=sec.id, is_active=True).all()
    }
    for student_id, entry in entries.items():
        if student_id not in enrolled_ids:
            return jsonify({'error': f'El estudiante {student_id} no está matriculado en esta sección.'}), 400
        if not isinstance(entry, dict):
            return jsonify({'error': 'Detalle de asistencia inválido.'}), 400
        status_val = entry.get('status', 'Presente')
        if status_val not in ('Presente', 'Tardanza', 'Falta', 'Justificado'):
            return jsonify({'error': f'Estado de asistencia inválido: {status_val}'}), 400

    att_ses = AttendanceSession.query.filter_by(section_id=sec.id, date=date_val).first()
    if not att_ses:
        att_ses = AttendanceSession(
            id=f'att-{uuid.uuid4().hex[:8]}',
            section_id=sec.id,
            date=date_val,
            saved_at=format_lima_short_datetime_es(),
            is_confirmed=is_confirmed,
        )
        db.session.add(att_ses)
        db.session.flush()
    else:
        att_ses.saved_at = format_lima_short_datetime_es()
        att_ses.is_confirmed = is_confirmed

    for student_id, entry in entries.items():
        status_val = entry.get('status', 'Presente')
        det = AttendanceDetail.query.filter_by(attendance_session_id=att_ses.id, student_id=student_id).first()
        if not det:
            det = AttendanceDetail(
                id=f'atd-{uuid.uuid4().hex[:8]}',
                attendance_session_id=att_ses.id,
                student_id=student_id,
            )
            db.session.add(det)
        det.status = status_val
        det.entry_time = entry.get('entryTime', '—')
        det.observation = entry.get('observation', '')

    log_audit('UPDATE', 'AttendanceSession', att_ses.id, f'Registro de asistencia {sec.subject.name} ({date_val})', actor=user)
    db.session.commit()
    return jsonify(serialize_database(user))


# --- Evaluaciones y Notas ---
@api_bp.post('/evaluations')
@role_required('docente')
def create_evaluation():
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    section_id = data.get('sectionId')
    name = (data.get('name') or '').strip()
    activity_type = data.get('type') or 'Práctica'
    unit = (data.get('unit') or 'Unidad I').strip()
    scheduled_date = (data.get('scheduledDate') or '').strip()
    sec = db.session.get(CourseSection, section_id)
    owner_err = _require_section_owner(user, sec)
    if owner_err:
        return owner_err
    act = Act.query.filter_by(section_id=sec.id).first()
    if act and act.status == 'Cerrada':
        return jsonify({'error': 'El acta del curso está cerrada; no se pueden programar nuevas evaluaciones.'}), 400
    if activity_type not in VALID_EVAL_TYPES:
        return jsonify({'error': 'Tipo de evaluación inválido. Usa Práctica, Trabajo o Examen.'}), 400
    scheduled_date, err = _parse_iso_date(scheduled_date, 'fecha programada')
    if err:
        return jsonify({'error': err}), 400
    weight, err = _parse_int(data.get('weight'), 'porcentaje', min_val=1, max_val=100)
    if err:
        return jsonify({'error': err}), 400
    if not name:
        return jsonify({'error': 'Completa nombre, fecha y porcentaje válido (1–100%).'}), 400

    ev = Evaluation(
        id=f'ev-{uuid.uuid4().hex[:8]}',
        section_id=sec.id,
        name=name,
        activity_type=activity_type,
        unit=unit,
        scheduled_date=scheduled_date,
        weight=weight,
        status='Programada',
        is_active=True,
    )
    db.session.add(ev)
    log_audit('CREATE', 'Evaluation', ev.id, f'Programación de {activity_type}: {name} ({weight}%) en {sec.subject.name}', actor=user)
    db.session.commit()
    return jsonify(serialize_database(user)), 201


@api_bp.patch('/evaluations/<eval_id>')
@role_required('docente')
def update_evaluation(eval_id: str):
    user = get_current_user()
    ev = db.session.get(Evaluation, eval_id)
    if not ev or not ev.is_active:
        return jsonify({'error': 'Evaluación no encontrada.'}), 404
    sec = db.session.get(CourseSection, ev.section_id)
    owner_err = _require_section_owner(user, sec)
    if owner_err:
        return owner_err
    act = Act.query.filter_by(section_id=sec.id).first()
    if act and act.status == 'Cerrada':
        return jsonify({'error': 'El acta del curso está cerrada; no se pueden modificar evaluaciones.'}), 400

    data = request.get_json(silent=True) or {}
    if 'name' in data:
        name = (data.get('name') or '').strip()
        if not name:
            return jsonify({'error': 'El nombre de la evaluación es obligatorio.'}), 400
        ev.name = name
    if 'type' in data:
        if data['type'] not in VALID_EVAL_TYPES:
            return jsonify({'error': 'Tipo de evaluación inválido.'}), 400
        ev.activity_type = data['type']
    if 'unit' in data:
        ev.unit = (data.get('unit') or '').strip() or ev.unit
    if 'scheduledDate' in data:
        sd, err = _parse_iso_date((data.get('scheduledDate') or '').strip(), 'fecha programada')
        if err:
            return jsonify({'error': err}), 400
        ev.scheduled_date = sd
    if 'weight' in data:
        w, err = _parse_int(data.get('weight'), 'porcentaje', min_val=1, max_val=100)
        if err:
            return jsonify({'error': err}), 400
        ev.weight = w

    log_audit('UPDATE', 'Evaluation', ev.id, f'Edición de evaluación {ev.name} ({ev.weight}%)', actor=user)
    db.session.commit()
    return jsonify(serialize_database(user))


@api_bp.delete('/evaluations/<eval_id>')
@role_required('docente')
def delete_evaluation(eval_id: str):
    user = get_current_user()
    ev = db.session.get(Evaluation, eval_id)
    if not ev or not ev.is_active:
        return jsonify({'error': 'Evaluación no encontrada.'}), 404
    sec = db.session.get(CourseSection, ev.section_id)
    owner_err = _require_section_owner(user, sec)
    if owner_err:
        return owner_err
    act = Act.query.filter_by(section_id=sec.id).first()
    if act and act.status == 'Cerrada':
        return jsonify({'error': 'El acta del curso está cerrada; no se pueden eliminar evaluaciones.'}), 400

    ev.is_active = False
    log_audit('SOFT_DELETE', 'Evaluation', ev.id, f'Eliminación lógica de evaluación {ev.name}', actor=user)
    db.session.commit()
    return jsonify(serialize_database(user))


# --- CRUDs complementarios Admin (P2-7) ---
@api_bp.patch('/subjects/<subject_id>')
@role_required('admin')
def update_subject(subject_id: str):
    user = get_current_user()
    sub = db.session.get(Subject, subject_id)
    if not sub or not sub.is_active:
        return jsonify({'error': 'Asignatura no encontrada.'}), 404
    data = request.get_json(silent=True) or {}
    if 'name' in data:
        name = (data.get('name') or '').strip()
        if not name:
            return jsonify({'error': 'El nombre de la asignatura es obligatorio.'}), 400
        sub.name = name
    if 'school' in data:
        sub.school = (data.get('school') or '').strip() or sub.school
    if 'semester' in data:
        sub.semester = (data.get('semester') or '').strip() or sub.semester
    if 'credits' in data:
        credits, err = _parse_int(data.get('credits'), 'créditos', min_val=1, max_val=12)
        if err:
            return jsonify({'error': err}), 400
        sub.credits = credits
    if 'weeklyHours' in data:
        wh, err = _parse_int(data.get('weeklyHours'), 'horas semanales', min_val=1, max_val=24)
        if err:
            return jsonify({'error': err}), 400
        if wh > sub.weekly_hours:
            delta = wh - sub.weekly_hours
            active_sections = CourseSection.query.filter_by(subject_id=sub.id, is_active=True, status='En curso').all()
            for sec in active_sections:
                teacher = db.session.get(Teacher, sec.teacher_id)
                if teacher:
                    assigned = _teacher_assigned_hours(teacher.id, sec.period_id)
                    if assigned + delta > teacher.max_weekly_hours:
                        return jsonify({
                            'error': (
                                f'Aumentar a {wh}h excedería el tope de {teacher.short_name} '
                                f'({assigned + delta}h/{teacher.max_weekly_hours}h).'
                            )
                        }), 400
        sub.weekly_hours = wh
        sub.theory_hours = max(1, wh // 2)
        sub.practice_hours = max(1, wh - sub.theory_hours)
    log_audit('UPDATE', 'Subject', sub.id, f'Actualización de asignatura {sub.code} - {sub.name}', actor=user)
    db.session.commit()
    return jsonify(serialize_database(user))


@api_bp.patch('/teachers/<teacher_id>')
@role_required('admin')
def update_teacher(teacher_id: str):
    user = get_current_user()
    t = db.session.get(Teacher, teacher_id)
    if not t or not t.is_active:
        return jsonify({'error': 'Docente no encontrado.'}), 404
    data = request.get_json(silent=True) or {}
    linked_user = db.session.get(User, t.user_id) if t.user_id else None

    if 'fullName' in data:
        fn = (data.get('fullName') or '').strip()
        if not fn:
            return jsonify({'error': 'El nombre completo del docente es obligatorio.'}), 400
        t.full_name = fn
        t.short_name = ' '.join(fn.split()[:3]) or fn[:80]
        if linked_user:
            linked_user.full_name = fn
    if 'email' in data:
        em = (data.get('email') or '').strip().lower()
        if not em or '@' not in em:
            return jsonify({'error': 'Correo institucional inválido.'}), 400
        conflict_teacher = Teacher.query.filter(
            db.func.lower(Teacher.email) == em,
            Teacher.id != t.id,
        ).first()
        conflict_user = User.query.filter(
            db.func.lower(User.email) == em,
            User.id != (t.user_id or ''),
        ).first()
        if conflict_teacher or conflict_user:
            return jsonify({'error': 'Ese correo institucional ya pertenece a otra cuenta.'}), 400
        t.email = em
        if linked_user:
            linked_user.email = em
    if 'school' in data:
        t.school = (data.get('school') or '').strip() or t.school
    if 'category' in data:
        cat = (data.get('category') or '').strip()
        if cat not in VALID_TEACHER_CATEGORIES:
            return jsonify({'error': 'Categoría docente inválida.'}), 400
        t.category = cat
    if 'laborCondition' in data:
        cond = (data.get('laborCondition') or '').strip()
        if cond not in VALID_LABOR_CONDITIONS:
            return jsonify({'error': 'Condición laboral inválida.'}), 400
        t.labor_condition = cond
    if 'academicDegree' in data:
        t.academic_degree = (data.get('academicDegree') or '').strip() or t.academic_degree
    if 'specialty' in data:
        t.specialty = (data.get('specialty') or '').strip() or t.specialty
    if 'maxWeeklyHours' in data:
        mh, err = _parse_int(data.get('maxWeeklyHours'), 'horas máximas', min_val=4, max_val=40)
        if err:
            return jsonify({'error': err}), 400
        active_period_ids = {
            sec.period_id
            for sec in CourseSection.query.filter_by(teacher_id=t.id, is_active=True, status='En curso').all()
        }
        for pid in active_period_ids:
            assigned = _teacher_assigned_hours(t.id, pid)
            if mh < assigned:
                return jsonify({
                    'error': f'No se puede reducir el tope a {mh}h porque el docente ya tiene {assigned}h activas asignadas.'
                }), 400
        t.max_weekly_hours = mh
    log_audit('UPDATE', 'Teacher', t.id, f'Actualización de docente {t.code} - {t.full_name}', actor=user)
    db.session.commit()
    return jsonify(serialize_database(user))


@api_bp.patch('/students/<student_id>')
@role_required('admin')
def update_student(student_id: str):
    user = get_current_user()
    st = db.session.get(Student, student_id)
    if not st or not st.is_active:
        return jsonify({'error': 'Estudiante no encontrado.'}), 404
    data = request.get_json(silent=True) or {}
    linked_user = db.session.get(User, st.user_id) if st.user_id else None

    if 'fullName' in data:
        fn = (data.get('fullName') or '').strip()
        if not fn:
            return jsonify({'error': 'El nombre completo es obligatorio.'}), 400
        st.full_name = fn
        if linked_user:
            linked_user.full_name = fn
    if 'email' in data:
        em = (data.get('email') or '').strip().lower()
        if not em or '@' not in em:
            return jsonify({'error': 'Correo institucional inválido.'}), 400
        conflict_student = Student.query.filter(
            db.func.lower(Student.email) == em,
            Student.id != st.id,
        ).first()
        conflict_user = User.query.filter(
            db.func.lower(User.email) == em,
            User.id != (st.user_id or ''),
        ).first()
        if conflict_student or conflict_user:
            return jsonify({'error': 'Ese correo institucional ya pertenece a otra cuenta.'}), 400
        st.email = em
        if linked_user:
            linked_user.email = em
    if 'school' in data:
        st.school = (data.get('school') or '').strip() or st.school
    if 'semester' in data:
        st.semester = (data.get('semester') or '').strip() or st.semester
    log_audit('UPDATE', 'Student', st.id, f'Actualización de estudiante {st.code} - {st.full_name}', actor=user)
    db.session.commit()
    return jsonify(serialize_database(user))


@api_bp.delete('/careers/<path:career_name>')
@role_required('admin')
def delete_career(career_name: str):
    user = get_current_user()
    target = (career_name or '').strip()
    career = Career.query.filter(db.func.lower(Career.name) == target.lower(), Career.is_active.is_(True)).first()
    if not career:
        return jsonify({'error': 'Carrera no encontrada.'}), 404
    in_use = (
        Subject.query.filter_by(school=career.name, is_active=True).first()
        or Teacher.query.filter_by(school=career.name, is_active=True).first()
        or Student.query.filter_by(school=career.name, is_active=True).first()
    )
    if in_use:
        return jsonify({'error': 'No se puede dar de baja una carrera con asignaturas, docentes o estudiantes activos.'}), 400
    career.is_active = False
    log_audit('SOFT_DELETE', 'Career', career.id, f'Baja lógica de carrera {career.name}', actor=user)
    db.session.commit()
    return jsonify(serialize_database(user))


@api_bp.put('/evaluations/weights')
@role_required('docente')
def update_evaluation_weights():
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    section_id = data.get('sectionId')
    weights = data.get('weights') or {}

    sec = db.session.get(CourseSection, section_id)
    owner_err = _require_section_owner(user, sec)
    if owner_err:
        return owner_err
    if not isinstance(weights, dict):
        return jsonify({'error': 'Formato de ponderaciones inválido.'}), 400

    act = Act.query.filter_by(section_id=section_id).first()
    if act and act.status == 'Cerrada':
        return jsonify({'error': 'El acta del curso está cerrada; no se pueden modificar ponderaciones.'}), 400

    evals = Evaluation.query.filter_by(section_id=section_id, is_active=True).all()
    for ev in evals:
        if ev.id in weights:
            w, err = _parse_int(weights[ev.id], f'ponderación de {ev.name}', min_val=1, max_val=100)
            if err:
                return jsonify({'error': 'Cada ponderación debe ser un número entero entre 1% y 100%.'}), 400
            ev.weight = w

    log_audit('UPDATE', 'Evaluation', section_id, 'Actualización de ponderaciones de evaluación', actor=user)
    db.session.commit()
    return jsonify(serialize_database(user))


@api_bp.put('/grades/<section_id>')
@role_required('docente')
def save_grades(section_id: str):
    user = get_current_user()
    sec = db.session.get(CourseSection, section_id)
    owner_err = _require_section_owner(user, sec)
    if owner_err:
        return owner_err
    act = Act.query.filter_by(section_id=section_id).first()
    if act and act.status == 'Cerrada':
        return jsonify({'error': 'Acta cerrada: las calificaciones no pueden editarse sin autorización.'}), 400

    data = request.get_json(silent=True) or {}
    scores = data.get('scores') or {}  # studentId -> evalId -> number|""
    if not isinstance(scores, dict):
        return jsonify({'error': 'Formato de calificaciones inválido.'}), 400

    valid_eval_ids = {
        ev.id for ev in Evaluation.query.filter_by(section_id=section_id, is_active=True).all()
    }
    enrolled_student_ids = {
        enr.student_id for enr in Enrollment.query.filter_by(section_id=section_id, is_active=True).all()
    }

    for student_id, eval_map in scores.items():
        if student_id not in enrolled_student_ids:
            return jsonify({'error': f'El estudiante {student_id} no está matriculado en esta sección.'}), 400
        if not isinstance(eval_map, dict):
            return jsonify({'error': 'Mapa de calificaciones por estudiante inválido.'}), 400
        for eval_id, raw_val in eval_map.items():
            if eval_id not in valid_eval_ids:
                return jsonify({'error': f'La evaluación {eval_id} no pertenece a esta sección.'}), 400
            val = None
            if raw_val != '' and raw_val is not None:
                val, err = _parse_finite_float(raw_val, 'nota', min_val=0.0, max_val=20.0)
                if err:
                    return jsonify({'error': 'Todas las notas deben ser números válidos en el rango de 0 a 20.'}), 400
            rec = GradeRecord.query.filter_by(evaluation_id=eval_id, student_id=student_id).first()
            if not rec:
                rec = GradeRecord(id=f'grd-{uuid.uuid4().hex[:8]}', evaluation_id=eval_id, student_id=student_id)
                db.session.add(rec)
            rec.score = val
            rec.updated_at = utc_now_iso()

    log_audit('UPDATE', 'GradeRecord', section_id, f'Guardado de notas en {sec.subject.name if sec.subject else section_id}', actor=user)
    db.session.commit()
    return jsonify(serialize_database(user))


@api_bp.post('/grades/<section_id>/publish')
@role_required('docente')
def publish_grades(section_id: str):
    user = get_current_user()
    sec = db.session.get(CourseSection, section_id)
    owner_err = _require_section_owner(user, sec)
    if owner_err:
        return owner_err
    act = Act.query.filter_by(section_id=section_id).first()
    if act and act.status == 'Cerrada':
        return jsonify({'error': 'El acta del curso está cerrada; no se puede volver a publicar calificaciones.'}), 400

    evals = Evaluation.query.filter_by(section_id=section_id, is_active=True).all()
    total_weight = sum(ev.weight for ev in evals)
    if total_weight != 100:
        return jsonify({'error': f'La suma de ponderaciones es {total_weight}%. Debe ser exactamente 100% para publicar.'}), 400

    meta = SectionGradeMeta.query.filter_by(section_id=section_id).first()
    if not meta:
        meta = SectionGradeMeta(id=f'gm-{uuid.uuid4().hex[:8]}', section_id=section_id)
        db.session.add(meta)
    meta.published = True
    meta.published_at = format_lima_date_es()

    for ev in evals:
        ev.status = 'Calificada'

    log_audit('PUBLISH', 'SectionGradeMeta', section_id, f'Publicación de calificaciones de {sec.subject.name if sec and sec.subject else section_id}', actor=user)
    db.session.commit()
    return jsonify(serialize_database(user))


# --- Actas ---
@api_bp.post('/acts/<act_id>/confirm')
@role_required('docente')
def confirm_act(act_id: str):
    user = get_current_user()
    act = db.session.get(Act, act_id)
    if not act:
        return jsonify({'error': 'Acta no encontrada.'}), 404
    sec = db.session.get(CourseSection, act.section_id)
    owner_err = _require_section_owner(user, sec)
    if owner_err:
        return owner_err
    if act.status == 'Cerrada':
        return jsonify({'error': 'El acta ya se encuentra cerrada.'}), 400
    act.status = 'Lista para cierre'
    act.generated_date = format_lima_date_es()
    log_audit('UPDATE', 'Act', act.id, 'Conformidad previa de acta para cierre', actor=user)
    db.session.commit()
    return jsonify(serialize_database(user))


@api_bp.post('/acts/<act_id>/request-correction')
@role_required('docente')
def request_act_correction(act_id: str):
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    note = (data.get('note') or 'Solicitud de revisión/rectificación enviada por el docente.').strip()
    act = db.session.get(Act, act_id)
    if not act:
        return jsonify({'error': 'Acta no encontrada.'}), 404
    sec = db.session.get(CourseSection, act.section_id)
    owner_err = _require_section_owner(user, sec)
    if owner_err:
        return owner_err
    if act.status == 'Cerrada':
        return jsonify({'error': 'El acta ya está cerrada; solicite autorización administrativa.'}), 400
    act.status = 'Observada'
    act.observation_note = note
    log_audit('UPDATE', 'Act', act.id, f'Solicitud de corrección de acta: {note}', actor=user)
    db.session.commit()
    return jsonify(serialize_database(user))


@api_bp.post('/acts/<act_id>/close')
@role_required('docente')
def close_act(act_id: str):
    user = get_current_user()
    act = db.session.get(Act, act_id)
    if not act:
        return jsonify({'error': 'Acta no encontrada.'}), 404
    sec = db.session.get(CourseSection, act.section_id)
    owner_err = _require_section_owner(user, sec)
    if owner_err:
        return owner_err
    if act.status == 'Cerrada':
        return jsonify({'error': 'El acta ya fue cerrada.'}), 400
    if act.status != 'Lista para cierre':
        return jsonify({
            'error': 'El acta debe estar en estado "Lista para cierre" antes de firmar y cerrar. Confírmala primero o subsana las observaciones.'
        }), 400

    evals = Evaluation.query.filter_by(section_id=act.section_id, is_active=True).all()
    if not evals:
        return jsonify({'error': 'No se puede cerrar el acta sin evaluaciones registradas.'}), 400
    total_weight = sum(ev.weight for ev in evals)
    if total_weight != 100:
        return jsonify({
            'error': f'La suma de ponderaciones es {total_weight}%. Debe ser exactamente 100% para cerrar el acta.'
        }), 400

    enrolls = Enrollment.query.filter_by(section_id=act.section_id, is_active=True).all()
    if enrolls:
        eval_ids = [ev.id for ev in evals]
        existing_grades = GradeRecord.query.filter(GradeRecord.evaluation_id.in_(eval_ids)).all()
        grade_map = {(g.evaluation_id, g.student_id): g.score for g in existing_grades}
        missing = 0
        for enr in enrolls:
            for ev in evals:
                if grade_map.get((ev.id, enr.student_id)) is None:
                    missing += 1
        if missing > 0:
            return jsonify({
                'error': f'Existen {missing} calificaciones pendientes de registro. Completa todas las notas antes de cerrar el acta.'
            }), 400

    act.status = 'Cerrada'
    act.generated_date = format_lima_date_es()
    act.signed_by = user.full_name
    act.signed_at = format_lima_timestamp()
    act.verification_code = f'UNAJ-{uuid.uuid4().hex[:8].upper()}'

    meta = SectionGradeMeta.query.filter_by(section_id=act.section_id).first()
    if not meta:
        meta = SectionGradeMeta(id=f'gm-{uuid.uuid4().hex[:8]}', section_id=act.section_id)
        db.session.add(meta)
    meta.published = True
    meta.published_at = act.generated_date

    log_audit('CLOSE_ACT', 'Act', act.id, f'Cierre y firma digital de acta (código {act.verification_code})', actor=user)
    db.session.commit()
    return jsonify(serialize_database(user))


@api_bp.patch('/acts/<act_id>/review')
@role_required('director', 'admin')
def director_review_act(act_id: str):
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    status_val = data.get('status')
    note = (data.get('note') or '').strip()
    if status_val not in ('Lista para cierre', 'Observada'):
        return jsonify({'error': 'Estado de revisión inválido.'}), 400
    act = db.session.get(Act, act_id)
    if not act:
        return jsonify({'error': 'Acta no encontrada.'}), 404
    if act.status == 'Cerrada':
        return jsonify({'error': 'El acta ya está cerrada.'}), 400
    act.status = status_val
    act.observation_note = note if status_val == 'Observada' else None
    log_audit('UPDATE', 'Act', act.id, f'Revisión directiva de acta: {status_val}', actor=user)
    db.session.commit()
    return jsonify(serialize_database(user))


# --- Notificaciones y Soporte ---
@api_bp.post('/notifications/<notification_id>/read')
@login_required
def read_notification(notification_id: str):
    user = get_current_user()
    notif = db.session.get(Notification, notification_id)
    if not notif:
        return jsonify({'error': 'Notificación no encontrada.'}), 404
    if notif.user_role != user.role:
        return jsonify({'error': 'No tienes permisos para modificar notificaciones de otro rol.'}), 403
    notif.read = True
    db.session.commit()
    return jsonify(serialize_database(user))


@api_bp.post('/notifications/read-all')
@login_required
def read_all_notifications():
    user = get_current_user()
    Notification.query.filter_by(user_role=user.role).update({'read': True})
    db.session.commit()
    return jsonify(serialize_database(user))


@api_bp.post('/support')
@login_required
def create_support_ticket():
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    subject = (data.get('subject') or '').strip()
    category = (data.get('category') or 'General').strip()
    description = (data.get('description') or '').strip()
    if not subject or not description:
        return jsonify({'error': 'Completa asunto y descripción del reporte.'}), 400

    ticket = SupportTicket(
        id=f'tck-{uuid.uuid4().hex[:8]}',
        user_id=user.id,
        subject=subject,
        category=category,
        description=description,
        created_at=format_lima_short_datetime_es(),
    )
    db.session.add(ticket)
    log_audit('CREATE', 'SupportTicket', ticket.id, f'Ticket de soporte: {subject}', actor=user)
    db.session.commit()
    return jsonify(serialize_database(user)), 201


# --- Sincronización ligera (P2-5) ---
@api_bp.get('/sync/version')
@login_required
def sync_version():
    latest_audit = (
        db.session.query(AuditLog.id, AuditLog.created_at)
        .order_by(AuditLog.created_at.desc())
        .first()
    )
    latest_grade = db.session.query(db.func.max(GradeRecord.updated_at)).scalar() or ''
    return jsonify({
        'version': f'{latest_audit[0]}:{latest_audit[1]}' if latest_audit else 'init',
        'gradeUpdatedAt': latest_grade,
    })


# --- Reportes (Vista previa + Exportación real PDF y Excel) ---
@api_bp.get('/reports/preview')
@role_required('docente', 'director', 'admin')
def report_preview():
    user = get_current_user()
    report_type = request.args.get('type', 'avance_silabico')
    period = request.args.get('period') or get_active_period_code()
    section_id = request.args.get('sectionId', '')
    school = request.args.get('school', '')
    date_from = request.args.get('dateFrom', '')
    date_to = request.args.get('dateTo', '')
    teacher_scope: str | None = (request.args.get('teacherId') or '').strip() or None
    if user.role == 'docente':
        teacher = _get_teacher_for_user(user)
        teacher_scope = teacher.id if teacher else '__none__'

    title, headers, rows = build_report_data(
        report_type, period, section_id, school, date_from, date_to, teacher_id=teacher_scope
    )
    return jsonify({'title': title, 'headers': headers, 'rows': rows})


@api_bp.get('/reports/export')
@role_required('docente', 'director', 'admin')
def report_export():
    user = get_current_user()
    report_type = request.args.get('type', 'avance_silabico')
    fmt = request.args.get('format', 'pdf').lower()
    if fmt not in ('pdf', 'xlsx'):
        return jsonify({'error': 'Formato de exportación inválido. Usa pdf o xlsx.'}), 400
    period = request.args.get('period') or get_active_period_code()
    section_id = request.args.get('sectionId', '')
    school = request.args.get('school', '')
    date_from = request.args.get('dateFrom', '')
    date_to = request.args.get('dateTo', '')
    teacher_scope: str | None = (request.args.get('teacherId') or '').strip() or None
    if user.role == 'docente':
        teacher = _get_teacher_for_user(user)
        teacher_scope = teacher.id if teacher else '__none__'

    title, headers, rows = build_report_data(
        report_type, period, section_id, school, date_from, date_to, teacher_id=teacher_scope
    )
    log_audit('EXPORT', 'Report', report_type, f'Descarga de {title} en formato {fmt.upper()} (Periodo {period})', actor=user)
    db.session.commit()

    safe_name = re.sub(r'[^A-Za-z0-9_-]+', '_', f'SIGAD_UNAJ_{report_type}_{period}').strip('_') or 'SIGAD_UNAJ_reporte'
    if fmt == 'xlsx':
        content = export_report_xlsx(title, headers, rows, period, user.full_name)
        return Response(
            content,
            mimetype='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            headers={'Content-Disposition': f'attachment; filename="{safe_name}.xlsx"'},
        )

    content = export_report_pdf(title, headers, rows, period, user.full_name)
    return Response(
        content,
        mimetype='application/pdf',
        headers={'Content-Disposition': f'attachment; filename="{safe_name}.pdf"'},
    )


@api_bp.get('/student/boleta/pdf')
@role_required('estudiante')
def student_boleta_pdf():
    user = get_current_user()
    student = Student.query.filter(
        Student.is_active.is_(True),
        db.or_(Student.user_id == user.id, db.func.lower(Student.email) == user.email.lower()),
    ).first()
    if not student:
        return jsonify({'error': 'Perfil de estudiante no encontrado.'}), 404

    period = request.args.get('period') or get_active_period_code()
    title, headers, rows = build_student_boleta_data(student, period)
    log_audit('EXPORT', 'StudentBoleta', student.id, f'Descarga de boleta PDF del periodo {period}', actor=user)
    db.session.commit()

    safe_name = re.sub(r'[^A-Za-z0-9_-]+', '_', f'SIGAD_UNAJ_Boleta_{student.code}_{period}').strip('_') or 'SIGAD_Boleta'
    content = export_report_pdf(title, headers, rows, period, student.full_name)
    return Response(
        content,
        mimetype='application/pdf',
        headers={'Content-Disposition': f'attachment; filename="{safe_name}.pdf"'},
    )
