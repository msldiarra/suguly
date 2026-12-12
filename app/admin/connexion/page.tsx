import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { isAdmin, isAdminConfigured } from '@/lib/admin-auth'
import { login } from '../actions'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Connexion administrateur',
  robots: { index: false, follow: false },
}

export default function AdminLoginPage({ searchParams }: { searchParams?: { erreur?: string } }) {
  if (isAdmin()) redirect('/admin')

  const configured = isAdminConfigured()
  const error = searchParams?.erreur

  return (
    <div className="min-h-screen bg-[#F4F3EE] text-[#101014] flex items-center justify-center px-4">
      <form action={login} className="w-full max-w-[380px] bg-white rounded-2xl p-6 flex flex-col gap-4">
        <h1 className="m-0 text-2xl font-bold">Administration Suguly</h1>

        {!configured ? (
          <p role="alert" className="m-0 text-[15px] font-bold text-[#B00020]">
            L’administration n’est pas configurée. Définissez ADMIN_PASSWORD et SESSION_SECRET (16 caractères minimum)
            dans les variables d’environnement.
          </p>
        ) : null}

        <div className="flex flex-col gap-2">
          <label htmlFor="password" className="text-[15px] font-bold">
            Mot de passe
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            className="w-full min-h-[52px] px-3.5 py-3 text-[17px] bg-white border-2 border-[#101014] rounded-[10px]"
          />
        </div>

        {error === '1' ? (
          <p role="alert" className="m-0 text-[15px] font-bold text-[#B00020]">
            Mot de passe incorrect.
          </p>
        ) : null}

        {error === 'limite' ? (
          <p role="alert" className="m-0 text-[15px] font-bold text-[#B00020]">
            Trop d’essais. Réessayez dans un quart d’heure.
          </p>
        ) : null}

        <button
          type="submit"
          disabled={!configured}
          className="min-h-[52px] rounded-xl bg-[#101014] text-[#FFD500] text-base font-bold disabled:opacity-50"
        >
          Se connecter
        </button>
      </form>
    </div>
  )
}
