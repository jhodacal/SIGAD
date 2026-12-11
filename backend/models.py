from datetime import datetime, timezone
from .extensions import db


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M:%S UTC')


class User(db.Model):
    __tablename__ = 'users'

    id = db.Column(db.String(36), primary_key=True)
    username = db.Column(db.String(80), unique=True, nullable=False, index=True)
    email = db.Column(db.String(120), unique=True, nullable=False, index=True)
    password_hash = db.Column(db.String(256), nullable=False)
    role = db.Column(db.String(20), nullable=False)  # admin | director | docente | estudiante
    full_name = db.Column(db.String(140), nullable=False)
    is_active = db.Column(db.Boolean, nullable=False, default=True)
    created_at = db.Column(db.String(32), nullable=False, default=utc_now_iso)

    __table_args__ = (
        db.CheckConstraint("role IN ('admin', 'director', 'docente', 'estudiante')", name='ck_users_role'),
    )


class AcademicPeriod(db.Model):
    __tablename__ = 'academic_periods'

    id = db.Column(db.String(36), primary_key=True)
    code = db.Column(db.String(20), unique=True, nullable=False)
    name = db.Column(db.String(120), nullable=False)
    start_date = db.Column(db.String(20), nullable=False)
    end_date = db.Column(db.String(20), nullable=False)
    status = db.Column(db.String(20), nullable=False, default='Planificado')
    is_active = db.Column(db.Boolean, nullable=False, default=True)

    __table_args__ = (
        db.CheckConstraint("status IN ('Activo', 'Cerrado', 'Planificado')", name='ck_period_status'),
    )


class Career(db.Model):
    __tablename__ = 'careers'

    id = db.Column(db.String(36), primary_key=True)
    name = db.Column(db.String(140), unique=True, nullable=False)
    faculty = db.Column(db.String(120), nullable=False, default='Ingenierías')
    is_active = db.Column(db.Boolean, nullable=False, default=True)


class Subject(db.Model):
    __tablename__ = 'subjects'

    id = db.Column(db.String(36), primary_key=True)
    code = db.Column(db.String(20), unique=True, nullable=False)
    name = db.Column(db.String(140), nullable=False)
    school = db.Column(db.String(120), nullable=False)
    faculty = db.Column(db.String(120), nullable=False, default='Ingenierías')
    semester = db.Column(db.String(10), nullable=False)
    credits = db.Column(db.Integer, nullable=False)
    weekly_hours = db.Column(db.Integer, nullable=False)
    theory_hours = db.Column(db.Integer, nullable=False, default=2)
    practice_hours = db.Column(db.Integer, nullable=False, default=2)
    status = db.Column(db.String(20), nullable=False, default='Activo')
    is_active = db.Column(db.Boolean, nullable=False, default=True)

    __table_args__ = (
        db.CheckConstraint('credits > 0 AND weekly_hours > 0', name='ck_subject_hours'),
    )


class Teacher(db.Model):
    __tablename__ = 'teachers'

    id = db.Column(db.String(36), primary_key=True)
    user_id = db.Column(db.String(36), db.ForeignKey('users.id', ondelete='SET NULL'), nullable=True, index=True)
    code = db.Column(db.String(20), unique=True, nullable=False)
    full_name = db.Column(db.String(140), nullable=False)
    short_name = db.Column(db.String(80), nullable=False)
    email = db.Column(db.String(120), unique=True, nullable=False)
    phone = db.Column(db.String(40), nullable=False, default='')
    school = db.Column(db.String(120), nullable=False)
    faculty = db.Column(db.String(120), nullable=False, default='Ingenierías')
    category = db.Column(db.String(30), nullable=False)
    labor_condition = db.Column(db.String(30), nullable=False)
    academic_degree = db.Column(db.String(120), nullable=False)
    specialty = db.Column(db.String(140), nullable=False)
    max_weekly_hours = db.Column(db.Integer, nullable=False, default=20)
    account_status = db.Column(db.String(20), nullable=False, default='Activa')
    is_active = db.Column(db.Boolean, nullable=False, default=True)

    user = db.relationship('User', lazy='select')

    __table_args__ = (
        db.CheckConstraint('max_weekly_hours >= 4 AND max_weekly_hours <= 40', name='ck_teacher_max_hours'),
    )


class Student(db.Model):
    __tablename__ = 'students'

    id = db.Column(db.String(36), primary_key=True)
    user_id = db.Column(db.String(36), db.ForeignKey('users.id', ondelete='SET NULL'), nullable=True, index=True)
    code = db.Column(db.String(20), unique=True, nullable=False)
    full_name = db.Column(db.String(140), nullable=False)
    email = db.Column(db.String(120), unique=True, nullable=False)
    school = db.Column(db.String(120), nullable=False)
    semester = db.Column(db.String(10), nullable=False)
    status = db.Column(db.String(20), nullable=False, default='Activo')
    is_active = db.Column(db.Boolean, nullable=False, default=True)

    user = db.relationship('User', lazy='select')


class CourseSection(db.Model):
    __tablename__ = 'course_sections'

    id = db.Column(db.String(36), primary_key=True)
    period_id = db.Column(db.String(36), db.ForeignKey('academic_periods.id'), nullable=False, index=True)
    subject_id = db.Column(db.String(36), db.ForeignKey('subjects.id'), nullable=False, index=True)
    teacher_id = db.Column(db.String(36), db.ForeignKey('teachers.id'), nullable=False, index=True)
    section_code = db.Column(db.String(10), nullable=False)
    room = db.Column(db.String(60), nullable=False)
    schedule_text = db.Column(db.String(120), nullable=False)
    schedule_blocks_json = db.Column(db.Text, nullable=False, default='[]')
    max_capacity = db.Column(db.Integer, nullable=False, default=35)
    status = db.Column(db.String(20), nullable=False, default='En curso')
    color = db.Column(db.String(20), nullable=False, default='blue')
    total_planned_sessions = db.Column(db.Integer, nullable=False, default=16)
    reprogrammed_note = db.Column(db.Text, nullable=True)
    is_active = db.Column(db.Boolean, nullable=False, default=True)

    period = db.relationship('AcademicPeriod', lazy='joined')
    subject = db.relationship('Subject', lazy='joined')
    teacher = db.relationship('Teacher', lazy='joined')

    __table_args__ = (
        db.UniqueConstraint('period_id', 'subject_id', 'section_code', name='uq_section_period_subject'),
        db.CheckConstraint('max_capacity > 0', name='ck_section_capacity'),
    )


class Enrollment(db.Model):
    __tablename__ = 'enrollments'

    id = db.Column(db.String(36), primary_key=True)
    section_id = db.Column(db.String(36), db.ForeignKey('course_sections.id', ondelete='CASCADE'), nullable=False, index=True)
    student_id = db.Column(db.String(36), db.ForeignKey('students.id', ondelete='CASCADE'), nullable=False, index=True)
    enrolled_at = db.Column(db.String(32), nullable=False, default=utc_now_iso)
    is_active = db.Column(db.Boolean, nullable=False, default=True)

    __table_args__ = (
        db.UniqueConstraint('section_id', 'student_id', name='uq_enrollment_section_student'),
    )


class Syllabus(db.Model):
    __tablename__ = 'syllabi'

    id = db.Column(db.String(36), primary_key=True)
    section_id = db.Column(db.String(36), db.ForeignKey('course_sections.id', ondelete='CASCADE'), unique=True, nullable=False)
    period_code = db.Column(db.String(20), nullable=False)
    status = db.Column(db.String(30), nullable=False, default='Borrador')
    updated_at = db.Column(db.String(20), nullable=False)
    last_modified_label = db.Column(db.String(40), nullable=False)
    uploaded_file_name = db.Column(db.String(160), nullable=True)
    uploaded_file_path = db.Column(db.String(260), nullable=True)
    observations = db.Column(db.Text, nullable=True)
    sections_json = db.Column(db.Text, nullable=False, default='{}')

    section = db.relationship('CourseSection', lazy='select')

    __table_args__ = (
        db.CheckConstraint(
            "status IN ('Borrador', 'Pendiente de revisión', 'Observado', 'Aprobado')",
            name='ck_syllabus_status',
        ),
    )


class ClassSession(db.Model):
    __tablename__ = 'class_sessions'

    id = db.Column(db.String(36), primary_key=True)
    section_id = db.Column(db.String(36), db.ForeignKey('course_sections.id', ondelete='CASCADE'), nullable=False, index=True)
    session_number = db.Column(db.Integer, nullable=False)
    date = db.Column(db.String(20), nullable=False)
    unit = db.Column(db.String(140), nullable=False)
    topic = db.Column(db.String(200), nullable=False)
    activities = db.Column(db.Text, nullable=False, default='')
    strategy = db.Column(db.String(120), nullable=False, default='')
    evidence = db.Column(db.String(200), nullable=False, default='')
    progress_percent = db.Column(db.Integer, nullable=False, default=0)
    observations = db.Column(db.Text, nullable=False, default='')
    status = db.Column(db.String(20), nullable=False, default='Completada')
    is_active = db.Column(db.Boolean, nullable=False, default=True)

    __table_args__ = (
        db.CheckConstraint('progress_percent >= 0 AND progress_percent <= 100', name='ck_session_progress'),
    )


class AttendanceSession(db.Model):
    __tablename__ = 'attendance_sessions'

    id = db.Column(db.String(36), primary_key=True)
    section_id = db.Column(db.String(36), db.ForeignKey('course_sections.id', ondelete='CASCADE'), nullable=False, index=True)
    date = db.Column(db.String(20), nullable=False)
    saved_at = db.Column(db.String(40), nullable=False)
    is_confirmed = db.Column(db.Boolean, nullable=False, default=False)

    details = db.relationship('AttendanceDetail', cascade='all, delete-orphan', lazy='joined')

    __table_args__ = (
        db.UniqueConstraint('section_id', 'date', name='uq_attendance_section_date'),
    )


class AttendanceDetail(db.Model):
    __tablename__ = 'attendance_details'

    id = db.Column(db.String(36), primary_key=True)
    attendance_session_id = db.Column(
        db.String(36), db.ForeignKey('attendance_sessions.id', ondelete='CASCADE'), nullable=False, index=True
    )
    student_id = db.Column(db.String(36), db.ForeignKey('students.id', ondelete='CASCADE'), nullable=False, index=True)
    status = db.Column(db.String(20), nullable=False, default='Presente')
    entry_time = db.Column(db.String(20), nullable=False, default='—')
    observation = db.Column(db.Text, nullable=False, default='')

    __table_args__ = (
        db.UniqueConstraint('attendance_session_id', 'student_id', name='uq_attendance_detail_student'),
        db.CheckConstraint("status IN ('Presente', 'Tardanza', 'Falta', 'Justificado')", name='ck_attendance_status'),
    )


class Evaluation(db.Model):
    __tablename__ = 'evaluations'

    id = db.Column(db.String(36), primary_key=True)
    section_id = db.Column(db.String(36), db.ForeignKey('course_sections.id', ondelete='CASCADE'), nullable=False, index=True)
    name = db.Column(db.String(140), nullable=False)
    activity_type = db.Column(db.String(20), nullable=False, default='Práctica')
    unit = db.Column(db.String(80), nullable=False, default='Unidad I')
    scheduled_date = db.Column(db.String(20), nullable=False)
    weight = db.Column(db.Integer, nullable=False)
    status = db.Column(db.String(20), nullable=False, default='Programada')
    is_active = db.Column(db.Boolean, nullable=False, default=True)

    __table_args__ = (
        db.CheckConstraint('weight > 0 AND weight <= 100', name='ck_evaluation_weight'),
        db.CheckConstraint("activity_type IN ('Práctica', 'Trabajo', 'Examen')", name='ck_evaluation_type'),
    )


class GradeRecord(db.Model):
    __tablename__ = 'grade_records'

    id = db.Column(db.String(36), primary_key=True)
    evaluation_id = db.Column(db.String(36), db.ForeignKey('evaluations.id', ondelete='CASCADE'), nullable=False, index=True)
    student_id = db.Column(db.String(36), db.ForeignKey('students.id', ondelete='CASCADE'), nullable=False, index=True)
    score = db.Column(db.Float, nullable=True)
    updated_at = db.Column(db.String(32), nullable=False, default=utc_now_iso)

    __table_args__ = (
        db.UniqueConstraint('evaluation_id', 'student_id', name='uq_grade_eval_student'),
        db.CheckConstraint('score IS NULL OR (score >= 0 AND score <= 20)', name='ck_grade_range'),
    )


class SectionGradeMeta(db.Model):
    __tablename__ = 'section_grade_meta'

    id = db.Column(db.String(36), primary_key=True)
    section_id = db.Column(db.String(36), db.ForeignKey('course_sections.id', ondelete='CASCADE'), unique=True, nullable=False)
    published = db.Column(db.Boolean, nullable=False, default=False)
    published_at = db.Column(db.String(40), nullable=True)

    section = db.relationship('CourseSection', lazy='select')


class Act(db.Model):
    __tablename__ = 'acts'

    id = db.Column(db.String(36), primary_key=True)
    section_id = db.Column(db.String(36), db.ForeignKey('course_sections.id', ondelete='CASCADE'), unique=True, nullable=False)
    period_code = db.Column(db.String(20), nullable=False)
    generated_date = db.Column(db.String(40), nullable=False, default='—')
    status = db.Column(db.String(30), nullable=False, default='Pendiente de revisión')
    observation_note = db.Column(db.Text, nullable=True)
    signed_by = db.Column(db.String(140), nullable=True)
    signed_at = db.Column(db.String(40), nullable=True)
    verification_code = db.Column(db.String(60), nullable=True)

    section = db.relationship('CourseSection', lazy='select')

    __table_args__ = (
        db.CheckConstraint(
            "status IN ('Pendiente de revisión', 'Observada', 'Lista para cierre', 'Cerrada')",
            name='ck_act_status',
        ),
    )


class Notification(db.Model):
    __tablename__ = 'notifications'

    id = db.Column(db.String(36), primary_key=True)
    user_role = db.Column(db.String(20), nullable=False, default='docente', index=True)
    text = db.Column(db.String(200), nullable=False)
    detail = db.Column(db.String(240), nullable=False)
    time_label = db.Column(db.String(40), nullable=False)
    kind = db.Column(db.String(20), nullable=False, default='info')
    read = db.Column(db.Boolean, nullable=False, default=False)
    target_page = db.Column(db.String(60), nullable=True)
    created_at = db.Column(db.String(32), nullable=False, default=utc_now_iso, index=True)


class SupportTicket(db.Model):
    __tablename__ = 'support_tickets'

    id = db.Column(db.String(36), primary_key=True)
    user_id = db.Column(db.String(36), db.ForeignKey('users.id', ondelete='SET NULL'), nullable=True)
    subject = db.Column(db.String(160), nullable=False)
    category = db.Column(db.String(80), nullable=False)
    description = db.Column(db.Text, nullable=False)
    created_at = db.Column(db.String(40), nullable=False)


class AuditLog(db.Model):
    __tablename__ = 'audit_logs'

    id = db.Column(db.String(36), primary_key=True)
    user_id = db.Column(db.String(36), db.ForeignKey('users.id', ondelete='SET NULL'), nullable=True, index=True)
    actor_name = db.Column(db.String(140), nullable=False)
    actor_role = db.Column(db.String(30), nullable=False)
    action = db.Column(db.String(40), nullable=False)
    entity_type = db.Column(db.String(60), nullable=False)
    entity_id = db.Column(db.String(60), nullable=False)
    detail = db.Column(db.Text, nullable=False)
    created_at = db.Column(db.String(32), nullable=False, default=utc_now_iso, index=True)
