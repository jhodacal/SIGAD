import json
from datetime import datetime
from zoneinfo import ZoneInfo
from .models import (
    AcademicPeriod,
    Act,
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
)


def get_active_period_code() -> str:
    periods = AcademicPeriod.query.filter_by(is_active=True).order_by(AcademicPeriod.code.desc()).all()
    explicit = next((p for p in periods if p.status == 'Activo'), None)
    if explicit:
        return explicit.code
    today = datetime.now(ZoneInfo('America/Lima')).date().isoformat()
    date_period = next((p for p in periods if p.start_date <= today <= p.end_date), None)
    if date_period:
        return date_period.code
    return periods[0].code if periods else '2026-II'


def serialize_database(current_user: User | None = None) -> dict:
    periods = AcademicPeriod.query.filter_by(is_active=True).order_by(AcademicPeriod.code.desc()).all()
    active_period = get_active_period_code()

    subjects = Subject.query.filter_by(is_active=True).order_by(Subject.code).all()
    careers = Career.query.filter_by(is_active=True).order_by(Career.name).all()
    teachers = Teacher.query.filter_by(is_active=True).order_by(Teacher.code).all()
    students = Student.query.filter_by(is_active=True).order_by(Student.code).all()
    sections = CourseSection.query.filter_by(is_active=True).all()
    enrollments = Enrollment.query.filter_by(is_active=True).all()
    syllabi = Syllabus.query.all()
    sessions = ClassSession.query.filter_by(is_active=True).order_by(ClassSession.date.desc(), ClassSession.session_number.desc()).all()
    attendance_sessions = AttendanceSession.query.order_by(AttendanceSession.date.desc()).all()
    evaluations = Evaluation.query.filter_by(is_active=True).order_by(Evaluation.scheduled_date).all()
    grade_records = GradeRecord.query.all()
    grade_metas = SectionGradeMeta.query.all()
    acts = Act.query.all()
    notifications = Notification.query.order_by(Notification.created_at.desc()).all()
    tickets = SupportTicket.query.order_by(SupportTicket.created_at.desc()).all()
    audit_logs = AuditLog.query.order_by(AuditLog.created_at.desc()).limit(60).all()

    enrolled_by_section: dict[str, list[str]] = {}
    for enr in enrollments:
        enrolled_by_section.setdefault(enr.section_id, []).append(enr.student_id)

    eval_section_map = {ev.id: ev.section_id for ev in evaluations}
    grade_states: dict[str, dict] = {}
    for sec in sections:
        meta = next((m for m in grade_metas if m.section_id == sec.id), None)
        grade_states[sec.id] = {
            'sectionId': sec.id,
            'published': bool(meta.published) if meta else False,
            'publishedAt': meta.published_at if meta else None,
            'scores': {},
        }
    is_student = bool(current_user and current_user.role == 'estudiante')
    current_student_id: str | None = None
    if is_student and current_user:
        st_rec = Student.query.filter(
            Student.is_active.is_(True),
            (Student.user_id == current_user.id) | (Student.email == current_user.email),
        ).first()
        current_student_id = st_rec.id if st_rec else None

    for gr in grade_records:
        sec_id = eval_section_map.get(gr.evaluation_id)
        if not sec_id or sec_id not in grade_states:
            continue
        if is_student:
            if not grade_states[sec_id]['published']:
                continue
            if current_student_id and gr.student_id != current_student_id:
                continue
        scores_map = grade_states[sec_id]['scores'].setdefault(gr.student_id, {})
        scores_map[gr.evaluation_id] = '' if gr.score is None else gr.score

    return {
        'activePeriodCode': active_period,
        'periods': [
            {
                'id': p.id,
                'code': p.code,
                'name': p.name,
                'startDate': p.start_date,
                'endDate': p.end_date,
                'status': p.status,
            }
            for p in periods
        ],
        'subjects': [
            {
                'id': s.id,
                'code': s.code,
                'name': s.name,
                'school': s.school,
                'faculty': s.faculty,
                'semester': s.semester,
                'credits': s.credits,
                'weeklyHours': s.weekly_hours,
                'theoryHours': s.theory_hours,
                'practiceHours': s.practice_hours,
                'status': s.status,
            }
            for s in subjects
        ],
        'careers': sorted({
            name.strip()
            for name in (
                [career.name for career in careers]
                + [record.school for record in subjects + teachers + students]
            )
            if name and name.strip()
        }, key=str.casefold),
        'teachers': [
            {
                'id': t.id,
                'code': t.code,
                'fullName': t.full_name,
                'shortName': t.short_name,
                'email': t.email,
                'phone': t.phone,
                'school': t.school,
                'faculty': t.faculty,
                'category': t.category,
                'laborCondition': t.labor_condition,
                'academicDegree': t.academic_degree,
                'specialty': t.specialty,
                'maxWeeklyHours': t.max_weekly_hours,
                'accountStatus': t.account_status,
            }
            for t in teachers
        ],
        'students': [
            {
                'id': st.id,
                'code': st.code,
                'fullName': st.full_name,
                'email': st.email,
                'school': st.school,
                'semester': st.semester,
                'status': st.status,
            }
            for st in students
        ],
        'sections': [
            {
                'id': sec.id,
                'periodCode': sec.period.code if sec.period else '',
                'subjectId': sec.subject_id,
                'teacherId': sec.teacher_id,
                'section': sec.section_code,
                'room': sec.room,
                'scheduleText': sec.schedule_text,
                'scheduleBlocks': json.loads(sec.schedule_blocks_json or '[]'),
                'maxCapacity': sec.max_capacity,
                'enrolledStudentIds': enrolled_by_section.get(sec.id, []),
                'status': sec.status,
                'color': sec.color,
                'totalPlannedSessions': sec.total_planned_sessions,
                'reprogrammedNote': sec.reprogrammed_note,
            }
            for sec in sections
        ],
        'syllabi': [
            {
                'id': syl.id,
                'sectionId': syl.section_id,
                'periodCode': syl.period_code,
                'status': syl.status,
                'updatedAt': syl.updated_at,
                'lastModifiedLabel': syl.last_modified_label,
                'uploadedFileName': syl.uploaded_file_name,
                'hasUploadedFile': bool(syl.uploaded_file_path),
                'observations': syl.observations,
                'sections': json.loads(syl.sections_json or '{}'),
            }
            for syl in syllabi
        ],
        'sessions': [
            {
                'id': ses.id,
                'sectionId': ses.section_id,
                'sessionNumber': ses.session_number,
                'date': ses.date,
                'unit': ses.unit,
                'topic': ses.topic,
                'activities': ses.activities,
                'strategy': ses.strategy,
                'evidence': ses.evidence,
                'progressPercent': ses.progress_percent,
                'observations': ses.observations,
                'status': ses.status,
            }
            for ses in sessions
        ],
        'attendanceRecords': [
            {
                'id': att.id,
                'sectionId': att.section_id,
                'date': att.date,
                'savedAt': att.saved_at,
                'isConfirmed': att.is_confirmed,
                'entries': {
                    det.student_id: {
                        'status': det.status,
                        'entryTime': det.entry_time,
                        'observation': det.observation,
                    }
                    for det in att.details
                },
            }
            for att in attendance_sessions
        ],
        'evaluations': [
            {
                'id': ev.id,
                'sectionId': ev.section_id,
                'name': ev.name,
                'type': ev.activity_type,
                'unit': ev.unit,
                'scheduledDate': ev.scheduled_date,
                'weight': ev.weight,
                'status': ev.status,
            }
            for ev in evaluations
        ],
        'gradeStates': grade_states,
        'acts': [
            {
                'id': act.id,
                'sectionId': act.section_id,
                'periodCode': act.period_code,
                'generatedDate': act.generated_date,
                'status': act.status,
                'observationNote': act.observation_note,
                'signedBy': act.signed_by,
                'signedAt': act.signed_at,
                'verificationCode': act.verification_code,
            }
            for act in acts
        ],
        'notifications': [
            {
                'id': n.id,
                'text': n.text,
                'detail': n.detail,
                'time': n.time_label,
                'kind': n.kind,
                'read': n.read,
                'targetPage': n.target_page,
            }
            for n in notifications
        ],
        'supportTickets': [
            {
                'id': t.id,
                'subject': t.subject,
                'category': t.category,
                'description': t.description,
                'createdAt': t.created_at,
            }
            for t in tickets
        ],
        'auditLogs': [
            {
                'id': a.id,
                'actorName': a.actor_name,
                'actorRole': a.actor_role,
                'action': a.action,
                'entityType': a.entity_type,
                'entityId': a.entity_id,
                'detail': a.detail,
                'createdAt': a.created_at,
            }
            for a in audit_logs
        ],
        'currentUser': {
            'id': current_user.id,
            'username': current_user.username,
            'email': current_user.email,
            'role': current_user.role,
            'fullName': current_user.full_name,
        }
        if current_user
        else None,
    }
