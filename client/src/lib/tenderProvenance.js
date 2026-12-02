export function getTenderProvenance(tender) {
  const sourceDetails = {
    sourceName: tender.sourceName || null,
    sourceReference: tender.sourceReference || null,
  }
  if (tender.isDemo) {
    return { ...sourceDetails, label: 'Synthetic sample', className: 'demo-badge' }
  }
  if (tender.sourceName && tender.sourceVerification === 'verified') {
    return { ...sourceDetails, label: 'Verified government source', className: 'verified-source' }
  }
  if (tender.sourceName) {
    return { ...sourceDetails, label: 'Source not verified', className: 'unverified-source' }
  }
  return { ...sourceDetails, label: 'Source not verified', className: 'unverified-source' }
}
