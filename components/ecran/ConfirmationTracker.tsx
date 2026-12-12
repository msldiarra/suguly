'use client'

import { useEffect } from 'react'
import { track } from '@/lib/track'

interface Props {
  reference: string
  formula: string
  amount: number
  status: 'paid' | 'failed' | 'pending'
}

// Envoie l'issue du paiement à l'outil de mesure, une seule fois par réservation et par appareil.
export function ConfirmationTracker({ reference, formula, amount, status }: Props) {
  useEffect(() => {
    const key = `suguly:tracked:${reference}:${status}`
    try {
      if (window.sessionStorage.getItem(key)) return
      window.sessionStorage.setItem(key, '1')
    } catch {
      // Stockage indisponible : on envoie quand même l'événement.
    }

    if (status === 'paid') {
      track('purchase', {
        transaction_id: reference,
        value: amount,
        currency: 'XOF',
        formula,
      })
    } else if (status === 'failed') {
      track('payment_failed', { formula })
    } else {
      track('payment_pending', { formula })
    }
  }, [reference, formula, amount, status])

  return null
}
