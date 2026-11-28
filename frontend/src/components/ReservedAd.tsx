// Structural reservation only. Load no ad scripts before inventory and consent are integrated.
export function ReservedAd({ client, slot }: {client?: string; slot?: string}) {
  if (!client?.trim() || !slot?.trim()) return null;
  return <aside className="tb-ad" aria-label="광고"><div className="tb-ad-inner"><span className="tb-label">광고</span><div className="tb-ad-box" aria-hidden="true" /></div></aside>;
}
