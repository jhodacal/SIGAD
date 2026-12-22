# SIGAD Docente UNAJ — Sistema Integrado de Gestión Académica Docente

Aplicación web institucional y responsive diseñada para la **Universidad Nacional de Juliaca (UNAJ)**. Centraliza la gestión académica del periodo lectivo con arquitectura **Python 3.11+ / Flask / SQLite / Alembic** en el backend y **React 19 / TypeScript / React Router / Tailwind CSS v4** en la interfaz de usuario.

---

## Roles del sistema y alcance

El sistema está enfocado en la gestión académica (sin módulos administrativos externos como matrícula financiera, admisión, pagos, compras, RR. HH., presupuesto ni grados y títulos):

| Rol | Funcionalidades principales |
| --- | --- |
| **Docente** *(principal)* | Inicio con indicadores y calendario compacto, Mi perfil (solo contacto editable), Mis cursos, Mi horario (L–S, vista semanal/lista/móvil y alertas), Sílabos (9 secciones, archivo, observaciones, envío), Sesiones de clase, Asistencia (estados, observaciones, historial y riesgo), Evaluaciones y notas (prácticas/trabajos/exámenes, pesos al 100%, promedio automático y distribución), Actas (revisión, firma digital y sello de cierre), Reportes PDF/Excel y Ayuda. |
| **Director / Jefe de Departamento** | Asignación de carga académica con **control automático de horas máximas** y cruces horarios por docente, revisión y aprobación/observación de sílabos, supervisión de actas y reportes de rendimiento. |
| **Administrador** | Gestión de periodos académicos, carreras profesionales, asignaturas, docentes, estudiantes, matrícula por sección (control de cupos), bajas lógicas completas y consulta de bitácora de auditoría. |
| **Estudiante (consulta)** | Consulta de cursos matriculados, horario semanal, sílabos aprobados, avance silábico por sesión, récord de asistencia, actividades académicas programadas, calificaciones publicadas con promedio ponderado y **boleta de notas oficial en PDF**. |

---

## Arquitectura técnica

- **Backend**: Python 3.11+, Flask, Flask-SQLAlchemy, **Flask-Migrate (Alembic)**, Werkzeug (`pbkdf2:sha256` para hash de contraseñas), zona horaria estandarizada `America/Lima` (`tzdata`), ReportLab (PDF) y OpenPyXL (Excel `.xlsx`).
- **Base de datos relacional**: SQLite (`instance/sigad_unaj.db`) con `PRAGMA foreign_keys = ON`, claves foráneas, restricciones `UNIQUE` y `CHECK`, y baja lógica (`is_active`) sobre **19 tablas normalizadas**.
- **Seguridad y trazabilidad**: Sesiones HTTP cifradas (`HttpOnly`, `SameSite=Lax`, expiración de 8h), protección CSRF por `Origin`/`Referer`, CORS restringido por `CORS_ORIGINS`, decoradores `@login_required` y `@role_required(...)`, aislamiento de datos por rol/propietario (anti-IDOR) y tabla `audit_logs`.
- **Frontend**: React 19, TypeScript estricto (`noUnusedLocals`, `noUnusedParameters`), React Router v7 con code-splitting (`React.lazy`), `ErrorBoundary` global, Vite 8 y Tailwind CSS v4.

---

## Estructura del proyecto

```text
SIGAD/
├── app.py                     # Punto de entrada del servidor Flask
├── seed.py                    # Script de inicialización y carga de datos de prueba
├── requirements.txt           # Dependencias Python (incluye Flask-Migrate y tzdata)
├── package.json               # Dependencias frontend (versiones semver fijas)
├── migrations/                # Migraciones de esquema Alembic (Flask-Migrate)
├── docs/
│   └── SIGAD_Demo.mp4         # Video de demostración del sistema (3 min 52 s, HD)
├── backend/
│   ├── __init__.py            # Fábrica Flask, CORS/CSRF, Migrate y servicio SPA dist/
│   ├── extensions.py          # Instancias SQLAlchemy y Migrate
│   ├── models.py              # Modelo relacional normalizado (19 tablas)
│   ├── time_utils.py          # Helpers estandarizados en America/Lima (es-PE)
│   ├── security.py            # Hash de contraseñas, permisos por rol y bitácora
│   ├── reports_service.py     # Generadores PDF (ReportLab) y Excel (OpenPyXL)
│   ├── serializer.py          # Serialización acotada estrictamente por rol/usuario
│   └── routes.py              # API REST protegida por roles y anti-IDOR
├── src/                       # Código fuente React + TypeScript + Tailwind CSS
│   ├── types/academic.ts
│   ├── utils/                 # Cálculos ponderados, asistencia, fechas y exportadores
│   ├── services/              # Cliente API REST y fallback local (solo modo demo)
│   ├── context/               # Estado global reactivo
│   ├── components/            # AppShell, Modal, ErrorBoundary y componentes UI
│   └── pages/                 # Login, 11 vistas Docente y portales Admin/Director/Estudiante
└── tests/
    └── test_sigad.py          # Pruebas automatizadas backend (pytest)
```

---

## Variables de entorno recomendadas

| Variable | Uso | Valor por defecto (desarrollo) |
| --- | --- | --- |
| `SIGAD_SECRET_KEY` | Clave de firma de sesiones (**obligatoria** si `FLASK_ENV=production`) | Clave de desarrollo local |
| `CORS_ORIGINS` | Lista separada por comas de orígenes permitidos | `http://127.0.0.1:5000,http://localhost:5000,http://127.0.0.1:5173,http://localhost:5173` |
| `SESSION_COOKIE_SECURE` | Forzar cookie `Secure` sobre HTTPS (`1`/`0`) | `0` (`1` en producción) |
| `DATABASE_URL` | URI SQLAlchemy de base de datos | `sqlite:///instance/sigad_unaj.db` |
| `VITE_DEMO_MODE` | Habilitar accesos rápidos de demostración en build de producción (`true`/`false`) | `false` (activo solo en `npm run dev`) |

---

## Credenciales de demostración

Todas las cuentas de prueba utilizan datos ficticios y contraseñas cifradas en SQLite:

| Rol | Usuario / Correo institucional | Contraseña |
| --- | --- | --- |
| **Docente** | `carlos.quispe@unaj.edu.pe` o `DOC-00125` | `Docente2026!` |
| **Director / Jefe Dpto.** | `director.sistemas@unaj.edu.pe` o `DIR-00041` | `Director2026!` |
| **Administrador** | `admin.sigad@unaj.edu.pe` o `ADM-00012` | `Admin2026!` |
| **Estudiante** | `ana.flores@est.unaj.edu.pe` o `EST-23014` | `Estudiante2026!` |

---

## Instalación y ejecución local

### 1. Requisitos previos
- Python 3.11 o superior
- Node.js 20.19+ (o 22.12+) y npm (requisito de Vite 8)

### 2. Instalar dependencias y compilar frontend
```bash
python -m pip install -r requirements.txt
npm install
npm run build
```

En Windows, instala las dependencias con `python -m pip` para asegurar que se agreguen al mismo intérprete que ejecuta `python app.py`. Si aparece `ModuleNotFoundError: No module named 'flask_migrate'`, ejecuta ese comando desde la carpeta del proyecto y vuelve a iniciar la aplicación.

### 3. Migraciones de base de datos (Alembic) y datos iniciales
```bash
flask --app app:app db upgrade
python seed.py --reset
```

### 4. Iniciar la aplicación
```bash
python app.py
```
Luego abre en tu navegador: **http://127.0.0.1:5000**

*(Opcional para desarrollo frontend con recarga en caliente: ejecuta `python app.py` en una terminal y `npm run dev` en otra; Vite redirigirá `/api` hacia Flask automáticamente).*

---

## Pruebas automatizadas

### Backend (`pytest`)
```bash
python -m pytest -v
```

### Frontend (`Vitest` y verificación TypeScript)
```bash
npm test
npm run typecheck
```

---

## Video de demostración

El recorrido completo del sistema en funcionamiento (Login y los 4 roles: Docente, Director, Administrador y Estudiante, duración 3 min 52 s en HD 1280×720) está disponible en:

- [Ver / descargar video de demostración (`docs/SIGAD_Demo.mp4`)](docs/SIGAD_Demo.mp4)
