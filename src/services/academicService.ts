import { initialDatabase } from '../data/seedData'
import { AcademicDatabase, UserRole } from '../types/academic'

const DB_STORAGE_KEY = 'sigad_unaj_db_v2'
const SESSION_STORAGE_KEY = 'sigad_unaj_session_v2'

export interface StoredSession {
  signedIn: boolean
  role: UserRole
  username: string
  remember: boolean
}

/**
 * Capa de servicio preparada para conectar posteriormente una API REST institucional.
 * Actualmente persiste en localStorage con fallback seguro en memoria.
 */
export const academicService = {
  async loadDatabase(): Promise<AcademicDatabase> {
    try {
      const raw = window.localStorage.getItem(DB_STORAGE_KEY)
      if (!raw) return structuredClone(initialDatabase)
      const parsed = JSON.parse(raw) as AcademicDatabase
      if (!parsed || !Array.isArray(parsed.sections) || !Array.isArray(parsed.teachers)) {
        return structuredClone(initialDatabase)
      }
      return parsed
    } catch {
      return structuredClone(initialDatabase)
    }
  },

  async saveDatabase(db: AcademicDatabase): Promise<void> {
    try {
      window.localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(db))
    } catch {
      // Silencioso en caso de almacenamiento lleno o restringido
    }
  },

  async resetDatabase(): Promise<AcademicDatabase> {
    const fresh = structuredClone(initialDatabase)
    await this.saveDatabase(fresh)
    return fresh
  },

  loadSession(): StoredSession | null {
    try {
      const raw = window.localStorage.getItem(SESSION_STORAGE_KEY)
      if (!raw) return null
      return JSON.parse(raw) as StoredSession
    } catch {
      return null
    }
  },

  saveSession(session: StoredSession | null): void {
    try {
      if (!session) {
        window.localStorage.removeItem(SESSION_STORAGE_KEY)
      } else {
        window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session))
      }
    } catch {
      // Silencioso
    }
  },
}
