import io
import json
import math
from xml.sax.saxutils import escape as xml_escape
from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from sqlalchemy.orm import joinedload
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import cm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from .extensions import db
from .time_utils import format_lima_timestamp
from .models import (
    AcademicPeriod,
    Act,
    AttendanceDetail,
    AttendanceSession,
    ClassSession,
    CourseSection,
    Enrollment,
    Evaluation,
    GradeRecord,
    SectionGradeMeta,
    Student,
    Subject,
    Syllabus,
    Teacher,
)

REPORT_TITLES = {
    'avance_silabico': 'Reporte de Avance Silábico por Asignatura',
    'asistencia': 'Reporte de Asistencia por Estudiante y Sección',
    'actas_notas': 'Reporte de Actas de Notas',
    'rendimiento': 'Reporte de Rendimiento por Asignatura',
    'carga_docente': 'Reporte de Carga Académica por Docente',
    'horario': 'Reporte de Horario Docente',
    'cursos_dictados': 'Reporte de Cursos Dictados',
}


def _calc_syllabus_percent(syllabus: Syllabus | None) -> int:
    if not syllabus:
        return 0
    try:
        sections = json.loads(syllabus.sections_json or '{}')
    except json.JSONDecodeError:
        return 0
    if not isinstance(sections, dict) or len(sections) == 0:
        return 0
    filled = sum(1 for v in sections.values() if isinstance(v, str) and len(v.strip()) >= 12)
    return round((filled / 9) * 100)


def _calc_student_weighted_result(
    student_id: str, evals: list[Evaluation], grades_map: dict
) -> tuple[float | None, bool, str]:
    """Unified weighted average rule matching frontend calculations.ts."""
    if not evals:
        return None, True, 'Pendiente'
    total_weight = sum(ev.weight for ev in evals)
    if total_weight <= 0:
        return None, True, 'Pendiente'
    weighted = 0.0
    has_any = False
    has_missing = False
    for ev in evals:
        val = grades_map.get((ev.id, student_id))
        if val is None or not math.isfinite(float(val)):
            has_missing = True
            continue
        has_any = True
        clamped = min(20.0, max(0.0, float(val)))
        weighted += clamped * (ev.weight / 100.0)
    if not has_any:
        return None, True, 'Pendiente'
    average = round(weighted, 1)
    if average >= 11:
        status = 'Aprobado'
    elif has_missing:
        status = 'Pendiente'
    else:
        status = 'Desaprobado'
    return average, has_missing, status


def _calc_student_weighted_average(student_id: str, evals: list[Evaluation], grades_map: dict) -> float | None:
    avg, _, _ = _calc_student_weighted_result(student_id, evals, grades_map)
    return avg


def _sanitize_excel_cell(val: str | int | float) -> str | int | float:
    if isinstance(val, str) and val and val[0] in ('=', '+', '-', '@', '\t', '\r'):
        return f"'{val}"
    return val


def build_report_data(
    report_type: str,
    period_code: str = '2026-II',
    section_id: str = '',
    school: str = '',
    date_from: str = '',
    date_to: str = '',
    teacher_id: str | None = None,
) -> tuple[str, list[str], list[list[str | int | float]]]:
    title = REPORT_TITLES.get(report_type, 'Reporte Académico SIGAD UNAJ')

    sections_q = CourseSection.query.options(
        joinedload(CourseSection.subject),
        joinedload(CourseSection.teacher),
        joinedload(CourseSection.period),
    ).filter_by(is_active=True)

    period_missing = False
    if period_code and period_code != 'Todos':
        period = AcademicPeriod.query.filter_by(code=period_code, is_active=True).first()
        if period:
            sections_q = sections_q.filter(CourseSection.period_id == period.id)
        else:
            period_missing = True
    if section_id:
        sections_q = sections_q.filter(CourseSection.id == section_id)
    if teacher_id:
        sections_q = sections_q.filter(CourseSection.teacher_id == teacher_id)

    sections = [] if period_missing else sections_q.all()
    if school and school != 'Todas las escuelas':
        sections = [s for s in sections if s.subject and s.subject.school == school]

    sec_ids = [s.id for s in sections]
    rows: list[list[str | int | float]] = []

    if report_type == 'avance_silabico':
        headers = [
            'Código', 'Asignatura', 'Escuela', 'Sección', 'Docente',
            'Sesiones', 'Estado Sílabo', 'Completitud Sílabo (%)', 'Avance Sesiones (%)',
        ]
        if sec_ids:
            syllabi_by_sec = {
                syl.section_id: syl
                for syl in Syllabus.query.filter(Syllabus.section_id.in_(sec_ids)).all()
            }
            ses_q = ClassSession.query.filter(
                ClassSession.section_id.in_(sec_ids),
                ClassSession.is_active.is_(True),
            )
            if date_from:
                ses_q = ses_q.filter(ClassSession.date >= date_from)
            if date_to:
                ses_q = ses_q.filter(ClassSession.date <= date_to)
            sessions_by_sec: dict[str, list[ClassSession]] = {}
            for ses in ses_q.all():
                sessions_by_sec.setdefault(ses.section_id, []).append(ses)

            for sec in sections:
                syl = syllabi_by_sec.get(sec.id)
                sessions = sessions_by_sec.get(sec.id, [])
                planned = sec.total_planned_sessions or 16
                max_prog = max([s.progress_percent for s in sessions], default=0)
                ratio_pct = min(100, round((len(sessions) / planned) * 100)) if planned else 0
                ses_pct = max(max_prog, ratio_pct)
                syl_pct = _calc_syllabus_percent(syl)
                rows.append([
                    sec.subject.code if sec.subject else '',
                    sec.subject.name if sec.subject else '',
                    sec.subject.school if sec.subject else '',
                    sec.section_code,
                    sec.teacher.short_name if sec.teacher else '',
                    f'{len(sessions)}/{planned}',
                    syl.status if syl else 'Sin registrar',
                    f'{syl_pct}%',
                    f'{ses_pct}%',
                ])

    elif report_type == 'asistencia':
        headers = ['Código Est.', 'Estudiante', 'Asignatura', 'Sección', 'Sesiones', 'Presentes', 'Tardanzas', 'Faltas', '% Asistencia', 'Estado']
        if sec_ids:
            att_q = AttendanceSession.query.options(
                joinedload(AttendanceSession.details)
            ).filter(AttendanceSession.section_id.in_(sec_ids))
            if date_from:
                att_q = att_q.filter(AttendanceSession.date >= date_from)
            if date_to:
                att_q = att_q.filter(AttendanceSession.date <= date_to)
            att_by_sec: dict[str, list[AttendanceSession]] = {}
            for att in att_q.all():
                att_by_sec.setdefault(att.section_id, []).append(att)

            enrolls_all = Enrollment.query.filter(
                Enrollment.section_id.in_(sec_ids),
                Enrollment.is_active.is_(True),
            ).all()
            enrolls_by_sec: dict[str, list[Enrollment]] = {}
            student_ids: set[str] = set()
            for enr in enrolls_all:
                enrolls_by_sec.setdefault(enr.section_id, []).append(enr)
                student_ids.add(enr.student_id)
            students_by_id = (
                {st.id: st for st in Student.query.filter(Student.id.in_(student_ids), Student.is_active.is_(True)).all()}
                if student_ids
                else {}
            )

            for sec in sections:
                att_sessions = att_by_sec.get(sec.id, [])
                enrolls = enrolls_by_sec.get(sec.id, [])
                for enr in enrolls:
                    student = students_by_id.get(enr.student_id)
                    if not student:
                        continue
                    p = t = f = j = 0
                    for att in att_sessions:
                        det = next((d for d in att.details if d.student_id == student.id), None)
                        if not det:
                            continue
                        if det.status == 'Presente':
                            p += 1
                        elif det.status == 'Tardanza':
                            t += 1
                        elif det.status == 'Falta':
                            f += 1
                        elif det.status == 'Justificado':
                            j += 1
                    total = len(att_sessions)
                    if total == 0:
                        rate_lbl = 'Sin registros'
                        risk = 'Sin registros'
                    else:
                        rate = round(((p + t + j) / total) * 100)
                        rate_lbl = f'{rate}%'
                        risk = 'En riesgo' if (f >= 2 or rate < 80) else 'Regular'
                    rows.append([
                        student.code,
                        student.full_name,
                        sec.subject.name if sec.subject else '',
                        sec.section_code,
                        total,
                        p,
                        t,
                        f,
                        rate_lbl,
                        risk,
                    ])

    elif report_type == 'actas_notas':
        headers = ['Código', 'Asignatura', 'Sección', 'Periodo', 'Estudiantes', 'Aprobados', 'Desaprobados', 'Estado Acta', 'Código Verificación']
        if sec_ids:
            acts_by_sec = {a.section_id: a for a in Act.query.filter(Act.section_id.in_(sec_ids)).all()}
            evals_all = Evaluation.query.filter(Evaluation.section_id.in_(sec_ids), Evaluation.is_active.is_(True)).all()
            evals_by_sec: dict[str, list[Evaluation]] = {}
            for ev in evals_all:
                evals_by_sec.setdefault(ev.section_id, []).append(ev)
            enrolls_all = Enrollment.query.filter(Enrollment.section_id.in_(sec_ids), Enrollment.is_active.is_(True)).all()
            enrolls_by_sec: dict[str, list[Enrollment]] = {}
            for enr in enrolls_all:
                enrolls_by_sec.setdefault(enr.section_id, []).append(enr)
            all_eval_ids = [e.id for e in evals_all]
            grades_all = GradeRecord.query.filter(GradeRecord.evaluation_id.in_(all_eval_ids)).all() if all_eval_ids else []
            gmap = {(g.evaluation_id, g.student_id): g.score for g in grades_all}

            for sec in sections:
                act = acts_by_sec.get(sec.id)
                evals = evals_by_sec.get(sec.id, [])
                enrolls = enrolls_by_sec.get(sec.id, [])
                approved = failed = 0
                for enr in enrolls:
                    avg, _, status = _calc_student_weighted_result(enr.student_id, evals, gmap)
                    if avg is None:
                        continue
                    if status == 'Aprobado':
                        approved += 1
                    elif status == 'Desaprobado':
                        failed += 1
                rows.append([
                    sec.subject.code if sec.subject else '',
                    sec.subject.name if sec.subject else '',
                    sec.section_code,
                    sec.period.code if sec.period else '',
                    len(enrolls),
                    approved,
                    failed,
                    act.status if act else 'Sin acta',
                    act.verification_code or '—' if act else '—',
                ])

    elif report_type == 'rendimiento':
        headers = [
            'Código', 'Asignatura', 'Sección', 'Matriculados', 'Evaluaciones',
            'Promedio General', 'Nota Mín.', 'Nota Máx.', 'Tasa Aprobación',
        ]
        if sec_ids:
            evals_q = Evaluation.query.filter(
                Evaluation.section_id.in_(sec_ids),
                Evaluation.is_active.is_(True),
            )
            if date_from:
                evals_q = evals_q.filter(Evaluation.scheduled_date >= date_from)
            if date_to:
                evals_q = evals_q.filter(Evaluation.scheduled_date <= date_to)
            evals_all = evals_q.all()
            evals_by_sec: dict[str, list[Evaluation]] = {}
            for ev in evals_all:
                evals_by_sec.setdefault(ev.section_id, []).append(ev)
            enrolls_all = Enrollment.query.filter(Enrollment.section_id.in_(sec_ids), Enrollment.is_active.is_(True)).all()
            enrolls_by_sec: dict[str, list[Enrollment]] = {}
            for enr in enrolls_all:
                enrolls_by_sec.setdefault(enr.section_id, []).append(enr)
            all_eval_ids = [e.id for e in evals_all]
            grades_all = GradeRecord.query.filter(GradeRecord.evaluation_id.in_(all_eval_ids)).all() if all_eval_ids else []
            gmap = {(g.evaluation_id, g.student_id): g.score for g in grades_all}
            date_filtered = bool(date_from or date_to)

            for sec in sections:
                evals = evals_by_sec.get(sec.id, [])
                enrolls = enrolls_by_sec.get(sec.id, [])
                avgs: list[float] = []
                for enr in enrolls:
                    if not date_filtered:
                        avg = _calc_student_weighted_average(enr.student_id, evals, gmap)
                    else:
                        w_sum = 0.0
                        w_total = 0.0
                        for ev in evals:
                            val = gmap.get((ev.id, enr.student_id))
                            if val is None or not math.isfinite(float(val)):
                                continue
                            clamped = min(20.0, max(0.0, float(val)))
                            w_sum += clamped * ev.weight
                            w_total += ev.weight
                        avg = round(w_sum / w_total, 1) if w_total > 0 else None
                    if avg is not None:
                        avgs.append(avg)
                if avgs:
                    mean_avg = round(sum(avgs) / len(avgs), 1)
                    min_g = min(avgs)
                    max_g = max(avgs)
                    pass_rate = f'{round((sum(1 for a in avgs if a >= 11) / len(avgs)) * 100)}%'
                else:
                    mean_avg = min_g = max_g = 0
                    pass_rate = '0%'
                rows.append([
                    sec.subject.code if sec.subject else '',
                    sec.subject.name if sec.subject else '',
                    sec.section_code,
                    len(enrolls),
                    len(evals),
                    mean_avg,
                    min_g,
                    max_g,
                    pass_rate,
                ])

    elif report_type == 'carga_docente':
        headers = ['Código Doc.', 'Docente', 'Escuela', 'Categoría', 'Cursos', 'Horas Asignadas', 'Tope Máximo', 'Ocupación', 'Control']
        if not period_missing:
            teachers_q = Teacher.query.filter_by(is_active=True)
            if teacher_id:
                teachers_q = teachers_q.filter(Teacher.id == teacher_id)
            teachers = teachers_q.all()
            if school and school != 'Todas las escuelas':
                teachers = [t for t in teachers if t.school == school]
            for t in teachers:
                t_sections = [s for s in sections if s.teacher_id == t.id]
                hours = sum(s.subject.weekly_hours for s in t_sections if s.subject)
                pct = round((hours / t.max_weekly_hours) * 100) if t.max_weekly_hours else 0
                status_lbl = 'Excedido' if hours > t.max_weekly_hours else 'Al límite' if pct >= 90 else 'Conforme'
                rows.append([
                    t.code,
                    t.full_name,
                    t.school,
                    t.category,
                    len(t_sections),
                    f'{hours} h',
                    f'{t.max_weekly_hours} h',
                    f'{pct}%',
                    status_lbl,
                ])

    elif report_type == 'horario':
        headers = ['Código', 'Asignatura', 'Sección', 'Docente', 'Horario', 'Ambiente / Aula']
        for sec in sections:
            rows.append([
                sec.subject.code if sec.subject else '',
                sec.subject.name if sec.subject else '',
                sec.section_code,
                sec.teacher.short_name if sec.teacher else '',
                sec.schedule_text,
                sec.room,
            ])

    else:  # cursos_dictados
        headers = ['Periodo', 'Código', 'Asignatura', 'Escuela', 'Sem.', 'Sección', 'Créditos', 'Horas/Sem', 'Estado']
        for sec in sections:
            rows.append([
                sec.period.code if sec.period else '',
                sec.subject.code if sec.subject else '',
                sec.subject.name if sec.subject else '',
                sec.subject.school if sec.subject else '',
                sec.subject.semester if sec.subject else '',
                sec.section_code,
                sec.subject.credits if sec.subject else 0,
                sec.subject.weekly_hours if sec.subject else 0,
                sec.status,
            ])

    return title, headers, rows


def build_student_boleta_data(
    student: Student,
    period_code: str,
) -> tuple[str, list[str], list[list[str | int | float]]]:
    period = AcademicPeriod.query.filter_by(code=period_code, is_active=True).first()
    title = f'Boleta Oficial de Calificaciones — {student.full_name} ({student.code})'
    headers = ['Código / Sec.', 'Asignatura', 'Docente', 'Detalle de evaluaciones', 'Promedio', 'Estado']
    rows: list[list[str | int | float]] = []

    if not period:
        return title, headers, rows

    enrollments = Enrollment.query.filter_by(student_id=student.id, is_active=True).all()
    section_ids = [enr.section_id for enr in enrollments]
    if not section_ids:
        return title, headers, rows

    sections = (
        CourseSection.query.filter(
            CourseSection.id.in_(section_ids),
            CourseSection.period_id == period.id,
            CourseSection.is_active.is_(True),
        )
        .order_by(CourseSection.id)
        .all()
    )

    for sec in sections:
        sub = sec.subject
        teacher = sec.teacher
        meta = SectionGradeMeta.query.filter_by(section_id=sec.id).first()
        is_published = bool(meta and meta.published)
        code_sec = f'{sub.code if sub else sec.id} · Sec. {sec.section_code}'
        sub_name = sub.name if sub else sec.id
        teacher_name = teacher.full_name if teacher else 'Por asignar'

        if not is_published:
            rows.append([
                code_sec,
                sub_name,
                teacher_name,
                'Pendiente de publicación por el docente',
                '—',
                'Pendiente',
            ])
            continue

        evals = Evaluation.query.filter_by(section_id=sec.id, is_active=True).order_by(Evaluation.scheduled_date).all()
        eval_ids = [ev.id for ev in evals]
        records = (
            GradeRecord.query.filter(
                GradeRecord.evaluation_id.in_(eval_ids),
                GradeRecord.student_id == student.id,
            ).all()
            if eval_ids
            else []
        )
        score_map = {(rec.evaluation_id, student.id): rec.score for rec in records}

        detail_parts = []
        for ev in evals:
            sc = score_map.get((ev.id, student.id))
            sc_text = f'{sc:g}' if sc is not None and math.isfinite(sc) else '—'
            detail_parts.append(f'{ev.activity_type} ({ev.weight}%): {sc_text}')

        avg, _, status_label = _calc_student_weighted_result(student.id, evals, score_map)

        rows.append([
            code_sec,
            sub_name,
            teacher_name,
            ' · '.join(detail_parts) if detail_parts else 'Sin evaluaciones',
            f'{avg:.1f}' if avg is not None else '—',
            status_label,
        ])

    return title, headers, rows


def export_report_pdf(
    title: str,
    headers: list[str],
    rows: list[list[str | int | float]],
    period_code: str,
    actor_name: str,
) -> bytes:
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=landscape(A4),
        leftMargin=1.4 * cm,
        rightMargin=1.4 * cm,
        topMargin=1.4 * cm,
        bottomMargin=1.4 * cm,
    )
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        'UnajTitle',
        parent=styles['Heading1'],
        fontSize=15,
        textColor=colors.HexColor('#0f3460'),
        spaceAfter=4,
    )
    sub_style = ParagraphStyle(
        'UnajSub',
        parent=styles['Normal'],
        fontSize=9.5,
        textColor=colors.HexColor('#475569'),
        spaceAfter=12,
    )
    cell_style = ParagraphStyle(
        'UnajCell',
        parent=styles['Normal'],
        fontSize=8.5,
        leading=11,
        textColor=colors.HexColor('#0f172a'),
    )
    head_style = ParagraphStyle(
        'UnajHead',
        parent=styles['Normal'],
        fontSize=8.5,
        leading=11,
        textColor=colors.white,
    )

    safe_title = xml_escape(str(title))
    safe_period = xml_escape(str(period_code))
    safe_actor = xml_escape(str(actor_name))

    elements = [
        Paragraph('UNIVERSIDAD NACIONAL DE JULIACA · SIGAD DOCENTE', ParagraphStyle(
            'Kicker', parent=styles['Normal'], fontSize=8.5, textColor=colors.HexColor('#1d68be'), spaceAfter=3
        )),
        Paragraph(safe_title, title_style),
        Paragraph(
            f'Periodo académico: <b>{safe_period}</b> &nbsp;|&nbsp; Emitido por: <b>{safe_actor}</b> &nbsp;|&nbsp; Fecha: {format_lima_timestamp()}',
            sub_style,
        ),
    ]

    table_data = [[Paragraph(f'<b>{xml_escape(str(h))}</b>', head_style) for h in headers]]
    if rows:
        for r in rows:
            table_data.append([Paragraph(xml_escape(str(c)), cell_style) for c in r])
    else:
        table_data.append([Paragraph('No se encontraron registros con los filtros aplicados.', cell_style)] + [Paragraph('', cell_style)] * (len(headers) - 1))

    table = Table(table_data, repeatRows=1)
    table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#123e70')),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
        ('ALIGN', (0, 0), (-1, -1), 'LEFT'),
        ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.HexColor('#f4f7fb')]),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#cbd5e1')),
        ('TOPPADDING', (0, 0), (-1, -1), 6),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 6),
        ('LEFTPADDING', (0, 0), (-1, -1), 7),
        ('RIGHTPADDING', (0, 0), (-1, -1), 7),
    ]))
    elements.append(table)
    elements.append(Spacer(1, 12))
    elements.append(Paragraph(
        'Documento generado automáticamente por el Sistema Integrado de Gestión Académica Docente (SIGAD) - UNAJ.',
        ParagraphStyle('Foot', parent=styles['Normal'], fontSize=8, textColor=colors.HexColor('#64748b')),
    ))

    doc.build(elements)
    buffer.seek(0)
    return buffer.getvalue()


def export_report_xlsx(
    title: str,
    headers: list[str],
    rows: list[list[str | int | float]],
    period_code: str,
    actor_name: str,
) -> bytes:
    wb = Workbook()
    ws = wb.active
    ws.title = 'Reporte SIGAD'

    navy_fill = PatternFill(start_color='123E70', end_color='123E70', fill_type='solid')
    ice_fill = PatternFill(start_color='F3F8FE', end_color='F3F8FE', fill_type='solid')
    thin_border = Border(
        left=Side(style='thin', color='CBD5E1'),
        right=Side(style='thin', color='CBD5E1'),
        top=Side(style='thin', color='CBD5E1'),
        bottom=Side(style='thin', color='CBD5E1'),
    )

    ws['A1'] = 'UNIVERSIDAD NACIONAL DE JULIACA — SIGAD DOCENTE'
    ws['A1'].font = Font(name='Calibri', size=13, bold=True, color='0F3460')
    ws['A2'] = title
    ws['A2'].font = Font(name='Calibri', size=11, bold=True, color='1D68BE')
    ws['A3'] = f'Periodo: {period_code} | Emitido por: {actor_name} | Fecha: {format_lima_timestamp()}'
    ws['A3'].font = Font(name='Calibri', size=9.5, italic=True, color='475569')

    start_row = 5
    for col_idx, header in enumerate(headers, start=1):
        cell = ws.cell(row=start_row, column=col_idx, value=header)
        cell.font = Font(name='Calibri', size=10, bold=True, color='FFFFFF')
        cell.fill = navy_fill
        cell.alignment = Alignment(horizontal='left', vertical='center')
        cell.border = thin_border

    for r_offset, row in enumerate(rows, start=1):
        r_num = start_row + r_offset
        for c_idx, val in enumerate(row, start=1):
            cell = ws.cell(row=r_num, column=c_idx, value=_sanitize_excel_cell(val))
            cell.font = Font(name='Calibri', size=10, color='0F172A')
            if r_offset % 2 == 0:
                cell.fill = ice_fill
            cell.border = thin_border
            cell.alignment = Alignment(vertical='center')

    for col_idx in range(1, len(headers) + 1):
        col_letter = get_column_letter(col_idx)
        max_len = max(
            [len(str(ws.cell(row=r, column=col_idx).value or '')) for r in range(start_row, start_row + len(rows) + 1)],
            default=12,
        )
        ws.column_dimensions[col_letter].width = min(max(max_len + 4, 12), 42)

    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return buf.getvalue()
