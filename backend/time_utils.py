from datetime import datetime
from zoneinfo import ZoneInfo

LIMA_TZ = ZoneInfo('America/Lima')

MONTHS_ES = (
    'Ene',
    'Feb',
    'Mar',
    'Abr',
    'May',
    'Jun',
    'Jul',
    'Ago',
    'Sep',
    'Oct',
    'Nov',
    'Dic',
)


def lima_now() -> datetime:
    return datetime.now(LIMA_TZ)


def lima_today_iso() -> str:
    return lima_now().strftime('%Y-%m-%d')


def lima_now_iso() -> str:
    return lima_now().isoformat(timespec='seconds')


def format_lima_date_es(dt: datetime | None = None) -> str:
    current = dt.astimezone(LIMA_TZ) if dt else lima_now()
    month = MONTHS_ES[current.month - 1]
    return f'{current.day:02d} {month}, {current.year}'


def format_lima_short_datetime_es(dt: datetime | None = None) -> str:
    current = dt.astimezone(LIMA_TZ) if dt else lima_now()
    month = MONTHS_ES[current.month - 1]
    hour_12 = current.hour % 12 or 12
    meridiem = 'a. m.' if current.hour < 12 else 'p. m.'
    return f'{current.day:02d} {month}, {hour_12:02d}:{current.minute:02d} {meridiem}'


def format_lima_timestamp(dt: datetime | None = None) -> str:
    current = dt.astimezone(LIMA_TZ) if dt else lima_now()
    return current.strftime('%d/%m/%Y %H:%M')
