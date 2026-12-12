"""Reviewed evidence from the pilot. Only use a reading while the exact file still matches."""
from datetime import date

QUOTE = 'suppliers/SUP-0029_Guangzhou_ProRotor/notices/Quotation_2027_volumes.pdf'
CHANGE = 'acme/context/engineering_change_ECN-2026-118_119.pdf'
INSPECTION = 'acme/receiving/PLT-HAM/inspection_report_5000413594.pdf'
CONFIRM = 'suppliers/SUP-0010_Hwaseong_Electronics/order_confirmations/OA26217935_4500318998.pdf'
REVIEWED = {
    QUOTE: '2b60b67b75498d626aa7b95af0d017e6e6960cd3aea5f158168a3a32ecb59e74',
    CHANGE: 'accc25220429aed2cbe643f573783b10425eceb67e2027bda275712719a1943a',
    INSPECTION: 'd887daf4f67aba37ea0604b680569a9da1d3e0e0688f222ec66fe9fa712969d0',
    CONFIRM: '7cef60594916b4237a8928f18729491f4b95909d9adb427244a050e8ee84e478',
}


def attach_documents(suppliers, receipts, index, revisions, observed):
    def checked(path):
        return index.get(path) == REVIEWED[path]
    for supplier in suppliers:
        sid = supplier['id']
        for part in supplier['parts']:
            mid = part['mid']
            if sid == 'SUP-0029' and mid == 'CMP-ECP-003' and QUOTE in index:
                # The vendor code maps to the impeller. Neither tier covers the new drawing.
                verified = checked(QUOTE) and checked(CHANGE) and revisions.get(mid) == 'C'
                quote = dict(path=QUOTE, change=CHANGE, reviewed=verified, held=True,
                             reason='Document changed. Verify the quotation and drawing again.')
                if verified:
                    expiry='2027-01-31'
                    expired=date.fromisoformat(observed)>date.fromisoformat(expiry)
                    quote.update(vendor='PR-IM-0312', quoted='B', required='C', effective='2026-12-14',
                                 expires=expiry, expired=expired, minimumShare=0.60, currentShare=0.40,
                                 currentPrice=5.95, tierPrice=5.80, currency='CNY', basis='FOB Yantian',
                                 reason=('Quotation expired. ' if expired else '') +
                                        'ProRotor quoted rev B. New orders from 14 Dec 2026 require rev C.')
                part['quoteReview'] = quote
            if sid == 'SUP-0029' and mid == 'CMP-ECP-004' and checked(INSPECTION):
                rows=receipts.get((sid,'4500318944','1',mid),[])
                if any(r['gr_number']=='5000413594' and int(r['qty_received'])==42000 for r in rows):
                    part['evidence']=dict(source=INSPECTION, title='42,000 rotors released',
                        detail='Goods receipt 5000413594 matches PO 4500318944. The inspector released this lot after checking 500 pieces. Two surface marks were within the acceptance limit.')
            if sid == 'SUP-0010' and mid == 'CMP-ECP-001' and checked(CONFIRM):
                matches=[o for o in supplier['open'] if o['po']=='4500318998' and o['mid']==mid
                         and o['qty']==19500 and o['price']==9.8 and o['currency']=='USD'
                         and o['date']=='2027-02-15' and o['basis']=='FOB Busan']
                if len(matches)==1:
                    part['evidence']=dict(source=CONFIRM, title='19,500 boards confirmed',
                        detail='Confirmation OA26217935 matches the MCB-48 line on PO 4500318998 for 15 Feb 2027. It does not confirm the MCB-12 line or establish dispatch.')
