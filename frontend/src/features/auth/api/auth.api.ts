import { http } from '@/app/http'

/** Contratos de `/api/v1/auth` (spec 0C-1). */

export type Role = 'admin_tienda' | 'admin_plataforma'

export interface User {
  id: string
  name: string
  email: string
  role: Role
}

export interface AuthResponse {
  accessToken: string
  expiresIn: number
  user: User
}

export interface Credentials {
  email: string
  password: string
}

// Login, refresh y logout no llevan Bearer ni reintentan ante un 401: sus 401 son la respuesta final.
const noAuth = { auth: false, retryOn401: false } as const

export const authApi = {
  login: (credentials: Credentials) => http.post<AuthResponse>('/auth/login', credentials, noAuth),
  refresh: () => http.post<AuthResponse>('/auth/refresh', undefined, noAuth),
  logout: () => http.post<undefined>('/auth/logout', undefined, noAuth),
  me: () => http.get<{ user: User }>('/auth/me'),
}
