import { describe, expect, it } from 'vitest'
import { computeInvoiceTotals, formatInvoiceNumber, getInvoiceConfig, parseInvoiceDetails } from '@/lib/facture'

describe('factures', () => {
  it('applique la TVA incluse par défaut, et se coupe sur demande', () => {
    expect(getInvoiceConfig({})).toEqual({ vat: 'incluse', note: '', address: 'Bamako, Mali' })
    expect(getInvoiceConfig({ FACTURE_TVA: 'desactivee' })).toBeNull()
    expect(getInvoiceConfig({ FACTURE_TVA: 'incluse' })).toEqual({ vat: 'incluse', note: '', address: 'Bamako, Mali' })
    expect(getInvoiceConfig({ FACTURE_TVA: 'aucune', FACTURE_MENTION: ' Exonéré ', FACTURE_ADRESSE: 'ACI 2000' })).toEqual({
      vat: 'aucune',
      note: 'Exonéré',
      address: 'ACI 2000',
    })
  })

  it('extrait le hors-taxes d’un prix TTC, sans perdre un franc', () => {
    for (const amount of [5000, 15000, 90000, 10000, 60000, 12345]) {
      const totals = computeInvoiceTotals(amount, 'incluse')
      expect(totals.net + (totals.vat ?? 0)).toBe(amount)
      expect(totals.total).toBe(amount)
    }
    expect(computeInvoiceTotals(15000, 'incluse')).toEqual({ net: 12712, vat: 2288, total: 15000 })
    expect(computeInvoiceTotals(15000, 'aucune')).toEqual({ net: 15000, vat: null, total: 15000 })
  })

  it('numérote les factures', () => {
    expect(formatInvoiceNumber(7, new Date(Date.UTC(2026, 11, 16)))).toBe('SUG-2026-0007')
    expect(formatInvoiceNumber(12345, new Date(Date.UTC(2027, 0, 2)))).toBe('SUG-2027-12345')
  })

  it('nettoie les coordonnées de facturation', () => {
    expect(parseInvoiceDetails('  TVS   Mali  ', ' 08 33 ')).toEqual({ company: 'TVS Mali', nif: '08 33' })
    expect(parseInvoiceDetails('TVS', '')).toEqual({ company: 'TVS', nif: null })
    expect(parseInvoiceDetails('   ', 'x')).toBeNull()
    expect(parseInvoiceDetails(undefined, undefined)).toBeNull()
  })
})
