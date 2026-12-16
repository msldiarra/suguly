'use client'

export function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="print:hidden min-h-[48px] px-6 rounded-full bg-[#101014] text-[#FFD500] text-[15px] font-bold"
    >
      Imprimer ou enregistrer en PDF
    </button>
  )
}
