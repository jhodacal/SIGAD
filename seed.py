import argparse
import json
import uuid
from backend.extensions import db
from backend.models import (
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
    Syllabus,
    Teacher,
    User,
    utc_now_iso,
)
from backend.security import hash_password


def seed_database(reset: bool = False) -> None:
    if reset:
        db.drop_all()
        db.create_all()
    elif User.query.first() is not None:
        ensure_career_catalog()
        return

    # 1. Usuarios con contraseñas cifradas (hash pbkdf2:sha256)
    users = [
        User(
            id='usr-doc-1',
            username='DOC-00125',
            email='carlos.quispe@unaj.edu.pe',
            password_hash=hash_password('Docente2026!'),
            role='docente',
            full_name='Dr. Carlos Quispe Mamani',
            is_active=True,
        ),
        User(
            id='usr-doc-2',
            username='DOC-00148',
            email='elena.apaza@unaj.edu.pe',
            password_hash=hash_password('Docente2026!'),
            role='docente',
            full_name='Mg. Elena Apaza Condori',
            is_active=True,
        ),
        User(
            id='usr-dir-1',
            username='DIR-00041',
            email='director.sistemas@unaj.edu.pe',
            password_hash=hash_password('Director2026!'),
            role='director',
            full_name='Dr. Héctor Mamani Vilca',
            is_active=True,
        ),
        User(
            id='usr-adm-1',
            username='ADM-00012',
            email='admin.sigad@unaj.edu.pe',
            password_hash=hash_password('Admin2026!'),
            role='admin',
            full_name='Ing. Sofía Condori Apaza',
            is_active=True,
        ),
        User(
            id='usr-est-1',
            username='EST-23014',
            email='ana.flores@est.unaj.edu.pe',
            password_hash=hash_password('Estudiante2026!'),
            role='estudiante',
            full_name='Flores Condori, Ana Lucía',
            is_active=True,
        ),
    ]
    db.session.add_all(users)
    db.session.flush()

    # 2. Periodos académicos
    periods = [
        AcademicPeriod(id='per-2026-1', code='2026-I', name='Semestre Académico 2026-I', start_date='2026-03-15', end_date='2026-07-16', status='Cerrado'),
        AcademicPeriod(id='per-2025-2', code='2025-II', name='Semestre Académico 2025-II', start_date='2025-09-01', end_date='2025-12-26', status='Cerrado'),
        AcademicPeriod(id='per-2026-2', code='2026-II', name='Semestre Académico 2026-II', start_date='2026-08-17', end_date='2026-12-18', status='Activo'),
    ]
    db.session.add_all(periods)

    # 2. Carreras profesionales
    db.session.add_all([
        Career(id='car-sistemas', name='Ingeniería de Sistemas', faculty='Ingenierías'),
        Career(id='car-industrial', name='Ingeniería Industrial', faculty='Ingenierías'),
    ])

    # 3. Asignaturas
    subjects = [
        Subject(id='sub-prog1', code='IS-301', name='Programación I', school='Ingeniería de Sistemas', faculty='Ingenierías', semester='III', credits=4, weekly_hours=6, theory_hours=2, practice_hours=4),
        Subject(id='sub-mat', code='IM-202', name='Matemática Aplicada', school='Ingeniería de Sistemas', faculty='Ingenierías', semester='II', credits=4, weekly_hours=5, theory_hours=3, practice_hours=2),
        Subject(id='sub-est', code='IS-405', name='Estadística General', school='Ingeniería de Sistemas', faculty='Ingenierías', semester='IV', credits=3, weekly_hours=4, theory_hours=2, practice_hours=2),
        Subject(id='sub-met', code='IN-201', name='Metodología de la Investigación', school='Ingeniería Industrial', faculty='Ingenierías', semester='II', credits=3, weekly_hours=4, theory_hours=2, practice_hours=2),
        Subject(id='sub-bd', code='IS-502', name='Base de Datos I', school='Ingeniería de Sistemas', faculty='Ingenierías', semester='V', credits=4, weekly_hours=6, theory_hours=2, practice_hours=4),
        Subject(id='sub-alg', code='IS-204', name='Estructura de Datos', school='Ingeniería de Sistemas', faculty='Ingenierías', semester='II', credits=4, weekly_hours=4, theory_hours=2, practice_hours=2),
    ]
    db.session.add_all(subjects)

    # 4. Docentes
    teachers = [
        Teacher(
            id='doc-1', user_id='usr-doc-1', code='DOC-00125', full_name='Dr. Carlos Quispe Mamani',
            short_name='Dr. Carlos Quispe', email='carlos.quispe@unaj.edu.pe', phone='+51 951 234 567',
            school='Ingeniería de Sistemas', faculty='Ingenierías', category='Principal',
            labor_condition='Nombrado', academic_degree='Doctor en Ingeniería de Sistemas',
            specialty='Sistemas de Información y Algoritmos', max_weekly_hours=20, account_status='Activa',
        ),
        Teacher(
            id='doc-2', user_id='usr-doc-2', code='DOC-00148', full_name='Mg. Elena Apaza Condori',
            short_name='Mg. Elena Apaza', email='elena.apaza@unaj.edu.pe', phone='+51 951 445 812',
            school='Ingeniería de Sistemas', faculty='Ingenierías', category='Asociado',
            labor_condition='Nombrado', academic_degree='Magíster en Ciencias de la Computación',
            specialty='Gestión de Datos y Arquitecturas Cloud', max_weekly_hours=16, account_status='Activa',
        ),
        Teacher(
            id='doc-3', user_id=None, code='DOC-00203', full_name='Ing. Marco Antonio Luque Ticona',
            short_name='Ing. Marco Luque', email='marco.luque@unaj.edu.pe', phone='+51 952 678 190',
            school='Ingeniería Industrial', faculty='Ingenierías', category='Auxiliar',
            labor_condition='Contratado', academic_degree='Maestro en Ingeniería Industrial',
            specialty='Investigación Operativa y Calidad', max_weekly_hours=12, account_status='Activa',
        ),
    ]
    db.session.add_all(teachers)

    # 5. Estudiantes (datos ficticios)
    students_data = [
        ('est-1', 'usr-est-1', 'EST-23014', 'Flores Condori, Ana Lucía', 'ana.flores@est.unaj.edu.pe', 'Ingeniería de Sistemas', 'III'),
        ('est-2', None, 'EST-23027', 'Ramos Huanca, Diego Alejandro', 'diego.ramos@est.unaj.edu.pe', 'Ingeniería de Sistemas', 'III'),
        ('est-3', None, 'EST-23040', 'Sucari Mamani, María Fernanda', 'maria.sucari@est.unaj.edu.pe', 'Ingeniería de Sistemas', 'III'),
        ('est-4', None, 'EST-23053', 'Paredes Quispe, José Luis', 'jose.paredes@est.unaj.edu.pe', 'Ingeniería de Sistemas', 'III'),
        ('est-5', None, 'EST-23066', 'Choque Mamani, Valeria Sofía', 'valeria.choque@est.unaj.edu.pe', 'Ingeniería de Sistemas', 'III'),
        ('est-6', None, 'EST-23079', 'Quispe Ccallo, Luis Alberto', 'luis.quispe@est.unaj.edu.pe', 'Ingeniería de Sistemas', 'III'),
        ('est-7', None, 'EST-23092', 'Torres Apaza, Camila Beatriz', 'camila.torres@est.unaj.edu.pe', 'Ingeniería de Sistemas', 'III'),
        ('est-8', None, 'EST-23105', 'Ccallo Yucra, Marco Antonio', 'marco.ccallo@est.unaj.edu.pe', 'Ingeniería de Sistemas', 'III'),
        ('est-9', None, 'EST-23118', 'Ticona Vilca, Lucero Nayeli', 'lucero.ticona@est.unaj.edu.pe', 'Ingeniería Industrial', 'II'),
        ('est-10', None, 'EST-23131', 'Coila Hancco, Brayan Joel', 'brayan.coila@est.unaj.edu.pe', 'Ingeniería Industrial', 'II'),
    ]
    db.session.add_all([
        Student(id=sid, user_id=uid, code=code, full_name=name, email=email, school=sch, semester=sem, status='Activo')
        for sid, uid, code, name, email, sch, sem in students_data
    ])
    db.session.flush()

    # 6. Secciones y horarios
    sections_data = [
        CourseSection(
            id='sec-prog1', period_id='per-2026-2', subject_id='sub-prog1', teacher_id='doc-1', section_code='A',
            room='Lab. 204', schedule_text='Lun · Mié 08:00 – 11:00',
            schedule_blocks_json=json.dumps([
                {'dayIndex': 0, 'dayName': 'Lunes', 'startHour': 8, 'durationHours': 3, 'room': 'Lab. 204', 'type': 'Teoría'},
                {'dayIndex': 2, 'dayName': 'Miércoles', 'startHour': 8, 'durationHours': 3, 'room': 'Lab. 204', 'type': 'Laboratorio'},
            ]),
            max_capacity=35, status='En curso', color='blue', total_planned_sessions=16,
        ),
        CourseSection(
            id='sec-mat', period_id='per-2026-2', subject_id='sub-mat', teacher_id='doc-1', section_code='B',
            room='Aula 302', schedule_text='Mar 10:00 – 13:00 · Jue 10:00 – 12:00',
            schedule_blocks_json=json.dumps([
                {'dayIndex': 1, 'dayName': 'Martes', 'startHour': 10, 'durationHours': 3, 'room': 'Aula 302', 'type': 'Teoría'},
                {'dayIndex': 3, 'dayName': 'Jueves', 'startHour': 10, 'durationHours': 2, 'room': 'Aula 302', 'type': 'Práctica'},
            ]),
            max_capacity=35, status='En curso', color='indigo', total_planned_sessions=16,
            reprogrammed_note='Matemática Aplicada (Sec. B) se trasladó al Aula 302 por mantenimiento del Pabellón B. Vigente desde esta semana.',
        ),
        CourseSection(
            id='sec-est', period_id='per-2026-2', subject_id='sub-est', teacher_id='doc-1', section_code='A',
            room='Aula 108', schedule_text='Lun · Vie 14:00 – 16:00',
            schedule_blocks_json=json.dumps([
                {'dayIndex': 0, 'dayName': 'Lunes', 'startHour': 14, 'durationHours': 2, 'room': 'Aula 108', 'type': 'Teoría'},
                {'dayIndex': 4, 'dayName': 'Viernes', 'startHour': 14, 'durationHours': 2, 'room': 'Aula 108', 'type': 'Práctica'},
            ]),
            max_capacity=40, status='En curso', color='teal', total_planned_sessions=16,
        ),
        CourseSection(
            id='sec-met', period_id='per-2026-2', subject_id='sub-met', teacher_id='doc-1', section_code='A',
            room='Aula 211', schedule_text='Mié 16:00 – 18:00 · Sáb 09:00 – 11:00',
            schedule_blocks_json=json.dumps([
                {'dayIndex': 2, 'dayName': 'Miércoles', 'startHour': 16, 'durationHours': 2, 'room': 'Aula 211', 'type': 'Teoría'},
                {'dayIndex': 5, 'dayName': 'Sábado', 'startHour': 9, 'durationHours': 2, 'room': 'Aula 211', 'type': 'Práctica'},
            ]),
            max_capacity=35, status='En curso', color='sky', total_planned_sessions=16,
        ),
        CourseSection(
            id='sec-bd', period_id='per-2026-2', subject_id='sub-bd', teacher_id='doc-2', section_code='A',
            room='Lab. 206', schedule_text='Mar · Jue 15:00 – 18:00',
            schedule_blocks_json=json.dumps([
                {'dayIndex': 1, 'dayName': 'Martes', 'startHour': 15, 'durationHours': 3, 'room': 'Lab. 206', 'type': 'Teoría'},
                {'dayIndex': 3, 'dayName': 'Jueves', 'startHour': 15, 'durationHours': 3, 'room': 'Lab. 206', 'type': 'Laboratorio'},
            ]),
            max_capacity=30, status='En curso', color='blue', total_planned_sessions=16,
        ),
        CourseSection(
            id='sec-alg-25', period_id='per-2025-2', subject_id='sub-alg', teacher_id='doc-1', section_code='A',
            room='Lab. 202', schedule_text='Mar · Jue 08:00 – 10:00',
            schedule_blocks_json=json.dumps([
                {'dayIndex': 1, 'dayName': 'Martes', 'startHour': 8, 'durationHours': 2, 'room': 'Lab. 202', 'type': 'Teoría'},
                {'dayIndex': 3, 'dayName': 'Jueves', 'startHour': 8, 'durationHours': 2, 'room': 'Lab. 202', 'type': 'Laboratorio'},
            ]),
            max_capacity=35, status='Finalizado', color='indigo', total_planned_sessions=16,
        ),
    ]
    db.session.add_all(sections_data)
    db.session.flush()

    # 7. Matrículas por sección
    enroll_map = {
        'sec-prog1': ['est-1', 'est-2', 'est-3', 'est-4', 'est-5', 'est-6', 'est-7', 'est-8'],
        'sec-mat': ['est-1', 'est-2', 'est-3', 'est-4', 'est-5', 'est-6', 'est-7', 'est-8'],
        'sec-est': ['est-1', 'est-2', 'est-3', 'est-4', 'est-5', 'est-6', 'est-7', 'est-8'],
        'sec-met': ['est-1', 'est-4', 'est-5', 'est-7', 'est-9', 'est-10'],
        'sec-bd': ['est-1', 'est-2', 'est-3', 'est-5', 'est-6'],
        'sec-alg-25': ['est-1', 'est-2', 'est-3', 'est-4', 'est-5', 'est-6'],
    }
    for sec_id, st_ids in enroll_map.items():
        for st_id in st_ids:
            db.session.add(Enrollment(id=f'enr-{uuid.uuid4().hex[:8]}', section_id=sec_id, student_id=st_id))

    # 8. Sílabos
    db.session.add_all([
        Syllabus(
            id='syl-prog1', section_id='sec-prog1', period_code='2026-II', status='Aprobado',
            updated_at='2026-11-12', last_modified_label='12 nov, 09:42 a. m.',
            uploaded_file_name='Silabo_IS301_ProgramacionI_2026-II.pdf',
            sections_json=json.dumps({
                'generalData': 'Asignatura: Programación I (IS-301) · Escuela: Ingeniería de Sistemas · Semestre III · 4 créditos · 6 horas semanales.',
                'summary': 'Curso teórico-práctico orientado a desarrollar el pensamiento lógico-computacional mediante el diseño de algoritmos y programación estructurada.',
                'competencies': 'Construye soluciones algorítmicas modulares aplicando estructuras de control, funciones y arreglos con buenas prácticas de codificación.',
                'learningOutcomes': 'Al finalizar la asignatura, el estudiante implementa programas funcionales y depurados para resolver problemas de ingeniería.',
                'didacticUnits': 'Unidad I: Fundamentos de algoritmos · Unidad II: Estructuras selectivas · Unidad III: Estructuras repetitivas y arreglos · Unidad IV: Modularidad.',
                'contents': 'Variables, operadores, condicionales anidadas, bucles for/while, vectores, matrices, funciones y paso de parámetros.',
                'teachingStrategies': 'Aprendizaje basado en problemas (ABP), laboratorio guiado en aula y codificación colaborativa.',
                'evaluationSystem': 'Práctica 1 (20%) + Práctica 2 (20%) + Trabajo de Investigación (20%) + Examen Final (40%). Nota mínima aprobatoria: 11.',
                'bibliography': 'Joyanes Aguilar, L. (2020). Fundamentos de Programación. McGraw-Hill. Deitel, P. (2021). Cómo programar en C/Python.',
            }, ensure_ascii=False),
        ),
        Syllabus(
            id='syl-mat', section_id='sec-mat', period_code='2026-II', status='Pendiente de revisión',
            updated_at='2026-11-10', last_modified_label='10 nov, 04:15 p. m.',
            uploaded_file_name='Silabo_IM202_MatematicaAplicada_2026-II.pdf',
            sections_json=json.dumps({
                'generalData': 'Asignatura: Matemática Aplicada (IM-202) · Escuela: Ingeniería de Sistemas · Semestre II · 4 créditos.',
                'summary': 'Desarrolla modelos matemáticos basados en álgebra lineal, cálculo diferencial de varias variables y ecuaciones diferenciales.',
                'competencies': 'Modela fenómenos de ingeniería utilizando herramientas del cálculo multivariable y matrices.',
                'learningOutcomes': 'Resuelve sistemas lineales y problemas de optimización aplicados a sistemas de información.',
                'didacticUnits': 'Unidad I: Matrices y determinantes · Unidad II: Derivadas parciales · Unidad III: Integrales múltiples · Unidad IV: Ecuaciones diferenciales.',
                'contents': 'Operaciones matriciales, eigenvalores, gradiente, jacobiano, integrales dobles y ecuaciones lineales de primer orden.',
                'teachingStrategies': 'Exposición dialogada, resolución de casos aplicados y talleres semanales.',
                'evaluationSystem': 'Práctica 1 (20%) + Práctica 2 (20%) + Trabajo Aplicado (20%) + Examen Final (40%).',
                'bibliography': '',
            }, ensure_ascii=False),
        ),
        Syllabus(
            id='syl-est', section_id='sec-est', period_code='2026-II', status='Observado',
            updated_at='2026-11-15', last_modified_label='15 nov, 11:20 a. m.',
            observations='Dirección de Escuela: Se requiere detallar los instrumentos de evaluación formativa en "Sistema de evaluación" y completar la bibliografía reciente.',
            sections_json=json.dumps({
                'generalData': 'Asignatura: Estadística General (IS-405) · Escuela: Ingeniería de Sistemas · Semestre IV · 3 créditos.',
                'summary': 'Introduce métodos de estadística descriptiva, probabilidades y distribuciones para análisis cuantitativo de datos.',
                'competencies': 'Analiza e interpreta conjuntos de datos reales mediante indicadores descriptivos y modelos probabilísticos.',
                'learningOutcomes': 'Elabora informes estadísticos rigurosos usando software estadístico.',
                'didacticUnits': 'Unidad I: Organización de datos · Unidad II: Medidas de tendencia y dispersión · Unidad III: Probabilidades · Unidad IV: Pruebas de hipótesis.',
                'contents': 'Tablas de frecuencia, varianza, desviación estándar, teorema de Bayes, distribución normal y t-Student.',
                'teachingStrategies': '',
                'evaluationSystem': '',
                'bibliography': '',
            }, ensure_ascii=False),
        ),
        Syllabus(
            id='syl-met', section_id='sec-met', period_code='2026-II', status='Borrador',
            updated_at='2026-11-05', last_modified_label='05 nov, 02:08 p. m.',
            sections_json=json.dumps({
                'generalData': 'Asignatura: Metodología de la Investigación (IN-201) · Escuela: Ingeniería Industrial · Semestre II · 3 créditos.',
                'summary': 'Brinda los fundamentos epistemológicos y metodológicos para formular proyectos de investigación científica y tecnológica.',
                'competencies': 'Formula el planteamiento del problema, marco teórico y diseño metodológico según normativa UNAJ.',
                'learningOutcomes': '', 'didacticUnits': '', 'contents': '', 'teachingStrategies': '', 'evaluationSystem': '', 'bibliography': '',
            }, ensure_ascii=False),
        ),
        Syllabus(
            id='syl-bd', section_id='sec-bd', period_code='2026-II', status='Aprobado',
            updated_at='2026-11-08', last_modified_label='08 nov, 10:15 a. m.',
            sections_json=json.dumps({
                'generalData': 'Asignatura: Base de Datos I (IS-502) · Escuela: Ingeniería de Sistemas · Semestre V.',
                'summary': 'Diseño conceptual, lógico y físico de bases de datos relacionales usando SQL.',
                'competencies': 'Diseña bases de datos normalizadas y consultas eficientes.',
                'learningOutcomes': 'Implementa esquemas relacionales completos en PostgreSQL.',
                'didacticUnits': 'Unidad I: Modelo E-R · Unidad II: Normalización · Unidad III: SQL DDL/DML · Unidad IV: Transacciones.',
                'contents': 'Diagramas entidad-relación, 1FN-3FN, joins, vistas e índices.',
                'teachingStrategies': 'Laboratorio práctico y proyecto integrador.',
                'evaluationSystem': 'Prácticas (40%) + Proyecto (20%) + Examen Final (40%).',
                'bibliography': 'Silberschatz, A. (2020). Fundamentos de Bases de Datos.',
            }, ensure_ascii=False),
        ),
    ])

    # 9. Sesiones de clase
    db.session.add_all([
        ClassSession(id='ses-1', section_id='sec-prog1', session_number=10, date='2026-11-09', unit='Unidad III · Estructuras repetitivas y arreglos', topic='Arreglos unidimensionales y búsqueda secuencial', activities='Resolución guiada de 4 ejercicios en laboratorio.', strategy='Laboratorio guiado', evidence='Guia_Lab09.zip', progress_percent=62, observations='Buen ritmo de participación.'),
        ClassSession(id='ses-2', section_id='sec-prog1', session_number=11, date='2026-11-11', unit='Unidad III · Estructuras repetitivas y arreglos', topic='Matrices bidimensionales y algoritmos de ordenamiento', activities='Implementación de método burbuja y suma de matrices.', strategy='Aprendizaje basado en problemas', evidence='Guia_Lab11.pdf', progress_percent=68, observations='Se reforzó manejo de índices.'),
        ClassSession(id='ses-3', section_id='sec-mat', session_number=12, date='2026-11-12', unit='Unidad II · Derivadas parciales', topic='Funciones de varias variables y plano tangente', activities='Exposición teórica y desarrollo de hoja de ejercicios N° 06.', strategy='Clase demostrativa', evidence='Diapositivas_S12.pdf', progress_percent=75, observations='Aula 302 habilitada sin inconvenientes.'),
        ClassSession(id='ses-4', section_id='sec-est', session_number=8, date='2026-11-13', unit='Unidad II · Medidas de tendencia y dispersión', topic='Varianza, desviación estándar y coeficiente de variación', activities='Análisis comparativo con datos simulados.', strategy='Trabajo colaborativo', evidence='Taller_S08.xlsx', progress_percent=50, observations='Queda pendiente revisar trabajo grupal.'),
        ClassSession(id='ses-5', section_id='sec-met', session_number=13, date='2026-11-14', unit='Unidad III · Diseño metodológico', topic='Operacionalización de variables e instrumentos', activities='Revisión de matrices de consistencia por equipos.', strategy='Asesoría de taller', evidence='Matriz_v2.docx', progress_percent=81, observations='Todos los grupos presentaron avance.'),
    ])

    # 10. Asistencias históricas
    att_sessions = [
        ('att-prog1-1', 'sec-prog1', '2026-11-11', '11 nov, 08:25 a. m.', True, {
            'est-1': ('Presente', '07:55 a. m.', ''), 'est-2': ('Presente', '07:58 a. m.', ''),
            'est-3': ('Tardanza', '08:16 a. m.', '16 min de retraso'), 'est-4': ('Presente', '07:54 a. m.', ''),
            'est-5': ('Falta', '—', 'Inasistencia sin aviso'), 'est-6': ('Presente', '07:59 a. m.', ''),
            'est-7': ('Falta', '—', ''), 'est-8': ('Justificado', '—', 'Constancia médica'),
        }),
        ('att-prog1-2', 'sec-prog1', '2026-11-09', '09 nov, 08:30 a. m.', True, {
            'est-1': ('Presente', '07:56 a. m.', ''), 'est-2': ('Presente', '07:57 a. m.', ''),
            'est-3': ('Presente', '07:55 a. m.', ''), 'est-4': ('Falta', '—', ''),
            'est-5': ('Falta', '—', ''), 'est-6': ('Presente', '08:00 a. m.', ''),
            'est-7': ('Falta', '—', ''), 'est-8': ('Presente', '07:59 a. m.', ''),
        }),
        ('att-prog1-3', 'sec-prog1', '2026-11-16', '16 nov, 08:18 a. m.', False, {
            'est-1': ('Presente', '07:55 a. m.', ''), 'est-2': ('Presente', '07:56 a. m.', ''),
            'est-3': ('Tardanza', '08:17 a. m.', ''), 'est-4': ('Presente', '07:53 a. m.', ''),
            'est-5': ('Falta', '—', 'Segunda inasistencia'), 'est-6': ('Presente', '07:58 a. m.', ''),
            'est-7': ('Presente', '07:59 a. m.', ''), 'est-8': ('Justificado', '—', 'Representación estudiantil'),
        }),
        ('att-mat-1', 'sec-mat', '2026-11-12', '12 nov, 10:20 a. m.', True, {
            'est-1': ('Presente', '09:58 a. m.', ''), 'est-2': ('Presente', '09:57 a. m.', ''),
            'est-3': ('Presente', '09:55 a. m.', ''), 'est-4': ('Tardanza', '10:15 a. m.', ''),
            'est-5': ('Presente', '09:59 a. m.', ''), 'est-6': ('Falta', '—', ''),
            'est-7': ('Presente', '09:54 a. m.', ''), 'est-8': ('Presente', '09:59 a. m.', ''),
        }),
    ]
    for att_id, sec_id, date_val, saved_at, confirmed, entries in att_sessions:
        db.session.add(AttendanceSession(id=att_id, section_id=sec_id, date=date_val, saved_at=saved_at, is_confirmed=confirmed))
    db.session.flush()
    for att_id, sec_id, date_val, saved_at, confirmed, entries in att_sessions:
        for st_id, (st_status, entry_t, obs) in entries.items():
            db.session.add(AttendanceDetail(
                id=f'atd-{uuid.uuid4().hex[:8]}', attendance_session_id=att_id, student_id=st_id,
                status=st_status, entry_time=entry_t, observation=obs,
            ))

    # 11. Evaluaciones y notas
    evals = [
        Evaluation(id='ev-p1-1', section_id='sec-prog1', name='Evaluación 1 · Práctica Calificada', activity_type='Práctica', unit='Unidad I', scheduled_date='2026-10-05', weight=20, status='Calificada'),
        Evaluation(id='ev-p1-2', section_id='sec-prog1', name='Evaluación 2 · Laboratorio Modular', activity_type='Práctica', unit='Unidad II', scheduled_date='2026-10-26', weight=20, status='Calificada'),
        Evaluation(id='ev-p1-3', section_id='sec-prog1', name='Evaluación 3 · Trabajo Aplicado', activity_type='Trabajo', unit='Unidad III', scheduled_date='2026-11-18', weight=20, status='En evaluación'),
        Evaluation(id='ev-p1-4', section_id='sec-prog1', name='Examen Final', activity_type='Examen', unit='Unidad IV', scheduled_date='2026-12-11', weight=40, status='Programada'),
        Evaluation(id='ev-mat-1', section_id='sec-mat', name='Evaluación 1 · Práctica Matrices', activity_type='Práctica', unit='Unidad I', scheduled_date='2026-10-08', weight=25, status='Calificada'),
        Evaluation(id='ev-mat-2', section_id='sec-mat', name='Evaluación 2 · Taller Derivadas', activity_type='Trabajo', unit='Unidad II', scheduled_date='2026-11-05', weight=25, status='Calificada'),
        Evaluation(id='ev-mat-3', section_id='sec-mat', name='Evaluación 3 · Práctica Integrales', activity_type='Práctica', unit='Unidad III', scheduled_date='2026-11-24', weight=20, status='En evaluación'),
        Evaluation(id='ev-mat-4', section_id='sec-mat', name='Examen Final', activity_type='Examen', unit='Unidad IV', scheduled_date='2026-12-14', weight=30, status='Programada'),
        Evaluation(id='ev-est-1', section_id='sec-est', name='Evaluación 1 · Descriptiva', activity_type='Práctica', unit='Unidad I', scheduled_date='2026-10-12', weight=20, status='Calificada'),
        Evaluation(id='ev-est-2', section_id='sec-est', name='Evaluación 2 · Dispersión', activity_type='Práctica', unit='Unidad II', scheduled_date='2026-11-02', weight=20, status='Calificada'),
        Evaluation(id='ev-est-3', section_id='sec-est', name='Evaluación 3 · Informe Estadístico', activity_type='Trabajo', unit='Unidad III', scheduled_date='2026-11-27', weight=25, status='Programada'),
        Evaluation(id='ev-est-4', section_id='sec-est', name='Examen Final', activity_type='Examen', unit='Unidad IV', scheduled_date='2026-12-15', weight=35, status='Programada'),
        Evaluation(id='ev-met-1', section_id='sec-met', name='Evaluación 1 · Planteamiento', activity_type='Trabajo', unit='Unidad I', scheduled_date='2026-10-14', weight=25, status='Calificada'),
        Evaluation(id='ev-met-2', section_id='sec-met', name='Evaluación 2 · Marco Teórico', activity_type='Trabajo', unit='Unidad II', scheduled_date='2026-11-04', weight=25, status='Calificada'),
        Evaluation(id='ev-met-3', section_id='sec-met', name='Evaluación 3 · Matriz Metodológica', activity_type='Práctica', unit='Unidad III', scheduled_date='2026-11-25', weight=25, status='Calificada'),
        Evaluation(id='ev-met-4', section_id='sec-met', name='Sustentación Final', activity_type='Examen', unit='Unidad IV', scheduled_date='2026-12-12', weight=25, status='Calificada'),
        Evaluation(id='ev-bd-1', section_id='sec-bd', name='Evaluación 1 · Modelado ER', activity_type='Práctica', unit='Unidad I', scheduled_date='2026-10-12', weight=25, status='Programada'),
        Evaluation(id='ev-bd-2', section_id='sec-bd', name='Evaluación 2 · Normalización y SQL', activity_type='Trabajo', unit='Unidad II', scheduled_date='2026-11-08', weight=25, status='Programada'),
        Evaluation(id='ev-bd-3', section_id='sec-bd', name='Evaluación 3 · Consultas Avanzadas', activity_type='Práctica', unit='Unidad III', scheduled_date='2026-11-28', weight=20, status='Programada'),
        Evaluation(id='ev-bd-4', section_id='sec-bd', name='Examen Final', activity_type='Examen', unit='Unidad IV', scheduled_date='2026-12-15', weight=30, status='Programada'),
    ]
    db.session.add_all(evals)
    db.session.flush()

    db.session.add_all([
        SectionGradeMeta(id='gm-prog1', section_id='sec-prog1', published=False),
        SectionGradeMeta(id='gm-mat', section_id='sec-mat', published=True, published_at='14 nov, 2026'),
        SectionGradeMeta(id='gm-est', section_id='sec-est', published=False),
        SectionGradeMeta(id='gm-met', section_id='sec-met', published=True, published_at='15 nov, 2026'),
        SectionGradeMeta(id='gm-bd', section_id='sec-bd', published=False),
    ])

    seed_scores = {
        'ev-p1-1': {'est-1': 17, 'est-2': 14, 'est-3': 18, 'est-4': 12, 'est-5': 16, 'est-6': 9, 'est-7': 19, 'est-8': 15},
        'ev-p1-2': {'est-1': 15, 'est-2': 16, 'est-3': 15, 'est-4': 12, 'est-5': 17, 'est-6': 10, 'est-7': 18, 'est-8': 14},
        'ev-p1-3': {'est-1': 18, 'est-2': 15, 'est-3': 17, 'est-4': 14, 'est-5': 19, 'est-6': 10, 'est-7': 16, 'est-8': None},
        'ev-p1-4': {'est-1': 16, 'est-2': 14, 'est-3': 16, 'est-4': 12, 'est-5': 15, 'est-6': 9, 'est-7': 19, 'est-8': 15},
        'ev-mat-1': {'est-1': 16, 'est-2': 13, 'est-3': 17, 'est-4': 10, 'est-5': 15, 'est-6': 11, 'est-7': 18, 'est-8': 14},
        'ev-mat-2': {'est-1': 15, 'est-2': 14, 'est-3': 18, 'est-4': 9, 'est-5': 14, 'est-6': 12, 'est-7': 17, 'est-8': 13},
        'ev-mat-3': {'est-1': 16, 'est-2': 13, 'est-3': 17, 'est-4': 11, 'est-5': 15, 'est-6': 11, 'est-7': 18, 'est-8': 14},
        'ev-mat-4': {'est-1': 15, 'est-2': 14, 'est-3': 17, 'est-4': 10, 'est-5': 15, 'est-6': 12, 'est-7': 18, 'est-8': 13},
        'ev-est-1': {'est-1': 15, 'est-2': 12, 'est-3': 17, 'est-4': 11, 'est-5': 14, 'est-6': 9, 'est-7': 18, 'est-8': 13},
        'ev-est-2': {'est-1': 16, 'est-2': 13, 'est-3': 16, 'est-4': 10, 'est-5': 15, 'est-6': 10, 'est-7': 17, 'est-8': 14},
        'ev-est-3': {'est-1': 14, 'est-2': 12, 'est-3': 18, 'est-4': 11, 'est-5': 14, 'est-6': 9, 'est-7': 18, 'est-8': 13},
        'ev-est-4': {'est-1': 15, 'est-2': 12, 'est-3': 17, 'est-4': 10, 'est-5': 15, 'est-6': 8, 'est-7': 17, 'est-8': 14},
        'ev-met-1': {'est-1': 18, 'est-4': 13, 'est-5': 16, 'est-7': 19, 'est-9': 15, 'est-10': 12},
        'ev-met-2': {'est-1': 17, 'est-4': 14, 'est-5': 16, 'est-7': 18, 'est-9': 15, 'est-10': 11},
        'ev-met-3': {'est-1': 18, 'est-4': 13, 'est-5': 17, 'est-7': 19, 'est-9': 16, 'est-10': 12},
        'ev-met-4': {'est-1': 18, 'est-4': 14, 'est-5': 16, 'est-7': 19, 'est-9': 15, 'est-10': 12},
    }
    for ev_id, st_map in seed_scores.items():
        for st_id, score in st_map.items():
            db.session.add(GradeRecord(id=f'grd-{uuid.uuid4().hex[:8]}', evaluation_id=ev_id, student_id=st_id, score=score))

    # 12. Actas
    db.session.add_all([
        Act(id='act-prog1', section_id='sec-prog1', period_code='2026-II', generated_date='—', status='Pendiente de revisión'),
        Act(id='act-mat', section_id='sec-mat', period_code='2026-II', generated_date='15 nov, 2026', status='Lista para cierre'),
        Act(id='act-est', section_id='sec-est', period_code='2026-II', generated_date='14 nov, 2026', status='Observada', observation_note='Falta confirmar el examen rezagado de la Unidad II antes del cierre oficial.'),
        Act(id='act-met', section_id='sec-met', period_code='2026-II', generated_date='15 nov, 2026', status='Lista para cierre'),
        Act(id='act-bd', section_id='sec-bd', period_code='2026-II', generated_date='—', status='Pendiente de revisión'),
    ])

    # 13. Notificaciones
    db.session.add_all([
        Notification(id='not-1', user_role='docente', text='Tiene un acta pendiente de revisión', detail='Programación I · Sección A · Periodo 2026-II', time_label='Hace 20 min', kind='warning', read=False, target_page='Actas'),
        Notification(id='not-2', user_role='docente', text='Debe registrar la sesión de Programación I', detail='Sesión 12 · Unidad III pendiente de registro', time_label='Hace 2 h', kind='info', read=False, target_page='Sesiones de clase'),
        Notification(id='not-3', user_role='docente', text='El plazo para ingresar notas vence mañana', detail='Matemática Aplicada · Evaluación 3', time_label='Ayer', kind='warning', read=False, target_page='Evaluaciones y notas'),
        Notification(id='not-4', user_role='docente', text='Su sílabo fue observado', detail='Estadística General · Revisar comentarios de Dirección', time_label='Ayer', kind='error', read=False, target_page='Sílabos'),
        Notification(id='not-5', user_role='docente', text='Se modificó el horario de Matemática Aplicada', detail='Traslado al Aula 302 · Jueves 10:00 – 12:00', time_label='12 nov', kind='success', read=True, target_page='Mi horario'),
    ])

    # 14. Bitácora inicial
    db.session.add(AuditLog(
        id='aud-seed-1', user_id='usr-adm-1', actor_name='Ing. Sofía Condori Apaza', actor_role='admin',
        action='SEED', entity_type='System', entity_id='2026-II',
        detail='Inicialización del periodo académico 2026-II con carga docente, matrícula y sílabos base.',
        created_at=utc_now_iso(),
    ))

    db.session.commit()


def ensure_career_catalog() -> None:
    """Backfill the career catalog from existing academic records."""
    schools: dict[str, tuple[str, str]] = {}
    for model in (Subject, Teacher, Student):
        for record in model.query.filter_by(is_active=True).all():
            name = (record.school or '').strip()
            if name:
                faculty = (getattr(record, 'faculty', '') or 'Ingenierías').strip()
                schools.setdefault(name.casefold(), (name, faculty))

    existing = {career.name.strip().casefold() for career in Career.query.all()}
    added = False
    for key, (name, faculty) in schools.items():
        if key in existing:
            continue
        db.session.add(Career(
            id=f'car-{uuid.uuid4().hex[:12]}',
            name=name,
            faculty=faculty,
            is_active=True,
        ))
        added = True
    if added:
        db.session.commit()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description='Poblar base de datos SQLite de SIGAD UNAJ.')
    parser.add_argument('--reset', action='store_true', help='Recreate all tables before seeding.')
    args = parser.parse_args()

    from backend import create_app
    app = create_app()
    with app.app_context():
        seed_database(reset=args.reset)
        print('Base de datos SQLite poblada correctamente (instance/sigad_unaj.db).')
