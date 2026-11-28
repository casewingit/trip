import { BRAND_NAME, BRAND_SYMBOL } from "../config/brand";
import type { FollowLink } from "../utils/routes";

export function BrandMark({ onNavigate }: { onNavigate: FollowLink }) {
  return <a href="/" className="tb-brand-mark" onClick={onNavigate}>
    <img src={BRAND_SYMBOL} width="30" height="30" alt="" /> <span>{BRAND_NAME}</span>
  </a>;
}
