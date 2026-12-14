import os
import tempfile
import pytest

from backend import create_app
from backend.extensions import db
from backend.models import AuditLog
from seed import seed_database


@pytest.fixture()
def client():
    fd, db_path = tempfile.mkstemp(suffix='.db')
    os.close(fd)
    app = create_app({
        'TESTING': True,
        'SQLALCHEMY_DATABASE_URI': f'sqlite:///{db_path}',
    })
    with app.app_context():
        seed_database(reset=True)
    with app.test_client() as test_client:
        yield test_client, app
    with app.app_context():
        db.session.remove()
        db.engine.dispose()
    if os.path.exists(db_path):
        os.remove(db_path)


def login_as(client, username: str, password: str):
    return client.post('/api/auth/login', json={'username': username, 'password': password})


def test_auth_hashed_password_and_role_protection(client):
    c, _ = client
    # Unauthenticated access is blocked
    res = c.get('/api/bootstrap')
    assert res.status_code == 401

    # Wrong password rejected
    bad = login_as(c, 'carlos.quispe@unaj.edu.pe', 'WrongPass!')
    assert bad.status_code == 401

    # Login as student and verify cannot access admin/docente endpoints
    ok = login_as(c, 'EST-23014', 'Estudiante2026!')
    assert ok.status_code == 200
    forbidden_admin = c.post('/api/periods', json={'code': '2027-I', 'name': 'Test', 'startDate': '2027-03-01', 'endDate': '2027-07-01'})
    assert forbidden_admin.status_code == 403
    forbidden_grades = c.put('/api/grades/sec-prog1', json={'scores': {}})
    assert forbidden_grades.status_code == 403


def test_director_max_weekly_hours_control(client):
    c, _ = client
    res = login_as(c, 'DIR-00041', 'Director2026!')
    assert res.status_code == 200

    # doc-1 (Dr. Carlos Quispe) has 19h / 20h max; sec-bd is 6h -> 25h > 20h must fail
    fail_assign = c.patch('/api/sections/sec-bd/assign-teacher', json={'teacherId': 'doc-1'})
    assert fail_assign.status_code == 400
    assert 'horas máximas' in fail_assign.get_json()['error'].lower()

    # doc-3 (Ing. Marco Luque) has 0h / 12h max; assigning sec-bd (6h) must succeed
    ok_assign = c.patch('/api/sections/sec-bd/assign-teacher', json={'teacherId': 'doc-3'})
    assert ok_assign.status_code == 200


def test_docente_grades_weights_validation_and_act_close(client):
    c, app = client
    res = login_as(c, 'DOC-00125', 'Docente2026!')
    assert res.status_code == 200

    # Invalid grade > 20 rejected
    bad_grade = c.put('/api/grades/sec-prog1', json={'scores': {'est-1': {'ev-p1-1': 22}}})
    assert bad_grade.status_code == 400

    # Adding a new evaluation makes weights != 100%, publishing must fail
    add_ev = c.post('/api/evaluations', json={
        'sectionId': 'sec-prog1',
        'name': 'Práctica Extra',
        'type': 'Práctica',
        'unit': 'Unidad IV',
        'scheduledDate': '2026-11-30',
        'weight': 10,
    })
    assert add_ev.status_code == 201
    bad_pub = c.post('/api/grades/sec-prog1/publish')
    assert bad_pub.status_code == 400

    # Close act on sec-mat and verify subsequent grade edit is locked
    close_res = c.post('/api/acts/act-mat/close')
    assert close_res.status_code == 200
    locked_edit = c.put('/api/grades/sec-mat', json={'scores': {'est-1': {'ev-mat-1': 18}}})
    assert locked_edit.status_code == 400

    # Verify audit trail logged operations
    with app.app_context():
        logs = AuditLog.query.all()
        actions = {log.action for log in logs}
        assert 'LOGIN' in actions
        assert 'CLOSE_ACT' in actions


def test_admin_soft_delete_and_pdf_excel_reports(client):
    c, _ = client
    login_as(c, 'ADM-00012', 'Admin2026!')

    # Soft delete subject
    del_res = c.delete('/api/subjects/sub-alg')
    assert del_res.status_code == 200

    # PDF export check
    pdf_res = c.get('/api/reports/export?type=carga_docente&format=pdf&period=2026-I')
    assert pdf_res.status_code == 200
    assert pdf_res.mimetype == 'application/pdf'
    assert pdf_res.data.startswith(b'%PDF-')

    # Excel export check
    xlsx_res = c.get('/api/reports/export?type=avance_silabico&format=xlsx&period=2026-I')
    assert xlsx_res.status_code == 200
    assert 'spreadsheetml' in xlsx_res.mimetype
    assert xlsx_res.data.startswith(b'PK')


def test_docente_session_attendance_syllabus_and_student_query(client):
    c, _ = client
    login_as(c, 'carlos.quispe@unaj.edu.pe', 'Docente2026!')

    # Register class session
    ses_res = c.post('/api/sessions', json={
        'sectionId': 'sec-prog1',
        'date': '2026-11-18',
        'unit': 'Unidad III',
        'topic': 'Recursividad en Python',
        'activities': 'Taller práctico',
        'strategy': 'ABP',
        'evidence': 'Taller12.py',
        'progressPercent': 75,
        'observations': 'Sin novedades',
    })
    assert ses_res.status_code == 201
    assert any(s['topic'] == 'Recursividad en Python' for s in ses_res.get_json()['sessions'])

    # Save attendance
    att_res = c.put('/api/attendance', json={
        'sectionId': 'sec-prog1',
        'date': '2026-11-18',
        'isConfirmed': True,
        'entries': {
            'est-1': {'status': 'Presente', 'entryTime': '07:55 a. m.', 'observation': ''},
        },
    })
    assert att_res.status_code == 200

    # Student can query updated progress and attendance
    login_as(c, 'ana.flores@est.unaj.edu.pe', 'Estudiante2026!')
    boot = c.get('/api/bootstrap')
    assert boot.status_code == 200
    data = boot.get_json()
    assert any(s['topic'] == 'Recursividad en Python' for s in data['sessions'])
    assert any(r['date'] == '2026-11-18' for r in data['attendanceRecords'])
    # P1-7: Unpublished section grades (sec-prog1) must be hidden from students
    assert data['gradeStates']['sec-prog1']['published'] is False
    assert data['gradeStates']['sec-prog1']['scores'] == {}
    # Published section grades (sec-mat) only include the logged-in student
    assert data['gradeStates']['sec-mat']['published'] is True
    assert list(data['gradeStates']['sec-mat']['scores'].keys()) == ['est-1']


def test_p1_period_activation_soft_delete_and_validations(client):
    c, _ = client
    login_as(c, 'ADM-00012', 'Admin2026!')

    # P1-2: Activating 2026-I must actually take effect in serializer
    act_res = c.post('/api/periods/per-2026-1/activate')
    assert act_res.status_code == 200
    act_data = act_res.get_json()
    assert act_data['activePeriodCode'] == '2026-I'
    p1 = next(p for p in act_data['periods'] if p['id'] == 'per-2026-1')
    assert p1['status'] == 'Activo'

    # Restore 2026-II as active
    assert c.post('/api/periods/per-2026-2/activate').status_code == 200

    # P1-5: Invalid period dates/status rejected cleanly with 400
    assert c.post('/api/periods', json={
        'code': '2027-BAD', 'name': 'Bad', 'startDate': '2027-07-01', 'endDate': '2027-03-01', 'status': 'Planificado'
    }).status_code == 400
    assert c.post('/api/periods', json={
        'code': '2027-BAD2', 'name': 'Bad', 'startDate': '2027-03-01', 'endDate': '2027-07-01', 'status': 'Invalido'
    }).status_code == 400

    # P1-5: Zero credits or non-int rejected with 400 (not silently turned into 3)
    assert c.post('/api/subjects', json={
        'code': 'IS-ZERO', 'name': 'Zero', 'school': 'Ingeniería de Sistemas', 'semester': 'I', 'credits': 0, 'weeklyHours': 4
    }).status_code == 400
    assert c.post('/api/subjects', json={
        'code': 'IS-ABC', 'name': 'BadInt', 'school': 'Ingeniería de Sistemas', 'semester': 'I', 'credits': 'abc', 'weeklyHours': 4
    }).status_code == 400

    # P1-3 & P1-10: Create teacher with custom initial password, login, then soft delete and verify login blocked
    ct = c.post('/api/teachers', json={
        'code': 'DOC-900',
        'fullName': 'Mg. Nuevo Docente',
        'email': 'nuevo.docente@unaj.edu.pe',
        'school': 'Ingeniería de Sistemas',
        'maxWeeklyHours': 16,
        'password': 'TempPass2026!',
    })
    assert ct.status_code == 201
    new_teacher = next(t for t in ct.get_json()['teachers'] if t['code'] == 'DOC-900')
    assert login_as(c, 'DOC-900', 'TempPass2026!').status_code == 200

    # P1-10: Change password works and rejects wrong current password
    assert c.patch('/api/auth/change-password', json={
        'currentPassword': 'WrongPassword1!', 'newPassword': 'NewSecure2026!'
    }).status_code == 400
    assert c.patch('/api/auth/change-password', json={
        'currentPassword': 'TempPass2026!', 'newPassword': 'NewSecure2026!'
    }).status_code == 200
    assert login_as(c, 'DOC-900', 'NewSecure2026!').status_code == 200

    # Soft delete teacher disables linked User login
    login_as(c, 'ADM-00012', 'Admin2026!')
    assert c.delete(f'/api/teachers/{new_teacher["id"]}').status_code == 200
    assert login_as(c, 'DOC-900', 'NewSecure2026!').status_code == 401

    # P1-10: Recovery request endpoint accepts valid institutional email and rejects invalid
    assert c.post('/api/auth/recovery-request', json={'email': 'test@gmail.com'}).status_code == 400
    assert c.post('/api/auth/recovery-request', json={'email': 'carlos.quispe@unaj.edu.pe'}).status_code == 200


def test_p1_schedule_conflict_pdf_escaping_grades_and_act_preconditions(client):
    c, _ = client
    login_as(c, 'DIR-00041', 'Director2026!')

    # P1-4: Reassigning a teacher with overlapping schedule must fail with 400
    upd = c.patch('/api/sections/sec-est/schedule', json={
        'room': 'Aula 108',
        'scheduleBlocks': [
            {'dayIndex': 1, 'dayName': 'Martes', 'startHour': 15, 'durationHours': 2, 'room': 'Aula 108', 'type': 'Teoría'},
            {'dayIndex': 3, 'dayName': 'Jueves', 'startHour': 15, 'durationHours': 2, 'room': 'Aula 108', 'type': 'Práctica'},
        ],
    })
    assert upd.status_code == 200
    conflict_assign = c.patch('/api/sections/sec-est/assign-teacher', json={'teacherId': 'doc-2'})
    assert conflict_assign.status_code == 400
    assert 'conflicto de horario' in conflict_assign.get_json()['error'].lower()

    # P1-6: ReportLab XML special chars in period param must NOT crash with 500
    xml_pdf = c.get('/api/reports/export?type=cursos_dictados&format=pdf&period=2026<bad&tag>')
    assert xml_pdf.status_code == 200
    assert xml_pdf.data.startswith(b'%PDF-')

    # P1-5 & P1-8: NaN / non-numeric grades, cross-section eval_id, and act closure preconditions
    login_as(c, 'DOC-00125', 'Docente2026!')
    assert c.put('/api/grades/sec-prog1', json={'scores': {'est-1': {'ev-p1-1': 'NaN'}}}).status_code == 400
    assert c.put('/api/grades/sec-prog1', json={'scores': {'est-1': {'ev-p1-1': 'abc'}}}).status_code == 400
    assert c.put('/api/grades/sec-prog1', json={'scores': {'est-1': {'ev-mat-1': 10}}}).status_code == 400
    assert c.post('/api/evaluations', json={
        'sectionId': 'sec-prog1', 'name': 'Bad', 'type': 'Invalido', 'unit': 'U1', 'scheduledDate': '2026-12-10', 'weight': 10
    }).status_code == 400

    # P1-8: Closing an Observada act (act-est) or Pendiente act with missing grades (act-prog1) must fail
    assert c.post('/api/acts/act-est/close').status_code == 400
    assert c.post('/api/acts/act-prog1/close').status_code == 400
    assert c.post('/api/acts/act-prog1/confirm').status_code == 200
    # Still missing est-8 ev-p1-3 -> close must fail until completed
    assert c.post('/api/acts/act-prog1/close').status_code == 400
    assert c.put('/api/grades/sec-prog1', json={'scores': {'est-8': {'ev-p1-3': 16}}}).status_code == 200
    assert c.post('/api/acts/act-prog1/close').status_code == 200


def test_p0_1_fk_creation_teachers_students_sections(client):
    c, _ = client
    login_as(c, 'ADM-00012', 'Admin2026!')

    # Create teacher (User + Teacher with PRAGMA foreign_keys=ON)
    t_res = c.post('/api/teachers', json={
        'code': 'DOC-P01',
        'fullName': 'Dr. Prueba P0',
        'email': 'prueba.p0@unaj.edu.pe',
        'school': 'Ingeniería de Sistemas',
        'maxWeeklyHours': 20,
    })
    assert t_res.status_code == 201
    new_teacher = next(t for t in t_res.get_json()['teachers'] if t['code'] == 'DOC-P01')

    # Create student (User + Student with PRAGMA foreign_keys=ON)
    st_res = c.post('/api/students', json={
        'code': 'EST-P01',
        'fullName': 'Pérez Quispe, Juan',
        'email': 'juan.perez@est.unaj.edu.pe',
        'school': 'Ingeniería de Sistemas',
        'semester': 'II',
    })
    assert st_res.status_code == 201

    # Create section (CourseSection + Syllabus + Act + SectionGradeMeta)
    sec_res = c.post('/api/sections', json={
        'periodCode': '2026-II',
        'subjectId': 'sub-alg',
        'teacherId': new_teacher['id'],
        'section': 'A',
        'room': 'Aula 404',
        'maxCapacity': 35,
    })
    assert sec_res.status_code == 201


def test_p0_2_role_scoped_bootstrap_and_privacy(client):
    c, _ = client

    # Student sees only own profile, own enrolled sections, own attendance, no acts/auditLogs, no teacher phones
    login_as(c, 'EST-23014', 'Estudiante2026!')
    st_data = c.get('/api/bootstrap').get_json()
    assert [s['id'] for s in st_data['students']] == ['est-1']
    assert st_data['auditLogs'] == []
    assert st_data['acts'] == []
    assert all(sec['enrolledStudentIds'] == ['est-1'] for sec in st_data['sections'])
    assert all(t['phone'] == '' for t in st_data['teachers'])
    assert all(syl['status'] == 'Aprobado' for syl in st_data['syllabi'])
    for att in st_data['attendanceRecords']:
        assert set(att['entries'].keys()).issubset({'est-1'})

    # Docente sees only own profile, own assigned sections (NOT sec-bd), and no auditLogs
    login_as(c, 'DOC-00125', 'Docente2026!')
    doc_data = c.get('/api/bootstrap').get_json()
    assert [t['id'] for t in doc_data['teachers']] == ['doc-1']
    assert 'sec-bd' not in {sec['id'] for sec in doc_data['sections']}
    assert doc_data['auditLogs'] == []

    # Admin sees full institutional dataset including auditLogs and all sections
    login_as(c, 'ADM-00012', 'Admin2026!')
    adm_data = c.get('/api/bootstrap').get_json()
    assert 'sec-bd' in {sec['id'] for sec in adm_data['sections']}
    assert len(adm_data['auditLogs']) > 0


def test_p0_3_and_p0_4_anti_idor_and_closed_act_lock(client):
    c, _ = client

    # Login as doc-2 (Elena Apaza, owns sec-bd ONLY)
    assert login_as(c, 'DOC-00148', 'Docente2026!').status_code == 200

    # Attempting to mutate doc-1's sections/acts must return 403
    assert c.put('/api/syllabi/sec-prog1', json={'sections': {'summary': 'Hack'}}).status_code == 403
    assert c.post('/api/sessions', json={
        'sectionId': 'sec-prog1', 'date': '2026-11-20', 'topic': 'Hack'
    }).status_code == 403
    assert c.put('/api/attendance', json={
        'sectionId': 'sec-prog1', 'date': '2026-11-20', 'entries': {}
    }).status_code == 403
    assert c.post('/api/evaluations', json={
        'sectionId': 'sec-prog1', 'name': 'Hack', 'type': 'Práctica', 'scheduledDate': '2026-11-20', 'weight': 10
    }).status_code == 403
    assert c.put('/api/evaluations/weights', json={'sectionId': 'sec-prog1', 'weights': {}}).status_code == 403
    assert c.put('/api/grades/sec-prog1', json={'scores': {}}).status_code == 403
    assert c.post('/api/grades/sec-prog1/publish').status_code == 403
    assert c.post('/api/acts/act-mat/confirm').status_code == 403
    assert c.post('/api/acts/act-mat/request-correction', json={'note': 'Hack'}).status_code == 403
    assert c.post('/api/acts/act-mat/close').status_code == 403

    # Attempting PATCH /api/teacher/contact with doc-1's teacherId must update doc-2, NOT doc-1
    patch_res = c.patch('/api/teacher/contact', json={
        'teacherId': 'doc-1',
        'email': 'elena.apaza@unaj.edu.pe',
        'phone': '+51 999 888 777',
    })
    assert patch_res.status_code == 200
    assert patch_res.get_json()['teachers'][0]['id'] == 'doc-2'
    assert patch_res.get_json()['teachers'][0]['phone'] == '+51 999 888 777'

    # Verify doc-1 was untouched and test P0-4 closed act immutability
    assert login_as(c, 'DOC-00125', 'Docente2026!').status_code == 200
    doc1 = c.get('/api/bootstrap').get_json()['teachers'][0]
    assert doc1['phone'] != '+51 999 888 777'

    # Close act-mat, then verify publish_grades, create_evaluation, update_weights, save_grades are all blocked
    assert c.post('/api/acts/act-mat/close').status_code == 200
    assert c.post('/api/grades/sec-mat/publish').status_code == 400
    assert c.post('/api/evaluations', json={
        'sectionId': 'sec-mat', 'name': 'Post-Cierre', 'type': 'Examen', 'scheduledDate': '2026-12-10', 'weight': 10
    }).status_code == 400
    assert c.put('/api/evaluations/weights', json={'sectionId': 'sec-mat', 'weights': {'ev-mat-1': 50}}).status_code == 400


def test_p0_5_and_p0_7_reports_notifications_and_csrf(client):
    c, _ = client

    # P0-5: Student cannot preview or export institutional reports
    login_as(c, 'EST-23014', 'Estudiante2026!')
    assert c.get('/api/reports/preview?type=carga_docente').status_code == 403
    assert c.get('/api/reports/export?type=carga_docente&format=pdf').status_code == 403

    # P0-5: Student read-all notifications must NOT mark docente notifications as read
    assert c.post('/api/notifications/read-all').status_code == 200
    login_as(c, 'DOC-00125', 'Docente2026!')
    doc_boot = c.get('/api/bootstrap').get_json()
    assert any(not n['read'] for n in doc_boot['notifications'])

    # P0-5: Docente report preview only includes own sections (NOT Base de Datos I owned by doc-2)
    rep = c.get('/api/reports/preview?type=avance_silabico&period=2026-II')
    assert rep.status_code == 200
    rows_text = ' '.join(' '.join(str(cell) for cell in row) for row in rep.get_json()['rows'])
    assert 'Base de Datos I' not in rows_text
    assert 'Programación I' in rows_text

    # P0-7: Cross-origin mutating request is rejected by CSRF Origin guard
    csrf_res = c.post(
        '/api/notifications/read-all',
        headers={'Origin': 'https://evil-attacker.example'},
    )
    assert csrf_res.status_code == 403


def test_p3_student_boleta_pdf_and_lima_time_utils(client):
    from datetime import datetime, timezone
    from backend.time_utils import format_lima_date_es, format_lima_short_datetime_es, lima_now

    c, _ = client

    # Verify Spanish America/Lima time formatting (no English month names)
    sample_dt = datetime(2026, 12, 11, 20, 30, tzinfo=timezone.utc)  # 15:30 Lima
    assert format_lima_date_es(sample_dt) == '11 Dic, 2026'
    assert format_lima_short_datetime_es(sample_dt) == '11 Dic, 03:30 p. m.'
    assert str(lima_now().tzinfo) == 'America/Lima'

    # Docente cannot access student boleta endpoint
    login_as(c, 'DOC-00125', 'Docente2026!')
    assert c.get('/api/student/boleta/pdf?period=2026-II').status_code == 403

    # Student can download official PDF boleta with only published grades
    login_as(c, 'EST-23014', 'Estudiante2026!')
    boleta = c.get('/api/student/boleta/pdf?period=2026-II')
    assert boleta.status_code == 200
    assert boleta.mimetype == 'application/pdf'
    assert boleta.data.startswith(b'%PDF-')


def test_residual_r1_to_r7_sync_syllabus_download_uploads_and_admin_patches(client):
    import io
    from backend.models import Syllabus

    c, app = client

    # R-1: /api/sync/version works without NameError for authenticated users
    login_as(c, 'EST-23014', 'Estudiante2026!')
    sync = c.get('/api/sync/version')
    assert sync.status_code == 200
    assert 'version' in sync.get_json()

    # R-5: Fake binary disguised as .pdf is rejected by magic-byte check; valid PDF succeeds
    login_as(c, 'DOC-00125', 'Docente2026!')
    bad_up = c.post(
        '/api/syllabi/sec-est/upload',
        data={'file': (io.BytesIO(b'MZ\x90\x00not-a-pdf'), 'fake.pdf')},
        content_type='multipart/form-data',
    )
    assert bad_up.status_code == 400

    ok_up = c.post(
        '/api/syllabi/sec-est/upload',
        data={'file': (io.BytesIO(b'%PDF-1.4 valid syllabus content'), 'silabo_est.pdf')},
        content_type='multipart/form-data',
    )
    assert ok_up.status_code == 200

    try:
        # R-3: Owner doc-1 can download own syllabus; doc-2 and student (Observado) get 403
        dl_owner = c.get('/api/syllabi/sec-est/download')
        assert dl_owner.status_code == 200
        dl_owner.close()

        login_as(c, 'DOC-00148', 'Docente2026!')
        assert c.get('/api/syllabi/sec-est/download').status_code == 403

        login_as(c, 'EST-23014', 'Estudiante2026!')
        assert c.get('/api/syllabi/sec-est/download').status_code == 403

        # Director can download any syllabus for review
        login_as(c, 'DIR-00041', 'Director2026!')
        dl_dir = c.get('/api/syllabi/sec-est/download')
        assert dl_dir.status_code == 200
        dl_dir.close()
    finally:
        with app.app_context():
            syl = Syllabus.query.filter_by(section_id='sec-est').first()
            if syl and syl.uploaded_file_path:
                fp = os.path.join(app.instance_path, 'uploads', os.path.basename(syl.uploaded_file_path))
                if os.path.exists(fp):
                    os.remove(fp)

    # R-4 & R-7: Admin PATCH teachers/students syncs User.email, validates enums/hours, and PATCH subjects checks caps
    login_as(c, 'ADM-00012', 'Admin2026!')
    assert c.patch('/api/teachers/doc-2', json={'category': 'Invalida'}).status_code == 400
    assert c.patch('/api/teachers/doc-2', json={'laborCondition': 'Informal'}).status_code == 400
    assert c.patch('/api/teachers/doc-1', json={'maxWeeklyHours': 4}).status_code == 400
    assert c.patch('/api/subjects/sub-prog1', json={'weeklyHours': 12}).status_code == 400

    assert c.patch('/api/teachers/doc-2', json={'email': 'elena.actualizada@unaj.edu.pe'}).status_code == 200
    assert login_as(c, 'elena.actualizada@unaj.edu.pe', 'Docente2026!').status_code == 200

    login_as(c, 'ADM-00012', 'Admin2026!')
    assert c.patch('/api/students/est-1', json={'email': 'ana.actualizada@est.unaj.edu.pe'}).status_code == 200
    assert login_as(c, 'ana.actualizada@est.unaj.edu.pe', 'Estudiante2026!').status_code == 200


def test_three_reports_filter_by_date_range(client):
    c, _ = client
    assert login_as(c, 'ADM-00012', 'Admin2026!').status_code == 200

    # 1) Avance silábico changes when date range excludes sessions
    av_all = c.get('/api/reports/preview?type=avance_silabico&period=2026-II&sectionId=sec-prog1').get_json()
    av_empty = c.get('/api/reports/preview?type=avance_silabico&period=2026-II&sectionId=sec-prog1&dateFrom=2027-01-01&dateTo=2027-01-31').get_json()
    assert av_all['rows'][0][5] != av_empty['rows'][0][5]
    assert av_empty['rows'][0][5].startswith('0/')

    # 2) Asistencia changes when date range excludes attendance sessions
    att_all = c.get('/api/reports/preview?type=asistencia&period=2026-II&sectionId=sec-prog1').get_json()
    att_empty = c.get('/api/reports/preview?type=asistencia&period=2026-II&sectionId=sec-prog1&dateFrom=2027-01-01&dateTo=2027-01-31').get_json()
    assert att_all['rows'][0][4] > 0
    assert att_empty['rows'][0][4] == 0
    assert att_empty['rows'][0][8] == 'Sin registros'

    # 3) Rendimiento por asignatura changes with date range on Evaluation.scheduled_date
    ren_all = c.get('/api/reports/preview?type=rendimiento&period=2026-II&sectionId=sec-prog1').get_json()
    ren_oct = c.get('/api/reports/preview?type=rendimiento&period=2026-II&sectionId=sec-prog1&dateFrom=2026-10-01&dateTo=2026-10-31').get_json()
    ren_empty = c.get('/api/reports/preview?type=rendimiento&period=2026-II&sectionId=sec-prog1&dateFrom=2027-01-01&dateTo=2027-01-31').get_json()
    assert 'Evaluaciones' in ren_all['headers']
    assert ren_all['rows'][0][4] == 4
    assert ren_oct['rows'][0][4] == 2
    assert ren_oct['rows'][0][5] > 0
    assert ren_empty['rows'][0][4] == 0
    assert ren_empty['rows'][0][5] == 0

    # Export PDF and XLSX with date filter works for rendimiento
    pdf_res = c.get('/api/reports/export?type=rendimiento&format=pdf&period=2026-II&dateFrom=2026-10-01&dateTo=2026-10-31')
    assert pdf_res.status_code == 200 and pdf_res.data.startswith(b'%PDF')
    xlsx_res = c.get('/api/reports/export?type=rendimiento&format=xlsx&period=2026-II&dateFrom=2026-10-01&dateTo=2026-10-31')
    assert xlsx_res.status_code == 200 and xlsx_res.data[:2] == b'PK'






