import { supabaseAdmin } from '@/lib/supabase-admin'

const BUCKET = 'workspace'

// ── Types ──────────────────────────────────────────────────────────────────

export interface ProfileJson {
  created_at: string
  display_name: string
}

export interface CompanyJson {
  company_number: string
  name: string
  owner_id: string
  created_at: string
  modules: string[]
  tokens_limit: number
  storage_limit_bytes: number
}

export interface ModuleConfig {
  module: string
  version: string
  enabled: boolean
  settings: Record<string, unknown>
}

// ── Paths ──────────────────────────────────────────────────────────────────
// Стабильный путь: companyNumber используется как идентификатор папки.
// Имя компании хранится в company.json и не влияет на путь.

export const paths = {
  profile: (userId: string) =>
    `users/${userId}/profile.json`,
  companyRoot: (userId: string, companyNumber: string) =>
    `users/${userId}/companies/${companyNumber}`,
  company: (userId: string, companyNumber: string) =>
    `users/${userId}/companies/${companyNumber}/company.json`,
  module: (userId: string, companyNumber: string, moduleName: string) =>
    `users/${userId}/companies/${companyNumber}/modules/${moduleName}.json`,
  modulesDir: (userId: string, companyNumber: string) =>
    `users/${userId}/companies/${companyNumber}/modules`,
  filesDir: (userId: string, companyNumber: string) =>
    `users/${userId}/companies/${companyNumber}/files`,
  file: (userId: string, companyNumber: string, filename: string) =>
    `users/${userId}/companies/${companyNumber}/files/${filename}`,
}

// ── Low-level read/write ───────────────────────────────────────────────────

async function writeJson(path: string, data: unknown): Promise<void> {
  const bytes = new TextEncoder().encode(JSON.stringify(data, null, 2))
  const { error } = await supabaseAdmin.storage
    .from(BUCKET)
    .upload(path, bytes, {
      contentType: 'application/json',
      upsert: true,
    })
  if (error) throw new Error(`workspace write ${path}: ${error.message}`)
}

async function readJson<T>(path: string): Promise<T | null> {
  const { data, error } = await supabaseAdmin.storage
    .from(BUCKET)
    .download(path)
  if (error || !data) return null
  try {
    return JSON.parse(await data.text()) as T
  } catch {
    return null
  }
}

async function exists(path: string): Promise<boolean> {
  const { data } = await supabaseAdmin.storage
    .from(BUCKET)
    .download(path)
  return !!data
}

// ── High-level API ─────────────────────────────────────────────────────────

export async function initUserWorkspace(
  userId: string,
  displayName: string
): Promise<void> {
  const profilePath = paths.profile(userId)
  if (await exists(profilePath)) return

  const profile: ProfileJson = {
    created_at: new Date().toISOString(),
    display_name: displayName,
  }
  await writeJson(profilePath, profile)
}

export async function initCompanyWorkspace(
  userId: string,
  companyNumber: string,
  companyName: string,
  ownerId: string,
  tokensLimit = 1_000_000,
  storageLimitBytes = 1_073_741_824
): Promise<void> {
  const now = new Date().toISOString()

  const companyData: CompanyJson = {
    company_number: companyNumber,
    name: companyName,
    owner_id: ownerId,
    created_at: now,
    modules: [],
    tokens_limit: tokensLimit,
    storage_limit_bytes: storageLimitBytes,
  }
  await writeJson(paths.company(userId, companyNumber), companyData)

  // Создаём пустые маркеры для папок modules/ и files/
  // (Supabase Storage не имеет настоящих папок, но .keep даёт визуальную структуру)
  await writeJson(`${paths.modulesDir(userId, companyNumber)}/.keep`, {})
  await writeJson(`${paths.filesDir(userId, companyNumber)}/.keep`, {})
}

export async function getCompanyConfig(
  userId: string,
  companyNumber: string
): Promise<CompanyJson | null> {
  return readJson<CompanyJson>(paths.company(userId, companyNumber))
}

export async function saveCompanyConfig(
  userId: string,
  companyNumber: string,
  config: CompanyJson
): Promise<void> {
  await writeJson(paths.company(userId, companyNumber), config)
}

export async function getModuleConfig(
  userId: string,
  companyNumber: string,
  moduleName: string
): Promise<ModuleConfig | null> {
  return readJson<ModuleConfig>(paths.module(userId, companyNumber, moduleName))
}

export async function saveModuleConfig(
  userId: string,
  companyNumber: string,
  moduleName: string,
  config: ModuleConfig
): Promise<void> {
  await writeJson(paths.module(userId, companyNumber, moduleName), config)
}

export async function getUserProfile(
  userId: string
): Promise<ProfileJson | null> {
  return readJson<ProfileJson>(paths.profile(userId))
}

// ── Files API ──────────────────────────────────────────────────────────────

export interface CompanyFile {
  name: string
  size: number
  updated_at: string
  path: string
}

export async function listCompanyFiles(
  userId: string,
  companyNumber: string
): Promise<CompanyFile[]> {
  const dir = paths.filesDir(userId, companyNumber)
  const { data, error } = await supabaseAdmin.storage
    .from(BUCKET)
    .list(dir, { limit: 1000, sortBy: { column: 'name', order: 'asc' } })

  if (error || !data) return []

  return data
    .filter(f => f.name && f.name !== '.keep')
    .map(f => ({
      name: f.name,
      size: (f.metadata as { size?: number } | null)?.size ?? 0,
      updated_at: f.updated_at ?? f.created_at ?? '',
      path: `${dir}/${f.name}`,
    }))
}

export async function getStorageUsedBytes(
  userId: string,
  companyNumber: string
): Promise<number> {
  const files = await listCompanyFiles(userId, companyNumber)
  return files.reduce((sum, f) => sum + f.size, 0)
}
