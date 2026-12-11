import json
import uuid
from datetime import datetime
from flask import Blueprint, Response, jsonify, request, session

from .extensions import db
from .models import (
    AcademicPeriod,
    Act,
    AttendanceDetail,
    AttendanceSession,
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
from .reports_service import build_report_data, export_report_pdf, export_report_xlsx
from .security import (
    get_current_user,
    hash_password,
    log_audit,
    login_required,
    role_required,
    verify_password,
)
from .serializer import get_active_period_code, serialize_database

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


def _schedule_conflict(blocks: list[dict], period_id: str, teacher_id: str, room: str, exclude_section_id: str | None = None) -> str | None:
    sections = CourseSection.query.filter_by(period_id=period_id, is_active=True).all()
    for block in blocks:
        day = int(block.get('dayIndex', -1))
        start = float(block.get('startHour', 0))
        end = start + float(block.get('durationHours', 0))
        for existing in sections:
            if exclude_section_id and existing.id == exclude_section_id:
                continue
            if existing.teacher_id != teacher_id and existing.room.strip().casefold() != room.strip().casefold():
                continue
            try:
                existing_blocks = json.loads(existing.schedule_blocks_json or '[]')
            except (TypeError, json.JSONDecodeError):
                existing_blocks = []
            for other in existing_blocks:
                other_start = float(other.get('startHour', 0))
                other_end = other_start + float(other.get('durationHours', 0))
                if int(other.get('dayIndex', -2)) == day and start < other_end and other_start < end:
                    reason = 'docente' if existing.teacher_id == teacher_id else 'aula'
                    return f'Conflicto de horario: el {block.get("dayName", "día seleccionado")} ese bloque ya está ocupado por el mismo {reason}.'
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
    teacher_id = data.get('teacherId') or 'doc-1'
    email = (data.get('email') or '').strip()
    phone = (data.get('phone') or '').strip()

    teacher = db.session.get(Teacher, teacher_id)
    if not teacher or not teacher.is_active:
        return jsonify({'error': 'Docente no encontrado.'}), 404
    if not email or '@' not in email:
        return jsonify({'error': 'Ingresa un correo institucional válido.'}), 400

    teacher.email = email
    teacher.phone = phone
    if teacher.user_id:
        linked_user = db.session.get(User, teacher.user_id)
        if linked_user:
            linked_user.email = email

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

    if not code or not name or not start_date or not end_date:
        return jsonify({'error': 'Completa todos los campos del periodo académico.'}), 400
    if AcademicPeriod.query.filter_by(code=code).first():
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
    credits = int(data.get('credits') or 3)
    weekly_hours = int(data.get('weeklyHours') or 4)

    if not code or not name or credits <= 0 or weekly_hours <= 0:
        return jsonify({'error': 'Datos de asignatura inválidos.'}), 400
    if Subject.query.filter_by(code=code).first():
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
    max_weekly_hours = int(data.get('maxWeeklyHours') or 16)

    if not code or not full_name or '@' not in email:
        return jsonify({'error': 'Completa código, nombre y correo institucional del docente.'}), 400
    if max_weekly_hours < 4 or max_weekly_hours > 40:
        return jsonify({'error': 'Las horas máximas semanales deben estar entre 4 y 40.'}), 400
    if Teacher.query.filter(db.or_(Teacher.code == code, Teacher.email == email)).first():
        return jsonify({'error': 'El código o correo docente ya se encuentra registrado.'}), 400

    teacher_user = User(
        id=f'usr-{uuid.uuid4().hex[:8]}',
        username=code,
        email=email,
        password_hash=hash_password('Docente2026!'),
        role='docente',
        full_name=full_name,
        is_active=True,
    )
    db.session.add(teacher_user)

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
    teacher.is_active = False
    teacher.account_status = 'Suspendida'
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

    if not code or not full_name or '@' not in email:
        return jsonify({'error': 'Completa código, apellidos/nombres y correo del estudiante.'}), 400
    if Student.query.filter(db.or_(Student.code == code, Student.email == email)).first():
        return jsonify({'error': 'El código o correo del estudiante ya está registrado.'}), 400

    st_user = User(
        id=f'usr-{uuid.uuid4().hex[:8]}',
        username=code,
        email=email,
        password_hash=hash_password('Estudiante2026!'),
        role='estudiante',
        full_name=full_name,
        is_active=True,
    )
    db.session.add(st_user)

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
    max_capacity = int(data.get('maxCapacity') or 35)

    period = AcademicPeriod.query.filter_by(code=period_code, is_active=True).first()
    subject = db.session.get(Subject, subject_id)
    teacher = db.session.get(Teacher, teacher_id)
    if not period or not subject or not teacher:
        return jsonify({'error': 'Periodo, asignatura o docente inválido.'}), 400

    if not schedule_blocks:
        remaining_hours = subject.weekly_hours
        schedule_blocks = []
        for day_index in (4, 0, 2, 1, 3, 5):
            if remaining_hours <= 0:
                break
            duration = min(2, remaining_hours)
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

    if CourseSection.query.filter_by(period_id=period.id, subject_id=subject.id, section_code=section_code, is_active=True).first():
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
    db.session.add(Syllabus(
        id=f'syl-{uuid.uuid4().hex[:8]}',
        section_id=sec.id,
        period_code=period.code,
        status='Borrador',
        updated_at=datetime.now().strftime('%Y-%m-%d'),
        last_modified_label='Recién creado',
        sections_json=json.dumps({'generalData': f'{subject.name} ({subject.code}) · Sección {section_code}'}),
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
    if not sec or not sec.is_active:
        return jsonify({'error': 'Curso/sección no encontrado.'}), 404

    syl = Syllabus.query.filter_by(section_id=sec.id).first()
    if not syl:
        syl = Syllabus(
            id=f'syl-{uuid.uuid4().hex[:8]}',
            section_id=sec.id,
            period_code=sec.period.code if sec.period else '2026-I',
            status='Borrador',
            updated_at=datetime.now().strftime('%Y-%m-%d'),
            last_modified_label='Hoy',
            sections_json='{}',
        )
        db.session.add(syl)

    syl.sections_json = json.dumps(sections_payload, ensure_ascii=False)
    if uploaded_file_name is not None:
        syl.uploaded_file_name = uploaded_file_name
    syl.updated_at = datetime.now().strftime('%Y-%m-%d')
    syl.last_modified_label = datetime.now().strftime('%d %b, %I:%M %p')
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

    syl.status = decision
    syl.observations = observations if decision == 'Observado' else None
    syl.last_modified_label = datetime.now().strftime('%d %b, %I:%M %p')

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
    progress_percent = int(data.get('progressPercent') or 0)
    observations = (data.get('observations') or '').strip()

    sec = db.session.get(CourseSection, section_id)
    if not sec or not sec.is_active:
        return jsonify({'error': 'Sección no encontrada.'}), 404
    if not date_val or not topic:
        return jsonify({'error': 'La fecha y el tema desarrollado son obligatorios.'}), 400
    if progress_percent < 0 or progress_percent > 100:
        return jsonify({'error': 'El porcentaje de avance debe estar entre 0 y 100.'}), 400

    existing_count = ClassSession.query.filter_by(section_id=sec.id, is_active=True).count()
    next_num = int(data.get('sessionNumber') or (existing_count + 1))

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
    if not sec or not sec.is_active or not date_val:
        return jsonify({'error': 'Selecciona curso y fecha válidos.'}), 400

    att_ses = AttendanceSession.query.filter_by(section_id=sec.id, date=date_val).first()
    if not att_ses:
        att_ses = AttendanceSession(
            id=f'att-{uuid.uuid4().hex[:8]}',
            section_id=sec.id,
            date=date_val,
            saved_at=datetime.now().strftime('%d %b, %I:%M %p'),
            is_confirmed=is_confirmed,
        )
        db.session.add(att_ses)
        db.session.flush()
    else:
        att_ses.saved_at = datetime.now().strftime('%d %b, %I:%M %p')
        att_ses.is_confirmed = is_confirmed

    for student_id, entry in entries.items():
        status_val = entry.get('status', 'Presente')
        if status_val not in ('Presente', 'Tardanza', 'Falta', 'Justificado'):
            return jsonify({'error': f'Estado de asistencia inválido: {status_val}'}), 400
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
    weight = int(data.get('weight') or 0)

    sec = db.session.get(CourseSection, section_id)
    if not sec or not sec.is_active:
        return jsonify({'error': 'Sección no encontrada.'}), 404
    if not name or not scheduled_date or weight <= 0 or weight > 100:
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


@api_bp.put('/evaluations/weights')
@role_required('docente')
def update_evaluation_weights():
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    section_id = data.get('sectionId')
    weights = data.get('weights') or {}

    act = Act.query.filter_by(section_id=section_id).first()
    if act and act.status == 'Cerrada':
        return jsonify({'error': 'El acta del curso está cerrada; no se pueden modificar ponderaciones.'}), 400

    evals = Evaluation.query.filter_by(section_id=section_id, is_active=True).all()
    for ev in evals:
        if ev.id in weights:
            w = int(weights[ev.id])
            if w <= 0 or w > 100:
                return jsonify({'error': 'Cada ponderación debe estar entre 1% y 100%.'}), 400
            ev.weight = w

    log_audit('UPDATE', 'Evaluation', section_id, 'Actualización de ponderaciones de evaluación', actor=user)
    db.session.commit()
    return jsonify(serialize_database(user))


@api_bp.put('/grades/<section_id>')
@role_required('docente')
def save_grades(section_id: str):
    user = get_current_user()
    act = Act.query.filter_by(section_id=section_id).first()
    if act and act.status == 'Cerrada':
        return jsonify({'error': 'Acta cerrada: las calificaciones no pueden editarse sin autorización.'}), 400

    data = request.get_json(silent=True) or {}
    scores = data.get('scores') or {}  # studentId -> evalId -> number|""

    for student_id, eval_map in scores.items():
        for eval_id, raw_val in eval_map.items():
            val = None
            if raw_val != '' and raw_val is not None:
                val = float(raw_val)
                if val < 0 or val > 20:
                    return jsonify({'error': 'Todas las notas deben estar en el rango de 0 a 20.'}), 400
            rec = GradeRecord.query.filter_by(evaluation_id=eval_id, student_id=student_id).first()
            if not rec:
                rec = GradeRecord(id=f'grd-{uuid.uuid4().hex[:8]}', evaluation_id=eval_id, student_id=student_id)
                db.session.add(rec)
            rec.score = val
            rec.updated_at = utc_now_iso()

    sec = db.session.get(CourseSection, section_id)
    log_audit('UPDATE', 'GradeRecord', section_id, f'Guardado de notas en {sec.subject.name if sec else section_id}', actor=user)
    db.session.commit()
    return jsonify(serialize_database(user))


@api_bp.post('/grades/<section_id>/publish')
@role_required('docente')
def publish_grades(section_id: str):
    user = get_current_user()
    evals = Evaluation.query.filter_by(section_id=section_id, is_active=True).all()
    total_weight = sum(ev.weight for ev in evals)
    if total_weight != 100:
        return jsonify({'error': f'La suma de ponderaciones es {total_weight}%. Debe ser exactamente 100% para publicar.'}), 400

    meta = SectionGradeMeta.query.filter_by(section_id=section_id).first()
    if not meta:
        meta = SectionGradeMeta(id=f'gm-{uuid.uuid4().hex[:8]}', section_id=section_id)
        db.session.add(meta)
    meta.published = True
    meta.published_at = datetime.now().strftime('%d %b, %Y')

    for ev in evals:
        ev.status = 'Calificada'

    sec = db.session.get(CourseSection, section_id)
    log_audit('PUBLISH', 'SectionGradeMeta', section_id, f'Publicación de calificaciones de {sec.subject.name if sec else section_id}', actor=user)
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
    if act.status == 'Cerrada':
        return jsonify({'error': 'El acta ya se encuentra cerrada.'}), 400
    act.status = 'Lista para cierre'
    act.generated_date = datetime.now().strftime('%d %b, %Y')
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
    if act.status == 'Cerrada':
        return jsonify({'error': 'El acta ya fue cerrada.'}), 400

    act.status = 'Cerrada'
    act.generated_date = datetime.now().strftime('%d %b, %Y')
    act.signed_by = user.full_name
    act.signed_at = datetime.now().strftime('%d/%m/%Y %H:%M')
    act.verification_code = f'UNAJ-{uuid.uuid4().hex[:8].upper()}'

    meta = SectionGradeMeta.query.filter_by(section_id=act.section_id).first()
    if meta:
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
    if notif:
        notif.read = True
        db.session.commit()
    return jsonify(serialize_database(user))


@api_bp.post('/notifications/read-all')
@login_required
def read_all_notifications():
    user = get_current_user()
    Notification.query.update({'read': True})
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
        created_at=datetime.now().strftime('%d %b, %I:%M %p'),
    )
    db.session.add(ticket)
    log_audit('CREATE', 'SupportTicket', ticket.id, f'Ticket de soporte: {subject}', actor=user)
    db.session.commit()
    return jsonify(serialize_database(user)), 201


# --- Reportes (Vista previa + Exportación real PDF y Excel) ---
@api_bp.get('/reports/preview')
@login_required
def report_preview():
    report_type = request.args.get('type', 'avance_silabico')
    period = request.args.get('period') or get_active_period_code()
    section_id = request.args.get('sectionId', '')
    school = request.args.get('school', '')
    date_from = request.args.get('dateFrom', '')
    date_to = request.args.get('dateTo', '')

    title, headers, rows = build_report_data(report_type, period, section_id, school, date_from, date_to)
    return jsonify({'title': title, 'headers': headers, 'rows': rows})


@api_bp.get('/reports/export')
@login_required
def report_export():
    user = get_current_user()
    report_type = request.args.get('type', 'avance_silabico')
    fmt = request.args.get('format', 'pdf').lower()
    period = request.args.get('period') or get_active_period_code()
    section_id = request.args.get('sectionId', '')
    school = request.args.get('school', '')
    date_from = request.args.get('dateFrom', '')
    date_to = request.args.get('dateTo', '')

    title, headers, rows = build_report_data(report_type, period, section_id, school, date_from, date_to)
    log_audit('EXPORT', 'Report', report_type, f'Descarga de {title} en formato {fmt.upper()} (Periodo {period})', actor=user)
    db.session.commit()

    safe_name = f'SIGAD_UNAJ_{report_type}_{period}'.replace(' ', '_')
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
