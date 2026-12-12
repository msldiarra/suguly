import Link from 'next/link'

export default function NotFound() {
  return (
    <div className="min-h-screen bg-[#F4F3EE] text-[#101014] flex items-center justify-center px-4">
      <div className="max-w-md text-center flex flex-col items-center gap-3">
        <p className="m-0 text-6xl font-bold">404</p>
        <h1 className="m-0 text-2xl font-bold">Page introuvable</h1>
        <p className="m-0 text-[15px] text-[#3A3A44]">La page que vous cherchez n’existe pas.</p>
        <Link href="/" className="mt-2 inline-block px-7 py-3 bg-[#101014] text-[#FFD500] rounded-xl font-bold">
          Retour à la réservation
        </Link>
      </div>
    </div>
  )
}
