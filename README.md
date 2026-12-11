# SIGAD Docente UNAJ — Sistema Integrado de Gestión Académica Docente

Aplicación web institucional y responsive diseñada para la **Universidad Nacional de Juliaca (UNAJ)**. Centraliza la gestión académica del periodo lectivo con arquitectura **Python 3.11 + Flask + SQLite** en el backend y **React + TypeScript + Tailwind CSS** en la interfaz de usuario.

---

## Roles del sistema y alcance

El sistema está estrictamente enfocado en la gestión académica (sin módulos administrativos externos como matrícula financiera, admisión, pagos, compras, RR. HH., presupuesto ni grados y títulos):

| Rol | Funcionalidades principales |
| --- | --- |
| **Docente** *(principal)* | Inicio con indicadores y calendario compacto, Mi perfil (solo contacto editable), Mis cursos, Mi horario (L–S, vista semanal/lista/móvil y alertas), Sílabos (9 secciones, archivo, observaciones, envío), Sesiones de clase, Asistencia (estados, observaciones, historial y riesgo), Evaluaciones y notas (prácticas/trabajos/exámenes, pesos al 100%, promedio automático y distribución), Actas (revisión, firma simulada y sello de cierre), Reportes PDF/Excel y Ayuda. |
| **Director / Jefe de Departamento** | Asignación de carga académica con **control automático de horas máximas** por docente, revisión y aprobación/observación de sílabos, supervisión de actas y reportes de rendimiento. |
| **Administrador** | Gestión de periodos académicos, asignaturas, docentes, estudiantes, matrícula por sección (control de cupos), bajas lógicas y consulta de bitácora de auditoría. |
| **Estudiante (consulta)** | Consulta de cursos matriculados, avance silábico por sesión, récord de asistencia, actividades académicas programadas y calificaciones con promedio ponderado automático. |

---

## Arquitectura técnica

- **Backend**: Python 3.11+, Flask, Flask-SQLAlchemy, Werkzeug (`pbkdf2:sha256` para hash de contraseñas), ReportLab (exportación PDF) y OpenPyXL (exportación Excel `.xlsx`).
- **Base de datos relacional**: SQLite (`instance/sigad_unaj.db`) con `PRAGMA foreign_keys = ON`, claves foráneas, restricciones `UNIQUE` y `CHECK`, y baja lógica (`is_active`).
- **Seguridad y trazabilidad**: Sesión HTTP cifrada (`HttpOnly`), decoradores `@login_required` y `@role_required(...)`, y tabla `audit_logs` (bitácora) que registra quién realizó cada operación relevante y cuándo.
- **Frontend**: React 19, TypeScript, Vite y Tailwind CSS v4, adaptable a computadora, tableta y teléfono móvil.

---

## Estructura del proyecto

```text
SIGAD/
├── app.py                     # Punto de entrada del servidor Flask
├── seed.py                    # Script de inicialización y carga de datos de prueba
├── requirements.txt           # Dependencias Python
├── package.json               # Dependencias frontend (React, TS, Tailwind, Vite)
├── backend/
│   ├── __init__.py            # Fábrica de la aplicación Flask y servicio SPA dist/
│   ├── extensions.py          # Instancia SQLAlchemy
│   ├── models.py              # Modelo relacional normalizado (18 tablas)
│   ├── security.py            # Hash de contraseñas, permisos por rol y bitácora
│   ├── reports_service.py     # Generadores PDF (ReportLab) y Excel (OpenPyXL)
│   ├── serializer.py          # Serialización de estado para el cliente
│   └── routes.py              # API REST protegida por roles
├── src/                       # Código fuente React + TypeScript + Tailwind CSS
│   ├── types/academic.ts
│   ├── utils/                 # Cálculos ponderados, asistencia y exportadores
│   ├── services/              # Cliente API REST y fallback local
│   ├── context/               # Estado global reactivo
│   ├── components/            # Componentes UI reutilizables y AppShell responsive
│   └── pages/                 # Login, 11 pantallas de Docente y vistas de Admin/Director/Estudiante
└── tests/
    └── test_sigad.py          # Pruebas automatizadas pytest
```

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
- Python 3.10 o superior
- Node.js 18+ y npm (para compilar el frontend o ejecutar el modo desarrollo)

### 2. Instalar dependencias y compilar frontend
```bash
pip install -r requirements.txt
npm install
npm run build
```

### 3. Poblar la base de datos SQLite (opcional si se reinicia desde cero)
```bash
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

Para verificar autenticación, control de roles, control de horas máximas, validaciones de notas/pesos, cierre de actas, bitácora y generación real de PDF/Excel:

```bash
python -m pytest -v
```
