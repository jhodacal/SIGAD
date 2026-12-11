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


